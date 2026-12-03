import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  DEFAULT_RHYTHM_RULES,
  analyzeTourRhythm,
  formatRhythmReport,
} from 'robla';

import {
  parsePortfolioArticleBlocks,
  PORTFOLIO_ARTICLE_MEDIA_PLACEMENTS,
} from '../src/static-pages/data/portfolioArticleMedia.js';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
export const CV_SHOW_RHYTHM_CATALOG = join(REPO_ROOT, 'src/static-pages/copy-cv-show-md');
export const CV_SHOW_RHYTHM_PROJECTS = join(REPO_ROOT, 'src/static-pages/copy-content/projects');
export const CV_SHOW_RHYTHM_DIRECTIONS = join(REPO_ROOT, 'src/static-pages/copy-content/directions');
export const CV_SHOW_RHYTHM_RULES = DEFAULT_RHYTHM_RULES;

function readBlocks(roots, slug, locale, cache) {
  let key = `${slug}/${locale}`;
  if (!cache.has(key)) {
    let found = [];
    for (let root of roots) {
      let file = join(root, slug, `${locale}.md`);
      if (!existsSync(file)) continue;
      found = parsePortfolioArticleBlocks(readFileSync(file, 'utf8')).filter(({ id }) => id);
      break;
    }
    cache.set(key, found);
  }
  return cache.get(key);
}

/**
 * Runs the `robla` rhythm analyzer over the CV Show catalog with CV's project/direction article-block index.
 * @param {{
 *   root?: string,
 *   projectsRoot?: string,
 *   directionsRoot?: string,
 *   locale?: string,
 *   defaultSpeechWait?: 'explicit' | 'all',
 * }} [options]
 */
export function analyzeCvShowRhythm({
  root = CV_SHOW_RHYTHM_CATALOG,
  projectsRoot = CV_SHOW_RHYTHM_PROJECTS,
  directionsRoot = CV_SHOW_RHYTHM_DIRECTIONS,
  locale = 'ru',
  defaultSpeechWait = 'explicit',
} = {}) {
  let cache = new Map();
  let roots = [projectsRoot, directionsRoot];
  let resolveBlockPosition = (target, sceneLocale) => {
    let slug = '';
    let block = '';
    let article = /^article\.([a-z0-9-]+)\.([a-z0-9-]+)$/u.exec(target);
    if (article) {
      slug = article[1];
      block = article[2];
    } else {
      let media = /^media\/([a-z0-9-]+)\//u.exec(target);
      if (media) {
        slug = media[1];
        block = PORTFOLIO_ARTICLE_MEDIA_PLACEMENTS[slug]?.[target] || '';
      }
    }
    if (!slug || !block) return null;
    let blocks = readBlocks(roots, slug, sceneLocale, cache);
    let index = blocks.findIndex((item) => item.id === block);
    if (index < 0) return null;
    return {
      page: slug,
      block,
      index,
      text: blocks[index].markdown,
    };
  };
  return analyzeTourRhythm({
    root,
    locale,
    defaultSpeechWait,
    rules: CV_SHOW_RHYTHM_RULES,
    resolveBlockPosition,
  });
}

export function formatCvShowRhythm(report) {
  return formatRhythmReport(report);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  let report = analyzeCvShowRhythm();
  process.stdout.write(
    process.argv.includes('--json')
      ? `${JSON.stringify(report, null, 2)}\n`
      : formatCvShowRhythm(report),
  );
}
