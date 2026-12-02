// Asset loading with graceful fallbacks. Every URL is relative (works under <base href> on jsDelivr/HF/Pages).
// Assets are still being produced by workers, so anything can be missing: callers pass candidate lists.
const cache = new Map();   // url -> Promise<HTMLImageElement|null>
const known = new Map();   // url -> true/false once resolved

export function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (cache.has(url)) return cache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => { known.set(url, true); resolve(img); };
    img.onerror = () => { known.set(url, false); resolve(null); };
    img.src = url;
  });
  cache.set(url, p);
  return p;
}

// First candidate that loads, or null.
export async function firstImage(urls) {
  for (const u of [].concat(urls)) {
    const img = await loadImage(u);
    if (img) return u;
  }
  return null;
}

// Set an <img> (or a CSS background) to the first candidate that loads. Hides it if none do.
export async function setImg(el, urls, { bg = false, hideIfNone = true } = {}) {
  const tok = (el._tok = (el._tok || 0) + 1);
  const u = await firstImage(urls);
  if (tok !== el._tok) return u;
  if (u) {
    if (bg) el.style.backgroundImage = `url("${u}")`;
    else { el.crossOrigin = 'anonymous'; el.src = u; el.style.visibility = ''; }
  } else if (hideIfNone && !bg) el.style.visibility = 'hidden';
  return u;
}

export function img(urls, cls = '', alt = '') {
  const el = document.createElement('img');
  el.className = cls; el.alt = alt; el.draggable = false;
  el.style.visibility = 'hidden';
  setImg(el, urls);
  return el;
}

// Video with poster; resolves to the element (falls back to its poster jpg, then to `fallbackImgs`).
const liveVideos = new Set();
export function video(src, { loop = true, poster = null, fallbackImgs = [], cls = '', max = 6 } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'vid ' + cls;
  const im = img([poster || src.replace(/\.mp4$/, '.jpg'), ...fallbackImgs], 'vid-poster');
  wrap.appendChild(im);
  if (liveVideos.size >= max) return wrap;
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.loop = loop; v.preload = 'metadata';
  v.crossOrigin = 'anonymous';
  v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
  v.oncanplay = () => { v.classList.add('ready'); v.play().catch(() => {}); };
  v.onerror = () => { v.remove(); liveVideos.delete(v); };
  v.src = src;
  wrap.appendChild(v);
  liveVideos.add(v);
  wrap._release = () => { v.pause(); v.removeAttribute('src'); v.load(); liveVideos.delete(v); };
  return wrap;
}
export function releaseVideos(root) {
  root.querySelectorAll('.vid').forEach((w) => w._release && w._release());
}

// Warm the cache for a list of urls without blocking (lazy per-night loading).
export function prefetch(urls, concurrency = 4) {
  const q = [...urls];
  const next = () => { const u = q.shift(); if (u) loadImage(u).then(next); };
  for (let i = 0; i < concurrency; i++) next();
}

// --- common path helpers (ids = paths under assets/ without extension) ---
export const A = {
  char: (id, v = '') => `assets/chars/${id}${v ? '_' + v : ''}.jpg`,
  circle: (id) => `assets/circle/${id}.png`,
  anim: (id, kind) => `assets/anim/${id}_${kind}.mp4`,
  loc: (id, kind = 'intro') => `assets/loc/${id}_${kind}.jpg`,
  item: (id) => `assets/items/${id}.png`,
  stamp: (id) => `assets/stamps/${id}.png`,
  story: (id) => `assets/story/${id}.jpg`,
  ui: (id, ext = 'png') => `assets/ui/${id}.${ext}`,
  badge: (id) => `assets/badges/${id}.png`,
  emblem: (id) => `assets/emblems/${id}.png`,
  hero: (id) => `assets/hero/${id}.jpg`,
  heroCut: (id) => `assets/hero/${id}.png`,
  voice: (k) => `assets/voice/${k}.mp3`,
  music: (id) => `assets/music/${id}.mp3`,
  avatar: (id) => `assets/avatars/${id}.jpg`,
  tutorial: (n) => `assets/tutorial/step${n}.jpg`,
};

// Portrait candidates for a character (hero handled separately).
export function portraitUrls(id, mood = '') {
  const out = [];
  if (mood) out.push(A.char(id, mood));
  out.push(A.char(id));
  if (id === 'hero' || id === 'andre') out.unshift(A.hero('t2'), A.hero('hero'));
  return out;
}
