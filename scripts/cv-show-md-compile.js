import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import {
  createPresentationAuthoringProject,
  createPresentationAuthoringProjectHashes,
} from 'symbiote-workspace/browser';

import { readShowCatalog } from './cv-show-md-catalog.js';
import { alignNarrationWords } from './cv-show-md-check-v1.js';

/**
 * Compiles the ShowMD catalog of one locale into the CV Show presentation authoring project
 * (docs/showmd-format.md, section 0). The catalog is the only source: narration comes from the scene words,
 * audio identity from the clip's `manifest.json` and Whisper alignment, cue cells from the cues with timing
 * defaults per intent. Output is deterministic for the same files.
 *
 * Speech waits for a cue: the scene clip is played as ranges of the same recording, split at the start of each
 * waiting cue's anchor word (Whisper word times; the file is not cut). The cue's scroll starts when the range
 * before its word ends, and the next range starts when the cue settles. `wait:no` runs a cue alongside speech.
 */

export const CV_SHOW_COMPILED_SCHEMA = 'workspace-presentation-authoring-project-v2';

const LAYERS = Object.freeze({
  narration: 'cv-show:layer:narration',
  focus: 'cv-show:layer:focus',
  annotation: 'cv-show:layer:annotation',
  interaction: 'cv-show:layer:interaction',
  state: 'cv-show:layer:state',
  audio: 'cv-show:layer:audio',
});

/** Show-wide settings the runtime reads; they are not scene content. */
const SHOW = Object.freeze({
  id: 'cv-show',
  revision: 1,
  persona: 'vladimir',
  personas: { vladimir: { name: 'Владимир', role: 'presenter' } },
  title: 'CV Show',
  conversationRevision: 'cv-show-agent-context-v1',
  runtimePolicy: {
    attention: {
      cursorCount: 1,
      cursorPersistent: true,
      exclusive: ['cursor', 'frame', 'native-selection', 'activation'],
    },
    audio: { detailVideo: 'static-frame-with-tour-speech', exclusive: true, shortVideo: 'static-frame-with-tour-speech' },
    branch: { preserves: ['mode', 'scene', 'position', 'playback', 'subject'], returnState: 'paused' },
    marker: { accumulatesWithinSeries: true, clearOnAttentionChange: true },
    ownership: { productScenario: 'cv', sharedRuntime: 'symbiote-ui' },
    userInteraction: { autoPause: 'meaningful-only', ignored: ['hover', 'pointer-move'], resumeAction: 'continue' },
  },
});

/**
 * Timing defaults per gesture (docs/showmd-format.md, section 0). A gesture duration is a budget: the player
 * admits a gesture only when its planned length fits, and a marker is drawn at a fixed arc speed, so a marker
 * budget is set by its shape. A scene-start cue runs before speech and the clip waits for it; its lead is its
 * gesture plus a fixed margin.
 */
export const CV_SHOW_COMPILE_TIMING = Object.freeze({
  setupMarginMs: 600,
  setupGestureMs: Object.freeze({ navigate: 5800, focus: 3050, select: 3150, click: 3300, annotation: 3050 }),
  speech: Object.freeze({
    focus: { leadMs: 1450, gestureDurationMs: 1200 },
    annotation: { leadMs: 1500, gestureDurationMs: 1200 },
    select: { leadMs: 950, gestureDurationMs: 650 },
    click: { leadMs: 1050, gestureDurationMs: 800 },
    navigate: { leadMs: 1050, gestureDurationMs: 800 },
  }),
  scroll: Object.freeze({ gestureDurationMs: 1000, leadBeforeGestureMs: 1200 }),
  // Marker budgets by shape: an oval goes around a whole block, an underline or arrow spans a line.
  markerGestureMs: Object.freeze({ oval: 3200, underline: 2000, arrow: 2000 }),
  markerSettleMs: 300,
  // A media montage holds each frame and clicks to the next one; its gesture covers every hold and click.
  montageFrameTravelMs: 900,
  quoteWords: 4,
});

const MARKERS = new Set(['oval', 'arrow', 'underline', 'route', 'parallel-route', 'number']);
const UNTIL = Object.freeze({ 'turn-end': { anchor: 'turn-end', offsetMs: 0 } });
const TRAILING_PUNCTUATION_RE = /[.,!?;:…»"')\]]+$/u;
const LEADING_PUNCTUATION_RE = /^[«"'([]+/u;
const SENTENCE_END_RE = /[.!?…]$/u;

/** Which refinement keys each intent accepts, and how a value is read. */
const OPTION_READERS = Object.freeze({
  safe: (value) => ['safePath', value],
  frames: (value) => ['frames', numberList(value)],
  final: (value) => ['finalFrame', integer(value)],
  hold: (value) => ['frameHoldMs', integer(value)],
  mode: (value) => ['mode', value],
  actions: (value) => ['actions', value.split(',')],
  persistent: (value) => ['persistent', value === 'true'],
  play: (value) => (value === 'settle' ? ['playOnSettle', true] : null),
});
const ANNOTATION_OPTIONS = new Set(['marker', 'series', 'label', 'intent', 'text']);

class CompileError extends Error {}

function integer(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new CompileError(`"${value}" is not an integer`);
  return number;
}

function numberList(value) {
  return value.split(',').map(integer);
}

/**
 * @param {{ root: string, locale: string }} options
 * @returns {{ project: Record<string, any> | null, errors: Array<{ file: string, line: number, message: string }> }}
 */
export function compileCvShowCatalog({ root, locale }) {
  const catalog = readShowCatalog(root);
  const errors = [...catalog.errors];
  const mains = catalog.scenes.filter((item) => item.locale === locale);
  if (!mains.length) errors.push({ file: locale, line: 1, message: `no scenes for locale "${locale}"` });
  if (errors.length) return { project: null, errors };

  const scenes = [];
  for (const main of mains) {
    scenes.push({ file: main.mainFile, frontmatter: main.frontmatter, scene: main.scene, parent: null, main });
  }
  for (const main of mains) {
    if (!main.details) continue;
    scenes.push({
      file: main.detailsFile,
      frontmatter: main.detailsFrontmatter,
      scene: main.details,
      parent: main.scene.id,
      main,
    });
  }

  const narrations = [];
  const cueCells = [];
  const assets = [];
  const entries = {};
  const directives = {};
  let story = null;
  for (const item of scenes) {
    const fail = (line, message) => errors.push({ file: item.file, line, message });
    try {
      const media = readSceneMedia(join(root, item.file), item.scene);
      story ??= media.story;
      const compiled = compileScene(item, fail, media);
      narrations.push(compiled.narration);
      cueCells.push(...compiled.cues, ...compiled.clips);
      Object.assign(directives, compiled.directives);
      assets.push({
        alignmentHash: media.alignedSequenceHash,
        contentHash: media.wavHash,
        durationMs: media.durationMs,
        id: `cv-show:audio:${item.scene.id}`,
        kind: 'audio',
        mediaType: 'audio/wav',
        sourceTimelineHash: media.timelineHash,
      });
      entries[item.scene.id] = sceneEntry(item, media);
    } catch (error) {
      if (!(error instanceof CompileError)) throw error;
      fail(item.scene.heading, error.message);
    }
  }
  if (errors.length) return { project: null, errors };

  const input = {
    assets,
    cells: [...narrations, ...cueCells],
    id: SHOW.id,
    layers: [
      { collisionDomainId: null, id: LAYERS.narration, kind: 'narration', name: 'Narration', visualOwnerId: null },
      gestureLayer(LAYERS.focus, 'focus', 'Focus'),
      gestureLayer(LAYERS.annotation, 'annotation', 'Annotation'),
      gestureLayer(LAYERS.interaction, 'interaction', 'Interaction'),
      { collisionDomainId: null, id: LAYERS.state, kind: 'state', name: 'State', visualOwnerId: null },
      { collisionDomainId: null, id: LAYERS.audio, kind: 'audio', name: 'Narration audio', visualOwnerId: null },
    ],
    policy: {
      collisionDomains: [{ exclusive: true, id: 'cv-show:presenter-gesture', name: 'CV Show presenter gesture' }],
      visualOwnerId: 'cv-show:presenter',
    },
    revision: SHOW.revision,
    schemaVersion: CV_SHOW_COMPILED_SCHEMA,
    script: {
      grounding: { sources: [] },
      locale,
      metadata: {
        cvShow: {
          contractRevision: story.contractRevision,
          conversationRevision: SHOW.conversationRevision,
          directives,
          entries,
          narrationLocale: story.narrationLocale,
          runtimePolicy: SHOW.runtimePolicy,
          storyVersion: story.version,
        },
      },
      personas: Object.fromEntries(Object.entries(SHOW.personas)
        .map(([id, persona]) => [id, { locale, ...persona }])),
      profile: 'full',
      source: 'cv-show-md-catalog',
      title: SHOW.title,
    },
  };
  const hashes = new Map(createPresentationAuthoringProjectHashes(createPresentationAuthoringProject(input))
    .cellHashes.map(({ cellId, hash }) => [cellId, hash]));
  for (const [id, entry] of Object.entries(entries)) {
    entry.media.sourceNarrationCellHash = hashes.get(`cv-show:narration:${id}`);
  }
  createPresentationAuthoringProject(input);
  return { project: input, errors };
}

function gestureLayer(id, kind, name) {
  return { collisionDomainId: 'cv-show:presenter-gesture', id, kind, name, visualOwnerId: 'cv-show:presenter' };
}

/**
 * The clip identity the runtime checks: hashes of the master WAV, the aligned sequence and its timeline.
 * They come from the release `manifest.json` next to `clips/`; the subtitle is the recognized transcript.
 */
export function readSceneMedia(file, scene) {
  if (!scene.audio || !scene.align) throw new CompileError('scene needs @audio and @align');
  const audioFile = resolve(dirname(file), scene.audio.path);
  const releaseDir = dirname(dirname(audioFile));
  const manifestFile = join(releaseDir, 'manifest.json');
  if (!existsSync(manifestFile)) throw new CompileError(`manifest.json not found next to ${scene.audio.path}`);
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const clip = manifest.clips?.find((item) => item.id === scene.id);
  if (!clip) throw new CompileError(`manifest.json has no clip "${scene.id}"`);
  const aligned = JSON.parse(readFileSync(resolve(dirname(file), scene.align.path), 'utf8'));
  if (aligned.hash !== clip.alignedSequenceHash) {
    throw new CompileError(`@align file is not the aligned sequence of clip "${scene.id}"`);
  }
  return {
    story: manifest.story,
    wavHash: `sha256:${clip.masterWavSha256}`,
    durationMs: clip.masterDurationMs,
    alignedSequenceHash: clip.alignedSequenceHash,
    alignmentFileHash: `sha256:${clip.alignedSequenceSha256}`,
    timelineHash: clip.timelineHash,
    subtitle: aligned.turns.map((turn) => turn.transcript).join(' ').replace(/\s+/gu, ' ').trim(),
    words: aligned.turns.flatMap((turn) => (turn.words || []).map((word) => ({
      text: word.text,
      startMs: Number(word.startMs),
      endMs: Number(word.endMs),
    }))),
  };
}

function sceneEntry(item, media) {
  const { frontmatter, parent, main } = item;
  const isBranch = Boolean(parent);
  const chat = { text: frontmatter.chat ?? '' };
  if (!chat.text) throw new CompileError('frontmatter needs chat:');
  if (!isBranch && main.details) {
    if (!frontmatter.actionLabel) throw new CompileError('a scene with details.show.md needs actionLabel:');
    chat.actionLabel = frontmatter.actionLabel;
  }
  return {
    branchId: !isBranch && main.details ? main.details.id : null,
    chat: Object.fromEntries(Object.entries(chat).sort(([a], [b]) => a.localeCompare(b))),
    media: {
      durationMilliseconds: media.durationMs,
      sourceAlignedSequenceHash: media.alignedSequenceHash,
      sourceAlignmentFileHash: media.alignmentFileHash,
      sourceNarrationCellHash: '',
      sourceTimelineHash: media.timelineHash,
      wavHash: media.wavHash,
    },
    period: isBranch ? null : frontmatter.period ?? null,
    projectId: isBranch ? null : frontmatter.projectId ?? null,
    return: isBranch
      ? {
          anchor: `short.after.${item.scene.id.replace(/-details$/u, '')}`,
          replayCompletedSpeech: false,
          resume: 'paused',
        }
      : null,
    subtitle: media.subtitle,
    title: isBranch ? null : frontmatter.title ?? null,
  };
}

/**
 * @param {{ scene: any, parent: string | null }} item
 */
function compileScene(item, fail, media) {
  const { scene } = item;
  const id = scene.id;
  const text = scene.words.map((word) => word.text).join(' ');
  const offsets = [];
  let cursor = 0;
  for (const word of scene.words) {
    offsets.push(cursor);
    cursor += word.text.length + 1;
  }
  const narration = {
    dependsOn: [],
    id: `cv-show:narration:${id}`,
    kind: 'narration',
    layerId: LAYERS.narration,
    turn: {
      claims: [],
      dialogueAct: item.frontmatter.act ?? 'explain',
      id,
      persona: SHOW.persona,
      ...(item.parent ? { replyTo: item.parent } : {}),
      sourceRefs: [],
      text,
    },
    turnId: id,
  };

  const cues = [];
  const directives = {};
  const setupIds = [];
  let navigationId = null;
  let index = 0;
  const anchors = [...scene.anchors].sort((a, b) => a.wordIndex - b.wordIndex || a.line - b.line);
  // The player runs one setup cue per scene before speech; every later cue waits for it, or for the latest
  // navigation, so a target is looked up on the page it belongs to.
  const setupCount = anchors.filter((anchor) => anchor.wordIndex === 0).length;
  if (setupCount !== 1) {
    fail(scene.heading, `scene needs exactly one command before its first word (found ${setupCount})`);
  }
  const wordStartMs = alignNarrationWords(scene.words, media.words).startMs;
  const waits = [];
  for (const anchor of anchors) {
    index += 1;
    const cellId = `cv-show:cue:${id}.${String(index).padStart(2, '0')}`;
    let built;
    try {
      built = buildCue(anchor, cellId, {
        id,
        text,
        words: scene.words,
        offsets,
        navigationId: navigationId ?? setupIds[0] ?? null,
      });
    } catch (error) {
      if (!(error instanceof CompileError)) throw error;
      fail(anchor.line, error.message);
      continue;
    }
    cues.push(...built.cells);
    directives[cellId] = { policy: anchor.policy ?? 'required', refinements: built.refinements };
    if (built.setup) setupIds.push(cellId);
    if (built.navigates) navigationId = cellId;
    if (built.waits) waits.push({ cellId, scroll: built.cells[0], atMs: wordStartMs[anchor.wordIndex] });
  }
  return { narration, cues, directives, clips: speechRanges(id, media, setupIds, waits) };
}

/**
 * Splits the scene recording at the anchor words of the cues speech waits for. Range k ends at the anchor of the
 * k-th waiting cue; that cue's scroll waits for the range to end, and range k+1 waits for the cue to settle.
 * Cues whose words start at the same time share one boundary.
 */
function speechRanges(id, media, setupIds, waits) {
  const boundaries = [];
  for (const wait of waits) {
    const last = boundaries.at(-1);
    if (last && last.atMs === wait.atMs) last.cues.push(wait);
    else boundaries.push({ atMs: wait.atMs, cues: [wait] });
  }
  const clips = [];
  let startMs = 0;
  let after = setupIds.map((cellId) => ({ barrier: 'settled', cellId }));
  const range = (endMs) => {
    const clip = {
      audio: { assetId: `cv-show:audio:${id}`, sourceInMs: startMs, sourceOutMs: endMs },
      dependsOn: after,
      id: `cv-show:audio-clip:${id}:${String(clips.length + 1).padStart(2, '0')}`,
      kind: 'audio-clip',
      layerId: LAYERS.audio,
      timing: { at: { anchor: 'turn-start', offsetMs: startMs } },
      turnId: id,
    };
    clips.push(clip);
    return clip;
  };
  for (const boundary of boundaries) {
    if (boundary.atMs <= startMs || boundary.atMs >= media.durationMs) {
      throw new CompileError(`speech range at ${boundary.atMs} ms is outside the clip or not after the previous one`);
    }
    const clip = range(boundary.atMs);
    for (const wait of boundary.cues) wait.scroll.dependsOn = [{ barrier: 'ended', cellId: clip.id }];
    startMs = boundary.atMs;
    after = boundary.cues.map(({ cellId }) => ({ barrier: 'settled', cellId }));
  }
  range(media.durationMs);
  return clips;
}

/**
 * One cue becomes its visible cell, preceded by a scroll that brings the target into view during speech.
 * A cue before the first word is scene setup: it runs at turn start without a scroll and the clip waits for it.
 */
function buildCue(anchor, cellId, scene) {
  const { options } = anchor;
  const refinements = {};
  const annotation = {};
  let until = null;
  for (const [key, value] of Object.entries(options)) {
    if (key === 'wait') {
      if (value !== 'no') throw new CompileError(`unknown wait:${value} (only wait:no)`);
      continue;
    }
    if (key === 'until') {
      if (!UNTIL[value]) throw new CompileError(`unknown until:${value}`);
      until = UNTIL[value];
      continue;
    }
    if (anchor.intent === 'mark' && ANNOTATION_OPTIONS.has(key)) {
      annotation[key] = value;
      continue;
    }
    if (anchor.intent === 'select' && key === 'text') {
      refinements.occurrence = 1;
      refinements.quote = value;
      continue;
    }
    const reader = OPTION_READERS[key];
    const pair = reader?.(value);
    if (!pair) throw new CompileError(`@${anchor.intent} does not take ${key}:${value}`);
    refinements[pair[0]] = pair[1];
  }

  const visible = visibleCue(anchor, annotation);
  const setup = anchor.wordIndex === 0;
  const base = { targetId: anchor.target };
  if (setup) {
    const gesture = CV_SHOW_COMPILE_TIMING.setupGestureMs[visible.timingKey];
    return {
      setup: true,
      navigates: visible.navigates,
      refinements,
      cells: [{
        cue: { ...visible.cue, ...base },
        dependsOn: [],
        id: cellId,
        kind: 'cue',
        layerId: visible.layerId,
        timing: {
          at: { anchor: 'turn-start', offsetMs: 0 },
          gestureDurationMs: gesture,
          leadMs: gesture + CV_SHOW_COMPILE_TIMING.setupMarginMs,
          settleBy: 'anchor',
          until,
        },
        turnId: scene.id,
      }],
    };
  }

  const at = speechAnchor(anchor, scene);
  const timing = { ...CV_SHOW_COMPILE_TIMING.speech[visible.timingKey] };
  const markerGesture = CV_SHOW_COMPILE_TIMING.markerGestureMs[visible.cue.annotation?.marker];
  if (markerGesture) {
    timing.gestureDurationMs = markerGesture;
    timing.leadMs = markerGesture + CV_SHOW_COMPILE_TIMING.markerSettleMs;
  }
  if (Array.isArray(refinements.frames) && refinements.frameHoldMs) {
    timing.gestureDurationMs = refinements.frames.length
      * (refinements.frameHoldMs + CV_SHOW_COMPILE_TIMING.montageFrameTravelMs);
  }
  const scrollId = `${cellId}:scroll`;
  const scroll = {
    cue: { interaction: { reversible: false, type: 'scroll' }, kind: 'interaction', ...base },
    dependsOn: scene.navigationId ? [{ barrier: 'settled', cellId: scene.navigationId }] : [],
    id: scrollId,
    kind: 'cue',
    layerId: LAYERS.interaction,
    timing: {
      at,
      gestureDurationMs: CV_SHOW_COMPILE_TIMING.scroll.gestureDurationMs,
      leadMs: timing.leadMs + CV_SHOW_COMPILE_TIMING.scroll.leadBeforeGestureMs,
      settleBy: 'none',
      until: null,
    },
    turnId: scene.id,
  };
  return {
    setup: false,
    navigates: visible.navigates,
    waits: options.wait !== 'no',
    refinements,
    cells: [scroll, {
      cue: { ...visible.cue, ...base },
      dependsOn: [{ barrier: 'settled', cellId: scrollId }],
      id: cellId,
      kind: 'cue',
      layerId: visible.layerId,
      timing: { at, gestureDurationMs: timing.gestureDurationMs, leadMs: timing.leadMs, settleBy: 'none', until },
      turnId: scene.id,
    }],
  };
}

function interaction(type) {
  return { interaction: { reversible: false, type }, kind: 'interaction' };
}

function visibleCue(anchor, annotation) {
  switch (anchor.intent) {
    case 'go':
      return { cue: interaction('navigate'), layerId: LAYERS.interaction, timingKey: 'navigate', navigates: true };
    case 'show':
      return { cue: { focus: { mode: 'frame' }, kind: 'focus' }, layerId: LAYERS.focus, timingKey: 'focus' };
    case 'select':
      return { cue: interaction('select'), layerId: LAYERS.interaction, timingKey: 'select' };
    case 'do':
    case 'media':
      return { cue: interaction('click'), layerId: LAYERS.interaction, timingKey: 'click' };
    case 'mark': {
      const marker = anchor.argument === 'as:underline' ? 'underline' : annotation.marker;
      if (marker !== undefined && !MARKERS.has(marker)) throw new CompileError(`unknown marker:${marker}`);
      const payload = {
        intent: annotation.intent ?? (marker === 'arrow' ? 'pointer' : 'emphasize'),
        ...(marker ? { marker } : {}),
        ...(annotation.label ? { label: annotation.label } : {}),
        ...(annotation.series ? { series: annotation.series } : {}),
        ...(annotation.text ? { occurrence: 1, quote: annotation.text } : {}),
      };
      return { cue: { annotation: payload, kind: 'annotation' }, layerId: LAYERS.annotation, timingKey: 'annotation' };
    }
    default:
      throw new CompileError(`@${anchor.intent} has no compiled form`);
  }
}

/**
 * The runtime finds a speech anchor as a substring of the turn text. The quote is the selected phrase, or the
 * first words from the anchor word up to the end of its sentence; occurrence counts earlier matches.
 */
function speechAnchor(anchor, scene) {
  const { words, text, offsets } = scene;
  const end = anchor.endWordIndex ?? Math.min(words.length, anchor.wordIndex + CV_SHOW_COMPILE_TIMING.quoteWords);
  const picked = [];
  for (let index = anchor.wordIndex; index < end; index += 1) {
    picked.push(words[index].text);
    if (anchor.endWordIndex === null && SENTENCE_END_RE.test(words[index].text)) break;
  }
  const quote = picked.join(' ').replace(TRAILING_PUNCTUATION_RE, '').replace(LEADING_PUNCTUATION_RE, '');
  if (!quote) throw new CompileError(`@${anchor.intent} anchor word has no text`);
  const start = offsets[anchor.wordIndex] + (picked.join(' ').length - picked.join(' ')
    .replace(LEADING_PUNCTUATION_RE, '').length);
  let occurrence = 0;
  let from = 0;
  for (;;) {
    const found = text.indexOf(quote, from);
    if (found < 0 || found > start) break;
    occurrence += 1;
    from = found + Math.max(1, quote.length);
  }
  if (occurrence < 1) throw new CompileError(`@${anchor.intent} anchor "${quote}" is not found in the narration`);
  return { anchor: 'speech', edge: 'start', occurrence, offsetMs: 0, quote };
}
