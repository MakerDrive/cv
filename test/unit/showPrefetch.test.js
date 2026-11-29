import assert from 'node:assert/strict';
import test from 'node:test';

import { showMediaSourceUrls, warmShowUrl } from '../../src/static-pages/js/tour-player/showPrefetch.js';

test('warmShowUrl reads the body with the HTTP cache allowed, and never rejects', async () => {
  const calls = [];
  const ok = await warmShowUrl('https://example.test/clip.opus', {
    fetchImpl: async (url, init) => {
      calls.push([url, init.cache]);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
    },
  });
  assert.equal(ok, true);
  assert.deepEqual(calls, [['https://example.test/clip.opus', 'force-cache']]);

  assert.equal(await warmShowUrl('https://example.test/x', { fetchImpl: async () => { throw new Error('offline'); } }), false);
  assert.equal(await warmShowUrl('', { fetchImpl: async () => ({ ok: true }) }), false);
});

test('showMediaSourceUrls lists the IMS data of a scene media targets once each', () => {
  const catalog = new Map([
    ['media/a/ims/spinner', { activation: { srcData: 'https://cdn.test/a.json' } }],
    ['media/a/ims/gallery', { activation: { srcData: 'https://cdn.test/b.json' } }],
  ]);
  const urls = showMediaSourceUrls([
    { type: 'media', target: 'media/a/ims/spinner' },
    { type: 'media', target: 'media/a/ims/spinner' },
    { type: 'frame', target: 'article.a.x' },
    { type: 'media', target: 'media/a/ims/gallery' },
    { type: 'media', target: 'media/unknown' },
  ], (id) => catalog.get(id) || null);
  assert.deepEqual(urls, ['https://cdn.test/a.json', 'https://cdn.test/b.json']);
});
