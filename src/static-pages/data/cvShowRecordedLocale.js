const RECORDED_LOCALES = Object.freeze(['ru', 'es', 'en']);

function resolveRecordedLocale() {
  let requested = globalThis.process?.env?.CV_SHOW_LOCALE
    || globalThis.document?.documentElement?.lang
    || '';
  let primary = String(requested).trim().toLowerCase().split(/[-_]/u)[0];
  return RECORDED_LOCALES.includes(primary) ? primary : 'ru';
}

/** Language of the recorded Show this page or script run plays; Russian when none matches. */
export const CV_SHOW_RECORDED_LOCALE = resolveRecordedLocale();
