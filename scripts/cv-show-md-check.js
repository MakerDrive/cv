import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SHOW_MEDIA_MODES } from 'symbiote-ui/chat/show-runtime';

import { CvShowMdError, parseCvShowMd } from '../src/static-pages/js/show-md/cvShowMdFormat.js';
import {
  classifyCvShowTarget,
  loadCvShowTargetRegistry,
  localeFromLang,
  readSceneLang,
} from './cv-show-md-check-registry.js';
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
 * Reads the `showmd:` declaration from frontmatter. Absent declaration means the legacy format.
 * @param {string} text
 * @returns {Record<string, string>}
 */
export function readShowMdFrontmatter(text) {
  const lines = String(text || '').replace(/\r\n/gu, '\n').split('\n');
  const meta = {};
  if (lines[0]?.trim() !== '---') return meta;
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (line === '---') break;
    const match = /^([a-zA-Z0-9_-]+):\s*(.*)$/u.exec(line);
    if (match) meta[match[1]] = match[2].trim();
  }
  return meta;
}

/**
 * Checks one `.show.md` source. Dispatches to the v1 rules when frontmatter declares `showmd: v1`, otherwise
 * to the legacy rules that reuse cvShowMdFormat.js as the single owner of the legacy grammar.
 * @param {string} text
 * @param {{ file: string, registry: ReturnType<typeof loadCvShowTargetRegistry> }} options `file` is absolute
 * @returns {CvShowMdCheckResult}
 */
export function checkShowMdSource(text, { file, registry }) {
  const declared = readShowMdFrontmatter(text).showmd;
  if (declared === undefined) return checkLegacySource(text, { file, registry });
  if (declared === 'v1') return checkShowMdV1(text, { file, registry });
  return {
    errors: [{ file, line: 1, message: `unsupported showmd version "${declared}" (expected v1)` }],
    scenes: 0,
    cues: 0,
  };
}

function checkLegacySource(text, { file, registry }) {
  let parsed;
  try {
    parsed = parseCvShowMd(text);
  } catch (error) {
    if (!(error instanceof CvShowMdError)) throw error;
    const message = error.message.replace(/ \(line \d+\)$/u, '');
    return { errors: [{ file, line: error.line || 1, message }], scenes: 0, cues: 0 };
  }
  const errors = [];
  const fail = (line, message) => errors.push({ file, line, message });
  const lang = readSceneLang(text);
  const locale = localeFromLang(lang);
  if (!locale) {
    fail(1, `scene lang "${lang}" has no portfolio text (expected ru, en or es)`);
    return { errors, scenes: parsed.scenes.length, cues: 0 };
  }
  const lines = String(text).replace(/\r\n/gu, '\n').split('\n');
  const cueLines = [];
  const assetLines = { audio: 0, align: 0 };
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (line.startsWith('@audio ')) assetLines.audio = index + 1;
    else if (line.startsWith('@align ')) assetLines.align = index + 1;
    else if (line.startsWith('@')) cueLines.push(index + 1);
  });

  const cues = parsed.scenes.flatMap((scene) => scene.cues.map((cue) => ({ scene, cue })));
  if (cues.length !== cueLines.length) {
    fail(1, `internal: ${cues.length} parsed cues but ${cueLines.length} cue lines`);
    return { errors, scenes: parsed.scenes.length, cues: cues.length };
  }
  cues.forEach(({ scene, cue }, index) => {
    const line = cueLines[index];
    const directive = cue.directive;
    const targetId = directive.type === 'media' ? directive.mediaId : directive.targetId;
    const verdict = classifyCvShowTarget(targetId, registry, locale);
    if (!verdict.ok) fail(line, verdict.message);
    if (directive.type === 'media' && !SHOW_MEDIA_MODES.includes(directive.mode)) {
      fail(line, `unknown media mode "${directive.mode}"`);
    }
    if (cue.at.anchor === 'speech') {
      const found = countOccurrences(normalizeSpace(scene.speech), normalizeSpace(cue.at.quote));
      if (found < cue.at.occurrence) fail(line, `anchor quote not found in narration: "${cue.at.quote}"`);
    }
    const speech = normalizeSpace(scene.speech);
    if (directive.quote !== undefined && !speech.includes(normalizeSpace(directive.quote))) {
      fail(line, `marker quote not found in narration: "${directive.quote}"`);
    }
  });
  for (const scene of parsed.scenes) {
    checkAsset(scene.audioUrl, assetLines.audio, file, fail, '@audio');
    checkAsset(scene.alignUrl, assetLines.align, file, fail, '@align');
  }
  return { errors, scenes: parsed.scenes.length, cues: cues.length };
}

function checkAsset(path, line, file, fail, name) {
  if (!path) return;
  if (!existsSync(resolve(dirname(file), path))) fail(line || 1, `${name} file not found: ${path}`);
}

function normalizeSpace(value) {
  return String(value || '').replace(/\s+/gu, ' ').trim();
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const index = haystack.indexOf(needle, from);
    if (index < 0) return count;
    count += 1;
    from = index + needle.length;
  }
}

/**
 * Runs the check over the given files (default: the 30 CV scenes) and writes a `file:line` report.
 * @param {{ files?: string[], out: { write: (text: string) => unknown } }} options
 * @returns {number} process exit code: 0 when clean, 1 otherwise
 */
export function runCvShowMdCheck({ files = [], out }) {
  const targets = files.length
    ? files.map((file) => resolve(file))
    : readdirSync(CV_SHOW_MD_DEFAULT_DIR)
      .filter((name) => name.endsWith('.show.md'))
      .sort()
      .map((name) => join(CV_SHOW_MD_DEFAULT_DIR, name));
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
