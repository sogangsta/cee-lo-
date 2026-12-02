// DEAD MONEY service worker: app shell precache + runtime cache of everything played (images, audio, video).
// Must be served from the same origin as index.html (on the HF Space, copy sw.js + manifest next to index.html).
const VERSION = 'dm-v2';
const SHELL = ['index.html', 'css/style.css', 'js/main.js', 'js/scene.js', 'js/physics.js', 'js/rules.js', 'js/game.js', 'js/ai.js',
  'js/talk.js', 'js/tableui.js', 'js/ui.js', 'js/audio.js', 'js/assets.js', 'js/save.js', 'js/story.js', 'js/shake.js', 'js/haptics.js',
  'js/textures.js', 'js/config.js', 'js/rail.js', 'js/data/manifest.js', 'js/data/lines.js', 'js/data/roster.js', 'js/data/items.js', 'js/data/locations.js', 'js/data/story.js',
  'js/data/audio.js', 'vendor/three.module.js', 'vendor/cannon-es.js', 'vendor/addons/geometries/RoundedBoxGeometry.js',
  'assets/ui/logo.png', 'assets/ui/pager.png', 'assets/story/title.jpg', 'assets/loc/alley_floor.jpg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  const isCode = /\.(js|css|html|webmanifest|json)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (isCode) {
    // network first for code so deploys land; cache fallback offline
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((ca) => ca.put(req, c)); } return r; })
      .catch(() => caches.match(req)));
    return;
  }
  // media: cache first, fill on play
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && (r.type === 'basic' || r.type === 'cors')) { const c = r.clone(); caches.open(VERSION).then((ca) => ca.put(req, c)); }
    return r;
  })));
});
