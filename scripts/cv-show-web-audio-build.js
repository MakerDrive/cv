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
const SELECTOR_PATH = path.join(REPOSITORY_ROOT, 'src/static-pages/data/cvShowWebAudioRelease.js');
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

/** Moves `@audio` / `@align` links in the ShowMD scenes from the source release to the new one. */
async function relinkShowMd(moves) {
  let changed = 0;
  for (let entry of await fs.readdir(SHOW_MD_ROOT, { recursive: true })) {
    if (!entry.endsWith('.show.md')) continue;
    let file = path.join(SHOW_MD_ROOT, entry);
    let text = await fs.readFile(file, 'utf8');
    let next = moves.reduce((current, [from, to]) => current.replaceAll(from, to), text);
    if (next !== text) {
      await fs.writeFile(file, next);
      changed += 1;
    }
  }
  return changed;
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
    await fs.writeFile(
      SELECTOR_PATH,
      `export const CV_SHOW_WEB_AUDIO_RELEASE = Object.freeze(${JSON.stringify(selector, null, 2)});\n`,
    );
    let sourceRoot = path.relative(COPY_ROOT, source).split(path.sep).join('/');
    let moves = [
      ...sourceManifest.clips.map((clip, index) => [`${sourceRoot}/${clip.deliveryFile}`, `${relativeRoot}/${clips[index].deliveryFile}`]),
      [`${sourceRoot}/aligned/`, `${relativeRoot}/aligned/`],
    ];
    let scenes = await relinkShowMd(moves);
    return { root, scenes, ...result };
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let result = await buildCvShowWebAudio(readArguments(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
