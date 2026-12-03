// Rival rail: one portrait tile per rival across the top of the table, looping their idle video
// (assets/anim/<id>_idle.mp4), swapping to a one-shot _win/_lose reaction, plus the full-body
// "throw still" card (assets/chars/<id>_throw.jpg) when a rival rolls. Every file may be missing:
// tiles fall back to the anim poster jpg, then the neutral portrait, then a name plate.
import { A, setImg, exists } from './assets.js';
import { el, esc, sleep } from './ui.js';

const posterUrls = (id, mode) => mode === 'idle'
  ? [A.char(id), `assets/anim/${id}_idle.jpg`, A.circle(id)]
  : [A.char(id, mode), `assets/anim/${id}_${mode}.jpg`, A.char(id), A.circle(id)];

export class Rail {
  constructor(root, { videos = () => true } = {}) {
    this.root = root;
    this.tiles = new Map();
    this.videos = videos;
    document.addEventListener('visibilitychange', () => {
      for (const t of this.tiles.values()) if (t.video) { if (document.hidden) t.video.pause(); else t.video.play().catch(() => {}); }
    });
  }

  build(players, nameOf, onTap) {
    this.clear();
    this.root.style.setProperty('--n', players.length);
    for (const p of players) {
      const e = el('div', 'rv');
      const media = el('div', 'rv-media');
      const still = document.createElement('img');
      still.className = 'rv-still'; still.alt = ''; still.draggable = false; still.crossOrigin = 'anonymous';
      media.appendChild(still);
      media.appendChild(el('div', 'rv-initial', esc(nameOf(p.id).slice(0, 1))));
      e.appendChild(media);
      e.appendChild(el('div', 'rv-name', esc(nameOf(p.id))));
      e.appendChild(el('div', 'rv-line', '<span class="rv-cash"></span><span class="rv-status"></span>'));
      e.onclick = () => onTap && onTap(p.id);
      this.root.appendChild(e);
      const t = { id: p.id, el: e, media, still, video: null, mode: null, timer: 0 };
      this.tiles.set(p.id, t);
      this.setMode(p.id, 'idle');
    }
    this.measure();
  }

  clear() {
    for (const t of this.tiles.values()) this._dropVideo(t);
    this.tiles.clear();
    this.root.innerHTML = '';
  }

  // Tile centres (CSS px) for the speech-bubble tail.
  measure() {
    for (const t of this.tiles.values()) {
      const r = t.el.getBoundingClientRect();
      t.x = r.left + r.width / 2; t.bottom = r.bottom;
    }
    const r = this.root.getBoundingClientRect();
    return r.bottom;
  }

  // mode: 'idle' (loops) | 'win' | 'lose' (play once, then back to idle)
  setMode(id, mode, { hold = 2600 } = {}) {
    const t = this.tiles.get(id);
    if (!t || (t.mode === mode && mode === 'idle')) return;
    t.mode = mode;
    clearTimeout(t.timer);
    t.el.classList.toggle('react', mode !== 'idle');
    t.el.classList.toggle('won', mode === 'win');
    t.el.classList.toggle('lost', mode === 'lose');
    setImg(t.still, posterUrls(id, mode)).then((u) => t.el.classList.toggle('noimg', !u));
    const src = A.anim(id, mode);
    if (!this.videos() || !exists(src)) {
      this._dropVideo(t);
      if (mode !== 'idle') t.timer = setTimeout(() => this.setMode(id, 'idle'), hold);
      return;
    }
    let v = t.video;
    if (!v) {
      v = t.video = document.createElement('video');
      v.className = 'rv-video';
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
      v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.disablePictureInPicture = true;
      v.addEventListener('playing', () => v.classList.add('ready'));
      v.addEventListener('error', () => { this._dropVideo(t); if (t.mode !== 'idle') t.timer = setTimeout(() => this.setMode(id, 'idle'), hold); });
      v.addEventListener('ended', () => { if (t.mode !== 'idle') t.timer = setTimeout(() => this.setMode(id, 'idle'), 500); });
      t.media.appendChild(v);
    }
    v.classList.remove('ready');
    v.loop = mode === 'idle';
    v.src = src;
    // stagger idle loops so the table doesn't breathe in sync
    if (mode === 'idle') v.addEventListener('loadedmetadata', () => { try { v.currentTime = Math.random() * Math.max(0, (v.duration || 5) - 0.5); } catch (_) {} }, { once: true });
    v.play().catch(() => {});
    if (mode !== 'idle') t.timer = setTimeout(() => this.setMode(id, 'idle'), 7000); // safety if 'ended' never fires
  }

  _dropVideo(t) {
    if (!t.video) return;
    try { t.video.pause(); t.video.removeAttribute('src'); t.video.load(); } catch (_) {}
    t.video.remove(); t.video = null;
  }

  update(id, { cash, status, active, folded, out, allin }) {
    const t = this.tiles.get(id); if (!t) return;
    const c = t.el.querySelector('.rv-cash'), s = t.el.querySelector('.rv-status');
    if (c.textContent !== cash) c.textContent = cash;
    if (s.textContent !== status) s.textContent = status;
    t.el.classList.toggle('active', !!active);
    t.el.classList.toggle('folded', !!folded && !out);
    t.el.classList.toggle('out', !!out);
    t.el.classList.toggle('allin', !!allin);
    if (out && t.video && t.mode === 'idle') this._dropVideo(t); // tapped out: freeze on their still
  }

  // Full-body throw still while a rival shakes and lets go. Resolves after `ms`.
  async throwCard(id, label, ms = 900) {
    const card = document.getElementById('throwcard');
    if (!card) return sleep(ms);
    const im = card.querySelector('img');
    const u = await setImg(im, [A.char(id, 'throw')], { hideIfNone: true });
    if (!u) return sleep(ms * 0.6);
    card.querySelector('.tc-label').innerHTML = label;
    card.classList.remove('out'); card.classList.add('in');
    await sleep(ms);
    card.classList.remove('in'); card.classList.add('out');
    setTimeout(() => card.classList.remove('out'), 400);
  }
}
