// Builds the public CV Show audio release: reads a release whose clips are in any format
// ffmpeg reads (MP3, WAV, Opus...), encodes every clip to the Opus delivery profile,
// keeps the aligned sequences, writes the new release and points the site and the ShowMD
// scenes (`@audio` / `@align`) at it.
//
//   node scripts/cv-show-web-audio-build.js <source-release-dir> [--ffmpeg <path>]
import { execFile as execFileCallback } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { canonicalize } from 'symbiote-workspace/schema/canonical-json.js';

import {
  CV_SHOW_WEB_AUDIO_PROFILE,
  createCvShowWebAudioRevision,
  verifyCvShowWebAudio,
} from './verify-cv-show-web-audio.js';

const execFile = promisify(execFileCallback);
const REPOSITORY_ROOT = fileURLToPath(new URL('../', import.meta.url));
const COPY_ROOT = path.join(REPOSITORY_ROOT, 'src/static-pages/copy-cv-show-audio');
const DATA_ROOT = path.join(REPOSITORY_ROOT, 'src/static-pages/data');
const LOCALE_SELECTORS = Object.freeze({
  ru: Object.freeze({ file: 'cvShowWebAudioRelease.js', name: 'CV_SHOW_WEB_AUDIO_RELEASE' }),
  es: Object.freeze({ file: 'cvShowWebAudioReleaseEs.js', name: 'CV_SHOW_WEB_AUDIO_RELEASE_ES' }),
  en: Object.freeze({ file: 'cvShowWebAudioReleaseEn.js', name: 'CV_SHOW_WEB_AUDIO_RELEASE_EN' }),
});
const SHOW_MD_ROOT = path.join(REPOSITORY_ROOT, 'src/static-pages/copy-cv-show-md');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const canonicalBytes = (value) => Buffer.from(`${canonicalize(value)}\n`, 'utf8');

function opusArguments(input, output) {
  return [
    '-hide_banner', '-loglevel', 'error', '-nostdin',
    '-i', input,
    '-map', '0:a:0', '-vn', '-sn', '-dn',
    '-map_metadata', '-1', '-map_chapters', '-1',
    '-ac', String(CV_SHOW_WEB_AUDIO_PROFILE.channels),
    '-ar', String(CV_SHOW_WEB_AUDIO_PROFILE.sampleRate),
    '-c:a', 'libopus', '-application', 'voip',
    '-b:a', String(CV_SHOW_WEB_AUDIO_PROFILE.targetBitrate),
    '-vbr', 'on', '-compression_level', '10', '-frame_duration', '20',
    '-fflags', '+bitexact', '-flags:a', '+bitexact',
    '-f', 'ogg', '-y', output,
  ];
}

const SHOW_MD_LINK_RE = /(@(?:audio|align)\s+)(\S*copy-cv-show-audio\/)(\S+)/gu;

/**
 * Points every `@audio` / `@align` link of one locale's ShowMD scenes at the clip of the new release.
 * A link is matched by the clip's ordered name (`01-short-overview`), not by its path, so the
 * source may sit anywhere. Nothing is written unless every link resolves.
 */
async function relinkShowMd(clips, relativeRoot, showMdRoot) {
  let byStem = new Map(clips.map((clip) => [clip.stem, clip]));
  let pending = [];
  let links = 0;
  for (let entry of await fs.readdir(showMdRoot, { recursive: true })) {
    if (!entry.endsWith('.show.md')) continue;
    let file = path.join(showMdRoot, entry);
    let text = await fs.readFile(file, 'utf8');
    let next = text.replace(SHOW_MD_LINK_RE, (match, command, prefix, link) => {
      let basename = path.posix.basename(link);
      let stem = basename.replace(/-[a-f0-9]{12}\.opus$/u, '').replace(/\.json$/u, '');
      let clip = byStem.get(stem);
      if (!clip) throw new Error(`ShowMD link ${link} in ${entry} has no clip in the new release.`);
      links += 1;
      let target = command.trim() === '@audio' ? clip.deliveryFile : clip.alignedSequenceFile;
      return `${command}${prefix}${relativeRoot}/${target}`;
    });
    if (next !== text) pending.push([file, next]);
  }
  for (let [file, next] of pending) await fs.writeFile(file, next);
  return { files: pending.length, links };
}

function readArguments(argv) {
  let source = null;
  let ffmpeg = process.env.FFMPEG || 'ffmpeg';
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--ffmpeg') ffmpeg = argv[++index];
    else source = argv[index];
  }
  if (!source) throw new Error('Pass the source release directory.');
  return { source: path.resolve(source), ffmpeg };
}

export async function buildCvShowWebAudio({ source, ffmpeg = 'ffmpeg' }) {
  let sourceManifest = JSON.parse(await fs.readFile(path.join(source, 'manifest.json'), 'utf8'));
  let selectorTarget = LOCALE_SELECTORS[sourceManifest.locale];
  if (!selectorTarget) {
    throw new Error(`No Show selector for locale "${sourceManifest.locale}". Supported: ${
      Object.keys(LOCALE_SELECTORS).join(', ')}`);
  }
  let work = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-show-web-audio-'));
  try {
    let files = [];
    let clips = [];
    for (let clip of sourceManifest.clips) {
      let output = path.join(work, `${clip.index}.opus`);
      await execFile(ffmpeg, opusArguments(path.join(source, clip.deliveryFile), output));
      let bytes = await fs.readFile(output);
      let deliverySha256 = sha256(bytes);
      let stem = path.posix.basename(clip.alignedSequenceFile, '.json');
      let deliveryFile = `clips/${stem}-${deliverySha256.slice(0, 12)}${CV_SHOW_WEB_AUDIO_PROFILE.extension}`;
      files.push([deliveryFile, bytes]);
      files.push([clip.alignedSequenceFile, await fs.readFile(path.join(source, clip.alignedSequenceFile))]);
      clips.push({ ...clip, deliveryFile, deliverySha256, deliveryBytes: bytes.byteLength });
    }
    let { releaseId: _releaseId, revision: _revision, ...rest } = sourceManifest;
    let projection = { ...rest, profile: CV_SHOW_WEB_AUDIO_PROFILE, clips };
    let revision = createCvShowWebAudioRevision(projection);
    let manifest = { ...projection, releaseId: `cv-show-web-audio-release-v1:${revision}`, revision };
    let manifestBytes = canonicalBytes(manifest);
    let relativeRoot = `${manifest.voiceId}/${revision}`;
    let root = path.join(COPY_ROOT, relativeRoot);
    await fs.rm(root, { recursive: true, force: true });
    for (let [relative, bytes] of [['manifest.json', manifestBytes], ...files]) {
      await fs.mkdir(path.dirname(path.join(root, relative)), { recursive: true });
      await fs.writeFile(path.join(root, relative), bytes);
    }
    let selector = {
      schemaVersion: 'cv-show-web-audio-selector-v1',
      releaseId: manifest.releaseId,
      sourceMasterReleaseId: manifest.source.masterReleaseId,
      voiceId: manifest.voiceId,
      locale: manifest.locale,
      revision,
      manifest: { path: `${relativeRoot}/manifest.json`, sha256: sha256(manifestBytes), bytes: manifestBytes.byteLength },
    };
    let result = await verifyCvShowWebAudio({ root, selector });
    let scenes = await relinkShowMd(
      clips.map((clip) => ({
        stem: path.posix.basename(clip.alignedSequenceFile, '.json'),
        deliveryFile: clip.deliveryFile,
        alignedSequenceFile: clip.alignedSequenceFile,
      })),
      relativeRoot,
      path.join(SHOW_MD_ROOT, manifest.locale),
    );
    await fs.writeFile(
      path.join(DATA_ROOT, selectorTarget.file),
      `export const ${selectorTarget.name} = Object.freeze(${JSON.stringify(selector, null, 2)});\n`,
    );
    // The old release is replaced only now: the new one is verified and every scene points at it.
    let removed = null;
    let resolvedSource = path.resolve(source);
    let inCopyRoot = resolvedSource.startsWith(`${COPY_ROOT}${path.sep}`);
    if (inCopyRoot && resolvedSource !== root) {
      await fs.rm(resolvedSource, { recursive: true, force: true });
      removed = path.relative(REPOSITORY_ROOT, resolvedSource);
    }
    return { root, scenes, removed, ...result };
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let result = await buildCvShowWebAudio(readArguments(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
