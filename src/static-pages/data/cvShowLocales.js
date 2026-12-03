/**
 * Show narrations for languages without recorded audio, spoken by the browser's voice.
 * Shape and rules: see static-pages/js/tour-player/showLocale.js. A language is added here
 * only when `validateShowLocale` reports no problems for it.
 * EN/ES locales are deferred until their ShowMD v1 scripts and recordings are produced.
 * @type {Record<string, { scenes: Record<string, any>, branches: Record<string, any> }>}
 */
export const CV_SHOW_LOCALES = Object.freeze({});
