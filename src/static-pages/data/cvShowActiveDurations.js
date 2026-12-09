import { CV_SHOW_RECORDED_LOCALE } from './cvShowRecordedLocale.js';
import { CV_SHOW_SCHEDULE_DURATIONS as RU_DURATIONS } from './cvShowScheduleDurations.js';
import { CV_SHOW_SCHEDULE_DURATIONS as EN_DURATIONS } from './cvShowScheduleDurationsEn.js';
import { CV_SHOW_SCHEDULE_DURATIONS as ES_DURATIONS } from './cvShowScheduleDurationsEs.js';

const DURATIONS = Object.freeze({ ru: RU_DURATIONS, es: ES_DURATIONS, en: EN_DURATIONS });

export const CV_SHOW_ACTIVE_SCHEDULE_DURATIONS = DURATIONS[CV_SHOW_RECORDED_LOCALE];
