# CV Show authoring

CV Show has one authored source and one acceptance path. The ShowMD v1 parser,
catalog reader, OpenRouter word aligner, audio manifest builder, compiler, and
rhythm analyzer live in the standalone open-source package
[`robla`](https://github.com/rnd-pro/robla). The generic timeline, layer, cell,
dependency, timing, hash, and transaction contracts come from the
`symbiote-workspace` Presentation Authoring library. CV connects its project
and direction target registries, semantic `article-block` slots, Opus
web-audio build and verification, and runtime validation without hardcoding scene counts.

## Sources and projections

- **Source:** the ShowMD catalog `src/static-pages/copy-cv-show-md/<locale>/<NNN-id>/`
  (`main.show.md`, optional `details.show.md`). Format, fields and commands:
  [`docs/showmd-format.md`](showmd-format.md). Owner decisions 2026-11-29: the
  catalog is the only source, legacy is not kept, the player becomes adaptive and a
  tour test reports problems.
- **Compiled Project:** `npm run cv-show:build` checks the catalog and writes
  `src/static-pages/data/cvShowCompiledProject.js` and
  `src/static-pages/data/cvShowScheduleDurations.js`. Both are generated and not kept
  in Git; `cvShowPresentationProject.js` imports the compiled Project.
- **Derived story projection:** `src/static-pages/data/tourScripts.js`; never edit it
  as a second source.
- **Audio:** a recorded clip, its Whisper alignment and the release `manifest.json`
  under `src/static-pages/copy-cv-show-audio/`, selected by
  `src/static-pages/data/cvShowWebAudioRelease.js`. Producing audio is outside this
  repository: a clip arrives as a file in any format ffmpeg reads (MP3, WAV, Opus).
  `npm run cv-show:audio -- <source-release-dir>` (owner decision 2026-12-03: any input
  format, any ffmpeg version) encodes every clip to Opus, writes the new release, updates
  the selector and the `@audio`/`@align` links of the scenes; `FFMPEG` or `--ffmpeg`
  names the binary. The narration text of a scene must match the recorded text
  (`speechSha256`); `npm run verify:cv-show-web-audio` checks the published release
  (files, hashes, Opus pages and duration) without external tools.

## Editing a scene

1. Edit the scene in the catalog: move or add a `<!-- @intent target -->` command at
   the word it belongs to.
2. Run `npm run cv-show:check` for `file:line` errors, or keep
   `npm run cv-show:watch` running next to `npx jsda ssg`.
3. Check the scene live in the local site.

Changing the spoken text requires a new recording of that clip.

## Article illustrations

The existing Show project articles use original conceptual illustrations from
`src/static-pages/copy-illustrations/`. These explain the published process;
they are neither product screenshots nor equipment evidence. Generation prompts
and tool attribution live in `docs/portfolio-illustration-prompts.json`.

Register each image once in `portfolioMediaCatalog.js` and place it explicitly
at its semantic block in `portfolioArticleMedia.js`. The article and graph share
that descriptor. Show actions use the same media ID, an exact narration anchor,
and a scroll-to-attention dependency. Attention frames surround the whole illustration, just as for video targets;
do not draw markers or highlight regions inside the artwork. Purposeful reading
holds remain still. The current
illustration cues reuse all accepted narration, audio and scene durations.

## Runtime budget rules learned from failure traces

Fresh scene navigation reveals the section list, expands the target branch,
and presents one cursor click on the matching row before narration. Project
folders resolve through the same directory mapping as normal tree selection.
Paused checkpoints and seeks restore the reached state quietly. The combined
Megavisor/PhotoPizza scene opens Megavisor and switches to PhotoPizza at its
authored introduction; narration and accepted audio remain unchanged.

Two production loops (2026-09-15) traced a repeated `PRESENTATION_EFFECT_…`
failure → entry retry pattern back to authoring data, not to runtime code:

- Marker admission is strict: the kinematic plan duration is
  `arcLengthPx / 0.471 px·ms⁻¹` for underline/oval markers and it must fit
  `gestureDurationMs`. Wide multi-line text blocks (≈550px) draw for ~1.2–2.7s;
  budgets like 1200/2500ms reject with `budget-exceeded` and the scene restarts
  forever. Size marker gestures by the measured arc and keep `leadMs ≥
  gestureDurationMs + 250ms`, with the paired `:scroll` cell giving at least
  `marker.leadMs + scroll.gestureDurationMs + 200ms` of lead.
- A `media/` cue whose owner project is not the currently open project page
  (for example `photopizza.megavisor-promo` framing
  `media/megavisor/youtube/c3cCmDqO04c` while the PhotoPizza page is open)
  must rely on the runtime selecting the owning project page first; the
  scroll-to-attention pair deadlocks otherwise and the entry loops.

The audio-clip hard deadline is `clip duration + 1000ms` of wall-clock grace;
the double `pause/play` preroll that normalizes deferred presentation consumes
most of that grace, so a slow host main thread can miss the clock once and the
player applies its bounded scene setup retry. Keep entry lead-ins lean.

## Playback routing: ONE composition, ONE global playhead

The CV Show URL contract names only the composition identity and ONE global
composition coordinate; it never names an entry, branch, clip, or local
position:

- `showMode` — playback policy (`short` skips detail segments, `full` plays
  them). It changes traversal, never segment positions.
- `showTime` — global composition time in milliseconds; the single playback
  coordinate. Entry, detail branch and local media position are derived via
  `resolveCvShowCompositionAt` (src/static-pages/js/tour-player/compositionTime.js).
- `showPlay=0` — transient launch intent (open paused).
- `showCompleted=1` — terminal session marker, accepted on read for legacy
  links, but NEVER written to a canonical URL (session state does not
  belong in a shareable link).

Numeric canonicalization: negative values clamp to 0; `NaN` / malformed /
fractional query values are invalid and stripped; T equal to
`totalMs` means `completed` semantics, not the final segment (intervals are
`[start, end)`); the writer emits integer milliseconds. `showTime` is a
composition coordinate — NEVER a wall-clock elapsed time. A short-policy
playback that skips a branch segment advances `showTime` past that segment
without playing it; policy-specific elapsed/remaining values must use
separate functions, never subtract from `showTime`.

**Deep-link policy for detail branches:** `showTime` always addresses the
master composition directly. An explicit link whose T lies inside a branch
segment opens exactly that branch even under `showMode=short`; after it
ends, traversal continues by the mode policy (short resumes at the scene
after that branch). Automatic short playback skips segments, explicit links
play them.

There is one master segment geometry (`scene → its detail branch`,
interleaved). `short` never relocates branches in time. Durations come from
`src/static-pages/data/cvShowScheduleDurations.js`, a generated projection of
the canonical Project and the accepted audio release — regenerating audio
reflows downstream offsets automatically.

Legacy links carrying `showEntry` / `showDetail` + entry-local `showTime`
are accepted ONCE as a compat bridge and rewritten to the canonical global
coordinate via `history.replaceState`. Production runtime never writes
entry/branch names to the URL; those params exist only in the legacy parser
and its tests.

## Playback speed control

The transport row carries a `2x` toggle owned by the CV Show component
(`#ensureSpeedControl()` in
src/ui-components/client-only/tour-player/tour-player.js); the shared
`<chat-show-player>` never grows a second speed implementation. The Show opens
at `CV_SHOW_DEFAULT_PLAYBACK_RATE` (`2`), so the toggle starts pressed and
authoring previews match the published default.

The selected rate is the single source of truth for narration speed:

- local audio clips receive `playbackRate` (and `defaultPlaybackRate`) before
  they start, and again on every clip transition;
- browser speech receives the same value as `speechSynthesis` `rate`;
- toggling applies to the active narration immediately and the new value is
  announced through `aria-pressed` and the `tour.speed` / `tour.speed.normal`
  label.

Because the composition clock samples the narration media element, `showTime`,
captions, progress and presentation cues follow the 2× clock without any
separate timing table. Authored cell spans remain composition milliseconds, so
2× playback halves their wall-clock duration rather than their authored
geometry.

## Failure semantics: AUTO REWIND after narration start is forbidden

**Gate (Slice C):** `live_ensure(target, state, sync: 'gate')` on the live
surface defers reconciliation to the next safe composition boundary: the
pump pauses (media + execution, never rewind), the gate runs through the
SAME ensure controller as non-gated calls, results are verified by live
observation, then playback resumes. A gate that cannot reach its desired
state resolves its own promise with the failed result and produces
`PRESENTATION_GATE_FAILED` on the pipeline, recovering as pause-report
(gate-class failure, not a soft degrade and never a silent continue).

## Failure semantics (invariants)

Two invariants govern presentation failures:

- **MONOTONICITY: once the narration of an entry has physically started**
  (the media element emitted `playing`), no runtime failure may re-present
  that entry from position zero. Rewind is only possible via an explicit
  user action (retry / replay / navigation).
- **CONTINUITY: once narration has started, a SOFT presentation effect
  failure can never pause, terminate, or restart narration.** A soft effect
  may only degrade in place or skip its own visual branch, always with a
  machine-readable receipt. A missed soft deadline means "latest useful
  execution time passed", not a fatal error.
- **Before the first `playing`** of an entry, a bounded scene-setup retry is
  allowed: nothing audible was heard, so this is a pause-retry of scene
  preparation, not a replay.

Faults route through `resolveFailureRecovery`
(`src/static-pages/js/tour-player/failurePolicy.js`). Each authored cell gets
a semantic failure class — not a kind/layer guess:

- **soft**: focus frames, markers, annotations, scroll-for-attention, and
  native text selection. Post-narration failures **degrade in place**: the
  adapter completes the operation with a degraded lifecycle receipt
  (`providerReceipt.degraded`, `outcome`, `fallback`, `original`), soft
  `settled` barriers open, dependent visual cells continue, and narration is
  untouched;
- soft failures that terminalize engine-side (deadline race after
  activation) use the explicit **skip-branch** strategy: the failed terminal
  is kept and tolerated, the pump never escalates it, and dependent visual
  cells whose barriers can no longer open expire with the media clock. Each
  such expiry is annotated `outcome: 'dependency-failed'` with
  `cascadeFrom` / `rootCauseCellId`; protected cells (audio, narration) are
  excluded from a soft cascade — the pump reports an inconsistent plan
  instead of silently expiring them;
- **gate**: required navigation and scene/state setup
  (`interaction.type === 'navigate'` and other operations whose failure
  would leave the presentation on the wrong scene). They pause and retry the
  scene setup locally while narration has not started, or pause-and-report
  afterwards;
- **critical**: audio/narration pause-and-report; replay is only possible
  through an explicit user action;
- **unknown**: any cell without a resolvable class stays conservative —
  `pause-report`, never a silent degrade. `test/unit/cvShowContinuityPolicy.test.js`
  fails the build if any authored cell resolves to `unknown`.

Each show ends with `portfolio-show-complete` carrying a receipt summary
(`success / degraded / skipped / cascadeSkipped / failedCritical`,
`byReason`, `byFallback`, `cascadeByRoot`), counted per unique cell with
precedence `failed > degraded > skipped > success`. This is the base for
automated preview validation.

### Startup contract

Distinguish two startup failure domains; they are not interchangeable:

- **Resource / load latency** (clip fetch, slow decode, first entry preroll):
  wall-clock grace applies; a critical deadline hit pauses with a retry
  affordance. Patch D may tune this.
- **Browser autoplay / user-activation gating**: not a timing problem at
  all — extending grace cannot fix a rejected `play()`. The show start must
  be treated as a user-activation-scoped contract and handled by explicit
  readiness logic, not by deadlines.

### Known shims and strategic debt (A–C scope)

- **Synthetic `within-budget` admission.** When a decorative provider
  admission is rejected, the adapter reports a synthetic admitted plan so
  the engine can finish the lifecycle. The synthetic
  `reason.code === 'within-budget'` is **not** semantic truth: machine
  observability must read `providerReceipt.degraded / outcome / original`
  from the receipts, never infer success from the synthetic admission.
- **skip-branch is a host-side strategy, not the ideal end state.** The
  engine's barriers are private; a host cannot open a `settled` barrier for
  a cell whose upgrade path degraded mid-flight. The long-term model belongs
  in the engine: first-class terminal outcomes (`completed / degraded /
  skipped / failed`) and barriers that declare which outcomes satisfy them.
  Until that lands upstream, skip-branch with cascade receipts is the
  sanctioned mechanism.
