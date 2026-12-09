import { CV_SHOW_COMPILED_PROJECT_INPUT as RU_PROJECT } from './cvShowCompiledProject.js';
import { CV_SHOW_COMPILED_PROJECT_INPUT as EN_PROJECT } from './cvShowCompiledProjectEn.js';
import { CV_SHOW_COMPILED_PROJECT_INPUT as ES_PROJECT } from './cvShowCompiledProjectEs.js';
import { CV_SHOW_RECORDED_LOCALE } from './cvShowRecordedLocale.js';
import { CV_SHOW_WEB_AUDIO_RELEASE } from './cvShowWebAudioRelease.js';
import { CV_SHOW_WEB_AUDIO_RELEASE_EN } from './cvShowWebAudioReleaseEn.js';
import { CV_SHOW_WEB_AUDIO_RELEASE_ES } from './cvShowWebAudioReleaseEs.js';

const RECORDINGS = Object.freeze({
  ru: Object.freeze({ project: RU_PROJECT, release: CV_SHOW_WEB_AUDIO_RELEASE }),
  es: Object.freeze({ project: ES_PROJECT, release: CV_SHOW_WEB_AUDIO_RELEASE_ES }),
  en: Object.freeze({ project: EN_PROJECT, release: CV_SHOW_WEB_AUDIO_RELEASE_EN }),
});

export const CV_SHOW_ACTIVE_PROJECT_INPUT = RECORDINGS[CV_SHOW_RECORDED_LOCALE].project;
export const CV_SHOW_ACTIVE_WEB_AUDIO_RELEASE = RECORDINGS[CV_SHOW_RECORDED_LOCALE].release;
