// VerseSense offline support: keeps the app and the AI library on the phone so it opens offline.
// (The Bible data is stored by engine.js; the AI models are cached by the AI library itself.)
const VERSION = 'versesense-v21';
const APP = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'refs.js', 'spoken.js', 'i18n.js', 'ondevice.js', 'ml.js', 'ml-worker.js', 'manifest.webmanifest', 'help.html', 'theme.js',
  'icons/mark-dark.png', 'icons/mark-light.png', 'icons/logo-dark.png', 'icons/logo-light.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'data/meta.json'];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's own short-term cache, so the saved set is all from one version
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(APP.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('versesense-v') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const ours = url.origin === location.origin;
  const library = url.hostname === 'cdn.jsdelivr.net';  // transformers.js + its AI runtime files
  if (!ours && !library) return;                        // model downloads: the library caches those itself
  if (ours && url.pathname.includes('/data/') && !url.pathname.endsWith('meta.json')) return;

  if (library) {
    // Library files have the version in their address, so a saved copy is always the right one
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }

  // The app's own files: always the newest from the internet when online (so all files match),
  // the saved copy only when offline.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
