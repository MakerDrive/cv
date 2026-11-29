/**
 * Pure decision helpers for CV Show panel reveal logic.
 *
 * The show action adapter decides whether a narrated action must reveal a
 * layout panel before acting on its content. On the responsive (drawer)
 * workspace the primary panel is always the visible host surface: an
 * article/profile target that lives in the primary must never open a drawer,
 * otherwise the tour would force the map (the end drawer) over the
 * description it is narrating. Drawer panels (tree at `start`, graph/theme at
 * `end`) are revealed only when they are actually closed, and the desktop
 * state follows the visible/collapsed panel state.
 *
 * Node-safe and free of DOM dependencies.
 */

/** The route whose navigation opens the project map; `portfolio.map.*` targets are nodes of that map. */
export const CV_SHOW_MAP_ROUTE = 'projects/index';

/**
 * A cue of the closing scene. Its affordances (project previews, the chat action card and its pointer) may be
 * absent on the page the finale ends on; the persistent chat actions stay available, so a finale cue whose target
 * is not mounted is skipped rather than retried.
 * @param {unknown} id a directive id (`finale.04`) or a cell id (`cv-show:cue:finale.04:scroll`)
 */
export function isCvShowFinaleCue(id) {
  return /^(?:cv-show:cue:)?finale\./u.test(String(id || ''));
}

/** The finale project-preview focus; when the card is absent it frames the visible article surface instead. */
export const CV_SHOW_FINALE_PREVIEW_TARGET = 'project-preview.symbiote-workspace';

/**
 * Graph-targeted action class, decided by the cue target (cue ids are compiled from ShowMD order and carry no
 * meaning): navigation to the map route or a `portfolio.map.*` node.
 * @param {unknown} target
 */
export function isCvShowMapTarget(target) {
  const value = String(target || '');
  return value === CV_SHOW_MAP_ROUTE || value.startsWith('portfolio.map.');
}

/**
 * @param {{
 *   mobile?: boolean,
 *   mobileDock?: string,
 *   collapsed?: boolean,
 *   drawerStartOpen?: boolean,
 *   drawerEndOpen?: boolean,
 *   activeStartPanelId?: string,
 *   activeEndPanelId?: string,
 *   panelId?: string,
 *   visible?: boolean,
 * }} [state]
 */
export function resolveCvShowPanelRevealState(state = {}) {
  const mobile = Boolean(state.mobile);
  const mobileDock = String(state.mobileDock || '');
  const panelId = String(state.panelId || '');
  const drawerDock = mobileDock === 'start' || mobileDock === 'end' ? mobileDock : '';
  const primarySurface = mobile && !drawerDock;

  if (primarySurface) {
    // The primary surface is the always-visible host of the narrated content.
    return Object.freeze({ dock: '', open: true, primary: true });
  }

  if (mobile) {
    const dock = drawerDock || 'end';
    const drawerOpen = dock === 'start'
      ? Boolean(state.drawerStartOpen)
      : Boolean(state.drawerEndOpen);
    const activeDrawerId = dock === 'start'
      ? String(state.activeStartPanelId || '')
      : String(state.activeEndPanelId || '');
    return Object.freeze({
      dock,
      open: Boolean(drawerOpen) && (!activeDrawerId || activeDrawerId === panelId),
      primary: false,
    });
  }

  return Object.freeze({
    dock: drawerDock || 'end',
    open: Boolean(state.visible !== false) && state.collapsed !== true,
    primary: false,
  });
}

/**
 * Decides whether a graph-targeted show action should be satisfied silently
 * because the map is proven hidden. The map is autonomous: a hidden map must
 * never be force-opened by tour actions, so such cues defer (no drawer open,
 * success receipt, narration unaffected). A visible map that fails to resolve
 * its exact target must NOT defer: the action then reports an honest
 * invalid-target instead of falsely succeeding.
 *
 * @param {{
 *   panelType?: string,
 *   open?: boolean,
 *   actionId?: string,
 *   target?: string,
 * }} [state]
 */
export function shouldDeferMapAction(state = {}) {
  const panelIsGraph = state.panelType === 'portfolio-graph';
  return panelIsGraph && !state.open && isCvShowMapTarget(state.target);
}
