/**
 * Warms the bytes of the next scene before the visitor reaches it: the scene's recorded clip and the sources of its
 * media. The warm-up is a plain GET with the HTTP cache allowed to keep the response; the audio element and the media
 * player then read the same URL from the cache. Failures are ignored: a missed warm-up costs only the late load it
 * would have cost anyway.
 */

/** Warms one URL. Returns a promise that never rejects. */
/** @param {string} url @param {{ fetchImpl?: typeof globalThis.fetch }} [options] */
export function warmShowUrl(url, { fetchImpl = globalThis.fetch } = {}) {
  const target = String(url || '');
  if (!target || typeof fetchImpl !== 'function') return Promise.resolve(false);
  return Promise.resolve()
    .then(() => fetchImpl(target, { cache: 'force-cache', credentials: 'same-origin' }))
    .then((response) => {
      if (!response?.ok) return false;
      return Promise.resolve(response.arrayBuffer?.()).then(() => true);
    })
    .catch(() => false);
}

/**
 * Media sources a scene needs before its media cues run: the IMS data file of every media target in the directives.
 * @param {Array<{ type?: string, target?: string }>} directives
 * @param {(targetId: string) => unknown} describeMedia
 * @returns {string[]}
 */
export function showMediaSourceUrls(directives, describeMedia) {
  const urls = [];
  for (const directive of directives || []) {
    if (directive?.type !== 'media') continue;
    const media = /** @type {{ activation?: { srcData?: string } } | null} */ (describeMedia?.(String(directive.target || '')));
    const source = media?.activation?.srcData;
    if (typeof source === 'string' && source) urls.push(source);
  }
  return [...new Set(urls)];
}
