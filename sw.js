// Offline support. Network first (bypassing the browser's HTTP cache, so a new
// version shows up as soon as it is published), cached copy only when offline.
const VERSION = 8;
const CACHE = 'bangla-lit-v' + VERSION;
const CORE = ['./', 'index.html', 'css/style.css?v=' + VERSION, 'js/app.js?v=' + VERSION,
  'content/chapters.json', 'content/revision.json', 'content/mnemonics.json', 'content/stories.json',
  'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' })));
});
