import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { localeFromLang as roblaLocaleFromLang, readShowMdFrontmatter } from 'robla';

import { parsePortfolioArticleBlocks } from '../src/static-pages/data/portfolioArticleMedia.js';
import { PORTFOLIO_MEDIA_CATALOG } from '../src/static-pages/data/portfolioMediaCatalog.js';

const LOCALES = Object.freeze(['ru', 'en', 'es']);
const DIRECTION_INDEX_ID = 'directions/index';

export function readSceneLang(text) {
  return readShowMdFrontmatter(text).frontmatter.lang || '';
}

export function localeFromLang(lang) {
  return roblaLocaleFromLang(lang, LOCALES);
}

/**
 * Ids the tour-player resolves by literal value (tour-player/index.js resolveTargetElement and
 * targetResolution.js resolveCvShowSemanticTarget). They are not exported as a list, so the checker mirrors
 * them; test/unit/cvShowMdCheck.test.js asserts each literal is still present in the resolver sources.
 */
export const CV_SHOW_FIXED_TARGET_IDS = Object.freeze([
  'profile.experience',
  'profile.experience.15-plus',
  'profile.contacts',
  'profile/photo',
  'projects/index',
  'project-preview.grid',
  'portfolio.show-stage',
  'portfolio/header',
  'portfolio/workspace',
  'portfolio/viewer',
]);

export const CV_SHOW_PROJECT_LINK_KINDS = Object.freeze(['github', 'demo']);

const SLUG = '[a-z0-9][a-z0-9-]*';
const ARTICLE_TARGET_RE = new RegExp(`^article\\.(${SLUG})\\.(${SLUG})$`, 'u');
const PROJECT_LINK_RE = new RegExp(`^project-link\\.(${SLUG})\\.(github|demo)$`, 'u');
const PROJECT_CARD_RE = new RegExp(`^project-card\\.(${SLUG})$`, 'u');
const PROJECT_PREVIEW_RE = new RegExp(`^project-preview\\.(${SLUG})$`, 'u');
const PROJECT_TARGET_RE = new RegExp(`^projects/(${SLUG})$`, 'u');
const DIRECTION_TARGET_RE = new RegExp(`^directions/(${SLUG})$`, 'u');
const CHAT_ACTIONS_RE = new RegExp(`^chat\\.actions\\.${SLUG}$`, 'u');
const CHAT_ACTION_RE = new RegExp(`^chat\\.action\\.${SLUG}\\.${SLUG}$`, 'u');
const PORTFOLIO_MAP_RE = /^portfolio\.map\.[a-z0-9][a-z0-9.-]*$/u;

const MEDIA_OWNER_PAGE = new Map(
  PORTFOLIO_MEDIA_CATALOG
    .filter((item) => item?.id && Array.isArray(item.targetIds) && item.targetIds[0])
    .map((item) => [item.id, item.targetIds[0]]),
);

function indexArticleBlocks(rootDir, slugs, articleBlocks) {
  for (let slug of slugs) {
    for (let locale of LOCALES) {
      let file = join(rootDir, slug, `${locale}.md`);
      if (!existsSync(file)) continue;
      let blocks = parsePortfolioArticleBlocks(readFileSync(file, 'utf8'));
      for (let block of blocks) {
        if (!block.id) continue;
        let key = `${slug}.${block.id}`;
        let perLocale = articleBlocks.get(key) || new Map();
        perLocale.set(locale, (perLocale.get(locale) || 0) + 1);
        articleBlocks.set(key, perLocale);
      }
    }
  }
}

/**
 * Builds the target registry from project and direction directories with their
 * article block markers (portfolioArticleMedia.js) and the media catalog (portfolioMediaCatalog.js).
 * @param {{ projectsRoot: string, directionsRoot?: string }} options
 */
export function loadCvShowTargetRegistry({
  projectsRoot,
  directionsRoot = join(projectsRoot, '..', 'directions'),
}) {
  let projectSlugs = readdirSync(projectsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  let projects = new Map(LOCALES.map((locale) => [locale, new Set()]));
  for (let slug of projectSlugs) {
    for (let locale of LOCALES) {
      if (existsSync(join(projectsRoot, slug, `${locale}.md`))) projects.get(locale).add(slug);
    }
  }

  let directionSlugs = existsSync(directionsRoot)
    ? readdirSync(directionsRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name !== 'overview')
        .map((entry) => entry.name)
    : [];
  let directions = new Map(LOCALES.map((locale) => [locale, new Set()]));
  for (let slug of directionSlugs) {
    for (let locale of LOCALES) {
      if (existsSync(join(directionsRoot, slug, `${locale}.md`))) directions.get(locale).add(slug);
    }
  }

  let articleBlocks = new Map();
  indexArticleBlocks(projectsRoot, projectSlugs, articleBlocks);
  if (existsSync(directionsRoot)) {
    indexArticleBlocks(directionsRoot, directionSlugs, articleBlocks);
  }

  let mediaCounts = new Map();
  for (let media of PORTFOLIO_MEDIA_CATALOG) {
    mediaCounts.set(media.id, (mediaCounts.get(media.id) || 0) + 1);
  }
  let mediaIds = new Set(mediaCounts.keys());
  let duplicateMediaIds = [...mediaCounts].filter(([, count]) => count > 1).map(([id]) => id);
  return Object.freeze({
    projects,
    directions,
    directionSlugs: new Set(directionSlugs),
    articleBlocks,
    mediaIds,
    duplicateMediaIds,
  });
}

/**
 * Maps a ShowMD target to its owning portfolio page route (`projects/<slug>` or `directions/<slug>`),
 * or null when the target is page-independent.
 * @param {string} targetId
 * @param {ReturnType<typeof loadCvShowTargetRegistry>} [registry]
 * @returns {string | null}
 */
export function resolveCvShowTargetPage(targetId, registry) {
  let id = String(targetId || '');
  let project = PROJECT_TARGET_RE.exec(id);
  if (project) return `projects/${project[1]}`;
  let direction = DIRECTION_TARGET_RE.exec(id);
  if (direction && direction[1] !== 'index') return `directions/${direction[1]}`;
  let article = ARTICLE_TARGET_RE.exec(id);
  if (article) {
    return registry?.directionSlugs?.has(article[1])
      ? `directions/${article[1]}`
      : `projects/${article[1]}`;
  }
  if (id.startsWith('media/')) {
    if (MEDIA_OWNER_PAGE.has(id)) return MEDIA_OWNER_PAGE.get(id);
    let mediaMatch = /^media\/([a-z0-9][a-z0-9-]*)\//u.exec(id);
    if (mediaMatch) return `projects/${mediaMatch[1]}`;
  }
  return null;
}

/**
 * Classifies one target id against the registry.
 * @param {string} targetId
 * @param {ReturnType<typeof loadCvShowTargetRegistry>} registry
 * @param {string} locale
 * @returns {{ ok: true, kind: string } | { ok: false, message: string }}
 */
export function classifyCvShowTarget(targetId, registry, locale) {
  let id = String(targetId || '');
  if (!id) return { ok: false, message: 'empty target' };
  if (id.startsWith('media/')) {
    return registry.mediaIds.has(id)
      ? { ok: true, kind: 'media' }
      : { ok: false, message: `unknown media target "${id}"` };
  }
  if (CV_SHOW_FIXED_TARGET_IDS.includes(id)) return { ok: true, kind: 'fixed' };
  if (id === DIRECTION_INDEX_ID) return { ok: true, kind: 'direction' };
  let article = ARTICLE_TARGET_RE.exec(id);
  if (article) {
    let count = registry.articleBlocks.get(`${article[1]}.${article[2]}`)?.get(locale);
    if (!count) return { ok: false, message: `unknown article block "${id}" in ${locale}` };
    if (count > 1) return { ok: false, message: `ambiguous article block "${id}" in ${locale}` };
    return { ok: true, kind: 'article' };
  }
  let direction = DIRECTION_TARGET_RE.exec(id);
  if (direction) {
    let directionsOfLocale = registry.directions?.get(locale);
    return directionsOfLocale?.has(direction[1])
      ? { ok: true, kind: 'direction' }
      : { ok: false, message: `unknown direction "${direction[1]}" in "${id}" for ${locale}` };
  }
  let projectsOfLocale = registry.projects.get(locale);
  let link = PROJECT_LINK_RE.exec(id);
  if (link) {
    return projectsOfLocale.has(link[1])
      ? { ok: true, kind: 'project-link' }
      : { ok: false, message: `unknown project "${link[1]}" in "${id}" for ${locale}` };
  }
  let project = PROJECT_CARD_RE.exec(id) || PROJECT_PREVIEW_RE.exec(id) || PROJECT_TARGET_RE.exec(id);
  if (project) {
    return projectsOfLocale.has(project[1])
      ? { ok: true, kind: 'project' }
      : { ok: false, message: `unknown project "${project[1]}" in "${id}" for ${locale}` };
  }
  if (CHAT_ACTIONS_RE.test(id) || CHAT_ACTION_RE.test(id)) return { ok: true, kind: 'chat' };
  if (PORTFOLIO_MAP_RE.test(id)) return { ok: true, kind: 'portfolio-map' };
  return { ok: false, message: `unknown target "${id}"` };
}
