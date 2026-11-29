import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { SHOW_MEDIA_MODES } from 'symbiote-ui/chat/show-runtime';
import { parseShowMdV1 } from 'symbiote-ui/chat/show-md-v1.js';

import { classifyCvShowTarget, localeFromLang, readSceneLang } from './cv-show-md-check-registry.js';

export const CV_SHOW_MD_V1_DO_ACTIONS = Object.freeze(['click']);
/**
 * Minimum time between a cue's spoken anchor and the next anchor (or scene end) for a gesture to finish.
 * This is a proposed static bound; the owner has not approved it (see docs/showmd-format.md, open point 2).
 */
export const CV_SHOW_MD_V1_MIN_GESTURE_WINDOW_MS = 800;
/**
 * Share of narration words that must pair with an aligned word. Recognition writes numbers and acronyms
 * differently ("две тысячи двадцать второго" vs "2022", "эс эм эс" vs "SMS") and merges or splits words
 * ("ар эн ди" vs "Рэнди"), so word counts are not required to be equal. The lowest real scene pairs 0.78.
 * This is a proposed bound; the owner has not approved it (see docs/showmd-format.md).
 */
export const CV_SHOW_MD_V1_MIN_ALIGNED_SHARE = 0.75;

/**
 * @typedef {{ file: string, line: number, message: string }} CvShowMdCheckError
 */

/**
 * Checks one v1 `.show.md` file: the syntax (owned by symbiote-ui/chat/show-md-v1.js), the target registry,
 * media modes and action names, the clip manifest, and the static gesture budget.
 * Anchors are the next spoken word; word times come from the scene's `@align` file.
 * @param {string} text
 * @param {{ file: string, registry: object }} options registry from loadCvShowTargetRegistry()
 * @returns {{ errors: CvShowMdCheckError[], scenes: number, cues: number }}
 */
export function checkShowMdV1(text, { file, registry }) {
  const errors = [];
  const fail = (line, message) => errors.push({ file, line, message });
  const lang = readSceneLang(text);
  const locale = localeFromLang(lang);
  if (!locale) {
    fail(1, `scene lang "${lang}" has no portfolio text (expected ru, en or es)`);
    return Object.freeze({ errors, scenes: 0, cues: 0 });
  }
  const { scene, errors: syntaxErrors } = parseShowMdV1(text);
  for (const error of syntaxErrors) fail(error.line, error.message);
  if (!scene) return Object.freeze({ errors: errors.sort((a, b) => a.line - b.line), scenes: 0, cues: 0 });
  for (const anchor of scene.anchors) {
    const argumentError = checkArgumentValue(anchor.intent, anchor.argument);
    if (argumentError) fail(anchor.line, argumentError);
    const verdict = checkTarget(anchor.target, registry, locale);
    if (verdict) fail(anchor.line, verdict);
  }
  checkScenePages(scene, fail);
  checkSceneClip(scene, file, fail);
  if (scene.anchors.length) checkSceneBudget(scene, file, fail);
  const sorted = errors.sort((a, b) => a.line - b.line);
  return Object.freeze({ errors: sorted, scenes: 1, cues: scene.anchors.length });
}

/** Project page of a target: `projects/<slug>`, `article.<slug>.<block>` or `media/<slug>/…`; null otherwise. */
function targetPage(target) {
  return /^projects\/([a-z0-9-]+)$/u.exec(target)?.[1]
    ?? /^article\.([a-z0-9-]+)\./u.exec(target)?.[1]
    ?? /^media\/([a-z0-9-]+)\//u.exec(target)?.[1]
    ?? null;
}

/**
 * A target on another project page needs an `@go` to that page first. The player resolves the next cue's page
 * ahead of time; without the navigation it switches the page under the running cue (seen live: the branch setup
 * of photopizza-details failed and the tour stopped). The page starts at the setup cue's page and changes on @go.
 */
function checkScenePages(scene, fail) {
  const anchors = [...scene.anchors].sort((a, b) => a.wordIndex - b.wordIndex || a.line - b.line);
  let page = anchors[0] ? targetPage(anchors[0].target) : null;
  for (const anchor of anchors.slice(1)) {
    const target = targetPage(anchor.target);
    if (anchor.intent === 'go') {
      page = /^projects\/[a-z0-9-]+$/u.test(anchor.target) ? target : null;
      continue;
    }
    if (page && target && target !== page) {
      fail(anchor.line, `${anchor.target} is on page projects/${target}, the scene is on projects/${page}: `
        + `put <!-- @go projects/${target} --> before it`);
    }
  }
}

/**
 * The syntax parser checks which arguments each intent takes; this checks the values that depend on the runtime.
 * @returns {string} an error message, or '' when the value is allowed
 */
function checkArgumentValue(intent, argument) {
  if (intent === 'do') {
    return CV_SHOW_MD_V1_DO_ACTIONS.includes(argument) ? '' : `unknown @do action "${argument}"`;
  }
  if (intent === 'media') {
    return SHOW_MEDIA_MODES.includes(argument) ? '' : `unknown @media mode "${argument}"`;
  }
  return '';
}

/**
 * A quoted selector is grammar-checked only: its match in the live scene is a runtime fact.
 * @returns {string} an error message, or '' when the target is acceptable
 */
function checkTarget(target, registry, locale) {
  if (target.startsWith('"')) {
    return /^"[^"\s]+"$/u.test(target) ? '' : `malformed quoted selector ${target}`;
  }
  const verdict = classifyCvShowTarget(target, registry, locale);
  return verdict.ok ? '' : verdict.message;
}

/**
 * The narration text must be the text the clip was recorded from. The clip's manifest (the folder above `clips/`)
 * stores the SHA-256 of that text as `speechSha256`; comparing it catches an edit that was not re-recorded.
 */
function checkSceneClip(scene, file, fail) {
  if (!scene.audio) return;
  const audioFile = resolve(dirname(file), scene.audio.path);
  const manifestFile = join(dirname(dirname(audioFile)), 'manifest.json');
  if (!existsSync(manifestFile)) {
    fail(scene.audio.line, `manifest.json not found next to the clip: ${scene.audio.path}`);
    return;
  }
  const clip = readManifestClips(manifestFile).find((item) => item.id === scene.id);
  if (!clip) {
    fail(scene.audio.line, `manifest.json has no clip "${scene.id}"`);
    return;
  }
  const spoken = scene.words.map((word) => word.text).join(' ');
  const digest = createHash('sha256').update(spoken).digest('hex');
  if (clip.speechSha256 !== digest) {
    fail(scene.heading, 'narration text differs from the recorded clip: re-record the scene or revert the text');
  }
}

function readManifestClips(file) {
  try {
    const json = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(json?.clips) ? json.clips : [];
  } catch {
    return [];
  }
}

function checkSceneBudget(scene, file, fail) {
  if (!scene.audio) fail(scene.heading, 'scene with cues needs an @audio line');
  if (!scene.align) {
    fail(scene.heading, 'scene with cues needs an @align line');
    return;
  }
  const alignFile = resolve(dirname(file), scene.align.path);
  if (!existsSync(alignFile)) {
    fail(scene.align.line, `@align file not found: ${scene.align.path}`);
    return;
  }
  const aligned = readAlignedWords(alignFile);
  if (!aligned) {
    fail(scene.align.line, '@align file is not a workspace-aligned-sequence JSON with turns[].words');
    return;
  }
  const timing = alignNarrationWords(scene.words, aligned.words);
  if (timing.paired < scene.words.length * CV_SHOW_MD_V1_MIN_ALIGNED_SHARE) {
    fail(
      scene.align.line,
      `narration matches ${timing.paired} of ${scene.words.length} aligned words, `
        + `minimum ${Math.ceil(scene.words.length * CV_SHOW_MD_V1_MIN_ALIGNED_SHARE)}`,
    );
    return;
  }
  const sorted = [...scene.anchors].filter((anchor) => anchor.wordIndex < scene.words.length)
    .sort((a, b) => a.wordIndex - b.wordIndex);
  sorted.forEach((anchor, index) => {
    const startMs = timing.startMs[anchor.wordIndex];
    const next = sorted[index + 1];
    const nextMs = next ? timing.startMs[next.wordIndex] : aligned.endMs;
    const windowMs = nextMs - startMs;
    if (windowMs < CV_SHOW_MD_V1_MIN_GESTURE_WINDOW_MS) {
      fail(
        anchor.line,
        `gesture budget: ${windowMs} ms until the next anchor or scene end, `
          + `minimum ${CV_SHOW_MD_V1_MIN_GESTURE_WINDOW_MS} ms`,
      );
    }
  });
}

const PAIR_COST_PER_EDIT = 2;
const SKIP_NARRATION_COST = 3;
const SKIP_ALIGNED_COST = 1;

function normalizeWord(text) {
  return String(text).toLocaleLowerCase('ru').replace(/[^\p{L}\p{N}]/gu, '');
}

function editDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      row.push(Math.min(previous[j] + 1, row[j - 1] + 1, substitution));
    }
    previous = row;
  }
  return previous[b.length];
}

/**
 * Pairs narration words with aligned words by a minimum-cost alignment over normalized text. A pair is allowed
 * when the words are within a small edit distance (a third of the longer word); an unpaired narration word takes
 * the start of the next paired word, or the aligned end when none follows, so anchors on it still have a time.
 * @returns {{ startMs: number[], paired: number }}
 */
export function alignNarrationWords(narration, aligned) {
  const a = narration.map((word) => normalizeWord(word.text));
  const b = aligned.map((word) => normalizeWord(word.text));
  const n = a.length;
  const m = b.length;
  const width = m + 1;
  const cost = new Float64Array((n + 1) * width);
  const step = new Uint8Array((n + 1) * width);
  for (let i = 1; i <= n; i += 1) {
    cost[i * width] = i * SKIP_NARRATION_COST;
    step[i * width] = 1;
  }
  for (let j = 1; j <= m; j += 1) {
    cost[j] = j * SKIP_ALIGNED_COST;
    step[j] = 2;
  }
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const options = [
        [cost[(i - 1) * width + j] + SKIP_NARRATION_COST, 1],
        [cost[i * width + j - 1] + SKIP_ALIGNED_COST, 2],
      ];
      const pairable = a[i - 1] && b[j - 1];
      const distance = pairable ? editDistance(a[i - 1], b[j - 1]) : Infinity;
      const tolerance = Math.max(1, Math.floor(Math.max(a[i - 1].length, (b[j - 1] || '').length) / 3));
      if (distance <= tolerance) {
        options.push([cost[(i - 1) * width + j - 1] + distance * PAIR_COST_PER_EDIT, 0]);
      }
      const [best, kind] = options.reduce((min, option) => (option[0] < min[0] ? option : min));
      cost[i * width + j] = best;
      step[i * width + j] = kind;
    }
  }
  const pairOf = new Array(n).fill(-1);
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const kind = step[i * width + j];
    if (i > 0 && j > 0 && kind === 0) {
      pairOf[i - 1] = j - 1;
      i -= 1;
      j -= 1;
    } else if (i > 0 && (j === 0 || kind === 1)) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  const paired = pairOf.filter((value) => value >= 0).length;
  const startMs = new Array(n).fill(0);
  let nextStart = aligned.length ? aligned[aligned.length - 1].endMs : 0;
  for (let k = n - 1; k >= 0; k -= 1) {
    if (pairOf[k] >= 0) nextStart = aligned[pairOf[k]].startMs;
    startMs[k] = nextStart;
  }
  return { startMs, paired };
}

function readAlignedWords(file) {
  let json;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  const turns = Array.isArray(json?.turns) ? json.turns : null;
  if (!turns) return null;
  const words = [];
  for (const turn of turns) {
    for (const word of Array.isArray(turn.words) ? turn.words : []) {
      words.push({ text: word.text, startMs: Number(word.startMs), endMs: Number(word.endMs) });
    }
  }
  const endMs = Math.max(0, ...turns.map((turn) => Number(turn.endMs) || 0));
  return words.length ? { words, endMs } : null;
}
