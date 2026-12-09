import {
  COMPILED_PROJECT_SCHEMA,
  DEFAULT_COMPILE_TIMING,
  compileShowCatalog,
  readSceneMedia,
} from 'robla';
import {
  createPresentationAuthoringProject,
  createPresentationAuthoringProjectHashes,
} from 'symbiote-workspace/browser';

export const CV_SHOW_COMPILED_SCHEMA = COMPILED_PROJECT_SCHEMA;
export const CV_SHOW_COMPILE_TIMING = Object.freeze({
  ...DEFAULT_COMPILE_TIMING,
  speech: Object.freeze({
    ...DEFAULT_COMPILE_TIMING.speech,
    select: Object.freeze({ leadMs: 1250, gestureDurationMs: 1000 }),
  }),
  markerGestureMs: Object.freeze({
    ...DEFAULT_COMPILE_TIMING.markerGestureMs,
    route: 2000,
    'parallel-route': 3200,
    number: 1200,
  }),
});
export { readSceneMedia };

const PRESENTER_NAMES = Object.freeze({ ru: 'Владимир', es: 'Vladimir', en: 'Vladimir' });

const CV_SHOW_CONFIG = Object.freeze({
  id: 'cv-show',
  prefix: 'cv-show',
  metadataKey: 'cvShow',
  revision: 1,
  persona: 'vladimir',
  title: 'CV Show',
  conversationRevision: 'cv-show-agent-context-v1',
  source: 'cv-show-md-catalog',
  runtimePolicy: Object.freeze({
    attention: Object.freeze({
      cursorCount: 1,
      cursorPersistent: true,
      exclusive: Object.freeze(['cursor', 'frame', 'native-selection', 'activation']),
    }),
    audio: Object.freeze({
      detailVideo: 'static-frame-with-tour-speech',
      exclusive: true,
      shortVideo: 'static-frame-with-tour-speech',
    }),
    branch: Object.freeze({
      preserves: Object.freeze(['mode', 'scene', 'position', 'playback', 'subject']),
      returnState: 'paused',
    }),
    marker: Object.freeze({ accumulatesWithinSeries: true, clearOnAttentionChange: true }),
    ownership: Object.freeze({ productScenario: 'cv', sharedRuntime: 'symbiote-ui' }),
    userInteraction: Object.freeze({
      autoPause: 'meaningful-only',
      ignored: Object.freeze(['hover', 'pointer-move']),
      resumeAction: 'continue',
    }),
  }),
});

/**
 * Compiles the CV ShowMD catalog for one locale via `robla` and validates the output
 * with `symbiote-workspace/browser`.
 * @param {{ root: string, locale: string, defaultSpeechWait?: 'explicit' | 'all' }} options
 */
export function compileCvShowCatalog({ root, locale, defaultSpeechWait = 'explicit' }) {
  return compileShowCatalog({
    root,
    locale,
    show: {
      ...CV_SHOW_CONFIG,
      personas: { vladimir: { name: PRESENTER_NAMES[locale], role: 'presenter' } },
    },
    defaultSpeechWait,
    timing: CV_SHOW_COMPILE_TIMING,
    computeCellHashes: (projectInput) => new Map(
      createPresentationAuthoringProjectHashes(createPresentationAuthoringProject(projectInput))
        .cellHashes.map(({ cellId, hash }) => [cellId, hash]),
    ),
    validateProject: (projectInput) => {
      createPresentationAuthoringProject(projectInput);
    },
  });
}
