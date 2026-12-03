// Screen-space 2D canvas for comic FX that belong to the "lens", not the world: wind streaks,
// shockwave rings, speed lines, water drops running down the screen. Idle = cleared, no cost.
export class Overlay2D {
  constructor(parent) {
    this.c = document.createElement('canvas');
    this.c.className = 'ce-fx2d';
    Object.assign(this.c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '3' });
    parent.appendChild(this.c);
    this.g = this.c.getContext('2d');
    this.items = [];
    this.dirty = false;
    this.W = 1; this.H = 1; this.dpr = 1;
  }
  resize(w, h) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = w; this.H = h;
    this.c.width = Math.max(1, Math.round(w * this.dpr)); this.c.height = Math.max(1, Math.round(h * this.dpr));
  }
  // item: {t:0, dur, draw(g, k (0..1), item, W, H, dt)}  (CSS px coordinates)
  add(item) { item.t = 0; this.items.push(item); return item; }
  frame(dt) {
    const g = this.g;
    if (!this.items.length) { if (this.dirty) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.c.width, this.c.height); this.dirty = false; } return; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.c.width, this.c.height);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.items = this.items.filter((it) => {
      it.t += dt;
      const k = Math.min(1, it.t / it.dur);
      g.save();
      try { it.draw(g, k, it, this.W, this.H, dt); } catch (e) { console.error(e); }
      g.restore();
      return k < 1;
    });
    this.dirty = true;
  }
}
