// Living backgrounds: assets/levels/{level}_loop.mp4 drawn as the backdrop texture (same quad,
// so the crop/zoom is identical to the still), the still stays as poster until a video frame is
// ready. Plus cheap procedural extras from level JSON "fx": [{type, rect_px:[x,y,w,h]}] with type
// smoke | birds | lights_twinkle | flies | heat_shimmer | leaves, drawn in image-pixel space.
import * as THREE from '../../vendor/three.module.js';
import { Particles, lin } from './particles.js';
import { spriteTex } from './textures.js';

async function exists(u) {
  try { const r = await fetch(u, { method: 'HEAD', cache: 'no-cache' }); return r.ok; } catch (_) { return false; }
}
const rnd = (a, b) => a + Math.random() * (b - a);

export function createBackdrop({ bgScene, bgQuad, IW, IH, level, videoUrl }) {
  const st = { video: null, tex: null, swapped: false, wantPlay: true };

  // ---- video -------------------------------------------------------------------------------
  async function setupVideo() {
    if (!videoUrl || !(await exists(videoUrl))) return;
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto';
    v.src = videoUrl;
    st.video = v;
    const tex = new THREE.VideoTexture(v);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    st.tex = tex;
    const swap = () => {
      if (st.swapped || !v.videoWidth) return;
      st.swapped = true;
      st.still = bgQuad.material.map;
      bgQuad.material.map = tex; bgQuad.material.needsUpdate = true;
    };
    if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => swap());
    v.addEventListener('playing', () => setTimeout(swap, 120));
    v.addEventListener('error', () => { st.failed = true; revert(); });
    tryPlay();
  }
  function revert() {
    if (st.swapped && st.still) { bgQuad.material.map = st.still; bgQuad.material.needsUpdate = true; st.swapped = false; }
  }
  function tryPlay() {
    const v = st.video;
    if (!v || st.failed || !st.wantPlay) return;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
    if (!st.video) return;
    if (document.hidden) st.video.pause(); else tryPlay();
  });
  setupVideo();

  // ---- procedural extras ---------------------------------------------------------------------
  const sys = {
    puff: new Particles(spriteTex('puff'), { max: 40, depthTest: false, renderOrder: 1 }),
    bird: new Particles(spriteTex('bird'), { max: 24, depthTest: false, renderOrder: 1 }),
    glow: new Particles(spriteTex('glow'), { max: 48, additive: true, depthTest: false, renderOrder: 1 }),
    sparkle: new Particles(spriteTex('sparkle'), { max: 32, additive: false, depthTest: false, renderOrder: 1 }),
    fly: new Particles(spriteTex('fly'), { max: 16, depthTest: false, renderOrder: 1 }),
    shimmer: new Particles(spriteTex('shimmer'), { max: 24, depthTest: false, renderOrder: 1 }),
    leaf: new Particles(spriteTex('leaf'), { max: 30, depthTest: false, renderOrder: 1 }),
  };
  for (const s of Object.values(sys)) bgScene.add(s.mesh);
  const P = (u, v) => ({ x: u, y: -v, z: 0 });
  const emitters = [];
  for (const f of (level && Array.isArray(level.fx) ? level.fx : [])) {
    if (!f || !Array.isArray(f.rect_px) || f.rect_px.length < 4) continue;
    const [x, y, w, h] = f.rect_px.map(Number);
    const e = { type: f.type, x, y, w, h, acc: 0, next: 0, density: f.density || 1 };
    emitters.push(e);
    if (e.type === 'flies') for (let i = 0; i < Math.round(4 * e.density); i++) {
      const cx = rnd(x, x + w), cy = rnd(y, y + h), ph = rnd(0, 6.28);
      sys.fly.spawn({ ...P(cx, cy), size: rnd(10, 16), hold: true, life: 1, alpha: 0.9, update: (p) => {
        const t = p.age;
        p.x = cx + Math.sin(t * 2.3 + ph) * w * 0.25 + Math.sin(t * 9.1 + ph * 3) * 9;
        p.y = -(cy + Math.cos(t * 1.7 + ph) * h * 0.25 + Math.cos(t * 11.3 + ph) * 7);
        p.rot = Math.sin(t * 20) * 0.3;
      } });
    }
  }
  const warm = lin('#FFE7A3');
  function update(dt) {
    for (const e of emitters) {
      e.acc += dt;
      if (e.type === 'smoke') {
        while (e.acc > 0.45 / e.density) {
          e.acc -= 0.45 / e.density;
          const s0 = e.w * rnd(0.25, 0.4);
          sys.puff.spawn({ ...P(e.x + e.w * rnd(0.3, 0.7), e.y + e.h - s0 * 0.3), vx: rnd(-8, 14), vy: e.h / rnd(3.2, 4.2), size: s0, size1: s0 * 2.1,
            life: rnd(3.2, 4.2), fadeIn: 0.8, fadeOut: 1.6, alpha: 0.42, rot: rnd(0, 6.28), vr: rnd(-0.25, 0.25), frame: Math.floor(rnd(0, 3)) });
        }
      } else if (e.type === 'birds') {
        if (e.acc > e.next) {
          e.acc = 0; e.next = rnd(4, 9) / e.density;
          const dir = Math.random() < 0.5 ? 1 : -1, n = 1 + Math.floor(rnd(1, 4)), sp = rnd(140, 220), y0 = rnd(e.y, e.y + e.h * 0.7);
          for (let i = 0; i < n; i++) {
            const ph = rnd(0, 6), sz = rnd(26, 40);
            sys.bird.spawn({ ...P(dir > 0 ? e.x - 40 - i * 45 : e.x + e.w + 40 + i * 45, y0 + rnd(-30, 30)), vx: dir * sp, size: sz, w: sz * 2, h: sz,
              life: (e.w + 200 + i * 50) / sp, fadeIn: 0.3, fadeOut: 0.5, alpha: 0.85, fps: rnd(5, 8), frame: Math.floor(rnd(0, 2)),
              update: (p) => { p.y += Math.sin(p.age * 2.2 + ph) * 0.35; } });
          }
        }
      } else if (e.type === 'lights_twinkle') {
        while (e.acc > 0.16 / e.density) {
          e.acc -= 0.16 / e.density;
          const u = rnd(e.x, e.x + e.w), v = rnd(e.y, e.y + e.h);
          sys.glow.spawn({ ...P(u, v), size: rnd(40, 80), life: rnd(0.6, 1.2), fadeIn: 0.25, fadeOut: 0.5, alpha: 0.75, color: warm });
          if (Math.random() < 0.35) sys.sparkle.spawn({ ...P(u, v), size: rnd(22, 34), life: 0.7, fadeIn: 0.15, fadeOut: 0.4, frame: 1, vr: 1.5 });
        }
      } else if (e.type === 'heat_shimmer') {
        while (e.acc > 0.3 / e.density) {
          e.acc -= 0.3 / e.density;
          sys.shimmer.spawn({ ...P(rnd(e.x, e.x + e.w), e.y + e.h), vy: e.h / 2.5, size: e.h * 0.5, w: e.h * 0.12, h: e.h * 0.5, life: 2.4, fadeIn: 0.7, fadeOut: 0.9, alpha: 0.28 });
        }
      } else if (e.type === 'leaves') {
        while (e.acc > 1.1 / e.density) {
          e.acc -= 1.1 / e.density;
          const ph = rnd(0, 6), sw = rnd(20, 45);
          sys.leaf.spawn({ ...P(rnd(e.x, e.x + e.w), e.y), vy: -rnd(40, 70), size: rnd(26, 40), life: e.h / 55 + 1, fadeIn: 0.4, fadeOut: 0.8,
            frame: Math.floor(rnd(0, 3)), rot: rnd(0, 6), vr: rnd(-2, 2), update: (p, dt) => { p.x += Math.sin(p.age * 2 + ph) * sw * dt * 2; } });
        }
      }
    }
    for (const s of Object.values(sys)) s.update(dt);
  }

  return {
    update,
    tryPlay,
    get video() { return st.video; },
    get playing() { return !!(st.video && st.swapped && !st.video.paused); },
    get emitters() { return emitters.map((e) => e.type); },
    setPlaying(on) { st.wantPlay = !!on; if (st.video) { if (on) tryPlay(); else st.video.pause(); } },
  };
}
