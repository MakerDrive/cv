import {
  DEFAULT_DO_ACTIONS,
  DEFAULT_MIN_ALIGNED_SHARE,
  DEFAULT_MIN_GESTURE_WINDOW_MS,
  alignNarrationWords,
  checkShowMdScene,
} from 'robla';
import { SHOW_MEDIA_MODES } from 'symbiote-ui/chat/show-runtime';

import {
  classifyCvShowTarget,
  resolveCvShowTargetPage,
} from './cv-show-md-check-registry.js';

export const CV_SHOW_MD_V1_DO_ACTIONS = DEFAULT_DO_ACTIONS;
export const CV_SHOW_MD_V1_MIN_GESTURE_WINDOW_MS = DEFAULT_MIN_GESTURE_WINDOW_MS;
export const CV_SHOW_MD_V1_MIN_ALIGNED_SHARE = DEFAULT_MIN_ALIGNED_SHARE;
export { alignNarrationWords };

/**
 * Checks one v1 `.show.md` file through `robla` using CV's target registry and page resolver.
 * @param {string} text
 * @param {{ file: string, registry: any }} options
 */
export function checkShowMdV1(text, { file, registry }) {
  return checkShowMdScene(text, {
    file,
    classifyTarget: (target, locale) => classifyCvShowTarget(target, registry, locale),
    targetPage: (target) => resolveCvShowTargetPage(target, registry),
    isPageRoute: (target) => /^(?:projects|directions)\/[a-z0-9-]+$/u.test(target),
    allowedDoActions: CV_SHOW_MD_V1_DO_ACTIONS,
    allowedMediaModes: SHOW_MEDIA_MODES,
    supportedLocales: ['ru', 'en', 'es'],
    minGestureWindowMs: CV_SHOW_MD_V1_MIN_GESTURE_WINDOW_MS,
    minAlignedShare: CV_SHOW_MD_V1_MIN_ALIGNED_SHARE,
  });
}
