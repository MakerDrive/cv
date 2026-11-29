import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadCvShowTargetRegistry } from './cv-show-md-check-registry.js';
import { checkShowMdV1 } from './cv-show-md-check-v1.js';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
export const CV_SHOW_MD_DEFAULT_DIR = join(REPO_ROOT, 'src/static-pages/copy-cv-show-md');
const PROJECTS_ROOT = join(REPO_ROOT, 'src/static-pages/copy-content/projects');
const MEDIA_CATALOG_FILE = join(REPO_ROOT, 'src/static-pages/data/portfolioMediaCatalog.js');

/**
 * @typedef {{ file: string, line: number, message: string }} CvShowMdCheckError
 * @typedef {{ errors: CvShowMdCheckError[], scenes: number, cues: number }} CvShowMdCheckResult
 */

/**
 * Checks one `.show.md` scene. Every scene declares `showmd: v1`; the legacy format is not supported.
 * @param {string} text
 * @param {{ file: string, registry: ReturnType<typeof loadCvShowTargetRegistry> }} options `file` is absolute
 * @returns {CvShowMdCheckResult}
 */
export function checkShowMdSource(text, { file, registry }) {
  return checkShowMdV1(text, { file, registry });
}

/**
 * Every `.show.md` under the catalog root, in path order (locale, NNN folder, main before details).
 * @param {string} root
 * @returns {string[]}
 */
export function listCvShowMdFiles(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith('.show.md'))
    .sort((a, b) => a.replace('details.show.md', '~').localeCompare(b.replace('details.show.md', '~')))
    .map((name) => join(root, name));
}

/**
 * Runs the check over the given files (default: every scene of the catalog) and writes a `file:line` report.
 * @param {{ files?: string[], out: { write: (text: string) => unknown } }} options
 * @returns {number} process exit code: 0 when clean, 1 otherwise
 */
export function runCvShowMdCheck({ files = [], out }) {
  const targets = files.length ? files.map((file) => resolve(file)) : listCvShowMdFiles(CV_SHOW_MD_DEFAULT_DIR);
  if (!targets.length) {
    out.write('cv-show:check: no .show.md files to check\n');
    return 1;
  }
  const registry = loadCvShowTargetRegistry({ projectsRoot: PROJECTS_ROOT });
  const errors = registry.duplicateMediaIds.map((id) => ({
    file: MEDIA_CATALOG_FILE,
    line: 1,
    message: `duplicate media catalog id "${id}"`,
  }));
  let scenes = 0;
  let cues = 0;
  for (const file of targets) {
    if (!existsSync(file)) {
      errors.push({ file, line: 1, message: 'file not found' });
      continue;
    }
    const result = checkShowMdSource(readFileSync(file, 'utf8'), { file, registry });
    scenes += result.scenes;
    cues += result.cues;
    errors.push(...result.errors);
  }
  for (const error of errors) {
    out.write(`${relative(REPO_ROOT, error.file)}:${error.line}: ${error.message}\n`);
  }
  const status = errors.length ? 'FAILED' : 'OK';
  out.write(
    `cv-show:check ${status}: ${targets.length} files, ${scenes} scenes, ${cues} cues, `
      + `${errors.length} errors\n`,
  );
  return errors.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = runCvShowMdCheck({
    files: process.argv.slice(2),
    out: process.stdout,
  });
}
