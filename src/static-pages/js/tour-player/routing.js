/**
 * CV Show routing around GLOBAL COMPOSITION TIME.
 *
 * Canonical URL contract (show playback):
 *   <section page path>?showMode=short|full&showTime=<global composition ms>[&showPlay=0][&showCompleted=1]
 *
 * The URL never names an entry, branch, clip or local position: those are
 * DERIVED through resolveCvShowCompositionAt(). Legacy links that still
 * carry showEntry/showDetail are converted once and replaced with the
 * canonical global coordinate (history.replaceState, no extra navigation).
 * createCvShowSectionUrl additionally moves the path onto the section's own
 * page, because a static host can only preview what the path addresses.
 */
import {
  createCvShowCompositionTimeline,
  cvShowGlobalTimeOf,
  resolveCvShowCompositionAt,
} from './compositionTime.js';
import { resolvePortfolioEntryRoute } from '../portfolioPulseRuntime.js';

export const CV_SHOW_ROUTE_PARAMS = Object.freeze([
  'showMode',
  'showEntry',
  'showTime',
  'showDetail',
  'showPlay',
  'showCompleted',
]);

const CV_SHOW_MODES = new Set(['short', 'full']);
const NON_NEGATIVE_INTEGER = /^(?:0|[1-9]\d*)$/u;

function toUrl(value, baseUrl) {
  return new URL(String(value), baseUrl);
}

function frozenResult(value) {
  return Object.freeze(value);
}

function invalidResult(reason, url) {
  return frozenResult({
    status: 'invalid',
    reason,
    state: null,
    shouldStrip: true,
    url,
  });
}

function hasDuplicateShowParam(searchParams) {
  return CV_SHOW_ROUTE_PARAMS.some((name) => searchParams.getAll(name).length > 1);
}

/**
 * Parse and validate a CV Show URL against the global composition timeline.
 *
 * `showTime` is the single playback coordinate: global composition time in
 * milliseconds. `showEntry`/`showDetail` are accepted ONLY as a legacy
 * bridge and are converted to the canonical global coordinate; the returned
 * state always exposes derived entry/detail/local fields so callers never
 * re-parse the URL.
 *
 * @param {string | URL} value
 * @param {{
 *   baseUrl?: string | URL,
 *   timeline?: object,
 *   story?: object,
 * }} [policy]
 */
export function parseCvShowRoute(value, policy = {}) {
  const url = toUrl(value, policy.baseUrl);
  const params = url.searchParams;
  const hasShowParam = CV_SHOW_ROUTE_PARAMS.some((name) => params.has(name));
  if (!hasShowParam) {
    return frozenResult({
      status: 'absent',
      reason: '',
      state: null,
      shouldStrip: false,
      url,
    });
  }
  if (hasDuplicateShowParam(params)) return invalidResult('duplicate-parameter', url);

  const mode = params.get('showMode') || '';
  if (!CV_SHOW_MODES.has(mode)) return invalidResult('invalid-mode', url);

  const timeline = policy.timeline
    || (policy.story ? createCvShowCompositionTimeline(policy.story) : null);
  if (!timeline) return invalidResult('timeline-unavailable', url);

  const rawTime = params.get('showTime');
  if (rawTime !== null && !NON_NEGATIVE_INTEGER.test(rawTime)) {
    return invalidResult('invalid-time', url);
  }
  let timeMs = rawTime === null ? 0 : Number(rawTime);
  if (!Number.isSafeInteger(timeMs)) return invalidResult('invalid-time', url);
  timeMs = Math.min(timeMs, timeline.totalMs);

  const legacyEntryId = String(params.get('showEntry') || '').trim();
  const legacyDetailId = String(params.get('showDetail') || '').trim();
  let legacyTimeMs = 0;
  if (legacyEntryId || legacyDetailId) {
    // Legacy bridge: the URL carries a local position inside a named entry.
    legacyTimeMs = timeMs;
    timeMs = cvShowGlobalTimeOf(timeline, legacyDetailId || legacyEntryId, legacyTimeMs);
    if (legacyDetailId) {
      // Legacy detail links only exist for short mode.
      if (mode !== 'short') return invalidResult('detail-requires-short-mode', url);
    }
  }

  const rawPlay = params.get('showPlay');
  if (rawPlay !== null && rawPlay !== '0' && rawPlay !== '1') {
    return invalidResult('invalid-play-intent', url);
  }
  const play = rawPlay !== '0';

  const rawCompleted = params.get('showCompleted');
  if (rawCompleted !== null && rawCompleted !== '0' && rawCompleted !== '1') {
    return invalidResult('invalid-completed', url);
  }
  const completed = rawCompleted === '1';

  const resolution = resolveCvShowCompositionAt(timeline, timeMs);
  if (!resolution) return invalidResult('timeline-unavailable', url);

  return frozenResult({
    status: 'valid',
    reason: '',
    state: Object.freeze({
      mode,
      timeMs,
      localMs: resolution.localMs,
      entryId: resolution.sceneId || resolution.detailId,
      detailId: resolution.detailId,
      play,
      completed,
    }),
    shouldStrip: false,
    url,
    legacy: Boolean(legacyEntryId || legacyDetailId),
  });
}

/**
 * Remove only CV Show parameters while preserving the rest of the URL.
 * @param {string | URL} value
 * @param {{ baseUrl?: string | URL }} [options]
 */
export function stripCvShowRoute(value, { baseUrl } = {}) {
  const url = toUrl(value, baseUrl);
  for (const name of CV_SHOW_ROUTE_PARAMS) url.searchParams.delete(name);
  return url;
}

/**
 * Serialize a global composition position into the canonical show URL.
 * The URL names ONLY the composition identity (mode) and the global time;
 * entry/detail are never written — they are derived at parse time. Zero
 * time is omitted (show start is the default). play defaults to true.
 */
export function serializeCvShowRoute(value, state, policy = {}) {
  const draft = stripCvShowRoute(value, { baseUrl: policy.baseUrl });
  draft.searchParams.set('showMode', String(state?.mode || ''));
  if (Number(state?.timeMs) > 0) draft.searchParams.set('showTime', String(Math.round(state.timeMs)));
  if (state?.play === false) draft.searchParams.set('showPlay', '0');
  // showCompleted is terminal SESSION state — it never enters a shareable
  // URL. The parser still accepts it for legacy links.
  return draft;
}

/**
 * Return a canonical URL. Invalid Show state is removed without touching
 * other query parameters or the hash; legacy entry/detail parameters are
 * rewritten to the canonical global coordinate.
 */
export function canonicalizeCvShowRoute(value, policy = {}) {
  const original = toUrl(value, policy.baseUrl);
  const parsed = parseCvShowRoute(original, policy);
  const url = parsed.status === 'valid'
    ? serializeCvShowRoute(original, parsed.state, policy)
    : parsed.status === 'invalid' ? stripCvShowRoute(original) : original;
  return frozenResult({
    ...parsed,
    url,
    changed: url.href !== original.href,
  });
}

/**
 * Serializes the observable result of asynchronous route applications without
 * blocking a newer browser navigation behind stale media preparation. Older
 * operations may settle, but only the latest request can publish success.
 */
export function createCvShowRouteRequestCoordinator() {
  let requestId = 0;
  let activeCount = 0;
  return Object.freeze({
    get applying() {
      return activeCount > 0;
    },
    cancel() {
      requestId += 1;
    },
    async run(operation) {
      if (typeof operation !== 'function') {
        throw new TypeError('CV Show route operation must be a function');
      }
      const activeRequestId = ++requestId;
      activeCount += 1;
      try {
        const result = await operation();
        return activeRequestId === requestId ? result : false;
      } catch (error) {
        if (activeRequestId !== requestId) return false;
        throw error;
      } finally {
        activeCount = Math.max(0, activeCount - 1);
      }
    },
  });
}

function cleanRouteTarget(value) {
  return String(value || '').replace(/^\/+|\/+$/gu, '');
}

function scenePrimaryPageId(scene) {
  let entryId = String(scene?.id || '').trim();
  let directives = Array.isArray(scene?.directives) ? scene.directives : [];
  let setupNav = directives.find((directive) => (
    directive?.type === 'navigate' && directive?.timing?.phase === 'setup' && cleanRouteTarget(directive.target)
  ));
  if (setupNav) return cleanRouteTarget(setupNav.target);
  let projectId = cleanRouteTarget(scene?.projectId);
  if (projectId) return projectId;
  let navTargets = directives
    .filter((directive) => directive?.type === 'navigate')
    .map((directive) => cleanRouteTarget(directive.target))
    .filter(Boolean);
  let named = entryId
    ? navTargets.find((target) => target.split('/').at(-1) === entryId)
    : '';
  return named || navTargets[0] || '';
}

/** Build the durable portfolio-target -> scene-id map from semantic navigation directives. */
export function createCvShowSceneRouteMap(story) {
  let routes = new Map();
  let setupOwners = new Set();
  for (let scene of story?.scenes || []) {
    let entryId = String(scene?.id || '').trim();
    if (!entryId) continue;
    let primaryTarget = scenePrimaryPageId(scene);
    if (primaryTarget && (!routes.has(primaryTarget) || primaryTarget.split('/').at(-1) === entryId)) {
      routes.set(primaryTarget, entryId);
      setupOwners.add(primaryTarget);
    }
  }
  for (let scene of story?.scenes || []) {
    let entryId = String(scene?.id || '').trim();
    if (!entryId) continue;
    for (let directive of scene?.directives || []) {
      if (directive?.type !== 'navigate') continue;
      let targetId = cleanRouteTarget(directive.target);
      if (!targetId || setupOwners.has(targetId) || routes.has(targetId)) continue;
      routes.set(targetId, entryId);
    }
  }
  return routes;
}

/** Resolve a page or its explicit owning project to a semantic Show scene. */
export function resolveCvShowEntryForPortfolioRoute(story, routeId, { ownerProjectId = '' } = {}) {
  let routes = createCvShowSceneRouteMap(story);
  let candidates = [routeId, ownerProjectId]
    .map(cleanRouteTarget)
    .filter(Boolean);
  for (let candidate of candidates) {
    let entryId = routes.get(candidate);
    if (entryId) return entryId;
  }
  return '';
}

/**
 * Map each scene id to the portfolio page that owns its social preview.
 * A scene's setup navigation (or explicit projectId) wins over mid-speech flyover targets.
 */
export function createCvShowSectionPageMap(story) {
  let byScene = new Map();
  for (let scene of story?.scenes || []) {
    let entryId = String(scene?.id || '').trim();
    if (!entryId) continue;
    let primary = scenePrimaryPageId(scene);
    if (primary) byScene.set(entryId, primary);
  }
  return byScene;
}

/**
 * The portfolio page whose published social preview represents this segment.
 * Detail branches have no page of their own and inherit their scene's page.
 */
export function resolveCvShowSectionPageId(story, { entryId = '', detailId = '' } = {}) {
  const sceneId = detailId
    ? String(story?.branches?.[detailId]?.sceneId || entryId || '')
    : String(entryId || '');
  return sceneId ? createCvShowSectionPageMap(story).get(sceneId) || '' : '';
}

/**
 * Share URL for the segment a state is playing at.
 *
 * Static hosts choose social previews by PATH, so the section page path joins
 * the global time coordinate; without it every show link would preview the
 * page the viewer happened to open. Entry and detail ids still never enter the
 * URL — the path names a page, not a segment.
 *
 * `baseHref` is the app base published for every page (the document's own
 * <base> resolves to it at any depth), so the path is written against the
 * portfolio root rather than the directory the viewer is standing in.
 */
export function createCvShowSectionUrl(value, state, policy = {}) {
  const url = serializeCvShowRoute(value, state, policy);
  const pageId = policy.story ? resolveCvShowSectionPageId(policy.story, state || {}) : '';
  if (!pageId || !policy.baseHref) return url;
  const prefix = toUrl(policy.baseHref, url.href).pathname;
  const route = resolvePortfolioEntryRoute(pageId);
  url.pathname = route ? `${prefix}${route}/` : prefix;
  return url;
}
