import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { readShowCatalog } from '../../scripts/cv-show-md-catalog.js';

function scene(id, { draft = false, speech = 'Один два.' } = {}) {
  return [
    '---', `id: ${id}`, 'lang: ru-RU', 'showmd: v1', ...(draft ? ['draft: true'] : []), '---', '',
    `## [${id} | mode=read] Title`, '@audio ./clips/x.opus', '@align ./aligned/x.json', speech, '',
  ].join('\n');
}

function catalog(files) {
  const root = mkdtempSync(join(tmpdir(), 'showmd-catalog-'));
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
  return root;
}

test('catalog orders scenes by NNN and reads the details branch next to its main file', () => {
  const root = catalog({
    'ru/020-second/main.show.md': scene('second'),
    'ru/010-first/main.show.md': scene('first'),
    'ru/010-first/details.show.md': scene('first-branch'),
  });
  const result = readShowCatalog(root);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.scenes.map((item) => item.id), ['first', 'second']);
  assert.equal(result.scenes[0].detailsFile, 'ru/010-first/details.show.md');
  assert.equal(result.scenes[1].detailsFile, null);
});

test('catalog skips underscore folders and draft scenes without reporting them as errors', () => {
  const root = catalog({
    'ru/010-kept/main.show.md': scene('kept'),
    'ru/020-draft/main.show.md': scene('draft', { draft: true }),
    'ru/_scratch/main.show.md': scene('scratch'),
  });
  const result = readShowCatalog(root);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.scenes.map((item) => item.id), ['kept']);
  assert.deepEqual(result.skipped.sort(), ['ru/020-draft', 'ru/_scratch']);
});

test('catalog reports a scene id that does not match its folder and a duplicate order', () => {
  const root = catalog({
    'ru/010-alpha/main.show.md': scene('beta'),
    'ru/010-gamma/main.show.md': scene('gamma'),
  });
  const result = readShowCatalog(root);
  assert.ok(result.errors.some((error) => /does not match folder "alpha"/u.test(error.message)));
  assert.ok(result.errors.some((error) => /order 10 is also used by/u.test(error.message)));
});
