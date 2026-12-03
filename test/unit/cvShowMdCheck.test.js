import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  CV_SHOW_FIXED_TARGET_IDS,
  classifyCvShowTarget,
  loadCvShowTargetRegistry,
} from '../../scripts/cv-show-md-check-registry.js';
import {
  CV_SHOW_MD_DEFAULT_DIR,
  checkShowMdSource,
  runCvShowMdCheck,
} from '../../scripts/cv-show-md-check.js';
import { alignNarrationWords } from '../../scripts/cv-show-md-check-v1.js';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PROJECTS_ROOT = join(REPO_ROOT, 'src/static-pages/copy-content/projects');
const CLI = join(REPO_ROOT, 'scripts/cv-show-md-check.js');
const WORD_MS = 400;

const registry = loadCvShowTargetRegistry({ projectsRoot: PROJECTS_ROOT });

function collect() {
  const chunks = [];
  return { out: { write: (text) => chunks.push(text) }, text: () => chunks.join('') };
}

function alignedFor(narration, { trailingMs = 800 } = {}) {
  const words = narration.split(/\s+/u).filter(Boolean);
  const timed = words.map((text, index) => ({
    text,
    startMs: index * WORD_MS,
    endMs: index * WORD_MS + WORD_MS - 50,
  }));
  return {
    contractVersion: 'workspace-aligned-sequence-v3',
    turns: [{
      startMs: 0,
      endMs: words.length * WORD_MS + trailingMs,
      speaker: 'test',
      transcript: narration,
      words: timed,
    }],
  };
}

async function withScene(lines, { narration, trailingMs } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'cv-show-md-check-'));
  const file = join(dir, 'sample.show.md');
  const header = ['---', 'id: sample', 'lang: ru-RU', 'showmd: v1', '---', '', '# CV Show', ''];
  // Clips live in `clips/` under the folder that holds manifest.json, as in the real audio layout.
  const text = [...header, ...lines.map((line) => line.replace('@audio ./sample.opus', '@audio ./clips/sample.opus'))]
    .join('\n');
  await writeFile(file, text, 'utf8');
  await writeFile(join(dir, 'sample.json'), JSON.stringify(alignedFor(narration, { trailingMs })), 'utf8');
  await mkdir(join(dir, 'clips'));
  const spoken = narration.split(/\s+/u).filter(Boolean).join(' ');
  await writeFile(join(dir, 'manifest.json'), JSON.stringify({
    clips: [{ id: 'sample', speechSha256: createHash('sha256').update(spoken).digest('hex') }],
  }), 'utf8');
  return { dir, file, text, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

const VALID_NARRATION = 'Первое слово коммерческая линия и ещё фраза конца тут.';
const VALID_LINES = [
  '## [sample | mode=read] sample',
  '@audio ./sample.opus',
  '@align ./sample.json',
  '<!-- @go projects/complexscan -->Первое слово '
    + '<!-- @select article.complexscan.product-line -->коммерческая линия<!-- /select --> и ещё '
    + '<!-- @mark profile.experience.15-plus as:underline policy:required --> фраза конца '
    + '<!-- @show project-card.symbiote-workspace -->тут.',
];

test('catalog: every CV scene passes the static check', () => {
  const sink = collect();
  const code = runCvShowMdCheck({ out: sink.out });
  assert.equal(code, 0, sink.text());
  assert.match(sink.text(), /cv-show:check OK: 23 files, 23 scenes, \d+ cues, 0 errors/u);
});

test('registry: every fixed id mirrored from the resolver is still a literal in its source', async () => {
  const sources = await Promise.all([
    'src/static-pages/js/tour-player/index.js',
    'src/static-pages/js/tour-player/targetResolution.js',
    'src/static-pages/js/projectPreviewGrid.js',
  ].map((path) => readFile(join(REPO_ROOT, path), 'utf8')));
  const joined = sources.join('\n');
  for (const id of CV_SHOW_FIXED_TARGET_IDS) {
    assert.ok(joined.includes(id), `resolver sources no longer mention ${id}`);
  }
});

test('broken markdown: CLI exits non-zero and reports file:line', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cv-show-md-broken-'));
  const file = join(dir, 'broken.show.md');
  await writeFile(file, [
    '---',
    'id: broken',
    'lang: ru-RU',
    'showmd: v1',
    '---',
    '',
    '# CV Show',
    '',
    '## [broken | mode=read] broken',
    '<!-- @teleport projects/complexscan -->Текст сцены.',
    '',
  ].join('\n'), 'utf8');
  try {
    const result = await new Promise((resolve) => {
      execFile(process.execPath, [CLI, file], (error, stdout) => {
        resolve({ code: error ? error.code : 0, stdout: String(stdout) });
      });
    });
    assert.notEqual(result.code, 0);
    assert.match(result.stdout, /broken\.show\.md:10: unknown intent "@teleport"/u);
    assert.match(result.stdout, /cv-show:check FAILED/u);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('v1 valid scene passes: anchors, selection, arguments and gesture budget', async () => {
  const scene = await withScene(VALID_LINES, { narration: VALID_NARRATION });
  try {
    const result = checkShowMdSource(scene.text, { file: scene.file, registry });
    assert.deepEqual(result.errors, []);
    assert.equal(result.cues, 4);
  } finally {
    await scene.cleanup();
  }
});

test('v1 violations are reported with file:line: intent, target, nested select, budget', async () => {
  const narration = VALID_NARRATION;
  const lines = [
    '## [sample | mode=read] sample',
    '@audio ./sample.opus',
    '@align ./sample.json',
    '<!-- @teleport projects/complexscan -->Первое слово',
    '<!-- @go projects/no-such-project -->',
    '<!-- @select article.complexscan.product-line -->'
      + '<!-- @select article.complexscan.controlled-light -->коммерческая линия'
      + '<!-- /select --><!-- /select -->',
    '<!-- @go projects/complexscan -->'
      + '<!-- @show project-card.symbiote-workspace -->и ещё фраза',
    'конца тут.',
  ];
  const scene = await withScene(lines, { narration, trailingMs: 800 });
  try {
    const result = checkShowMdSource(scene.text, { file: scene.file, registry });
    const messages = result.errors.map((error) => `${error.line}: ${error.message}`);
    const text = messages.join('\n');
    // Scene heading is file line 9; the cue lines below start at 12.
    assert.ok(messages.some((m) => /^12: unknown intent "@teleport"/u.test(m)), text);
    assert.ok(messages.some((m) => /^13: unknown project "no-such-project"/u.test(m)), text);
    assert.ok(messages.some((m) => /^14: nested @select \(outer @select opened at line 14\)/u.test(m)), text);
    const budget = /^15: gesture budget: 0 ms until the next anchor or scene end/u;
    assert.ok(messages.some((m) => budget.test(m)), text);
  } finally {
    await scene.cleanup();
  }
});

test('v1 rejects an unknown policy value with file:line', async () => {
  const scene = await withScene(VALID_LINES.map((line) => line.replace('policy:required', 'policy:maybe')), {
    narration: VALID_NARRATION,
  });
  try {
    const result = checkShowMdSource(scene.text, { file: scene.file, registry });
    assert.equal(result.errors.length, 1, JSON.stringify(result.errors));
    assert.equal(result.errors[0].line, 12);
    assert.match(result.errors[0].message, /unknown policy "maybe"/u);
  } finally {
    await scene.cleanup();
  }
});

test('v1 registry rejects an article block that the project does not define', async () => {
  const scene = await withScene(VALID_LINES.map((line) => line.replace(
    'article.complexscan.product-line',
    'article.complexscan.missing-block',
  )), { narration: VALID_NARRATION });
  try {
    const result = checkShowMdSource(scene.text, { file: scene.file, registry });
    assert.equal(result.errors.length, 1, JSON.stringify(result.errors));
    assert.equal(result.errors[0].line, 12);
    assert.match(result.errors[0].message, /unknown article block "article\.complexscan\.missing-block"/u);
  } finally {
    await scene.cleanup();
  }
});

test('cv-show:check default directory is the CV scene catalog', () => {
  assert.match(CV_SHOW_MD_DEFAULT_DIR, /copy-cv-show-md$/u);
});

test('registry: an article block is resolved only in the scene locale', () => {
  const localized = {
    ...registry,
    articleBlocks: new Map([
      ['demo.en-only', new Map([['en', 1]])],
      ['demo.ru-twice', new Map([['ru', 2], ['en', 1]])],
    ]),
  };
  assert.equal(classifyCvShowTarget('article.demo.en-only', localized, 'en').ok, true);
  assert.equal(classifyCvShowTarget('article.demo.en-only', localized, 'ru').ok, false);
  assert.equal(classifyCvShowTarget('article.demo.ru-twice', localized, 'en').ok, true);
  assert.match(
    classifyCvShowTarget('article.demo.ru-twice', localized, 'ru').message,
    /ambiguous article block "article\.demo\.ru-twice" in ru/u,
  );
});

test('scene lang outside ru, en, es is reported at line 1 and not resolved', async () => {
  const scene = await withScene(VALID_LINES, { narration: VALID_NARRATION });
  try {
    const result = checkShowMdSource(scene.text.replace('lang: ru-RU', 'lang: de-DE'), {
      file: scene.file,
      registry,
    });
    assert.equal(result.errors.length, 1, JSON.stringify(result.errors));
    assert.equal(result.errors[0].line, 1);
    assert.match(result.errors[0].message, /scene lang "de-DE" is not in supported locales/u);
  } finally {
    await scene.cleanup();
  }
});

test('v1 clip: editing the narration without re-recording the clip fails the check', async () => {
  const scene = await withScene(VALID_LINES, { narration: VALID_NARRATION });
  try {
    const edited = scene.text.replace('Первое слово', 'Первое новое слово');
    const result = checkShowMdSource(edited, { file: scene.file, registry });
    assert.ok(
      result.errors.some((error) => /narration text differs from the recorded clip/u.test(error.message)),
      JSON.stringify(result.errors),
    );
  } finally {
    await scene.cleanup();
  }
});

test('v1 clip: a scene with no manifest entry for its id is reported', async () => {
  const scene = await withScene(VALID_LINES, { narration: VALID_NARRATION });
  try {
    const renamed = scene.text.replace('## [sample | mode=read] sample', '## [other | mode=read] other');
    const result = checkShowMdSource(renamed, { file: scene.file, registry });
    assert.ok(
      result.errors.some((error) => /manifest.json has no clip "other"/u.test(error.message)),
      JSON.stringify(result.errors),
    );
  } finally {
    await scene.cleanup();
  }
});

test('v1 alignment: a recognized split word does not block the other anchors', () => {
  const narration = ['Я', 'ар', 'эн', 'ди', 'инженер.'].map((text) => ({ text }));
  const aligned = [
    { text: 'Я', startMs: 0, endMs: 300 },
    { text: 'Рэнди', startMs: 400, endMs: 900 },
    { text: 'инженер', startMs: 1000, endMs: 1500 },
  ];
  const timing = alignNarrationWords(narration, aligned);
  assert.equal(timing.paired, 2);
  assert.equal(timing.startMs[0], 0);
  assert.equal(timing.startMs[4], 1000);
  // The split words have no pair, so they take the start of the next paired word.
  assert.equal(timing.startMs[1], 1000);
});

test('v1 alignment: a transcript unrelated to the narration fails the share check', async () => {
  const scene = await withScene(VALID_LINES, { narration: VALID_NARRATION });
  try {
    const aligned = JSON.parse(await readFile(join(scene.dir, 'sample.json'), 'utf8'));
    aligned.turns[0].words = aligned.turns[0].words.map((word, index) => ({ ...word, text: `чужое${index}` }));
    await writeFile(join(scene.dir, 'sample.json'), JSON.stringify(aligned), 'utf8');
    const result = checkShowMdSource(scene.text, { file: scene.file, registry });
    assert.ok(
      result.errors.some((error) => /narration matches 0 of 9 aligned words/u.test(error.message)),
      JSON.stringify(result.errors),
    );
  } finally {
    await scene.cleanup();
  }
});

test('v1 page: a target on another project page needs an @go to that page first', async () => {
  const narration = 'Первое слово коммерческая линия и ещё фраза конца тут.';
  const lines = (between) => [
    '## [sample | mode=read] sample',
    '@audio ./sample.opus',
    '@align ./sample.json',
    `<!-- @go projects/complexscan -->Первое слово коммерческая ${between}линия и ещё `
      + '<!-- @show article.megavisor.capture-rnd -->фраза конца тут.',
  ];
  const missing = await withScene(lines(''), { narration });
  const navigated = await withScene(lines('<!-- @go projects/megavisor -->'), { narration });
  try {
    const failed = checkShowMdSource(missing.text, { file: missing.file, registry });
    assert.ok(
      failed.errors.some(({ message }) => /put <!-- @go projects\/megavisor --> before it/u.test(message)),
      JSON.stringify(failed.errors),
    );
    const passed = checkShowMdSource(navigated.text, { file: navigated.file, registry });
    assert.equal(passed.errors.some(({ message }) => /is on page/u.test(message)), false);
  } finally {
    await missing.cleanup();
    await navigated.cleanup();
  }
});
