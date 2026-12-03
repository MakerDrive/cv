import {
  ShowAlignedMediaRuntime,
  validateShowAlignedSequence,
} from 'symbiote-ui/chat/show-runtime';
import { warmShowUrl } from './showPrefetch.js';
import { getCvShowRuntimeAuthority } from './cvShowRuntimeAuthority.js';
import {
  createCvShowEntryTuple,
  projectCvShowPlaybackCheckpoint,
  projectCvShowDirective,
} from './presentationProjectAdapter.js';
import {
  loadCvShowWebAudioRelease,
  resolveCvShowWebAudioConfig,
} from './webAudioRelease.js';
import { playPresentationAudioClip } from './presentationAudioTransport.js';
import { createPresentationPlaybackPump } from './presentationPlaybackPump.js';
import {
  completeDegradedVisualSettlement,
  degradePresentationOperation,
} from './showAdapter.js';
import { CV_SHOW_GATE_QUEUE } from './gateQueue.js';
import { runCvShowQuietRestore } from './presentationQuietRestore.js';
import { resolveCvShowGalleryCheckpoint } from './galleryCheckpoint.js';
import {
  createCascadeTracker,
  cvShowCellLayerId,
  CV_SHOW_FAILURE_SEMANTICS,
  resolveCvShowFailureSemantics,
  resolveFailureRecovery,
} from './failurePolicy.js';
import { getShowLog } from '../show-log/index.js';

const cvShowRuntimeAuthority = getCvShowRuntimeAuthority();
const CELL_TERMINAL_STATUSES = ['failed', 'rejected', 'cancelled', 'stale', 'skipped'];

function finiteDifference(later, earlier) {
  let a = Number(later);
  let b = Number(earlier);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round(a - b) : undefined;
}

function describeCellReason(reason) {
  if (!reason || typeof reason !== 'object') return { code: String(reason || '') };
  let details = reason.details && typeof reason.details === 'object' ? reason.details : {};
  let observed = details.monotonicTimeMs ?? details.observedAt;
  return {
    code: String(reason.code || ''),
    message: String(reason.message || ''),
    budgetMs: details.budgetMs,
    activeForMs: finiteDifference(observed, details.activatedAtMonotonicTimeMs),
    lateByMs: finiteDifference(observed, details.deadlineMonotonicTimeMs),
    admissionRequired: details.admissionRequired,
    providerAdmission: details.providerAdmission,
    reportedStatuses: details.reportedStatuses,
    cause: details.cause,
    expiryMs: details.expiryMs,
  };
}

function describeMediaState(media) {
  let buffered = media?.buffered;
  let bufferedEndMs;
  try {
    if (buffered?.length) bufferedEndMs = Math.round(buffered.end(buffered.length - 1) * 1_000);
  } catch {
    bufferedEndMs = undefined;
  }
  return {
    currentMs: Math.round(Number(media?.currentTime || 0) * 1_000),
    paused: media?.paused,
    seeking: media?.seeking,
    ended: media?.ended,
    readyState: media?.readyState,
    networkState: media?.networkState,
    playbackRate: media?.playbackRate,
    bufferedEndMs,
    visibility: globalThis.document?.visibilityState,
  };
}
const MAX_PRESENTATION_PREROLL_MEDIA_DRIFT_MS = 50;
const CV_SHOW_PRESENTATION_SAMPLE_INTERVAL_MS = 250;

/**
 * Keeps the presentation executor sampled even when a browser throttles or
 * coalesces native `timeupdate` events. The aligned runtime owns pause, seek,
 * visibility and disposal lifecycle for this clock, while execution still
 * rejects every cell before its authored start.
 */
export function createCvShowPresentationSamplingSchedule(mediaDurationMs, {
  intervalMs = CV_SHOW_PRESENTATION_SAMPLE_INTERVAL_MS,
} = {}) {
  const duration = Math.max(0, Math.round(Number(mediaDurationMs) || 0));
  const interval = Math.max(1, Math.round(Number(intervalMs) || 0));
  if (!duration) return Object.freeze([]);
  const schedule = [];
  for (let timeMs = interval; timeMs < duration; timeMs += interval) {
    schedule.push(Object.freeze({
      cueId: `cv-show:presentation-sample:${timeMs}`,
      timeMs,
      alignment: Object.freeze({
        provenance: Object.freeze({ mediaDurationMs: duration }),
      }),
    }));
  }
  schedule.push(Object.freeze({
    cueId: `cv-show:presentation-sample:${duration}`,
    timeMs: duration,
    alignment: Object.freeze({
      provenance: Object.freeze({ mediaDurationMs: duration }),
    }),
  }));
  return Object.freeze(schedule);
}

function invalidAlignment(reason) {
  return Object.assign(
    new TypeError(`CV Show audio alignment is invalid: ${reason}`),
    { code: 'CV_SHOW_AUDIO_ALIGNMENT_INVALID' },
  );
}

function boundedOperationText(value, limit = 120) {
  const text = String(value ?? '').replace(/\s+/gu, ' ').trim();
  return text ? text.slice(0, limit) : '';
}

/**
 * Extracts the inner cause of a failed presentation operation: the missing
 * directive receipts and provider details carried by the operation error.
 */
function describePresentationOperationCause(error) {
  const missing = (error?.result?.receipts || [])
    .filter(({ status }) => status === 'missing')
    .map(({ id, target, reason }) => `${target || id}:${reason}`);
  const providerReason = String(error?.details?.providerReceipt?.status || '');
  return Object.freeze({
    ...(missing.length ? { targets: missing.join(', ') } : {}),
    ...(missing.length === 1 ? { cause: missing[0].split(':').pop() } : {}),
    ...(!missing.length && providerReason ? { cause: providerReason } : {}),
  });
}

function attentionGateFailure(entryId, cellId, receipt = null, snapshot = null) {
  const status = receipt?.status || snapshot?.state || 'missing';
  return Object.assign(
    new Error(`CV Show pre-audio attention gate failed: ${entryId}/${cellId}/${status}`),
    {
      code: 'CV_SHOW_SCENE_SETUP_FAILED',
      receipt,
      snapshot,
    },
  );
}

function waitForVisiblePresentationFrames(media) {
  const document = media?.ownerDocument;
  const requestFrame = document?.defaultView?.requestAnimationFrame?.bind(document.defaultView);
  if (typeof requestFrame !== 'function' || document.visibilityState === 'hidden') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    requestFrame(() => requestFrame(resolve));
  });
}

function captureAuthoringView(getAuthoringView) {
  const source = getAuthoringView?.();
  if (
    !source?.project
    || !source?.base
    || !source?.identity?.snapshot
    || !source?.identity?.media
    || !source?.mediaRegistry
  ) {
    throw invalidAlignment('authoring view');
  }
  return Object.freeze({
    base: Object.freeze({
      revision: source.base.revision,
      authoringProjectHash: source.base.authoringProjectHash,
    }),
    identity: Object.freeze(structuredClone(source.identity)),
    project: structuredClone(source.project),
    mediaRegistry: structuredClone(source.mediaRegistry),
  });
}

async function sha256Hex(bytes) {
  if (!globalThis.crypto?.subtle) throw invalidAlignment('SHA-256 unavailable');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}

async function readAlignedSequenceResponse(response, clip) {
  if (!response?.ok) throw invalidAlignment(`HTTP ${response?.status || 0}`);
  if (typeof response.arrayBuffer !== 'function') {
    throw invalidAlignment(`raw aligned sequence bytes ${clip.id}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const observedHash = await sha256Hex(bytes);
  if (observedHash !== clip.alignedSequenceSha256) {
    throw invalidAlignment(`raw aligned sequence hash ${clip.id}`);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw invalidAlignment(`aligned sequence JSON ${clip.id}`);
  }
}

export function resolveCvShowAudioAnchor(directive, index, total) {
  void index;
  void total;
  const timing = directive?.timing;
  if (timing?.phase === 'setup') {
    return Object.freeze({ anchor: 'turn-start', offsetMs: 0 });
  }
  if (
    timing?.phase !== 'speech'
    || timing.anchor !== 'speech'
    || !String(timing.quote || '')
    || !(Number(timing.offsetMs) < 0)
  ) {
    throw invalidAlignment(`directive timing ${directive?.id || ''}`);
  }
  return Object.freeze({
    anchor: 'speech',
    quote: timing.quote,
    occurrence: Number(timing.occurrence) || 1,
    edge: timing.edge === 'end' ? 'end' : 'start',
    offsetMs: Number(timing.offsetMs),
  });
}

/**
 * Separates fresh-scene navigation setup from narration-timed directives.
 * Setup runs before a paused media generation can project turn-start cues as fired.
 *
 * @param {Array<Record<string, any>>} [directives]
 */
/**
 * The failure policy needs to know what an authored cell DOES, not only how
 * it is shaped. A media montage is a visual effect (the gallery advances or it
 * does not), while a plain click may be a real user-facing action.
 * @param {any} projectCell
 * @param {any} project
 * @returns {string}
 */
export function cvShowOperationRole(projectCell, project) {
  if (!projectCell) return '';
  // Audio and narration cells are not directive cells: projectCvShowDirective
  // throws for them, and they have no media role to resolve.
  let directive = null;
  try {
    directive = projectCvShowDirective(projectCell, project);
  } catch {
    directive = null;
  }
  if (directive?.type === 'media') return 'media';
  return String(projectCell.cue?.interaction?.type || projectCell.cue?.kind || '');
}

export function partitionCvShowAlignedDirectives(directives = []) {
  const sceneSetup = [];
  const scheduled = [];
  for (let [index, source] of directives.entries()) {
    if (source?.timing?.phase === 'setup') {
      sceneSetup.push(source);
    } else {
      const at = resolveCvShowAudioAnchor(source, index, directives.length);
      scheduled.push(Object.freeze({ index, source, at }));
    }
  }
  return Object.freeze({
    sceneSetup: Object.freeze(sceneSetup),
    scheduled: Object.freeze(scheduled),
  });
}

export function requireCvShowSceneSetupSuccess(receipt, entryId = '') {
  const setupActions = receipt?.receipts;
  const setupAction = setupActions?.[0];
  if (
    receipt?.status === 'success'
    && Array.isArray(setupActions)
    && setupActions.length === 1
    && setupAction?.status === 'success'
    && setupAction.result?.status === 'completed'
  ) {
    return receipt;
  }
  const status = String(receipt?.status || 'missing');
  throw Object.assign(
    new Error(`CV Show scene setup failed: ${entryId}/${status}`),
    { code: 'CV_SHOW_SCENE_SETUP_FAILED', receipt },
  );
}

/**
 * @param {{
 *   url?: string,
 *   baseUrl?: string,
 *   fetchImpl?: typeof globalThis.fetch,
 *   appConfig?: any,
 *   userSettings?: any,
 *   getAuthoringView?: () => any,
 *   getSpeechDirectiveIds?: (entry: any) => string[] | null,
 *   host?: EventTarget | null,
 *   playbackClock?: { request?: Function, cancel?: Function, document?: Document },
 * }} [options]
 */
export function createCvShowAlignmentController({
  url = globalThis.location?.href,
  baseUrl = globalThis.document?.baseURI,
  fetchImpl = globalThis.fetch,
  appConfig,
  userSettings,
  getAuthoringView = () => cvShowRuntimeAuthority.getView(),
  getSpeechDirectiveIds = () => null,
  host = null,
  playbackClock,
} = {}) {
  let manifest = null;
  let config = null;
  const sequenceCache = new Map();
  let manifestController = null;

  const abortEntry = (id, reason = 'CV Show alignment request superseded') => {
    const cached = sequenceCache.get(id);
    if (!cached) return;
    cached.controller?.abort(new DOMException(reason, 'AbortError'));
    sequenceCache.delete(id);
  };

  const cancel = (reason = 'CV Show alignment stopped') => {
    manifestController?.abort(new DOMException(reason, 'AbortError'));
    manifestController = null;
    for (const id of [...sequenceCache.keys()]) abortEntry(id, reason);
  };

  const retain = (ids) => {
    const keep = new Set(ids.map(String));
    for (const id of [...sequenceCache.keys()]) {
      if (!keep.has(id)) abortEntry(id);
    }
  };

  const loadSequence = async (id) => {
    const clip = manifest?.byId.get(String(id || ''));
    if (!clip) throw invalidAlignment(`entry ${id || ''}`);
    if (!sequenceCache.has(clip.id)) {
      while (sequenceCache.size >= 2) abortEntry(sequenceCache.keys().next().value);
      const requestController = new AbortController();
      /** @type {{ controller: AbortController, promise: Promise<any> | null }} */
      const cached = { controller: requestController, promise: null };
      cached.promise = (async () => {
        const response = await fetchImpl(clip.sequenceUrl, {
          cache: 'default',
          credentials: 'same-origin',
          signal: requestController.signal,
        });
        const sequence = await readAlignedSequenceResponse(response, clip);
        validateShowAlignedSequence(sequence);
        if (
          sequence.hash !== clip.alignedSequenceHash
          || sequence.media?.hash !== `sha256:${clip.masterWavSha256}`
          || sequence.timelineHash !== clip.timelineHash
          || sequence.media?.durationMs !== clip.masterDurationMs
        ) {
          throw invalidAlignment(`provenance ${clip.id}`);
        }
        return sequence;
      })().catch((error) => {
        if (sequenceCache.get(clip.id) === cached) sequenceCache.delete(clip.id);
        throw error;
      });
      sequenceCache.set(clip.id, cached);
    }
    return sequenceCache.get(clip.id).promise;
  };

  const controller = {
    get available() {
      return Boolean(manifest?.byId?.size);
    },
    get snapshot() {
      return Object.freeze({
        available: controller.available,
        version: manifest?.schemaVersion || '',
        schemaVersion: manifest?.schemaVersion || '',
        releaseId: manifest?.releaseId || '',
        clipCount: manifest?.clips?.length || 0,
        timingCoverage: controller.available ? 1 : 0,
      });
    },
    async prepare(story) {
      cancel('CV Show alignment configuration changed');
      manifest = null;
      config = resolveCvShowWebAudioConfig({ url, baseUrl, appConfig, userSettings });
      if (!config || typeof fetchImpl !== 'function') return controller.snapshot;
      manifestController = new AbortController();
      try {
        manifest = await loadCvShowWebAudioRelease({
          story,
          config,
          fetchImpl,
          signal: manifestController.signal,
        });
      } catch (error) {
        if (error?.name === 'AbortError') return controller.snapshot;
        manifest = null;
        cancel('CV Show alignment preparation failed');
      }
      return controller.snapshot;
    },
    prefetch(id) {
      const clipId = String(id || '');
      const clip = manifest?.byId.get(clipId);
      if (!clip) return false;
      // The clip audio is warmed with the sequence, so the next scene starts without a network wait.
      if (clip.audioUrl) void warmShowUrl(clip.audioUrl, { fetchImpl }).catch(() => {});
      if (sequenceCache.has(clipId)) return true;
      void loadSequence(clipId).catch(() => {});
      return true;
    },
    transition(id) {
      retain([String(id || '')]);
    },
    cancel,
    /** @param {{ entry?: any, media?: any, audioClip?: any, checkpointMs?: number | null, deferPresentationUntilPlayback?: boolean, restorePausedCheckpoint?: boolean, beforeDeferredPresentation?: (() => Promise<any> | any) | null, runPresentationOperation?: any, onReceipt?: any, onReset?: any, onSeekFailure?: any }} [options] */
    async createEntryRuntime(options = {}) {
      const authoringView = captureAuthoringView(getAuthoringView);
      const {
        entry,
        media,
        audioClip,
        checkpointMs = null,
        deferPresentationUntilPlayback = false,
        restorePausedCheckpoint = false,
        beforeDeferredPresentation = null,
        runPresentationOperation,
        onReceipt,
        onReset,
        onSeekFailure,
      } = options;
      if (!controller.available || !entry || !media) return null;
      if (typeof runPresentationOperation !== 'function') {
        throw invalidAlignment(`presentation adapter ${entry.id}`);
      }
      retain([entry.id]);
      const sequence = await loadSequence(entry.id);
      const alignmentClip = manifest.byId.get(entry.id);
      let tuple = null;
      let mediaRuntime = null;
      const receiptObservers = new Set();
      const terminalReasons = new Map();
      const operationCauses = new Map();
      // Cells whose engine failure is tolerated by the failure policy
      // (decorative deadline misses etc.): the pump keeps driving the plan
      // and their dependent chain expires gracefully instead of restarting
      // the entry.
      const toleratedFailedCells = new Set();
      const degradedCellOutcomes = new Map();
      // Milestone receipts the engine already accepted, per cell: the
      // degraded-completion path must not fabricate a milestone the engine
      // has already seen.
      const acceptedMilestones = new Map();
      let cascadeTracker = null;
      const terminalReasonCode = (reason) => (
        typeof reason === 'string' ? reason : String(reason?.code || '')
      );
      /** @returns {string} recovery class, '' when the receipt is not a classifiable failure */
      const classifiableFailedReceipt = (receipt) => {
        if (receipt?.status !== 'failed' || !receipt?.cellId || !tuple) return '';
        const projectCell = (tuple.project?.cells || [])
          .find((cell) => cell.id === receipt.cellId) || null;
        const layerId = cvShowCellLayerId(projectCell || receipt) || '';
        let policy = '';
        if (projectCell) {
          try {
            policy = projectCvShowDirective(projectCell, tuple.project)?.policy || '';
          } catch {
            // Non-directive cells (audio, narration) have no policy; the
            // layer/kind-based recovery classification already covers them.
          }
        }
        const recovery = resolveFailureRecovery({
          kind: projectCell?.kind === 'audio-clip'
            ? 'audio'
            : String(projectCell?.cue?.kind || receipt.kind || ''),
          layerId,
          policy,
          code: terminalReasonCode(receipt.reason),
          narrationStarted: physicalPlaybackStarted === true,
          operationRole: cvShowOperationRole(projectCell, tuple.project),
        });
        if (recovery !== 'degrade' && recovery !== 'skip') return recovery;
        toleratedFailedCells.add(receipt.cellId);
        cascadeTracker?.markFailure(receipt.cellId);
        degradedCellOutcomes.set(receipt.cellId, Object.freeze({
          outcome: terminalReasonCode(receipt.reason) || 'failed',
          fallback: 'none-skipped',
        }));
        return recovery;
      };
      const logCellTerminal = (receipt, recovery) => {
        let projectCell = (tuple?.project?.cells || [])
          .find((cell) => cell.id === receipt.cellId) || null;
        let level = receipt.status === 'failed' && !toleratedFailedCells.has(receipt.cellId)
          ? 'warn'
          : 'info';
        getShowLog().log('cell', receipt.status, {
          cellId: receipt.cellId,
          kind: String(projectCell?.cue?.kind || projectCell?.kind || receipt.kind || ''),
          layerId: cvShowCellLayerId(projectCell || receipt) || '',
          mediaTimeMs: tuple?.execution?.snapshot?.mediaTimeMs,
          recovery: recovery || undefined,
          tolerated: toleratedFailedCells.has(receipt.cellId),
          ...describeCellReason(receipt.reason),
        }, level);
      };
      /**
       * Annotates an expiry skip that follows from a tolerated failed cell:
       * the dependent keeps the engine `skipped` terminal but gains a
       * machine-readable cascade marker so the aggregate report attributes
       * the whole dropped visual branch to its single root failure.
       */
      const annotateCascadeSkip = (receipt) => {
        if (
          receipt?.status !== 'skipped'
          || !receipt?.cellId
          || !cascadeTracker
          || terminalReasonCode(receipt.reason) !== 'PRESENTATION_EFFECT_EXPIRED'
        ) {
          return receipt;
        }
        const cascade = cascadeTracker.classifySkip(receipt.cellId);
        if (!cascade) return receipt;
        return Object.freeze({
          ...receipt,
          providerReceipt: Object.freeze({
            ...(typeof receipt.providerReceipt === 'object' && receipt.providerReceipt
              ? receipt.providerReceipt
              : {}),
            outcome: 'dependency-failed',
            cascade: true,
            cascadeFrom: cascade.cascadeFrom,
            rootCauseCellId: cascade.rootCauseCellId,
          }),
        });
      };
      const receiveAcceptedReceipt = (receipt) => {
        if (
          receipt?.cellId
          && ['acted', 'ready', 'first-frame', 'settled'].includes(receipt?.status)
        ) {
          const milestones = acceptedMilestones.get(receipt.cellId) || [];
          milestones.push(receipt);
          acceptedMilestones.set(receipt.cellId, milestones);
        }
        if (CELL_TERMINAL_STATUSES.includes(receipt?.status) && receipt?.cellId) {
          terminalReasons.set(receipt.cellId, Object.freeze({
            status: receipt.status,
            code: terminalReasonCode(receipt.reason),
          }));
          logCellTerminal(receipt, classifiableFailedReceipt(receipt));
        }
        const outgoing = annotateCascadeSkip(receipt);
        onReceipt?.(outgoing);
        for (const observer of [...receiptObservers]) observer(outgoing);
      };
      const adapterMethod = async (operation, kind) => {
        // The engine activates the effect synchronously before this call, so
        // this instant is the start of its hard deadline window.
        let startedAt = performance.now();
        const source = projectCvShowDirective(operation.projectCell, tuple.project);
        // The engine input omits the operation kind (it is implied by the
        // adapter method that was selected) and the receipts the engine has
        // already accepted for the cell. Provider validation and degraded
        // completion read both, so the catch path works on the same enriched
        // operation the provider received.
        const providerOperation = Object.freeze({
          ...operation,
          kind,
          source,
          activatedAt: startedAt,
          playbackRate: Math.max(0.25, Number(media?.playbackRate) || 1),
          providerState: { admissionReported: false },
        });
        let log = getShowLog();
        let cellId = String(operation.scheduleCell?.cellId || operation.projectCell?.id || '');
        log.debug('cell', 'start', {
          cellId,
          kind,
          cue: String(operation.projectCell?.cue?.kind || ''),
          operationId: operation.operationId,
          gestureMs: operation.projectCell?.timing?.gestureDurationMs,
          mediaTimeMs: tuple.execution.snapshot.mediaTimeMs,
        });
        try {
          let result = await runPresentationOperation(providerOperation);
          log.debug('cell', 'done', {
            cellId,
            elapsedMs: Math.round(performance.now() - startedAt),
          });
          return result;
        } catch (error) {
          log.warn('cell', 'operation-error', {
            cellId,
            kind,
            elapsedMs: Math.round(performance.now() - startedAt),
            aborted: operation.signal?.aborted === true,
            mediaTimeMs: tuple.execution.snapshot.mediaTimeMs,
            ...describeCellReason(error),
          });
          const missing = (error?.result?.receipts || [])
            .filter(({ status }) => status === 'missing')
            .map(({ id, target, reason }) => `${target || id}:${reason}`);
          if (missing.length) {
            operationCauses.set(operation.projectCell.id, Object.freeze({
              targets: missing.join(', '),
              cause: missing[0].split(':').pop() || '',
            }));
          } else if (error?.message) {
            operationCauses.set(operation.projectCell.id, Object.freeze({
              cause: error.code || '',
              message: boundedOperationText(error.message),
            }));
          }
          // Soft cells (focus frames, markers, annotations, scrolls, native
          // selections) whose provider failed before any receipt was accepted
          // are completed degraded instead of failing the engine terminal:
          // narration and downstream soft dependents continue, the degraded
          // outcome stays machine-readable on the receipt. Deadline/aborted
          // failures are already engine-terminal; they rethrow and are
          // tolerated by the playback pump policy instead.
          if (!operation.signal?.aborted && error?.code !== 'PRESENTATION_EFFECT_DEADLINE_MISSED') {
            const softSemantics = resolveCvShowFailureSemantics({
              kind: String(operation.projectCell?.cue?.kind || kind || ''),
              layerId: cvShowCellLayerId(operation.projectCell),
              operationRole: cvShowOperationRole(operation.projectCell, tuple.project),
            });
            if (softSemantics === CV_SHOW_FAILURE_SEMANTICS.SOFT) {
              degradedCellOutcomes.set(operation.projectCell.id, Object.freeze({
                outcome: String(error?.code || 'operation-failed'),
                fallback: 'none-skipped',
              }));
              const cellId = String(
                operation.scheduleCell?.cellId || operation.projectCell?.id || '',
              );
              const reportedReceipts = acceptedMilestones.get(cellId) || [];
              const failedOperation = Object.freeze({
                ...providerOperation,
                reportedReceipts,
              });
              const firstMilestone = kind === 'interaction' ? 'acted' : 'first-frame';
              if (
                reportedReceipts.some(({ status }) => status === firstMilestone)
                && completeDegradedVisualSettlement(failedOperation, {
                  outcome: String(error?.code || 'operation-failed'),
                  fallback: 'none-skipped',
                })
              ) {
                return undefined;
              }
              if (reportedReceipts.length === 0) {
                return degradePresentationOperation(failedOperation, {
                  outcome: String(error?.code || 'operation-failed'),
                  fallback: 'none-skipped',
                });
              }
            }
          }
          throw error;
        }
      };
      tuple = createCvShowEntryTuple(authoringView.project, entry.id, sequence, {
        checkpointMs,
        speechDirectiveIds: getSpeechDirectiveIds(entry),
        mediaAdmission: { audioClip, alignmentClip },
        mediaAncestry: authoringView.mediaRegistry,
        adapter: {
          playAudioClip: (operation) => playPresentationAudioClip(media, operation, {
            seekTransport: (mediaTimeMs) => mediaRuntime.seekTransport(mediaTimeMs, {
              reason: `project-audio-clip:${operation.projectCell.id}`,
            }),
          }),
          runInteraction: (operation) => adapterMethod(operation, 'interaction'),
          runAttention: (operation) => adapterMethod(operation, 'attention'),
          waitForState: (operation) => adapterMethod(operation, 'state'),
        },
        onReceipt: receiveAcceptedReceipt,
      });
      cascadeTracker = createCascadeTracker(tuple.playbackPlan?.cells || []);
      if (
        tuple.masterProjectHash !== authoringView.base.authoringProjectHash
        || tuple.masterRevision !== authoringView.base.revision
      ) {
        throw invalidAlignment(`authoring base ${entry.id}`);
      }
      let disposed = false;
      let attentionGateInProgress = false;
      let restoreInProgress = false;
      let physicalPlaybackStarted = false;
      let playbackRequested = false;
      let deferredPresentationStarted = false;
      let deferredPresentationCompleted = false;
      let deferredPresentationPromise = null;
      let deferredPresentationError = null;
      let deferredMediaStartSeconds = 0;
      let restoredProjectPositionMs = 0;
      let playbackPump = null;
      const deferPresentation = deferPresentationUntilPlayback && !restorePausedCheckpoint;
      const mutedAdmission = deferPresentation && media.muted === true;
      const normalizeDeferredMediaStart = () => {
        const observedSeconds = Math.max(0, Number(media.currentTime || 0));
        const driftMs = Math.abs(observedSeconds - deferredMediaStartSeconds) * 1_000;
        if (
          media.paused === true
          && (mutedAdmission || driftMs <= MAX_PRESENTATION_PREROLL_MEDIA_DRIFT_MS)
          && driftMs > 0
        ) {
          mediaRuntime.seek(Math.round(deferredMediaStartSeconds * 1_000), {
            reason: 'presentation-preroll-normalization',
          });
        }
      };
      mediaRuntime = new ShowAlignedMediaRuntime({
        media,
        schedule: [],
        onReset,
        onSeekFailure,
        playbackClock,
      });
      playbackPump = createPresentationPlaybackPump({
        execution: tuple.execution,
        playbackPlan: tuple.playbackPlan,
        media,
        isFailureTolerated: (cellId) => toleratedFailedCells.has(String(cellId || '')),
        gate: {
          hasPending: () => CV_SHOW_GATE_QUEUE.hasPending,
          run: () => CV_SHOW_GATE_QUEUE.run(),
        },
        onFailure: (error) => {
          const failedCellId = String(error?.details?.cellId || '');
          if (toleratedFailedCells.has(failedCellId)) {
            // A tolerated decorative failure already terminalized in the
            // execution engine; the pump relaunches to continue with the
            // remaining cells. Narration is never touched.
            queueMicrotask(() => {
              playbackPump.resume?.('tolerated-cell-failure');
            });
            return;
          }
          const terminalReason = terminalReasons.get(failedCellId);
          const operationCause = operationCauses.get(failedCellId);
          getShowLog().error('pump', 'stopped', {
            cellId: failedCellId,
            terminal: terminalReason,
            operationCause,
            execution: {
              state: tuple.execution.snapshot.state,
              mediaTimeMs: tuple.execution.snapshot.mediaTimeMs,
              activeCount: tuple.execution.snapshot.activeCount,
              activeOperationId: tuple.execution.snapshot.activeOperationId,
              lastSampleReason: tuple.execution.snapshot.lastSampleReason,
            },
            media: describeMediaState(media),
          });
          onSeekFailure?.(Object.freeze({
            status: 'failed',
            reason: error?.code || 'presentation-playback-failed',
            operationId: tuple.execution.snapshot.activeOperationId,
            requestedMs: tuple.execution.snapshot.mediaTimeMs || 0,
            observedMs: Math.max(0, Math.round(Number(media.currentTime || 0) * 1_000)),
            phase: 'presentation-playback',
            details: Object.freeze({
              message: String(error?.message || error || ''),
              ...(terminalReason?.status ? { terminalStatus: terminalReason.status } : {}),
              ...(operationCause?.targets || operationCause?.cause || operationCause?.message
                ? {
                  targets: operationCause.targets || '',
                  cause: operationCause.cause || '',
                  operationMessage: operationCause.message || '',
                }
                : {}),
              ...(terminalReason?.code && !operationCause?.cause
                ? { cause: terminalReason.code }
                : {}),
              ...(!operationCause && describePresentationOperationCause(error)),
            }),
          }));
        },
      });
      const mediaListeners = {
        playing: () => {
          physicalPlaybackStarted = true;
          playbackRequested = true;
          if (deferPresentation && !deferredPresentationCompleted) {
            if (!deferredPresentationStarted) void startDeferredPresentation();
            return;
          }
          playbackPump.resume('media-playing');
        },
        seeking: () => {
          if (attentionGateInProgress) void tuple.execution.seek();
        },
      };
      for (let [type, listener] of Object.entries(mediaListeners)) {
        media.addEventListener?.(type, listener);
      }
      const projectCellById = new Map(tuple.project.cells.map((cell) => [cell.id, cell]));
      // Directives that leave the page in a state the audience must see again
      // at a checkpoint: which article is open and what is selected inside it.
      // Framing, markers and the gallery montage are NOT state — replaying them
      // would re-present gestures the audience never made.
      const CHECKPOINT_STATE_INTERACTIONS = new Set(['navigate', 'native']);
      const checkpointStateCells = (checkpointMs) => {
        const at = Number(checkpointMs) || 0;
        return tuple.schedule.cells.filter((cell) => {
          if (cell.kind === 'narration') return false;
          if (!Number.isFinite(cell.plannedBarriers?.settled)) return false;
          if (cell.startMs >= at || cell.plannedBarriers.settled > at) return false;
          const projectCell = projectCellById.get(cell.cellId);
          const interaction = String(projectCell?.cue?.interaction?.type || '');
          return CHECKPOINT_STATE_INTERACTIONS.has(interaction);
        });
      };
      // The gallery frame a paused checkpoint landed on. The montage itself is
      // never replayed: the audience gets the frame it was reading, not the
      // whole sequence again.
      const galleryCheckpoint = (checkpointMs) => {
        const at = Number(checkpointMs) || 0;
        for (const cell of tuple.schedule.cells) {
          const projectCell = projectCellById.get(cell.cellId);
          if (String(projectCell?.cue?.interaction?.type || '') !== 'click') continue;
          const directive = projectCvShowDirective(projectCell, tuple.project);
          if (directive?.type !== 'media' || !Array.isArray(directive.frames)) continue;
          const resolved = resolveCvShowGalleryCheckpoint({
            cellStartMs: cell.startMs,
            gestureDurationMs: Number(projectCell?.timing?.gestureDurationMs) || 0,
            frames: directive.frames,
            frameHoldMs: directive.frameHoldMs,
            checkpointMs: at,
          });
          if (resolved) return Object.freeze({ target: String(directive.target || ''), ...resolved });
        }
        return null;
      };
      // Hands the page the frame to put the gallery back on. Deliberately not
      // awaited: the show is pausing here and the gallery player mounts lazily,
      // so gating the transport pause on a media mount would hang a paused deep
      // link behind a spinner. The page reports a failed restore as a runtime
      // error rather than letting the audience sit on a silently wrong frame.
      const restoreGalleryCheckpoint = (checkpoint) => {
        if (!checkpoint?.target || !host) return;
        host.dispatchEvent(new CustomEvent('portfolio-show-media-checkpoint', {
          bubbles: true,
          composed: true,
          detail: Object.freeze({ target: checkpoint.target, frame: checkpoint.frame }),
        }));
      };
      const runSetup = (
        positionMs = tuple.schedule.presentationStartMs,
        { quiet = false } = {},
      ) => {
        let replay = async () => {
          let prerollCells = tuple.schedule.cells.filter((cell) => (
            cell.kind !== 'narration'
            && cell.startMs < tuple.schedule.presentationStartMs
            && Number.isFinite(cell.plannedBarriers?.settled)
            && cell.plannedBarriers.settled <= tuple.schedule.presentationStartMs
          ));
          let replayed = new Map();
          for (let cell of [...prerollCells, ...checkpointStateCells(positionMs)]) {
            replayed.set(cell.cellId, cell);
          }
          let snapshot = tuple.execution.snapshot;
          for (let cell of [...replayed.values()].sort((left, right) => left.startMs - right.startMs)) {
            tuple.execution.sample({
              mediaTimeMs: cell.startMs,
              reason: cell.startMs === 0 ? 'entry-setup' : 'entry-preroll',
            });
            snapshot = await tuple.execution.whenIdle();
            let terminal = snapshot.terminal.find(({ cellId }) => cellId === cell.cellId);
            if (terminal?.status === 'failed' || !terminal) {
              let reason = terminalReasons.get(cell.cellId);
              throw Object.assign(
                new Error(`CV Show presentation setup failed: ${entry.id}/${cell.cellId}`),
                {
                  code: 'CV_SHOW_SCENE_SETUP_FAILED',
                  snapshot,
                  details: Object.freeze({
                    terminalStatus: terminal?.status || 'missing',
                    ...(reason?.code ? { cause: reason.code } : {}),
                  }),
                },
              );
            }
          }
          return snapshot;
        };
        return quiet ? runCvShowQuietRestore(replay) : replay();
      };
      const crossBoundaryAttentionCells = tuple.schedule.cells.filter((cell) => {
        const projectCell = projectCellById.get(cell.cellId);
        return cell.kind !== 'narration'
          && cell.kind !== 'interaction'
          && cell.kind !== 'state'
          && cell.startMs < tuple.schedule.presentationStartMs
          && Number.isFinite(cell.plannedBarriers?.settled)
          && cell.plannedBarriers.settled > tuple.schedule.presentationStartMs
          && projectCell
          && projectCvShowDirective(projectCell, tuple.project).policy === 'required';
      });
      const waitForAcceptedAttentionSettlement = (cell) => {
        let settled = false;
        let firstFrameReceipt = null;
        let resolvePromise;
        let rejectPromise;
        const finish = (settle, value) => {
          if (settled) return;
          settled = true;
          receiptObservers.delete(observe);
          settle(value);
        };
        const observe = (receipt) => {
          if (receipt.cellId !== cell.cellId || receipt.kind !== 'attention') return;
          if (receipt.status === 'first-frame') {
            firstFrameReceipt = receipt;
            return;
          }
          if (receipt.status === 'settled' && firstFrameReceipt) {
            finish(resolvePromise, Object.freeze({
              firstFrame: firstFrameReceipt,
              settled: receipt,
            }));
            return;
          }
          finish(
            rejectPromise,
            attentionGateFailure(entry.id, cell.cellId, receipt, tuple.execution.snapshot),
          );
        };
        const promise = new Promise((resolve, reject) => {
          resolvePromise = resolve;
          rejectPromise = reject;
        });
        receiptObservers.add(observe);
        return Object.freeze({
          promise,
          cancel(error) {
            finish(rejectPromise, error);
          },
        });
      };
      const requirePausedMediaAtStart = async (cell, receipt = null) => {
        if (
          media.paused === true
          && Math.abs(Number(media.currentTime) - deferredMediaStartSeconds) < 0.0005
        ) return;
        await tuple.execution.pause();
        throw attentionGateFailure(
          entry.id,
          cell.cellId,
          receipt,
          tuple.execution.snapshot,
        );
      };
      const requireCurrentAcceptedAttentionSettlement = (cell, receipts) => {
        const snapshot = tuple.execution.snapshot;
        const barrier = snapshot.barriers.find(({ cellId }) => cellId === cell.cellId);
        if (
          snapshot.state === 'running'
          && snapshot.generation === receipts.firstFrame.generation
          && snapshot.generation === receipts.settled.generation
          && barrier?.barriers.includes('first-frame')
          && barrier?.barriers.includes('settled')
        ) return;
        throw attentionGateFailure(entry.id, cell.cellId, receipts.settled, snapshot);
      };
      const runCrossBoundaryAttentionGate = async () => {
        if (crossBoundaryAttentionCells.length === 0) return tuple.execution.snapshot;
        attentionGateInProgress = true;
        try {
          for (let index = 0; index < crossBoundaryAttentionCells.length; index += 1) {
            const cell = crossBoundaryAttentionCells[index];
            await requirePausedMediaAtStart(cell);
            if (index > 0) {
              const idle = await tuple.execution.whenIdle();
              const previous = crossBoundaryAttentionCells[index - 1];
              const terminal = idle.terminal.find(({ cellId }) => cellId === previous.cellId);
              if (terminal?.status !== 'completed') {
                throw attentionGateFailure(entry.id, previous.cellId, null, idle);
              }
            }
            await waitForVisiblePresentationFrames(media);
            await requirePausedMediaAtStart(cell);
            if (tuple.execution.snapshot.state === 'paused') tuple.execution.resume();
            const settlement = waitForAcceptedAttentionSettlement(cell);
            let sampled;
            try {
              sampled = tuple.execution.sample({
                mediaTimeMs: tuple.schedule.presentationStartMs,
                reason: 'entry-attention-preroll',
              });
            } catch (error) {
              settlement.cancel(error);
              await settlement.promise;
            }
            if (sampled.activeCellId !== cell.cellId) {
              const error = attentionGateFailure(entry.id, cell.cellId, null, sampled);
              settlement.cancel(error);
              await settlement.promise;
            }
            const receipts = await settlement.promise;
            await requirePausedMediaAtStart(cell, receipts.settled);
            requireCurrentAcceptedAttentionSettlement(cell, receipts);
            const idle = await tuple.execution.whenIdle();
            const terminal = idle.terminal.find(({ cellId }) => cellId === cell.cellId);
            if (terminal?.status !== 'completed') {
              throw attentionGateFailure(entry.id, cell.cellId, receipts.settled, idle);
            }
          }
          return tuple.execution.snapshot;
        } finally {
          attentionGateInProgress = false;
        }
      };
      const heldAttentionCells = tuple.heldAttentionDirectiveIds.map((directiveId) => (
        tuple.schedule.cells.find(({ cellId }) => cellId === `cv-show:cue:${directiveId}`)
      )).filter(Boolean);
      const runHeldCheckpointAttention = () => runCvShowQuietRestore(async () => {
        for (const cell of heldAttentionCells) {
          tuple.execution.sample({
            mediaTimeMs: cell.gesture?.startMs ?? cell.startMs,
            reason: 'checkpoint-attention-restore',
          });
          const idle = await tuple.execution.whenIdle();
          const terminal = idle.terminal.find(({ cellId }) => cellId === cell.cellId);
          // Match runSetup: an expired held cell is `skipped`, not `failed`.
          // Only a provider failure or a missing cell aborts the checkpoint
          // restore; a skipped cue leaves playback in a settle-able state.
          if (terminal?.status === 'failed' || !terminal) {
            throw attentionGateFailure(entry.id, cell.cellId, null, idle);
          }
        }
        return tuple.execution.snapshot;
      });
      const startDeferredPresentation = () => {
        if (deferredPresentationStarted || disposed) {
          return deferredPresentationPromise || Promise.resolve(tuple.execution.snapshot);
        }
        deferredPresentationStarted = true;
        deferredPresentationPromise = (async () => {
          mediaRuntime.pause();
          normalizeDeferredMediaStart();
          await beforeDeferredPresentation?.();
          if (disposed) return tuple.execution.snapshot;
          if (tuple.execution.snapshot.state === 'paused') tuple.execution.resume();
          await runSetup(undefined, { quiet: checkpointMs !== null });
          await runCrossBoundaryAttentionGate();
          await runHeldCheckpointAttention();
          deferredPresentationCompleted = true;
          if (!disposed && playbackRequested) {
            normalizeDeferredMediaStart();
            if (mutedAdmission) media.muted = false;
            playbackPump.resume('deferred-presentation-ready');
          }
          return tuple.execution.snapshot;
        })().catch((error) => {
          deferredPresentationCompleted = true;
          deferredPresentationError = error;
          playbackRequested = false;
          const failedTerminal = error?.snapshot?.terminal?.find?.(({ status }) => (
            status !== 'completed'
          )) || null;
          onSeekFailure?.(Object.freeze({
            status: 'failed',
            reason: error?.code || 'presentation-preroll-failed',
            operationId: tuple.execution.snapshot.activeOperationId,
            requestedMs: 0,
            observedMs: Math.max(0, Math.round(Number(media.currentTime || 0) * 1_000)),
            phase: 'presentation-preroll',
            details: Object.freeze({
              message: String(error?.message || ''),
              cellId: String(error?.receipt?.cellId || failedTerminal?.cellId || ''),
              receiptStatus: String(error?.receipt?.status || ''),
              terminal: failedTerminal,
              provider: error?.details || null,
            }),
          }));
          return tuple.execution.snapshot;
        });
        return deferredPresentationPromise;
      };
      const runtime = Object.freeze({
        media,
        get presentationPositionMs() {
          return Math.max(restoredProjectPositionMs, playbackPump.positionMs);
        },
        async loadAndRestorePlayback(snapshot, context) {
          restoreInProgress = true;
          try {
            const requestedProjectTimeMs = Math.max(
              0,
              Math.round(Number(snapshot?.positionMs) || 0),
            );
            const checkpoint = tuple.playbackCheckpoint?.projectTimeMs === requestedProjectTimeMs
              ? tuple.playbackCheckpoint
              : projectCvShowPlaybackCheckpoint(tuple.playbackPlan, requestedProjectTimeMs);
            const presentationComplete = checkpoint.phase === 'after'
              && checkpoint.projectTimeMs >= tuple.projectDurationMs;
            restoredProjectPositionMs = checkpoint.projectTimeMs;
            deferredMediaStartSeconds = checkpoint.sourceTimeMs / 1_000;
            if (!deferPresentation) {
              await beforeDeferredPresentation?.();
              await runSetup(checkpoint.projectTimeMs, {
                quiet: restorePausedCheckpoint || checkpointMs !== null || requestedProjectTimeMs > 0,
              });
              await runHeldCheckpointAttention();
              restoreGalleryCheckpoint(galleryCheckpoint(checkpoint.projectTimeMs));
            }
            await tuple.execution.pause();
            if (presentationComplete) {
              media.pause?.();
              if (!deferPresentation) await runCrossBoundaryAttentionGate();
              return Object.freeze({
                status: 'completed',
                reason: 'presentation-complete',
                requestedMs: checkpoint.sourceTimeMs,
                observedMs: checkpoint.sourceTimeMs,
                presentationComplete: true,
              });
            }
            const generation = await mediaRuntime.loadAndRestorePlayback({
              ...snapshot,
              positionMs: checkpoint.sourceTimeMs,
            }, context);
            if (generation?.status !== 'completed') return generation;
            if (!deferPresentation) await runCrossBoundaryAttentionGate();
            restoreInProgress = false;
            if (!disposed && playbackRequested) {
              if (deferPresentation && !physicalPlaybackStarted) {
                mediaRuntime.resume();
              } else if (!deferPresentation) {
                if (mutedAdmission) media.muted = false;
                playbackPump.resume('restore-ready');
              }
            }
            return Object.freeze({
              ...generation,
              presentationComplete,
            });
          } finally {
            restoreInProgress = false;
          }
        },
        pause() {
          playbackRequested = false;
          return playbackPump.pause('runtime-pause');
        },
        resume() {
          if (attentionGateInProgress || restoreInProgress) {
            playbackRequested = true;
            return true;
          }
          if (deferPresentation && !physicalPlaybackStarted) {
            playbackRequested = true;
            return mediaRuntime.resume();
          }
          if (
            deferPresentation
            && deferredPresentationStarted
            && !deferredPresentationCompleted
          ) {
            playbackRequested = true;
            return true;
          }
          playbackRequested = true;
          if (mutedAdmission) media.muted = false;
          return playbackPump.resume('runtime-resume');
        },
        async whenIdle() {
          if (deferredPresentationPromise) await deferredPresentationPromise;
          if (deferredPresentationError) throw deferredPresentationError;
          return tuple.execution.whenIdle();
        },
        whenComplete() {
          return playbackPump.whenComplete();
        },
        stop() {
          playbackRequested = false;
          return playbackPump.stop('runtime-stop');
        },
        get hasPlaybackStarted() {
          return physicalPlaybackStarted === true;
        },
        degradedOutcomes() {
          return Object.freeze({
            cells: Object.freeze([...degradedCellOutcomes.keys()]),
            details: Object.freeze(Object.fromEntries(degradedCellOutcomes)),
          });
        },
        dispose() {
          if (disposed) return;
          disposed = true;
          playbackRequested = false;
          for (let [type, listener] of Object.entries(mediaListeners)) {
            media.removeEventListener?.(type, listener);
          }
          void playbackPump.dispose('runtime-dispose');
          mediaRuntime.dispose();
        },
      });
      const captionTrack = Object.freeze(tuple.audioComposition.clips.flatMap((clip) => (
        (clip.words || []).map((word) => Object.freeze({
          text: String(word.text || ''),
          startMs: Number(word.startMs) || 0,
          endMs: Number(word.endMs) || Number(word.startMs) || 0,
        }))
      )));
      return Object.freeze({
        runtime,
        authoringBase: authoringView.base,
        authoringIdentity: authoringView.identity,
        masterProjectHash: tuple.masterProjectHash,
        masterRevision: tuple.masterRevision,
        schedule: tuple.schedule,
        project: tuple.project,
        timeline: tuple.timeline,
        playbackPlan: tuple.playbackPlan,
        audioComposition: tuple.audioComposition,
        alignedSequence: tuple.alignedSequence,
        captionTrack,
        alignedSequenceHash: tuple.alignedSequence.hash,
        sourceAlignedSequenceHash: sequence.hash,
        mediaHash: sequence.media.hash,
        speechGroupCount: tuple.includedSpeechDirectiveIds.length,
        execution: tuple.execution,
        includedSpeechDirectiveIds: tuple.includedSpeechDirectiveIds,
        heldAttentionDirectiveIds: tuple.heldAttentionDirectiveIds,
      });
    },
  };
  return Object.freeze(controller);
}
