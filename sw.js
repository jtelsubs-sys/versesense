// VerseSense offline support: keeps the app, the Bible data and the AI library on the phone.
// (The AI model itself is cached by the library in its own browser cache.)
const VERSION = 'versesense-v7';
const APP = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'refs.js', 'ondevice.js', 'ml.js', 'ml-worker.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'data/meta.json'];
// The big Bible data files (data/*.json, *.i8) are stored by the app itself (engine.js), not here.

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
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
  const library = url.hostname === 'cdn.jsdelivr.net';  // transformers.js + its ONNX runtime files
  if (!ours && !library) return;                        // model downloads: the library caches those itself
  if (ours && url.pathname.includes('/data/') && !url.pathname.endsWith('meta.json')) return;
  // Answer from the phone's copy right away; for the app's own files, also fetch a fresh copy in the
  // background so updates arrive on the next visit.
  e.respondWith(caches.match(e.request, { ignoreSearch: ours }).then(hit => {
    if (hit && !ours) return hit;  // library files are versioned in their URL: the saved copy is always right
    const fresh = fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    });
    if (hit) { if (ours) fresh.catch(() => {}); return hit; }
    return fresh;
  }));
});
