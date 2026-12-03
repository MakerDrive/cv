const IMS_PUBLIC_PLAYER_SELECTOR = 'ims-gallery, ims-spinner';
const IMS_PUBLIC_PLAYER_KINDS = Object.freeze(['ims-gallery', 'ims-spinner']);
const IMS_READY_EVENT = 'ims-ready';
const IMS_ERROR_EVENT = 'ims-error';
/**
 * Narration-paced gallery invariant: viewers must be able to read at most one
 * image per second. Authored frame choreography is clamped to this floor so a
 * montage can never outrun the narration that describes it.
 */
export const MIN_GALLERY_FRAME_HOLD_MS = 1000;
/**
 * Expected wall-clock cost of one presented slideshow click (cursor travel to
 * the gallery's next control, press, release and settle) measured on the
 * compact article layout. The montage measures the real cost of every click and
 * budgets the next one by it, so the authored cell budget decides when a click
 * still fits.
 */
const MONTOURGE_CLICK_COST_MS = 1400;
/**
 * The presentation engine grants a visual effect a short completion grace
 * beyond its authored budget. The montage may spend part of that grace — a
 * healthy montage that finishes slightly late is not a failed one — but never
 * the whole of it, so the cell deadline stays out of reach.
 */
const MONTOURGE_BUDGET_MARGIN_MS = 600;
const IMS_READY_PLAYERS = new WeakSet();

function abortError(signal) {
  if (signal?.reason instanceof Error) return signal.reason;
  const error = new Error('IMS Show media operation was aborted');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError(signal);
}

/**
 * Frame-hold clock for a media montage.
 *
 * The hold is a reading budget, not a deadline: when the show pauses, the
 * elapsed part of the hold is banked and the remainder is re-armed on resume,
 * so a paused gallery keeps its current frame and still shows every frame for
 * its full authored time. The alternative — a plain timeout — both advanced the
 * montage under the pause and quietly shortened the frame the audience had not
 * finished reading.
 */
function createAbortableGalleryClock({
  setTimer = globalThis.setTimeout?.bind(globalThis),
  clearTimer = globalThis.clearTimeout?.bind(globalThis),
  now = () => (globalThis.performance?.now?.() ?? Date.now()),
  pauseGate = null,
} = {}) {
  return Object.freeze({
    wait(durationMs, { signal } = /** @type {{ signal?: AbortSignal }} */ ({})) {
      throwIfAborted(signal);
      if (!setTimer) return Promise.reject(new TypeError('a timer implementation is required'));
      return new Promise((resolve, reject) => {
        let remainingMs = Math.max(0, Number(durationMs) || 0);
        let startedAt = now();
        let timer = null;
        let unsubscribe = null;
        const bank = () => {
          remainingMs = Math.max(0, remainingMs - (now() - startedAt));
        };
        const cleanup = () => {
          if (timer !== null) clearTimer?.(timer);
          timer = null;
          unsubscribe?.();
          unsubscribe = null;
          signal?.removeEventListener?.('abort', onAbort);
        };
        const onAbort = () => {
          cleanup();
          reject(abortError(signal));
        };
        const onTick = () => {
          timer = null;
          bank();
          arm();
        };
        const arm = () => {
          if (remainingMs <= 0) {
            cleanup();
            resolve();
            return;
          }
          startedAt = now();
          timer = setTimer(onTick, remainingMs);
        };
        const onGateChange = ({ paused }) => {
          if (paused) {
            if (timer === null) return;
            bank();
            clearTimer?.(timer);
            timer = null;
            return;
          }
          if (timer === null && remainingMs > 0) arm();
        };
        signal?.addEventListener?.('abort', onAbort, { once: true });
        if (typeof pauseGate?.subscribe === 'function') {
          unsubscribe = pauseGate.subscribe(onGateChange);
        }
        // A hold requested while the gate is ALREADY paused must not arm: the
        // audience paused between two frames, and arming here would spend the
        // whole reading budget under the pause. The gate answers it, so the
        // next resume re-arms from the full authored hold.
        if (remainingMs > 0 && !pauseGate?.paused) arm();
        else if (remainingMs <= 0) {
          cleanup();
          resolve();
        }
      });
    },
  });
}

function awaitSharedWithAbort(value, signal) {
  throwIfAborted(signal);
  const shared = Promise.resolve(value);
  if (!signal?.addEventListener) return shared;
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (complete, result) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener?.('abort', onAbort);
      complete(result);
    };
    const onAbort = () => finish(reject, abortError(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    shared.then(
      result => finish(resolve, result),
      error => finish(reject, error),
    );
    if (signal.aborted) onAbort();
  });
}

function dispatchImsRuntimeError(root, error) {
  const CustomEventImpl = root?.ownerDocument?.defaultView?.CustomEvent || globalThis.CustomEvent;
  if (typeof root?.dispatchEvent !== 'function' || typeof CustomEventImpl !== 'function') return;
  root.dispatchEvent(new CustomEventImpl('portfolio-show-runtime-error', {
    bubbles: true,
    composed: true,
    detail: Object.freeze({
      operation: 'ims-gallery-sequence',
      code: error?.code || 'ims-gallery-sequence-failed',
      message: error?.message || String(error),
    }),
  }));
}

function playerKind(player) {
  return String(player?.localName || player?.tagName || '').toLowerCase();
}

function findImsPublicPlayer(root) {
  const rootKind = playerKind(root);
  if (IMS_PUBLIC_PLAYER_KINDS.includes(rootKind)) return root;
  const direct = root?.querySelector?.(IMS_PUBLIC_PLAYER_SELECTOR);
  if (direct) return direct;
  const viewer = rootKind === 'ims-viewer'
    ? root
    : root?.querySelector?.('ims-viewer');
  return viewer?.querySelector?.(IMS_PUBLIC_PLAYER_SELECTOR) || null;
}

/**
 * Reads whether the gallery's own autoplay slideshow is running. The gallery
 * exposes it only through its toolbar button, whose icon is the slideshow
 * state ('pause' while autoplay advances frames, 'play' while it does not),
 * so this is a real readback rather than an assumption.
 *
 * Tri-state on purpose. `false` is a claim — the player has no slideshow, or
 * its button says 'play' — and only a claim may be acted on. A player that
 * owns a slideshow whose toolbar is not readable returns `null`, because
 * treating that as `false` would let the restore switch off a slideshow the
 * audience had running. The read is strictly read-only: the button is never
 * clicked, so a mis-indexed control can only degrade the read, never act.
 *
 * @returns {boolean | null} true/false, or null when the state is unknown
 */
function galleryAutoplayRunning(player, controls) {
  if (typeof player?.startAutoplay !== 'function') return false;
  let icon = '';
  try {
    icon = String(controls?.autoplay?.icon || '');
  } catch {
    return null;
  }
  if (!icon) return null;
  return icon === 'pause';
}

function hasImsPublicReadyEvidence(player) {
  if (IMS_READY_PLAYERS.has(player)) return true;
  try {
    const image = player.hotspotState?.image;
    if (Number.isInteger(image) && image >= 0) return true;
  } catch {}
  if (playerKind(player) === 'ims-spinner') {
    // ims-spinner marks itself `active` after srcData load and init, which is
    // the same moment the `ims-ready` event represents for an ims-gallery.
    try {
      if (player.hasAttribute?.('active')) return true;
    } catch {}
  }
  return false;
}

export function waitForImsPublicPlayer(root, {
  signal,
  MutationObserverImpl = globalThis.MutationObserver,
} = /** @type {{ signal?: AbortSignal, MutationObserverImpl?: typeof MutationObserver }} */ ({})) {
  throwIfAborted(signal);

  return new Promise((resolve, reject) => {
    let observer;
    let settled = false;
    const cleanup = () => {
      observer?.disconnect?.();
      signal?.removeEventListener?.('abort', onAbort);
      root?.removeEventListener?.(IMS_READY_EVENT, onReady);
      root?.removeEventListener?.(IMS_ERROR_EVENT, onError);
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };
    const onAbort = () => {
      finish(reject, abortError(signal));
    };
    const inspect = () => {
      const player = findImsPublicPlayer(root);
      if (!player || !hasImsPublicReadyEvidence(player)) return false;
      finish(resolve, player);
      return true;
    };
    const onReady = (event) => {
      const player = event?.target;
      const kind = playerKind(player);
      if (!IMS_PUBLIC_PLAYER_KINDS.includes(kind)) return;
      IMS_READY_PLAYERS.add(player);
      inspect();
    };
    const onError = (event) => {
      finish(reject, new Error(
        `IMS player failed to initialize: ${event?.detail?.reason || 'unknown'}`,
      ));
    };

    root?.addEventListener?.(IMS_READY_EVENT, onReady);
    root?.addEventListener?.(IMS_ERROR_EVENT, onError);
    signal?.addEventListener?.('abort', onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }
    if (inspect()) return;
    if (typeof MutationObserverImpl !== 'function') {
      finish(reject, new TypeError('IMS player resolution requires MutationObserver'));
      return;
    }
    observer = new MutationObserverImpl(inspect);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['active'] });
    inspect();
  });
}

function normalizeFrames(value) {
  if (!Array.isArray(value)) return [];
  return value.map(Number).filter((frame) => Number.isInteger(frame) && frame >= 1);
}

/** Public ims-gallery image count; the private `#images` list stays unread. */
function galleryImageCount(player) {
  let count = Number(player?.srcData?.srcList?.length);
  return Number.isSafeInteger(count) && count > 0 ? count : 0;
}

/**
 * Public ims-gallery frame readback: the current image is the zero-based index
 * the player publishes as `hotspotState.image`. A restore or a montage frame is
 * only ever *claimed* by an `api` call until this agrees with it, so a read
 * that cannot be made stays unknown instead of silently reading as success.
 * @returns {number | null} zero-based index, or null when unreadable
 */
function galleryImageIndex(player) {
  try {
    const image = Number(player?.hotspotState?.image);
    return Number.isInteger(image) && image >= 0 ? image : null;
  } catch {
    return null;
  }
}

/**
 * The gallery toolbar lives in `ims-gallery`'s shadow root, its buttons in
 * the toolbar's own shadow root. This is the public presentation surface of
 * the widget — the only elements a visitor can physically click.
 */
function resolveGalleryControls(player) {
  const gallery = playerKind(player) === 'ims-gallery'
    ? player
    : player?.shadowRoot?.querySelector?.('ims-gallery')
      || player?.querySelector?.('ims-gallery')
      || null;
  const toolbar = gallery?.shadowRoot?.querySelector?.('ims-gallery-toolbar') || null;
  // The ims-gallery renders its canvas+toolbar in its own shadow root, but
  // the toolbar itself is a *light-DOM* child of that root (toolbar
  // components in IMS use rootStyles, not shadowStyles) — so the buttons
  // are direct light-DOM children of ims-gallery-toolbar, not of its shadow
  // root. Query both layouts, normalising to the clickable element.
  const toolbarScope = toolbar?.shadowRoot || toolbar || null;
  const hosts = Array.from(toolbarScope?.querySelectorAll?.('ims-button') || []);
  const at = (host) => host || null;
  return {
    gallery,
    next: at(hosts[1]),
    prev: at(hosts[0]),
    autoplay: at(hosts[2]),
  };
}

/**
 * Adapts the approved BoothBot IMS gallery to Show frame-advance hooks.
 * `presentMediaControl(element, { signal })` performs the authored visible
 * click on one of the gallery's own toolbar controls (cursor travel +
 * press); the montage prefers these real controls and falls back to the
 * programmatic player API only when a control is genuinely not presented.
 */
export function createImsShowMediaTarget(root, {
  resolvePlayer = (element, options) => waitForImsPublicPlayer(element, options),
  clock = null,
  presentMediaControl = null,
  pauseGate = null,
} = {}) {
  const galleryClock = clock || createAbortableGalleryClock({ pauseGate });
  if (!root) throw new TypeError('an IMS host or viewer is required');
  const preparationSignal = new AbortController().signal;
  let playerPromise = null;
  let preparationPromise = null;
  let hostActivationRequested = false;
  let lastGalleryFrame = 1;
  // Monotonic ticket for checkpoint restores. The show does not await a
  // restore, so a resume can start a montage while one is still waiting for its
  // player; the ticket lets the abandoned restore recognise that it lost.
  let restoreGeneration = 0;
  let lastSpinnerPlaying = false;
  // The authored cell budget of the montage cue. The montage spends it on the
  // authored frame holds and on the presented slideshow clicks; when the
  // remaining budget can no longer carry a click, the montage advances the
  // frame through the gallery API instead of overrunning the cell deadline.
  let montageBudgetMs = 0;
  // Activation time of the cue (performance.now domain). The budget runs from here, not from the montage start:
  // the player load, the readiness wait and the resume wait all come out of the same cell deadline.
  let montageActivatedAt = null;
  let montagePlaybackRate = 1;
  const activateHost = () => {
    if (hostActivationRequested || typeof root.activate !== 'function') return;
    hostActivationRequested = true;
    root.activate();
  };
  const actuatedPlayer = (player) => {
    if (playerKind(player) === 'ims-spinner') return player;
    const scope = player?.matches?.('ims-viewer') ? player : player?.querySelector?.('ims-viewer');
    const spinner = scope?.shadowRoot?.querySelector?.('ims-spinner')
      || scope?.querySelector?.('ims-spinner');
    return spinner || player;
  };
  const getPlayer = (signal) => {
    if (!playerPromise) {
      const pending = Promise.resolve().then(() => {
        // sn-media-host is deliberately poster-only until activate() is called.
        // Show media is an explicit authored interaction, so request that public
        // activation seam before waiting for the mounted IMS child.
        activateHost();
        return resolvePlayer(root, { signal });
      });
      playerPromise = pending;
      pending.catch(() => {
        if (playerPromise === pending) playerPromise = null;
      });
    }
    return playerPromise;
  };
  const prepare = () => {
    if (!preparationPromise) {
      const pending = Promise.resolve(getPlayer(preparationSignal));
      preparationPromise = pending;
      pending.catch(() => {
        if (preparationPromise === pending) preparationPromise = null;
      });
    }
    return preparationPromise;
  };

  const playSpinnerMedia = (player, options = {}, signal) => {
    const completion = (async () => {
      try {
        // A spinner shown with a cover loads its rotation frames only from the cover state (`preview`), and the
        // mounted player can hold `preview` false before any frame is loaded: play() then runs its frame timer
        // over an empty list and nothing turns. Return it to the cover state so play() loads the frames first.
        if (player._imgLoadingInitialized !== true && 'preview' in player) player.preview = true;
        player.play?.();
        lastSpinnerPlaying = true;
        await new Promise((resolve, reject) => {
          if (signal?.aborted) {
            reject(signal.reason || new DOMException('IMS spinner choreography aborted', 'AbortError'));
            return;
          }
          signal?.addEventListener?.('abort', () => {
            reject(signal?.reason || new DOMException('IMS spinner choreography aborted', 'AbortError'));
          }, { once: true });
        });
      } catch (error) {
        if (error?.name !== 'AbortError') dispatchImsRuntimeError(root, error);
        throw error;
      } finally {
        lastSpinnerPlaying = false;
        try { player.pause?.(); } catch {}
      }
    })();
    void completion.catch((error) => {
      if (error?.name !== 'AbortError') dispatchImsRuntimeError(root, error);
    });
    return Object.freeze({
      mode: String(options?.mode || ''),
      frames: Object.freeze([]),
      frameHoldMs: 0,
      finalFrame: null,
      running: true,
      completion,
    });
  };

  return Object.freeze({
    element: root,

    /**
     * Publishes the authored cell budget of the montage cue and when the cue was activated. The montage uses it to
     * decide whether the next slideshow click still fits; without it a slow host would overrun the cell deadline and
     * stop the show. Each call replaces the previous cue's budget, so an unbounded cue never inherits a limit.
     * @param {{ budgetMs?: number, activatedAt?: number, playbackRate?: number } | number} [budget]
     */
    setShowMediaBudget(budget) {
      let value = typeof budget === 'number' ? budget : Number(budget?.budgetMs) || 0;
      let activatedAt = typeof budget === 'number' ? null : Number(budget?.activatedAt);
      let rate = typeof budget === 'number' ? 1 : Number(budget?.playbackRate);
      montagePlaybackRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
      montageBudgetMs = Number.isFinite(value) && value > 0
        ? Math.round(value / Math.max(1, montagePlaybackRate))
        : 0;
      montageActivatedAt = montageBudgetMs > 0 && Number.isFinite(activatedAt) ? activatedAt : null;
      return montageBudgetMs;
    },

    async prepareShowMedia(
      { signal } = /** @type {{ signal?: AbortSignal }} */ ({}),
    ) {
      const player = await awaitSharedWithAbort(prepare(), signal);
      return Object.freeze({ kind: playerKind(actuatedPlayer(player)), ready: true });
    },

    async captureShowMediaState(
      { signal } = /** @type {{ signal?: AbortSignal }} */ ({}),
    ) {
      const player = actuatedPlayer(await getPlayer(signal));
      throwIfAborted(signal);
      const kind = playerKind(player);
      if (kind === 'ims-spinner') {
        return Object.freeze({
          kind,
          playing: lastSpinnerPlaying,
        });
      }
      if (kind !== 'ims-gallery') {
        throw Object.assign(new TypeError(`unsupported IMS Show player "${kind}"`), {
          code: 'ims-player-unsupported',
        });
      }
      let hotspotIndex = Number.NaN;
      try {
        hotspotIndex = Number(player.hotspotState?.image);
      } catch {}
      if (Number.isInteger(hotspotIndex) && hotspotIndex >= 0) {
        lastGalleryFrame = hotspotIndex + 1;
      }
      return Object.freeze({
        kind,
        frame: lastGalleryFrame,
        // The gallery's own autoplay loop is part of the state the show found:
        // the montage takes it off for the sequence and the restore hook gives
        // it back, so a paused show cannot keep flipping frames on its own.
        autoplay: galleryAutoplayRunning(player, resolveGalleryControls(player)),
      });
    },

    async applyShowMediaPolicy() {
      await getPlayer();
    },

    async playShowMedia(
      options = {},
      { signal } = /** @type {{ signal?: AbortSignal }} */ ({}),
    ) {
      throwIfAborted(signal);
      // A montage owns the frame sequence from here on. Any checkpoint restore
      // still waiting for its player is now stale: letting one land would yank
      // the gallery backwards into an audience that already pressed Play.
      restoreGeneration += 1;
      const player = actuatedPlayer(await getPlayer(signal));
      throwIfAborted(signal);
      const kind = playerKind(player);
      if (kind === 'ims-spinner') {
        return playSpinnerMedia(player, options, signal);
      }
      if (kind !== 'ims-gallery') {
        throw Object.assign(new TypeError(`unsupported IMS Show player "${kind}"`), {
          code: 'ims-player-unsupported',
        });
      }
      let frames = normalizeFrames(options.frames);
      if (!frames.length) {
        // No authored frames: pace the whole gallery. The image count comes
        // from the player itself, never from a hardcoded scenario constant.
        const total = galleryImageCount(player);
        frames = Array.from({ length: total }, (_, index) => index + 1);
      }
      let rawFrameHoldMs = Number(options.frameHoldMs) || 0;
      let scaledFrameHoldMs = rawFrameHoldMs > 0
        ? Math.round(rawFrameHoldMs / Math.max(1, montagePlaybackRate))
        : 0;
      const frameHoldMs = Math.max(
        MIN_GALLERY_FRAME_HOLD_MS,
        scaledFrameHoldMs,
      );
      const finalFrame = Number.isInteger(Number(options.finalFrame))
        && Number(options.finalFrame) >= 1
        ? Number(options.finalFrame)
        : frames.at(-1) || lastGalleryFrame;
      const controls = resolveGalleryControls(player);
      const readImageIndex = () => {
        try {
          const value = Number(player.hotspotState?.image);
          return Number.isInteger(value) && value >= 0 ? value : null;
        } catch {
          return null;
        }
      };
      const clickControl = async (control, intent) => {
        if (typeof presentMediaControl !== 'function' || !control) {
          return { ok: false, reason: 'control-absent' };
        }
        const outcome = await presentMediaControl(control, { signal, intent });
        // Boolean outcomes are tolerated for legacy callers; the structured
        // variant carries the precise failure (quiet-restore / hidden /
        // cursor-absent / aborted / fired-false / click-error) per click.
        if (outcome === true) return { ok: true, reason: 'ok' };
        if (outcome && typeof outcome === 'object') {
          return {
            ok: outcome.presented === true,
            reason: outcome.reason || 'unpresented',
          };
        }
        return { ok: false, reason: 'unpresented' };
      };
      // Visible accent: the montage presents the gallery's own slideshow
      // navigation — each frame advances through a click on the next control.
      // The gallery's fullscreen control is never pressed and never released,
      // so the overlay stays exactly as the audience found it. A control the
      // show cannot present (offscreen, unavailable) fell back to the
      // programmatic player API — narration is never blocked by decoration.
      // Per-frame evidence: one entry per authored frame with the channel
      // that actually advanced it. Receipts and the acceptance matrix draw
      // from this, never from the assumption "we clicked". A DOM event on
      // the host emits each decision so live probes can verify the contract.
      const evidence = [];
      const emitEvidence = (entry) => {
        evidence.push(entry);
        try {
          const CustomEventImpl = root?.ownerDocument?.defaultView?.CustomEvent || globalThis.CustomEvent;
          root?.dispatchEvent?.(new CustomEventImpl('portfolio-show-gallery-evidence', {
            bubbles: true,
            composed: true,
            detail: entry,
          }));
        } catch {}
      };
      const completion = (async () => {
        // The montage has to be the only thing that moves the gallery: its own
        // autoplay loop would keep flipping frames while the sequence presents
        // them, and it would keep flipping them under a pause. The loop is
        // taken off through the player's public API — a degradation compared
        // with the toolbar click, and labelled as one — and the restore hook
        // gives the audience's own state back when the operation ends.
        const autoplayHeld = galleryAutoplayRunning(player, controls);
        if (autoplayHeld) {
          try {
            player.stopAutoplay?.();
          } catch {}
          emitEvidence(Object.freeze({
            kind: 'autoplay-hold',
            via: 'player-api',
            verified: !galleryAutoplayRunning(player, controls),
          }));
        }
        // The montage's wall-clock cost is the authored frame holds plus the
        // presented slideshow clicks. Both are measured against the authored
        // cell budget: a click is only presented while the remaining budget can
        // still carry it, so a slow host degrades to the gallery API instead of
        // overrunning the cell deadline and stopping the show.
        const now = () => globalThis.performance?.now?.() ?? Date.now();
        // Without an activation time the montage measures from its own start, as before.
        const startedAtMs = montageActivatedAt ?? now();
        const elapsedMs = () => Math.max(0, now() - startedAtMs);
        let expectedClickCostMs = MONTOURGE_CLICK_COST_MS;
        const remainingHoldsMs = (fromIndex) => frames
          .slice(fromIndex)
          .reduce((total, frame) => total + frameHoldMs, 0);
        const clickFitsBudget = (frameIndex) => {
          if (montageBudgetMs <= 0) return true;
          const reservedMs = elapsedMs() + remainingHoldsMs(frameIndex) + expectedClickCostMs;
          const ceilingMs = montageBudgetMs + MONTOURGE_BUDGET_MARGIN_MS;
          return reservedMs <= ceilingMs;
        };
        for (const [frameIndex, frame] of frames.entries()) {
          throwIfAborted(signal);
          const before = readImageIndex();
          let advanced = false;
          // If the user already moved the gallery to exactly this frame,
          // do not fight them: count the frame observed as held.
          if (before === frame - 1) {
            emitEvidence(Object.freeze({
              frame,
              via: before === lastGalleryFrame - 1 ? 'state-observed' : 'user-advanced',
              verified: true,
            }));
            lastGalleryFrame = frame;
          } else {
            if (frame === lastGalleryFrame + 1 && controls.next && clickFitsBudget(frameIndex)) {
              const clickStartedAtMs = elapsedMs();
              const gesture = await clickControl(controls.next, 'gallery-next');
              const clickCostMs = Math.max(1, elapsedMs() - clickStartedAtMs);
              // The next click is budgeted by what this one actually cost.
              expectedClickCostMs = Math.max(MONTOURGE_CLICK_COST_MS, clickCostMs);
              advanced = gesture.ok;
              // If the gesture itself failed to bear (control not shown
              // or presenter couldn't click) it is recorded explicitly —
              // not as "we clicked".
              if (!gesture.ok) {
                emitEvidence(Object.freeze({
                  frame,
                  via: `control-untruth(${gesture.reason})`,
                  verified: false,
                }));
              } else {
                // Verify the click landed as a real index advance against
                // the AUTHORED target, not just "one forward step".
                const after = readImageIndex();
                advanced = after === frame - 1;
                if (!advanced) {
                  emitEvidence(Object.freeze({
                    frame,
                    via: 'control-click-unverified',
                    verified: false,
                    observed: after,
                  }));
                }
              }
            } else if (frame === lastGalleryFrame + 1 && controls.next) {
              emitEvidence(Object.freeze({
                frame,
                via: 'budget-exhausted',
                verified: false,
              }));
            }
            if (!advanced) {
              player.goTo?.(frame - 1);
              const after = readImageIndex();
              emitEvidence(Object.freeze({
                frame,
                via: 'api-fallback',
                verified: after === frame - 1,
                observed: after,
              }));
              // Trust the API when the player has no observable state at
              // all; but whenever an index was read and disagrees, never
              // rename reality to the planned frame.
              lastGalleryFrame = after === null
                ? frame
                : after + 1;
            } else {
              emitEvidence(Object.freeze({
                frame,
                via: 'control-click',
                verified: true,
                observed: frame - 1,
              }));
              lastGalleryFrame = frame;
            }
          }
          // Full authored hold after the control gesture; the gesture
          // itself is priced into the cue's gestureDurationMs (verified by
          // the montage window check in the authoring test).
          await galleryClock.wait(frameHoldMs, { signal });
        }
        if (lastGalleryFrame !== finalFrame) {
          player.goTo?.(finalFrame - 1);
          const finalAfter = readImageIndex();
          emitEvidence(Object.freeze({
            frame: finalFrame,
            via: 'api-final',
            verified: finalAfter === finalFrame - 1,
            observed: finalAfter,
          }));
          lastGalleryFrame = finalAfter === null ? finalFrame : finalAfter + 1;
        }
      })();
      void completion.catch((error) => {
        if (error?.name !== 'AbortError') dispatchImsRuntimeError(root, error);
      });
      return Object.freeze({
        mode: String(options.mode || ''),
        frames: Object.freeze([...frames]),
        frameHoldMs,
        finalFrame,
        running: true,
        completion: completion.then(() => Object.freeze([...evidence])),
        get evidence() {
          return Object.freeze([...evidence]);
        },
      });
    },

    /**
     * Restores the frame a montage had reached at a paused deep link or a seek.
     * This is a state restore, not a presentation: no control is clicked, no
     * sequence is replayed and no frame hold is spent.
     *
     * It returns an honest verdict rather than an assumption: the frame index
     * is read back from the player, and a restore the audience has already
     * resumed past reports itself superseded instead of moving the gallery.
     * @param {{ frame?: unknown }} [checkpoint]
     */
    async restoreShowMediaCheckpoint({ frame } = {}) {
      const generation = ++restoreGeneration;
      const player = actuatedPlayer(await getPlayer());
      const kind = playerKind(player);
      if (kind !== 'ims-gallery') return null;
      if (!Number.isInteger(Number(frame))) return null;
      if (generation !== restoreGeneration) {
        return Object.freeze({ status: 'superseded', frame: lastGalleryFrame });
      }
      lastGalleryFrame = Math.max(1, Number(frame));
      player.goTo?.(lastGalleryFrame - 1);
      const observed = galleryImageIndex(player);
      const verified = observed === lastGalleryFrame - 1;
      return Object.freeze({
        status: verified ? 'restored' : 'unverified',
        frame: lastGalleryFrame,
        observed: verified ? observed : null,
      });
    },

    /**
     * A paused show keeps the gallery on its current frame: the montage clock
     * is suspended by the pause gate (so the hold is not spent either), and
     * the gallery's autoplay loop was already taken off at disclosure. Only the
     * 360 spinner has an independent rotation to stop here.
     */
    async pauseShowMedia() {
      try {
        const player = actuatedPlayer(await getPlayer());
        if (playerKind(player) === 'ims-spinner') {
          lastSpinnerPlaying = false;
          player.pause?.();
        }
      } catch {}
    },

    async restoreShowMediaState(state = {}) {
      const player = actuatedPlayer(await getPlayer());
      const kind = playerKind(player);
      if (kind === 'ims-spinner') {
        if (state.playing === true) {
          lastSpinnerPlaying = true;
          player.play?.();
        } else {
          lastSpinnerPlaying = false;
          player.pause?.();
        }
        return;
      }
      if (kind !== 'ims-gallery') {
        throw Object.assign(new TypeError(`unsupported IMS Show player "${kind}"`), {
          code: 'ims-player-unsupported',
        });
      }
      if (Number.isInteger(Number(state.frame))) {
        lastGalleryFrame = Math.max(1, Number(state.frame));
        player.goTo?.(lastGalleryFrame - 1);
      }
      // Give the audience its own autoplay state back, the same way the frame
      // goes back to where the show found it. Only a read CLAIM is acted on:
      // an unreadable toolbar (null) leaves the loop exactly as it is, because
      // guessing `off` here would switch off a slideshow nobody asked to stop.
      if (typeof player?.startAutoplay === 'function' && typeof state.autoplay === 'boolean') {
        try {
          if (state.autoplay) player.startAutoplay?.();
          else player.stopAutoplay?.();
        } catch {}
      }
    },
  });
}

export default createImsShowMediaTarget;
