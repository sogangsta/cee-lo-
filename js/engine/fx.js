// Comic FX for rival moves, level quirks and roll decorations. Mixes:
//  - world-space billboards / particles (crop + zoom with the table like everything else)
//  - a screen-space 2D canvas (wind streaks, shockwave rings, lens drops)
//  - DOM onomatopoeia bursts, vignette, flash, polaroid freeze-frame, name tags
//  - the optional post pass (glitch RGB split, keys wobble)
// table.js builds the context T (see createTable) and exposes run() as table.fx(name, opts).
import * as THREE from '../../vendor/three.module.js';
import { Particles, lin } from './particles.js';
import { spriteTex } from './textures.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t * t;
const ZAX = new THREE.Vector3(0, 0, 1);

export const FX_NAMES = ['broom', 'jinx', 'peek', 'lag', 'keys', 'smoke', 'rain', 'munch', 'whistle', 'fan', 'wind', 'pigeon', 'ball',
  'hydraulics', 'splash', 'cannonball', 'train', 'pedestrian', 'bus', 'photo_flash', 'stamp_shake', 'heat_burst', 'blessed', 'confetti',
  'dog', 'sprinkler', 'icecream', 'key_bonus'];

// level-JSON quirk names / loose names -> effect
export const FX_ALIAS = { basketball: 'ball', key: 'key_bonus', pool: 'splash', photo: 'photo_flash', flash: 'photo_flash', glitch: 'lag',
  stamp: 'stamp_shake', gust: 'wind', pigeons: 'pigeon', lowrider: 'hydraulics', heat: 'heat_burst', makeitrain: 'rain', money_rain: 'rain' };
export const fxCanon = (n) => FX_ALIAS[n] || n;

export function createFX(T) {
  const { scene, cam, layer, overlay, post } = T;
  injectStyle(T.fontUrl);

  // ---- particle systems --------------------------------------------------------------------
  const P = {
    puff: new Particles(spriteTex('puff'), { max: 120, renderOrder: 7 }),
    flame: new Particles(spriteTex('flame'), { max: 320, renderOrder: 9 }),
    glow: new Particles(spriteTex('glow'), { max: 120, additive: true, renderOrder: 8 }),
    sparkle: new Particles(spriteTex('sparkle'), { max: 160, renderOrder: 10 }),
    droplet: new Particles(spriteTex('droplet'), { max: 200, renderOrder: 9 }),
    crumb: new Particles(spriteTex('crumb'), { max: 80, renderOrder: 9 }),
    leaf: new Particles(spriteTex('leaf'), { max: 60, renderOrder: 9 }),
    feather: new Particles(spriteTex('feather'), { max: 30, renderOrder: 9 }),
    wisp: new Particles(spriteTex('wisp'), { max: 80, renderOrder: 9 }),
    ember: new Particles(spriteTex('ember'), { max: 120, renderOrder: 10 }),
    cover: new Particles(spriteTex('puff'), { max: 48, depthTest: false, renderOrder: 30 }),
  };
  for (const p of Object.values(P)) scene.add(p.mesh);
  let billP = null; // bill atlas particles (money rain), built lazily from the bill textures

  // ---- helpers -----------------------------------------------------------------------------
  const anims = new Set();
  // per-frame animation; fn(dt, age) returns false when done. Resolves when done.
  function anim(fn) { return new Promise((res) => anims.add({ fn, age: 0, res })); }
  const qz = new THREE.Quaternion();
  function sprite(name, { h = 0.3, pivot = [0.5, 0.5], frame = 0, depthTest = true, renderOrder = 12 } = {}) {
    const base = spriteTex(name);
    const frames = base.userData.frames || 1;
    const tex = frames > 1 ? base.clone() : base;
    if (frames > 1) { tex.repeat.set(1 / frames, 1); tex.offset.set(frame / frames, 0); tex.needsUpdate = true; }
    const aspect = base.userData.aspect || 1;
    const geo = new THREE.PlaneGeometry(aspect, 1);
    geo.translate((0.5 - pivot[0]) * aspect, 0.5 - pivot[1], 0);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const s = {
      mesh, mat, h, roll: 0, sx: 1, sy: 1, frames,
      setFrame(i) { if (frames > 1) tex.offset.x = ((i % frames) + frames) % frames / frames; },
      face() { mesh.quaternion.copy(cam.quaternion); if (s.roll) mesh.quaternion.multiply(qz.setFromAxisAngle(ZAX, s.roll)); mesh.scale.set(s.h * s.sx, s.h * s.sy, 1); },
      dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); if (tex !== base) tex.dispose(); },
    };
    s.face();
    return s;
  }
  function decal(name, x, z, size, { rot = Math.random() * 6.28, opacity = 1, y = 0.0012, renderOrder = 0 } = {}) {
    const tex = spriteTex(name);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    m.rotation.set(-Math.PI / 2, 0, rot);
    m.position.set(x, y, z);
    m.renderOrder = renderOrder;
    scene.add(m);
    return { mesh: m, mat, dispose() { scene.remove(m); m.geometry.dispose(); mat.dispose(); } };
  }
  const toScreen = (v) => T.worldToScreen(v);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function boardPoint() { return V(0, 0, -0.05); }
  function diceCentroid(k) {
    const ps = k == null ? T.allDicePositions() : T.dicePositions(k);
    if (!ps.length) return null;
    const c = V(0, 0, 0); for (const p of ps) c.add(p); return c.multiplyScalar(1 / ps.length);
  }
  function seatHead(id) { return T.seatHead(id) || V(0, 0.6, -0.9); }
  function seatHand(id) { return T.seatHand(id) || V(0, 0.42, -0.6); }

  // ---- DOM: bursts / vignette / flash / tags ---------------------------------------------
  function starPoly(n = 14, inner = 0.72) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = i / (n * 2) * Math.PI * 2, r = (i % 2 ? inner : 1) * (0.92 + ((i * 37) % 7) / 70);
      pts.push(`${(50 + Math.cos(a) * 50 * r).toFixed(1)}% ${(50 + Math.sin(a) * 50 * r).toFixed(1)}%`);
    }
    return `polygon(${pts.join(',')})`;
  }
  const STAR = starPoly();
  // comic onomatopoeia; x,y CSS px in the container
  function burst(text, x, y, { color = '#FBF1DE', bg = '#FF3E9A', size = 1, rot = rnd(-10, 10), dur = 0.95, star = true, rgb = false } = {}) {
    const el = document.createElement('div');
    el.className = 'ce-burst' + (rgb ? ' ce-rgb' : '');
    const fs = Math.round(clamp(Math.min(T.cssW, T.cssH) * 0.1, 26, 64) * size);
    el.style.cssText = `left:${x}px;top:${y}px;font-size:${fs}px;--c:${color};--bg:${bg};--clip:${STAR}`;
    el.innerHTML = (star ? '<i class="ce-star-k"></i><i class="ce-star"></i>' : '') + `<b>${text}</b>`;
    layer.appendChild(el);
    const tr = (s, dy = 0) => `translate(-50%,-50%) translateY(${dy}px) rotate(${rot}deg) scale(${s})`;
    const a = el.animate([
      { transform: tr(0.2), opacity: 0 },
      { transform: tr(1.18), opacity: 1, offset: 0.16 },
      { transform: tr(0.96), opacity: 1, offset: 0.3 },
      { transform: tr(1.0), opacity: 1, offset: 0.75 },
      { transform: tr(1.08, -14), opacity: 0 },
    ], { duration: dur * 1000 / T.speed, easing: 'ease-out' });
    a.onfinish = () => el.remove();
    return el;
  }
  function burstAt(text, world, opts) { const p = toScreen(world); return burst(text, clamp(p.x, 60, T.cssW - 60), clamp(p.y, 40, T.cssH - 40), opts); }
  const vig = document.createElement('div'); vig.className = 'ce-vig'; layer.appendChild(vig);
  const flashEl = document.createElement('div'); flashEl.className = 'ce-flash'; layer.appendChild(flashEl);
  function flash(dur = 0.35, color = '#fff', peak = 1) {
    flashEl.style.background = color;
    flashEl.animate([{ opacity: peak }, { opacity: 0 }], { duration: dur * 1000 / T.speed, easing: 'ease-out' });
  }

  // ---- overlay 2D items ------------------------------------------------------------------
  function rings(x, y, { n = 3, color = '#6FD3B4', maxR = null, dur = 0.7, gap = 0.12, width = 10 } = {}) {
    const R = maxR || Math.hypot(T.cssW, T.cssH) * 0.45;
    for (let i = 0; i < n; i++) overlay.add({ dur: dur + i * gap, draw(g, k, it) {
      const kk = clamp((it.t - i * gap) / dur, 0, 1); if (kk <= 0) return;
      const r = easeOut(kk) * R, a = 1 - kk;
      g.globalAlpha = a; g.lineWidth = width + 6; g.strokeStyle = '#111'; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke();
      g.lineWidth = width; g.strokeStyle = color; g.stroke();
    } });
  }
  function speedLines(x, y, { n = 22, dur = 0.45, r0 = 40, color = '#111' } = {}) {
    const angs = Array.from({ length: n }, () => [rnd(0, 6.283), rnd(0.6, 1)]);
    overlay.add({ dur, draw(g, k) {
      const R = Math.hypot(T.cssW, T.cssH) * 0.6;
      g.strokeStyle = color; g.globalAlpha = 1 - k;
      for (const [a, l] of angs) {
        const ra = r0 + k * 60, rb = ra + R * 0.25 * l;
        g.lineWidth = 3 + 4 * l; g.beginPath(); g.moveTo(x + Math.cos(a) * ra, y + Math.sin(a) * ra); g.lineTo(x + Math.cos(a) * rb, y + Math.sin(a) * rb); g.stroke();
      }
    } });
  }
  function streaks(dir = 1, { dur = 1.6, n = 16, color = '#FBF1DE' } = {}) {
    const lines = Array.from({ length: n }, () => ({ y: rnd(0.05, 0.95), len: rnd(0.18, 0.45), sp: rnd(0.9, 1.6), off: rnd(0, 1), curl: rnd(-1, 1), w: rnd(4, 9) }));
    overlay.add({ dur, draw(g, k, it, W, H) {
      const env = Math.min(1, k * 5) * Math.min(1, (1 - k) * 3);
      for (const l of lines) {
        const p = ((it.t * l.sp + l.off) % 1.4) - 0.2;
        const x0 = dir > 0 ? p * W * 1.2 - W * 0.1 : W - (p * W * 1.2 - W * 0.1);
        const x1 = x0 + dir * l.len * W;
        const y = l.y * H;
        g.globalAlpha = 0.85 * env;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + l.curl * 18, x1, y + l.curl * 6);
        g.lineWidth = l.w + 4; g.strokeStyle = '#111'; g.stroke();
        g.lineWidth = l.w; g.strokeStyle = color; g.stroke();
        if (l.curl > 0.6) { g.beginPath(); g.arc(x1 + dir * 10, y - 4, 10, 0, 4.5 * dir > 0 ? 4.5 : -4.5); g.lineWidth = l.w; g.stroke(); }
      }
    } });
  }
  function lensDrops(dur = 2.4, n = 14) {
    const drops = Array.from({ length: n }, () => ({ x: rnd(0.05, 0.95), y: rnd(-0.1, 0.6), r: rnd(10, 28), v: rnd(0.04, 0.22), t0: rnd(0, 0.3) }));
    overlay.add({ dur, draw(g, k, it, W, H) {
      for (const d of drops) {
        const t = Math.max(0, it.t - d.t0);
        if (t <= 0) continue;
        const y = (d.y + d.v * t * t) * H, x = d.x * W, r = d.r * Math.min(1, t * 6);
        g.globalAlpha = Math.min(1, (1 - k) * 2.5) * 0.85;
        g.fillStyle = 'rgba(120,205,240,0.35)'; g.strokeStyle = '#111'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, y - r * 1.9); g.bezierCurveTo(x + r * 0.35, y - r * 1.1, x + r, y - r * 0.5, x + r, y); g.arc(x, y, r, 0, Math.PI); g.bezierCurveTo(x - r, y - r * 0.5, x - r * 0.35, y - r * 1.1, x, y - r * 1.9); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.1, r * 0.2, 0, 6.283); g.fill();
      }
    } });
  }

  // ---- persistent decorations: heat, jinx aura, blessed sparkle, name tags, smoke cover --------
  const heat = new Map();          // who -> 0..3
  const decor = { jinx: false, jinxT: 0, blessed: new Map() /* set -> until */, smoke: false };
  const tags = new Map();          // set index -> {el}
  let emitAcc = 0;
  const FLAME_COL = [null, [1, 1, 1], [1, 0.82, 0.7], [1, 1, 1]];
  const camBack = new THREE.Vector3();
  function updateDecor(dt, t) {
    emitAcc += dt;
    for (let k = 0; k < T.setCount(); k++) {
      const ps = T.dicePositions(k);
      if (!ps.length) continue;
      const lvl = heat.get(T.setOwner(k)) || 0;
      const moving = T.setSpeed(k);
      if (lvl > 0) {
        // resting dice: flames lick up from behind the die so the pips stay readable
        const settled = moving < 0.6;
        camBack.set(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize();
        const back = settled ? 0.045 : 0, k0 = settled ? 0.7 : 1;
        const rate = [0, 16, 30, 48][lvl] * (1 + Math.min(1.5, moving / 10)) * (settled ? 0.7 : 1);
        for (const p of ps) {
          let n = rate * dt; while (n > 0) { if (n < 1 && Math.random() > n) break; n -= 1;
            const s = rnd(0.07, 0.11) * (0.85 + lvl * 0.22) * k0;
            P.flame.spawn({ x: p.x + camBack.x * back + rnd(-0.03, 0.03), y: p.y + (settled ? 0.02 : 0) + s * 0.4 + rnd(0, 0.02), z: p.z + camBack.z * back + rnd(-0.03, 0.03),
              vy: rnd(0.25, 0.45) + lvl * 0.06, vx: rnd(-0.05, 0.05), vz: rnd(-0.05, 0.05),
              size: s, size1: s * 0.25, life: rnd(0.3, 0.5) + lvl * 0.06, fadeIn: 0.04, fadeOut: 0.15, frame: Math.floor(rnd(0, 4)), fps: 12, rot: rnd(-0.25, 0.25), color: FLAME_COL[lvl] });
          }
          if (lvl >= 3 && Math.random() < dt * 12) P.sparkle.spawn({ x: p.x + rnd(-0.06, 0.06), y: p.y + rnd(0.04, 0.12), z: p.z + rnd(-0.06, 0.06), vy: rnd(0.2, 0.5), size: rnd(0.025, 0.04), size1: 0, life: 0.45, frame: 1, color: lin('#9FD8FF'), vr: 6 });
          if (lvl >= 2 && Math.random() < dt * 10) P.ember.spawn({ x: p.x, y: p.y + 0.05, z: p.z, vx: rnd(-0.15, 0.15), vy: rnd(0.4, 0.8), vz: rnd(-0.15, 0.15), ay: -0.4, size: rnd(0.012, 0.02), life: rnd(0.5, 0.9), fadeOut: 0.3 });
          if (lvl >= 3 && Math.random() < dt * 14) P.glow.spawn({ x: p.x, y: p.y + 0.02, z: p.z, size: 0.22, size1: 0.3, life: 0.25, fadeIn: 0.05, fadeOut: 0.18, alpha: 0.55, color: lin('#FF7A1F') });
        }
      }
      if (decor.jinx && T.setOwner(k) === 'player') {
        for (const p of ps) if (Math.random() < dt * 14) {
          const a = rnd(0, 6.28), r = rnd(0.06, 0.1);
          P.wisp.spawn({ x: p.x + Math.cos(a) * r, y: p.y + rnd(0, 0.05), z: p.z + Math.sin(a) * r, vy: rnd(0.08, 0.18), size: rnd(0.07, 0.11), size1: 0.03, life: 0.9, frame: Math.floor(rnd(0, 3)), vr: rnd(-4, 4), fadeOut: 0.4,
            update: (q, d) => { const aa = Math.atan2(q.z - p.z, q.x - p.x) + d * 3; const rr = Math.hypot(q.x - p.x, q.z - p.z); q.x = p.x + Math.cos(aa) * rr; q.z = p.z + Math.sin(aa) * rr; } });
          if (Math.random() < 0.6) P.glow.spawn({ x: p.x, y: p.y, z: p.z, size: 0.26, life: 0.45, alpha: 0.55, color: lin('#9B4DFF'), fadeOut: 0.3 });
        }
      }
      const bl = decor.blessed.get(k);
      if (bl && t < bl) for (const p of ps) if (Math.random() < dt * 12) {
        P.sparkle.spawn({ x: p.x + rnd(-0.07, 0.07), y: p.y + rnd(0, 0.1), z: p.z + rnd(-0.07, 0.07), vy: rnd(0.05, 0.2), size: rnd(0.03, 0.06), size1: 0.0, life: rnd(0.4, 0.7), frame: Math.random() < 0.6 ? 0 : 1, vr: rnd(-3, 3) });
      }
    }
    // name tags follow their dice
    for (const [k, tg] of tags) {
      const c = diceCentroid(k);
      if (!c) { tg.el.style.opacity = '0'; continue; }
      const s = toScreen(c.add(V(0, 0.12, 0)));
      tg.el.style.opacity = '1';
      tg.el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%) rotate(${tg.rot}deg)`;
    }
    // jinx vignette breathes while active
    if (decor.jinx) vig.style.opacity = (0.32 + 0.1 * Math.sin(t * 3)).toFixed(3);
  }

  // ---- effects ---------------------------------------------------------------------------
  const E = {};

  // broom: Hot Hand's broom sweeps across the board (through opts.target {x,z} metres or a die).
  // opts.onHit() fires as the bristles pass the target (rerollDice uses it to shove the die).
  E.broom = async ({ seat = 'right', target = null, onHit = null } = {}) => {
    const tgt = target ? V(target.x, 0, target.z) : (diceCentroid() || boardPoint());
    const side = seat === 'left' || seat === 'far_left' ? -1 : 1;
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
    const s = sprite('broom', { h: 0.62, pivot: [0.5, 0.02], renderOrder: 14 });
    T.sfx('broom_swish');
    let hit = false;
    const A0 = tgt.clone().addScaledVector(right, side * 0.75), A1 = tgt.clone().addScaledVector(right, side * 0.95), B = tgt.clone().addScaledVector(right, -side * 0.6);
    await anim((dt, age) => {
      const a = age * T.speed;
      let pos, roll;
      if (a < 0.22) { const k = smooth(a / 0.22); pos = A0.clone().lerp(A1, k); roll = side * (0.35 + 0.25 * k); s.mat.opacity = Math.min(1, a / 0.08); }
      else if (a < 0.46) {
        const k = easeIn((a - 0.22) / 0.24); pos = A1.clone().lerp(B, k); roll = side * (0.6 - 1.2 * k);
        if (!hit && k > 0.55) { hit = true; if (onHit) onHit(); T.haptics.vibrate([20]); burstAt('SWOOSH!', tgt.clone().setY(0.1), { bg: '#E3A92B', size: 0.9 }); }
        // dust off the bristles
        if (Math.random() < 0.8) P.puff.spawn({ x: pos.x + rnd(-0.05, 0.05), y: 0.03, z: pos.z + rnd(-0.06, 0.06), vx: -right.x * side * rnd(0.4, 0.9), vz: -right.z * side * rnd(0.4, 0.9), vy: rnd(0.05, 0.2), drag: 3,
          size: rnd(0.06, 0.1), size1: 0.18, life: 0.6, frame: Math.floor(rnd(0, 3)), color: lin('#E8D9BC'), fadeOut: 0.4 });
        if (Math.random() < 0.35) P.crumb.spawn({ x: pos.x, y: 0.05, z: pos.z, vx: -right.x * side * rnd(0.6, 1.2), vy: rnd(0.4, 0.9), vz: rnd(-0.3, 0.3), ay: -4, size: 0.025, life: 0.6, frame: Math.floor(rnd(0, 3)), vr: 8, color: lin('#C9A06A') });
      } else if (a < 0.85) { const k = easeOut((a - 0.46) / 0.39); pos = B.clone().addScaledVector(right, -side * 0.25 * k).setY(0.1 * k); roll = side * (-0.6 - 0.2 * k); s.mat.opacity = 1 - k; }
      else return false;
      s.mesh.position.copy(pos); s.roll = roll; s.face();
      return true;
    });
    if (!hit && onHit) onHit();
    s.dispose();
  };

  // jinx: purple curse. on (default) = aura on the player's dice + purple vignette until {on:false}
  // or the next clearDice().
  E.jinx = async ({ on = true } = {}) => {
    if (!on) { decor.jinx = false; vig.animate([{ opacity: vig.style.opacity || 0.3 }, { opacity: 0 }], { duration: 400 }); vig.style.opacity = '0'; return; }
    decor.jinx = true; decor.jinxT = T.now();
    vig.style.setProperty('--vc', 'rgba(110,30,200,0.85)');
    vig.animate([{ opacity: 0 }, { opacity: 0.95 }, { opacity: 0.35 }], { duration: 900 / T.speed, easing: 'ease-out' });
    vig.style.opacity = '0.35';
    T.sfx('jinx');
    T.haptics.vibrate([60, 40, 60, 40, 160]);
    burst('JINXED!', T.cssW / 2, T.cssH * 0.42, { bg: '#7A2BD9', color: '#E9D5FF', size: 1.2, dur: 1.2 });
    const c = diceCentroid(T.playerSet()) || V(0, 0.05, 0.25);
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * 6.283;
      P.wisp.spawn({ x: c.x + Math.cos(a) * 0.1, y: c.y + 0.08, z: c.z + Math.sin(a) * 0.1, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.5, vy: rnd(0.1, 0.4), drag: 2, size: rnd(0.06, 0.1), size1: 0.02, life: 1.0, frame: i % 3, vr: rnd(-5, 5) });
    }
  };

  // peek: the Professor's magnifying glass floats over your dice (or the board) and back.
  E.peek = async ({ seat = 'far' } = {}) => {
    const from = seatHead(seat).clone();
    const over = (diceCentroid(T.playerSet()) || diceCentroid() || boardPoint()).clone().setY(0.2);
    const s = sprite('magnifier', { h: 0.26, pivot: [0.5, 0.36], renderOrder: 15 });
    T.sfx('pop');
    let said = false;
    await anim((dt, age) => {
      const a = age * T.speed;
      let pos;
      if (a < 0.45) pos = from.clone().lerp(over, easeOut(a / 0.45));
      else if (a < 1.5) {
        pos = over.clone().add(V(Math.sin(a * 5) * 0.04, Math.sin(a * 7) * 0.015, Math.cos(a * 4) * 0.02));
        if (!said) { said = true; burstAt('PEEK!', over.clone().setY(0.34), { bg: '#8C6A7A', size: 0.8 }); T.sfx('blessed'); }
        if (Math.random() < 0.15) P.sparkle.spawn({ x: pos.x + rnd(-0.06, 0.06), y: pos.y + rnd(0, 0.06), z: pos.z, size: 0.03, life: 0.4, frame: 1 });
      } else if (a < 1.95) pos = over.clone().lerp(from, easeIn((a - 1.5) / 0.45));
      else return false;
      s.mat.opacity = a > 1.75 ? Math.max(0, 1 - (a - 1.75) / 0.2) : 1;
      s.roll = Math.sin(a * 3) * 0.12; s.sy = 1; s.mesh.position.copy(pos); s.face();
      return true;
    });
    s.dispose();
  };

  // lag / glitch: RGB split + block tears + scanlines on the whole screen.
  E.lag = async ({ dur = 1.3 } = {}) => {
    T.sfx('glitch');
    T.haptics.vibrate([12, 30, 12, 30, 12, 60, 30]);
    burst('L A G', T.cssW / 2, T.cssH * 0.4, { bg: '#111', color: '#6FD3B4', star: false, rgb: true, size: 1.3, rot: 0, dur: dur });
    const spin = document.createElement('div'); spin.className = 'ce-spin'; layer.appendChild(spin);
    await anim((dt, age) => {
      const a = age * T.speed, k = a / dur;
      if (k >= 1) { post.u.uSplit.value = post.u.uBlock.value = post.u.uScan.value = 0; spin.remove(); return false; }
      const env = Math.min(1, k * 6) * Math.min(1, (1 - k) * 4);
      const flick = Math.random() < 0.25 ? 1.6 : 1;
      post.u.uSplit.value = (6 + 10 * Math.random()) * env * flick * T.dpr;
      post.u.uBlock.value = env * (0.6 + 0.4 * Math.random());
      post.u.uScan.value = env;
      spin.style.opacity = (k > 0.15 && k < 0.8) ? '1' : '0';
      return true;
    });
  };

  // keys: Boxcars jangles his keys — screen wobble while they ring.
  E.keys = async ({ seat = 'far', dur = 1.5 } = {}) => {
    const at = seatHand(seat).clone().add(V(0, 0.22, 0));
    const s = sprite('keys', { h: 0.3, pivot: [0.5, 0.75], renderOrder: 15 });
    T.sfx('keys_jingle');
    T.haptics.vibrate([8, 30, 8, 30, 8, 30, 8]);
    burstAt('JINGLE JANGLE!', at.clone().add(V(0, 0.2, 0)), { bg: '#E3A92B', size: 0.75, dur: 1.2 });
    await anim((dt, age) => {
      const a = age * T.speed, k = a / dur;
      if (k >= 1) { post.u.uWobble.value = 0; return false; }
      s.setFrame(Math.floor(a * 14));
      s.roll = Math.sin(a * 22) * 0.35;
      s.sx = s.sy = Math.min(1, a * 8);
      s.mat.opacity = Math.min(1, (1 - k) * 5);
      s.mesh.position.copy(at).add(V(Math.sin(a * 17) * 0.02, Math.abs(Math.sin(a * 11)) * 0.03, 0));
      s.face();
      post.u.uWobble.value = Math.sin(k * Math.PI) * 1.0;
      if (Math.random() < dt * 8) P.sparkle.spawn({ x: at.x + rnd(-0.08, 0.08), y: at.y + rnd(-0.1, 0.05), z: at.z, size: rnd(0.025, 0.045), size1: 0, life: 0.35, frame: 1, vr: 6 });
      return true;
    });
    s.dispose();
  };

  // smoke: Big Sauce's grill smoke rolls over the board and hides the result. on (default) stays
  // until {on:false} (or opts.dur seconds). Puffs ignore depth so they cover the dice.
  E.smoke = async ({ on = true, dur = 0 } = {}) => {
    if (!on) {
      if (!decor.smoke) return;
      decor.smoke = false;
      T.sfx('wind_gust', { vol: 0.6 });
      for (const p of P.cover.list) { p.hold = false; p.vx = rnd(0.6, 1.4) * (p.x > 0 ? 1 : -1); p.vy = rnd(0.1, 0.4); p.drag = 0; p.releaseLife = 0.7; }
      P.cover.release();
      return;
    }
    decor.smoke = true;
    T.sfx('smoke_puff');
    burstAt('*COUGH*', V(-0.35, 0.3, -0.1), { bg: '#8F9098', size: 0.8 });
    const cols = 6, rows = 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const tx = (c / (cols - 1) - 0.5) * T.BW * 0.95 + rnd(-0.04, 0.04), tz = (r / (rows - 1) - 0.5) * T.BD * 0.8 + rnd(-0.04, 0.04);
      const sx = -T.BW * 1.3 - rnd(0, 0.5), delay = (c * 0.08 + r * 0.05);
      const s0 = rnd(0.3, 0.4) * (1 - r * 0.08);
      P.cover.spawn({ x: sx, y: rnd(0.06, 0.14), z: tz, size: s0 * 0.6, size1: s0, life: 1.1, hold: true, alpha: 0.97, fadeIn: 0.3, frame: Math.floor(rnd(0, 3)), rot: rnd(-0.25, 0.25), vr: rnd(-0.06, 0.06),
        update: (p) => {
          const k = clamp((p.age - delay) / 1.1, 0, 1), e = easeOut(k);
          p.x = sx + (tx - sx) * e + Math.sin(p.age * 0.9 + c) * 0.015 * k;
          p.y += Math.sin(p.age * 1.3 + r) * 0.0004;
          if (!p.hold) return;
        } });
    }
    // little rising wisps while it lingers
    const until = dur ? T.now() + dur / T.speed : Infinity;
    anim(() => {
      if (!decor.smoke) return false;
      if (T.now() > until) { E.smoke({ on: false }); return false; }
      if (Math.random() < 0.12) P.puff.spawn({ x: rnd(-0.6, 0.6), y: 0.25, z: rnd(-0.4, 0.4), vy: 0.12, size: 0.12, size1: 0.3, life: 1.6, alpha: 0.6, fadeIn: 0.4, fadeOut: 0.8, frame: Math.floor(rnd(0, 3)) });
      return true;
    });
  };

  // rain: Payday makes it rain — bills flutter down over the board (decoration; use tossBill for the pot).
  E.rain = async ({ value = 5, count = 28 } = {}) => {
    if (!billP) billP = makeBillParticles();
    T.sfx('cash_rain');
    T.haptics.vibrate([10, 40, 10, 40, 10, 40, 10]);
    burst('MAKE IT RAIN!', T.cssW / 2, T.cssH * 0.28, { bg: '#6FD3B4', color: '#FBF1DE', size: 1.1, dur: 1.3 });
    const frameOf = { 1: 0, 5: 1, 10: 2, 20: 3 };
    for (let i = 0; i < count; i++) {
      const delay = i * 0.04, ph = rnd(0, 6.28), sw = rnd(0.2, 0.45);
      const fr = value === 'mixed' ? Math.floor(rnd(0, 4)) : (frameOf[value] ?? 1);
      setTimeout(() => {
        billP.spawn({ x: rnd(-T.BW * 0.65, T.BW * 0.65), y: rnd(0.75, 1.15), z: rnd(-T.BD * 0.6, T.BD * 0.45), vy: -rnd(0.45, 0.7), size: 0.21, life: rnd(1.8, 2.4), fadeIn: 0.1, fadeOut: 0.5, frame: fr, rot: rnd(0, 6),
          update: (p, dt) => {
            if (p.y > 0.006) { p.x += Math.sin(p.age * 3.2 + ph) * sw * dt; p.rot = Math.sin(p.age * 4 + ph) * 0.9 + ph; p.h = 0.21 * (0.55 + 0.45 * Math.abs(Math.cos(p.age * 5 + ph))); }
            else { p.y = 0.006; p.vy = 0; }
          } });
        if (Math.random() < 0.5) P.sparkle.spawn({ x: rnd(-0.6, 0.6), y: rnd(0.2, 0.7), z: rnd(-0.4, 0.3), size: rnd(0.03, 0.05), size1: 0, life: 0.5, frame: 0, vr: 5 });
      }, delay * 1000 / T.speed);
    }
    await T.wait(1.8);
  };
  function makeBillParticles() {
    const W = 256, c = document.createElement('canvas'); c.width = W * 4; c.height = W;
    const g = c.getContext('2d');
    [1, 5, 10, 20].forEach((v, i) => {
      const t = T.billTex[v]; const img = t && t.image;
      if (!img) { g.fillStyle = '#6FD3B4'; g.fillRect(i * W + 8, W * 0.3, W - 16, W * 0.4); return; }
      const ar = (img.height || 1) / (img.width || 1);
      const h = (W - 8) * ar;
      try { g.drawImage(img, i * W + 4, (W - h) / 2, W - 8, h); } catch (_) {}
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData = { frames: 4, aspect: 1 };
    const p = new Particles(tex, { max: 80, renderOrder: 11 });
    scene.add(p.mesh);
    return p;
  }

  // munch: Cloud's chomp on the pot (fanum tax) — a bill of `value` flies to his seat.
  E.munch = async ({ seat = 'left', value = 1 } = {}) => {
    const top = T.potTop().add(V(0, 0.15, 0));
    const s = sprite('mouth', { h: 0.3, pivot: [0.5, 0.5], renderOrder: 15 });
    T.sfx('chomp');
    let chomps = 0, lastF = -1;
    await anim((dt, age) => {
      const a = age * T.speed;
      if (a > 1.0) return false;
      const f = a < 0.12 ? 0 : Math.floor((a - 0.12) / 0.11) % 2;
      s.setFrame(f);
      if (f === 1 && lastF === 0) {
        chomps++;
        T.haptics.vibrate([25]);
        for (let i = 0; i < 9; i++) P.crumb.spawn({ x: top.x, y: top.y - 0.04, z: top.z, vx: rnd(-0.6, 0.6), vy: rnd(0.3, 0.9), vz: rnd(-0.4, 0.4), ay: -3.5, size: rnd(0.02, 0.035), life: 0.8, frame: Math.floor(rnd(0, 3)), vr: rnd(-10, 10) });
        if (chomps === 1) burstAt('CHOMP!', top.clone().add(V(0.12, 0.12, 0)), { bg: '#E3A92B', size: 0.9 });
      }
      lastF = f;
      s.sx = s.sy = a < 0.12 ? easeOut(a / 0.12) * 1.1 : (a > 0.85 ? Math.max(0, 1 - (a - 0.85) / 0.15) : 1 + (f ? -0.08 : 0.04));
      s.mesh.position.copy(top); s.face();
      return true;
    });
    s.dispose();
    const got = await T.stealBill(value, seat);
    return { stolen: got };
  };

  // whistle: Coach Mac's whistle — shockwave rings from his head + screen punch.
  E.whistle = async ({ seat = 'far' } = {}) => {
    const h = toScreen(seatHead(seat));
    T.sfx('whistle');
    T.haptics.vibrate([80, 40, 120]);
    rings(h.x, h.y, { n: 3, color: '#6FD3B4', dur: 0.75 });
    speedLines(h.x, h.y, { n: 18, dur: 0.4, r0: 30 });
    T.shake.kick(0.7);
    burst('TWEEEET!', clamp(h.x, 90, T.cssW - 90), clamp(h.y - 30, 40, T.cssH - 40), { bg: '#6FD3B4', color: '#111', size: 1.05, dur: 1.0 });
    setTimeout(() => rings(h.x, h.y, { n: 2, color: '#FBF1DE', dur: 0.6 }), 620 / T.speed);
    await T.wait(0.9);
  };

  // fan: Miss Lucille snaps her fan open.
  E.fan = async ({ seat = 'right' } = {}) => {
    const at = seatHand(seat).clone().add(V(0, 0.16, 0));
    const s = sprite('fan', { h: 0.36, pivot: [0.5, 0.12], renderOrder: 15 });
    const toward = V(-at.x, 0, -at.z).normalize();
    T.sfx('fan_snap');
    let snapped = false;
    await anim((dt, age) => {
      const a = age * T.speed;
      if (a > 1.0) return false;
      const open = a > 0.16;
      s.setFrame(open ? 1 : 0);
      if (open && !snapped) {
        snapped = true; T.haptics.vibrate([30]);
        const p = toScreen(at);
        burst('SNAP!', clamp(p.x, 70, T.cssW - 70), clamp(p.y - 40, 40, T.cssH), { bg: '#FF3E9A', size: 0.95 });
        speedLines(p.x, p.y, { n: 14, dur: 0.35, r0: 40 });
        for (let i = 0; i < 6; i++) P.puff.spawn({ x: at.x, y: at.y, z: at.z, vx: toward.x * rnd(0.6, 1.2) + rnd(-0.2, 0.2), vz: toward.z * rnd(0.6, 1.2), vy: rnd(-0.1, 0.1), drag: 2.5, size: 0.05, size1: 0.16, life: 0.6, alpha: 0.6, frame: i % 3 });
      }
      s.sx = s.sy = open ? 1 + 0.25 * Math.exp(-(a - 0.16) * 10) * Math.cos((a - 0.16) * 30) : easeOut(a / 0.16) * 0.8;
      s.roll = open ? Math.sin(a * 16) * 0.25 * Math.exp(-(a - 0.16) * 3) : -0.4;
      s.mat.opacity = a > 0.8 ? 1 - (a - 0.8) / 0.2 : 1;
      s.mesh.position.copy(at); s.face();
      return true;
    });
    s.dispose();
  };

  // wind: a gust across the yard — pushes rolling dice, blows a bill off the pot.
  E.wind = async ({ dir = Math.random() < 0.5 ? 1 : -1, strength = 1, steal = true, value = null, dur = 1.6 } = {}) => {
    T.sfx('wind_gust');
    streaks(dir, { dur, n: 22 });
    burst('WHOOOSH!', T.cssW * (dir > 0 ? 0.3 : 0.7), T.cssH * 0.3, { bg: '#6FD3B4', size: 0.9, rot: dir * -8 });
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize().multiplyScalar(dir);
    // physics: horizontal push on rolling dice (die units / s^2)
    T.physics.addForce(dur * 0.8, (b, dt) => {
      if (b.position.y > 4) return;
      b.wakeUp();
      b.velocity.x += right.x * 16 * strength * dt; b.velocity.z += right.z * 16 * strength * dt;
      b.angularVelocity.z -= dir * 6 * strength * dt;
    });
    for (let i = 0; i < 18; i++) {
      const delay = rnd(0, dur * 0.6);
      setTimeout(() => P.leaf.spawn({ x: -right.x * 1.4 + rnd(-0.2, 0.2), y: rnd(0.05, 0.5), z: rnd(-0.6, 0.6), vx: right.x * rnd(1.4, 2.4), vz: right.z * rnd(1.4, 2.4), vy: rnd(-0.1, 0.25), size: rnd(0.04, 0.06), life: 1.6, frame: Math.floor(rnd(0, 3)), vr: rnd(-8, 8) }), delay * 1000 / T.speed);
    }
    let got = 0;
    if (steal) got = await T.stealBill(value, 'away', { dir: right });
    await T.wait(dur * 0.5);
    return { stolen: got };
  };

  // pigeon: swoops down, grabs a bill from the pot, flies off with it.
  E.pigeon = async ({ steal = true, value = 1, side = Math.random() < 0.5 ? -1 : 1 } = {}) => {
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
    const pot = T.potTop();
    const start = pot.clone().addScaledVector(right, -side * 1.3).add(V(0, 0.9, -0.3));
    const end = pot.clone().addScaledVector(right, side * 1.4).add(V(0, 1.1, -0.5));
    const s = sprite('pigeon', { h: 0.26, pivot: [0.5, 0.5], renderOrder: 15 });
    s.sx = side; // face the flight direction
    T.sfx('pigeon');
    let bill = null, grabbed = false;
    await anim((dt, age) => {
      const a = age * T.speed;
      if (a > 1.7) return false;
      let pos;
      if (a < 0.75) { const k = easeOut(a / 0.75); pos = start.clone().lerp(pot.clone().add(V(0, 0.07, 0)), k); pos.y += Math.sin(k * Math.PI) * 0.1; }
      else if (a < 0.95) { pos = pot.clone().add(V(0, 0.07 + (a - 0.75) * 0.2, 0)); }
      else { const k = easeIn((a - 0.95) / 0.75); pos = pot.clone().add(V(0, 0.11, 0)).lerp(end, k); }
      if (a >= 0.75 && !grabbed) {
        grabbed = true; T.haptics.vibrate([20, 30, 20]);
        burstAt('COO!', pot.clone().add(V(0, 0.25, 0)), { bg: '#FBF1DE', color: '#111', size: 0.8 });
        for (let i = 0; i < 6; i++) P.feather.spawn({ x: pos.x, y: pos.y, z: pos.z, vx: rnd(-0.4, 0.4), vy: rnd(0.1, 0.5), vz: rnd(-0.3, 0.3), ay: -0.6, drag: 1.5, size: rnd(0.03, 0.05), life: 1.2, rot: rnd(0, 6), vr: rnd(-4, 4) });
        if (steal) bill = T.takeBill(value);
      }
      s.setFrame(Math.floor(a * (a < 0.75 ? 9 : 14)));
      s.roll = a < 0.75 ? -side * 0.35 * (1 - a / 0.75) : side * 0.25;
      s.mesh.position.copy(pos); s.face();
      if (bill) { bill.mesh.position.copy(pos).add(V(0, -0.06, 0)); bill.mesh.rotation.set(0.4 * Math.sin(a * 9), a * 3, 0.3); }
      return true;
    });
    s.dispose();
    if (bill) { T.disposeBill(bill); return { stolen: bill.value }; }
    return { stolen: 0 };
  };

  // ball: a stray basketball bounces through (physically knocks rolling dice).
  E.ball = async ({ side = Math.random() < 0.5 ? -1 : 1 } = {}) => {
    const rolling = T.physics.rollingSets().length > 0;
    const c = rolling ? (diceCentroid() || boardPoint()) : boardPoint();
    const tgt = { x: c.x / T.DIE_M + rnd(-0.6, 0.6), z: c.z / T.DIE_M + rnd(-0.5, 0.5) };
    const body = T.physics.launchBall({ target: tgt, side, speed: 16 });
    if (!rolling) body.collisionFilterMask = 1; // just bounces through: ground only
    const R = 0.12;
    const tex = spriteTex('basketball');
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshToonMaterial({ map: tex }));
    const hull = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide }));
    hull.scale.setScalar(1.08);
    g.add(hull, m); g.scale.setScalar(R);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.blobTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 1;
    scene.add(g, shadow);
    let bonked = false;
    const off = T.onImpact((e) => {
      if (!e.ball) return;
      if (e.surface === 'dice' && !bonked) { bonked = true; burstAt('BONK!', g.position.clone().add(V(0, 0.15, 0)), { bg: '#E3A92B', size: 0.95 }); T.haptics.vibrate([30]); }
      T.sfx('ball_bounce', { v: e.v, vol: Math.min(1, e.v / 14) });
      if (e.surface !== 'dice') T.shake.kick(Math.min(0.5, e.v / 40));
    });
    await anim(() => {
      if (body.userData.gone) return false;
      const p = body.position, q = body.quaternion;
      g.position.set(p.x * T.DIE_M, p.y * T.DIE_M, p.z * T.DIE_M);
      g.quaternion.set(q.x, q.y, q.z, q.w);
      const hh = Math.max(0, p.y * T.DIE_M - R);
      shadow.position.set(g.position.x, 0.0015, g.position.z);
      shadow.scale.setScalar(R * 2.4 * (1 + hh * 2));
      shadow.material.opacity = 0.7 / (1 + hh * 6);
      return true;
    });
    off();
    scene.remove(g, shadow);
  };

  // hydraulics: lowrider hop — the ground bounces, rolling dice jump, rivals hop.
  E.hydraulics = async ({ hops = 3 } = {}) => {
    burst('BOUNCE!', T.cssW / 2, T.cssH * 0.3, { bg: '#FF3E9A', size: 1.1 });
    for (let i = 0; i < hops; i++) {
      T.sfx('hydraulics');
      T.haptics.vibrate([70]);
      T.shake.bounce(1 - i * 0.2);
      T.hopRivals(0.06 * (1 - i * 0.2));
      for (const S of T.physics.rollingSets()) for (const b of S.dice) {
        if (b.position.y > 1.5) continue;
        b.wakeUp(); b.velocity.y += rnd(7, 10) * (1 - i * 0.2); b.angularVelocity.x += rnd(-8, 8); b.angularVelocity.z += rnd(-8, 8);
      }
      T.physics.holdRolling(0.5);
      for (const [x, z] of [[-0.75, 0.5], [0.75, 0.5], [-0.75, -0.5], [0.75, -0.5]]) P.puff.spawn({ x, y: 0.02, z, vx: x * 0.4, vz: z * 0.4, vy: 0.15, drag: 2, size: 0.08, size1: 0.22, life: 0.7, frame: Math.floor(rnd(0, 3)), color: lin('#D9CDB4'), alpha: 0.8 });
      await T.wait(0.42);
    }
  };

  // splash: a splash crown + droplets + ripple at `at` ({x,z} metres | die index | 'pool').
  E.splash = async ({ at = 'pool', big = false, scale = 1 } = {}) => {
    let p;
    if (at === 'pool') p = T.poolCentre() || boardPoint().add(V(-0.9, 0, 0.1));
    else if (typeof at === 'number') p = (T.dicePositions(T.lastSet())[at] || boardPoint()).clone();
    else p = V(at.x, 0, at.z);
    p.y = 0;
    T.sfx(big ? 'cannonball' : 'splash');
    const sc = (big ? 2.4 : 1) * scale;
    const s = sprite('splash', { h: 0.2 * sc, pivot: [0.5, 0.05], renderOrder: 14 });
    for (let i = 0; i < (big ? 40 : 18); i++) {
      const a = rnd(0, 6.28), v = rnd(0.5, 1.2) * Math.sqrt(sc);
      P.droplet.spawn({ x: p.x, y: 0.03, z: p.z, vx: Math.cos(a) * v * 0.6, vz: Math.sin(a) * v * 0.6, vy: rnd(1.0, 2.0) * Math.sqrt(sc), ay: -6, size: rnd(0.02, 0.04) * Math.sqrt(sc), life: 0.9, frame: Math.floor(rnd(0, 2)), fadeOut: 0.2,
        update: (q) => { if (q.y < 0) { q.y = 0; q.vy = 0; q.vx = q.vz = 0; } } });
    }
    const ring = decal('ring', p.x, p.z, 0.1, { opacity: 0.9 });
    burstAt(big ? 'CANNONBALL!!' : 'SPLOOSH!', p.clone().add(V(0, 0.3 * sc, 0)), { bg: '#5EC8F2', color: '#FBF1DE', size: big ? 1.2 : 0.9 });
    if (!big) T.haptics.vibrate([30, 30, 60]);
    await anim((dt, age) => {
      const a = age * T.speed;
      if (a > 0.9) return false;
      s.sy = a < 0.15 ? easeOut(a / 0.15) * 1.15 : Math.max(0, 1 - (a - 0.15) / 0.75);
      s.sx = 0.7 + 0.5 * Math.min(1, a / 0.3);
      s.mat.opacity = Math.min(1, 2 * (1 - a / 0.9));
      s.mesh.position.copy(p); s.face();
      ring.mesh.scale.setScalar(1 + a * 6 * sc); ring.mat.opacity = 0.9 * (1 - a / 0.9);
      return true;
    });
    s.dispose(); ring.dispose();
  };

  // cannonball: somebody bombs the pool — a giant splash sprays the board (wet spots) and the lens.
  E.cannonball = async () => {
    const src = T.poolCentre() || V(-T.BW * 0.9, 0, -T.BD * 0.2);
    T.shake.kick(0.9);
    T.haptics.vibrate([120, 40, 60]);
    lensDrops(2.6, 16);
    const sp = E.splash({ at: { x: src.x, z: src.z }, big: true });
    for (let i = 0; i < 26; i++) {
      const tx = rnd(-T.BW * 0.5, T.BW * 0.5), tz = rnd(-T.BD * 0.45, T.BD * 0.45), tt = rnd(0.55, 0.9);
      const vx = (tx - src.x) / tt, vz = (tz - src.z) / tt, vy = (0 - 0.1 + 0.5 * 6 * tt * tt) / tt;
      P.droplet.spawn({ x: src.x, y: 0.1, z: src.z, vx, vy, vz, ay: -6, size: rnd(0.025, 0.045), life: tt + 0.05, frame: 0, fadeOut: 0.05,
        update: (q) => { if (q.y <= 0.002 && !q.landed) { q.landed = true; T.addWet(q.x, q.z, rnd(0.08, 0.16)); } } });
    }
    await sp;
  };

  // train: the el train rumbles by — rolling dice jitter, everything shivers.
  E.train = async ({ dur = 2.4 } = {}) => {
    T.sfx('train_rumble', { dur });
    T.shake.rumble(0.32, dur);
    T.rattleRivals(0.35, dur);
    T.haptics.vibrate([40, 60, 40, 60, 40, 60, 40, 60, 40]);
    burst('RUMBLE RUMBLE…', T.cssW * 0.5, T.cssH * 0.14, { bg: '#8F9098', size: 0.75, rot: -4, dur: 1.4 });
    T.physics.addForce(dur * 0.7, (b, dt) => {
      if (b.position.y > 1.2 || Math.random() > dt * 7) return;
      b.wakeUp();
      b.velocity.x += rnd(-1.2, 1.2); b.velocity.z += rnd(-1.2, 1.2); b.velocity.y += rnd(1.2, 2.6);
      b.angularVelocity.x += rnd(-4, 4); b.angularVelocity.z += rnd(-4, 4);
    });
    await T.wait(dur);
  };

  // pedestrian: a sneaker steps over the board, nudging one die (opts.die index of the last set).
  E.pedestrian = async ({ die = null } = {}) => {
    const k = T.lastSet();
    const ps = T.dicePositions(k);
    const di = die == null ? Math.floor(Math.random() * Math.max(1, ps.length)) : die;
    const target = (ps[di] || boardPoint()).clone();
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
    const land = target.clone().addScaledVector(right, -0.14).setY(0);
    const s = sprite('foot', { h: 0.3, pivot: [0.5, 0.1], renderOrder: 14 });
    let stomped = false;
    await anim((dt, age) => {
      const a = age * T.speed;
      if (a > 1.15) return false;
      let pos;
      if (a < 0.3) { const k2 = easeIn(a / 0.3); pos = land.clone().add(V(0, 0.9 * (1 - k2), 0.25 * (1 - k2))); s.mat.opacity = Math.min(1, a / 0.1); }
      else if (a < 0.6) pos = land.clone();
      else { const k2 = easeIn((a - 0.6) / 0.55); pos = land.clone().add(V(0, 0.6 * k2, -0.9 * k2)); s.mat.opacity = 1 - k2; }
      if (a >= 0.3 && !stomped) {
        stomped = true;
        T.sfx('footstep'); T.haptics.vibrate([60]); T.shake.kick(0.6);
        burstAt('STOMP!', land.clone().add(V(0, 0.32, 0)), { bg: '#E3A92B', size: 1 });
        for (let i = 0; i < 10; i++) { const an = i / 10 * 6.28; P.puff.spawn({ x: land.x, y: 0.02, z: land.z, vx: Math.cos(an) * 0.5, vz: Math.sin(an) * 0.4, vy: 0.1, drag: 3, size: 0.06, size1: 0.16, life: 0.6, frame: i % 3, color: lin('#D9CDB4'), alpha: 0.85 }); }
        // nudge the die (only while that set is still rolling, so results stay true)
        const S = T.physics.sets[k];
        if (S && S.active && S.dice[di]) { const b = S.dice[di]; b.wakeUp(); b.velocity.set(right.x * 5 + rnd(-1, 1), 4, right.z * 5 + rnd(-1, 1)); b.angularVelocity.set(rnd(-10, 10), rnd(-5, 5), rnd(-10, 10)); T.physics.holdRolling(0.4); }
      }
      s.sy = a >= 0.3 && a < 0.42 ? 0.88 : 1; s.sx = 1.0;
      s.mesh.position.copy(pos); s.face();
      return true;
    });
    s.dispose();
  };

  // bus: a city bus rolls past — long rumble, exhaust, jitter.
  E.bus = async ({ dur = 2.8 } = {}) => {
    T.sfx('bus_rumble', { dur });
    T.shake.rumble(0.45, dur);
    T.rattleRivals(0.25, dur);
    T.haptics.vibrate([80, 40, 80, 40, 80, 40, 160]);
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
    burst('VRRRMMM…', T.cssW * 0.78, T.cssH * 0.2, { bg: '#E3A92B', size: 0.85, rot: 6, dur: 1.5 });
    T.physics.addForce(dur * 0.5, (b, dt) => {
      if (b.position.y > 1.2 || Math.random() > dt * 4) return;
      b.wakeUp(); b.velocity.x += rnd(-0.8, 0.8); b.velocity.z += rnd(-0.8, 0.8); b.velocity.y += rnd(0.8, 1.8);
    });
    const until = T.now() + dur / T.speed;
    await anim(() => {
      if (T.now() > until) return false;
      if (Math.random() < 0.25) P.puff.spawn({ x: 1.3 * right.x + rnd(-0.1, 0.1), y: 0.08, z: rnd(-0.2, 0.5), vx: -right.x * rnd(0.3, 0.6), vy: rnd(0.05, 0.15), size: 0.12, size1: 0.4, life: 1.6, alpha: 0.85, frame: Math.floor(rnd(0, 3)), rot: rnd(-0.3, 0.3), color: lin('#8A8B92'), fadeOut: 0.8 });
      return true;
    });
  };

  // photo_flash: freeze-frame flash — the current frame becomes a polaroid that pops and slides off.
  E.photo_flash = async ({ hold = 1.1, caption = 'SAY CHEESE!' } = {}) => {
    T.sfx('camera_flash');
    T.haptics.vibrate([15, 30, 90]);
    const snap = await T.captureFrame();
    flash(0.45, '#fff', 1);
    if (!snap) return;
    const card = document.createElement('div');
    card.className = 'ce-polaroid';
    card.appendChild(snap);
    const cap = document.createElement('div'); cap.className = 'ce-pcap'; cap.textContent = caption; card.appendChild(cap);
    layer.appendChild(card);
    const w = Math.min(T.cssW * 0.62, T.cssH * 0.62 * (T.cssW / T.cssH));
    card.style.width = w + 'px';
    const tr = (s, x, y, r) => `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${r}deg) scale(${s})`;
    const a = card.animate([
      { transform: tr(1.45, 0, 0, 0), opacity: 0 },
      { transform: tr(1.0, 0, -6, -4), opacity: 1, offset: 0.12 },
      { transform: tr(1.0, 0, -6, -4), opacity: 1, offset: 0.12 + 0.76 * (hold / (hold + 0.5)) },
      { transform: tr(0.55, T.cssW * 0.45, T.cssH * 0.5, 14), opacity: 0 },
    ], { duration: (hold + 0.7) * 1000 / T.speed, easing: 'ease-in-out' });
    await new Promise((r) => { a.onfinish = r; });
    card.remove();
  };

  // stamp_shake: a punchy screen jolt for HUD stamps.
  E.stamp_shake = async ({ amp = 1, sound = false } = {}) => {
    T.shake.kick(0.9 * amp, 0.3);
    T.haptics.vibrate([40]);
    if (sound) T.sfx('stamp');
  };

  // extras used by the engine itself (also callable)
  E.heat_burst = async ({ who = 'player' } = {}) => {
    const k = T.setOf(who);
    const c = diceCentroid(k) || boardPoint();
    T.sfx('heat_fire');
    for (let i = 0; i < 26; i++) P.flame.spawn({ x: c.x + rnd(-0.12, 0.12), y: 0.02, z: c.z + rnd(-0.1, 0.1), vy: rnd(0.5, 1.0), size: rnd(0.1, 0.16), size1: 0.03, life: rnd(0.4, 0.7), frame: Math.floor(rnd(0, 4)), fps: 12 });
    burstAt('ON FIRE!', c.clone().add(V(0, 0.25, 0)), { bg: '#FF5A1F', size: 1 });
  };
  E.blessed = async ({ who = 'player', dur = 1.6 } = {}) => {
    const k = T.setOf(who);
    if (k != null) decor.blessed.set(k, T.now() + dur / T.speed);
    const c = diceCentroid(k) || boardPoint();
    T.sfx('blessed');
    for (let i = 0; i < 24; i++) { const a = rnd(0, 6.28); P.sparkle.spawn({ x: c.x, y: c.y + 0.05, z: c.z, vx: Math.cos(a) * rnd(0.3, 0.7), vz: Math.sin(a) * rnd(0.3, 0.7), vy: rnd(0.3, 0.8), drag: 2.5, size: rnd(0.04, 0.07), size1: 0, life: rnd(0.6, 1.0), frame: i % 2, vr: rnd(-6, 6) }); }
  };
  E.confetti = async () => {
    for (let i = 0; i < 40; i++) P.crumb.spawn({ x: rnd(-0.7, 0.7), y: rnd(0.6, 1.0), z: rnd(-0.5, 0.4), vy: -rnd(0.2, 0.5), vx: rnd(-0.2, 0.2), size: rnd(0.02, 0.035), life: 2, frame: i % 3, vr: rnd(-8, 8), color: lin(['#FF3E9A', '#6FD3B4', '#E3A92B', '#FBF1DE'][i % 4]) });
  };

  // dog: the neighbour's dog tears across the cardboard through the dice (BBQ event). Visual only:
  // the game decides who re-rolls (rerollDice). opts.seat: the victim — the dog runs through their dice.
  E.dog = async ({ seat = null, side = Math.random() < 0.5 ? -1 : 1 } = {}) => {
    const k = seat ? T.setOf(seat) : null;
    const through = (k != null ? diceCentroid(k) : null) || diceCentroid() || boardPoint();
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
    const start = through.clone().setY(0).addScaledVector(right, -side * 1.6).add(V(0, 0, 0.12));
    const end = through.clone().setY(0).addScaledVector(right, side * 1.7).add(V(0, 0, -0.15));
    const s = sprite('dog', { h: 0.26, pivot: [0.5, 0.92], renderOrder: 15 });
    s.sx = side;
    T.sfx('dog');
    let barked = false;
    const dur = 1.25;
    await anim((dt, age) => {
      const a = age * T.speed;
      if (a > dur) return false;
      const u = a / dur;
      const pos = start.clone().lerp(end, u);
      pos.y = Math.abs(Math.sin(a * 16)) * 0.035;
      s.setFrame(Math.floor(a * 12));
      s.roll = Math.sin(a * 16) * 0.06 * side;
      s.mesh.position.copy(pos); s.face();
      if (Math.random() < 0.5) P.puff.spawn({ x: pos.x - right.x * side * 0.08, y: 0.02, z: pos.z, vx: -right.x * side * rnd(0.2, 0.5), vz: rnd(-0.1, 0.1), vy: rnd(0.05, 0.15), drag: 3, size: rnd(0.05, 0.08), size1: 0.16, life: 0.5, frame: Math.floor(rnd(0, 3)), color: lin('#E3D6BC'), alpha: 0.85 });
      if (!barked && u > 0.42) { barked = true; burstAt('WOOF!', through.clone().add(V(0, 0.3, 0)), { bg: '#E3A92B', size: 1.05 }); T.haptics.vibrate([30, 30, 30]); T.shake.kick(0.4); }
      return true;
    });
    s.dispose();
  };

  // sprinkler: a garden sprinkler arcs water over the board — droplets + wet spots (slippery visual;
  // the GAME sets the physics with setPhysics({slip})).
  E.sprinkler = async ({ dur = 2.2, side = Math.random() < 0.5 ? -1 : 1 } = {}) => {
    T.sfx('sprinkler');
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
    const src = V(0, 0.02, 0).addScaledVector(right, side * (T.BW * 0.5 + 0.35)).add(V(0, 0, -0.1));
    burst('PSSHH-TK-TK-TK', T.cssW * (side > 0 ? 0.72 : 0.28), T.cssH * 0.22, { bg: '#5EC8F2', color: '#FBF1DE', size: 0.8, rot: side * 6, dur: 1.4 });
    const until = T.now() + dur / T.speed;
    let ph = 0;
    await anim((dt) => {
      if (T.now() > until) return false;
      ph += dt * T.speed * 2.2;
      const sweep = Math.sin(ph) * 0.55;
      for (let i = 0; i < 3; i++) {
        const tx = -side * rnd(0.1, T.BW * 0.95) * right.x, tz = sweep * T.BD * 0.5 + rnd(-0.06, 0.06), tt = rnd(0.45, 0.7);
        const vx = (tx - src.x) / tt, vz = (tz - src.z) / tt, vy = (0 - src.y + 3 * tt * tt) / tt;
        P.droplet.spawn({ x: src.x, y: src.y, z: src.z, vx, vy, vz, ay: -6, size: rnd(0.015, 0.03), life: tt + 0.05, frame: 0, fadeOut: 0.05,
          update: (q) => { if (q.y <= 0.002 && !q.landed) { q.landed = true; if (Math.random() < 0.25) T.addWet(q.x, q.z, rnd(0.06, 0.12)); } } });
      }
      return true;
    });
  };

  // icecream: the ice-cream truck jingles by; cones pop over every rival (everyone tosses $1).
  E.icecream = async () => {
    T.sfx('icecream');
    burst('DING-A-LING!', T.cssW * 0.5, T.cssH * 0.2, { bg: '#FF9AC8', color: '#111', size: 1.0, rot: -5, dur: 1.4 });
    const cones = [];
    for (const id of ['left', 'far', 'right', 'far_left', 'far_right']) {
      const h = T.seatHead(id); if (!h || !T.hasRival(id)) continue;
      const s = sprite('icecream', { h: 0.16, pivot: [0.5, 1], renderOrder: 15 }); cones.push({ s, at: h.clone().add(V(0, 0.08, 0)), ph: rnd(0, 6) });
    }
    await anim((dt, age) => {
      const a = age * T.speed;
      if (a > 1.6) return false;
      for (const c of cones) { const pop = a < 0.25 ? easeOut(a / 0.25) : 1; c.s.sx = c.s.sy = pop; c.s.mat.opacity = a > 1.3 ? (1.6 - a) / 0.3 : 1; c.s.roll = Math.sin(a * 6 + c.ph) * 0.15; c.s.mesh.position.copy(c.at).add(V(0, Math.sin(a * 5 + c.ph) * 0.01, 0)); c.s.face(); }
      return true;
    });
    for (const c of cones) c.s.dispose();
  };

  // key_bonus: blacktop — the painted key lights up and a "+$2" pops over the dice inside it.
  // opts.dice: indices of the last set's dice resting inside (table results: zones.key).
  E.key_bonus = async ({ dice = null, amount = 2 } = {}) => {
    const poly = T.zonePoly('key');
    const ps = T.dicePositions(T.lastSet());
    const at = (dice && dice.length ? dice.map((i) => ps[i]).filter(Boolean) : ps)[0] || (poly ? V(poly.reduce((s, p) => s + p[0], 0) / poly.length, 0, poly.reduce((s, p) => s + p[1], 0) / poly.length) : boardPoint());
    T.sfx('money');
    burstAt(`IN THE KEY! +$${amount}`, at.clone().add(V(0, 0.22, 0)), { bg: '#E3A92B', color: '#111', size: 0.9 });
    if (!poly) return;
    const pts = poly.map(([x, z]) => V(x, 0.003, z));
    await T.overlayDraw(0.9, (g, k) => {
      g.globalAlpha = (1 - k) * (0.6 + 0.4 * Math.sin(k * 30));
      g.beginPath(); pts.forEach((p, i) => { const s = toScreen(p); i ? g.lineTo(s.x, s.y) : g.moveTo(s.x, s.y); }); g.closePath();
      g.lineWidth = 9; g.strokeStyle = '#111'; g.stroke(); g.lineWidth = 5; g.strokeStyle = '#FFD84A'; g.stroke();
    });
  };

  // ---- re-roll decorations (called by table.rerollDice) ------------------------------------
  // returns a promise that resolves when the physical re-roll should start
  async function rerollFx(kind, k, idx, startPhysics) {
    const ps = T.dicePositions(k);
    const at = (i) => (ps[i] || boardPoint()).clone();
    if (kind === 'broom') {
      const i0 = idx[0] ?? 0;
      const p = at(i0);
      // the broom comes in from the die's side of the board and sweeps it towards the middle
      const seatSide = p.x > 0 ? 'right' : 'left';
      const right = V(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
      const dirSign = seatSide === 'left' ? 1 : -1;
      return E.broom({ seat: seatSide, target: { x: p.x, z: p.z }, onHit: () => startPhysics({ style: 'sweep', dir: { x: right.x * dirSign, z: right.z * dirSign } }) });
    }
    if (kind === 'glitch' || kind === 'lag') {
      E.lag({ dur: 0.9 });
      for (const i of idx) { const p = at(i); for (let n = 0; n < 10; n++) P.sparkle.spawn({ x: p.x + rnd(-0.05, 0.05), y: p.y + rnd(0, 0.08), z: p.z, size: 0.04, size1: 0, life: 0.35, frame: 1, color: lin(n % 2 ? '#FF3E9A' : '#6FD3B4') }); }
      await T.wait(0.25);
      startPhysics({ style: 'blink' });
      return;
    }
    if (kind === 'whistle') { E.whistle({ seat: T.lastFxSeat || 'far' }); await T.wait(0.3); startPhysics({ style: 'hop' }); return; }
    if (kind === 'jinx') {
      T.sfx('zap');
      for (const i of idx) { const p = at(i); for (let n = 0; n < 12; n++) P.wisp.spawn({ x: p.x, y: p.y + 0.03, z: p.z, vx: rnd(-0.3, 0.3), vy: rnd(0.2, 0.5), vz: rnd(-0.3, 0.3), drag: 2, size: 0.06, size1: 0.02, life: 0.7, frame: n % 3, vr: 5 }); }
      startPhysics({ style: 'hop' });
      return;
    }
    // 'auto' (blessed free re-roll), 'mulligan', default
    T.sfx(kind === 'auto' ? 'blessed' : 'pop');
    for (const i of idx) {
      const p = at(i);
      for (let n = 0; n < 14; n++) { const a = n / 14 * 6.28; P.sparkle.spawn({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.5, vy: rnd(0.2, 0.6), drag: 3, size: rnd(0.03, 0.05), size1: 0, life: 0.6, frame: kind === 'auto' ? 0 : 1, vr: 6 }); }
      P.glow.spawn({ x: p.x, y: p.y, z: p.z, size: 0.2, size1: 0.35, life: 0.35, alpha: 0.6, color: lin(kind === 'auto' ? '#FFD84A' : '#FFFFFF') });
    }
    if (kind === 'auto') burstAt('LUCKY!', at(idx[0] ?? 0).add(V(0, 0.2, 0)), { bg: '#FFD84A', color: '#111', size: 0.75 });
    if (kind === 'mulligan') burstAt('MULLIGAN!', at(idx[0] ?? 0).add(V(0, 0.2, 0)), { bg: '#6FD3B4', color: '#111', size: 0.75 });
    startPhysics({ style: 'hop' });
  }

  // ---- public ---------------------------------------------------------------------------
  function update(dt, t) {
    for (const a of [...anims]) {
      a.age += dt;
      let alive = false;
      try { alive = a.fn(dt, a.age) !== false; } catch (e) { console.error(e); alive = false; }
      if (!alive) { anims.delete(a); a.res(); }
    }
    updateDecor(dt, t);
    for (const p of Object.values(P)) p.update(dt);
    if (billP) billP.update(dt);
  }
  return {
    names: FX_NAMES,
    run(name, opts = {}) {
      name = fxCanon(name);
      const fn = E[name];
      if (!fn) { console.warn('[fx] unknown effect', name); return Promise.resolve(null); }
      if (opts.seat) T.lastFxSeat = opts.seat;
      return Promise.resolve().then(() => fn(opts)).then((r) => r || {}).catch((e) => { console.error('[fx]', name, e); return {}; });
    },
    rerollFx,
    update,
    burst, burstAt, flash, rings, speedLines,
    setHeat(who, lvl) { lvl = clamp(Math.round(lvl || 0), 0, 3); if (lvl) heat.set(who, lvl); else heat.delete(who); return lvl; },
    getHeat(who) { return heat.get(who) || 0; },
    get jinx() { return decor.jinx; },
    get smoke() { return decor.smoke; },
    blessSet(k, dur = 1.6) { decor.blessed.set(k, T.now() + dur); },
    tag(k, name, color) {
      let tg = tags.get(k);
      if (!tg) { const el = document.createElement('div'); el.className = 'ce-tag'; layer.appendChild(el); tg = { el, rot: rnd(-5, 5) }; tags.set(k, tg); }
      tg.el.textContent = name; tg.el.style.background = color || '#FBF1DE';
      tg.el.style.opacity = '0';
    },
    clearTags() { for (const tg of tags.values()) tg.el.remove(); tags.clear(); },
    onClear() { if (decor.jinx) E.jinx({ on: false }); decor.blessed.clear(); },
    P,
  };
}

function injectStyle(fontUrl) {
  if (document.getElementById('ce-fx-style')) return;
  const s = document.createElement('style');
  s.id = 'ce-fx-style';
  s.textContent = `
@font-face{font-family:"CeeFX";src:url(${fontUrl}) format("woff2");font-display:swap}
.ce-fx{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:4}
.ce-burst{position:absolute;transform:translate(-50%,-50%);font-family:"CeeFX","Bangers",Impact,sans-serif;white-space:nowrap;
  letter-spacing:.04em;line-height:1;padding:.55em .8em;will-change:transform,opacity}
.ce-burst b{position:relative;display:block;color:var(--c);-webkit-text-stroke:.07em #111;paint-order:stroke fill;
  text-shadow:.06em .07em 0 #111;font-weight:normal}
.ce-burst i{position:absolute;inset:-8% -6%;clip-path:var(--clip)}
.ce-burst .ce-star-k{background:#111;transform:scale(1.06) translate(3px,4px)}
.ce-burst .ce-star{background:var(--bg);background-image:radial-gradient(rgba(17,17,17,.22) 22%,transparent 23%);background-size:7px 7px}
.ce-burst.ce-rgb b{color:#FBF1DE;-webkit-text-stroke:0;text-shadow:-.08em 0 0 #FF2A6D,.08em 0 0 #05D9E8,0 .05em 0 #111}
.ce-vig{position:absolute;inset:0;opacity:0;--vc:rgba(110,30,200,.85);background:radial-gradient(ellipse at 50% 55%,transparent 42%,var(--vc) 100%)}
.ce-flash{position:absolute;inset:0;opacity:0;background:#fff}
.ce-tag{position:absolute;left:0;top:0;font-family:"CeeFX","Bangers",Impact,sans-serif;font-size:clamp(13px,3.2vmin,20px);letter-spacing:.05em;
  color:#111;border:3px solid #111;border-radius:6px;padding:1px 7px 0;box-shadow:3px 3px 0 #111;white-space:nowrap;transition:opacity .2s}
.ce-polaroid{position:absolute;left:50%;top:50%;background:#FBF1DE;padding:10px 10px 0;border:3px solid #111;box-shadow:8px 10px 0 rgba(17,17,17,.55)}
.ce-polaroid canvas{display:block;width:100%;height:auto;border:2px solid #111;filter:contrast(1.08) saturate(1.15)}
.ce-pcap{font-family:"CeeFX","Bangers",Impact,sans-serif;font-size:clamp(16px,4vmin,28px);text-align:center;padding:6px 0 8px;color:#111;letter-spacing:.05em}
.ce-spin{position:absolute;left:50%;top:58%;width:44px;height:44px;margin:-22px;border-radius:50%;border:6px solid rgba(251,241,222,.35);border-top-color:#FBF1DE;
  animation:ce-spin .6s linear infinite;opacity:0;transition:opacity .1s;box-shadow:0 0 0 3px #111 inset}
@keyframes ce-spin{to{transform:rotate(360deg)}}
`;
  document.head.appendChild(s);
}
