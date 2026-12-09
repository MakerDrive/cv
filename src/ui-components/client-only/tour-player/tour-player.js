import syncCompactShowProgress from '../../../static-pages/js/tour-player/compactShowProgress.js';
import 'symbiote-ui/chat/show-chat';
import { ShowSessionState } from 'robla/player/visual';
import { TOUR_LOCALE_MESSAGES } from '../../../static-pages/data/tourTranslations.js';
import { getCvShowRuntimeAuthority } from '../../../static-pages/js/tour-player/cvShowRuntimeAuthority.js';
import {
  createCvShowMockAgentProvider,
  resolveTrustedCvContactAction,
} from '../../../static-pages/js/tour-player/mockAgentProvider.js';
import {
  createCvShowAlignmentController,
  partitionCvShowAlignedDirectives,
  requireCvShowSceneSetupSuccess,
} from '../../../static-pages/js/tour-player/showAlignmentAdapter.js';
import {
  cvShowOperationRole,
} from '../../../static-pages/js/tour-player/showAlignmentAdapter.js';
import { createCvShowNarrationController } from '../../../static-pages/js/tour-player/localNarration.js';
import {
  createCvShowPlaybackEntries,
  createCvShowPresentationContext,
} from '../../../static-pages/js/tour-player/presentationContext.js';
import {
  projectCvShowScheduleDuration,
} from '../../../static-pages/js/tour-player/presentationProjectAdapter.js';
import { createTtsSpeechController } from '../../../static-pages/js/tour-player/ttsNarration.js';
import { localizeShowStory } from '../../../static-pages/js/tour-player/showLocale.js';
import { showMediaSourceUrls, warmShowUrl } from '../../../static-pages/js/tour-player/showPrefetch.js';
import { PORTFOLIO_MEDIA_CATALOG } from '../../../static-pages/data/portfolioMediaCatalog.js';
import { buildTimedCues, restoredScrollCue } from '../../../static-pages/js/tour-player/ttsCues.js';
import { CV_SHOW_LOCALES } from '../../../static-pages/data/cvShowLocales.js';
import {
  CV_SHOW_RECOVERY,
  createPresentationReceiptSummary,
  cvShowCellLayerId,
  normalizePresentationFailure,
  resolveFailureRecovery,
} from '../../../static-pages/js/tour-player/failurePolicy.js';
import { describeCvShowMissingTarget, describeCvShowSpeechFailure } from '../../../static-pages/js/tour-player/speechFailure.js';
import { getShowLog } from '../../../static-pages/js/show-log/index.js';
import { CV_SHOW_ACTIVE_WEB_AUDIO_RELEASE } from '../../../static-pages/data/cvShowActiveRelease.js';
import { CV_SHOW_STORY } from '../../../static-pages/data/cvShowPresentationProject.js';
import { CV_SHOW_RECORDED_LOCALE } from '../../../static-pages/data/cvShowRecordedLocale.js';
import {
  createCvShowCompositionTimeline,
  cvShowGlobalTimeOf,
  resolveCvShowCompositionAt,
} from '../../../static-pages/js/tour-player/compositionTime.js';
import {
  createCvShowMessageStreamController,
} from '../../../static-pages/js/tour-player/messageStream.js';
import { playerTimeline } from '../../../static-pages/js/tour-player/playerTimeline.js';
import {
  createCvShowBranchReturnSnapshot,
  validateCvShowBranchReturnSnapshot,
} from '../../../static-pages/js/tour-player/showAdapter.js';
import {
  CV_SHOW_REENTRY_DECISION,
  resolveCvShowChatReentry,
} from '../../../static-pages/js/tour-player/showReentryPolicy.js';

const cvShowRuntimeAuthority = getCvShowRuntimeAuthority();

const CV_SHOW_SCENE_RETRY_LIMIT = 3;
const CV_SHOW_SCENE_RETRY_SETTLE_MS = 900;
const CV_SHOW_SECTION_LINK_FEEDBACK_MS = 2_000;

function formatProgress(message, current, total) {
  return message.replace('{current}', String(current)).replace('{total}', String(total));
}

function primaryNarrationLocale(value) {
  return String(value || '').trim().split(/[-_]/u)[0].toLowerCase();
}

function isRussianNarrationLocale(value) {
  return primaryNarrationLocale(value) === 'ru';
}

function actionPart(id, actions, payload = null) {
  return {
    type: 'actions',
    id,
    payload,
    actions: actions.map((action, index) => ({
      ...action,
      variant: index === 0 ? 'primary' : 'ghost',
    })),
  };
}

function normalizeCaptionWord(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('ru')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function alignCanonicalCaptionWords(canonicalWords, captionTrack) {
  const source = canonicalWords.map(normalizeCaptionWord);
  const observed = captionTrack.map(({ text }) => normalizeCaptionWord(text));
  const rows = source.length + 1;
  const columns = observed.length + 1;
  const costs = Array.from({ length: rows }, () => new Uint16Array(columns));
  for (let row = 0; row < rows; row += 1) costs[row][0] = row;
  for (let column = 0; column < columns; column += 1) costs[0][column] = column;
  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const substitution = costs[row - 1][column - 1]
        + (source[row - 1] === observed[column - 1] ? 0 : 1);
      costs[row][column] = Math.min(
        substitution,
        costs[row - 1][column] + 1,
        costs[row][column - 1] + 1,
      );
    }
  }
  const matches = new Array(source.length).fill(-1);
  let row = source.length;
  let column = observed.length;
  while (row > 0 || column > 0) {
    if (row > 0 && column > 0) {
      const substitutionCost = source[row - 1] === observed[column - 1] ? 0 : 1;
      if (costs[row][column] === costs[row - 1][column - 1] + substitutionCost) {
        matches[row - 1] = column - 1;
        row -= 1;
        column -= 1;
        continue;
      }
    }
    if (row > 0 && costs[row][column] === costs[row - 1][column] + 1) {
      row -= 1;
      continue;
    }
    column -= 1;
  }
  return matches;
}

function interpolateCanonicalCaptionTiming(index, matches, captionTrack) {
  const direct = matches[index];
  if (direct >= 0) return captionTrack[direct];
  let previous = index - 1;
  while (previous >= 0 && matches[previous] < 0) previous -= 1;
  let next = index + 1;
  while (next < matches.length && matches[next] < 0) next += 1;
  const startMs = previous >= 0
    ? captionTrack[matches[previous]].endMs
    : captionTrack[0].startMs;
  const endMs = next < matches.length
    ? captionTrack[matches[next]].startMs
    : captionTrack.at(-1).endMs;
  const ordinal = index - previous;
  const count = next - previous;
  return {
    startMs: startMs + ((endMs - startMs) * (ordinal - 1)) / Math.max(1, count),
    endMs: startMs + ((endMs - startMs) * ordinal) / Math.max(1, count),
  };
}

const canonicalCaptionWordCache = new WeakMap();

function createCanonicalCaptionWords(canonicalText, captionTrack) {
  let trackCache = canonicalCaptionWordCache.get(captionTrack);
  if (!trackCache) {
    trackCache = new Map();
    canonicalCaptionWordCache.set(captionTrack, trackCache);
  }
  if (trackCache.has(canonicalText)) return trackCache.get(canonicalText);
  const canonicalWords = canonicalText.match(/\S+/gu) || [];
  const timedWords = captionTrack
    .map((word) => ({
      text: String(word?.text || ''),
      startMs: Math.max(0, Number(word?.startMs) || 0),
      endMs: Math.max(0, Number(word?.endMs) || Number(word?.startMs) || 0),
    }))
    .filter(({ text }) => text.trim());
  if (!canonicalWords.length || !timedWords.length) return Object.freeze([]);
  const matches = alignCanonicalCaptionWords(canonicalWords, timedWords);
  const words = Object.freeze(canonicalWords.map((word, index) => {
    const timing = interpolateCanonicalCaptionTiming(index, matches, timedWords);
    return Object.freeze({
      text: word,
      startMs: Math.max(0, Number(timing.startMs) || 0),
      endMs: Math.max(0, Number(timing.endMs) || Number(timing.startMs) || 0),
    });
  }));
  trackCache.set(canonicalText, words);
  return words;
}

/**
 * Keep the authored caption as the visible source of truth while borrowing only
 * timing from the recognized word track.
 */
export function createCvShowCanonicalCaption(text, captionTrack = [], positionMs = 0) {
  const canonicalText = String(text || '');
  if (!Array.isArray(captionTrack) || !captionTrack.length || !canonicalText.trim()) {
    return Object.freeze({ text: canonicalText, words: Object.freeze([]), activeWordIndex: -1 });
  }
  const words = createCanonicalCaptionWords(canonicalText, captionTrack);
  if (!words.length) {
    return Object.freeze({ text: canonicalText, words, activeWordIndex: -1 });
  }
  const currentPositionMs = Math.max(0, Number(positionMs) || 0);
  let activeWordIndex = -1;
  for (let index = 0; index < words.length; index += 1) {
    if (currentPositionMs < words[index].startMs) break;
    activeWordIndex = index;
    if (currentPositionMs <= words[index].endMs) break;
  }
  return Object.freeze({ text: canonicalText, words, activeWordIndex });
}

export function createCvShowVideoControls(directives = [], resolveMessage = value => value) {
  void directives;
  void resolveMessage;
  return Object.freeze([]);
}

const CV_SHOW_SECTION_LINK_MARKUP =
  '<button type="button" class="chat-show-header-action material-symbols-outlined" data-cv-show-action="section-link"></button>';

const CV_SHOW_SECTION_LINK_GLYPHS = Object.freeze({
  '': 'content_copy',
  copied: 'check',
  failed: 'error',
});

const CV_SHOW_SPEED_CONTROL_MARKUP =
  '<button type="button" class="chat-show-speed-control" data-cv-show-action="speed">1.3x</button>';

const CV_SHOW_PLAYBACK_RATE_NORMAL = 1;
const CV_SHOW_PLAYBACK_RATE_BRISK = 1.3;
const CV_SHOW_PLAYBACK_RATE_MEDIUM = 1.5;
const CV_SHOW_PLAYBACK_RATE_FAST = 2;
const CV_SHOW_DEFAULT_PLAYBACK_RATE = CV_SHOW_PLAYBACK_RATE_BRISK;
// The transport speed toggle cycles through four rates. The narration media
// element carries the selected one, and the player-facing clock is rescaled by
// it (see #displayTimeline), so the displayed time reflects the real pace.
const CV_SHOW_PLAYBACK_RATE_CYCLE = Object.freeze([
  CV_SHOW_PLAYBACK_RATE_NORMAL,
  CV_SHOW_PLAYBACK_RATE_BRISK,
  CV_SHOW_PLAYBACK_RATE_MEDIUM,
  CV_SHOW_PLAYBACK_RATE_FAST,
]);
const CV_SHOW_PLAYBACK_RATE_MESSAGES = Object.freeze({
  [CV_SHOW_PLAYBACK_RATE_NORMAL]: 'tour.speed.normal',
  [CV_SHOW_PLAYBACK_RATE_BRISK]: 'tour.speed.brisk',
  [CV_SHOW_PLAYBACK_RATE_MEDIUM]: 'tour.speed.medium',
  [CV_SHOW_PLAYBACK_RATE_FAST]: 'tour.speed',
});

/**
 * Header action of the Show: what the press does, or the transient answer of
 * the last press — the glyph carries the state and the label names it.
 */
export function resolveCvShowSectionLinkAction(
  resolveMessage = value => value,
  feedback = '',
) {
  return Object.freeze({
    glyph: CV_SHOW_SECTION_LINK_GLYPHS[feedback] || CV_SHOW_SECTION_LINK_GLYPHS[''],
    label: resolveMessage(feedback ? `tour.sectionLink.${feedback}` : 'tour.sectionLink'),
  });
}

export function resolveCvShowPlayerEntry({
  inBranch = false,
  activeSpeechEntry = null,
  activeBranchEntry = null,
  currentEntry = null,
} = {}) {
  if (!inBranch) return currentEntry || null;
  return activeSpeechEntry || activeBranchEntry || currentEntry || null;
}

const portfolioMediaById = new Map(/** @type {Array<[string, any]>} */ (PORTFOLIO_MEDIA_CATALOG.map((item) => [item.id, item])));
/** @param {string} targetId */
const describePortfolioMedia = (targetId) => portfolioMediaById.get(targetId) || null;

export class PortfolioShowChat extends HTMLElement {
  init$ = {
    isReady: false,
    isRunning: false,
    isPaused: false,
    isError: false,
    inBranch: false,
    resumeRequired: false,
    hasDetails: false,
    hasSkippableMedia: false,
    mediaBlocksResume: false,
    statusText: '',
    errorText: '',
    progressText: '',
    progressLabel: '',
    tourTitle: '',
    tourIntro: '',
    lblDetails: '',
    lblReturn: '',
    lblResume: '',
    lblRetry: '',
    lblSkipMedia: '',
  };

  #story = null;
  #authoringView = cvShowRuntimeAuthority.getView();
  #unsubscribeAuthoring = null;
  /** @type {'' | 'short' | 'full'} */
  #mode = '';
  #playbackEntries = [];
  #sceneIndex = -1;
  #requestId = 0;
  #transportRequestId = 0;
  #pendingTransportIntent = null;
  // After a seek click the player must KEEP the clicked position until the
  // narration runtime restores it. Without this the playhead snaps back as
  // soon as `#presentationPositionMs()` reads the pre-seek runtime position
  // (and then snaps forward again on the next `timeupdate`). This is the
  // double-jump the user flagged.
  #pendingSeekPositionMs = null;
  // The coordinate a paused route is restoring to. The runtime reports the
  // restored position only when the restore settles, so the route coordinate
  // would otherwise show the segment start until then.
  #restoringPositionMs = 0;
  #pendingTrustedPlay = false;
  #messages = [];
  #statusSequence = 0;
  // The pause notice with its resume button; it is retired as soon as playback resumes.
  #pausedMessageId = '';
  #currentMessageId = '';
  #dock = null;
  #agent = null;
  #showPlayer = null;
  #controller = null;
  #configured = false;
  #trustedContactAction = '';
  #speech = createCvShowNarrationController({
    browserSpeech: createTtsSpeechController(),
    url: globalThis.location?.href,
    baseUrl: globalThis.document?.baseURI,
  });
  /** @type {Promise<any>} */
  #narrationReady = Promise.resolve();
  #presentationDirectiveFilter = null;
  #alignment = createCvShowAlignmentController({
    // The element is the event host: a paused checkpoint asks the page to put a
    // gallery back on the frame it was reading, and only the page knows where
    // that gallery is mounted.
    host: this,
    url: globalThis.location?.href,
    baseUrl: globalThis.document?.baseURI,
    getAuthoringView: () => this.#authoringView,
    getSpeechDirectiveIds: (entry) => {
      if (typeof this.#presentationDirectiveFilter !== 'function') return null;
      const scheduled = partitionCvShowAlignedDirectives(entry?.directives).scheduled;
      const included = scheduled
        .map(({ source }) => source)
        .filter((directive) => this.#presentationDirectiveFilter(directive) !== false)
        .map((directive) => directive.id);
      return included.length === scheduled.length ? null : included;
    },
  });
  /** @type {Promise<any>} */
  #alignmentReady = Promise.resolve();
  #alignedEntry = null;
  #projectDurationMsByEntry = new Map();
  #compositionTimelines = new Map();
  #detailReplacementByEntry = new Map();
  #lastExecutionReceipt = null;
  #lastAlignedReset = null;
  #lastAlignedSeekFailure = null;
  #lastAlignedGenerationReceipt = null;
  /**
   * Per-show presentation receipt aggregate (success/degraded/skipped/
   * failedCritical). Auto replay is forbidden; degraded visual outcomes are
   * reported here instead of restarting narration.
   */
  #showReceiptSummary = createPresentationReceiptSummary();
  #branchReturnPlayback = null;
  #showCompleted = false;
  #completedDetailReview = false;
  #completedDetailReviewPreparing = false;
  #presentationAdmitted = false;
  #transportPlaying = false;
  #speechClockMemo = null;
  #playRequested = false;
  #resumePending = false;
  #pendingStartDetail = null;
  /** Scene whose content is confirmed as physically presented in the
   * workspace. It is set only after the entry scene setup / preroll actually
   * completes and is cleared on stop, so an interrupted or failed setup never
   * pretends that the owner scene is ready. */
  #presentedSceneId = '';
  #session = new ShowSessionState();
  #audioArbiter = null;
  #speechToken = null;
  #activeSpeechEntry = null;
  #speechRetryAttempts = new Map();
  #sceneRetryScheduled = false;
  /** @type {ReturnType<typeof globalThis.setTimeout> | null} */
  #sceneRetryTimer = null;
  /**
   * Failure observed while the transport is paused. A paused show owns no
   * automatic recovery: the attempt is suspended, not retried, so the next
   * explicit Play makes exactly one fresh attempt instead of a timer loop.
   * @type {{ entryId: string, positionMs: number } | null}
   */
  #suspendedSceneFailure = null;
  #messageStream = createCvShowMessageStreamController();
  /** Transient 'copied' / 'failed' answer of the last section-link press. */
  #sectionLinkFeedback = '';
  /** @type {ReturnType<typeof globalThis.setTimeout> | null} */
  #sectionLinkFeedbackTimer = null;
  #playbackRate = CV_SHOW_DEFAULT_PLAYBACK_RATE;
  #noVoiceReported = false;

  constructor() {
    super();
    this.$ = { ...this.init$ };
  }

  #causeSuffix(causeKey, code) {
    const cause = causeKey
      ? `${this.#message(causeKey)} (${code})`
      : code;
    return this.#message('tour.error.cause').replace('{detail}', cause);
  }

  /**
   * @param {{
   *   receipts?: null | Array<Record<string, unknown>>,
   *   error?: unknown,
   * }} [result]
   */
  #requiredMissingText({ receipts, error } = {}) {
    const missing = Array.isArray(receipts)
      ? receipts.find(({ status }) => status === 'missing')
      : null;
    if (missing) {
      const description = describeCvShowMissingTarget(missing);
      return `${this.#message('tour.error.required')} ${
        this.#causeSuffix(description.causeKey, description.code)
      } ${description.detail}`;
    }
    const description = describeCvShowSpeechFailure({ error });
    return `${this.#message('tour.error.required')} ${
      this.#causeSuffix(description.causeKey, description.code)
    } ${description.detail}`.trim();
  }

  #onResult = (event) => {
    if (event.detail?.requestId !== this.#requestId) return;
    const requiredMissing = event.detail?.status === 'required-missing';
    this.$.isError = requiredMissing;
    this.$.errorText = requiredMissing ? this.#requiredMissingText(event.detail) : '';
    if (requiredMissing) {
      this.#appendSystemMessage(this.$.errorText, { error: true });
    } else if (event.detail?.status === 'optional-missing') {
      this.#appendSystemMessage(this.#message('tour.error.optional'));
    }
  };

  #onAgentResponse = (event) => {
    const request = event.detail?.request || {};
    if (request.type === 'message' && String(request.input || '').trim()) {
      this.#messages.push({
        id: `mock.user.${this.#messages.length}`,
        role: 'user',
        parts: [{ type: 'text', text: String(request.input).trim() }],
      });
    }
    for (const message of event.detail?.messages || []) {
      if (message?.role !== 'agent') {
        this.#messages.push(message);
        continue;
      }
      const textPart = message.parts?.find?.(({ type }) => type === 'text');
      const trailingParts = message.parts?.filter?.((part) => part !== textPart) || [];
      if (textPart) this.#appendStreamedMessage(message.id || `mock.agent.${this.#messages.length}`, textPart.text, trailingParts);
      else this.#messages.push(message);
    }
    this.#syncMessages();
  };

  #onAgentAction = (event) => {
    const { actionId, payload } = event.detail || {};
    const contactUrl = resolveTrustedCvContactAction(actionId, this.#trustedContactAction);
    this.#trustedContactAction = '';
    getShowLog().info('player', 'action', { actionId, branchId: payload?.branchId });
    if (contactUrl) {
      globalThis.open?.(contactUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (actionId === 'start-short') this.#acceptStartIntent('short', event.detail);
    else if (actionId === 'start-full') this.#acceptStartIntent('full', event.detail);
    else if (actionId === 'details') void this.#enterDetails(payload?.branchId, {
      contextualCardId: event.detail?.id,
      contextualActionId: actionId,
      historicalOwnerEntryId: payload?.sceneId,
    });
    else if (actionId === 'return') this.#returnFromDetails();
    else if (actionId === 'resume') void this.#resume();
    else if (actionId === 'retry' || actionId === 'show-retry') this.#repeatCurrentEntry();
    else if (actionId === 'skip-media') this.#skipMedia();
    else if (['projects', 'resume', 'contact'].includes(actionId)) this.#emitProductAction(actionId);
  };

  /**
   * Hidden pages freeze rAF-driven effects while the shared engine's
   * wall-clock operation deadline keeps running. Pausing on hide cancels the
   * active cells honestly (cancelled, replayable) instead of letting them
   * expire into PRESENTATION_EFFECT_DEADLINE_MISSED on return. Only the recorded (aligned) show has
   * those deadlines.
   */
  #onDocumentVisibility = () => {
    if (globalThis.document?.visibilityState !== 'hidden') return;
    if (!this.$.isRunning || this.$.isPaused) return;
    // The browser voice has no engine deadlines to miss: it keeps speaking in a hidden tab and its
    // cues simply run when the page paints again.
    if (!this.#alignment.available) return;
    this.pauseShow('page-hidden');
  };

  #captureTrustedContactClick = (event) => {
    const button = event.target?.closest?.('[data-action-id]');
    if (!event.isTrusted || !button || !this.#dock?.contains(button)) return;
    const actionId = String(button.dataset.actionId || '');
    if (!resolveTrustedCvContactAction(actionId, actionId)) return;
    this.#trustedContactAction = actionId;
    setTimeout(() => {
      if (this.#trustedContactAction === actionId) this.#trustedContactAction = '';
    }, 0);
  };

  #onDockReady = (event) => {
    this.#agent = event.detail?.chat || this.#dock?.getChat?.() || null;
    this.#configureVoiceInput();
  };

  #onAuthoringView = (nextView) => {
    if (
      !nextView?.identity?.snapshot
      || nextView.identity.snapshot === this.#authoringView?.identity?.snapshot
    ) return;
    if (this.$.isRunning || this.#mode || this.#alignedEntry || this.$.inBranch) {
      this.stopShow();
    } else {
      this.#stopSpeech('authoring-revision-changed');
    }
    this.#authoringView = nextView;
    this.#projectDurationMsByEntry.clear();
    this.#acceptStory(nextView.story);
  };

  set agentDock(value) {
    this.#dock = value || null;
  }

  set audioArbiter(value) {
    this.#audioArbiter = value || null;
  }

  connectedCallback() {
    this.#authoringView = cvShowRuntimeAuthority.getView();
    this.#unsubscribeAuthoring ||= cvShowRuntimeAuthority.subscribe(this.#onAuthoringView);
    this.#dock ||= this.closest('agent-dock-shell');
    if (!this.#dock) return;
    this.#localize();
    this.#loadStory();
    this.#controller ||= this.#createPlayerController();
    this.#narrationReady = Promise.resolve(this.#speech.snapshot);
    this.#alignmentReady = Promise.resolve(this.#alignment.snapshot);
    this.addEventListener('portfolio-show-result', this.#onResult);
    document.addEventListener('visibilitychange', this.#onDocumentVisibility);
    this.#dock.addEventListener('agent-show-action', this.#onAgentAction);
    this.#dock.addEventListener('agent-show-response', this.#onAgentResponse);
    this.#dock.addEventListener('agent-dock-ready', this.#onDockReady);
    this.#dock.addEventListener('click', this.#captureTrustedContactClick, { capture: true });
    this.#configureSharedChat();
  }

  disconnectedCallback() {
    this.removeEventListener('portfolio-show-result', this.#onResult);
    document.removeEventListener('visibilitychange', this.#onDocumentVisibility);
    this.#dock?.removeEventListener('agent-show-action', this.#onAgentAction);
    this.#dock?.removeEventListener('agent-show-response', this.#onAgentResponse);
    this.#dock?.removeEventListener('agent-dock-ready', this.#onDockReady);
    this.#dock?.removeEventListener('click', this.#captureTrustedContactClick, { capture: true });
    this.#unsubscribeAuthoring?.();
    this.#unsubscribeAuthoring = null;
    this.#clearSectionLinkFeedbackTimer();
    this.stopShow();
  }

  focusFirstControl() {
    queueMicrotask(() => {
      const composer = this.#dock?.getChat?.()?.getWorkspace?.()?.getComposer?.();
      (composer?.querySelector?.('textarea, input, [contenteditable="true"]')
        || this.#dock?.querySelector('chat-show-player button:not(:disabled)'))?.focus?.();
    });
  }

  openShow() {
    this.#configureVoiceInput();
  }

  setPresentationDirectiveFilter(filter = null) {
    this.#presentationDirectiveFilter = typeof filter === 'function' ? filter : null;
    return this;
  }

  get narrationSnapshot() {
    return this.#speech.snapshot;
  }

  /**
   * The live speech clock for lip-sync: the timed words of the current caption and
   * the narration position read now (not the coarse `timeupdate` snapshot that
   * drives the caption highlight). Null while there is no timed narration.
   *
   * @returns {null | { words: ReadonlyArray<{ text: string, startMs: number, endMs: number }>, positionMs: number, playing: boolean }}
   */
  getSpeechClock() {
    const ttsClock = this.#browserVoiceClock();
    const track = ttsClock?.words ?? this.#alignedEntry?.captionTrack;
    if (!Array.isArray(track) || !track.length) return null;
    const text = this.#playerEntry()?.subtitle || this.#currentScene()?.subtitle || '';
    if (this.#speechClockMemo?.track !== track || this.#speechClockMemo.text !== text) {
      this.#speechClockMemo = { track, text, words: createCvShowCanonicalCaption(text, track, 0).words };
    }
    return {
      words: this.#speechClockMemo.words,
      positionMs: ttsClock ? ttsClock.positionMs : this.#presentationPositionMs(),
      playing: ttsClock ? ttsClock.playing : this.#transportPlaying,
    };
  }

  /** Estimated clock of the browser voice; null for recorded narration or when nothing is spoken. */
  #browserVoiceClock() {
    if (this.#alignedEntry?.captionTrack?.length) return null;
    return this.#speech.clock?.() ?? null;
  }

  /** @type {any} */
  #captionTicker = 0;
  #lastRouteReportAt = 0;

  /** The browser voice has no media events: keep the caption highlight and the cloud moving on a timer. */
  /**
   * The words and the position the caption follows: the browser voice's own clock, or, for recorded
   * narration, the exact narration position against its alignment track (the media element's coarse
   * time updates trail the voice by up to a quarter of a second).
   */
  #captionSource() {
    const voice = this.#browserVoiceClock();
    if (voice) return { track: voice.words, positionMs: voice.positionMs, browser: true };
    const track = this.#alignedEntry?.captionTrack;
    if (Array.isArray(track) && track.length && this.#transportPlaying) {
      return { track, positionMs: this.#presentationPositionMs(), browser: false };
    }
    return null;
  }

  /** Neither kind of narration emits per-word events: keep the caption highlight on a timer. */
  #startCaptionTicker() {
    if (this.#captionTicker) return;
    this.#captionTicker = globalThis.setInterval(() => {
      if (!this.#captionSource()) {
        globalThis.clearInterval(this.#captionTicker);
        this.#captionTicker = 0;
        return;
      }
      this.#syncPlayerCaption();
    }, 90);
  }

  #syncPlayerCaption() {
    const activeEntry = this.#playerEntry();
    const source = this.#captionSource();
    if (!source) return;
    const caption = createCvShowCanonicalCaption(
      activeEntry?.subtitle || this.#currentScene()?.subtitle || '',
      source.track,
      source.positionMs,
    );
    this.#showPlayer?.setState?.({
      progress: { positionMs: this.#displayPositionMs() },
      caption: { speaker: this.$.inBranch ? this.#message('tour.details') : 'CV', ...caption },
    });
    if (!source.browser) return;
    // The address carries the playhead: report the route about as often as recorded narration's time updates.
    const now = globalThis.performance.now();
    if (now - this.#lastRouteReportAt >= 250) {
      this.#lastRouteReportAt = now;
      this.dispatchEvent(new CustomEvent('portfolio-show-route-change', {
        bubbles: true,
        composed: true,
        detail: { state: this.routeSnapshot, terminalState: null },
      }));
    }
  }

  #presentationPositionMs(fallbackMs = this.#session.snapshot.playback.positionMs) {
    const voiceClock = this.#browserVoiceClock();
    if (voiceClock) return Math.max(0, voiceClock.positionMs);
    const projectPositionMs = Number(this.#alignedEntry?.runtime?.presentationPositionMs);
    if (Number.isFinite(projectPositionMs)) return Math.max(0, projectPositionMs);
    const legacyMediaPosition = Number(
      this.#alignedEntry?.media?.currentTime ?? this.#speech.media?.currentTime,
    );
    if (Number.isFinite(legacyMediaPosition)) return Math.max(0, legacyMediaPosition * 1_000);
    return Math.max(0, Number(fallbackMs) || 0);
  }

  // UI-facing position: prefer the runtime, but while a seek is pending (between
  // the user's click and `loadAndRestorePlayback` completing) report the click
  // target — the playhead must not snap back to the previous entry's position
  // before narration restores the real one (item №11 double-jump). Not used by
  // route/session codepaths, which always want the canonical runtime position.
  #presentationPositionMsForUI() {
    if (this.#pendingSeekPositionMs !== null) return this.#pendingSeekPositionMs;
    return this.#presentationPositionMs();
  }

  get alignmentSnapshot() {
    return Object.freeze({
      ...this.#alignment.snapshot,
      activeId: this.#alignedEntry?.entryId || '',
      alignedSequenceHash: this.#alignedEntry?.alignedSequenceHash || '',
      mediaHash: this.#alignedEntry?.mediaHash || '',
      speechGroupCount: this.#alignedEntry?.speechGroupCount || 0,
      lastExecutionReceipt: this.#lastExecutionReceipt,
      lastResetReason: this.#lastAlignedReset?.reason || '',
      lastSeekFailure: this.#lastAlignedSeekFailure,
      lastGenerationReceipt: this.#lastAlignedGenerationReceipt,
      playbackClockState: this.#alignedEntry?.runtime?.playbackClockState || null,
      narrationPositionMs: Math.round(this.#presentationPositionMs()),
    });
  }

  #compositionTimeline() {
    if (!this.#story) return null;
    if (!this.#compositionTimelines.has('master')) {
      this.#compositionTimelines.set('master', createCvShowCompositionTimeline(this.#story));
    }
    return this.#compositionTimelines.get('master');
  }

  get routeSnapshot() {
    const currentEntry = this.#currentEntry();
    const activeBranchId = this.$.inBranch ? this.#session.snapshot.playback.episodeId : '';
    const branch = activeBranchId ? this.#story?.branches?.[activeBranchId] : null;
    const fallbackPosition = this.#pendingTransportIntent?.positionMs
      ?? this.#session.snapshot.playback.positionMs;
    const localMs = this.$.isRunning
      ? Math.round(Math.max(
        this.#presentationPositionMs(),
        this.#restoringPositionMs,
      ))
      : Math.max(0, Math.round(Number(fallbackPosition) || 0));
    const routeEntryId = branch?.sceneId || currentEntry?.id || '';
    const timeSegmentId = branch?.id || currentEntry?.id || '';
    const timeline = this.#compositionTimeline();
    // The URL carries ONLY the global composition coordinate. The current
    // entry/branch/local position are derived playback state — computed from
    // the global coordinate by resolveCvShowCompositionAt, never vice versa.
    const globalTimeMs = timeline && timeSegmentId
      ? cvShowGlobalTimeOf(timeline, timeSegmentId, localMs)
      : localMs;
    return Object.freeze({
      mode: this.#mode,
      entryId: routeEntryId,
      detailId: branch?.id || this.#pendingTransportIntent?.detailId || '',
      timeMs: globalTimeMs,
      play: this.$.isRunning
        ? this.#playRequested
        : Boolean(this.#pendingTransportIntent?.play),
      running: Boolean(this.$.isRunning),
      completed: Boolean(this.#showCompleted),
    });
  }

  /**
   * Restores the show from a URL state. `timeMs` is the GLOBAL composition
   * coordinate; entry, detail branch and the local media position are derived
   * here through the single resolver — the route never names them.
   * @param {{ mode?: 'short' | 'full', entryId?: string, detailId?: string, timeMs?: number, play?: boolean }} [route]
   */
  async applyShowRoute({ mode, timeMs = 0, play = true } = {}) {
    getShowLog().info('player', 'route', { mode, timeMs, play });
    getShowLog().setContext(() => ({
      showMs: this.#presentationPositionMs(),
      entry: this.#currentEntry()?.id || '',
    }));
    if (!this.$.isReady || (mode !== 'short' && mode !== 'full')) return false;
    if (this.$.isRunning || this.#mode) this.stopShow({ reason: 'route-replace' });
    const timeline = this.#compositionTimeline();
    if (!timeline) return false;
    const resolved = resolveCvShowCompositionAt(timeline, timeMs);
    if (!resolved) return false;
    // Branch restore (short mode): the runtime starts the owning scene paused
    // and then enters the branch at its local position. Full mode plays
    // branches inline as ordinary playback entries.
    const branchParentSceneId = resolved.branch && mode === 'short'
      ? String(this.#story?.branches?.[resolved.detailId]?.sceneId || '')
      : '';
    const transportRequestId = ++this.#transportRequestId;
    return this.#start(mode, {
      entryId: branchParentSceneId || resolved.entryId,
      detailId: branchParentSceneId ? resolved.detailId : '',
      positionMs: resolved.localMs,
      play: play !== false,
      routeDriven: true,
      transportRequestId,
    });
  }

  emitShowDirective(directive) {
    const event = this.#session.emit(directive);
    if (directive.type === 'footnote' && directive.text) {
      this.#appendPartToCurrentMessage({
        type: 'footnote',
        text: directive.text,
        meta: { referenceId: directive.referenceId || directive.id || '' },
      });
    }
    if (directive.type === 'status' && directive.text) {
      this.#appendSystemMessage(directive.text);
    }
    if (directive.type === 'actions' && directive.actions?.length) {
      this.#appendActionMessage(
        directive.id || `show-actions-${this.#messages.length}`,
        directive.actions,
        { source: 'scenario', targetId: directive.context?.targetId || '' },
      );
    }
    return event;
  }

  pauseShow(reason = 'explicit') {
    getShowLog().info('player', 'pause', { reason });
    this.#cancelSceneRetry();
    const cancelledPendingPlay = this.#cancelPendingTrustedPlay();
    if (
      !this.$.isRunning
      || (!this.#playRequested && !this.#transportPlaying && this.$.isPaused)
    ) {
      if (cancelledPendingPlay) this.#syncPlayer();
      return cancelledPendingPlay;
    }
    this.#playRequested = false;
    this.#transportPlaying = false;
    this.#resumePending = false;
    this.$.isPaused = true;
    this.$.resumeRequired = true;
    this.#speech.pause();
    this.#alignedEntry?.runtime?.pause?.();
    const positionMs = Math.round(this.#presentationPositionMs());
    this.#session.setPlayback({
      ...this.#session.snapshot.playback,
      positionMs,
      playbackState: 'paused',
    });
    this.#session.pause(reason);
    this.dispatchEvent(new CustomEvent('portfolio-show-pause', {
      detail: { reason },
      bubbles: true,
      composed: true,
    }));
    this.$.statusText = this.#message(
      reason === 'autoplay-blocked' ? 'tour.status.autoplayBlocked' : 'tour.status.paused',
    );
    if (!this.$.mediaBlocksResume) {
      this.#appendSystemMessage(this.$.statusText, {
        actions: [{ id: 'resume', label: this.$.lblResume, icon: 'play_arrow' }],
        actionId: 'show-resume',
        paused: true,
      });
    }
    this.#syncPlayer();
    return true;
  }

  beginMediaPlayback({ skippable = false } = {}) {
    this.$.hasSkippableMedia = skippable;
    this.$.mediaBlocksResume = true;
    this.pauseShow('media-audio');
    if (skippable) {
      this.#appendActionMessage('show-skip-media', [
        { id: 'skip-media', label: this.$.lblSkipMedia, icon: 'skip_next' },
      ], { source: 'media' });
    }
  }

  endMediaPlayback() {
    this.$.hasSkippableMedia = false;
    this.$.mediaBlocksResume = false;
    if (this.$.resumeRequired) {
      this.#appendSystemMessage(this.#message('tour.status.paused'), {
        actions: [{ id: 'resume', label: this.$.lblResume, icon: 'play_arrow' }],
        actionId: 'show-resume-after-media',
        paused: true,
      });
    }
    this.#syncPlayer();
  }

  stopShow({ focusStart = false, completed = false, reason = 'explicit' } = {}) {
    const wasRunning = this.$.isRunning;
    const hadShow = Boolean(wasRunning || this.#mode || this.#pendingTransportIntent);
    const terminalRouteState = this.routeSnapshot;
    const receiptSummary = this.#showReceiptSummary.snapshot();
    this.#showReceiptSummary = createPresentationReceiptSummary();
    this.#requestId += 1;
    this.#transportRequestId += 1;
    this.#cancelSceneRetry();
    // The retry budget is per show, not per page: a stopped show must not
    // carry its exhausted attempts into the next one.
    this.#speechRetryAttempts.clear();
    this.#suspendedSceneFailure = null;
    this.#stopSpeech('show-stopped');
    this.#cancelMessageStreams();
    this.$.isRunning = false;
    this.$.isPaused = false;
    this.$.isError = false;
    this.$.inBranch = false;
    this.$.resumeRequired = false;
    this.$.hasDetails = false;
    this.$.hasSkippableMedia = false;
    this.$.mediaBlocksResume = false;
    this.$.statusText = '';
    this.#retirePausedMessage();
    this.$.errorText = '';
    this.#branchReturnPlayback = null;
    this.#completedDetailReview = false;
    this.#completedDetailReviewPreparing = false;
    this.#presentationAdmitted = false;
    this.#presentedSceneId = '';
    this.#transportPlaying = false;
    this.#playRequested = false;
    this.#resumePending = false;
    this.#pendingStartDetail = null;
    this.#pendingTrustedPlay = false;
    this.#showCompleted = completed;
    this.#pendingTransportIntent = null;
    this.#restoringPositionMs = 0;
    this.#mode = '';
    this.#playbackEntries = [];
    this.#sceneIndex = -1;
    this.#syncPlayer(completed ? 'completed' : 'stopped');
    this.#dock?.removeShow?.('short', { stop: false });
    this.#showPlayer = null;
    if (wasRunning && !completed && this.isConnected) this.#appendModeSelectionMessage();
    if (hadShow) {
      this.dispatchEvent(new CustomEvent(
        completed ? 'portfolio-show-complete' : 'portfolio-show-stop',
        {
          bubbles: true,
          composed: true,
          detail: {
            reason,
            routeState: Object.freeze({ ...terminalRouteState, play: false, completed }),
            receiptSummary,
          },
        },
      ));
    }
    if (focusStart && this.isConnected) queueMicrotask(() => this.focusFirstControl());
  }

  #appendModeSelectionMessage() {
    this.#appendAgentMessage({ id: `mode-selection-${this.#requestId}` }, {
      text: this.$.tourIntro,
      actions: [
        { id: 'start-short', label: this.#message('tour.short'), icon: 'play_arrow' },
        { id: 'start-full', label: this.#message('tour.full'), icon: 'playlist_play' },
      ],
      payload: { intent: 'show-mode' },
    }, { stream: false });
  }

  #configureSharedChat() {
    if (!this.#dock || !this.#story || this.#configured) return;
    this.#configured = true;
    const locale = document.documentElement.lang || 'en';
    this.#dock.setAgentProvider(createCvShowMockAgentProvider({ locale }));
    this.#messages = [{
      id: 'show-intro',
      role: 'agent',
      parts: [
        { type: 'text', text: this.$.tourIntro },
        actionPart('show-mode-selection', [
          { id: 'start-short', label: this.#message('tour.short'), icon: 'play_arrow' },
          { id: 'start-full', label: this.#message('tour.full'), icon: 'playlist_play' },
        ], { intent: 'show-mode' }),
      ],
    }];
    if (!this.$.isReady && this.$.statusText) {
      this.#messages.push({
        id: 'show-unavailable',
        role: 'system',
        parts: [{ type: 'error', text: this.$.statusText }],
      });
    }
    this.#syncMessages();
    this.#configureVoiceInput();
  }

  #configureVoiceInput() {
    const workspace = this.#agent?.getWorkspace?.() || this.#dock?.getChat?.()?.getWorkspace?.();
    workspace?.setVoiceControls?.({
      input: { visible: true, enabled: true, state: 'idle' },
      language: { mode: document.documentElement.lang || 'en' },
    });
  }

  // The composition clock stays canonical: URLs, seeks and captions read it.
  // The player's visible clock speaks real time instead, so everything the
  // player renders (labels, slider, segments) is rescaled by the current
  // rate; #controller.seek is the single boundary converting back.
  #displayRate() {
    return this.#playbackRate > 0 ? this.#playbackRate : 1;
  }

  #displayPositionMs() {
    return this.#presentationPositionMsForUI() / this.#displayRate();
  }

  #displayTimeline() {
    const timeline = playerTimeline(
      this.#story,
      this.#mode || 'short',
      this.#projectDurationMsByEntry,
      this.#detailReplacementByEntry,
    );
    const rate = this.#displayRate();
    if (rate === 1) return timeline;
    return Object.freeze({
      ...timeline,
      totalMs: timeline.totalMs / rate,
      turns: Object.freeze(timeline.turns.map((turn) => Object.freeze({
        ...turn,
        ...(Number.isFinite(turn.startMs) ? { startMs: turn.startMs / rate } : {}),
        ...(Number.isFinite(turn.durationMs) ? { durationMs: turn.durationMs / rate } : {}),
      }))),
    });
  }

  #showConfig() {
    const entry = this.#playerEntry();
    let config = {
      controller: this.#controller,
      timeline: this.#displayTimeline(),
      state: {
        index: Math.max(0, this.#sceneIndex),
        playing: this.#transportPlaying,
        progress: {
          positionMs: this.#displayPositionMs(),
        },
        caption: {
          speaker: entry?.sceneId ? this.#message('tour.details') : 'CV',
          text: entry?.subtitle || '',
        },
        tts: entry ? {
          label: this.#message('tour.tts'),
          text: entry.speech,
          status: this.#transportPlaying ? 'playing' : this.$.isRunning ? 'paused' : 'idle',
        } : {},
      },
      title: this.$.tourTitle,
      autoplay: false,
      captions: true,
      settings: true,
      closable: true,
      videoController: this.#videoController,
      videoControls: this.#videoControls(entry),
    };
    queueMicrotask(() => syncCompactShowProgress(this.#showPlayer, config));
    return config;
  }

  #mountSharedShow() {
    if (!this.#dock || !this.#story || !this.#controller || !this.#mode) return null;
    this.#agent = this.#dock.getChat?.() || this.#agent;
    this.#showPlayer = this.#dock.setShow('short', this.#showConfig()) || this.#showPlayer;
    this.#ensureSectionLinkAction();
    this.#ensureSpeedControl();
    this.dispatchEvent(new CustomEvent('portfolio-show-player-mounted', { bubbles: true }));
    return this.#showPlayer;
  }

  #createPlayerController() {
    const host = this;
    return {
      onIndexChange: null,
      onStateChange: null,
      get index() { return Math.max(0, host.#sceneIndex); },
      get isPlaying() { return host.#transportPlaying; },
      get isPaused() { return host.$.isPaused; },
      play() {
        if (
          host.#pendingTransportIntent
          || (host.$.isRunning && host.$.resumeRequired && !host.#activeSpeechEntry)
        ) {
          if (host.$.isRunning && host.#needsSceneRecovery()) host.#repeatCurrentEntry();
          else host.#queuePendingTrustedPlay();
        }
        else if (!host.$.isRunning && host.#mode) void host.#start(host.#mode);
        else if (host.$.isPaused) void host.#resume();
      },
      toggle() {
        if (host.$.isRunning && !host.$.isPaused) host.pauseShow('explicit-control');
        else this.play();
      },
      pause() { host.pauseShow('explicit-control'); },
      prev() { host.#step(-1); },
      next() { host.#step(1); },
      // Stop resets the native Show transport to its first Short entry and
      // leaves it paused. Closing the Show is a separate layout action.
      stop() {
        if (host.#pendingTransportIntent && !host.$.isRunning) {
          // Invalidate an async route start before clearing its play intent;
          // otherwise the superseded start can still finish successfully.
          host.#requestId += 1;
          host.#transportRequestId += 1;
          host.#cancelPendingTrustedPlay();
          host.#syncPlayer();
          return;
        }
        if (host.$.isRunning && host.#mode && !host.$.inBranch) {
          host.pauseShow('explicit-stop');
          void host.#seek(0, 0);
          return;
        }
        host.pauseShow('explicit-stop');
      },
      preview(index) { void host.#preview(index); },
      seek(index, positionMs) {
        // The player slider and the compact scrub report display time at the
        // current rate; the route/session seek below stays on the composition
        // clock the URLs and captions speak.
        void host.#seek(index, positionMs * host.#displayRate());
      },
    };
  }

  /**
   * True when the next Play is the explicit answer to a failed or suspended
   * scene attempt. A reported terminal error is the visible case; a failure the
   * audience caused by pausing is held in #suspendedSceneFailure so the chat
   * is not filled with duplicate retry messages while the transport waits.
   */
  #needsSceneRecovery() {
    if (this.#sceneRetryScheduled) return false;
    return this.$.isError || this.#suspendedSceneFailure !== null;
  }

  #queuePendingTrustedPlay() {
    this.#pendingTrustedPlay = true;
    this.#playRequested = true;
    if (this.#pendingTransportIntent) {
      this.#pendingTransportIntent = Object.freeze({
        ...this.#pendingTransportIntent,
        play: true,
      });
    }
    this.#syncPlayer();
  }

  #cancelPendingTrustedPlay() {
    const cancelled = Boolean(
      this.#pendingTrustedPlay
      || this.#pendingTransportIntent?.play,
    );
    this.#pendingTrustedPlay = false;
    this.#playRequested = false;
    if (this.#pendingTransportIntent) {
      this.#pendingTransportIntent = Object.freeze({
        ...this.#pendingTransportIntent,
        play: false,
      });
    }
    return cancelled;
  }

  #videoController = Object.freeze({
    play: (request) => {
      const entry = this.#playerEntry();
      const directive = entry?.directives?.find(({ type, id }) => (
        type === 'media' && id === request?.id
      ));
      if (!directive || request?.semantics !== 'detail') return false;
      this.dispatchEvent(new CustomEvent('portfolio-show-phase', {
        bubbles: true,
        composed: true,
        detail: {
          directives: [directive],
          aligned: false,
          requestId: `video:${entry.id}:${directive.id}`,
        },
      }));
      return true;
    },
  });

  /**
   * The Show header belongs to the player, and its `<slot name="actions">` is
   * already resolved when the consumer receives the player, so the share action
   * joins the header buttons as markup rather than through the config seam.
   */
  #ensureSectionLinkAction() {
    const header = this.#showPlayer?.querySelector?.('.chat-show-header');
    if (!header) return;
    const settings = header.querySelector('[data-header-action="settings"]') || null;
    let button = header.querySelector('[data-cv-show-action="section-link"]');
    if (!button) {
      header.insertAdjacentHTML('beforeend', CV_SHOW_SECTION_LINK_MARKUP);
      button = header.querySelector('[data-cv-show-action="section-link"]');
      if (!button) return;
      button.addEventListener('click', () => this.#copySectionLink());
      header.insertBefore(button, settings);
    }
    const action = resolveCvShowSectionLinkAction(key => this.#message(key), this.#sectionLinkFeedback);
    button.textContent = action.glyph;
    button.setAttribute('aria-label', action.label);
    button.title = action.label;
  }

  /**
   * The transport row belongs to the player, so the speed toggle joins it as
   * markup; it drives the narration media element, which the runtime samples
   * for captions, progress and presentation cues.
   */
  #ensureSpeedControl() {
    const controls = this.#showPlayer?.querySelector?.('.chat-show-controls');
    if (!controls) return;
    let button = controls.querySelector('[data-cv-show-action="speed"]');
    if (!button) {
      controls.insertAdjacentHTML('beforeend', CV_SHOW_SPEED_CONTROL_MARKUP);
      button = controls.querySelector('[data-cv-show-action="speed"]');
      if (!button) return;
      button.addEventListener('click', () => this.#togglePlaybackRate());
    }
    // Four rates do not fit a pressed flag: the visible text names the rate
    // the Show plays at, and the accessible label announces the same state.
    const label = this.#message(CV_SHOW_PLAYBACK_RATE_MESSAGES[this.#playbackRate] || 'tour.speed');
    button.textContent = `${this.#playbackRate}x`;
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  #togglePlaybackRate() {
    let rates = CV_SHOW_PLAYBACK_RATE_CYCLE;
    let at = rates.indexOf(this.#playbackRate);
    this.#setPlaybackRate(rates[(at + 1) % rates.length] ?? CV_SHOW_DEFAULT_PLAYBACK_RATE);
  }

  #setPlaybackRate(rate) {
    this.#playbackRate = rate;
    for (let media of new Set([this.#alignedEntry?.media, this.#speech.media])) {
      this.#applyPlaybackRate(media);
    }
    this.#ensureSpeedControl();
    // The player-facing clock speaks real time at the selected rate, so a
    // speed change rescales the displayed timeline and position in one rebind.
    this.#showPlayer?.bind?.(this.#showConfig());
  }

  #applyPlaybackRate(media) {
    if (!media || typeof media.playbackRate !== 'number') return;
    media.playbackRate = this.#playbackRate;
    if ('defaultPlaybackRate' in media) media.defaultPlaybackRate = this.#playbackRate;
  }

  // The player never builds a Show URL: the runtime that owns the route answers
  // this request with the share address of the segment on screen.
  #copySectionLink() {
    const answer = { url: '' };
    this.dispatchEvent(new CustomEvent('portfolio-show-section-link-request', {
      bubbles: true,
      composed: true,
      detail: answer,
    }));
    const request = navigator.clipboard?.writeText?.(answer.url);
    if (!answer.url || !request) {
      this.#reportSectionLinkFeedback('failed');
      return;
    }
    void request.then(
      () => this.#reportSectionLinkFeedback('copied'),
      () => this.#reportSectionLinkFeedback('failed'),
    );
  }

  #reportSectionLinkFeedback(feedback) {
    this.#clearSectionLinkFeedbackTimer();
    this.#sectionLinkFeedback = feedback;
    this.#ensureSectionLinkAction();
    this.#sectionLinkFeedbackTimer = globalThis.setTimeout?.(() => {
      this.#sectionLinkFeedback = '';
      this.#clearSectionLinkFeedbackTimer();
      this.#ensureSectionLinkAction();
    }, CV_SHOW_SECTION_LINK_FEEDBACK_MS);
  }

  #clearSectionLinkFeedbackTimer() {
    if (this.#sectionLinkFeedbackTimer === null) return;
    globalThis.clearTimeout?.(this.#sectionLinkFeedbackTimer);
    this.#sectionLinkFeedbackTimer = null;
  }

  #videoControls(entry) {
    return createCvShowVideoControls(entry?.directives, key => this.#message(key));
  }

  #notifyController(state = null) {
    this.#controller?.onIndexChange?.(Math.max(0, this.#sceneIndex));
    this.#controller?.onStateChange?.(state || (
      this.$.isRunning ? (this.$.isPaused ? 'paused' : 'playing') : 'stopped'
    ));
  }

  #acceptStory(story) {
    try {
      const sceneIds = new Set(story?.scenes?.map((scene) => scene.id) || []);
      const branchesValid = Object.values(story?.branches || {}).every((branch) => (
        sceneIds.has(branch.sceneId) && branch.return?.resume === 'paused'
      ));
      const lang = String(document.documentElement.lang || 'ru').split('-')[0];
      const locale = CV_SHOW_LOCALES[lang];
      if (story && lang !== 'ru' && locale) story = localizeShowStory(story, lang, locale);
      this.#story = story;
      this.$.isReady = Boolean(story?.version)
        && Boolean(story?.narrationLocale)
        && Array.isArray(story.short)
        && story.short.length > 0
        && story.short.every((id) => sceneIds.has(id))
        && branchesValid;
    } catch {
      this.#story = null;
      this.$.isReady = false;
    }
    this.$.statusText = this.$.isReady ? '' : this.#message('tour.dataUnavailable');
  }

  #loadStory() {
    if (this.#authoringView?.story) {
      this.#acceptStory(this.#authoringView.story);
      return;
    }
    if (CV_SHOW_RECORDED_LOCALE !== 'ru') {
      this.#acceptStory(CV_SHOW_STORY);
      return;
    }
    const source = document.getElementById('pulse-tour-story')?.textContent || '';
    try {
      this.#acceptStory(JSON.parse(source));
    } catch {
      this.#acceptStory(null);
    }
  }

  #localize() {
    this.$.tourTitle = this.#message('panel.tour');
    this.$.tourIntro = this.#message('tour.intro');
    this.$.lblDetails = this.#message('tour.details');
    this.$.lblReturn = this.#message('tour.return');
    this.$.lblResume = this.#message('tour.resume');
    this.$.lblRetry = this.#message('tour.retry');
    this.$.lblSkipMedia = this.#message('tour.skipMedia');
  }

  #message(key) {
    const locale = document.documentElement.lang || 'en';
    const messages = TOUR_LOCALE_MESSAGES[locale] || TOUR_LOCALE_MESSAGES.en;
    return messages[key] || TOUR_LOCALE_MESSAGES.en[key] || '';
  }

  #rejectUnavailableData() {
    this.$.isError = true;
    this.$.errorText = this.#message('tour.dataUnavailable');
    this.$.statusText = this.$.errorText;
    this.#appendSystemMessage(this.$.errorText, { error: true });
  }

  /**
   * The start button's answer is observed, not discarded.
   *
   * `#start` refuses for four distinct and legitimate reasons (not ready, wrong
   * mode, completed, stale request). Dropping the boolean on the floor made all
   * four look identical to the audience: the card stopped responding and nothing
   * said why. A refusal is now a reported status, so a start that cannot happen
   * is never mistaken for a start that did.
   *
   * @param {'short' | 'full'} mode
   * @param {any} [detail] originating action detail
   */
  #acceptStartIntent(mode, detail = null) {
    void this.#start(mode).catch((error) => {
      this.#reportStartRefusal(mode, error?.message || 'start-failed');
    }).then((accepted) => {
      if (!accepted) this.#reportStartRefusal(mode, detail?.reason || 'start-unavailable');
    });
  }

  /** @param {'short' | 'full'} mode @param {string} reason */
  #reportStartRefusal(mode, reason) {
    // A refusal is only interesting while the audience is still looking at the
    // card; a refusal after the show already moved on is not an error.
    if (!this.isConnected || this.$.isRunning) return;
    this.$.errorText = this.#message('tour.status.unavailable') || reason;
    this.#appendSystemMessage(this.$.errorText, { error: true });
  }

  /**
   * A start intent is a PLAY intent, and it converges rather than being dropped.
   *
   * A paused route restore leaves a live session that is `isRunning` with
   * `isPaused` and nothing playing. A paused preview presents a frame under the
   * same two flags. In both cases the audience pressing "start" means "play this
   * from where it is", and returning false here left the show prepared but
   * permanently paused with no error and no way back — the scene was rendered,
   * its narration was generated, and the transport never moved.
   *
   * So a session that exists but is not playing is resumed instead of refused.
   * A session that is already playing is idempotently successful. Only a real
   * refusal (not ready, wrong mode, completed) returns false, and the caller is
   * told instead of discarding the answer.
   *
   * @returns {boolean} whether the start intent was accepted
   */
  #convergeStartIntent(mode) {
    if (!this.$.isRunning) return false;
    if (!this.$.isPaused) return true;
    this.#resume();
    return true;
  }

  /** @param {'short' | 'full' | ''} [mode] */
  async #start(mode = '', {
    entryId = '',
    detailId = '',
    positionMs = 0,
    play = true,
    routeDriven = false,
    transportRequestId = 0,
    allowCompletedReentry = false,
  } = {}) {
    if (!this.$.isReady) return false;
    // `isRunning` means a session exists (a paused preview or a paused route
    // restore both set it), not that a show was already started. A start intent
    // against such a session is a play request, not a duplicate.
    if (this.$.isRunning) return this.#convergeStartIntent(mode);
    if (this.#mode) {
      // A start is already in flight. `#start` claims `#mode` before it awaits
      // narration resources, so for that window `#mode` is set while
      // `isRunning` is still false — a start underway, not a duplicate and not
      // a session to converge on. Refusing here dropped a legitimate start: the
      // in-flight start then completed on its own `play` value and presented
      // the scene paused, with nothing to say why.
      //
      // The audience pressing start means "play", so arm the intent that the
      // in-flight start reads when it computes its effective play state.
      this.#queuePendingTrustedPlay();
      return true;
    }
    if (mode !== 'short' && mode !== 'full') return false;
    if (this.#showCompleted && !allowCompletedReentry) return false;
    const activeTransportRequestId = transportRequestId || ++this.#transportRequestId;
    const requestId = this.#requestId;
    const playbackEntries = [...createCvShowPlaybackEntries(this.#story, mode)];
    const unavailableEntryIds = playbackEntries
      .filter(({ id }) => !this.#authoringView.mediaRegistry.entries[id]?.playable)
      .map(({ id }) => id);
    if (unavailableEntryIds.length) {
      this.#rejectUnavailableData();
      return false;
    }
    this.#mode = mode;
    this.#showCompleted = false;
    this.#detailReplacementByEntry.clear();
    this.#playbackEntries = playbackEntries;
    const requestedIndex = entryId
      ? playbackEntries.findIndex((entry) => entry.id === entryId)
      : 0;
    if (requestedIndex < 0) {
      this.#mode = '';
      this.#playbackEntries = [];
      return false;
    }
    const requestedEntry = playbackEntries[requestedIndex];
    const targetMs = Math.max(0, Math.round(Number(positionMs) || 0));
    this.#sceneIndex = requestedIndex;
    const pendingTransportIntent = Object.freeze({
      detailId: String(detailId || ''),
      play: Boolean(play),
      positionMs: targetMs,
      routeDriven: Boolean(routeDriven),
      transportRequestId: activeTransportRequestId,
    });
    this.#pendingTransportIntent = pendingTransportIntent;
    this.#mountSharedShow();
    this.#showPlayer?.bind?.(this.#showConfig());
    await this.#prepareNarrationResources();
    if (
      !this.isConnected
      || this.$.isRunning
      || requestId !== this.#requestId
      || activeTransportRequestId !== this.#transportRequestId
      || !this.#mode
    ) return false;
    this.#session = new ShowSessionState();
    this.#presentationAdmitted = false;
    this.#transportPlaying = false;
    let effectivePlay = Boolean(
      this.#pendingTrustedPlay
      || this.#pendingTransportIntent?.play,
    );
    this.#playRequested = effectivePlay;
    this.#resumePending = false;
    this.#pendingStartDetail = Object.freeze({ routeDriven: Boolean(routeDriven) });
    this.$.isRunning = true;
    this.$.isPaused = !effectivePlay;
    this.$.resumeRequired = !effectivePlay;
    const acknowledgement = await this.#appendAgentMessage({ id: `start-${mode}` }, {
      text: this.#message(`tour.start.${mode}`),
      actions: [],
      payload: null,
    });
    if (
      acknowledgement?.status !== 'completed'
      || !this.isConnected
      || !this.$.isRunning
      || requestId !== this.#requestId
      || activeTransportRequestId !== this.#transportRequestId
      || !this.#mode
    ) return false;
    effectivePlay = Boolean(
      this.#pendingTrustedPlay
      || this.#pendingTransportIntent?.play,
    );
    this.#pendingTrustedPlay = false;
    this.#playRequested = effectivePlay;
    this.$.isPaused = !effectivePlay;
    this.$.resumeRequired = !effectivePlay;
    this.#presentScene({
      startPaused: !effectivePlay || Boolean(detailId),
      positionMs: detailId ? 0 : targetMs,
    });
    if (detailId) {
      const scene = this.#story?.scenes?.find(({ id }) => id === requestedEntry.id);
      if (mode !== 'short' || !scene || scene.branchId !== detailId) {
        this.stopShow({ reason: 'route-invalid-detail' });
        return false;
      }
      await this.#enterDetails(detailId, {
        contextualCardId: `${scene.id}.actions`,
        contextualActionId: 'details',
        historicalOwnerEntryId: scene.id,
        startPaused: !effectivePlay,
        positionMs: targetMs,
        forcePrecedingSetup: true,
      });
      if (activeTransportRequestId !== this.#transportRequestId) return false;
    }
    if (this.#pendingTransportIntent?.transportRequestId === activeTransportRequestId) {
      this.#pendingTransportIntent = null;
    }
    return true;
  }

  async #prepareNarrationResources() {
    this.#narrationReady = this.#speech.prepare(this.#story).then((snapshot) => {
      this.dataset.narrationSource = snapshot.source;
      return snapshot;
    });
    this.#alignmentReady = this.#narrationReady.then(async (snapshot) => {
      const alignment = snapshot.source === 'local'
        ? await this.#alignment.prepare(this.#story)
        : this.#alignment.snapshot;
      this.dataset.alignmentSource = alignment.available ? alignment.version : 'none';
      return alignment;
    });
    return Promise.all([this.#narrationReady, this.#alignmentReady]);
  }

  async #preview(index) {
    if (!this.$.isReady || this.$.inBranch || !Number.isInteger(index)) return;
    if (index < 0 || index >= this.#playbackEntries.length) return;
    const transportRequestId = ++this.#transportRequestId;
    await Promise.all([this.#narrationReady, this.#alignmentReady]);
    if (!this.isConnected || transportRequestId !== this.#transportRequestId) return;
    const wasRunning = this.$.isRunning;
    this.#sceneIndex = index;
    this.$.isRunning = true;
    this.$.isPaused = true;
    this.$.resumeRequired = true;
    if (!wasRunning) {
      this.#session = new ShowSessionState();
      this.#presentationAdmitted = false;
      this.#transportPlaying = false;
      this.#playRequested = false;
      this.#resumePending = false;
      this.#pendingStartDetail = Object.freeze({});
    }
    this.#enterSegment(index, { startPaused: true });
  }

  async #seek(index, positionMs = 0) {
    if (!this.$.isReady || !Number.isInteger(index)) return false;
    if (index < 0 || index >= this.#playbackEntries.length) return false;
    const targetMs = Math.max(0, Math.round(Number(positionMs) || 0));
    const pendingTransportIntent = !this.$.isRunning && this.#pendingTransportIntent
      ? Object.freeze({
        ...this.#pendingTransportIntent,
        detailId: '',
        positionMs: targetMs,
      })
      : null;
    if (pendingTransportIntent) {
      this.#sceneIndex = index;
      this.#pendingTransportIntent = pendingTransportIntent;
    }
    const transportRequestId = ++this.#transportRequestId;
    // Keep the just-clicked position as the runtime preview so the player does
    // not snap back to the previous entry's stale position while the narration
    // runtime restores playback. Cleared as soon as the runtime starts speaking
    // from the restored position (see `#presentationPositionMs`).
    this.#pendingSeekPositionMs = targetMs;
    await Promise.all([this.#narrationReady, this.#alignmentReady]);
    if (
      !this.isConnected
      || !this.#mode
      || transportRequestId !== this.#transportRequestId
    ) return false;
    const wasRunning = this.$.isRunning;
    const wasPlaying = wasRunning
      ? !this.$.isPaused
      : Boolean(pendingTransportIntent?.play);
    const targetEntry = this.#playbackEntries[index] || null;
    const targetDurationMs = this.#projectDurationMsByEntry.get(targetEntry?.id);
    if (
      index === this.#playbackEntries.length - 1
      && Number.isFinite(targetDurationMs)
      && targetMs >= targetDurationMs
    ) {
      this.stopShow({ completed: true, reason: 'natural-end' });
      return true;
    }
    const replacedBranchId = this.#replacementBranchIdFor(targetEntry);
    const activeBranchId = this.$.inBranch
      ? this.#session.snapshot.playback.episodeId
      : '';
    const seekStaysInReplacementDetail = Boolean(
      this.$.inBranch
      && replacedBranchId
      && activeBranchId === replacedBranchId,
    );
    if (this.$.inBranch && !seekStaysInReplacementDetail) {
      this.#session.returnFromBranch();
      this.$.inBranch = false;
      this.#branchReturnPlayback = null;
      this.#completedDetailReview = false;
      this.#showCompleted = false;
    }
    this.#sceneIndex = index;
    if (!wasRunning) {
      this.#session = new ShowSessionState();
      this.#presentationAdmitted = false;
      this.#transportPlaying = false;
      this.#playRequested = Boolean(wasPlaying);
      this.#resumePending = false;
      this.#pendingStartDetail = Object.freeze({
        routeDriven: Boolean(pendingTransportIntent?.routeDriven),
      });
    }
    this.$.isRunning = true;
    // The seek event resets the live presentation runner. Emit it before the
    // destination entry starts its own (possibly synchronous) scene setup
    // phase; emitting it afterwards cancels that phase before it settles.
    this.dispatchEvent(new CustomEvent('portfolio-show-seek', {
      bubbles: true,
      composed: true,
      detail: { index, positionMs: targetMs },
    }));
    if (seekStaysInReplacementDetail && targetEntry) {
      const branch = this.#story?.branches?.[replacedBranchId];
      this.#session.setPlayback({
        episodeId: replacedBranchId,
        cueIndex: 0,
        positionMs: targetMs,
        playbackState: wasPlaying ? 'playing' : 'paused',
        subjectId: branch?.sceneId || targetEntry.id,
      });
      if (branch) {
        // The detail is already the active branch, but its owner scene may
        // not be physically presented yet (an earlier entry into this detail
        // was interrupted before its setup completed). Re-run the owner setup
        // unless the presented scene already matches the detail owner.
        const ownerEntry = branch.sceneId
          ? this.#story?.scenes?.find(({ id }) => id === branch.sceneId) || null
          : null;
        const needsOwnerSetup = Boolean(
          ownerEntry
          && this.#presentedSceneId !== branch.sceneId,
        );
        this.#presentEntry(branch, {
          startPaused: !wasPlaying,
          positionMs: targetMs,
          precedingSetupEntry: needsOwnerSetup ? ownerEntry : null,
        });
      }
    } else {
      this.#enterSegment(this.#sceneIndex, {
        startPaused: !wasPlaying,
        positionMs: targetMs,
      });
    }
    if (
      this.#pendingTransportIntent?.transportRequestId
      === pendingTransportIntent?.transportRequestId
    ) {
      this.#pendingTransportIntent = null;
    }
    return true;
  }

  #currentScene() {
    const entry = this.#currentEntry();
    if (!entry) return null;
    if (!entry.sceneId) return entry;
    return this.#story?.scenes?.find((scene) => scene.id === entry.sceneId) || null;
  }

  #currentEntry() {
    return this.#playbackEntries[this.#sceneIndex] || null;
  }

  /**
   * A Short segment chosen as Details keeps that replacement for the whole
   * tour. Reopening the segment (manual step, auto-advance, preview, seek)
   * must play the selected recording again, not the original Short clip.
   * @param {any} [entry]
   * @returns {string} the replacement branch id, or '' when the segment is
   *   still presented as its original Short recording.
   */
  #replacementBranchIdFor(entry) {
    if (this.#mode !== 'short' || !entry?.branchId) return '';
    const replacementBranchId = this.#detailReplacementByEntry.get(entry.id) || '';
    return entry.branchId === replacementBranchId ? replacementBranchId : '';
  }

  /**
   * Opens the segment at {@link index} in the recording selected for this
   * tour: the detail branch for a replaced segment, the Short clip otherwise.
   * The caller owns pause/play intent; the position belongs to the same
   * recording the timeline advertises for the segment.
   * @param {number} index
   * @param {{ startPaused?: boolean, positionMs?: number }} [options]
   */
  #enterSegment(index, { startPaused = false, positionMs = 0 } = {}) {
    const entry = this.#playbackEntries[index];
    if (!entry) return false;
    const replacedBranchId = this.#replacementBranchIdFor(entry);
    this.#sceneIndex = index;
    if (replacedBranchId) {
      this.#enterDetails(replacedBranchId, {
        contextualCardId: `${entry.id}.actions`,
        contextualActionId: 'details',
        historicalOwnerEntryId: entry.id,
        startPaused,
        positionMs,
      });
      return true;
    }
    this.#presentScene({ startPaused, positionMs });
    return true;
  }

  #playerEntry() {
    const activeBranchId = this.$.inBranch
      ? this.#session?.snapshot?.playback?.episodeId
      : '';
    return resolveCvShowPlayerEntry({
      inBranch: this.$.inBranch,
      activeSpeechEntry: this.#activeSpeechEntry,
      activeBranchEntry: this.#story?.branches?.[activeBranchId] || null,
      currentEntry: this.#currentEntry(),
    });
  }

  #step(direction) {
    if (!this.$.isReady) return;
    if (this.$.inBranch) {
      if (direction > 0) this.#returnFromDetails();
      return;
    }
    const nextIndex = Math.min(
      this.#playbackEntries.length - 1,
      Math.max(0, Math.max(0, this.#sceneIndex) + direction),
    );
    if (nextIndex === this.#sceneIndex) return;
    if (!this.$.isRunning || this.$.isPaused) void this.#preview(nextIndex);
    else this.#enterSegment(nextIndex);
  }

  async #waitForAttentionBarrier(requestId) {
    await this.#alignedEntry?.runtime?.whenIdle?.();
    if (requestId !== this.#requestId) {
      return Object.freeze({ status: 'cancelled' });
    }
    let settle;
    let settled = false;
    const completion = new Promise((resolve) => { settle = resolve; });
    const detail = {
      requestId,
      handled: false,
      complete: (receipt = null) => {
        if (settled) return;
        settled = true;
        settle(receipt || Object.freeze({ status: 'completed' }));
      },
    };
    this.dispatchEvent(new CustomEvent('portfolio-show-before-advance', {
      bubbles: true,
      composed: true,
      detail,
    }));
    if (!detail.handled) detail.complete(Object.freeze({ status: 'unhandled' }));
    return completion;
  }

  async #advanceAfterAttention(requestId) {
    const receipt = await this.#waitForAttentionBarrier(requestId);
    if (receipt?.status === 'cancelled') return;
    this.#advanceShort(requestId);
  }

  #advanceShort(requestId) {
    if (requestId !== this.#requestId || !this.$.isRunning || this.$.isPaused || this.$.inBranch) return;
    if (this.#sceneIndex >= this.#playbackEntries.length - 1) {
      this.stopShow({ completed: true, reason: 'natural-end' });
      return;
    }
    this.#sceneIndex += 1;
    this.#enterSegment(this.#sceneIndex);
  }

  #publishPhysicalStart(entry, requestId) {
    if (
      requestId !== this.#requestId
      || entry !== this.#activeSpeechEntry
      || !this.$.isRunning
      || !this.#playRequested
    ) return false;
    const firstPhysicalStart = !this.#presentationAdmitted;
    const publishResume = this.#resumePending && !firstPhysicalStart;
    const wasPaused = this.$.isPaused;
    this.#presentationAdmitted = true;
    this.#transportPlaying = true;
    this.#resumePending = false;
    this.$.isPaused = false;
    this.$.resumeRequired = false;
    this.$.statusText = '';
    this.#retirePausedMessage();
    if (wasPaused) this.#session.resume();
    this.#session.setPlayback({
      ...this.#session.snapshot.playback,
      playbackState: 'playing',
    });
    if (firstPhysicalStart) {
      const detail = this.#pendingStartDetail || Object.freeze({});
      this.#pendingStartDetail = null;
      this.dispatchEvent(new CustomEvent('portfolio-show-start', {
        bubbles: true,
        composed: true,
        detail,
      }));
    } else if (publishResume) {
      this.dispatchEvent(new CustomEvent('portfolio-show-resume', {
        bubbles: true,
        composed: true,
      }));
    }
    this.#syncPlayer();
    return true;
  }

  #presentScene({ startPaused = false, positionMs = 0 } = {}) {
    const entry = this.#currentEntry();
    if (!entry) return;
    this.#session.setPlayback({
      episodeId: this.#mode,
      cueIndex: this.#sceneIndex,
      positionMs,
      playbackState: 'paused',
      subjectId: entry.sceneId || entry.id,
    });
    this.$.inBranch = false;
    this.$.resumeRequired = startPaused;
    this.$.isPaused = startPaused;
    this.$.hasDetails = this.#mode === 'short' && Boolean(entry.branchId);
    this.$.isError = false;
    this.$.errorText = '';
    this.#clearSystemErrors();
    this.$.statusText = startPaused ? this.#message('tour.status.paused') : '';
    this.$.progressText = `${this.#sceneIndex + 1} / ${this.#playbackEntries.length}`;
    this.$.progressLabel = formatProgress(
      this.#message('tour.progress'),
      this.#sceneIndex + 1,
      this.#playbackEntries.length,
    );
    this.#presentEntry(entry, { startPaused, positionMs });
  }

  #presentEntry(entry, {
    startPaused = false,
    positionMs = 0,
    precedingSetupEntry = null,
  } = {}) {
    // A new scene supersedes any pending retry: the older timer must never
    // re-present a scene the transport already replaced.
    this.#cancelSceneRetry();
    this.#requestId += 1;
    const requestId = this.#requestId;
    getShowLog().info('player', 'present-entry', { entry: entry.id, startPaused, positionMs });
    this.#stopSpeech('scene-changed', { retainEntryId: entry.id });
    this.#transportPlaying = false;
    this.#playRequested = !startPaused;
    this.#resumePending = false;
    let context = createCvShowPresentationContext(entry, {
      inBranch: this.$.inBranch,
      returnLabel: this.$.lblReturn,
    });
    this.#session.appendMessage({ id: entry.id, role: 'agent', text: context.text });
    this.#appendAgentMessage(entry, context);
    this.emitShowDirective({ type: 'speech', id: `${entry.id}.speech`, text: entry.speech });
    const restorePausedCheckpoint = Boolean(
      startPaused
      && positionMs > 0
      && this.#alignment.available,
    );
    const { scheduled } = partitionCvShowAlignedDirectives(entry.directives);
    const visualDirectives = scheduled.map(({ source }) => source).filter(({ type }) => type !== 'media');
    const runPrecedingSetup = this.#alignment.available && precedingSetupEntry
      ? () => this.#runPrecedingSceneSetup(
          precedingSetupEntry,
          entry,
          requestId,
          { restorePausedCheckpoint },
        )
      : null;
    const sceneSetupReady = runPrecedingSetup && this.#presentationAdmitted
      ? runPrecedingSetup()
      : null;
    const beforeDeferredPresentation = runPrecedingSetup && !this.#presentationAdmitted
      ? runPrecedingSetup
      : null;
    // Localized narration has no recorded audio to align to: every directive fires at the moment its
    // quote is estimated to be spoken (see ttsNarration.js), one after another once setup is done.
    // The Russian browser fallback keeps the older behaviour of running them all at the start.
    let setupFinished = null;
    let rejectSetup = null;
    let cueChain = Promise.resolve();
    let timedCues = this.#alignment.available || isRussianNarrationLocale(this.#story.narrationLocale) ? [] : buildTimedCues(visualDirectives);
    const onCue = (cue) => {
      let completion = cueChain.then(async () => {
        await setupFinished;
        if (requestId !== this.#requestId) return;
        await new Promise((resolve) => {
          const detail = {
            directives: [cue.directive], aligned: false, requestId, continuation: true, scroll: cue.scroll === true, budgetMs: cue.budgetMs || 0, handled: false, complete: resolve,
          };
          this.dispatchEvent(new CustomEvent('portfolio-show-phase', { bubbles: true, composed: true, detail }));
          if (!detail.handled) resolve();
        });
      });
      cueChain = completion.catch(() => {});
      return completion;
    };
    // A restored position skips the earlier cues: bring the page to where the narration left it. It goes
    // through the cue chain, so it can never land after (and clear) a gesture that follows it.
    const restoreCue = restoredScrollCue(entry.speech, timedCues, positionMs);
    let restoreDone = false;
    const runRestore = () => {
      if (!restoreCue || restoreDone || requestId !== this.#requestId) return;
      restoreDone = true;
      // Instant: a restored page is simply there, nobody pushes it.
      onCue({ ...restoreCue, budgetMs: 1 });
    };
    const startUnalignedPresentation = this.#alignment.available ? null : async () => {
      /** @type {(value?: any) => void} */
      let finishSetup = () => {};
      setupFinished = new Promise((resolve, reject) => {
        finishSetup = resolve;
        rejectSetup = reject;
      });
      runRestore();
      // Cue continuations observe setup failure when timed cues exist; the Russian
      // browser fallback has no continuation and is handled by the start callback.
      setupFinished.catch(() => {});
      try {
        const receipt = precedingSetupEntry
          ? await this.#runPrecedingSceneSetup(precedingSetupEntry, entry, requestId)
          : await this.#runSceneSetup(entry, requestId);
        requireCvShowSceneSetupSuccess(receipt, entry.id);
        if (requestId !== this.#requestId) {
          finishSetup();
          return;
        }
        this.#presentedSceneId = entry.sceneId || entry.id;
        this.dispatchEvent(new CustomEvent('portfolio-show-phase', {
          bubbles: true,
          composed: true,
          detail: { directives: timedCues.length ? [] : visualDirectives, aligned: false, requestId },
        }));
        finishSetup();
      } catch (error) {
        rejectSetup?.(error);
        throw error;
      }
    };
    this.#showPlayer?.bind?.(this.#showConfig());
    this.#syncPlayer();
    void this.#speak(entry, requestId, {
      startPaused,
      positionMs,
      sceneSetupReady,
      beforeDeferredPresentation,
      restorePausedCheckpoint,
      onPhysicalStart: startUnalignedPresentation,
      cues: timedCues,
      onCue,
      beforeEnd: timedCues.length ? async () => {
        await cueChain;
        await this.#alignedEntry?.runtime?.whenIdle?.();
      } : undefined,
    });
    // A paused restore shows the page where the narration left it right away; a playing one does it first thing.
    if (startPaused && restoreCue) setTimeout(runRestore, 400);
  }

  #runSceneSetup(entry, requestId, { restorePausedCheckpoint = false } = {}) {
    const { sceneSetup } = partitionCvShowAlignedDirectives(entry.directives);
    let settle;
    let settled = false;
    const completion = new Promise((resolve) => { settle = resolve; });
    const detail = {
      directives: sceneSetup,
      aligned: true,
      requestId,
      restorePausedCheckpoint,
      handled: false,
      complete: (result) => {
        if (settled) return;
        settled = true;
        settle(result);
      },
    };
    this.dispatchEvent(new CustomEvent('portfolio-show-phase', {
      bubbles: true,
      composed: true,
      detail,
    }));
    if (!detail.handled) {
      detail.complete(Object.freeze({ status: 'cancelled', receipts: Object.freeze([]) }));
    }
    return completion;
  }

  async #runPrecedingSceneSetup(
    precedingEntry,
    entry,
    requestId,
    { restorePausedCheckpoint = false } = {},
  ) {
    const receipt = await this.#runSceneSetup(precedingEntry, requestId, {
      restorePausedCheckpoint,
    });
    requireCvShowSceneSetupSuccess(receipt, precedingEntry.id);
    if (requestId !== this.#requestId) return null;
    return this.#alignment.available
      ? null
      : this.#runSceneSetup(entry, requestId);
  }

  #disposeAlignedEntry() {
    let alignedEntry = this.#alignedEntry;
    alignedEntry?.media?.removeEventListener?.('timeupdate', alignedEntry.onCaptionTimeUpdate);
    alignedEntry?.media?.removeEventListener?.('play', alignedEntry.onPlaybackRateSync);
    alignedEntry?.media?.removeEventListener?.('loadedmetadata', alignedEntry.onPlaybackRateSync);
    this.#alignedEntry?.runtime?.dispose?.();
    this.#alignedEntry = null;
    this.#lastExecutionReceipt = null;
    this.#lastAlignedReset = null;
    this.#lastAlignedSeekFailure = null;
    this.#lastAlignedGenerationReceipt = null;
  }

  /**
   * @param {{
   *   error?: null | string | { code?: unknown, name?: unknown, message?: unknown },
   *   receipt?: null | Record<string, unknown>,
   *   entryId?: string,
   * }} [failure]
   */
  #speechFailureText({ error = null, receipt = null, entryId = '' } = {}) {
    const description = describeCvShowSpeechFailure({ error, receipt, entryId });
    // The technical cause goes to the Show console; the chat only gets a plain
    // note with the way out.
    getShowLog().error('player', 'speech-failure', {
      code: description.code,
      cause: description.causeKey,
      detail: description.detail,
      entry: entryId,
    });
    return this.#message('tour.error.speech');
  }

  /**
   * Scene setup may still race user-driven navigation (slow media, late
   * article mount). While narration has not physically started, re-presenting
   * the failing scene with growing settle backoff is a local pause-retry:
   * nothing audible is replayed. Once narration started, this path is never
   * used — failures become pause-and-report, and replay requires an explicit
   * user action (see #recordAlignedSeekFailure).
   */
  /**
   * Replays the current scene after a terminal presentation failure. A fresh
   * #presentEntry run supersedes every stale callback and gives the step a
   * clean scene setup, so Play/Retry always restores control.
   *
   * The recovery is exactly one attempt per user action: the suspended-failure
   * record, the pending retry timer and the per-entry attempt budget are all
   * cleared here, so a Play can neither re-consume a failed promise nor be
   * swallowed by a still-armed retry flag.
   */
  #repeatCurrentEntry() {
    if (!this.$.isRunning) return;
    this.#cancelSceneRetry();
    let wasPaused = this.$.isPaused;
    let emitResumeIfPaused = () => {
      if (!wasPaused) return;
      this.$.isPaused = false;
      this.$.resumeRequired = false;
      this.#retirePausedMessage();
      this.#session.resume();
      if (this.#presentationAdmitted) {
        this.dispatchEvent(new CustomEvent('portfolio-show-resume', {
          bubbles: true,
          composed: true,
        }));
      }
    };
    if (this.$.inBranch) {
      // Retry inside a Detail branch: leave the failed branch session and
      // re-enter the same Detail with its owner scene setup forced, so the
      // recovery path does not depend on a half-prepared presentation.
      const branchId = this.#session.snapshot.playback.episodeId;
      const branch = this.#story?.branches?.[branchId];
      if (!branch || this.#mode !== 'short') return;
      this.#stopSpeech('branch-retry');
      this.#session.returnFromBranch();
      this.$.inBranch = false;
      this.#branchReturnPlayback = null;
      this.#speechRetryAttempts.delete(branchId);
      this.$.isError = false;
      this.$.errorText = '';
      this.#clearSystemErrors();
      emitResumeIfPaused();
      void this.#enterDetails(branchId, {
        contextualCardId: `${branch.sceneId}.actions`,
        contextualActionId: 'details',
        historicalOwnerEntryId: branch.sceneId,
        forcePrecedingSetup: true,
        startPaused: false,
        positionMs: 0,
      });
      return;
    }
    const entry = this.#playbackEntries[this.#sceneIndex];
    if (!entry) return;
    this.#speechRetryAttempts.delete(entry.id);
    this.#suspendedSceneFailure = null;
    this.$.isError = false;
    this.$.errorText = '';
    this.#clearSystemErrors();
    emitResumeIfPaused();
    this.#presentEntry(entry, { startPaused: false });
  }

  #fatalErrorDetail() {
    return {
      error: true,
      actions: [{ id: 'retry', label: this.$.lblRetry, icon: 'replay' }],
      actionId: 'show-retry',
    };
  }

  /**
   * Cancels a pending scene retry. A retry that survives a pause, a stop or a
   * newer scene would re-present the entry and burn a retry attempt while the
   * show is suspended, so every owner of the transport lifecycle cancels it.
   */
  #cancelSceneRetry() {
    if (this.#sceneRetryTimer !== null) {
      globalThis.clearTimeout?.(this.#sceneRetryTimer);
      this.#sceneRetryTimer = null;
    }
    this.#sceneRetryScheduled = false;
  }

  #scheduleSceneRetry(entryId, requestId, positionMs = 0) {
    // While the show is paused there is no recovery to schedule: a failure the
    // audience is sitting through is suspended and consumed by the next
    // explicit Play. Retrying here restarted the scene under the pause, which
    // replayed the entry intro and duplicated «Повторяю шаг…» in the chat.
    if (this.$.isPaused) {
      this.#suspendedSceneFailure = Object.freeze({ entryId, positionMs });
      return true;
    }
    if (this.#sceneRetryScheduled) return true;
    // Retry replays a timeline Short entry. A Detail branch is not a timeline
    // entry: keep the failure visible and let the player recovery action
    // re-enter the branch instead of silently scheduling a no-op retry.
    const retryEntry = this.#playbackEntries.find(({ id }) => id === entryId);
    if (!retryEntry) return false;
    const attempts = this.#speechRetryAttempts.get(entryId) || 0;
    if (attempts >= CV_SHOW_SCENE_RETRY_LIMIT) return false;
    this.#sceneRetryScheduled = true;
    const settleMs = CV_SHOW_SCENE_RETRY_SETTLE_MS * (attempts + 1);
    this.#sceneRetryTimer = globalThis.setTimeout?.(() => {
      this.#sceneRetryTimer = null;
      this.#sceneRetryScheduled = false;
      if (requestId !== this.#requestId || !this.isConnected) return;
      // The audience paused while the settle window was open: the retry is
      // dropped, the attempt budget is untouched, and the next Play makes one
      // fresh attempt.
      if (this.$.isPaused) {
        this.#suspendedSceneFailure = Object.freeze({ entryId, positionMs });
        return;
      }
      this.#speechRetryAttempts.set(entryId, attempts + 1);
      this.$.isError = false;
      this.$.errorText = '';
      this.#appendSystemMessage(this.#message('tour.status.retry'));
      this.#sceneIndex = Math.max(0, this.#playbackEntries.indexOf(retryEntry));
      this.#presentEntry(retryEntry, { positionMs, startPaused: !this.#playRequested });
    }, settleMs) ?? null;
    return true;
  }

  /**
   * Failure classification context for the recovery policy: the aligned
   * entry carries the projected schedule so the failing cell's kind, layer,
   * and authored policy can be resolved from either receipt shape (engine
   * receipts carry `cellId/kind` on top level; pump-path failures carry them
   * inside `details`).
   */
  #failurePolicyInput(receipt, entryId) {
    const failure = normalizePresentationFailure(receipt) || /** @type {any} */ ({});
    let kind = String(failure.kind || '');
    let layerId = String(failure.layerId || '');
    let policy = '';
    let operationRole = '';
    const cellId = String(failure.cellId || '');
    if (cellId && this.#alignedEntry?.project) {
      const projectCell = (this.#alignedEntry.project.cells || [])
        .find(({ id }) => id === cellId);
      if (projectCell) {
        if (!layerId) layerId = cvShowCellLayerId(projectCell);
        operationRole = cvShowOperationRole(projectCell, this.#alignedEntry.project);
        if (!kind) {
          kind = projectCell.kind === 'audio-clip' ? 'audio' : projectCell.kind || '';
          if (!kind && projectCell.cue?.kind === 'focus') kind = 'attention';
          if (!kind && projectCell.cue?.kind === 'annotation') kind = 'attention';
          if (!kind && projectCell.cue?.kind === 'interaction') kind = 'interaction';
        }
        policy = String(projectCell.policy || '');
      }
    }
    return {
      cellId,
      kind,
      layerId,
      policy,
      operationRole,
      code: String(failure.code || ''),
      // Monotonicity contract: once this entry's narration has physically
      // started (first media `playing`), automatic rewind is forbidden.
      // Before narration starts, a bounded scene-setup retry is allowed
      // because nothing audible has been played yet.
      narrationStarted: this.#alignedEntry?.entryId === entryId
        && this.#alignedEntry?.runtime?.hasPlaybackStarted === true,
    };
  }

  #recordAlignedSeekFailure(receipt, requestId, entryId) {
    if (requestId !== this.#requestId) return;
    if (this.#lastAlignedSeekFailure?.operationId === receipt?.operationId) return;
    this.#lastAlignedSeekFailure = receipt;
    this.#lastAlignedGenerationReceipt = receipt;
    const input = this.#failurePolicyInput(receipt, entryId);
    const recovery = resolveFailureRecovery(input);
    getShowLog().warn('player', 'seek-failure', {
      recovery,
      status: receipt?.status,
      reason: receipt?.reason,
      phase: receipt?.phase,
      operationId: receipt?.operationId,
      requestedMs: receipt?.requestedMs,
      observedMs: receipt?.observedMs,
      details: receipt?.details,
      policyInput: input,
    });
    if (
      recovery === CV_SHOW_RECOVERY.DEGRADE
      || recovery === CV_SHOW_RECOVERY.SKIP
    ) {
      // Decorative/tolerated failure: narration must continue untouched.
      // The degraded outcome stays observable via this receipt's dispatch.
      this.dispatchEvent(new CustomEvent('portfolio-show-aligned-seek-failure', {
        bubbles: true,
        composed: true,
        detail: {
          requestId,
          entryId,
          receipt,
          recovery,
          tolerated: true,
        },
      }));
      return;
    }
    if (
      recovery === CV_SHOW_RECOVERY.PAUSE_RETRY
      && !input.narrationStarted
      && this.#scheduleSceneRetry(entryId, requestId)
    ) {
      // Bounded pause-retry before narration started: nothing audible has
      // been replayed, this is a scene setup retry, not a rewind.
      return;
    }
    // pause-report / fatal: stop advancing and report; restarting from zero
    // is only possible through an explicit user action now.
    this.$.isError = true;
    this.$.errorText = this.#speechFailureText({ receipt, entryId });
    this.pauseShow('alignment-seek-error');
    this.#appendSystemMessage(this.$.errorText, this.#fatalErrorDetail());
    this.dispatchEvent(new CustomEvent('portfolio-show-aligned-seek-failure', {
      bubbles: true,
      composed: true,
      detail: { requestId, entryId, receipt, recovery, tolerated: false },
    }));
  }

  async #attachAlignedEntry(entry, media, clip, requestId, {
    positionMs = 0,
    reason = 'alignment-ready',
    sceneSetupReady = null,
    beforeDeferredPresentation = null,
    restorePausedCheckpoint = false,
  } = {}) {
    this.#applyPlaybackRate(media);
    await sceneSetupReady;
    if (requestId !== this.#requestId) {
      return Object.freeze({ status: 'cancelled', reason: 'scene-replaced' });
    }
    const deferPresentationUntilPlayback = !this.#presentationAdmitted
      && !restorePausedCheckpoint;
    if (deferPresentationUntilPlayback && typeof media.muted === 'boolean') {
      media.muted = true;
    }
    const aligned = await this.#alignment.createEntryRuntime({
      entry,
      media,
      audioClip: clip,
      checkpointMs: positionMs > 0 ? positionMs : null,
      deferPresentationUntilPlayback,
      restorePausedCheckpoint,
      beforeDeferredPresentation,
      runPresentationOperation: (operation) => {
        let settle;
        let settled = false;
        const completion = new Promise((resolve, reject) => { settle = { resolve, reject }; });
        const detail = {
          requestId,
          entryId: entry.id,
          operation,
          restorePausedCheckpoint,
          handled: false,
          complete: (result, error = null) => {
            if (settled) return;
            settled = true;
            if (error) settle.reject(error);
            else settle.resolve(result);
          },
        };
        this.dispatchEvent(new CustomEvent('portfolio-show-presentation-operation', {
          bubbles: true,
          composed: true,
          detail,
        }));
        if (!detail.handled) {
          detail.complete(null, Object.assign(
            new Error(`CV Show presentation operation is unhandled: ${operation.projectCell.id}`),
            { code: 'CV_SHOW_PRESENTATION_OPERATION_UNHANDLED' },
          ));
        }
        return completion;
      },
      onReceipt: (receipt) => {
        if (requestId !== this.#requestId) return;
        this.#lastExecutionReceipt = receipt;
        this.#showReceiptSummary.record(receipt);
        this.#session.setPlayback({
          ...this.#session.snapshot.playback,
          positionMs: Math.round(this.#presentationPositionMs()),
        });
        this.dispatchEvent(new CustomEvent('portfolio-show-presentation-receipt', {
          bubbles: true,
          composed: true,
          detail: { requestId, entryId: entry.id, receipt },
        }));
      },
      onReset: (receipt) => {
        if (requestId !== this.#requestId) return;
        this.#lastAlignedReset = receipt;
        this.dispatchEvent(new CustomEvent('portfolio-show-aligned-reset', {
          bubbles: true,
          composed: true,
          detail: { requestId, entryId: entry.id, receipt },
        }));
      },
      onSeekFailure: (receipt) => {
        this.#recordAlignedSeekFailure(receipt, requestId, entry.id);
      },
    });
    if (requestId !== this.#requestId) {
      aligned?.runtime?.dispose?.();
      return null;
    }
    this.#disposeAlignedEntry();
    let onCaptionTimeUpdate = () => {
      // The runtime has reported the restored position — drop the pending
      // seek marker so subsequent `#presentationPositionMs` reads come from
      // the runtime, not the stale snapshot.
      this.#pendingSeekPositionMs = null;
      if (requestId === this.#requestId) this.#syncPlayer();
    };
    let onPlaybackRateSync = () => {
      if (requestId === this.#requestId) this.#applyPlaybackRate(media);
    };
    if (aligned) {
      media.addEventListener?.('timeupdate', onCaptionTimeUpdate);
      media.addEventListener?.('play', onPlaybackRateSync);
      media.addEventListener?.('loadedmetadata', onPlaybackRateSync);
    }
    this.#alignedEntry = aligned ? Object.freeze({
      ...aligned,
      entryId: entry.id,
      media,
      onCaptionTimeUpdate,
      onPlaybackRateSync,
    }) : null;
    this.#applyPlaybackRate(media);
    // Completion handoff: the presentation plan exhausting its non-narration
    // cells is the authoritative end of the final scene. The physical
    // narration 'ended' stays the middle-scene advance trigger; a last entry
    // whose audio never reports ended must not stall the show forever.
    if (aligned?.runtime?.whenComplete) {
      const completedRuntime = aligned.runtime;
      const completionRequestId = requestId;
      void completedRuntime.whenComplete().then(() => {
        if (completionRequestId !== this.#requestId) return;
        if (this.#alignedEntry?.runtime !== completedRuntime) return;
        if (!this.$.isRunning || this.$.isPaused) return;
        if (this.#sceneIndex !== this.#playbackEntries.length - 1) return;
        this.stopShow({ completed: true, reason: 'natural-end' });
      }).catch(() => {});
    }
    if (!aligned) return Object.freeze({ status: 'failed', reason: 'alignment-unavailable' });
    const projectDurationMs = projectCvShowScheduleDuration(aligned);
    if (Number.isFinite(projectDurationMs) && projectDurationMs > 0) {
      this.#projectDurationMsByEntry.set(
        entry.id,
        Math.max(projectDurationMs, this.#projectDurationMsByEntry.get(entry.id) || 0),
      );
      this.#showPlayer?.bind?.(this.#showConfig());
      this.#syncPlayer();
    }
    this.#restoringPositionMs = Math.max(0, Math.round(Number(positionMs) || 0));
    let receipt;
    try {
      receipt = await aligned.runtime.loadAndRestorePlayback({
        source: clip.audioUrl,
        positionMs,
        paused: true,
        preload: 'auto',
      }, { reason });
    } finally {
      this.#restoringPositionMs = 0;
    }
    // The runtime now reports the restored position — drop the pending seek
    // marker so future `#presentationPositionMs` reads come from the runtime.
    this.#pendingSeekPositionMs = null;
    if (requestId !== this.#requestId) return receipt;
    this.#applyPlaybackRate(media);
    this.#lastAlignedGenerationReceipt = receipt;
    // The restored coordinate is the position the audience is actually at.
    // Publishing it here keeps the shareable route coordinate truthful instead
    // of leaving the pre-restore position in the URL.
    this.#syncPlayer();
    // A completed generation means the entry preroll ran: the scene content
    // is physically presented, so it becomes the confirmed presented scene.
    // With deferred presentation the preroll waits for playback, so the scene
    // is confirmed later (on physical start / next completed setup).
    if (receipt?.status === 'completed' && !deferPresentationUntilPlayback) {
      this.#presentedSceneId = entry.sceneId || entry.id;
    }
    this.dispatchEvent(new CustomEvent('portfolio-show-aligned-generation', {
      bubbles: true,
      composed: true,
      detail: { requestId, entryId: entry.id, receipt },
    }));
    return receipt;
  }

  async #speak(entry, requestId, {
    startPaused = false,
    positionMs = 0,
    sceneSetupReady = null,
    beforeDeferredPresentation = null,
    restorePausedCheckpoint = false,
    onPhysicalStart = null,
    cues = [],
    onCue = null,
    beforeEnd = null,
  } = {}) {
    if (!this.#speech.available) {
      this.pauseShow('narration-unavailable');
      // A language without a recording can only be left for a recorded one.
      const recorded = primaryNarrationLocale(this.#story?.narrationLocale) === CV_SHOW_RECORDED_LOCALE;
      this.#appendSystemMessage(this.#message(recorded ? 'tour.unavailable' : 'tour.unavailable.switch'));
      return;
    }
    // Clear any previous seek failure so a retry attempt doesn't see stale state.
    this.#lastAlignedSeekFailure = null;
    await this.#alignmentReady;
    let sceneSetupReceipt = null;
    try {
      sceneSetupReceipt = await sceneSetupReady;
      if (sceneSetupReceipt !== null) {
        requireCvShowSceneSetupSuccess(sceneSetupReceipt, entry.id);
      }
    } catch (error) {
      if (requestId !== this.#requestId) return;
      if (this.#scheduleSceneRetry(entry.id, requestId, positionMs)) return;
      this.$.isError = true;
      this.$.errorText = this.#speechFailureText({ error, entryId: entry.id });
      this.pauseShow('scene-setup-error');
      this.#appendSystemMessage(this.$.errorText, this.#fatalErrorDetail());
      return;
    }
    if (requestId !== this.#requestId) return;
    let effectiveStartPaused = startPaused
      ? !this.#pendingTrustedPlay
      : !this.#playRequested;
    this.#pendingTrustedPlay = false;
    this.#playRequested = !effectiveStartPaused;
    this.$.isPaused = effectiveStartPaused;
    this.$.resumeRequired = effectiveStartPaused;
    let token = null;
    if (!effectiveStartPaused) {
      token = await this.#audioArbiter?.acquire?.({
        id: `cv-show-speech-${entry.id}`,
        kind: 'speech',
        pause: () => this.#speech.pause(),
        stop: () => this.#speech.cancel(),
      }) || null;
    }
    if (requestId !== this.#requestId) {
      if (token) this.#audioArbiter?.release?.(token);
      return;
    }
    if (!effectiveStartPaused && !this.#playRequested) {
      effectiveStartPaused = true;
      if (token) this.#audioArbiter?.release?.(token);
      token = null;
    }
    this.#pendingTrustedPlay = false;
    this.#playRequested = !effectiveStartPaused;
    this.$.isPaused = effectiveStartPaused;
    this.$.resumeRequired = effectiveStartPaused;
    this.#speechToken = token;
    this.#activeSpeechEntry = entry;
    const releaseSpeech = () => {
      const activeToken = this.#speechToken;
      this.#speechToken = null;
      this.#activeSpeechEntry = null;
      if (activeToken) this.#audioArbiter?.release?.(activeToken);
    };
    // A browser without a voice for the language is told once, in the chat, with the way out.
    if (
      !this.#noVoiceReported
      && !isRussianNarrationLocale(this.#story?.narrationLocale)
      && this.#speech.snapshot.source === 'browser'
      && this.#speech.hasVoice?.(this.#story.narrationLocale) === false
    ) {
      this.#noVoiceReported = true;
      this.#appendSystemMessage(this.#message('tour.noVoice'));
    }
    const startedInBranch = this.$.inBranch;
    const started = this.#speech.speak(entry.speech, {
      id: entry.id,
      lang: this.#story.narrationLocale,
      rate: this.#playbackRate,
      startPaused: effectiveStartPaused,
      cues,
      onCue,
      startAtMs: cues.length ? positionMs : 0,
      onStart: () => {
        this.#startCaptionTicker();
        if (!this.#publishPhysicalStart(entry, requestId)) return;
        if (typeof onPhysicalStart !== 'function') return;
        void onPhysicalStart().catch((error) => {
          if (requestId !== this.#requestId) return;
          if (this.#scheduleSceneRetry(entry.id, requestId, positionMs)) return;
          this.$.isError = true;
          this.$.errorText = this.#speechFailureText({ error, entryId: entry.id });
          this.pauseShow('scene-setup-error');
          this.#appendSystemMessage(this.$.errorText, this.#fatalErrorDetail());
        });
      },
      onMedia: (media, clip) => this.#attachAlignedEntry(entry, media, clip, requestId, {
        positionMs,
        reason: restorePausedCheckpoint
          ? 'paused-checkpoint'
          : positionMs > 0 ? 'branch-return' : 'alignment-ready',
        sceneSetupReady,
        beforeDeferredPresentation,
        restorePausedCheckpoint,
      }),
      beforeEnd: beforeEnd || (() => this.#alignedEntry?.runtime?.whenIdle?.()),
      onEnd: () => {
        if (requestId !== this.#requestId) return;
        if (this.#lastAlignedSeekFailure) {
          releaseSpeech();
          return;
        }
        this.#speechRetryAttempts.delete(entry.id);
        this.#transportPlaying = false;
        this.#syncPlayer();
        releaseSpeech();
        if (startedInBranch) this.#returnFromDetails();
        else void this.#advanceAfterAttention(requestId);
      },
      onError: (error, receipt) => {
        if (requestId !== this.#requestId) return;
        releaseSpeech();
        const failureText = this.#speechFailureText({ error, receipt, entryId: entry.id });
        if (receipt) {
          this.#recordAlignedSeekFailure(receipt, requestId, entry.id);
          return;
        }
        if (this.#scheduleSceneRetry(entry.id, requestId, positionMs)) return;
        this.$.isError = true;
        this.$.errorText = failureText;
        this.pauseShow('narration-error');
        this.#appendSystemMessage(failureText, this.#fatalErrorDetail());
      },
      onBlocked: () => {
        if (requestId !== this.#requestId) return;
        const activeToken = this.#speechToken;
        this.#speechToken = null;
        if (activeToken) {
          this.#audioArbiter?.release?.({ ...activeToken, reason: 'paused' });
        }
        this.pauseShow('autoplay-blocked');
      },
    });
    if (!started) {
      releaseSpeech();
      return;
    }
    if (!this.$.inBranch) {
      const nextEntry = this.#playbackEntries[this.#sceneIndex + 1];
      if (nextEntry) {
        this.#speech.prefetch?.(nextEntry.id);
        this.#alignment.prefetch?.(nextEntry.id);
        // The next scene's media sources are warmed while this scene plays, so its gallery or 360 object
        // does not wait for its own cue.
        for (const url of showMediaSourceUrls(nextEntry.directives, describePortfolioMedia)) {
          void warmShowUrl(url).catch(() => {});
        }
      }
    }
  }

  #stopSpeech(reason, { retainEntryId = '' } = {}) {
    this.#transportPlaying = false;
    this.#disposeAlignedEntry();
    if (retainEntryId) {
      this.#alignment.transition?.(retainEntryId);
      this.#speech.transition?.(retainEntryId);
    } else {
      this.#alignment.cancel?.(`CV Show ${reason}`);
      this.#speech.cancel();
    }
    const token = this.#speechToken;
    this.#speechToken = null;
    this.#activeSpeechEntry = null;
    if (token) this.#audioArbiter?.release?.({ ...token, reason });
  }

  async #enterDetails(branchId, {
    contextualCardId = '',
    contextualActionId = '',
    historicalOwnerEntryId = '',
    startPaused = false,
    positionMs = 0,
    forcePrecedingSetup = false,
  } = {}) {
    const branch = this.#story?.branches?.[branchId];
    const historicalOwnerEntry = this.#story?.scenes?.find(
      ({ id }) => id === historicalOwnerEntryId,
    );
    if (!branch || !historicalOwnerEntry || this.$.inBranch) return;
    if (!this.#authoringView.mediaRegistry.entries[branch.id]?.playable) {
      this.#rejectUnavailableData();
      return;
    }
    if (!this.$.isRunning && !this.#mode) {
      if (!await this.#prepareCompletedDetailReview(historicalOwnerEntry)) return;
    }
    const returnParentEntry = this.#currentScene();
    if (
      this.#mode !== 'short'
      || !returnParentEntry
      || !this.$.isRunning
    ) return;
    const parentPositionMs = Math.round(this.#presentationPositionMs());
    const shortPlayback = {
      ...this.#session.snapshot.playback,
      positionMs: parentPositionMs,
      playbackState: 'paused',
      cueIndex: this.#sceneIndex,
      subjectId: returnParentEntry.id,
    };
    this.#branchReturnPlayback = createCvShowBranchReturnSnapshot({
      masterProjectHash: this.#authoringView.base.authoringProjectHash,
      masterRevision: this.#authoringView.base.revision,
      returnParentEntry,
      historicalOwnerEntry,
      branchEntry: branch,
      playback: shortPlayback,
      contextualCardId,
      contextualActionId,
    });
    if (historicalOwnerEntry.id === returnParentEntry.id) {
      this.#detailReplacementByEntry.set(returnParentEntry.id, branch.id);
    }
    this.#session.enterBranch(branch.id, shortPlayback);
    this.#session.setPlayback({
      episodeId: branch.id,
      cueIndex: 0,
      positionMs,
      playbackState: 'paused',
      subjectId: branch.sceneId,
    });
    this.$.inBranch = true;
    this.$.isPaused = startPaused;
    this.$.resumeRequired = startPaused;
    this.$.hasDetails = false;
    // The owner scene becomes the presented scene only after its setup
    // actually completes (confirmed in the entry preroll / scene phase), so
    // an interrupted or failed setup keeps the previously confirmed scene and
    // a later entry re-runs the owner setup instead of trusting an intent.
    const precedingSetupEntry = forcePrecedingSetup
      ? historicalOwnerEntry
      : this.#completedDetailReview
      || this.#presentedSceneId !== historicalOwnerEntry.id
      ? historicalOwnerEntry
      : null;
    this.#presentEntry(branch, {
      startPaused,
      positionMs,
      precedingSetupEntry,
    });
  }

  async #prepareCompletedDetailReview(historicalOwnerEntry) {
    if (
      !this.#showCompleted
      || this.#completedDetailReviewPreparing
      || this.$.isRunning
      || this.#mode
      || this.$.inBranch
    ) return false;
    this.#completedDetailReviewPreparing = true;
    const requestId = this.#requestId;
    try {
      await this.#prepareNarrationResources();
      if (
        !this.isConnected
        || requestId !== this.#requestId
        || !this.#showCompleted
        || this.$.isRunning
        || this.#mode
      ) return false;
      const playbackEntries = [...createCvShowPlaybackEntries(this.#story, 'short')];
      const sceneIndex = playbackEntries.findIndex(({ id }) => id === historicalOwnerEntry.id);
      if (sceneIndex < 0) return false;
      this.#mode = 'short';
      this.#playbackEntries = playbackEntries;
      this.#sceneIndex = sceneIndex;
      this.#session = new ShowSessionState();
      this.#session.setPlayback({
        episodeId: 'short',
        cueIndex: sceneIndex,
        positionMs: 0,
        playbackState: 'paused',
        subjectId: historicalOwnerEntry.id,
      });
      this.$.isRunning = true;
      this.$.isPaused = true;
      this.$.resumeRequired = false;
      this.$.hasDetails = true;
      this.#completedDetailReview = true;
      this.#presentationAdmitted = false;
      this.#transportPlaying = false;
      this.#playRequested = false;
      this.#resumePending = false;
      this.#pendingStartDetail = Object.freeze({ completedDetailReview: true });
      this.#mountSharedShow();
      this.#showPlayer?.bind?.(this.#showConfig());
      return true;
    } catch {
      this.#rejectUnavailableData();
      return false;
    } finally {
      this.#completedDetailReviewPreparing = false;
    }
  }

  #returnFromDetails() {
    if (!this.$.inBranch) {
      // Stale return after the player was closed: the stopped show owns no
      // branch, so re-enter Short Show (remount + play) instead of no-op.
      if (resolveCvShowChatReentry({
        actionId: 'return',
        running: this.$.isRunning,
        mode: this.#mode,
        inBranch: this.$.inBranch,
      }) === CV_SHOW_REENTRY_DECISION.RESTART_SHORT) {
        void this.#start('short', { play: true, allowCompletedReentry: true });
      }
      return;
    }
    const restore = this.#branchReturnPlayback;
    if (restore) {
      const activeBranchId = this.#session.snapshot.playback.episodeId;
      const branchEntry = this.#story?.branches?.[activeBranchId];
      const historicalOwnerEntry = this.#story?.scenes?.find(
        ({ id }) => id === branchEntry?.sceneId,
      );
      validateCvShowBranchReturnSnapshot(restore, {
        masterProjectHash: this.#authoringView.base.authoringProjectHash,
        masterRevision: this.#authoringView.base.revision,
        returnParentEntry: this.#currentScene(),
        historicalOwnerEntry,
        branchEntry,
        contextualCardId: `${historicalOwnerEntry?.id}.actions`,
        contextualActionId: 'details',
      });
    }
    if (this.#completedDetailReview) {
      this.#session.returnFromBranch();
      this.stopShow({ completed: true });
      return;
    }
    // A details action from an earlier card is contextual, not a replacement
    // for the scene currently playing. Restore that current Short checkpoint.
    if (restore?.binding.historicalOwnerEntryId !== restore?.entry.id) {
      this.#requestId += 1;
      this.#stopSpeech('historical-branch-return');
      this.#session.returnFromBranch();
      this.$.inBranch = false;
      this.$.isPaused = true;
      this.$.resumeRequired = true;
      // The show returns to the checkpoint paused, so the transcript must offer
      // the explicit resume action that continues it.
      this.$.statusText = this.#message('tour.status.branchReturned');
      this.#appendSystemMessage(this.$.statusText, {
        actions: [{ id: 'resume', label: this.$.lblResume, icon: 'play_arrow' }],
        actionId: 'show-resume-after-branch',
      });
      this.#branchReturnPlayback = null;
      this.#showPlayer?.bind?.(this.#showConfig());
      void this.#restoreAfterHistoricalDetails(restore, this.#requestId);
      return;
    }
    this.#continueShortAfterDetails(this.#requestId, {
      interrupt: true,
      startPaused: this.$.isPaused,
    });
  }

  async #restoreAfterHistoricalDetails({ entry, playback }, requestId) {
    await this.#alignmentReady;
    if (requestId !== this.#requestId) return;
    const sceneSetupReady = this.#alignment.available
      ? null
      : this.#runSceneSetup(entry, requestId);
    await this.#speak(entry, requestId, {
      startPaused: true,
      positionMs: playback.positionMs,
      sceneSetupReady,
    });
  }

  #continueShortAfterDetails(requestId, { interrupt = false, startPaused = false } = {}) {
    if (!this.$.inBranch || requestId !== this.#requestId) return;
    if (interrupt) {
      this.#requestId += 1;
      requestId = this.#requestId;
      this.#stopSpeech('branch-replaced');
    }
    this.#session.returnFromBranch();
    this.$.inBranch = false;
    this.#branchReturnPlayback = null;
    if (this.#sceneIndex >= this.#playbackEntries.length - 1) {
      this.stopShow({ completed: true });
      return;
    }
    this.#sceneIndex += 1;
    this.#showPlayer?.bind?.(this.#showConfig());
    this.#enterSegment(this.#sceneIndex, { startPaused });
  }

  async #resume() {
    getShowLog().info('player', 'resume', {
      running: this.$.isRunning,
      paused: this.$.isPaused,
      error: this.$.isError,
      resumeRequired: this.$.resumeRequired,
      mediaBlocksResume: this.$.mediaBlocksResume,
      speechEntry: this.#activeSpeechEntry?.id || '',
    });
    // Stale resume after the player was closed: the stopped show owns no
    // transport, so re-enter Short Show (remount + play) instead of no-op.
    if (resolveCvShowChatReentry({
      actionId: 'resume',
      running: this.$.isRunning,
      mode: this.#mode,
      inBranch: this.$.inBranch,
    }) === CV_SHOW_REENTRY_DECISION.RESTART_SHORT) {
      await this.#start('short', { play: true, allowCompletedReentry: true });
      return;
    }
    if (!this.$.resumeRequired || this.$.mediaBlocksResume) return;
    if (!this.#activeSpeechEntry) {
      if (this.#needsSceneRecovery()) {
        this.#repeatCurrentEntry();
        return;
      }
      this.#queuePendingTrustedPlay();
      return;
    }
    if (
      this.#activeSpeechEntry
      && this.#audioArbiter
      && this.#audioArbiter.snapshot?.tokenId !== this.#speechToken?.id
    ) {
      const entry = this.#activeSpeechEntry;
      const token = await this.#audioArbiter.acquire({
        id: `cv-show-speech-${entry.id}`,
        kind: 'speech',
        pause: () => this.#speech.pause(),
        stop: () => this.#speech.cancel(),
      });
      if (!this.$.resumeRequired || this.$.mediaBlocksResume || entry !== this.#activeSpeechEntry) {
        this.#audioArbiter.release(token);
        return;
      }
      this.#speechToken = token;
    }
    this.#playRequested = true;
    const resumeAdmittedPresentation = this.#presentationAdmitted;
    this.#resumePending = resumeAdmittedPresentation;
    const alignedRuntime = this.#alignedEntry?.runtime || null;
    const speechAccepted = this.#speech.resume({ deferMedia: Boolean(alignedRuntime) });
    const mediaAccepted = speechAccepted === false || !alignedRuntime
      ? speechAccepted
      : alignedRuntime.resume();
    const accepted = speechAccepted !== false && mediaAccepted !== false;
    const completedCheckpoint = this.#lastAlignedGenerationReceipt?.presentationComplete === true;
    if (accepted === false) {
      this.#speech.pause();
      this.#playRequested = false;
      this.#resumePending = false;
    } else {
      this.$.isError = false;
      this.$.errorText = '';
      this.#clearSystemErrors();
      if (alignedRuntime && (resumeAdmittedPresentation || completedCheckpoint)) {
        const wasPaused = this.$.isPaused;
        this.#resumePending = false;
        this.#transportPlaying = true;
        this.$.isPaused = false;
        this.$.resumeRequired = false;
        this.$.statusText = '';
        this.#retirePausedMessage();
        if (wasPaused) this.#session.resume();
        this.#session.setPlayback({
          ...this.#session.snapshot.playback,
          playbackState: 'playing',
        });
        if (completedCheckpoint && !resumeAdmittedPresentation) {
          this.#presentationAdmitted = true;
          const detail = this.#pendingStartDetail || Object.freeze({});
          this.#pendingStartDetail = null;
          this.dispatchEvent(new CustomEvent('portfolio-show-start', {
            bubbles: true,
            composed: true,
            detail,
          }));
        } else {
          this.dispatchEvent(new CustomEvent('portfolio-show-resume', {
            bubbles: true,
            composed: true,
          }));
        }
      }
    }
    this.#syncPlayer();
  }

  #skipMedia() {
    this.dispatchEvent(new CustomEvent('portfolio-show-skip-media', {
      bubbles: true,
      composed: true,
    }));
  }

  #emitProductAction(action) {
    this.dispatchEvent(new CustomEvent('portfolio-show-action', {
      bubbles: true,
      composed: true,
      detail: { action },
    }));
  }

  #appendAgentMessage(entry, context, { stream = true } = {}) {
    /** @type {any[]} */
    const trailingParts = [];
    if (context.actions.length) {
      trailingParts.push(actionPart(`${entry.id}.actions`, context.actions, context.payload));
    }
    const id = `show.${entry.id}.${this.#messages.length}`;
    this.#currentMessageId = id;
    if (stream) return this.#appendStreamedMessage(id, context.text, trailingParts);
    this.#messages.push({
      id,
      role: 'agent',
      parts: [{ type: 'text', text: String(context.text || '') }, ...trailingParts],
    });
    this.#syncMessages();
    return Promise.resolve(Object.freeze({
      status: 'completed',
      text: String(context.text || ''),
      progress: 1,
      durationMs: 0,
    }));
  }

  #appendStreamedMessage(id, text, trailingParts = []) {
    const textPart = { type: 'text', text: '' };
    const message = { id, role: 'agent', parts: [textPart] };
    this.#messages.push(message);
    this.#syncMessages();
    const operation = this.#messageStream.start({
      displayId: id,
      text,
      onUpdate: (nextText) => {
        textPart.text = nextText;
        this.#syncMessages();
      },
      onCompleted: () => {
        textPart.text = String(text || '');
        if (trailingParts.length && message.parts.length === 1) message.parts.push(...trailingParts);
        this.#syncMessages();
      },
    });
    return operation.promise;
  }

  #cancelMessageStreams() {
    this.#messageStream.cancel('stop');
  }

  #appendSystemMessage(text, { error = false, actions = [], actionId = '', paused = false } = {}) {
    if (!text) return;
    /** @type {any[]} */
    const parts = [{ type: error ? 'error' : 'status', text, status: error ? 'error' : 'idle' }];
    if (actions.length) parts.push(actionPart(actionId || `show-actions-${this.#messages.length}`, actions));
    this.#statusSequence += 1;
    const id = `show.status.${this.#statusSequence}`;
    if (paused) this.#pausedMessageId = id;
    this.#messages.push({ id, role: 'system', parts });
    this.#syncMessages();
  }

  /** Playback resumed: the pause notice and its resume button are history, not a choice anymore. */
  #retirePausedMessage() {
    if (!this.#pausedMessageId) return;
    const id = this.#pausedMessageId;
    this.#pausedMessageId = '';
    this.#messages = this.#messages.filter((message) => message.id !== id);
    this.#syncMessages();
  }

  #clearSystemErrors() {
    const messages = this.#messages.filter(({ role, parts = [] }) => (
      role !== 'system' || parts.every((part) => part.type !== 'error')
    ));
    if (messages.length === this.#messages.length) return;
    this.#messages = messages;
    this.#syncMessages();
  }

  #appendActionMessage(id, actions, payload) {
    this.#messages.push({
      id: `show.action.${this.#messages.length}`,
      role: 'agent',
      parts: [actionPart(id, actions, payload)],
    });
    this.#syncMessages();
  }

  #appendPartToCurrentMessage(part) {
    const message = this.#messages.find(({ id }) => id === this.#currentMessageId);
    if (!message) return;
    message.parts.push(part);
    this.#syncMessages();
  }

  #syncMessages() {
    this.#dock?.setMessages?.(this.#messages);
  }

  #syncPlayer(terminalState = null) {
    const scene = this.#currentScene();
    const activeEntry = this.#playerEntry();
    const voiceClock = this.#browserVoiceClock();
    const captionPositionMs = voiceClock ? voiceClock.positionMs : this.#presentationPositionMsForUI();
    const caption = createCvShowCanonicalCaption(
      activeEntry?.subtitle || scene?.subtitle || '',
      voiceClock ? voiceClock.words : this.#alignedEntry?.captionTrack,
      captionPositionMs,
    );
    this.#showPlayer?.setState?.({
      index: Math.max(0, this.#sceneIndex),
      playing: this.#transportPlaying,
      state: terminalState || (this.#transportPlaying ? 'playing' : this.$.isRunning ? 'paused' : 'stopped'),
      progress: { positionMs: this.#displayPositionMs() },
      caption: {
        speaker: this.$.inBranch ? this.#message('tour.details') : 'CV',
        ...caption,
      },
      tts: activeEntry ? {
        label: this.#message('tour.tts'),
        text: activeEntry.speech,
        status: terminalState || (this.#transportPlaying ? 'playing' : this.$.isRunning ? 'paused' : 'idle'),
      } : {},
    });
    this.#notifyController(terminalState);
    this.dispatchEvent(new CustomEvent('portfolio-show-route-change', {
      bubbles: true,
      composed: true,
      detail: { state: this.routeSnapshot, terminalState },
    }));
  }
}

if (!customElements.get('portfolio-show-chat')) {
  customElements.define('portfolio-show-chat', PortfolioShowChat);
}
