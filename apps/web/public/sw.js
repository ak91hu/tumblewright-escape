// Keeps files with a content hash in their name, so that a second visit loads them without the network. Pages and the
// API always come from the server.
const CACHE = 'tumblewright-v1', HASHED = /^\/(assets|baked)\/[^/]+[-.][\w-]{8,}\.\w+$/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !HASHED.test(url.pathname)) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request);
    if (hit) return hit;
    const answer = await fetch(e.request);
    if (answer.ok) await cache.put(e.request, answer.clone());
    return answer;
  }));
});
