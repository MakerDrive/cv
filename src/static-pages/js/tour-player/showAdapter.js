import {
  createShowActionLifecycle,
  normalizeShowDirective,
  waitForShowDomReadiness,
  waitForShowVisualSettlement,
} from 'symbiote-ui/chat/show-runtime';
import { isCvShowDecorativeCell } from './failurePolicy.js';
import {
  CV_SHOW_FINALE_PREVIEW_TARGET,
  isCvShowFinaleCue,
  isCvShowMapTarget,
} from './panelRevealPolicy.js';
import { createNavigationBudget, runBudgetedNavigationGesture } from './effectBudget.js';
import { getShowLog } from '../show-log/index.js';

export const CV_SHOW_DIRECTIVE_TYPES = Object.freeze([
  'navigate',
  'frame',
  'native-selection',
  'marker',
  'activate',
  'media',
  'chat-note',
  'chat-action',
  'idle',
]);

function runtimeCleanupReport(operation, reason, error) {
  return Object.freeze({
    type: 'show:runtime-error',
    operation,
    reason,
    code: String(error?.code || 'show-runtime-error'),
    message: String(error?.message || error),
    error,
  });
}

/**
 * Graph-targeted action class (`isCvShowMapTarget`): the map route or a
 * `portfolio.map.*` node. These actions resolve to the project map panel; while the map stays hidden (autonomous user surface) they are
 * satisfied silently instead of force-opening the drawer.
 */
export function isDeferredMapAction(source = {}) {
  return isCvShowMapTarget(source?.target ?? source?.targetId);
}

/**
 * Starts Show media cleanup synchronously while consuming every async failure.
 * Terminal cleanup remains failure-independent: a rejected media stop cannot
 * prevent the final shared-audio release from running.
 */
export function createCvShowRuntimeCleanup({
  media = null,
  audioArbiter = null,
  reportError = null,
} = {}) {
  const report = (operation, reason, error) => {
    const detail = runtimeCleanupReport(operation, reason, error);
    if (typeof reportError === 'function') {
      try {
        reportError(detail);
        return;
      } catch (reportFailure) {
        globalThis.console?.error?.('CV Show runtime error reporter failed', reportFailure, detail);
        return;
      }
    }
    globalThis.console?.error?.('CV Show runtime cleanup failed', detail);
  };

  const consume = (operation, reason, task) => {
    let result;
    try {
      result = task();
    } catch (error) {
      report(operation, reason, error);
      return Promise.resolve(Object.freeze({
        status: 'failed',
        operation,
        reason,
        error,
      }));
    }
    return Promise.resolve(result).then(
      (value) => Object.freeze({ status: 'completed', operation, reason, value }),
      (error) => {
        report(operation, reason, error);
        return Object.freeze({ status: 'failed', operation, reason, error });
      },
    );
  };

  const stop = (reason = 'phase-changed', { operation = 'media-stop' } = {}) => (
    consume(operation, reason, () => media?.stop?.(reason))
  );
  const skip = ({ operation = 'media-skip' } = {}) => (
    consume(operation, 'skipped', () => media?.skip?.())
  );
  const stopAndRelease = (
    reason,
    { operation = 'show-terminal-cleanup' } = {},
  ) => consume(operation, reason, async () => {
    const errors = [];
    let stopped;
    let released;
    try {
      stopped = await media?.stop?.(reason);
    } catch (error) {
      errors.push(error);
    }
    try {
      released = await audioArbiter?.release?.({ reason });
    } catch (error) {
      errors.push(error);
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) {
      throw new AggregateError(errors, `CV Show runtime cleanup failed for "${reason}"`);
    }
    return Object.freeze({ stopped: Boolean(stopped), released: Boolean(released) });
  });

  return Object.freeze({ stop, skip, stopAndRelease });
}

function branchSnapshotMismatch(field, expected, observed) {
  return Object.assign(
    new TypeError(`CV Show branch return snapshot mismatch: ${field}`),
    {
      code: 'CV_SHOW_BRANCH_RETURN_SNAPSHOT_MISMATCH',
      details: { field, expected, observed: observed ?? null },
    },
  );
}

export function validateCvShowBranchReturnSnapshot(snapshot, expected = {}) {
  const binding = snapshot?.binding;
  const checks = {
    masterProjectHash: expected.masterProjectHash,
    masterRevision: expected.masterRevision,
    returnParentEntryId: expected.returnParentEntry?.id,
    historicalOwnerEntryId: expected.historicalOwnerEntry?.id,
    branchEntryId: expected.branchEntry?.id,
    checkpointMs: snapshot?.playback?.positionMs,
    contextualCardId: expected.contextualCardId,
    contextualActionId: expected.contextualActionId,
  };
  for (let [field, value] of Object.entries(checks)) {
    if (binding?.[field] !== value) {
      throw branchSnapshotMismatch(field, value, binding?.[field]);
    }
  }
  if (
    snapshot?.entry?.id !== binding.returnParentEntryId
    || snapshot?.playback?.subjectId !== binding.returnParentEntryId
    || expected.historicalOwnerEntry?.branchId !== binding.branchEntryId
    || expected.branchEntry?.sceneId !== binding.historicalOwnerEntryId
    || binding.contextualCardId !== `${binding.historicalOwnerEntryId}.actions`
    || binding.contextualActionId !== 'details'
  ) {
    throw branchSnapshotMismatch(
      'entry-ancestry',
      binding.returnParentEntryId,
      snapshot?.entry?.id,
    );
  }
  return snapshot;
}

export function createCvShowBranchReturnSnapshot({
  masterProjectHash,
  masterRevision,
  returnParentEntry,
  historicalOwnerEntry,
  branchEntry,
  playback,
  contextualCardId,
  contextualActionId,
}) {
  const snapshot = Object.freeze({
    entry: returnParentEntry,
    playback: Object.freeze({ ...playback }),
    binding: Object.freeze({
      masterProjectHash,
      masterRevision,
      returnParentEntryId: returnParentEntry?.id,
      historicalOwnerEntryId: historicalOwnerEntry?.id,
      branchEntryId: branchEntry?.id,
      checkpointMs: playback?.positionMs,
      contextualCardId,
      contextualActionId,
    }),
  });
  return validateCvShowBranchReturnSnapshot(snapshot, {
    masterProjectHash,
    masterRevision,
    returnParentEntry,
    historicalOwnerEntry,
    branchEntry,
    contextualCardId,
    contextualActionId,
  });
}

function policyOf(directive) {
  return directive?.policy === 'optional' ? 'optional' : 'required';
}

/**
 * Instant settlement is reserved for state restoration that replays an already
 * reached attention visual (held checkpoints, seek replay). Authored media
 * frames go through the same gradual presenter cycle as every other target —
 * the media container is prepared ahead of the cue so the real reveal fits the
 * authored gesture budget instead of being snapped to its final frame.
 */
export function shouldInstantlySettleCvShowAttention(source = {}) {
  return source?.checkpointMode === 'restore-held';
}

function createAction(action, resolveText) {
  return {
    id: action,
    label: resolveText(`tour.action.${action}`),
  };
}

/**
 * Expands the authored `contact` action into the full contact surface plus the
 * PDF download, so the final tour card offers every way to reach Vladimir
 * without changing the authored project (which is hash-locked to the audio
 * release).
 */
function createActionsList(actions, resolveText) {
  return (actions || []).flatMap((action) => {
    if (action !== 'contact') return [createAction(action, resolveText)];
    return [
      'contact-linkedin',
      'contact-telegram',
      'contact-github',
      'contact-youtube',
      'contact-facebook',
      'pdf-download',
    ].map((id) => createAction(id, resolveText));
  });
}

/**
 * Converts each CV-owned scenario directive into the narrow shared Show contract.
 * Product-only behavior (navigation and safe activation) stays in the runner.
 */
export function adaptCvShowDirective(directive, { resolveText = (key) => key } = {}) {
  if (!CV_SHOW_DIRECTIVE_TYPES.includes(directive?.type)) {
    throw new TypeError(`Unsupported CV Show directive "${directive?.type || ''}"`);
  }

  let shared;
  if (directive.type === 'navigate') {
    shared = { type: 'attention', id: directive.id, mode: 'click', targetId: directive.target };
  } else if (directive.type === 'frame') {
    shared = { type: 'attention', id: directive.id, mode: 'frame', targetId: directive.target };
  } else if (directive.type === 'native-selection') {
    shared = {
      type: 'attention',
      id: directive.id,
      mode: 'native-selection',
      targetId: directive.target,
      ...(directive.quote ? { quote: directive.quote } : {}),
      ...(directive.occurrence ? { occurrence: directive.occurrence } : {}),
    };
  } else if (directive.type === 'marker') {
    shared = {
      type: 'attention',
      id: directive.id,
      mode: 'marker',
      targetId: directive.target,
      marker: directive.shape,
      ...(directive.label !== undefined
        ? { label: directive.label }
        : directive.text ? { label: directive.text } : {}),
      ...(directive.quote ? { quote: directive.quote } : {}),
      ...(directive.occurrence ? { occurrence: directive.occurrence } : {}),
    };
  } else if (directive.type === 'activate') {
    shared = { type: 'attention', id: directive.id, mode: 'click', targetId: directive.target };
  } else if (directive.type === 'media') {
    shared = {
      type: 'media',
      id: directive.id,
      mediaId: directive.target,
      mode: directive.mode,
      ...(directive.startMs === undefined ? {} : { startMs: directive.startMs }),
      ...(directive.endMs === undefined ? {} : { endMs: directive.endMs }),
      ...(directive.segments === undefined ? {} : { segments: directive.segments }),
      ...(directive.segmentDurationMs === undefined
        ? {}
        : { segmentDurationMs: directive.segmentDurationMs }),
      ...(directive.frames === undefined ? {} : { frames: directive.frames }),
      ...(directive.frameHoldMs === undefined ? {} : { frameHoldMs: directive.frameHoldMs }),
      ...(directive.finalFrame === undefined ? {} : { finalFrame: directive.finalFrame }),
      ...(directive.keepPlayingDuringQuote === undefined
        ? {}
        : { keepPlayingDuringQuote: directive.keepPlayingDuringQuote }),
    };
  } else if (directive.type === 'chat-note') {
    shared = {
      type: 'footnote',
      id: directive.id,
      referenceId: directive.target,
      text: resolveText(`tour.note.${directive.target}`),
    };
  } else if (directive.type === 'chat-action') {
    shared = {
      type: 'actions',
      id: directive.id,
      actions: createActionsList(directive.actions, resolveText),
      context: { targetId: directive.target, persistent: directive.persistent === true },
    };
  } else {
    shared = {
      type: 'status',
      id: directive.id,
      status: 'idle',
      text: resolveText('tour.status.idle'),
    };
  }

  return Object.freeze({
    sourceType: directive.type,
    policy: policyOf(directive),
    source: directive,
    directive: normalizeShowDirective(shared),
  });
}

/**
 * Deep-linked runs can start past the authored navigation cue that opens the
 * article owning a media target. Navigation ownership stays with the show:
 * select the owning project and then wait for the article to settle before any
 * media resolution, so a concurrent navigation cannot leave a media cue
 * waiting on a destroyed host forever. Returns the owning project id, or ''
 * when the target has no owning project in this runtime.
 * @param {string} targetId
 * @param {object} runtime
 * @param {{document: Document, signal?: AbortSignal|null,
 *   waitForReadiness: typeof waitForShowDomReadiness, timeoutMs?: number}} options
 * @returns {Promise<string>}
 */
async function selectMediaArticleProject(
  targetId,
  runtime,
  { document, signal = null, waitForReadiness, timeoutMs },
) {
  const match = String(targetId || '').match(/^media\/([a-z0-9][a-z0-9-]*)\//u);
  if (!match) return '';
  const projectId = `projects/${match[1]}`;
  if (!runtime?.entries?.has?.(projectId) || runtime.selectedId === projectId) return projectId;
  runtime.select?.(projectId, { focus: true, updateUrl: false });
  await waitForReadiness({
    document,
    target: () => (
      runtime.selectedId === projectId
      && runtime.viewer
      && runtime.viewer.getAttribute?.('aria-busy') !== 'true'
        ? runtime.viewer
        : null
    ),
    signal,
    timeoutMs,
    scroll: false,
  });
  return runtime.selectedId === projectId ? projectId : '';
}

/**
 * Highlight visuals mark content for the narration. Navigation rows are a
 * transport surface, not content: the scene transition clicks the row with
 * the cursor, so an authored frame on the same link would emphasize the
 * section just before its own click.
 */
function isCvShowHighlightDirective(mode) {
  return mode === 'frame' || mode === 'native-selection';
}

function isNavigationTreeRowElement(element) {
  return Boolean(element?.closest?.('.sn-tree-row'));
}

function missingReceipt(adapted, reason, details = null) {  return Object.freeze({
    id: adapted.source.id,
    ...(adapted.source.target ? { target: adapted.source.target } : {}),
    sourceType: adapted.sourceType,
    providerType: adapted.directive.type,
    policy: adapted.policy,
    status: 'missing',
    reason,
    ...(details ? { details } : {}),
  });
}

function successReceipt(adapted, result = null) {
  return Object.freeze({
    id: adapted.source.id,
    sourceType: adapted.sourceType,
    providerType: adapted.directive.type,
    policy: adapted.policy,
    status: 'success',
    result,
  });
}

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  throw signal.reason || new DOMException('CV Show phase cancelled', 'AbortError');
}

const SHOW_ATTENTION_MILESTONE_VERSION = 'show-attention-milestone-v2';
const SHOW_ATTENTION_TERMINAL_VERSION = 'show-attention-terminal-v2';
const SHOW_ATTENTION_TERMINAL_STATUSES = new Set([
  'completed',
  'rejected',
  'cancelled',
  'failed',
]);
const CV_SHOW_NATIVE_PRESENTATION_RECEIPT_VERSION =
  'cv-show-native-presentation-receipt-v1';

function observePresentationPerformance() {
  return Object.freeze({
    domain: 'performance',
    timeOriginMs: globalThis.performance.timeOrigin,
    monotonicTimeMs: globalThis.performance.now(),
  });
}

function presentationOperationFailure(operation, result) {
  return Object.assign(
    new Error(`CV Show presentation operation failed: ${operation.projectCell.id}`),
    {
      code: 'CV_SHOW_PRESENTATION_OPERATION_FAILED',
      operationId: operation.operationId,
      result,
    },
  );
}

function presentationProviderFailure(operation, reason, details = {}) {
  return Object.assign(
    new TypeError(`CV Show presentation provider is invalid: ${operation.projectCell.id}/${reason}`),
    {
      code: 'CV_SHOW_PRESENTATION_PROVIDER_INVALID',
      operationId: operation.operationId,
      details: { reason, ...details },
    },
  );
}

function presentationProviderTerminalFailure(operation, terminal) {
  const status = String(terminal?.status || 'invalid');
  const code = {
    rejected: 'CV_SHOW_PRESENTATION_PROVIDER_REJECTED',
    cancelled: 'CV_SHOW_PRESENTATION_PROVIDER_CANCELLED',
    failed: 'CV_SHOW_PRESENTATION_PROVIDER_FAILED',
  }[status] || 'CV_SHOW_PRESENTATION_PROVIDER_INVALID';
  return Object.assign(
    new Error(`CV Show presentation provider ${status}: ${operation.projectCell.id}`),
    {
      code,
      operationId: operation.operationId,
      details: { providerReceipt: terminal },
    },
  );
}

function requiresProviderAdmission(operation) {
  return operation.kind === 'attention'
    || operation.projectCell.cue?.interaction?.type === 'select';
}

/**
 * Silently satisfies a presentation operation whose visual effect is already
 * covered elsewhere (map canvas focused by the graph panel) or intentionally
 * skipped (optional finale affordance on routes that lack the target).
 *
 * The shared presentation execution hard-requires an admission plus the full
 * milestone receipt sequence for `attention` operations (see
 * operationRequiresAdmission in the Workspace runtime). Returning early
 * without them fails the cell with PRESENTATION_EFFECT_ADMISSION_MISSING and
 * the player retries the scene forever, so a synthetic admitted plan and the
 * authored milestone pair are reported here instead.
 */
function satisfyAdmissionSilently(presentation, source, observePerformance) {
  if (presentation?.kind !== 'attention' || presentation.requiresProviderAdmission !== true) return;
  const targetId = String(source?.target || source?.targetId || '');
  presentation.reportAdmission(Object.freeze({
    version: 'show-attention-admission-v2',
    status: 'admitted',
    provider: Object.freeze({
      id: 'symbiote-ui/show-attention',
      version: 'show-attention-provider-v1',
    }),
    effect: Object.freeze({
      mode: 'frame',
      gestureId: String(source?.id || ''),
    }),
    target: Object.freeze({
      id: targetId,
      identity: `cv-show-silent-target:${targetId}`,
      layoutIdentity: `cv-show-silent-layout:${targetId}`,
      geometryIdentity: `cv-show-silent-geometry:${targetId}`,
      geometry: null,
    }),
    budget: Object.freeze({
      limitMs: Number(presentation.budgetMs) || 0,
      plannedDurationMs: 0,
    }),
    plan: Object.freeze({
      version: 'cv-show-silent-plan-v1',
      identity: `cv-show-silent-plan:${String(source?.id || '')}`,
      normalizedPathHash: `cv-show-silent-path:${String(source?.id || '')}`,
      motion: null,
      evidence: null,
    }),
    reason: Object.freeze({
      code: 'within-budget',
      message: 'visual effect is satisfied without a provider gesture',
      provider: null,
    }),
  }));
  presentation.reportStatus('first-frame', observePerformance());
  presentation.reportStatus('settled', observePerformance());
}

const CV_SHOW_DEGRADED_RECEIPT_VERSION = 'cv-show-degraded-receipt-v1';

/**
 * Whether a presentation operation carries purely decorative visual intent.
 * Decorative failures (focus frames, markers, ovals, underlines) must never
 * block, pause, or rewind narration: the lifecycle is completed degraded.
 */
export function isDecorativeCvShowOperation(operation) {
  return isCvShowDecorativeCell(operation?.projectCell)
    && operation?.kind === 'attention';
}

function createPresentationReporter(operation) {
  const admissionRequired = requiresProviderAdmission(operation);
  if (
    !['interaction', 'attention', 'state'].includes(operation.kind)
    || typeof operation.reportReceipt !== 'function'
    || (admissionRequired && typeof operation.reportAdmission !== 'function')
  ) {
    throw presentationProviderFailure(operation, 'operation callbacks');
  }

  // The provider and the degraded-completion path build separate reporter
  // instances for the same operation. The shared provider state keeps the
  // admission contract single-shot: an admission the engine already accepted
  // is never reported a second time.
  const providerState = operation.providerState ?? null;
  let admissionReported = Boolean(providerState?.admissionReported);
  const reportAdmission = (providerAdmission) => {
    if (!admissionRequired) {
      throw presentationProviderFailure(operation, 'unexpected admission');
    }
    const admission = operation.reportAdmission(Object.freeze({ providerAdmission }));
    admissionReported = true;
    if (providerState) providerState.admissionReported = true;
    return admission;
  };

  const reportMilestone = (providerReceipt) => {
    if (
      providerReceipt?.version !== SHOW_ATTENTION_MILESTONE_VERSION
      || !['first-frame', 'settled'].includes(providerReceipt?.milestone)
    ) {
      throw presentationProviderFailure(operation, 'milestone', {
        providerReceipt,
      });
    }
    const status = operation.kind === 'interaction'
      && providerReceipt.milestone === 'first-frame'
      ? 'acted'
      : providerReceipt.milestone;
    return operation.reportReceipt(Object.freeze({
      status,
      observedAt: providerReceipt.observedAt,
      providerReceipt,
    }));
  };

  const reportStatus = (status, observedAt, evidence = null) => operation.reportReceipt(Object.freeze({
    status,
    observedAt,
    providerReceipt: Object.freeze({
      ...(evidence || {}),
      version: CV_SHOW_NATIVE_PRESENTATION_RECEIPT_VERSION,
      effect: Object.freeze({
        kind: operation.kind,
        type: String(
          operation.projectCell.cue?.interaction?.type
          || operation.projectCell.cue?.kind
          || operation.kind,
        ),
        status,
      }),
      target: Object.freeze({
        id: operation.projectCell.cue?.targetId ?? operation.source?.target ?? null,
      }),
    }),
  }));

  /**
   * Completes a tolerated decorative failure without failing the engine
   * terminal: lifecycle receipts are reported (so the dependency barriers
   * open and downstream cells keep executing), but the provider receipt
   * keeps the semantic outcome honest for the aggregate report and future
   * preview/self-healing loops. EXECUTION COMPLETION != INTENT SUCCESS.
   *
   * Must only be used for decorative operations and before any milestone
   * receipt has been reported.
   */
  const reportDegraded = ({ outcome, fallback = 'none-skipped', original = null }) => {
    const providerReceipt = Object.freeze({
      version: CV_SHOW_DEGRADED_RECEIPT_VERSION,
      degraded: true,
      outcome: String(outcome || 'degraded'),
      fallback: String(fallback || 'none-skipped'),
      ...(original ? { original: Object.freeze(original) } : {}),
      effect: Object.freeze({
        kind: operation.kind,
        type: String(
          operation.projectCell.cue?.interaction?.type
          || operation.projectCell.cue?.kind
          || operation.kind,
        ),
        status: 'settled',
      }),
      target: Object.freeze({
        id: operation.projectCell.cue?.targetId ?? operation.source?.target ?? null,
      }),
    });
    if (admissionRequired && !admissionReported) {
      reportAdmission(Object.freeze({
        version: 'show-attention-admission-v2',
        status: 'admitted',
        provider: Object.freeze({
          id: 'symbiote-ui/show-attention',
          version: 'show-attention-provider-v1',
        }),
        effect: Object.freeze({
          mode: 'frame',
          gestureId: String(operation.projectCell.id || ''),
        }),
        target: Object.freeze({
          id: String(providerReceipt.target.id || ''),
          identity: `cv-show-degraded-target:${operation.projectCell.id}`,
          layoutIdentity: `cv-show-degraded-layout:${operation.projectCell.id}`,
          geometryIdentity: `cv-show-degraded-geometry:${operation.projectCell.id}`,
          geometry: null,
        }),
        budget: Object.freeze({
          limitMs: Number(operation.projectCell.timing?.gestureDurationMs) || 0,
          plannedDurationMs: 0,
        }),
        plan: Object.freeze({
          version: 'cv-show-degraded-plan-v1',
          identity: `cv-show-degraded-plan:${String(operation.projectCell.id || '')}`,
          normalizedPathHash: `cv-show-degraded-path:${String(operation.projectCell.id || '')}`,
          motion: null,
          evidence: null,
        }),
        reason: Object.freeze({
          code: 'within-budget',
          message: `visual effect degraded: ${providerReceipt.outcome}`,
          provider: null,
        }),
      }));
    }
    const firstMilestone = operation.kind === 'interaction' ? 'acted' : 'first-frame';
    operation.reportReceipt(Object.freeze({
      status: firstMilestone,
      observedAt: observePresentationPerformance(),
      providerReceipt,
    }));
    operation.reportReceipt(Object.freeze({
      status: 'settled',
      observedAt: observePresentationPerformance(),
      providerReceipt,
    }));
  };

  const acceptTerminal = (providerReceipt) => {
    if (
      providerReceipt?.version !== SHOW_ATTENTION_TERMINAL_VERSION
      || !SHOW_ATTENTION_TERMINAL_STATUSES.has(providerReceipt?.status)
    ) {
      throw presentationProviderFailure(operation, 'terminal', { providerReceipt });
    }
    if (providerReceipt.status === 'failed') {
      operation.reportReceipt(Object.freeze({
        status: 'failed',
        observedAt: providerReceipt.observedAt,
        providerReceipt,
      }));
    }
    if (providerReceipt.status !== 'completed') {
      throw presentationProviderTerminalFailure(operation, providerReceipt);
    }
    return providerReceipt;
  };

  return Object.freeze({
    kind: operation.kind,
    budgetMs: Number(operation.projectCell.timing?.gestureDurationMs) || 0,
    activatedAt: Number(operation.activatedAt),
    playbackRate: Number(operation.playbackRate) > 0 ? Number(operation.playbackRate) : 1,
    requiresProviderAdmission: admissionRequired,
    decorative: isDecorativeCvShowOperation(operation),
    reportAdmission,
    reportMilestone,
    reportStatus,
    reportDegraded,
    acceptTerminal,
    providerFailure: (reason, details) => (
      presentationProviderFailure(operation, reason, details)
    ),
  });
}

/**
 * Completes a failed decorative operation with a degraded lifecycle: the
 * engine receives a valid admission (if required) and the full milestone
 * receipt pair, so its terminal becomes `completed` and soft barriers open,
 * while `providerReceipt.degraded` keeps the true outcome observable.
 *
 * Only safe before the operation has reported any receipt and before its
 * signal was aborted by the engine deadline.
 */
export function degradePresentationOperation(operation, { outcome, fallback }) {
  const presentation = createPresentationReporter(operation);
  presentation.reportDegraded({ outcome, fallback });
  return undefined;
}

/**
 * Completes a failed soft visual operation whose first milestone was already
 * accepted by the engine but whose `settled` milestone never arrived (for
 * example a focus frame or a scroll-for-attention whose provider timed out
 * mid-gesture). Reports exactly the one missing terminal receipt with explicit
 * degraded evidence; never fabricates duplicate milestones and never touches an
 * aborted operation. Returns false when the operation state does not allow a
 * safe completion.
 */
export function completeDegradedVisualSettlement(
  operation,
  /** @type {{ outcome?: string, fallback?: string }} */ { outcome, fallback } = {},
) {
  if (operation.signal?.aborted) return false;
  if (!['interaction', 'attention'].includes(operation.kind)) return false;
  const reported = (operation.reportedReceipts || []).map(({ status }) => status);
  if (reported.includes('settled')) return false;
  const firstMilestone = operation.kind === 'interaction' ? 'acted' : 'first-frame';
  if (!reported.includes(firstMilestone)) return false;
  const presentation = createPresentationReporter(operation);
  const providerReceipt = Object.freeze({
    version: CV_SHOW_DEGRADED_RECEIPT_VERSION,
    degraded: true,
    outcome: String(outcome || 'degraded'),
    fallback: String(fallback || 'none-skipped'),
    effect: Object.freeze({
      kind: operation.kind,
      type: String(operation.projectCell.cue?.interaction?.type || operation.kind),
      status: 'settled',
    }),
    target: Object.freeze({
      id: operation.projectCell.cue?.targetId ?? operation.source?.target ?? null,
    }),
  });
  operation.reportReceipt(Object.freeze({
    status: 'settled',
    observedAt: observePresentationPerformance(),
    providerReceipt,
  }));
  return true;
}

export async function runCvShowPresentationOperation(runner, operation) {
  throwIfAborted(operation.signal);
  const presentation = createPresentationReporter(operation);
  const result = operation.projectCell.id.endsWith(':scroll')
    ? await runner.scroll(operation.source, { signal: operation.signal, presentation })
    : await runner.run([operation.source], {
        continuePhase: true,
        signal: operation.signal,
        presentation,
        turnId: operation.projectCell?.turnId,
      });
  throwIfAborted(operation.signal);
  if (!['success', 'optional-missing'].includes(result?.status)) {
    throw presentationOperationFailure(operation, result);
  }
  return undefined;
}

/** @param {Record<string, any>} [options] */
export function createCvShowDirectiveRunner(options = {}) {
  const {
    document,
    runtime,
    attention,
    media,
    emit,
    resolveTarget,
    resolveMedia,
    resolveMarkerTarget = (target) => target,
    resolveText,
    resolveSelectionQuote = (source) => source?.quote || '',
    activateTarget = () => false,
    presentNavigationGesture = async () => false,
    isQuietRestore = () => false,
    actionAdapter = null,
    waitForReadiness = waitForShowDomReadiness,
    timeoutMs = 2_500,
    observePerformance = observePresentationPerformance,
    reportRuntimeError = null,
    gestureSeed = '',
  } = options;
  let activeController = null;
  let markerSeries = '';
  let paused = false;
  // Highlight emphasis is a per-turn visual: the same target is framed or
  // selected at most once while its narration runs, so the story never marks
  // one place twice in a row. Reset whenever the presenter surface changes.
  let highlightTurnId = '';
  let highlightedTargets = new Set();
  const resumeWaiters = new Set();
  const runtimeCleanup = createCvShowRuntimeCleanup({
    media,
    reportError: reportRuntimeError,
  });

  const waitUntilResumed = (signal) => {
    if (!paused) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        resumeWaiters.delete(onResume);
        signal?.removeEventListener?.('abort', onAbort);
      };
      const onResume = () => {
        cleanup();
        resolve();
      };
      const onAbort = () => {
        cleanup();
        reject(signal.reason || new DOMException('CV Show phase cancelled', 'AbortError'));
      };
      resumeWaiters.add(onResume);
      signal?.addEventListener?.('abort', onAbort, { once: true });
      if (!paused) onResume();
    });
  };

  const resumeAttention = () => {
    paused = false;
    for (const resume of [...resumeWaiters]) resume();
    return attention?.resume?.();
  };

  const actionLifecycle = createShowActionLifecycle({
    inspect: (input) => actionAdapter?.inspect?.(input),
    reveal: (input) => actionAdapter?.reveal?.(input),
    awaitTransition: (input) => actionAdapter?.awaitTransition?.(input),
    awaitTarget: (input) => actionAdapter?.awaitTarget?.(input)
      || waitForReadiness({
        document,
        target: () => resolveTarget(input.action.target),
        signal: input.signal,
        timeoutMs,
      }),
    act: async (input) => input.context.act(input.target),
    restore: (input) => actionAdapter?.restore?.(input),
  });

  const cancelAction = (reason) => {
    const method = {
      pause: 'pause',
      stop: 'stop',
      seek: 'seek',
      'branch-change': 'branchChange',
      'branch-return': 'branchReturn',
      'meaningful-interaction': 'meaningfulInteraction',
    }[reason];
    if (method) void actionLifecycle[method]?.();
    else void actionLifecycle.cancel(reason || 'replacement');
  };

  const resetHighlightHistory = () => {
    highlightTurnId = '';
    highlightedTargets = new Set();
  };

  const clearAttention = (reason = 'pause') => {
    activeController?.abort(new DOMException('CV Show phase cancelled', 'AbortError'));
    activeController = null;
    paused = false;
    for (const resume of [...resumeWaiters]) resume();
    cancelAction(reason);
    attention?.clearMarkers?.();
    const preserveCursor = !['stop', 'completed', 'close', 'disposed'].includes(reason);
    attention?.clearTransient?.(reason, { preserveInk: false, preserveCursor });
    markerSeries = '';
  };

  const pauseAttention = () => {
    paused = true;
    return attention?.pause?.();
  };

  const cancel = (reason = 'stop') => {
    clearAttention(reason);
    resetHighlightHistory();
    void runtimeCleanup.stop('phase-changed', {
      operation: `media-stop:${reason}`,
    });
  };

  const run = async (
    directives = [],
    { continuePhase = false, signal = null, presentation = null, turnId = '' } = {},
  ) => {
    if (!continuePhase) cancel('replacement');
    const activeTurnId = String(turnId || '');
    let controller = new AbortController();
    const abortFromSignal = () => controller.abort(
      signal.reason || new DOMException('CV Show phase cancelled', 'AbortError'),
    );
    signal?.addEventListener?.('abort', abortFromSignal, { once: true });
    if (signal?.aborted) abortFromSignal();
    activeController = controller;
    let receipts = [];
    let optionalMissing = false;

    // Lazy media targets (for example the IMS gallery host) mount during the
    // narration lead-in, far outside the authored per-cell gesture budget.
    // Prepare them when the phase starts so the cell activation window only
    // pays for the authored choreography itself.
    const mediaDirectiveTargets = directives
      .filter((source) => String(source?.type) === 'media')
      .map((source) => String(source.target || ''));
    const prepareMediaTargets = () => {
      for (const targetId of mediaDirectiveTargets) {
        // Navigation ownership belongs to the show's own cues. The prologue
        // only warms media targets that are already resolvable on the current
        // article — it must never navigate away from the article the show
        // is presenting.
        try {
          resolveMedia?.(targetId)?.prepareShowMedia?.({
            signal: controller.signal,
          })?.catch?.(() => {});
        } catch {}
      }
    };
    prepareMediaTargets();
    const latePrepareTimer = setTimeout(prepareMediaTargets, 1_500);
    controller.signal.addEventListener(
      'abort',
      () => clearTimeout(latePrepareTimer),
      { once: true },
    );

    try {
      for (let source of directives) {
        throwIfAborted(controller.signal);
        let adapted = adaptCvShowDirective(source, { resolveText });
        const actualInteraction = presentation?.kind === 'interaction'
          && presentation.requiresProviderAdmission !== true;
        let interactionActed = false;
        const reportInteractionActed = () => {
          if (!actualInteraction || interactionActed) return;
          presentation.reportStatus('acted', observePerformance());
          interactionActed = true;
        };
        const reportInteractionSettled = (evidence = null) => {
          if (!actualInteraction) return;
          presentation.reportStatus('settled', observePerformance(), evidence);
        };
        // Canonical `idle` cues are quiet narration dwell points, not chat status
        // messages and never a request for manual progression.
        if (source.type !== 'idle') emit?.(adapted.directive);
        if (source.type === 'chat-action') reportInteractionActed();

        if (adapted.directive.type === 'attention') {
          if (source.type !== 'marker') {
            attention?.clearMarkers?.();
            markerSeries = '';
          } else if (markerSeries && markerSeries !== String(source.series || '')) {
            attention?.clearMarkers?.();
          }
          if (source.type === 'marker') markerSeries = String(source.series || '');
          const abortLifecycle = () => cancelAction('replacement');
          controller.signal.addEventListener('abort', abortLifecycle, { once: true });
          try {
            const lifecycleReceipt = await actionLifecycle.run(source, {
              adapted,
              act: async (target) => {
                throwIfAborted(controller.signal);
                await waitUntilResumed(controller.signal);
                throwIfAborted(controller.signal);
                let presentationTarget = target;
                if (
                  /^media\/[a-z0-9][a-z0-9-]*\//u.test(String(source.target || ''))
                  && typeof resolveMedia === 'function'
                ) {
                  // A media cue owns its article: select the owning project
                  // and wait for the article to settle BEFORE the presenting
                  // phase, so a concurrent navigation cannot strand this cue
                  // on a destroyed host. Target semantics stay with
                  // resolveTarget — presentation targets are unchanged.
                  await selectMediaArticleProject(source.target, runtime, {
                    document,
                    signal: controller.signal,
                    waitForReadiness,
                    timeoutMs,
                  });
                  throwIfAborted(controller.signal);
                  if (!presentationTarget) {
                    presentationTarget = resolveMedia(source.target)?.element ?? null;
                  }
                }
                // A paused restore (deep link, reload, seek) lands on the scene state only:
                // the presenter does not replay selections or ink; they start with the
                // next event after Play.
                if (
                  (isQuietRestore() === true || source.checkpointMode === 'restore-held')
                  && (source.type === 'marker' || (presentationTarget && isCvShowHighlightDirective(adapted.directive.mode)))
                ) {
                  satisfyAdmissionSilently(presentation, source, observePerformance);
                  reportInteractionActed();
                  reportInteractionSettled();
                  return { status: 'success', skipped: 'quiet-restore' };
                }
                if (isCvShowHighlightDirective(adapted.directive.mode) && presentationTarget) {
                  // A navigation row is a transport surface: the scene
                  // transition clicks it with the cursor, so an authored frame
                  // on that link would emphasize the section just before its
                  // own click. And within one turn the same place is marked at
                  // most once — a repeated frame or selection would only
                  // repaint what is already marked.
                  if (isNavigationTreeRowElement(presentationTarget)) {
                    satisfyAdmissionSilently(presentation, source, observePerformance);
                    reportInteractionActed();
                    reportInteractionSettled();
                    return { status: 'success', skipped: 'navigation-row-highlight' };
                  }
                  if (activeTurnId) {
                    if (highlightTurnId !== activeTurnId) {
                      highlightTurnId = activeTurnId;
                      highlightedTargets = new Set();
                    }
                    if (highlightedTargets.has(presentationTarget)) {
                      satisfyAdmissionSilently(presentation, source, observePerformance);
                      reportInteractionActed();
                      reportInteractionSettled();
                      return { status: 'success', skipped: 'repeat-highlight' };
                    }
                    highlightedTargets.add(presentationTarget);
                  }
                }
                if (source.type === 'navigate' && runtime?.entries?.has(source.target)) {
                  const entryId = String(source.target);
                  const alreadySelected = runtime.selectedId === entryId;
                  const quietRestore = source.checkpointMode === 'restore-held'
                    || isQuietRestore() === true;
                  let gesture = quietRestore
                    ? 'quiet-restore'
                    : alreadySelected
                      ? 'already-selected'
                      : 'unavailable';
                  const budget = createNavigationBudget({
                    budgetMs: presentation?.budgetMs,
                    activatedAt: presentation?.activatedAt,
                  });
                  if (gesture === 'unavailable') {
                    // An authored scene transition shows exactly one honest
                    // gesture: the presenter cursor travels to the revealed
                    // navigation row and the single click lands at the cursor
                    // point. The native row click performs the semantic
                    // selection; the runner re-reads the live state afterwards
                    // and only programmatically selects what the click could
                    // not select — never stacking both for the same target.
                    // The gesture only gets its share of the effect budget: a
                    // gesture that cannot land in time is aborted first, then
                    // the selection below completes the navigation.
                    gesture = await runBudgetedNavigationGesture(
                      (gestureSignal, gestureMs) => presentNavigationGesture(source, {
                        signal: gestureSignal,
                        budgetMs: gestureMs,
                      }),
                      { signal: controller.signal, budget },
                    );
                    // A cancelled tour must not navigate after the gesture was
                    // interrupted; an abort is an abort, not a plain miss.
                    throwIfAborted(controller.signal);
                  }
                  if (runtime.selectedId !== entryId) {
                    // Exactly one semantic selection: the real row click or this
                    // programmatic fallback, never both for the same target.
                    const selected = runtime.select(entryId, { focus: true, updateUrl: false });
                    if (selected === false) return { unavailable: true, reason: 'navigation-rejected' };
                  }
                  reportInteractionActed();
                  let readiness = 'ready';
                  try {
                    await waitForReadiness({
                      document,
                      target: () => {
                        if (runtime.selectedId !== source.target) return null;
                        const viewer = runtime.viewer;
                        return viewer?.getAttribute?.('aria-busy') === 'true'
                          ? null
                          : viewer || resolveTarget(source.target);
                      },
                      signal: controller.signal,
                      timeoutMs: budget.bounded
                        ? Math.max(1, Math.min(timeoutMs, budget.settleMs()))
                        : timeoutMs,
                      scroll: false,
                    });
                  } catch (error) {
                    // The selection already happened; within a bounded effect a
                    // slow article mount settles the navigation as pending
                    // readiness instead of failing it at the engine deadline.
                    if (controller.signal.aborted || !budget.bounded || error?.code !== 'timeout') {
                      throw error;
                    }
                    readiness = 'pending';
                  }
                  throwIfAborted(controller.signal);
                  // The navigation gesture above is the complete visual story
                  // of this cue (cursor → row click → article settles): the
                  // generic attention pass below must not repaint a second
                  // click on the opened article. Quiet restores and already
                  // reached states pass silently as well.
                  const fallback = gesture === 'budget-expired' || gesture === 'budget-skipped';
                  const degraded = fallback || readiness !== 'ready';
                  if (degraded) {
                    getShowLog().info('cell', 'navigation-fallback', {
                      target: entryId,
                      gesture,
                      readiness,
                      budgetMs: presentation?.budgetMs,
                    });
                  }
                  reportInteractionSettled(degraded
                    ? { navigation: Object.freeze({ gesture, readiness }) }
                    : null);
                  return {
                    status: 'success',
                    gesture,
                    readiness,
                    selectedId: runtime.selectedId,
                  };
                }
                if (source.type === 'marker') {
                  presentationTarget = resolveMarkerTarget(
                    presentationTarget,
                    adapted.directive,
                  ) || presentationTarget;
                  if (presentationTarget) {
                    // Marker ink is painted in viewport coordinates: measure
                    // it only after the target stops moving, otherwise motion
                    // tails (smooth scroll, drawer transitions) leave static
                    // strokes over shifted text. Never fails the cue.
                    await waitForShowVisualSettlement(presentationTarget, {
                      document,
                      signal: controller.signal,
                      inactivityMs: 800,
                    }).catch(() => null);
                  }
                }
                if (!presentationTarget && isDeferredMapAction(source)) {
                  // The map is hidden and the tour is not allowed to open it:
                  // the action adapter already deferred the reveal and the
                  // target, so satisfy the cue silently (success receipt,
                  // narration unaffected) without stray visuals or errors.
                  satisfyAdmissionSilently(presentation, source, observePerformance);
                  reportInteractionActed();
                  reportInteractionSettled();
                  return { status: 'success', skipped: 'hidden-map-deferred' };
                }
                // Finale affordances may be absent on the page the finale ends on (`isCvShowFinaleCue`).
                const finaleCue = isCvShowFinaleCue(source.id)
                  && !isCvShowMapTarget(source.target ?? source.targetId);
                const finaleTarget = String(source.target || source.targetId || '');
                if (finaleCue && !presentationTarget) {
                  reportInteractionActed();
                  reportInteractionSettled();
                  return { status: 'success', skipped: 'finale-target-unavailable' };
                }
                if (finaleCue && !presentation && finaleTarget === CV_SHOW_FINALE_PREVIEW_TARGET) {
                  return { status: 'success', skipped: 'finale-target-unavailable' };
                }
                // Finale scrolls are optional: their targets may be absent on pulse or alias pages. The chat
                // action click is skipped as well: the card may not be rendered yet or may hold stale actions.
                if (
                  finaleCue
                  && (
                    String(source.id || '').endsWith(':scroll')
                    || (finaleTarget === 'chat.actions.finale' && source.type !== 'marker')
                  )
                ) {
                  reportInteractionActed();
                  reportInteractionSettled();
                  return { status: 'success', skipped: 'finale-scroll-target-unavailable' };
                }
                // Finale chat actions are persistent controls rendered by the
                // native player itself. They are already present and must not
                // be sent through the attention provider as a second visual
                // effect: that provider has no authored gesture to settle on
                // the player host and can otherwise hold the narration at the
                // last segment forever.
                if (
                  String(source.target || source.targetId || '').startsWith('chat.actions.')
                  && presentationTarget?.matches?.('chat-show-player')
                ) {
                  reportInteractionActed();
                  reportInteractionSettled();
                  return { status: 'success', skipped: 'persistent-chat-actions' };
                }
                const providerPlanned = presentation?.requiresProviderAdmission === true;
                if (
                  providerPlanned
                  && (
                    typeof attention?.present !== 'function'
                    || typeof attention?.whenSettled !== 'function'
                    || typeof attention?.cancel !== 'function'
                    || (
                      shouldInstantlySettleCvShowAttention(source)
                      && typeof attention?.seek !== 'function'
                    )
                  )
                ) {
                  throw presentation.providerFailure('attention lifecycle callbacks');
                }
                const cancelProvider = () => attention.cancel(controller.signal.reason);
                if (providerPlanned) {
                  controller.signal.addEventListener('abort', cancelProvider, { once: true });
                }
                try {
                  const attentionDirective = adapted.directive.mode === 'native-selection'
                    ? {
                        ...adapted.directive,
                        quote: resolveSelectionQuote(source, presentationTarget),
                        occurrence: adapted.directive.occurrence || source.occurrence || 1,
                      }
                    : adapted.directive;
                  let result;
                  let presentFailure;
                  // Decorative intents whose provider admission is rejected
                  // (e.g. marker kinematics exceed the authored budget) are
                  // completed degraded instead of failing the engine cell:
                  // narration must never wait on or restart because of a
                  // decorative visual effect.
                  let degradedOutcome = '';
                  const reportAdmissionWithDegrade = (providerAdmission) => {
                    if (
                      providerAdmission?.status === 'rejected'
                      && presentation.decorative === true
                    ) {
                      degradedOutcome = String(
                        providerAdmission?.reason?.code || 'admission-rejected',
                      );
                      presentation.reportDegraded({
                        outcome: degradedOutcome,
                        original: providerAdmission,
                      });
                      return undefined;
                    }
                    return presentation.reportAdmission(providerAdmission);
                  };
                  // Graph semantic targets are already focused by the panel
                  // adapter. Do not hand them to the generic attention
                  // provider: graph providers require their own admission
                  // contract, while these tour cues are satisfied by the
                  // settled canvas focus itself.
                  if (
                    isDeferredMapAction(source)
                  ) {
                    satisfyAdmissionSilently(presentation, source, observePerformance);
                    reportInteractionActed();
                    reportInteractionSettled();
                    return { status: 'success', skipped: 'map-provider' };
                  }
                  try {
                    result = attention?.present?.({
                      ...attentionDirective,
                      target: presentationTarget,
                      ...(presentationTarget ? {
                        targetIdentity: attentionDirective.targetId,
                      } : {}),
                      gestureId: source.id,
                      seed: `${gestureSeed}:${source.id}`,
                      cueTimeMs: source.cueTimeMs,
                      mediaTimeMs: source.mediaTimeMs,
                      ...(providerPlanned ? {
                        budgetMs: presentation.budgetMs,
                        onAdmission: reportAdmissionWithDegrade,
                        onMilestone: presentation.reportMilestone,
                      } : {
                        // A gesture without provider admission still has an
                        // authored slot; the provider needs it to fit the hold
                        // so the gesture window stays inside the hard deadline.
                        holdBudgetMs: presentation?.budgetMs,
                      }),
                      annotation: {
                        marker: adapted.directive.marker,
                        ...(adapted.directive.mode === 'marker' ? { intent: 'emphasize' } : {}),
                        ...(source.series ? { series: source.series } : {}),
                        ...(adapted.directive.label ? { label: adapted.directive.label } : {}),
                      },
                    });
                  } catch (error) {
                    presentFailure = error;
                  }
                  if (!presentFailure && shouldInstantlySettleCvShowAttention(source)) {
                    attention?.seek?.(presentation.budgetMs);
                  }
                  if (source.type === 'activate') {
                    activateTarget(target, source);
                    reportInteractionActed();
                  }
                  const settlement = await attention?.whenSettled?.();
                  if (presentFailure) throw presentFailure;
                  throwIfAborted(controller.signal);
                  if (providerPlanned && !degradedOutcome) {
                    presentation.acceptTerminal(settlement);
                  }
                  // A frame with playOnSettle starts its media (the 360 rotation) once the frame is done, whether
                  // the frame was drawn or completed degraded: the media does not depend on the decorative ink.
                  const startPlayOnSettle = () => {
                    if (
                      adapted.directive.mode !== 'frame'
                      || (source?.playOnSettle !== true && source?.refinements?.playOnSettle !== true)
                    ) return;
                    // Starting the rotation must not fail the settled frame, but a failure is
                    // recorded: a silent catch hid that the 360 player never started.
                    const reportPlayFailure = (error) => getShowLog().warn('media', 'play-on-settle-failed', {
                      target: source.target,
                      message: String(error?.message || error),
                      code: error?.code,
                    });
                    try {
                      const spinTarget = resolveMedia?.(source.target);
                      if (!spinTarget) {
                        reportPlayFailure(new Error('media target is not resolved'));
                      } else {
                        void Promise.resolve(media?.play?.(
                          spinTarget,
                          { mode: 'spinner-rotation', target: source.target },
                        ))?.catch?.(reportPlayFailure);
                      }
                    } catch (error) {
                      reportPlayFailure(error);
                    }
                  };
                  if (degradedOutcome) {
                    // Degraded decorative completion: lifecycle receipts were
                    // already reported; do not report duplicate milestones.
                    startPlayOnSettle();
                    return Object.freeze({
                      status: 'success',
                      degraded: degradedOutcome,
                      settlement,
                      ...result,
                    });
                  }
                  if (
                    !providerPlanned
                    && (result?.presented === false || result?.status === 'unsupported')
                  ) {
                    return { unavailable: true, reason: result?.reason || result?.status };
                  }
                  reportInteractionSettled();
                  startPlayOnSettle();
                  return source.type === 'navigate'
                    ? { ...result, settlement, selectedId: runtime.selectedId }
                    : { ...result, settlement };
                } finally {
                  if (providerPlanned) {
                    controller.signal.removeEventListener('abort', cancelProvider);
                  }
                }
              },
            });
            if (lifecycleReceipt.status === 'cancelled') {
              return Object.freeze({ status: 'cancelled', receipts: Object.freeze(receipts) });
            }
            const actResult = lifecycleReceipt.phases
              .find(({ phase }) => phase === 'act')?.result;
            if (actResult?.unavailable) {
              let receipt = missingReceipt(adapted, actResult.reason || 'presentation-unavailable');
              receipts.push(receipt);
              if (adapted.policy === 'required') {
                return Object.freeze({ status: 'required-missing', receipts: Object.freeze(receipts) });
              }
              optionalMissing = true;
              continue;
            }
            receipts.push(successReceipt(adapted, lifecycleReceipt));
          } catch (error) {
            if (controller.signal.aborted) throwIfAborted(controller.signal);
            if (presentation?.requiresProviderAdmission === true) throw error;
            if (error?.name === 'AbortError') throw error;
            let receipt = missingReceipt(
              adapted,
              error?.code || 'target-unresolved',
              error?.receipt ? { actionLifecycle: error.receipt } : null,
            );
            receipts.push(receipt);
            if (adapted.policy === 'required') {
              return Object.freeze({ status: 'required-missing', receipts: Object.freeze(receipts) });
            }
            optionalMissing = true;
            continue;
          } finally {
            controller.signal.removeEventListener('abort', abortLifecycle);
          }
          continue;
        }

        if (adapted.directive.type === 'media') {
          // Same show-owned sequencing as for attention cues: the article is
          // settled before resolution; a selection failure becomes an
          // explicit terminal (`media-unresolved`) instead of a wait forever.
          let mediaTarget = null;
          let mediaSelectError = null;
          try {
            await selectMediaArticleProject(source.target, runtime, {
              document,
              signal: controller.signal,
              waitForReadiness,
              timeoutMs,
            });
            mediaTarget = resolveMedia(source.target);
          } catch (error) {
            // Phase cancellation during article readiness is a cancellation,
            // never a missing media cell: propagate the abort semantics.
            if (error?.name === 'AbortError') throw error;
            mediaSelectError = error;
          }
          if (!mediaTarget) {
            let receipt = missingReceipt(
              adapted,
              mediaSelectError?.code || 'media-unresolved',
              mediaSelectError
                ? { detail: String(mediaSelectError?.message || mediaSelectError) }
                : null,
            );
            receipts.push(receipt);
            if (adapted.policy === 'required') {
              return Object.freeze({ status: 'required-missing', receipts: Object.freeze(receipts) });
            }
            reportInteractionActed();
            reportInteractionSettled();
            optionalMissing = true;
            continue;
          }
          try {
            const mediaElement = mediaTarget.element || mediaTarget;
            const nativeMedia = mediaElement.matches?.('video, audio') ? [mediaElement] : [];
            await waitForReadiness({
              document,
              target: mediaElement,
              media: nativeMedia,
              signal: controller.signal,
              timeoutMs,
            });
            throwIfAborted(controller.signal);
            await waitUntilResumed(controller.signal);
            throwIfAborted(controller.signal);
            reportInteractionActed();
            // The montage spends the authored cell budget on its frame holds and
            // its presented slideshow clicks; it needs that budget to know when
            // a click still fits.
            // The budget runs from the cue's activation: readiness and resume waits above already spent part of it.
            mediaTarget.setShowMediaBudget?.({
              budgetMs: presentation?.budgetMs ?? 0,
              activatedAt: presentation?.activatedAt,
              playbackRate: presentation?.playbackRate ?? 1,
            });
            let result = await media.play(mediaTarget, adapted.directive);
            if (result?.completion) await result.completion;
            throwIfAborted(controller.signal);
            reportInteractionSettled();
            receipts.push(successReceipt(adapted, result));
          } catch (error) {
            if (error?.name === 'AbortError') throw error;
            let receipt = missingReceipt(adapted, error?.code || 'media-unavailable');
            receipts.push(receipt);
            if (adapted.policy === 'required') {
              return Object.freeze({ status: 'required-missing', receipts: Object.freeze(receipts) });
            }
            reportInteractionSettled();
            optionalMissing = true;
          }
          continue;
        }

        receipts.push(successReceipt(adapted));
        reportInteractionSettled();
        if (presentation?.kind === 'state') {
          presentation.reportStatus('ready', observePerformance());
        }
      }
      return Object.freeze({
        status: optionalMissing ? 'optional-missing' : 'success',
        receipts: Object.freeze(receipts),
      });
    } catch (error) {
      if (error?.name === 'AbortError') {
        return Object.freeze({ status: 'cancelled', receipts: Object.freeze(receipts) });
      }
      throw error;
    } finally {
      signal?.removeEventListener?.('abort', abortFromSignal);
      if (activeController === controller) activeController = null;
    }
  };

  const scroll = async (
    source,
    { signal, presentation = null }
      = /** @type {{ signal?: AbortSignal, presentation?: any }} */ ({}),
  ) => {
    throwIfAborted(signal);
    clearAttention('scroll');
    presentation?.reportStatus('acted', observePerformance());
    const context = {
      retainRevealedPanel: false,
      scrollOperation: true,
      presentationBudgetMs: presentation?.budgetMs,
      presentationPlaybackRate: presentation?.playbackRate ?? 1,
      act: async () => {
        await waitUntilResumed(signal);
        throwIfAborted(signal);
        // A scroll toward a media target owns its article as well: settle the
        // owning project's selection first so the settled milestone never
        // reports against an article that a later navigation destroys.
        if (/^media\/[a-z0-9][a-z0-9-]*\//u.test(String(source.target || ''))) {
          await selectMediaArticleProject(source.target, runtime, {
            document,
            signal,
            waitForReadiness,
            timeoutMs,
          });
          throwIfAborted(signal);
        }
        context.retainRevealedPanel = true;
        return { settled: true };
      },
    };
    const abortLifecycle = () => { void actionLifecycle.cancel('replacement'); };
    signal?.addEventListener?.('abort', abortLifecycle, { once: true });
    try {
      const lifecycleReceipt = await actionLifecycle.run(source, context);
      throwIfAborted(signal);
      if (lifecycleReceipt.status === 'cancelled') {
        return Object.freeze({ status: 'cancelled', receipts: Object.freeze([]) });
      }
      presentation?.reportStatus('settled', observePerformance());
      return Object.freeze({
        status: 'success',
        receipts: Object.freeze([]),
      });
    } finally {
      signal?.removeEventListener?.('abort', abortLifecycle);
    }
  };

  return Object.freeze({
    run,
    scroll,
    cancel,
    clearAttention,
    pause: pauseAttention,
    resume: resumeAttention,
    stop: () => cancel('stop'),
    seek: () => { resetHighlightHistory(); return clearAttention('seek'); },
    branchChange: () => { resetHighlightHistory(); return clearAttention('branch-change'); },
    branchReturn: () => { resetHighlightHistory(); return clearAttention('branch-return'); },
    meaningfulInteraction: () => {
      resetHighlightHistory();
      return clearAttention('meaningful-interaction');
    },
    beginPhase: () => cancel('replacement'),
  });
}
