import { getShowLog } from '../show-log/index.js';

/**
 * @typedef {{
 *   cellId: string,
 *   barrier: string,
 * }} PresentationPlaybackDependency
 */

/**
 * @typedef {{
 *   id: string,
 *   kind: string,
 *   dependsOn?: PresentationPlaybackDependency[],
 *   span: { startMs: number, endMs: number },
 *   audio?: { sourceInMs: number, sourceOutMs: number },
 * }} PresentationPlaybackCell
 */

/**
 * @typedef {{
 *   terminal?: Array<{ cellId: string, status: string }>,
 *   barriers?: Array<{ cellId: string, barriers?: string[] }>,
 *   activeCellId?: string,
 *   activeOperationId?: string,
 *   activeCount?: number,
 *   mediaTimeMs?: number,
 *   state?: string,
 * }} PresentationExecutionSnapshot
 */

/**
 * @typedef {{
 *   snapshot: PresentationExecutionSnapshot,
 *   sample: (input: { mediaTimeMs: number, reason: string }) => PresentationExecutionSnapshot,
 *   whenIdle: () => Promise<PresentationExecutionSnapshot>,
 *   resume: () => any,
 *   pause: (reason?: string) => any,
 *   stop: (reason?: string) => any,
 *   dispose: (reason?: string) => any,
 * }} PresentationExecution
 */

/**
 * @typedef {{
 *   execution: PresentationExecution,
 *   playbackPlan: { cells: PresentationPlaybackCell[] },
 *   media: {
 *     currentTime: number,
 *     seeking?: boolean,
 *     pause?: () => void,
 *     play?: () => void,
 *     addEventListener?: (type: string, listener: () => void) => void,
 *     removeEventListener?: (type: string, listener: () => void) => void,
 *   },
 *   onFailure?: ((error: any) => any) | null,
 *   isFailureTolerated?: ((cellId: string) => boolean) | null,
 *   gate?: {
 *     hasPending: () => boolean,
 *     run: () => Promise<{ status: 'resolved' } | { status: 'failed', reason?: string }>,
 *   },
 * }} PresentationPlaybackPumpOptions
 */

function invalidPump(reason) {
  return Object.assign(new TypeError(`Presentation playback pump is invalid: ${reason}`), {
    code: 'PRESENTATION_PLAYBACK_PUMP_INVALID',
  });
}

const BLOCKED_POLL_INTERVAL_MS = 100;
const MEDIA_CLOCK_SAMPLE_INTERVAL_MS = 40;

function terminalById(snapshot) {
  return new Map((snapshot?.terminal || []).map((item) => [item.cellId, item.status]));
}

function barriersById(snapshot) {
  return new Map((snapshot?.barriers || []).map((item) => [
    item.cellId,
    new Set(item.barriers || []),
  ]));
}

function dependenciesSatisfied(cell, snapshot) {
  const barriers = barriersById(snapshot);
  return (cell.dependsOn || []).every(({ cellId, barrier }) => (
    barriers.get(cellId)?.has(barrier) === true
  ));
}

function nextExecutableCell(playbackPlan, snapshot) {
  const terminal = terminalById(snapshot);
  return playbackPlan.cells.find((cell) => (
    cell.kind !== 'narration'
    && !terminal.has(cell.id)
    && cell.id !== snapshot.activeCellId
    && dependenciesSatisfied(cell, snapshot)
  )) || null;
}

function resumedTimelinePosition(cell, snapshot, media) {
  const scheduledStartMs = Number(cell.span.startMs);
  const previousMs = Math.max(0, Number(snapshot.mediaTimeMs) || 0);
  if (cell.kind !== 'audio-clip') return Math.max(scheduledStartMs, previousMs);
  const observedSourceMs = Math.max(0, Number(media.currentTime) * 1_000 || 0);
  const { sourceInMs, sourceOutMs } = cell.audio;
  if (observedSourceMs < sourceInMs || observedSourceMs >= sourceOutMs) {
    return Math.max(scheduledStartMs, previousMs);
  }
  return Math.max(
    scheduledStartMs,
    previousMs,
    scheduledStartMs + observedSourceMs - sourceInMs,
  );
}

/**
 * Drives the shared presentation controller through its canonical playback
 * plan. It owns no independent timers: every next cell is admitted only after
 * the controller has observed the exact dependency barrier from the preceding
 * Project layer cell.
 *
 * @param {PresentationPlaybackPumpOptions} [options]
 */
export function createPresentationPlaybackPump({
  execution,
  playbackPlan,
  media,
  onFailure = null,
  isFailureTolerated = null,
  gate = null,
} = /** @type {PresentationPlaybackPumpOptions} */ ({})) {
  if (
    !execution?.snapshot
    || typeof execution.sample !== 'function'
    || typeof execution.whenIdle !== 'function'
    || !Array.isArray(playbackPlan?.cells)
    || !media
  ) {
    throw invalidPump('input');
  }

  let requested = false;
  let disposed = false;
  let loopPromise = null;
  let queuedResume = false;
  let lastSampledCellId = '';
  let completeResolve;
  const completedPromise = new Promise((resolve) => { completeResolve = resolve; });
  let completedSignalled = false;
  let mediaClockTimer = null;
  let stopMediaClock = () => {
    if (mediaClockTimer === null) return;
    clearInterval(mediaClockTimer);
    mediaClockTimer = null;
  };
  let startMediaClock = () => {
    if (mediaClockTimer !== null || disposed || typeof media.addEventListener !== 'function') return;
    mediaClockTimer = setInterval(() => {
      if (!requested || disposed || media.seeking === true) return;
      if (/** @type {any} */ (media).paused !== false) return;
      let mediaTimeMs = presentationPositionMs();
      let previousMs = Number(execution.snapshot.mediaTimeMs);
      if (Number.isFinite(previousMs) && mediaTimeMs <= previousMs) return;
      sampleMediaClock('project-playback:media-clock');
    }, MEDIA_CLOCK_SAMPLE_INTERVAL_MS);
    /** @type {any} */ (mediaClockTimer)?.unref?.();
  };
  const signalComplete = (snapshot) => {
    stopMediaClock();
    if (completedSignalled) return;
    completedSignalled = true;
    completeResolve(snapshot);
  };
  const cellById = new Map(playbackPlan.cells.map((cell) => [cell.id, cell]));

  const presentationPositionMs = () => {
    const snapshot = execution.snapshot;
    const terminal = terminalById(snapshot);
    const activeCell = cellById.get(snapshot.activeCellId || lastSampledCellId);
    if (activeCell?.kind === 'audio-clip' && !terminal.has(activeCell.id)) {
      const observedSourceMs = Math.max(0, Number(media.currentTime) * 1_000 || 0);
      const { sourceInMs, sourceOutMs } = activeCell.audio;
      if (observedSourceMs >= sourceInMs && observedSourceMs <= sourceOutMs) {
        return Math.min(
          activeCell.span.endMs,
          activeCell.span.startMs + observedSourceMs - sourceInMs,
        );
      }
    }
    const completedEndMs = playbackPlan.cells.reduce((maximum, cell) => (
      terminal.get(cell.id) === 'completed'
        ? Math.max(maximum, Number(cell.span.endMs) || 0)
        : maximum
    ), 0);
    return Math.max(
      0,
      completedEndMs,
      Number(activeCell?.span?.startMs) || 0,
      Number(snapshot.mediaTimeMs) || 0,
    );
  };

  const log = getShowLog();
  const reportFailure = (error) => {
    requested = false;
    stopMediaClock();
    log.error('pump', 'failure', { code: error?.code, message: error?.message, details: error?.details });
    onFailure?.(error);
    return error;
  };

  /**
   * Cells whose failure the host policy tolerates (decorative visuals that
   * degraded or were skipped). Tolerated failures neither stop the pump nor
   * deadlock their dependent chain: the chain's remaining cells keep their
   * authored expiry and are reported `skipped` by the execution controller
   * as the media clock passes them.
   */
  const toleratedFailed = () => {
    if (typeof isFailureTolerated !== 'function') return new Set();
    const tolerated = new Set();
    for (const { cellId, status } of (execution.snapshot.terminal || [])) {
      if (status === 'failed' && isFailureTolerated(cellId)) tolerated.add(cellId);
    }
    return tolerated;
  };

  /**
   * Whether every remaining pending cell is blocked only by a tolerated
   * failed cell (directly or transitively). Such chains degrade with the
   * media clock (the execution controller skips them at their authored
   * expiry) instead of escalating into a playback failure.
   */
  /**
   * Whether every remaining pending cell is blocked only by a tolerated
   * failed cell (directly or transitively). Such chains degrade with the
   * media clock (the execution controller skips them at their authored
   * expiry) instead of escalating into a playback failure. Protected cells
   * (audio/narration) never belong in a soft cascade: if a tolerated soft
   * failure could reach audio, the pump must report the inconsistent plan
   * instead of silently expiring narration.
   */
  const blockedByTolerated = (remaining, tolerated) => {
    if (!tolerated.size || !remaining.length) return false;
    if (remaining.some(({ kind }) => kind === 'audio-clip' || kind === 'narration')) {
      return false;
    }
    const dependsOnTolerated = (cell, visited = new Set()) => {
      if (!cell || visited.has(cell.id)) return false;
      visited.add(cell.id);
      return (cell.dependsOn || []).some(({ cellId }) => (
        tolerated.has(cellId) || dependsOnTolerated(cellById.get(cellId), visited)
      ));
    };
    return remaining.every((cell) => dependsOnTolerated(cell));
  };

  const sampleMediaClock = (reason) => {
    if (!requested || disposed || media.seeking === true) return execution.snapshot;
    const mediaTimeMs = presentationPositionMs();
    const previousMs = Number(execution.snapshot.mediaTimeMs);
    if (Number.isFinite(previousMs) && mediaTimeMs < previousMs) return execution.snapshot;
    try {
      return execution.sample({ mediaTimeMs, reason });
    } catch (error) {
      reportFailure(error);
      return execution.snapshot;
    }
  };
  const onMediaTimeUpdate = () => {
    sampleMediaClock('project-playback:media-timeupdate');
  };
  // A media element may emit its last `timeupdate` below the exact source
  // end. Sample once more on `ended` so trailing presentation cells whose
  // barriers are anchored at the clip boundary can settle before narration
  // completion waits on the shared execution.
  const onMediaEnded = () => {
    sampleMediaClock('project-playback:ended');
  };
  media.addEventListener?.('timeupdate', onMediaTimeUpdate);
  media.addEventListener?.('ended', onMediaEnded);

  const run = async (reason) => {
    while (requested && !disposed) {
      let snapshot = execution.snapshot;
      // `skipped` is the execution controller's normal terminal state for a
      // visual cue whose authored expiry is already behind the sampled media
      // clock. It is not an operation failure. In particular, an `ended`
      // sample can legitimately expire optional trailing cues after the audio
      // transport has acknowledged its final clip.
      const tolerated = toleratedFailed();
      const failed = (snapshot.terminal || []).find(({ status, cellId }) => (
        status === 'failed' && !tolerated.has(cellId)
      ));
      if (failed) {
        throw Object.assign(new Error(`Presentation cell failed: ${failed.cellId}`), {
          code: 'PRESENTATION_PLAYBACK_CELL_FAILED',
          details: failed,
        });
      }
      if (snapshot.activeCount) {
        await execution.whenIdle();
        continue;
      }
      const cell = nextExecutableCell(playbackPlan, snapshot);
      if (cell && gate && typeof gate.hasPending === 'function' && gate.hasPending()) {
        // SAFE COMPOSITION BOUNDARY: no active gesture and the next cell is
        // about to start. Pause playback, let the registered gate reconcile
        // the desired UI state semantically, then resume — never rewind,
        // never cancel in-flight effects (there are none here).
        media.pause?.();
        const gateOutcome = await gate.run();
        if (!requested || disposed) return snapshot;
        if (gateOutcome?.status === 'failed') {
          throw Object.assign(new Error('Presentation gate could not reach the desired state'), {
            code: 'PRESENTATION_GATE_FAILED',
            details: gateOutcome,
          });
        }
        media.play?.();
        if (execution.snapshot.state === 'paused') execution.resume();
        snapshot = execution.snapshot;
      }
      if (!cell) {
        const remaining = playbackPlan.cells.filter((item) => (
          item.kind !== 'narration'
          && !terminalById(snapshot).has(item.id)
        ));
        if (remaining.length) {
          if (blockedByTolerated(remaining, tolerated)) {
            // Degraded chain: keep sampling so the controller expires the
            // blocked cells at their authored end instead of escalating.
            await new Promise((resolve) => {
              setTimeout(resolve, BLOCKED_POLL_INTERVAL_MS);
            });
            continue;
          }
          // Structured dependency failure: every remaining pending cell with
          // its exact missing barrier set, so a silently hanging chain is
          // impossible to distinguish from a schedulable one.
          const barrierMap = barriersById(snapshot);
          const details = {
            mediaTimeMs: Number(snapshot.mediaTimeMs) || 0,
            state: snapshot.state || '',
            knownBarriers: Array.from(barrierMap.entries()).map(([cellId, barriers]) => (
              `${cellId}#${Array.from(barriers).join(',')}`
            )),
            remaining: remaining.map(({ id, kind, dependsOn = [] }) => ({
              id,
              kind,
              missing: dependsOn
                .filter(({ cellId, barrier }) => barrierMap.get(cellId)?.has(barrier) !== true)
                .map(({ cellId, barrier }) => `${cellId}#${barrier}`),
            })),
          };
          throw Object.assign(new Error('Presentation playback dependencies are blocked'), {
            code: 'PRESENTATION_PLAYBACK_DEPENDENCY_BLOCKED',
            details: { cellIds: remaining.map(({ id }) => id), blocked: details },
          });
        }
        // Plan exhausted: every non-narration cell reached its terminal. Signal
        // completion authoritatively so the player does not have to rely on a
        // physical narration 'ended' event to finish the scene.
        signalComplete(snapshot);
        return snapshot;
      }
      const mediaTimeMs = resumedTimelinePosition(cell, snapshot, media);
      lastSampledCellId = cell.id;
      log.debug('pump', 'cell-start', { cell: cell.id, kind: cell.kind, mediaTimeMs });
      snapshot = execution.sample({
        mediaTimeMs,
        reason: `project-playback:${reason}`,
      });
      if (snapshot.activeCellId !== cell.id) {
        throw Object.assign(new Error(`Presentation cell did not activate: ${cell.id}`), {
          code: 'PRESENTATION_PLAYBACK_CELL_NOT_ACTIVATED',
          details: { cellId: cell.id, mediaTimeMs, snapshot },
        });
      }
      const idle = await execution.whenIdle();
      if (!requested || disposed) return idle;
      const terminal = idle.terminal.find(({ cellId }) => cellId === cell.id);
      log.debug('pump', 'cell-end', { cell: cell.id, status: terminal?.status || 'missing' });
      if (terminal?.status === 'cancelled') {
        // A section switch cancels the running cell before it stops this pump:
        // let the stop/dispose land, then a superseded pump ends quietly.
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        if (!requested || disposed) {
          log.info('pump', 'cell-cancelled-by-navigation', { cell: cell.id });
          return idle;
        }
      }
      if (terminal?.status !== 'completed') {
        throw Object.assign(new Error(`Presentation cell did not complete: ${cell.id}`), {
          code: 'PRESENTATION_PLAYBACK_CELL_INCOMPLETE',
          details: { cellId: cell.id, terminal: terminal || null },
        });
      }
    }
    return execution.snapshot;
  };

  const launch = (reason) => {
    if (loopPromise) {
      queuedResume = true;
      return true;
    }
    loopPromise = run(reason).catch(reportFailure).finally(() => {
      loopPromise = null;
      if (queuedResume && requested && !disposed) {
        queuedResume = false;
        launch('queued-resume');
      } else {
        queuedResume = false;
      }
    });
    return true;
  };

  return Object.freeze({
    get requested() { return requested; },
    get positionMs() { return presentationPositionMs(); },
    resume(reason = 'resume') {
      if (disposed) return false;
      log.info('pump', 'resume', { reason });
      requested = true;
      startMediaClock();
      if (execution.snapshot.state === 'paused') execution.resume();
      return launch(reason);
    },
    async pause(reason = 'pause') {
      log.info('pump', 'pause', { reason });
      requested = false;
      queuedResume = false;
      stopMediaClock();
      media.pause?.();
      return execution.pause(reason);
    },
    async stop(reason = 'stop') {
      log.info('pump', 'stop', { reason });
      requested = false;
      queuedResume = false;
      stopMediaClock();
      media.pause?.();
      return execution.stop(reason);
    },
    async dispose(reason = 'dispose') {
      if (disposed) return execution.snapshot;
      disposed = true;
      requested = false;
      queuedResume = false;
      stopMediaClock();
      media.removeEventListener?.('timeupdate', onMediaTimeUpdate);
      media.removeEventListener?.('ended', onMediaEnded);
      media.pause?.();
      return execution.dispose(reason);
    },
    whenIdle() {
      return execution.whenIdle();
    },
    whenComplete() {
      return completedPromise;
    },
  });
}
