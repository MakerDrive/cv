import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { SHOW_MEDIA_MODES } from 'symbiote-ui/chat/show-runtime';

import { classifyCvShowTarget, localeFromLang, readSceneLang } from './cv-show-md-check-registry.js';

export const CV_SHOW_MD_V1_INTENTS = Object.freeze(['go', 'show', 'mark', 'do', 'media', 'select']);
export const CV_SHOW_MD_V1_DO_ACTIONS = Object.freeze(['click']);
export const CV_SHOW_MD_V1_UNDERLINE = 'as:underline';
/** Author override of the default recovery class; see docs/showmd-format.md, section 11. */
export const CV_SHOW_MD_V1_POLICIES = Object.freeze(['required', 'optional']);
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

const STEP_HEADING_RE = /^##\s+\[([^\]]+)\]\s+(.+)$/u;
const COMMENT_RE = /<!--([\s\S]*?)-->/gu;

/**
 * @typedef {{ file: string, line: number, message: string }} CvShowMdCheckError
 */

/**
 * Checks one v1 `.show.md` file: cues, selections, arguments, target registry, and the static gesture budget.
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
  const lines = String(text || '').replace(/\r\n/gu, '\n').split('\n');
  const scenes = parseScenes(lines, fail);
  const seenIds = new Set();
  let cueCount = 0;
  for (const scene of scenes) {
    if (seenIds.has(scene.id)) fail(scene.line, `duplicate scene id "${scene.id}"`);
    seenIds.add(scene.id);
    cueCount += scene.anchors.length;
    for (const anchor of scene.anchors) {
      const verdict = checkTarget(anchor.target, registry, locale);
      if (verdict) fail(anchor.line, verdict);
    }
    if (scene.openSelect) fail(scene.openSelect.line, '@select is not closed by /select');
    checkSceneClip(scene, file, fail);
    if (scene.anchors.length) checkSceneBudget(scene, file, fail);
  }
  const sorted = errors.sort((a, b) => a.line - b.line);
  return Object.freeze({ errors: sorted, scenes: scenes.length, cues: cueCount });
}

function parseScenes(lines, fail) {
  /** @type {any[]} */
  const scenes = [];
  let current = null;
  let inFrontmatter = false;
  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    const line = raw.trim();
    if (index === 0 && line === '---') {
      inFrontmatter = true;
      return;
    }
    if (inFrontmatter) {
      if (line === '---') inFrontmatter = false;
      return;
    }
    if (!line) return;
    const heading = STEP_HEADING_RE.exec(line);
    if (heading) {
      current = createScene(heading[1].split('|')[0].trim(), lineNo);
      scenes.push(current);
      return;
    }
    if (/^#\s+/u.test(line) && !current) return;
    if (line.startsWith('##')) {
      fail(lineNo, 'scene heading must be "## [id | mode=...] title"');
      return;
    }
    if (!current) {
      fail(lineNo, 'content before the first scene heading');
      return;
    }
    if (line.startsWith('@audio ')) {
      current.audio = { path: line.slice('@audio '.length).trim(), line: lineNo };
      return;
    }
    if (line.startsWith('@align ')) {
      current.align = { path: line.slice('@align '.length).trim(), line: lineNo };
      return;
    }
    parseLine(line, lineNo, current, fail);
  });
  for (const scene of scenes) {
    if (!scene.words.length) fail(scene.line, `scene "${scene.id}" has no narration`);
  }
  return scenes;
}

function createScene(id, line) {
  return { id, line, words: [], anchors: [], openSelect: null, audio: null, align: null };
}

function parseLine(line, lineNo, scene, fail) {
  let last = 0;
  COMMENT_RE.lastIndex = 0;
  let match;
  while ((match = COMMENT_RE.exec(line))) {
    addSpeech(line.slice(last, match.index), lineNo, scene, fail);
    handleComment(match[1].trim(), lineNo, scene, fail);
    last = COMMENT_RE.lastIndex;
  }
  addSpeech(line.slice(last), lineNo, scene, fail);
}

function addSpeech(text, lineNo, scene, fail) {
  if (text.includes('<!--') || text.includes('-->')) {
    fail(lineNo, 'malformed comment: "<!--" and "-->" must be on the same line');
    return;
  }
  for (const word of text.split(/\s+/u).filter(Boolean)) {
    scene.words.push({ text: word, line: lineNo });
  }
}

function handleComment(body, lineNo, scene, fail) {
  if (body === '/select') {
    const open = scene.openSelect;
    if (!open) {
      fail(lineNo, 'orphan /select without an open @select');
      return;
    }
    scene.openSelect = null;
    if (scene.words.length <= open.wordIndex) {
      fail(open.line, '@select phrase is empty');
      return;
    }
    scene.anchors.push(open);
    return;
  }
  if (!body.startsWith('@')) {
    fail(lineNo, `malformed comment "<!-- ${body} -->": expected @intent or /select`);
    return;
  }
  const parts = body.slice(1).split(/\s+/u).filter(Boolean);
  const [intent, target, ...rest] = parts;
  if (!CV_SHOW_MD_V1_INTENTS.includes(intent)) {
    fail(lineNo, `unknown intent "@${intent || ''}"`);
    return;
  }
  if (!target) {
    fail(lineNo, `@${intent} needs a target`);
    return;
  }
  const policyTokens = rest.filter((token) => token.startsWith('policy:'));
  const positional = rest.filter((token) => !token.startsWith('policy:'));
  if (positional.length > 1 || policyTokens.length > 1) {
    fail(lineNo, `@${intent} takes at most one argument and one policy:`);
    return;
  }
  const argument = positional[0];
  const argumentError = checkArgument(intent, argument);
  if (argumentError) {
    fail(lineNo, argumentError);
    return;
  }
  const policy = policyTokens[0] ? policyTokens[0].slice('policy:'.length) : undefined;
  if (policy !== undefined && !CV_SHOW_MD_V1_POLICIES.includes(policy)) {
    fail(lineNo, `unknown policy "${policy}"`);
    return;
  }
  const cue = { intent, target, argument, policy, wordIndex: scene.words.length, line: lineNo };
  if (intent === 'select') {
    if (scene.openSelect) {
      fail(lineNo, `nested @select (outer @select opened at line ${scene.openSelect.line})`);
      return;
    }
    scene.openSelect = cue;
    return;
  }
  scene.anchors.push(cue);
}

function checkArgument(intent, argument) {
  if (argument === undefined) {
    if (intent === 'media') return '@media needs a mode';
    if (intent === 'do') return '@do needs an action';
    return '';
  }
  if (['go', 'show'].includes(intent)) return `@${intent} takes no argument`;
  if (['mark', 'select'].includes(intent)) {
    if (argument === CV_SHOW_MD_V1_UNDERLINE) return '';
    return `@${intent} argument must be ${CV_SHOW_MD_V1_UNDERLINE}`;
  }
  if (intent === 'do') {
    return CV_SHOW_MD_V1_DO_ACTIONS.includes(argument) ? '' : `unknown @do action "${argument}"`;
  }
  return SHOW_MEDIA_MODES.includes(argument) ? '' : `unknown @media mode "${argument}"`;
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
    fail(scene.line, 'narration text differs from the recorded clip: re-record the scene or revert the text');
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
  for (const anchor of scene.anchors) {
    if (anchor.wordIndex >= scene.words.length) {
      fail(anchor.line, `@${anchor.intent} has no spoken word after it`);
    }
  }
  if (!scene.audio) fail(scene.line, 'scene with cues needs an @audio line');
  if (!scene.align) {
    fail(scene.line, 'scene with cues needs an @align line');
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
