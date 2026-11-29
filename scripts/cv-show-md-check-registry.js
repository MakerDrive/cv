import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { parsePortfolioArticleBlocks } from '../src/static-pages/data/portfolioArticleMedia.js';
import { PORTFOLIO_MEDIA_CATALOG } from '../src/static-pages/data/portfolioMediaCatalog.js';

const LOCALES = Object.freeze(['ru', 'en', 'es']);

/** Returns the `lang` value from a scene's frontmatter, or '' when absent. */
export function readSceneLang(text) {
  const lines = String(text || '').replace(/\r\n/gu, '\n').split('\n');
  if (lines[0]?.trim() !== '---') return '';
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (line === '---') break;
    const match = /^lang:\s*(.*)$/u.exec(line);
    if (match) return match[1].trim();
  }
  return '';
}

/**
 * Maps a scene `lang` (e.g. `ru-RU`) to the registry locale (`ru`). Returns null when the language has no
 * portfolio text, so the scene cannot be resolved and must be reported.
 */
export function localeFromLang(lang) {
  const code = String(lang || '').split('-')[0].toLowerCase();
  return LOCALES.includes(code) ? code : null;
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
const CHAT_ACTIONS_RE = new RegExp(`^chat\\.actions\\.${SLUG}$`, 'u');
const CHAT_ACTION_RE = new RegExp(`^chat\\.action\\.${SLUG}\\.${SLUG}$`, 'u');
const PORTFOLIO_MAP_RE = /^portfolio\.map\.[a-z0-9][a-z0-9.-]*$/u;

/**
 * Builds the target registry from the CV sources the runtime itself reads: project directories with their
 * article block markers (portfolioArticleMedia.js) and the media catalog (portfolioMediaCatalog.js).
 * @param {{ projectsRoot: string }} options
 */
export function loadCvShowTargetRegistry({ projectsRoot }) {
  const slugs = readdirSync(projectsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  /** @type {Map<string, Set<string>>} locale -> slugs whose `${locale}.md` exists */
  const projects = new Map(LOCALES.map((locale) => [locale, new Set()]));
  for (const slug of slugs) {
    for (const locale of LOCALES) {
      if (existsSync(join(projectsRoot, slug, `${locale}.md`))) projects.get(locale).add(slug);
    }
  }
  /** @type {Map<string, Map<string, number>>} key `${slug}.${block}` -> locale -> occurrences */
  const articleBlocks = new Map();
  for (const slug of slugs) {
    for (const locale of LOCALES) {
      const file = join(projectsRoot, slug, `${locale}.md`);
      if (!existsSync(file)) continue;
      const blocks = parsePortfolioArticleBlocks(readFileSync(file, 'utf8'));
      const ids = blocks.map((block) => block.id).filter(Boolean);
      for (const id of ids) {
        const key = `${slug}.${id}`;
        const perLocale = articleBlocks.get(key) || new Map();
        perLocale.set(locale, (perLocale.get(locale) || 0) + 1);
        articleBlocks.set(key, perLocale);
      }
    }
  }
  const mediaCounts = new Map();
  for (const media of PORTFOLIO_MEDIA_CATALOG) {
    mediaCounts.set(media.id, (mediaCounts.get(media.id) || 0) + 1);
  }
  const mediaIds = new Set(mediaCounts.keys());
  const duplicateMediaIds = [...mediaCounts].filter(([, count]) => count > 1).map(([id]) => id);
  return Object.freeze({ projects, articleBlocks, mediaIds, duplicateMediaIds });
}

/**
 * Classifies one target id against the registry.
 * Returns `{ ok: true, kind }` or `{ ok: false, message }`. `chat.*` ids are grammar-checked only: their DOM
 * presence is a runtime fact and cannot be proven statically.
 * Article blocks and projects are resolved in the scene's locale only: each locale may be a different show.
 * @param {string} targetId
 * @param {ReturnType<typeof loadCvShowTargetRegistry>} registry
 * @param {string} locale one of LOCALES, from the scene's `lang`
 * @returns {{ ok: true, kind: string } | { ok: false, message: string }}
 */
export function classifyCvShowTarget(targetId, registry, locale) {
  const id = String(targetId || '');
  if (!id) return { ok: false, message: 'empty target' };
  if (id.startsWith('media/')) {
    return registry.mediaIds.has(id)
      ? { ok: true, kind: 'media' }
      : { ok: false, message: `unknown media target "${id}"` };
  }
  if (CV_SHOW_FIXED_TARGET_IDS.includes(id)) return { ok: true, kind: 'fixed' };
  const article = ARTICLE_TARGET_RE.exec(id);
  if (article) {
    const count = registry.articleBlocks.get(`${article[1]}.${article[2]}`)?.get(locale);
    if (!count) return { ok: false, message: `unknown article block "${id}" in ${locale}` };
    if (count > 1) return { ok: false, message: `ambiguous article block "${id}" in ${locale}` };
    return { ok: true, kind: 'article' };
  }
  const projectsOfLocale = registry.projects.get(locale);
  const link = PROJECT_LINK_RE.exec(id);
  if (link) {
    return projectsOfLocale.has(link[1])
      ? { ok: true, kind: 'project-link' }
      : { ok: false, message: `unknown project "${link[1]}" in "${id}" for ${locale}` };
  }
  const project = PROJECT_CARD_RE.exec(id) || PROJECT_PREVIEW_RE.exec(id) || PROJECT_TARGET_RE.exec(id);
  if (project) {
    return projectsOfLocale.has(project[1])
      ? { ok: true, kind: 'project' }
      : { ok: false, message: `unknown project "${project[1]}" in "${id}" for ${locale}` };
  }
  if (CHAT_ACTIONS_RE.test(id) || CHAT_ACTION_RE.test(id)) return { ok: true, kind: 'chat' };
  if (PORTFOLIO_MAP_RE.test(id)) return { ok: true, kind: 'portfolio-map' };
  return { ok: false, message: `unknown target "${id}"` };
}
