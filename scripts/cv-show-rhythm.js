import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  parsePortfolioArticleBlocks,
  PORTFOLIO_ARTICLE_MEDIA_PLACEMENTS,
} from '../src/static-pages/data/portfolioArticleMedia.js';
import { PORTFOLIO_MEDIA_CATALOG } from '../src/static-pages/data/portfolioMediaCatalog.js';
import { readShowCatalog } from './cv-show-md-catalog.js';
import { alignNarrationWords } from './cv-show-md-check-v1.js';
import { CV_SHOW_COMPILE_TIMING, readSceneMedia } from './cv-show-md-compile.js';

/**
 * Rhythm report of the CV Show (docs/showmd-format.md, section 6). It does not play the show: it places every
 * event on its spoken word with the Whisper word times and reports where the tour can be improved — events too
 * short to be seen, long stretches without events against the tour's own pace, scene density, speech pauses and
 * pauses inside a phrase, events on service words, and jumps back up the page; and by meaning — an event whose
 * spoken words share nothing with its target block, runs of the same event, article blocks and media the tour
 * never shows, and a branch that repeats its scene. Hints, not errors: each has
 * `file:line`, a measure and a suggestion, so an agent can move or add events.
 */

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
export const CV_SHOW_RHYTHM_CATALOG = join(REPO_ROOT, 'src/static-pages/copy-cv-show-md');
export const CV_SHOW_RHYTHM_PROJECTS = join(REPO_ROOT, 'src/static-pages/copy-content/projects');

/** Thresholds of the report. Relative ones are multiples of the tour's median step between events. */
export const CV_SHOW_RHYTHM_RULES = Object.freeze({
  // Time an event needs on screen before the next one to be noticed, by intent.
  dwellMs: Object.freeze({ go: 3000, show: 2500, mark: 2000, select: 2000, do: 1500, media: 2000 }),
  // A stretch without events is a void when it is this many tour median steps long and at least voidFloorMs.
  voidStepFactor: 2.5,
  voidFloorMs: 10_000,
  // A scene is dense when its median step is below this share of the tour median step; sparse when it has fewer
  // events per minute than this share of the tour median (scenes shorter than sparseMinMs are not judged).
  denseStepFactor: 0.5,
  sparseFactor: 0.5,
  sparseMinMs: 40_000,
  // Share of the scene spent with speech stopped for gestures.
  pauseShare: 0.2,
  // Words around an anchor searched for a better word.
  searchWords: 4,
  // Speech around an anchor compared with the target block: words before and after the anchor word.
  topicBeforeWords: 8,
  topicAfterWords: 16,
  // Stem length for comparing speech with block text (a crude stem that survives Russian endings).
  stemLength: 5,
  // Events of one intent in a row that count as monotony.
  monotonyRun: 4,
  // A jump back over this many blocks is important; a step back to the neighbouring block is a hint.
  backtrackBlocks: 2,
  // Unused blocks and media listed in one hint.
  unusedListed: 6,
});

const PHRASE_END_RE = /[.!?…:;,—–]$/u;
const STOP_WORDS = new Set([
  'и', 'а', 'но', 'или', 'это', 'этот', 'эта', 'эти', 'в', 'во', 'на', 'с', 'со', 'по', 'к', 'ко', 'о', 'об',
  'из', 'за', 'для', 'до', 'от', 'при', 'про', 'что', 'чтобы', 'как', 'так', 'же', 'ли', 'бы', 'не', 'ни', 'я',
  'мы', 'он', 'она', 'они', 'оно', 'его', 'её', 'ее', 'их', 'то', 'там', 'тут', 'здесь', 'все', 'всё', 'уже',
  'ещё', 'еще', 'был', 'была', 'было', 'были', 'есть', 'мне', 'меня', 'у', 'где', 'когда', 'который', 'которая',
  'которые', 'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'it', 'this', 'that', 'is', 'was',
  'with', 'at', 'by', 'from', 'as', 'el', 'la', 'los', 'las', 'de', 'y', 'en', 'un', 'una', 'que', 'con', 'por',
]);

const median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const seconds = (ms) => `${(ms / 1000).toFixed(1)} с`;
const normalize = (text) => String(text).toLocaleLowerCase('ru').replace(/[^\p{L}\p{N}]/gu, '');

/** Blocks of a project article in one locale, in page order: `[{ id, markdown }]`. */
function articleBlocks(projectsRoot, slug, locale, cache) {
  const key = `${slug}/${locale}`;
  if (!cache.has(key)) {
    const file = join(projectsRoot, slug, `${locale}.md`);
    const blocks = existsSync(file) ? parsePortfolioArticleBlocks(readFileSync(file, 'utf8')) : [];
    cache.set(key, blocks.filter(({ id }) => id));
  }
  return cache.get(key);
}

function blockOrder(projectsRoot, slug, locale, cache) {
  return articleBlocks(projectsRoot, slug, locale, cache).map(({ id }) => id);
}

/** Content stems of a text: lower-case words without service words, cut to `stemLength`. */
function stems(text) {
  const result = new Set();
  for (const raw of String(text).split(/\s+/u)) {
    const word = normalize(raw);
    if (word.length < 4 || STOP_WORDS.has(word)) continue;
    result.add(word.slice(0, CV_SHOW_RHYTHM_RULES.stemLength));
  }
  return result;
}

/** Position of a target on its project page: `{ slug, index }`, or null when the target is not an article block. */
function pagePosition(target, projectsRoot, locale, cache) {
  let slug;
  let block;
  const article = /^article\.([a-z0-9-]+)\.([a-z0-9-]+)$/u.exec(target);
  if (article) [, slug, block] = article;
  const media = /^media\/([a-z0-9-]+)\//u.exec(target);
  if (media) {
    slug = media[1];
    block = PORTFOLIO_ARTICLE_MEDIA_PLACEMENTS[slug]?.[target];
  }
  if (!slug || !block) return null;
  const index = blockOrder(projectsRoot, slug, locale, cache).indexOf(block);
  return index < 0 ? null : { slug, block, index };
}

/** Index of the nearest word within `searchWords` of `from` that satisfies `accept`, or -1. */
function nearestWord(words, from, accept, { min = 1 } = {}) {
  for (let distance = 0; distance <= CV_SHOW_RHYTHM_RULES.searchWords; distance += 1) {
    for (const index of [from + distance, from - distance]) {
      if (index >= min && index < words.length && accept(index)) return index;
    }
  }
  return -1;
}

/**
 * Scene events: every cue after the first word, placed at its anchor word time. The setup cue (before the first
 * word) runs before speech and is not part of the rhythm.
 */
function sceneEvents(scene, startMs) {
  return scene.anchors
    .filter((anchor) => anchor.wordIndex > 0 && anchor.wordIndex < scene.words.length)
    .map((anchor) => ({
      intent: anchor.intent,
      target: anchor.target,
      line: anchor.line,
      wordIndex: anchor.wordIndex,
      atMs: startMs[anchor.wordIndex],
      waits: anchor.options?.wait !== 'no',
      frames: anchor.options?.frames ? anchor.options.frames.split(',').length : 0,
      holdMs: Number(anchor.options?.hold) || 0,
    }))
    .sort((a, b) => a.atMs - b.atMs || a.line - b.line);
}

/** Estimated time speech stops for a waiting event: its scroll plus its gesture. */
function pauseMs(event) {
  const timing = CV_SHOW_COMPILE_TIMING;
  if (event.frames && event.holdMs) return timing.scroll.gestureDurationMs + event.frames * (event.holdMs + timing.montageFrameTravelMs);
  const key = { go: 'navigate', show: 'focus', mark: 'annotation', select: 'select', do: 'click', media: 'click' }[event.intent];
  return timing.scroll.gestureDurationMs + (timing.speech[key]?.gestureDurationMs ?? 0);
}

/**
 * @param {{ root?: string, projectsRoot?: string, locale?: string }} [options]
 * @returns {{ scenes: any[], hints: any[], tour: { medianStepMs: number, medianDensity: number } }}
 */
export function analyzeCvShowRhythm({
  root = CV_SHOW_RHYTHM_CATALOG,
  projectsRoot = CV_SHOW_RHYTHM_PROJECTS,
  locale = 'ru',
} = {}) {
  const catalog = readShowCatalog(root);
  const items = [];
  for (const main of catalog.scenes.filter((scene) => scene.locale === locale)) {
    const projectSlug = /^projects\/([a-z0-9-]+)$/u.exec(main.frontmatter.projectId || '')?.[1] ?? null;
    items.push({ file: main.mainFile, scene: main.scene, kind: 'main', parent: null, projectSlug });
    if (main.details) {
      items.push({ file: main.detailsFile, scene: main.details, kind: 'details', parent: main.scene.id, projectSlug });
    }
  }

  const scenes = [];
  for (const item of items) {
    const media = readSceneMedia(join(root, item.file), item.scene);
    const startMs = alignNarrationWords(item.scene.words, media.words).startMs;
    const events = sceneEvents(item.scene, startMs);
    const steps = [];
    for (let index = 1; index < events.length; index += 1) steps.push(events[index].atMs - events[index - 1].atMs);
    scenes.push({ ...item, id: item.scene.id, durationMs: media.durationMs, events, steps, startMs });
  }

  const tourSteps = scenes.flatMap(({ steps }) => steps);
  const medianStepMs = median(tourSteps);
  const densities = scenes.map((scene) => scene.events.length / (scene.durationMs / 60_000));
  const medianDensity = median(densities);
  const voidMs = Math.max(CV_SHOW_RHYTHM_RULES.voidFloorMs, medianStepMs * CV_SHOW_RHYTHM_RULES.voidStepFactor);
  const pageCache = new Map();
  const hints = [];

  scenes.forEach((scene) => {
    const { events, file, durationMs, startMs } = scene;
    const words = scene.scene.words;
    const hint = (severity, kind, line, measure, suggestion) => hints.push({
      scene: scene.id, file, line, severity, kind, measure, suggestion,
    });
    const wordAt = (index) => `«${words[index].text.replace(/[.,!?;:…»"]+$/u, '')}» (строка ${words[index].line})`;
    const phraseStart = (index) => index === 0 || PHRASE_END_RE.test(words[index - 1].text);
    const contentWord = (index) => !STOP_WORDS.has(normalize(words[index].text));

    // 1. Too short: the next event (or the scene end) comes before this one can be seen.
    events.forEach((event, index) => {
      const next = events[index + 1];
      const windowMs = (next ? next.atMs : durationMs) - event.atMs;
      const dwell = event.frames && event.holdMs
        ? event.frames * event.holdMs
        : CV_SHOW_RHYTHM_RULES.dwellMs[event.intent] ?? 2000;
      if (windowMs >= dwell) return;
      hint('warn', 'short', event.line, `окно ${seconds(windowMs)} при минимуме ${seconds(dwell)} для @${event.intent}`,
        'отодвинуть следующее событие или объединить с ним');
    });

    // 2. Voids: a stretch of speech without events, against the tour pace and the scene's own pace.
    const sceneMedianStep = median(scene.steps) || medianStepMs;
    const stretches = [];
    const firstMs = events.length ? events[0].atMs : durationMs;
    stretches.push({ fromMs: 0, toMs: firstMs, where: 'начало сцены', line: scene.scene.heading });
    events.forEach((event, index) => {
      const toMs = events[index + 1]?.atMs ?? durationMs;
      stretches.push({ fromMs: event.atMs, toMs, where: index + 1 < events.length ? 'между событиями' : 'хвост сцены', line: event.line });
    });
    for (const stretch of stretches) {
      const lengthMs = stretch.toMs - stretch.fromMs;
      if (lengthMs < voidMs || lengthMs < sceneMedianStep * 2) continue;
      const middleMs = (stretch.fromMs + stretch.toMs) / 2;
      let candidate = -1;
      for (let index = 1; index < words.length; index += 1) {
        if (startMs[index] <= stretch.fromMs + 2000 || startMs[index] >= stretch.toMs - 2000) continue;
        if (!phraseStart(index) || !contentWord(index)) continue;
        if (candidate < 0 || Math.abs(startMs[index] - middleMs) < Math.abs(startMs[candidate] - middleMs)) candidate = index;
      }
      hint('warn', 'void', stretch.line,
        `${stretch.where}: ${seconds(lengthMs)} без событий при обычном шаге ${seconds(medianStepMs)}`,
        candidate >= 0 ? `добавить событие на слово ${wordAt(candidate)}` : 'добавить событие в середине участка');
    }

    // 3. Density against the tour.
    const density = scene.events.length / (durationMs / 60_000);
    scene.density = density;
    if (durationMs >= CV_SHOW_RHYTHM_RULES.sparseMinMs && density < medianDensity * CV_SHOW_RHYTHM_RULES.sparseFactor) {
      hint('info', 'sparse', scene.scene.heading,
        `${density.toFixed(1)} событий/мин при медиане тура ${medianDensity.toFixed(1)}`, 'сцена статична: добавить события');
    }
    if (scene.steps.length >= 2 && sceneMedianStep < medianStepMs * CV_SHOW_RHYTHM_RULES.denseStepFactor) {
      hint('info', 'dense', scene.scene.heading,
        `шаг между событиями ${seconds(sceneMedianStep)} при медиане тура ${seconds(medianStepMs)}`,
        'сцена перегружена: убрать или объединить события');
    }

    // 4. Speech pauses: their share of the scene, and pauses that cut a phrase.
    const pausedMs = events.filter(({ waits }) => waits).reduce((sum, event) => sum + pauseMs(event), 0);
    scene.pausedMs = pausedMs;
    const share = pausedMs / (durationMs + pausedMs);
    if (share > CV_SHOW_RHYTHM_RULES.pauseShare) {
      hint('info', 'pauses', scene.scene.heading,
        `речь стоит ${seconds(pausedMs)} (${Math.round(share * 100)} % сцены)`,
        'часть событий без паузы: wait:no для иллюстраций, меньше остановок подряд');
    }
    // Only where a phrase start is close enough to move to: an anchor on the word that names the target is often
    // mid-phrase on purpose.
    for (const event of events) {
      if (!event.waits || phraseStart(event.wordIndex)) continue;
      const better = nearestWord(words, event.wordIndex, (index) => phraseStart(index) && contentWord(index));
      if (better < 0) continue;
      hint('info', 'mid-phrase', event.line, `пауза речи посреди фразы перед ${wordAt(event.wordIndex)}`,
        `перенести на начало фразы: ${wordAt(better)}`);
    }

    // 5. Weak anchors: an event on a service word.
    for (const event of events) {
      if (contentWord(event.wordIndex)) continue;
      // The word that names the target usually follows the service word, so look forward only.
      let better = -1;
      for (let index = event.wordIndex + 1; index < Math.min(words.length, event.wordIndex + 4); index += 1) {
        if (contentWord(index)) { better = index; break; }
      }
      hint('info', 'weak-anchor', event.line, `событие на служебном слове ${wordAt(event.wordIndex)}`,
        better >= 0 ? `поставить на ${wordAt(better)}` : 'поставить на слово, которое называет цель');
    }

    // 8. Jumps back up a project page: consecutive targets of one article out of block order.
    let previous = null;
    for (const event of events) {
      const position = pagePosition(event.target, projectsRoot, locale, pageCache);
      if (!position) continue;
      if (previous && previous.slug === position.slug && position.index < previous.index) {
        // A step back to the neighbouring block is a small scroll; a jump over blocks moves the reader across the page.
        const distance = previous.index - position.index;
        hint(distance >= CV_SHOW_RHYTHM_RULES.backtrackBlocks ? 'warn' : 'info', 'backtrack', event.line,
          `назад по странице ${position.slug} на ${distance} бл.: «${position.block}» после «${previous.block}»`,
          'переставить события в порядке блоков страницы или выбрать цель ниже по странице');
      }
      previous = position;
    }

    // 6. Target and speech: the words around the anchor share nothing with the target block's text.
    for (const event of events) {
      const position = pagePosition(event.target, projectsRoot, locale, pageCache);
      if (!position) continue;
      const block = articleBlocks(projectsRoot, position.slug, locale, pageCache)[position.index];
      const blockStems = stems(block.markdown);
      const around = words.slice(
        Math.max(0, event.wordIndex - CV_SHOW_RHYTHM_RULES.topicBeforeWords),
        event.wordIndex + CV_SHOW_RHYTHM_RULES.topicAfterWords,
      ).map(({ text }) => text).join(' ');
      const shared = [...stems(around)].filter((stem) => blockStems.has(stem));
      if (shared.length) continue;
      // A better place is a phrase start on a content word whose phrase shares at least two stems with the block.
      let best = -1;
      let bestShared = 1;
      for (let index = 1; index < words.length; index += 1) {
        if (!phraseStart(index) || !contentWord(index)) continue;
        const phrase = words.slice(index, index + CV_SHOW_RHYTHM_RULES.topicAfterWords).map(({ text }) => text).join(' ');
        const count = [...stems(phrase)].filter((stem) => blockStems.has(stem)).length;
        if (count > bestShared) {
          best = index;
          bestShared = count;
        }
      }
      hint('info', 'off-topic', event.line,
        `рядом с якорем ${wordAt(event.wordIndex)} нет слов из блока «${position.block}»`,
        best >= 0 && best !== event.wordIndex
          ? `перенести туда, где речь о блоке: ${wordAt(best)}`
          : 'выбрать цель, о которой говорит речь');
    }

    // 7. Monotony: a run of the same intent, or the same target twice in a row.
    let run = 1;
    events.forEach((event, index) => {
      const previous = events[index - 1];
      if (previous && previous.target === event.target) {
        hint('info', 'repeat-target', event.line, `та же цель «${event.target}», что у предыдущего события`,
          'объединить с предыдущим или показать другую цель');
      }
      run = previous && previous.intent === event.intent ? run + 1 : 1;
      if (run === CV_SHOW_RHYTHM_RULES.monotonyRun) {
        hint('info', 'monotony', event.line, `${run} события @${event.intent} подряд`,
          'сменить намерение у части событий: маркер, выделение, нажатие');
      }
    });
  });

  // 9. Material the tour never shows: blocks and media of a scene's project not targeted in the scene or its branch.
  const targetsByProject = new Map();
  for (const scene of scenes) {
    if (!scene.projectSlug) continue;
    const set = targetsByProject.get(scene.projectSlug) ?? new Set();
    for (const anchor of scene.scene.anchors) set.add(anchor.target);
    targetsByProject.set(scene.projectSlug, set);
  }
  for (const scene of scenes.filter(({ kind, projectSlug }) => kind === 'main' && projectSlug)) {
    const slug = scene.projectSlug;
    const used = targetsByProject.get(slug);
    const shownBlocks = new Set();
    for (const target of used) {
      const position = pagePosition(target, projectsRoot, locale, pageCache);
      if (position?.slug === slug && target.startsWith('article.')) shownBlocks.add(position.block);
    }
    const blocks = articleBlocks(projectsRoot, slug, locale, pageCache)
      .map(({ id }) => id)
      .filter((id) => !shownBlocks.has(id));
    const media = PORTFOLIO_MEDIA_CATALOG
      .map(({ id }) => id)
      .filter((id) => id.startsWith(`media/${slug}/`) && !used.has(id));
    const unused = [...blocks.map((id) => `article.${slug}.${id}`), ...media];
    if (!unused.length) continue;
    const listed = unused.slice(0, CV_SHOW_RHYTHM_RULES.unusedListed).join(', ');
    const more = unused.length > CV_SHOW_RHYTHM_RULES.unusedListed
      ? ` и ещё ${unused.length - CV_SHOW_RHYTHM_RULES.unusedListed}` : '';
    hints.push({
      scene: scene.id,
      file: scene.file,
      line: scene.scene.heading,
      severity: 'info',
      kind: 'unused',
      measure: `не показано ни в сцене, ни в ветке: ${listed}${more}`,
      suggestion: 'кандидаты на новые события: поставить там, где речь о них',
    });
  }

  // 10. A branch that repeats its scene: details events on targets the main scene already showed.
  for (const branch of scenes.filter(({ kind }) => kind === 'details')) {
    const main = scenes.find(({ id }) => id === branch.parent);
    const shown = new Set(main.events.map(({ target }) => target));
    for (const event of branch.events) {
      if (!shown.has(event.target)) continue;
      hints.push({
        scene: branch.id,
        file: branch.file,
        line: event.line,
        severity: 'info',
        kind: 'branch-repeat',
        measure: `цель «${event.target}» уже показана в основной сцене`,
        suggestion: 'показать в ветке то, чего нет в основной сцене',
      });
    }
  }

  return {
    tour: { medianStepMs, medianDensity, voidMs },
    scenes: scenes.map(({ id, file, kind, durationMs, events, density, pausedMs }) => ({
      id, file, kind, durationMs, events: events.length, density, pausedMs,
    })),
    hints,
  };
}

const SEVERITY_ORDER = { warn: 0, info: 1 };

/** Human summary: tour pace, then each scene with its hints. */
export function formatCvShowRhythm(report) {
  const lines = [
    `CV Show rhythm: ${report.scenes.length} сцен, шаг между событиями — медиана ${seconds(report.tour.medianStepMs)}, `
      + `плотность — медиана ${report.tour.medianDensity.toFixed(1)}/мин, пустота от ${seconds(report.tour.voidMs)}`,
  ];
  for (const scene of report.scenes) {
    const hints = report.hints.filter((hint) => hint.scene === scene.id)
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.line - b.line);
    const minutes = `${Math.floor(scene.durationMs / 60_000)}:${String(Math.round(scene.durationMs / 1000) % 60).padStart(2, '0')}`;
    lines.push('', `${scene.file} · ${minutes} · ${scene.events} событий · ${scene.density.toFixed(1)}/мин · `
      + `паузы ${seconds(scene.pausedMs)}`);
    for (const hint of hints) {
      lines.push(`  ${hint.severity === 'warn' ? '!' : '·'} ${hint.file}:${hint.line} [${hint.kind}] ${hint.measure} → ${hint.suggestion}`);
    }
  }
  const warn = report.hints.filter(({ severity }) => severity === 'warn').length;
  lines.push('', `Итого: ${report.hints.length} подсказок, из них ${warn} важных.`);
  return `${lines.join('\n')}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const report = analyzeCvShowRhythm();
  process.stdout.write(process.argv.includes('--json')
    ? `${JSON.stringify(report, null, 2)}\n`
    : formatCvShowRhythm(report));
}

