import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { parseShowMdV1 } from 'symbiote-ui/chat/show-md-v1.js';

/**
 * Reads the ShowMD scene catalog (docs/showmd-format.md, section 0):
 *   `<locale>/<NNN-id>/main.show.md`      the scene; NNN orders the scenes of its locale
 *   `<locale>/<NNN-id>/details.show.md`   the scene's branch, optional
 * A folder whose name starts with `_`, or whose main file declares `draft: true`, is not built.
 * This module lists and parses the catalog. It builds no project.
 */

export const CV_SHOW_MAIN_FILE = 'main.show.md';
export const CV_SHOW_DETAILS_FILE = 'details.show.md';
const SCENE_DIR_RE = /^(\d{3})-([a-z0-9][a-z0-9-]*)$/u;

/**
 * @typedef {{ file: string, line: number, message: string }} CatalogError
 * @typedef {{
 *   locale: string,
 *   order: number,
 *   folder: string,
 *   id: string,
 *   mainFile: string,
 *   detailsFile: string | null,
 *   frontmatter: Record<string, string>,
 *   scene: any,
 *   detailsFrontmatter: Record<string, string> | null,
 *   details: any,
 * }} CatalogScene
 */

/**
 * @param {string} rootDir the catalog root (the folder that holds the locale folders)
 * @returns {{ scenes: CatalogScene[], skipped: string[], errors: CatalogError[] }}
 */
export function readShowCatalog(rootDir) {
  const scenes = [];
  const skipped = [];
  const errors = [];
  for (const locale of listDirs(rootDir)) {
    const localeDir = join(rootDir, locale);
    const seenOrders = new Map();
    for (const folder of listDirs(localeDir)) {
      const match = SCENE_DIR_RE.exec(folder);
      if (folder.startsWith('_') || !match) {
        skipped.push(join(locale, folder));
        continue;
      }
      const order = Number(match[1]);
      const folderDir = join(localeDir, folder);
      const mainFile = join(folderDir, CV_SHOW_MAIN_FILE);
      const label = join(locale, folder, CV_SHOW_MAIN_FILE);
      if (!existsSync(mainFile)) {
        errors.push({ file: label, line: 1, message: 'scene folder has no main.show.md' });
        continue;
      }
      const main = parseShowMdV1(readFileSync(mainFile, 'utf8'));
      if (main.frontmatter.draft === 'true') {
        skipped.push(join(locale, folder));
        continue;
      }
      for (const error of main.errors) errors.push({ file: label, line: error.line, message: error.message });
      if (!main.scene) continue;
      if (main.scene.id !== match[2]) {
        errors.push({
          file: label,
          line: main.scene.heading,
          message: `scene id "${main.scene.id}" does not match folder "${match[2]}"`,
        });
      }
      if (seenOrders.has(order)) {
        errors.push({ file: label, line: 1, message: `order ${order} is also used by ${seenOrders.get(order)}` });
        continue;
      }
      seenOrders.set(order, folder);

      const detailsFile = join(folderDir, CV_SHOW_DETAILS_FILE);
      let details = null;
      let detailsPath = null;
      if (existsSync(detailsFile)) {
        detailsPath = join(locale, folder, CV_SHOW_DETAILS_FILE);
        details = parseShowMdV1(readFileSync(detailsFile, 'utf8'));
        for (const error of details.errors) errors.push({ file: detailsPath, line: error.line, message: error.message });
      }
      scenes.push({
        locale,
        order,
        folder,
        id: main.scene?.id ?? match[2],
        mainFile: label,
        detailsFile: detailsPath,
        frontmatter: main.frontmatter,
        scene: main.scene,
        detailsFrontmatter: details?.frontmatter ?? null,
        details: details?.scene ?? null,
      });
    }
  }
  scenes.sort((a, b) => a.locale.localeCompare(b.locale) || a.order - b.order);
  return { scenes, skipped, errors };
}

function listDirs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => statSync(join(dir, name)).isDirectory()).sort();
}
