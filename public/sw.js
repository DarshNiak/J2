// Jeopardy Night service worker: the page is network-first (so updates arrive),
// built assets (hashed file names) are cache-first, so the game works offline.
const CACHE = 'jeopardy-night-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isPage = req.mode === 'navigate';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (!isPage) {
      const hit = await cache.match(req);
      if (hit) return hit;
    }
    try {
      const res = isPage ? await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req) || (isPage ? await cache.match('./') : undefined);
      if (hit) return hit;
      throw err;
    }
  })());
});
