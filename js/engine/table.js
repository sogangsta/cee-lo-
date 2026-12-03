// CEE-LO-FI — the 3D table. Public API: see js/engine/API.md (SPEC.md §ENGINE + SPEC_PASS1 §7).
//   const table = await createTable(containerEl, { levelUrl, castUrl });
//   classic: setSeats, setPose, leaveSeat, rollFor, playerRoll, tossBill, payPot, clearDice,
//            anchorOnScreen, on/off
//   pass 1 : rollMany, rerollDice, fx, setHeat, setCrowd, arrive, setPhysics, setSticky,
//            feetOnScreen, setSpeed, audio
//
// How it hangs together: the level painting (or its _loop.mp4) is the backdrop. A pinhole camera
// is solved so the cardboard's 4 painted corners line up with a real size_m rectangle on the
// ground (y=0). The visible window is a rectangle in *image pixels* ("view rect"); both the
// backdrop (an ortho camera in image-pixel space) and the 3D camera (setViewOffset) use the same
// rect every frame, so zooming / screen-shake crop painting and 3D identically and never drift.
import * as THREE from '../../vendor/three.module.js';
import { solveCamera, applyCamera } from './camera.js';
import { DicePhysics } from './dice.js';
import { DiceView, blobTexture } from './diceView.js';
import { haptics } from './haptics.js';
import { sfx } from './sfx.js';
import { audio } from './audio.js';
import { getAudio } from './audioCtx.js';
import { createFX, FX_NAMES, FX_ALIAS, fxCanon } from './fx.js';
import { createCrowd } from './crowd.js';
import { createBackdrop } from './backdrop.js';
import { Post } from './post.js';
import { Overlay2D } from './overlay.js';
import { setOverrides, spriteTex } from './textures.js';
import { parseFlick, flickThrow, predictLanding } from './flick.js';

const SITE = new URL('../../', import.meta.url);          // site root (…/site/)
const url = (p) => new URL(p, SITE).href;
const PLACEHOLDER_LEVEL = new URL('./placeholder/bbq_yard.json', import.meta.url).href;

const DIE_M = 0.1;            // die edge in metres (chunky comic dice)
const SQUAT_H = 0.95;         // world height (m) of a squatting rival cut-out (whole image height)
const POSE_SCALE = { idle: 1, shake: 1, trash: 1, win: 1.28, broke: 1.28 }; // standing poses are taller
const BILL_W = 0.2;           // bill card width (m)
const POT_CENTRE = [0, -0.22];// pot pile centre on the cardboard, fraction of [W, D] (far half)
const PAPER = 0xfbf1de;
const ZOOM_HOLD = 0.7;        // seconds held on the result (pass 1: shorter)
const BEAT_WINDOW = 0.09;     // ±s an impulse counts as on the beat
const PHYS_QUIRKS = { ball: 0.25, wind: 0.3, train: 0.15, pedestrian: 0.35, hydraulics: 0.3, bus: 0.2 };

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const now = () => performance.now() / 1000;

async function getJSON(u) {
  try { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) return null; return await r.json(); } catch (_) { return null; }
}
const texLoader = new THREE.TextureLoader();
function loadTex(u) {
  return new Promise((res) => texLoader.load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, () => res(null)));
}

// ---------------------------------------------------------------------------------------------
export async function createTable(container, { levelUrl = 'assets/levels/bbq_yard.json', castUrl = 'assets/data/cast.json', autoSfx = true,
  videoUrl = undefined, autoMusic = true, speed: speed0 = 1, audioBase = null } = {}) {
  if (audioBase) audio.setBase(audioBase);
  // ---- data -------------------------------------------------------------------------------
  let level = await getJSON(url(levelUrl));
  let bgTex = level ? await loadTex(url(level.image)) : null;
  if (!level || !bgTex) {
    console.warn('[table] level', levelUrl, level ? 'image missing' : 'json missing', '- using engine placeholder');
    level = await getJSON(PLACEHOLDER_LEVEL);
    bgTex = await loadTex(url(level.image));
  }
  const levelName = (level.name || String(levelUrl).split('/').pop().replace(/\.json$/i, '')) || 'bbq_yard';
  const cast = (await getJSON(url(castUrl))) || {};
  const fxIndex = await getJSON(url('assets/fx/index.json'));
  if (Array.isArray(fxIndex)) setOverrides(fxIndex, url('assets/fx/'));
  const IW = level.width, IH = level.height;
  const [BW, BD] = level.cardboard.size_m;
  bgTex.anisotropy = 4;
  let speed = clamp(+speed0 || 1, 0.25, 4), physSpeed = 1;

  // ---- renderer ---------------------------------------------------------------------------
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(PAPER, 1);
  renderer.autoClear = false;
  const canvas = renderer.domElement;
  canvas.className = 'ce-canvas';
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none' });
  container.appendChild(canvas);
  const overlay = new Overlay2D(container);
  const post = new Post();

  // backdrop: quad covering the image in image-pixel space (x right, y down => -y up)
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(0, IW, 0, -IH, -1, 1);
  const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(IW, IH), new THREE.MeshBasicMaterial({ map: bgTex, depthTest: false, depthWrite: false }));
  bgQuad.position.set(IW / 2, -IH / 2, 0);
  bgScene.add(bgQuad);
  const backdrop = createBackdrop({ bgScene, bgQuad, IW, IH, level,
    videoUrl: videoUrl === null ? null : url(videoUrl || level.loop || level.video || `assets/levels/${levelName}_loop.mp4`) });

  // 3D scene + solved camera
  const scene = new THREE.Scene();
  const sol = solveCamera(level.cardboard.corners_px, [BW, BD], IW, IH);
  if (sol.rms > 6) console.warn('[table] camera solve rms', sol.rms.toFixed(1), 'px — check corners_px order (FL, FR, NR, NL)');
  const cam = new THREE.PerspectiveCamera(50, IW / IH, 0.02, 60);
  applyCamera(cam, sol, IW, IH);
  const baseCam = cam.clone();             // full-image camera (no view offset) for image-px maths
  applyCamera(baseCam, sol, IW, IH);

  scene.add(new THREE.HemisphereLight(0xfff6e6, 0x8a6a5a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-1.2, 3, 1.6);
  scene.add(sun);

  // ---- helpers: image px <-> world <-> screen ---------------------------------------------
  const _v = new THREE.Vector3();
  const _ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function imgToGround(u, v) {
    _ray.setFromCamera(new THREE.Vector2(u / IW * 2 - 1, 1 - v / IH * 2), baseCam);
    const p = new THREE.Vector3();
    return _ray.ray.intersectPlane(ground, p) ? p : null;
  }
  function worldToImg(p) { _v.copy(p).project(baseCam); return { x: (_v.x + 1) / 2 * IW, y: (1 - _v.y) / 2 * IH, z: _v.z }; }
  let cssW = 1, cssH = 1;
  function worldToScreen(p) { _v.copy(p).project(cam); return { x: (_v.x + 1) / 2 * cssW, y: (1 - _v.y) / 2 * cssH }; }
  function camDepth(p) { _v.copy(p).applyMatrix4(baseCam.matrixWorldInverse); return -_v.z; }
  const polyToDie = (poly) => (Array.isArray(poly) ? poly.map(([u, v]) => imgToGround(u, v)).filter(Boolean).map((p) => [p.x / DIE_M, p.z / DIE_M]) : null);

  // ---- view rects (image px) -------------------------------------------------------------
  const corners = level.cardboard.corners_px;
  const cx0 = Math.min(...corners.map((c) => c[0])), cx1 = Math.max(...corners.map((c) => c[0]));
  const cy0 = Math.min(...corners.map((c) => c[1])), cy1 = Math.max(...corners.map((c) => c[1]));
  // essentials that should stay in frame: the cardboard plus the squatting rivals' heads
  let headY = cy0 - 0.38 * IH;
  for (const s of level.seats || []) if (s.height_px) headY = Math.min(headY, s.anchor_px[1] - s.height_px);
  const ess = { x0: Math.max(0, cx0 - 0.1 * IW), x1: Math.min(IW, cx1 + 0.1 * IW), y0: Math.max(0, headY - 0.03 * IH), y1: Math.min(IH, cy1 + 0.025 * IH) };
  let base = { x: 0, y: 0, w: IW, h: IH };
  function computeBase() {
    const a = cssW / cssH;
    const ecx = (ess.x0 + ess.x1) / 2, ecy = (ess.y0 + ess.y1) / 2;
    let w, h, x, y;
    if (a >= IW / IH) { // wide: full width, crop top/bottom around the essentials
      w = IW; h = IW / a; x = 0;
      y = clamp(ecy - h / 2, 0, IH - h);
    } else {
      h = IH; w = IH * a;
      if (w >= ess.x1 - ess.x0) { x = clamp(ecx - w / 2, 0, IW - w); y = 0; }
      else { // portrait: fit the essentials' width, letterbox top/bottom with paper
        w = Math.min(IW, (ess.x1 - ess.x0) * 1.02); h = w / a;
        x = clamp(ecx - w / 2, 0, IW - w); y = IH / 2 - h / 2;
      }
    }
    base = { x, y, w, h };
  }

  function resize() {
    const r = container.getBoundingClientRect();
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    renderer.setSize(cssW, cssH, false);
    overlay.resize(cssW, cssH);
    computeBase();
  }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(container);

  // ---- events ----------------------------------------------------------------------------
  const listeners = {};
  const emit = (ev, data) => (listeners[ev] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });
  const impactHooks = new Set();
  const sfxName = (n, o) => (autoSfx ? audio.sfx(n, o) : false);

  // ---- shake (view-rect jolts) -----------------------------------------------------------
  const shake = { amp: 0, rumbleAmp: 0, rumbleUntil: 0, bounceAmp: 0, bounceT: -10 };
  const shakeApi = {
    kick(a = 0.5) { shake.amp = Math.max(shake.amp, clamp(a, 0, 1.5)); },
    rumble(a = 0.3, dur = 2) { shake.rumbleAmp = a; shake.rumbleUntil = now() + dur / speed; },
    bounce(a = 1) { shake.bounceAmp = a; shake.bounceT = now(); },
  };

  // ---- dice ------------------------------------------------------------------------------
  const setOwner = [];          // set index -> 'player' | seatId
  let lastSet = 0;
  const roller = () => setOwner[lastSet] || null;
  let margin = level.arena_margin_m ? {
    x: (level.arena_margin_m.x ?? 0.2) / DIE_M, far: (level.arena_margin_m.far ?? 0.1) / DIE_M, near: (level.arena_margin_m.near ?? 0.18) / DIE_M,
  } : undefined;
  // pools (poolparty): dice that sail off the far edge must be able to reach the water, so the
  // invisible back wall moves to just past the pool's nearest edge (unless the level pins it)
  const pools = [level.pool_poly_px, ...(Array.isArray(level.pools_px) ? level.pools_px : [])].map(polyToDie).filter((p) => p && p.length >= 3);
  if (pools.length && !(level.arena_margin_m && level.arena_margin_m.far != null)) {
    const halfD = BD / 2 / DIE_M;
    let zNear = -Infinity;
    for (const poly of pools) for (const [, z] of poly) if (z < -halfD && z > zNear) zNear = z;
    if (zNear > -Infinity) margin = { x: 2, near: 1.8, ...(margin || {}), far: Math.min(14, Math.max(1, -zNear - halfD + 3)) };
  }
  const physics = new DicePhysics({
    halfW: BW / 2 / DIE_M, halfD: BD / 2 / DIE_M, margin,
    onImpact: (e) => {
      const who = e.ball ? 'ball' : (setOwner[e.set] || null);
      const hit = { surface: e.surface, v: e.v, index: e.index, set: e.set, kind: e.kind, roller: who };
      for (const h of impactHooks) { try { h(e); } catch (_) {} }
      if (e.ball) return;
      emit('diceHit', hit);
      if (autoSfx) audio.sfx('dice_hit_' + (e.surface === 'wall' ? 'concrete' : e.surface), { v: e.v, vol: 0.25 + 0.75 * Math.min(1, e.v / 14) });
      if (who === 'player') haptics.land(e.v);
      if (e.v > 6 && physics.time - physics.throwTime < 1.6) shake.amp = Math.max(shake.amp, clamp((e.v - 6) / 14, 0.15, 1));
    },
    onPool: (e) => {
      const p = new THREE.Vector3(e.pos.x * DIE_M, 0, e.pos.z * DIE_M);
      fx.run('splash', { at: { x: p.x, z: p.z }, scale: 1.8 }); // a die in the pool (far away: bigger splash)
      sfxName('crowd_ooh', { n: crowd ? Math.max(2, crowd.count) : 3, vol: 0.6 });
      emit('pool', { ...e, roller: setOwner[e.set] || null });
    },
  });
  physics.pools = pools;
  if (level.key_poly_px) { const k = polyToDie(level.key_poly_px); if (k && k.length >= 3) physics.zones.key = k; }
  const views = [];
  function ensureSet(k) { physics.ensureSet(k); while (views.length <= k) views.push(new DiceView(scene, DIE_M)); return k; }
  ensureSet(0);
  const dieWorld = (b) => new THREE.Vector3(b.position.x * DIE_M, b.position.y * DIE_M, b.position.z * DIE_M);
  function dicePositions(k) { const S = physics.sets[k]; if (!S || physics.setParked(k)) return []; return S.dice.filter((b) => b.position.y > -10).map(dieWorld); }
  function setOf(who) { for (let k = setOwner.length - 1; k >= 0; k--) if (setOwner[k] === who && !physics.setParked(k)) return k; return who === 'player' || who == null ? (physics.setParked(lastSet) ? null : lastSet) : null; }

  // ---- rivals ----------------------------------------------------------------------------
  const seatDefs = {};
  for (const s of level.seats || []) {
    const p = imgToGround(s.anchor_px[0], s.anchor_px[1]);
    if (!p) continue;
    let H = SQUAT_H * (s.scale_hint || 1);
    if (s.height_px) H = s.height_px * camDepth(p) / sol.focal;
    seatDefs[s.id] = { ...s, pos: p, H };
  }
  const blobTex = blobTexture();
  // cast.json entry, or conventional file names for characters whose art arrived before cast.json
  function castEntry(k) {
    const c = cast[k];
    if (c && c.poses && Object.keys(c.poses).length) return c;
    const poses = {};
    for (const p of ['idle', 'shake', 'trash', 'win', 'broke']) poses[p] = { src: `assets/chars/${k}_${p}.webp` };
    return { ...(c || {}), poses };
  }
  const rivals = new Map();
  const texCache = new Map();
  function poseTex(src) { if (!texCache.has(src)) texCache.set(src, loadTex(url(src))); return texCache.get(src); }
  const camRight = () => new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();

  class Rival {
    constructor(seatId, charKey, firstPose = 'idle') {
      this.seatId = seatId; this.char = charKey;
      this.def = seatDefs[seatId];
      this.data = castEntry(charKey);
      this.group = new THREE.Group();
      this.group.position.copy(this.def.pos);
      this.mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, depthWrite: true });
      this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
      this.mesh.visible = false;
      this.mesh.renderOrder = 2;
      this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.55 }));
      this.shadow.rotation.x = -Math.PI / 2;
      this.shadow.position.y = 0.002;
      this.shadow.scale.set(this.def.H * 0.62, this.def.H * 0.3, 1);
      this.shadow.visible = false;
      this.group.add(this.mesh, this.shadow);
      scene.add(this.group);
      this.phase = Math.random() * 6.28;
      this.pop = -10; this.walk = null; this.rattle = 0; this.rattleUntil = 0; this.hopAmp = 0; this.hopT = -10;
      this.geoms = {};
      this.pose = null;
      this.setPose(firstPose, false);
    }
    async setPose(pose, popIt = true) {
      const pd = this.data.poses[pose] || this.data.poses.idle;
      if (!pd) return;
      this.pose = pose;
      const tex = await poseTex(pd.src);
      if (!tex || this.pose !== pose || this.dead) return;
      if (!this.geoms[pose]) {
        const w = pd.w || tex.image.width, h = pd.h || tex.image.height;
        const [fx0, fy] = pd.foot_px || [w / 2, h];
        const g = new THREE.PlaneGeometry(w / h, 1);
        g.translate((w / 2 - fx0) / h, (fy - h / 2) / h, 0); // origin at the foot pixel
        this.geoms[pose] = g;
      }
      this.mesh.geometry = this.geoms[pose];
      this.mat.map = tex; this.mat.needsUpdate = true;
      this.scaleK = POSE_SCALE[pose] || 1;
      this.mesh.visible = this.shadow.visible = true;
      if (popIt) { this.pop = now(); if (pose !== 'idle') sfxName('pop', { vol: 0.5 }); } // settling back to idle bounces silently
    }
    update(t, dt) {
      const H = this.def.H * (this.scaleK || 1);
      // squash & stretch pop (damped spring), idle breathing bob, rattle jiggle while shaking
      let sy = 1 + 0.012 * Math.sin(t * 2.6 + this.phase), sx = 1 - 0.006 * Math.sin(t * 2.6 + this.phase);
      const pt = t - this.pop;
      if (pt >= 0 && pt < 0.8) { const k = -0.16 * Math.exp(-pt * 7) * Math.cos(pt * 24); sy *= 1 + k; sx *= 1 - k * 0.6; }
      let roll = 0.015 * Math.sin(t * 1.3 + this.phase), lift = 0;
      const rat = Math.max(this.rattle, t < this.rattleUntil ? this.rattleAmp : 0);
      if (rat > 0) { roll += (Math.random() - 0.5) * 0.06 * rat; lift = Math.random() * 0.012 * rat; }
      const ht = t - this.hopT;
      if (ht >= 0 && ht < 0.5) lift += this.hopAmp * Math.sin(ht / 0.5 * Math.PI);
      if (this.walk) {
        const w = this.walk; w.t += dt * speed;
        const hop = Math.abs(Math.sin(w.t * 9));
        if (w.target) { // arriving
          const d = w.target.clone().sub(this.group.position); d.y = 0;
          const L = d.length(), step = w.speed * dt * speed;
          if (L <= step || w.t > 8) {
            this.group.position.copy(w.target); this.walk = null;
            this.setPose('idle'); fx.P.puff && dust(this.group.position, 6);
            sfxName('poof');
            w.resolve();
          } else this.group.position.addScaledVector(d.normalize(), step);
        } else {
          this.group.position.addScaledVector(w.dir, w.speed * Math.min(1, w.t * 2) * dt * speed);
        }
        lift = hop * 0.05; roll = Math.sin(w.t * 9) * 0.08; sy *= 1 - 0.05 * (1 - hop);
        if (this.walk && !w.target) {
          const sp = worldToImg(this.group.position);
          const half = H * sol.focal / Math.max(0.2, camDepth(this.group.position)) * 0.5;
          const off = sp.x < base.x - half || sp.x > base.x + base.w + half;
          if (off || w.t > 6) { this.remove(); w.resolve(); return; }
        }
      }
      this.mesh.quaternion.copy(cam.quaternion);
      if (roll) this.mesh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
      this.mesh.position.y = lift;
      this.mesh.scale.set(H * sx, H * sy, 1);
      this.shadow.material.opacity = 0.5 * (1 - lift * 6);
    }
    headWorld() {
      const H = this.def.H * (this.scaleK || 1);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      return this.group.position.clone().addScaledVector(up, H * 0.97);
    }
    remove() { this.dead = true; scene.remove(this.group); this.mat.dispose(); this.shadow.material.dispose(); if (rivals.get(this.seatId) === this) rivals.delete(this.seatId); }
  }
  function dust(at, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28;
      fx.P.puff.spawn({ x: at.x, y: 0.03, z: at.z, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.35, vy: 0.12, drag: 3, size: 0.08, size1: 0.22, life: 0.6, frame: i % 3, alpha: 0.85 });
    }
  }

  // ---- bills / pot -----------------------------------------------------------------------
  const billTex = {};
  await Promise.all([1, 5, 10, 20].map(async (v) => {
    let t = await loadTex(url(`assets/ui/bill_${v}.webp`));
    if (!t) {
      try {
        const m = await import('../game/bills.js');
        t = new THREE.CanvasTexture(m.billCanvas(v)); t.colorSpace = THREE.SRGBColorSpace;
      } catch (_) { t = null; }
    }
    if (t) t.anisotropy = 4;
    billTex[v] = t;
  }));
  function billGeo(aspect) {
    const g = new THREE.PlaneGeometry(BILL_W, BILL_W * aspect, 6, 2);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (BILL_W / 2); p.setY(i, 0.006 * x * x); } // slight curl
    g.computeVertexNormals();
    return g;
  }
  const billGeos = {};
  const pot = []; // {mesh, value}
  const potCentre = new THREE.Vector3(POT_CENTRE[0] * BW, 0, POT_CENTRE[1] * BD);
  function makeBill(v) {
    const tex = billTex[v];
    const aspect = tex && tex.image ? tex.image.height / tex.image.width : 0.47;
    if (!billGeos[v]) billGeos[v] = billGeo(aspect);
    const mesh = new THREE.Mesh(billGeos[v], new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    mesh.renderOrder = 1;
    return mesh;
  }

  const tweens = new Set();
  function tween(dur, fn) {
    return new Promise((resolve) => tweens.add({ t: 0, dur, fn, resolve }));
  }
  const wait = (s) => tween(s, () => {});
  const until = (cond, maxS) => new Promise((res) => { const t0 = now(); const f = () => { if (cond() || now() - t0 > maxS) res(); else setTimeout(f, 30); }; f(); });

  function seatOrigin(id) {
    if (id === 'player') return cam.position.clone().add(new THREE.Vector3(0, -0.45, -0.25).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sol.euler.yaw, 0))));
    const r = rivals.get(id) || null;
    const p = r ? r.group.position.clone() : (seatDefs[id] ? seatDefs[id].pos.clone() : potCentre.clone());
    // hands are out in front of the body, towards the board
    const toC = new THREE.Vector3(-p.x, 0, -p.z).normalize();
    return p.addScaledVector(toC, 0.18).setY(0.42);
  }

  async function tossBill(from, value) {
    const v = [1, 5, 10, 20].includes(+value) ? +value : 1;
    const mesh = makeBill(v);
    const start = seatOrigin(from);
    const ang = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * 0.11;
    const end = potCentre.clone().add(new THREE.Vector3(Math.cos(ang) * rad * 1.4, 0.002 + pot.length * 0.0016, Math.sin(ang) * rad));
    const yaw0 = Math.random() * 6.28, yaw1 = yaw0 + (Math.random() - 0.5) * 5;
    const spinX = (Math.random() - 0.5) * 1.2;
    mesh.position.copy(start);
    scene.add(mesh);
    pot.push({ mesh, value: v });
    sfxName('bill_whoosh');
    const peak = 0.28 + Math.random() * 0.12;
    await tween(0.62 + Math.random() * 0.12, (k) => {
      const e = easeOut(k);
      mesh.position.lerpVectors(start, end, e);
      mesh.position.y = start.y + (end.y - start.y) * e + peak * 4 * e * (1 - e);
      mesh.rotation.set(spinX * (1 - e) * Math.sin(k * 12), yaw0 + (yaw1 - yaw0) * e, 0.25 * (1 - e) * Math.cos(k * 9));
    });
    mesh.rotation.set((Math.random() - 0.5) * 0.04, yaw1, (Math.random() - 0.5) * 0.04);
    haptics.bill();
  }

  async function payPot(to) {
    if (!pot.length) return;
    const bills = pot.splice(0);
    const target = to === 'player'
      ? cam.position.clone().add(new THREE.Vector3(0, -0.35, -0.4).applyQuaternion(cam.quaternion))
      : seatOrigin(to).setY(0.3);
    sfxName('pot_sweep');
    if (to === 'player') haptics.potWin();
    // gather into a stack first, then whoosh to the winner
    await Promise.all(bills.map((b, i) => {
      const s = b.mesh.position.clone();
      return tween(0.25, (k) => { b.mesh.position.lerpVectors(s, potCentre.clone().setY(0.01 + i * 0.002), smooth(k)); });
    }));
    await Promise.all(bills.map(async (b, i) => {
      await wait(i * 0.035);
      const s = b.mesh.position.clone(), r0 = b.mesh.rotation.y;
      await tween(0.5, (k) => {
        const e = smooth(k);
        b.mesh.position.lerpVectors(s, target, e);
        b.mesh.position.y += 0.18 * 4 * e * (1 - e);
        b.mesh.rotation.y = r0 + e * 3;
        b.mesh.scale.setScalar(1 - 0.5 * e * e);
      });
      scene.remove(b.mesh); b.mesh.material.dispose();
    }));
  }
  // remove one bill from the pot pile (value preferred, else the top one); null if empty
  function takeBill(value) {
    if (!pot.length) return null;
    let i = value != null ? pot.map((b) => b.value).lastIndexOf(+value) : -1;
    if (i < 0) i = pot.length - 1;
    return pot.splice(i, 1)[0];
  }
  function disposeBill(b) { scene.remove(b.mesh); b.mesh.material.dispose(); }
  // a bill leaves the pot: to a seat ('player' | seatId) or 'away' ({dir} world vector)
  async function stealBill(value, to, { dir = null } = {}) {
    const b = takeBill(value);
    if (!b) return 0;
    const s = b.mesh.position.clone();
    let target;
    if (to === 'away') target = s.clone().addScaledVector(dir || camRight(), 2.2).setY(0.9);
    else if (to === 'player') target = cam.position.clone().add(new THREE.Vector3(0, -0.35, -0.4).applyQuaternion(cam.quaternion));
    else target = seatOrigin(to).setY(0.35);
    sfxName('bill_whoosh');
    const r0 = b.mesh.rotation.clone();
    await tween(to === 'away' ? 0.9 : 0.6, (k) => {
      const e = to === 'away' ? k * k : smooth(k);
      b.mesh.position.lerpVectors(s, target, e);
      b.mesh.position.y += 0.25 * 4 * e * (1 - e);
      b.mesh.rotation.set(r0.x + k * 6, r0.y + k * 4, r0.z + k * 3);
    });
    disposeBill(b);
    return b.value;
  }

  // ---- zoom ------------------------------------------------------------------------------
  const zoom = { t: 0, goal: 0, rect: null, holdUntil: 0, settled: false, active: false };
  function diceBoxImg() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
    for (const S of physics.sets) for (const b of S.dice) {
      if (b.position.y < -10) continue;
      const p = worldToImg(dieWorld(b));
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); n++;
    }
    return n ? { x0, y0, x1, y1 } : null;
  }
  function targetRect() {
    const bb = diceBoxImg();
    if (!bb) return null;
    const a = cssW / cssH;
    const pad = 70;
    let w = Math.max((bb.x1 - bb.x0 + pad * 2) * 1.5, (bb.y1 - bb.y0 + pad * 2) * 1.5 * a, base.w * 0.4);
    w = Math.min(w, base.w * 0.72);
    const h = w / a;
    // keep inside the base view (and inside the painting vertically when letterboxed)
    const lx0 = base.x, lx1 = base.x + base.w;
    const ly0 = Math.max(base.y, Math.min(0, base.y + base.h - h)), ly1 = Math.min(base.y + base.h, Math.max(IH, ly0 + h));
    const x = clamp((bb.x0 + bb.x1) / 2 - w / 2, lx0, lx1 - w);
    const y = clamp((bb.y0 + bb.y1) / 2 - h * 0.52, ly0, Math.max(ly0, ly1 - h));
    return { x, y, w, h };
  }
  function updateZoom(dt, t) {
    if (zoom.active) {
      if (!zoom.settled) {
        const el = physics.time - physics.throwTime;
        const sp = physics.maxSpeed();
        if (el > 0.45) zoom.goal = Math.max(zoom.goal, clamp((11 - sp) / 9, 0, 1));
      } else if (t > zoom.holdUntil) { zoom.goal = 0; zoom.active = false; }
      const tr = targetRect();
      if (tr) {
        if (!zoom.rect) zoom.rect = tr;
        const f = 1 - Math.exp(-dt * 5 * speed);
        for (const k of ['x', 'y', 'w', 'h']) zoom.rect[k] += (tr[k] - zoom.rect[k]) * f;
      }
    }
    if (physics.parked) zoom.goal = 0;
    const rate = (zoom.goal > zoom.t ? 3.0 : 2.4) * speed;
    zoom.t += (zoom.goal - zoom.t) * (1 - Math.exp(-dt * rate));
    if (zoom.t < 0.002 && zoom.goal === 0) { zoom.t = 0; if (!zoom.active) zoom.rect = null; }
  }
  function currentRect(t) {
    let r = base;
    if (zoom.rect && zoom.t > 0) {
      const e = smooth(clamp(zoom.t, 0, 1));
      r = { x: base.x + (zoom.rect.x - base.x) * e, y: base.y + (zoom.rect.y - base.y) * e, w: base.w + (zoom.rect.w - base.w) * e, h: base.h + (zoom.rect.h - base.h) * e };
    } else r = { ...base };
    let amp = shake.amp;
    if (t < shake.rumbleUntil) amp += shake.rumbleAmp * (0.6 + 0.4 * Math.sin(t * 37) * Math.sin(t * 13));
    if (amp > 0.01) {
      const px = 5 * amp * (r.w / cssW);
      r.x += (Math.random() - 0.5) * 2 * px; r.y += (Math.random() - 0.5) * 2 * px;
    }
    const bt = t - shake.bounceT;
    if (bt >= 0 && bt < 0.7) r.y += shake.bounceAmp * 18 * (r.w / cssW) * Math.exp(-bt * 6) * Math.cos(bt * 24);
    return r;
  }
  function settleZoom() { zoom.settled = true; zoom.goal = 1; zoom.holdUntil = now() + (ZOOM_HOLD + Math.max(0, 0.6 - zoom.t)) / speed; }

  // ---- rolls -----------------------------------------------------------------------------
  function parkOthers(keep) { for (let k = 0; k < physics.sets.length; k++) if (!keep.includes(k)) { physics.parkSet(k); if (views[k]) views[k].setTint(null); } fx.clearTags(); }
  function quirkLater(quirk) {
    quirk = quirk && fxCanon(quirk);
    if (!quirk || !(quirk in PHYS_QUIRKS) && !FX_NAMES.includes(quirk)) return;
    const d = PHYS_QUIRKS[quirk] ?? 0.2;
    physics.holdRolling(d + 0.3);
    setTimeout(() => fx.run(quirk), d * 1000 / speed);
  }
  async function runRoll(who, k, doThrow, { quirk } = {}) {
    ensureSet(k);
    setOwner[k] = who; lastSet = k;
    zoom.active = true; zoom.settled = false; zoom.goal = 0; zoom.rect = null;
    const heat = fx.getHeat(who);
    if (heat) sfxName('heat_fire', { vol: 0.5 + heat * 0.15 });
    const pr = doThrow();
    quirkLater(quirk);
    const res = await pr;
    if (res.reason === 'parked') return { dice: res.faces, offBoard: true, cocked: true, reason: 'cleared' };
    settleZoom();
    const out = resultOf(res);
    emit('settled', { ...out, roller: who, set: k });
    return out;
  }
  const resultOf = (res) => ({ dice: res.faces.slice(), offBoard: !!res.offBoard, cocked: !!res.cocked, reason: res.reason || '',
    sticky: res.sticky || [], zones: res.zones || {}, pool: res.pool || [] });

  async function rollFor(seatId, { quirk = null, tint = false } = {}) {
    if (seatId === 'player') { // auto throw from the near edge (no hold/flick UI): GAME auto-play / tests
      for (let i = 0; i < 3; i++) { sfxName('dice_rattle', { intensity: 0.35 }); await wait(0.1); }
      sfxName('throw');
      parkOthers([0]); views[0].setTint(null);
      return runRoll('player', 0, () => physics.throwPlayer(0.3 + Math.random() * 0.45, { aim: (Math.random() - 0.5) * 0.6, set: 0 }), { quirk });
    }
    const r = rivals.get(seatId);
    const def = seatDefs[seatId];
    const prevPose = r ? r.pose : null;
    if (r) { r.setPose('shake'); r.rattle = 1; }
    for (let i = 0; i < 4; i++) { sfxName('dice_rattle', { intensity: 0.35 }); await wait(0.12 + Math.random() * 0.04); }
    if (r) r.rattle = 0;
    sfxName('throw');
    const p = (r ? r.group.position : def ? def.pos : new THREE.Vector3(0, 0, -1));
    const seat = { x: p.x / DIE_M, z: p.z / DIE_M };
    parkOthers([0]);
    views[0].setTint(tint && r ? accentOf(seatId) : null);
    const result = runRoll(seatId, 0, () => physics.throwFromSeat(seat, 0.3 + Math.random() * 0.35, { set: 0 }), { quirk });
    if (r) setTimeout(() => { if (r.pose === 'shake') r.setPose(prevPose && prevPose !== 'shake' ? prevPose : 'idle'); }, 350 / speed);
    return result;
  }

  const accentOf = (seat) => { const r = rivals.get(seat); const c = r && cast[r.char]; return (c && c.accent) || '#FBF1DE'; };
  const nameOf = (seat) => {
    if (seat === 'player') return 'YOU';
    const r = rivals.get(seat); const c = r && cast[r.char];
    return (c && c.name) || (r ? r.char.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) : seat);
  };

  // tints for concurrent sets: each roller's accent, but two sets that would look alike (e.g. Glitch's
  // hot pink and Hot Hand's mauve both boost to pink) get a distinct palette colour instead
  const TINT_SPARE = ['#6FD3B4', '#E3A92B', '#5BB8E8', '#B05FD6', '#7CC243', '#D8432E', '#FF3E9A', '#8F9098'];
  function tintHue(hex) { const c = new THREE.Color(hex), h = {}; c.getHSL(h); return h.s < 0.12 ? -1 : h.h; }
  function tintClash(a, b) { const ha = tintHue(a), hb = tintHue(b); if (ha < 0 || hb < 0) return ha === hb; const d = Math.abs(ha - hb); return Math.min(d, 1 - d) < 0.07; }
  function distinctTints(cols) {
    const out = [];
    for (const c of cols) {
      let pick = c;
      if (out.some((o) => tintClash(o, pick))) pick = TINT_SPARE.find((sp) => !out.some((o) => tintClash(o, sp))) || c;
      out.push(pick);
    }
    return out;
  }

  // concurrent rival rolls: every set thrown together, tinted to its roller, with name tags
  async function rollMany(list, { quirk = null, tint = true, tags = true } = {}) {
    const items = (list || []).map((x) => (typeof x === 'string' ? { seat: x } : x)).filter((x) => x && x.seat && (x.seat === 'player' || seatDefs[x.seat] || rivals.get(x.seat)));
    if (!items.length) return [];
    if (items.length === 1 && items[0].seat !== 'player') { const r = await rollFor(items[0].seat, { quirk }); return [{ seat: items[0].seat, ...r }]; }
    items.forEach((_, k) => ensureSet(k));
    parkOthers([]);
    const rs = items.map((it) => rivals.get(it.seat)).filter(Boolean);
    const prev = rs.map((r) => r.pose);
    for (const r of rs) { r.setPose('shake'); r.rattle = 1; }
    for (let i = 0; i < 4; i++) { sfxName('dice_rattle', { intensity: 0.45 }); await wait(0.11 + Math.random() * 0.04); }
    for (const r of rs) r.rattle = 0;
    zoom.active = true; zoom.settled = false; zoom.goal = 0; zoom.rect = null;
    const proms = [];
    const tints = distinctTints(items.map((it) => (it.seat === 'player' ? '#FBF1DE' : accentOf(it.seat))));
    for (let k = 0; k < items.length; k++) {
      const seatId = items[k].seat;
      setOwner[k] = seatId; lastSet = k;
      views[k].setTint(tint && seatId !== 'player' ? tints[k] : null, 0.55);
      if (tags) fx.tag(k, nameOf(seatId), tints[k]);
      sfxName('throw');
      if (seatId === 'player') proms.push(physics.throwPlayer(0.3 + Math.random() * 0.4, { aim: (Math.random() - 0.5) * 0.6, set: k }));
      else {
        const r = rivals.get(seatId);
        const p = r ? r.group.position : seatDefs[seatId].pos;
        proms.push(physics.throwFromSeat({ x: p.x / DIE_M, z: p.z / DIE_M }, 0.3 + Math.random() * 0.3, { set: k }));
      }
      if (fx.getHeat(seatId)) sfxName('heat_fire');
      if (k < items.length - 1) await wait(0.07);
    }
    rs.forEach((r, i) => setTimeout(() => { if (r.pose === 'shake') r.setPose(prev[i] && prev[i] !== 'shake' ? prev[i] : 'idle'); }, 350 / speed));
    quirkLater(quirk);
    const first = await Promise.all(proms);
    if (first.some((r) => r.reason === 'parked')) return items.map((it) => ({ seat: it.seat, dice: [0, 0, 0], offBoard: true, cocked: true, reason: 'cleared' }));
    // a late set can knock an early one: let everything come to rest, then read every set again
    await until(() => physics.maxSpeed() < 0.2 || physics.parked, 1.5);
    const out = items.map((it, k) => {
      const r0 = first[k];
      const keep = ['out', 'pool', 'timeout'].includes(r0.reason);
      return { seat: it.seat, ...resultOf(keep ? r0 : physics.read(k)) };
    });
    settleZoom();
    out.forEach((o, k) => emit('settled', { ...o, roller: o.seat, set: k }));
    return out;
  }

  // re-roll some dice of the latest (or a given roller's) set, with a decoration
  async function rerollDice(indices, { fx: kind = 'auto', seat = null } = {}) {
    const k = seat != null ? setOf(seat) : lastSet;
    const idx = (Array.isArray(indices) ? indices : [indices]).map(Number).filter((i) => i >= 0 && i < 3);
    if (k == null || physics.setParked(k) || !idx.length) {
      const r = k != null && !physics.setParked(k) ? physics.read(k) : { faces: [0, 0, 0], offBoard: true, cocked: true, reason: 'nodice' };
      return { ...resultOf(r), rerolled: [] };
    }
    const who = setOwner[k];
    zoom.active = true; zoom.settled = false;
    zoom.goal = Math.min(zoom.goal, 0.5);
    let start; const started = new Promise((r) => { start = r; });
    let fired = false;
    const startPhysics = (o = {}) => { if (fired) return; fired = true; start(physics.reroll(k, idx, o)); };
    const safety = setTimeout(() => startPhysics({ style: 'hop' }), 3500);
    fx.rerollFx(kind, k, idx, startPhysics);
    const res = await started;
    clearTimeout(safety);
    if (!res || res.reason === 'parked') return { dice: [0, 0, 0], offBoard: true, cocked: true, reason: 'cleared', rerolled: idx };
    settleZoom();
    const out = { ...resultOf(res), rerolled: idx };
    emit('settled', { ...out, roller: who, set: k, reroll: true });
    return out;
  }

  // ---- player hold / shake / throw UI --------------------------------------------------------
  injectStyle(url('fonts/bangers.woff2'));
  const ui = document.createElement('div');
  ui.className = 'ce-ui';
  ui.innerHTML = `<div class="ce-zone"></div><img class="ce-hand" alt="" draggable="false"><canvas class="ce-hintc"></canvas><div class="ce-flickcue"><i></i><i></i><i></i></div>
<div class="ce-beat"><i class="ce-beat-ring"></i><i class="ce-beat-ring ce-r2"></i><span class="ce-pips"></span></div>
<button class="ce-blow" type="button" aria-label="Blow on the dice"><svg viewBox="0 0 24 24" width="22" height="22"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="#FBF1DE" stroke="#111" stroke-width="2"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke="#111" stroke-width="2.2" stroke-linecap="round"/></svg><span>BLOW</span><i class="ce-blow-meter"></i></button>
<div class="ce-hold"><span class="ce-hold-big">SHAKE</span><span class="ce-hold-small">THEN FLICK</span></div>`;
  container.appendChild(ui);
  const fxLayer = document.createElement('div');
  fxLayer.className = 'ce-fx';
  container.appendChild(fxLayer);
  const handEl = ui.querySelector('.ce-hand');
  // trajectory hint canvas: inside the UI layer, above the hand (the overlay canvas sits below it)
  const hintC = ui.querySelector('.ce-hintc'), hintG = hintC.getContext('2d');
  let hintDirty = false, hintFreeze = false; // hintFreeze: tests (synthetic samples, slow headless frames)
  const holdBtn = ui.querySelector('.ce-hold');
  const zone = ui.querySelector('.ce-zone');
  const cueEl = ui.querySelector('.ce-flickcue');
  const holdBig = holdBtn.querySelector('.ce-hold-big'), holdSmall = holdBtn.querySelector('.ce-hold-small');
  const setHoldText = (a, b) => { holdBig.textContent = a; holdSmall.textContent = b; };
  const beatEl = ui.querySelector('.ce-beat');
  const beatRings = ui.querySelectorAll('.ce-beat-ring');
  const pipsEl = ui.querySelector('.ce-pips');
  const blowBtn = ui.querySelector('.ce-blow');
  const blowMeter = ui.querySelector('.ce-blow-meter');
  const handSrc = { shake: url('assets/ui/hand_shake.webp'), throw: url('assets/ui/hand_throw.webp') };
  new Image().src = handSrc.throw;
  handEl.src = handSrc.shake;
  handEl.onerror = () => { handEl.style.visibility = 'hidden'; };
  const hand = { state: 'hidden', y: 1.1, jolt: 0, t0: 0, dx: 0, dy: 0 };

  const sh = { held: false, energy: 0, motion: false, lastRattle: 0, pa: null, lastMotionT: 0, samples: [], startT: 0,
    imp: [], lastImp: 0, armed: true, grav: null, pdir: null, opts: {}, pointerId: null, started: false, lastShakeT: -10, grab: null, hint: null, upHist: [] };
  // one discrete shake peak at performance time `tms` (ms): judged against the beat
  function impulse(tms) {
    const t = tms / 1000;
    if (t - sh.lastImp < 0.12) return;
    sh.lastImp = t;
    if (!sh.opts.beat) return;
    const off = audio.beatOffset(tms);
    const hit = Math.abs(off) <= sh.opts.window;
    sh.imp.push({ off, hit });
    const pip = document.createElement('i'); pip.className = hit ? 'ce-hit' : 'ce-miss';
    pipsEl.appendChild(pip); while (pipsEl.children.length > 8) pipsEl.firstChild.remove();
    beatEl.classList.remove('ce-flash-hit', 'ce-flash-miss'); void beatEl.offsetWidth;
    beatEl.classList.add(hit ? 'ce-flash-hit' : 'ce-flash-miss');
    if (hit && autoSfx) audio.sfx('on_beat', { vol: 0.6 });
    emit('beatImpulse', { hit, offset: off });
  }
  function onMotion(e) {
    if (!playerPending || sh.throwing) return;
    const lin = e.acceleration && e.acceleration.x != null ? e.acceleration : null;
    const a = lin || e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const tt = now();
    const dt = sh.lastMotionT ? clamp(tt - sh.lastMotionT, 0.005, 0.1) : 0.016;
    sh.lastMotionT = tt;
    if (sh.pa) {
      const j = Math.hypot(a.x - sh.pa.x, a.y - sh.pa.y, a.z - sh.pa.z);
      if (j > 0.5) sh.motion = true;
      shakeInput(clamp(j / 22, 0, 1), dt, { x: a.x - sh.pa.x, y: 0, z: a.y - sh.pa.y });
    }
    sh.pa = { x: a.x, y: a.y, z: a.z };
    // beat impulses: peaks of linear acceleration (gravity removed with a slow average if needed)
    let m;
    if (lin) m = Math.hypot(a.x, a.y, a.z);
    else {
      const g = sh.grav || (sh.grav = { x: a.x, y: a.y, z: a.z });
      const k = 1 - Math.exp(-dt * 3); g.x += (a.x - g.x) * k; g.y += (a.y - g.y) * k; g.z += (a.z - g.z) * k;
      m = Math.hypot(a.x - g.x, a.y - g.y, a.z - g.z);
    }
    if (sh.armed && m > 11) { sh.armed = false; impulse(e.timeStamp || performance.now()); }
    else if (m < 5) sh.armed = true;
    // world-up component of the phone's own acceleration (gravity direction from the raw sensor):
    // a phone tossed upward at release adds loft to the flick (see letGo)
    const aig = e.accelerationIncludingGravity;
    if (aig && aig.x != null) {
      let gx, gy, gz, lx, ly, lz;
      if (lin) { gx = aig.x - lin.x; gy = aig.y - lin.y; gz = aig.z - lin.z; lx = lin.x; ly = lin.y; lz = lin.z; }
      else { const g = sh.grav; gx = g.x; gy = g.y; gz = g.z; lx = aig.x - g.x; ly = aig.y - g.y; lz = aig.z - g.z; }
      const gl = Math.hypot(gx, gy, gz);
      if (gl > 5) {
        const up = (lx * gx + ly * gy + lz * gz) / gl; // accelerationIncludingGravity points "up" at rest
        sh.upHist.push({ t: tt, up }); while (sh.upHist.length && tt - sh.upHist[0].t > 0.35) sh.upHist.shift();
      }
    }
  }
  // peak upward phone acceleration (m/s²) over the last 0.25 s
  function tossUp() { const t = now(); let m = 0; for (const s of sh.upHist) if (t - s.t < 0.25) m = Math.max(m, s.up); return m; }
  // shaking jumbles the dice in the hand (their orientations + the spin they leave with)
  function shakeInput(intensity, dt, dir = null) {
    sh.energy = clamp(sh.energy * Math.exp(-dt * 0.7) + intensity * dt * 1.6, 0, 1);
    const tt = now();
    if (intensity > 0.3 && tt - sh.lastRattle > 0.09) {
      if (!sh.started) startShake();
      sh.lastShakeT = tt;
      let d = null;
      if (dir) { const L = Math.hypot(dir.x, dir.z) || 1; d = { x: dir.x / L, y: 0, z: dir.z / L }; }
      physics.jumble(0, 0.3 + intensity * 0.7, d);
      sh.lastRattle = tt;
      sfxName('dice_rattle', { intensity });
      haptics.rattle(intensity);
      hand.jolt = Math.max(hand.jolt, 0.4 + intensity * 0.6);
    }
  }
  window.addEventListener('devicemotion', onMotion);

  // --- blow on the dice (mic only after an explicit tap on BLOW) ---
  const blow = { taps: [], blown: false, stream: null, analyser: null, buf: null, fbuf: null, acc: 0, quiet: 0, level: 0, requesting: false };
  function markBlown(how) {
    if (blow.blown || !playerPending) return;
    blow.blown = true;
    blowBtn.classList.add('ce-blown');
    blowBtn.querySelector('span').textContent = 'BLOWN!';
    sfxName('blow'); setTimeout(() => sfxName('blessed'), 200);
    haptics.vibrate([20, 40, 20]);
    const b = blowBtn.getBoundingClientRect(), c = container.getBoundingClientRect();
    fx.burst('PHOO!', b.left - c.left + b.width / 2, b.top - c.top - 30, { bg: '#6FD3B4', color: '#111', size: 0.7 });
    emit('blow', { how });
  }
  async function startMic() {
    if (blow.stream || blow.requesting || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    blow.requesting = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (!playerPending) { stream.getTracks().forEach((t) => t.stop()); return; }
      const A = getAudio();
      blow.stream = stream;
      const src = A.ctx.createMediaStreamSource(stream);
      const an = A.ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.2;
      src.connect(an);
      blow.analyser = an; blow.src = src;
      blow.buf = new Float32Array(an.fftSize); blow.fbuf = new Float32Array(an.frequencyBinCount);
      blowBtn.classList.add('ce-listening');
    } catch (_) { blowBtn.classList.add('ce-nomic'); }
    finally { blow.requesting = false; }
  }
  function stopMic() {
    if (blow.stream) blow.stream.getTracks().forEach((t) => t.stop());
    if (blow.src) try { blow.src.disconnect(); } catch (_) {}
    blow.stream = blow.analyser = blow.src = null;
    blowBtn.classList.remove('ce-listening');
  }
  function updateBlow(dt) {
    const an = blow.analyser;
    if (!an || blow.blown) { blowMeter.style.transform = `scaleY(${blow.blown ? 1 : 0})`; return; }
    an.getFloatTimeDomainData(blow.buf);
    let s = 0; for (let i = 0; i < blow.buf.length; i++) s += blow.buf[i] * blow.buf[i];
    const rms = Math.sqrt(s / blow.buf.length);
    an.getFloatFrequencyData(blow.fbuf);
    // broadband: spectral flatness over ~150 Hz – 6 kHz (breath noise is flat, voices are peaky)
    const sr = an.context.sampleRate, bin = sr / an.fftSize;
    const i0 = Math.max(1, Math.floor(150 / bin)), i1 = Math.min(blow.fbuf.length - 1, Math.floor(6000 / bin));
    let lsum = 0, asum = 0, n = 0;
    for (let i = i0; i <= i1; i++) { const p = Math.pow(10, blow.fbuf[i] / 10) + 1e-12; lsum += Math.log(p); asum += p; n++; }
    const flat = n ? Math.exp(lsum / n) / (asum / n) : 0;
    const blowing = rms > 0.06 && flat > 0.12;
    if (blowing) { blow.acc += dt; blow.quiet = 0; } else { blow.quiet += dt; if (blow.quiet > 0.15) blow.acc = Math.max(0, blow.acc - dt * 2); }
    blow.level += (clamp(rms * 6, 0, 1) - blow.level) * 0.3;
    blowMeter.style.transform = `scaleY(${Math.max(blow.level, blow.acc / 0.4).toFixed(2)})`;
    if (blow.acc >= 0.4) markBlown('mic');
  }
  blowBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!playerPending || blow.blown) return;
    audio.unlock();
    const t = now();
    blow.taps = blow.taps.filter((x) => t - x < 1.5); blow.taps.push(t);
    blowBtn.classList.remove('ce-tap'); void blowBtn.offsetWidth; blowBtn.classList.add('ce-tap');
    sfxName('blow', { vol: 0.5 });
    startMic(); // permission prompt only ever comes from this tap
    if (blow.taps.length >= 3) markBlown('taps');
  });

  let playerPending = null;
  // The player's throw is a skill (results stay 100% physics):
  //  SHAKE  - hold anywhere on the table and/or shake the phone: jumbles the dice in the hand
  //           (beat impulses are judged here). Desktop: hold + wiggle the mouse.
  //  FLICK  - swipe up and let go: direction = aim, speed = power, stroke length = arc, bend = side spin.
  //           Releasing without a flick keeps the dice in the hand.
  function playerRoll(opts = {}) {
    if (playerPending) return playerPending.promise;
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    const beatOpt = opts.beat;
    sh.opts = {
      beat: !!beatOpt, window: (beatOpt && typeof beatOpt === 'object' && beatOpt.window) || (typeof beatOpt === 'number' ? beatOpt : BEAT_WINDOW),
      allowBlow: !!opts.allowBlow, energyScale: opts.energyScale ?? 1, quirk: opts.quirk || null,
      hint: clamp(opts.hint ?? 0.7, 0, 1),
    };
    playerPending = { promise, resolve };
    Object.assign(sh, { held: false, energy: 0, motion: false, pa: null, lastMotionT: 0, samples: [], startT: now(), lastRattle: 0, imp: [], lastImp: 0,
      armed: true, grav: null, pdir: null, pointerId: null, started: false, throwing: false, lastShakeT: -10, grab: null, hint: null, upHist: [] });
    physics.pickUp(0);
    holdBtn.classList.add('ce-show'); holdBtn.classList.remove('ce-down');
    setHoldText('SHAKE', 'THEN FLICK');
    zone.classList.add('ce-on');
    beatEl.classList.toggle('ce-show', sh.opts.beat);
    pipsEl.innerHTML = '';
    Object.assign(blow, { taps: [], blown: false, acc: 0, level: 0 });
    blowBtn.classList.remove('ce-blown', 'ce-listening', 'ce-nomic');
    blowBtn.querySelector('span').textContent = 'BLOW';
    blowBtn.classList.toggle('ce-show', sh.opts.allowBlow);
    hand.state = 'ready'; handEl.src = handSrc.shake;
    return promise;
  }
  function startShake() {
    if (sh.started) return;
    sh.started = true;
    sfx.unlock(); audio.unlock();
    physics.park();
    fx.clearTags();
    emit('shakeStart', {});
  }
  // finger down: grab the dice (shake phase while held)
  function grab(e) {
    if (!playerPending || sh.held || sh.throwing) return;
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      DeviceMotionEvent.requestPermission().catch(() => {});
    }
    startShake();
    sh.held = true;
    sh.samples = [];
    if (e) { const s0 = { t: e.timeStamp / 1000, x: e.clientX, y: e.clientY }; sh.samples.push(s0); sh.grab = s0; }
    holdBtn.classList.add('ce-down');
    setHoldText('FLICK', 'UP TO THROW');
    hand.state = 'shake';
  }
  function addSample(e) {
    const tt = e.timeStamp / 1000;
    const last = sh.samples[sh.samples.length - 1];
    if (last && tt <= last.t) return;
    sh.samples.push({ t: tt, x: e.clientX, y: e.clientY });
    if (sh.samples.length > 90) sh.samples.shift();
    if (last && !sh.motion) {
      const d = Math.max(0.008, tt - last.t);
      const vx = (e.clientX - last.x) / d, vy = (e.clientY - last.y) / d;
      const sp = Math.hypot(vx, vy);
      shakeInput(clamp(sp / 2600, 0, 1) * 0.8, d, { x: vx / (sp || 1), z: vy / (sp || 1) });
      // beat impulses on touch/desktop: each direction reversal of a shaking drag
      if (sp > 250) {
        const dir = { x: vx / sp, y: vy / sp };
        if (sh.pdir && dir.x * sh.pdir.x + dir.y * sh.pdir.y < -0.3) impulse(e.timeStamp);
        sh.pdir = dir;
      }
    }
  }
  function endHold() {
    sh.held = false; sh.pointerId = null;
    holdBtn.classList.remove('ce-down');
  }
  // finger up: a flick throws; no flick = dice stay in the hand
  function letGo() {
    if (!sh.held) return;
    const unit = Math.min(cssW, cssH);
    const f = parseFlick(sh.samples, unit);
    const p = flickThrow(f, sh.energy);
    endHold();
    if (!p || !p.isThrow) {
      setHoldText('SHAKE', 'THEN FLICK');
      hand.state = 'ready';
      cueEl.classList.remove('ce-nudge'); void cueEl.offsetWidth; cueEl.classList.add('ce-nudge');
      emit('flickCancel', { flick: f });
      return;
    }
    p.fwd *= Math.sqrt(sh.opts.energyScale ?? 1); // boxcars' keys: a shaky hand throws weaker
    // tossing the phone upward with the flick lofts the dice (bounded: never more than a long lob)
    const toss = clamp((tossUp() - 4) / 12, 0, 1);
    if (toss > 0) { p.up += 2.5 * toss; p.arc = clamp(p.arc + toss * 0.5, 0, 1); }
    throwNow(() => physics.throwFlick(p, { set: 0 }), { energy: sh.energy, aim: p.yaw, power: p.power, arc: p.arc, curve: p.curve, toss });
  }
  async function throwNow(doThrow, info) {
    sh.throwing = true;
    const tt = now();
    // beat + blow verdicts (beat judged over the shake phase)
    const total = sh.imp.length, hits = sh.imp.filter((x) => x.hit).length;
    const onBeat = !!sh.opts.beat && total >= 4 && hits / total >= 0.7;
    const blown = !!blow.blown;
    const blessed = onBeat || blown;
    emit('shakeEnd', { ...info, onBeat, beatHits: hits, beatTotal: total, blown });
    holdBtn.classList.remove('ce-show', 'ce-down');
    zone.classList.remove('ce-on');
    beatEl.classList.remove('ce-show');
    blowBtn.classList.remove('ce-show');
    stopMic();
    hand.state = 'throw'; hand.t0 = tt; handEl.src = handSrc.throw;
    sfxName('throw');
    haptics.throw();
    const pend = playerPending;
    parkOthers([0]);
    views[0].setTint(null);
    if (blessed) fx.blessSet(0, 3.5);
    const result = await runRoll('player', 0, doThrow, { quirk: sh.opts.quirk });
    playerPending = null;
    sh.throwing = false;
    if (blessed && result.reason !== 'cleared') fx.run('blessed', { who: 'player' });
    const flick = info.power != null ? { power: +info.power.toFixed(2), aim: +info.aim.toFixed(3), arc: +info.arc.toFixed(2), curve: +info.curve.toFixed(2), toss: +(info.toss || 0).toFixed(2), shake: +(info.energy || 0).toFixed(2) } : null;
    pend.resolve({ ...result, onBeat, blessed, blown, beatHits: hits, beatTotal: total, flick });
  }
  // classic energy throw (debug / GAME auto-play): debug.press() then debug.release(energy, aim)
  async function release(energyOverride, aimOverride) {
    if (!playerPending || !sh.held) return;
    endHold();
    let energy = energyOverride ?? Math.max(sh.energy, 0.3), aim = aimOverride ?? 0;
    energy *= sh.opts.energyScale ?? 1;
    await throwNow(() => physics.throwPlayer(energy, { aim, set: 0 }), { energy, aim });
  }
  function press() { grab(null); }

  zone.addEventListener('pointerdown', (e) => {
    if (!playerPending || sh.pointerId != null || sh.throwing) return;
    e.preventDefault();
    try { zone.setPointerCapture(e.pointerId); } catch (_) {}
    sh.pointerId = e.pointerId;
    grab(e);
  });
  zone.addEventListener('pointermove', (e) => {
    if (!sh.held || e.pointerId !== sh.pointerId) return;
    const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    for (const ce of (evs && evs.length ? evs : [e])) addSample(ce);
  });
  zone.addEventListener('pointerup', (e) => { if (e.pointerId !== sh.pointerId) return; addSample(e); letGo(); });
  zone.addEventListener('pointercancel', (e) => { if (e.pointerId !== sh.pointerId) return; endHold(); hand.state = 'ready'; setHoldText('SHAKE', 'THEN FLICK'); });
  zone.addEventListener('contextmenu', (e) => e.preventDefault());

  // trajectory hint while the finger is down: the arc a release *right now* would fly
  const hintS = { fwd: 0, yaw: 0, up: 0, curve: 0, a: 0 };
  function renderHint() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr);
    if (hintC.width !== W || hintC.height !== H) { hintC.width = W; hintC.height = H; }
    if (hintDirty) { hintG.setTransform(1, 0, 0, 1, 0, 0); hintG.clearRect(0, 0, W, H); hintDirty = false; }
    if (!sh.held || !sh.opts.hint || !sh.samples.length) { hintS.a = 0; return; }
    hintG.setTransform(dpr, 0, 0, dpr, 0, 0);
    hintG.save();
    if (drawHint(hintG)) hintDirty = true;
    hintG.restore();
  }
  function drawHint(g) {
    // what a release *now* would throw: a finger that stopped moving adds a still sample at the
    // current time (no pointermove fires while it rests), so the hint fades when the flick stops
    const last = sh.samples[sh.samples.length - 1];
    const tn = hintFreeze ? last.t : now();
    const recent = sh.samples.filter((q) => tn - q.t < 0.45);
    if (tn - last.t > 0.04) recent.push({ t: tn, x: last.x, y: last.y });
    const f = parseFlick(recent, Math.min(cssW, cssH));
    const p = f && flickThrow(f, sh.energy);
    const target = p && p.isThrow ? 1 : 0;
    const k = 0.35;
    if (p && p.isThrow) { hintS.fwd += (p.fwd - hintS.fwd) * k; hintS.yaw += (p.yaw - hintS.yaw) * k; hintS.up += (p.up - hintS.up) * k; hintS.curve += (p.curve - hintS.curve) * k; }
    hintS.a += (target - hintS.a) * 0.2;
    const alpha = sh.opts.hint * hintS.a * clamp((hintS.fwd - 1.5) / 3, 0, 1);
    if (alpha < 0.03) return false;
    const L = predictLanding(hintS, { originZ: physics.halfD + 1.1 });
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = L.t * i / 16;
      const x = (L.dx * hintS.fwd - L.dz * L.lat) * t, z = physics.halfD + 1.1 + (L.dz * hintS.fwd + L.dx * L.lat) * t, y = 1.3 + L.vy * t - 22.5 * t * t;
      pts.push(worldToScreen(new THREE.Vector3(x * DIE_M, Math.max(0, y) * DIE_M, z * DIE_M)));
    }
    // where the dice tend to come to rest: they skid/tumble on after the first bounce
    // (headless flick test: rest distance ≈ 1.5 × first-bounce distance from the hand)
    const oz = physics.halfD + 1.1;
    const R = { x: L.x * 1.5, z: oz + (L.z - oz) * 1.5 };
    const onBoard = Math.abs(R.x) < physics.halfW - 0.3 && Math.abs(R.z) < physics.halfD - 0.3;
    const col = onBoard ? '#6FD3B4' : '#FF3E9A';
    g.globalAlpha = alpha;
    for (let i = 2; i < pts.length; i++) {
      const r = 3 + 4 * (i / pts.length);
      g.beginPath(); g.arc(pts[i].x, pts[i].y, r + 2.5, 0, 6.283); g.fillStyle = '#111'; g.fill();
      g.beginPath(); g.arc(pts[i].x, pts[i].y, r, 0, 6.283); g.fillStyle = '#FBF1DE'; g.fill();
    }
    // skid: dashes along the ground from the first bounce to the rest estimate
    const gp = (x, z) => worldToScreen(new THREE.Vector3(x * DIE_M, 0.002, z * DIE_M));
    g.setLineDash([7, 7]); g.lineCap = 'round';
    const a0 = gp(L.x, L.z), a1 = gp(R.x, R.z);
    g.beginPath(); g.moveTo(a0.x, a0.y); g.lineTo(a1.x, a1.y);
    g.lineWidth = 6; g.strokeStyle = '#111'; g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#FBF1DE'; g.stroke();
    g.setLineDash([]);
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = i / 24 * 6.283;
      const q = gp(R.x + Math.cos(a) * 1.3, R.z + Math.sin(a) * 1.3);
      i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y);
    }
    g.lineWidth = 7; g.strokeStyle = '#111'; g.stroke();
    g.lineWidth = 4; g.strokeStyle = col; g.stroke();
    return true;
  }

  function updateHand(dt, t) {
    // hand size / place: ~64% of a landscape screen; in portrait sized by the width and kept left of
    // the HOLD / BLOW buttons; the flick cue sits just above the fist
    const hh = Math.round(Math.min(440, 0.64 * cssH, 0.65 * cssW)), portrait = cssH > cssW;
    if (hh !== hand.h || portrait !== hand.portrait) {
      hand.h = hh; hand.portrait = portrait;
      handEl.style.height = hh + 'px'; handEl.style.left = portrait ? '40%' : '58%';
      cueEl.style.bottom = Math.round(hh * 0.45 + 12) + 'px';
    }
    let target = 1.1;
    if (hand.state === 'ready') target = t - sh.lastShakeT < 0.8 ? 0.56 : sh.started ? 0.66 : 0.78; // phone shaking (no finger) lifts the hand
    if (hand.state === 'shake') target = 0.6; // fist + dice showing, the board's middle stays clear for the hint
    // while held the hand follows the finger a little (the dice are in it)
    let fdx = 0, fdy = 0;
    if (sh.held && sh.grab && sh.samples.length) { const q = sh.samples[sh.samples.length - 1]; fdx = clamp((q.x - sh.grab.x) * 0.3, -50, 50); fdy = clamp((q.y - sh.grab.y) * 0.2, -22, 30); }
    hand.dx += (fdx - hand.dx) * (1 - Math.exp(-dt * 18)); hand.dy += (fdy - hand.dy) * (1 - Math.exp(-dt * 18));
    cueEl.classList.toggle('ce-show', !!playerPending && !sh.throwing && (sh.held || sh.started));
    if (hand.state === 'throw') {
      const k = t - hand.t0;
      target = k < 0.22 ? 0.3 : 1.15;
      if (k > 0.9) hand.state = 'hidden';
    }
    // idle rattle while held without motion so it always feels alive
    if (hand.state === 'shake' && sh.held && !sh.motion && t - sh.lastRattle > 0.24) {
      sh.lastRattle = t; sfxName('dice_rattle', { intensity: 0.25 }); haptics.rattle(0.2); hand.jolt = Math.max(hand.jolt, 0.35);
    }
    hand.y += (target - hand.y) * (1 - Math.exp(-dt * (hand.state === 'throw' ? 14 : 9)));
    hand.jolt *= Math.exp(-dt * 9);
    const j = hand.jolt;
    const rx = (Math.random() - 0.5) * 30 * j, ry = (Math.random() - 0.5) * 22 * j, rr = (Math.random() - 0.5) * 14 * j;
    const shakeTilt = hand.state === 'shake' || t - sh.lastShakeT < 0.35 ? Math.sin(t * 22) * 4 * (0.3 + sh.energy) : 0;
    handEl.style.transform = `translate(calc(-50% + ${(rx + hand.dx).toFixed(1)}px), calc(${(hand.y * 100).toFixed(1)}% + ${(ry + hand.dy).toFixed(1)}px)) rotate(${(rr + shakeTilt - (hand.state === 'throw' ? 6 : 0) + hand.dx * 0.08).toFixed(1)}deg)`;
    handEl.style.opacity = hand.state === 'hidden' && hand.y > 1 ? '0' : '1';
    // beat ring: contracts onto the button exactly on the beat
    if (playerPending && sh.opts.beat && !sh.throwing) {
      const b = audio.beat;
      const s1 = 1 + 0.75 * (1 - b.phase), s2 = 1 + 0.75 * (1 - ((b.phase + 0.5) % 1));
      beatRings[0].style.transform = `scale(${s1.toFixed(3)})`; beatRings[0].style.opacity = (0.25 + 0.75 * b.phase).toFixed(2);
      beatRings[1].style.transform = `scale(${s2.toFixed(3)})`; beatRings[1].style.opacity = (0.15 + 0.35 * ((b.phase + 0.5) % 1)).toFixed(2);
      holdBtn.classList.toggle('ce-on-beat', b.phase < 0.12 || b.phase > 0.94);
      if (!b.hasMusic && sh.held && b.index !== sh.lastTick) { sh.lastTick = b.index; sfxName('beat_tick', { accent: b.index % 4 === 0, vol: 0.5 }); }
    }
  }

  // ---- wet / sauce decals -----------------------------------------------------------------
  const wet = [];
  function addWet(x, z, size) {
    if (Math.abs(x) > BW / 2 + 0.05 || Math.abs(z) > BD / 2 + 0.05 || wet.length > 60) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: spriteTex('wet'), transparent: true, depthWrite: false, opacity: 0.9 }));
    m.rotation.set(-Math.PI / 2, 0, Math.random() * 6.28); m.position.set(x, 0.0008, z); m.renderOrder = 0;
    scene.add(m); wet.push(m);
  }
  function clearWet() { for (const m of wet.splice(0)) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
  let stickyDecal = null, stickyZone = null;

  // ---- FX + crowd ------------------------------------------------------------------------
  let captureReq = null;
  const T = {
    scene, cam, layer: fxLayer, overlay, post,
    get cssW() { return cssW; }, get cssH() { return cssH; }, get speed() { return speed; }, get dpr() { return renderer.getPixelRatio(); },
    fontUrl: url('fonts/bangers.woff2'),
    worldToScreen, physics, DIE_M, BW, BD, billTex, blobTex,
    now, wait, haptics, shake: shakeApi,
    sfx: (n, o) => sfxName(n, o),
    setCount: () => physics.sets.length,
    setOwner: (k) => setOwner[k] || null,
    setSpeed: (k) => physics.maxSpeed(k),
    dicePositions,
    allDicePositions: () => physics.sets.flatMap((S, k) => dicePositions(k)),
    playerSet: () => setOf('player'),
    setOf, lastSet: () => lastSet,
    seatHead: (id) => (rivals.get(id) ? rivals.get(id).headWorld() : seatDefs[id] ? seatDefs[id].pos.clone().setY(SQUAT_H * 0.9) : null),
    seatHand: (id) => (seatDefs[id] || rivals.get(id) ? seatOrigin(id) : null),
    potTop: () => potCentre.clone().setY(pot.length ? pot[pot.length - 1].mesh.position.y + 0.01 : 0.01),
    takeBill, disposeBill, stealBill,
    onImpact: (fn) => { impactHooks.add(fn); return () => impactHooks.delete(fn); },
    hopRivals: (a) => { const t = now(); for (const r of rivals.values()) { r.hopAmp = a; r.hopT = t + Math.random() * 0.05; } },
    rattleRivals: (a, d) => { const t = now(); for (const r of rivals.values()) { r.rattleAmp = a; r.rattleUntil = t + d / speed; } },
    poolCentre: () => {
      if (!pools.length) return null;
      const p = pools[0]; let x = 0, z = 0; for (const [a, b] of p) { x += a; z += b; }
      return new THREE.Vector3(x / p.length * DIE_M, 0, z / p.length * DIE_M);
    },
    addWet, clearWet,
    hasRival: (id) => rivals.has(id),
    // polygon (metres, [[x,z]…]) of a named physics zone, e.g. 'key'
    zonePoly: (name) => (physics.zones[name] ? physics.zones[name].map(([x, z]) => [x * DIE_M, z * DIE_M]) : null),
    overlayDraw: (dur, draw) => new Promise((res) => overlay.add({ dur: dur / speed, draw: (g, k) => { draw(g, k); if (k >= 1) res(); } })),
    captureFrame: () => new Promise((res) => { captureReq = res; setTimeout(() => { if (captureReq === res) { captureReq = null; res(null); } }, 1500); }),
  };
  const fx = createFX(T);
  let crowd = null; const crowdQueue = [];
  createCrowd({ scene, level, imgToGround, camDepth, focal: sol.focal, cam, url, IW, IH, seatDefs, sfx: (n, o) => sfxName(n, o), topY: ess.y0 })
    .then((c) => { crowd = c; for (const [n, m] of crowdQueue.splice(0)) c.setCrowd(n, m); })
    .catch((e) => console.warn('[table] crowd unavailable', e));

  // ---- audio ------------------------------------------------------------------------------
  audio.init();
  audio.ambience(levelName);
  if (autoMusic) audio.playMusic(audio.mood || 'day');
  const offBeat = audio.onBeat((ev) => emit('beat', ev));
  const unlockOnce = () => { backdrop.tryPlay(); };
  window.addEventListener('pointerdown', unlockOnce, { capture: true, passive: true });

  // ---- main loop -------------------------------------------------------------------------
  let last = now(), running = true;
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const t = now();
    const dt = Math.min(0.05, t - last); last = t;
    physics.step(dt * physSpeed);
    for (let k = 0; k < views.length; k++) views[k].sync(physics.sets[k].dice);
    for (const tw of [...tweens]) {
      tw.t += dt * speed;
      const k = Math.min(1, tw.t / tw.dur);
      tw.fn(k);
      if (k >= 1) { tweens.delete(tw); tw.resolve(); }
    }
    for (const r of [...rivals.values()]) r.update(t, dt);
    audio.tick();
    const beat = audio.beat;
    if (crowd) crowd.update(dt, t, beat);
    fx.update(dt, t);
    backdrop.update(dt);
    updateZoom(dt, t);
    shake.amp *= Math.exp(-dt * 10);
    updateHand(dt, t);
    renderHint();
    if (playerPending) updateBlow(dt);
    const r = currentRect(t);
    cam.setViewOffset(IW, IH, r.x, r.y, r.w, r.h);
    bgCam.left = r.x; bgCam.right = r.x + r.w; bgCam.top = -r.y; bgCam.bottom = -(r.y + r.h);
    bgCam.updateProjectionMatrix();
    const usePost = post.active;
    try {
      if (usePost) post.begin(renderer);
      renderer.clear();
      renderer.render(bgScene, bgCam);
      renderer.clearDepth();
      renderer.render(scene, cam);
      if (usePost) post.end(renderer, t);
    } catch (e) {
      if (usePost) { console.warn('[table] post pass disabled', e); post.failed = true; renderer.setRenderTarget(null); }
      else throw e;
    }
    overlay.frame(dt);
    if (captureReq) {
      const res = captureReq; captureReq = null;
      try {
        const sc = Math.min(1, 960 / canvas.width);
        const c2 = document.createElement('canvas'); c2.width = Math.round(canvas.width * sc); c2.height = Math.round(canvas.height * sc);
        c2.getContext('2d').drawImage(canvas, 0, 0, c2.width, c2.height);
        res(c2);
      } catch (_) { res(null); }
    }
  }
  requestAnimationFrame(frame);

  // ---- public API ------------------------------------------------------------------------
  const table = {
    level, cast, levelName,
    get seats() { return Object.keys(seatDefs); },
    get quirks() { return Array.isArray(level.quirks) ? level.quirks.slice() : []; },
    setSeats(list) {
      const keep = new Set();
      for (const { seat, char } of list || []) {
        if (!seatDefs[seat]) { console.warn('[table] unknown seat', seat); continue; }
        keep.add(seat);
        const cur = rivals.get(seat);
        if (cur && cur.char === char && !cur.walk) continue;
        if (cur) cur.remove();
        rivals.set(seat, new Rival(seat, char));
      }
      for (const [id, r] of [...rivals]) if (!keep.has(id) && !r.walk) r.remove();
    },
    setPose(seatId, pose) { const r = rivals.get(seatId); if (r && !r.walk) r.setPose(pose); },
    leaveSeat(seatId) {
      const r = rivals.get(seatId);
      if (!r) return Promise.resolve();
      if (r.walk) return r.walk.promise;
      let resolve; const promise = new Promise((res) => { resolve = res; });
      const sx = worldToImg(r.group.position).x;
      const right = camRight();
      const goRight = seatId === 'far' ? Math.random() < 0.5 : sx > base.x + base.w / 2;
      const begin = () => { r.walk = { t: 0, dir: goRight ? right : right.clone().negate(), speed: 1.0, resolve, promise }; };
      if (r.pose !== 'broke') { r.setPose('broke'); setTimeout(begin, 650 / speed); } else setTimeout(begin, 200 / speed);
      return promise;
    },
    // walk-in: a new rival struts in from the nearest screen edge to `seat`, then squats (idle)
    arrive(seatId, char) {
      if (!seatDefs[seatId]) { console.warn('[table] arrive: unknown seat', seatId); return Promise.resolve(); }
      const cur = rivals.get(seatId); if (cur) cur.remove();
      const r = new Rival(seatId, char, castEntry(char).poses.win ? 'win' : 'idle');
      rivals.set(seatId, r);
      const target = seatDefs[seatId].pos.clone();
      const sx = worldToImg(target).x;
      const fromRight = seatId.startsWith('far') ? Math.random() < 0.5 : sx > base.x + base.w / 2;
      const dir = camRight().multiplyScalar(fromRight ? 1 : -1);
      const start = target.clone();
      for (let d = 0.4; d < 5; d += 0.2) {
        start.copy(target).addScaledVector(dir, d);
        const p = worldToImg(start);
        const half = r.def.H * 1.3 * sol.focal / Math.max(0.2, camDepth(start)) * 0.5;
        if (p.x < base.x - half || p.x > base.x + base.w + half) break;
      }
      r.group.position.copy(start);
      let resolve; const promise = new Promise((res) => { resolve = res; });
      r.walk = { t: 0, target, speed: 1.1, resolve, promise };
      return promise;
    },
    rollFor(seatId, opts) { return rollFor(seatId, opts); },
    rollMany,
    rerollDice,
    playerRoll,
    tossBill,
    payPot,
    clearDice() { physics.park(); zoom.active = false; zoom.goal = 0; for (const v of views) v.setTint(null); fx.clearTags(); fx.onClear(); },
    // CSS px relative to the container, zoom-aware. Clamped into the screen; unclamped in rawX/rawY.
    // Seats: top of the rival's head. 'pot': top of the bill pile. 'player': bottom centre.
    anchorOnScreen(id) {
      let p;
      if (id === 'pot') {
        const top = pot.length ? pot[pot.length - 1].mesh.position.y : 0;
        p = worldToScreen(potCentre.clone().setY(top + 0.04));
      } else if (id === 'player') p = { x: cssW / 2, y: cssH - Math.min(60, cssH * 0.12) };
      else if (rivals.get(id)) p = worldToScreen(rivals.get(id).headWorld());
      else if (seatDefs[id]) p = worldToScreen(seatDefs[id].pos.clone().setY(SQUAT_H));
      else p = { x: cssW / 2, y: cssH / 2 };
      return { x: clamp(p.x, 6, cssW - 6), y: clamp(p.y, 6, cssH - 6), rawX: p.x, rawY: p.y };
    },
    // where a rival's feet touch the ground (CSS px, zoom-aware) — for name plates
    feetOnScreen(id) {
      const r = rivals.get(id);
      const pos = r ? r.group.position : seatDefs[id] ? seatDefs[id].pos : null;
      if (!pos) return null;
      const p = worldToScreen(pos);
      return { x: p.x, y: p.y };
    },
    on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); return () => { listeners[ev] = listeners[ev].filter((f) => f !== fn); }; },
    off(ev, fn) { if (listeners[ev]) listeners[ev] = listeners[ev].filter((f) => f !== fn); },
    get potTotal() { return pot.reduce((s, b) => s + b.value, 0); },
    // ---- pass 1 ----
    fx(name, opts) { return fx.run(name, opts || {}); },
    fxNames: [...FX_NAMES, ...Object.keys(FX_ALIAS)], // canonical names + aliases (e.g. level quirk 'basketball' -> 'ball')
    setHeat(who, lvl) {
      const prev = fx.getHeat(who);
      const n = fx.setHeat(who, lvl);
      if (n > prev && setOf(who) != null) fx.run('heat_burst', { who });
      return n;
    },
    getHeat: (who) => fx.getHeat(who),
    setCrowd(n, mood) { if (crowd) return crowd.setCrowd(n, mood); crowdQueue.push([n, mood]); return n; },
    get crowd() { return crowd ? { count: crowd.count, max: crowd.max, mood: crowd.mood, art: crowd.usingArt } : { count: 0, max: 0, mood: 'bop', art: false }; },
    setPhysics(mods) {
      const m = mods || {};
      physics.setMods({ friction: m.friction ?? 0.3, slip: m.slip ?? 0 });
      if ((m.slip ?? 0) > 0) {
        const want = Math.round(4 + m.slip * 10);
        while (wet.length < want) addWet((Math.random() - 0.5) * BW * 0.9, (Math.random() - 0.5) * BD * 0.85, 0.12 + Math.random() * 0.16);
      } else if (!mods || mods.dry !== false) clearWet();
      return { ...physics.mods };
    },
    setSticky(zone) {
      if (stickyDecal) { scene.remove(stickyDecal); stickyDecal.geometry.dispose(); stickyDecal.material.dispose(); stickyDecal = null; }
      if (!zone) { physics.setSticky(null); stickyZone = null; return null; }
      const z = zone === true || zone === 'random'
        ? { x: (Math.random() - 0.5) * BW * 0.5, z: (Math.random() - 0.5) * BD * 0.45, r: 0.09 }
        : { x: +zone.x || 0, z: +zone.z || 0, r: +zone.r || 0.09 };
      physics.setSticky({ x: z.x / DIE_M, z: z.z / DIE_M, r: z.r / DIE_M });
      stickyDecal = new THREE.Mesh(new THREE.PlaneGeometry(z.r * 2.75, z.r * 2.75), new THREE.MeshBasicMaterial({ map: spriteTex('sauce'), transparent: true, depthWrite: false }));
      stickyDecal.rotation.set(-Math.PI / 2, 0, Math.random() * 6.28); stickyDecal.position.set(z.x, 0.001, z.z); stickyDecal.renderOrder = 0;
      scene.add(stickyDecal);
      stickyZone = z;
      return { ...z };
    },
    get sticky() { return stickyZone ? { ...stickyZone } : null; },
    // engine pacing: 1 = normal, 2 = twice as fast (tweens, zoom, holds, walks, FX). physics:true also
    // speeds up the dice simulation (tests only — changes the feel).
    setSpeed(s, { physics: ph = false } = {}) { speed = clamp(+s || 1, 0.25, 4); physSpeed = ph ? speed : 1; return speed; },
    get speed() { return speed; },
    audio,
    sfx, haptics,
    backdrop,
    destroy() { running = false; offBeat(); ro.disconnect(); window.removeEventListener('devicemotion', onMotion); window.removeEventListener('pointerdown', unlockOnce, { capture: true }); stopMic(); renderer.dispose(); canvas.remove(); ui.remove(); fxLayer.remove(); overlay.c.remove(); },
    // test / tuning hooks (not part of the game contract)
    debug: {
      physics, camera: cam, solve: sol, seatDefs, rivals, views, post, fx, overlay,
      get crowd() { return crowd; },
      get zoom() { return { t: zoom.t, goal: zoom.goal, rect: zoom.rect, base }; },
      worldToScreen, worldToImg, imgToGround,
      imgToScreen(u, v) { const r = currentRect(now()); return { x: (u - r.x) / r.w * cssW, y: (v - r.y) / r.h * cssH }; },
      get shakeState() { return sh; },
      press: () => press(null),
      impulse: (tms) => impulse(tms ?? performance.now()),
      blowTaps: () => { for (let i = 0; i < 3; i++) blowBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); },
      showBoard(on = true) {
        if (!this._board) {
          const g = new THREE.Group();
          const loop = (hw, hd, col) => {
            const geo = new THREE.BufferGeometry().setFromPoints([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => new THREE.Vector3(x, 0.003, z)));
            g.add(new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: col, depthTest: false })));
          };
          loop(BW / 2, BD / 2, 0xff00ff);
          const A = physics.arena;
          loop(A.xWall * DIE_M, (A.zFront - A.zBack) / 2 * DIE_M, 0x00aaff);
          g.children[1].position.z = (A.zFront + A.zBack) / 2 * DIE_M;
          for (const d of Object.values(seatDefs)) {
            const m = new THREE.Mesh(new THREE.SphereGeometry(0.02), new THREE.MeshBasicMaterial({ color: 0x00ff00, depthTest: false }));
            m.position.copy(d.pos); g.add(m);
          }
          g.renderOrder = 10;
          scene.add(g); this._board = g;
        }
        this._board.visible = on;
      },
      release: (energy, aim) => release(energy, aim),
      // synthetic flick straight into the mapping: {speed, aim, length, curve} (flick.js units)
      flick(f) { if (!playerPending) return null; if (!sh.held) grab(null); const p = flickThrow({ speed: 3.5, aim: 0, length: 0.35, curve: 0, ...f }, sh.energy); endHold(); if (!p.isThrow) return null; throwNow(() => physics.throwFlick(p, { set: 0 }), { energy: sh.energy, aim: p.yaw, power: p.power, arc: p.arc, curve: p.curve }); return p; },
      parseFlick: (samples) => parseFlick(samples, Math.min(cssW, cssH)),
      // drive the real finger path (grab -> samples -> letGo) with synthetic samples [{t (s), x, y}]
      // (CSS px). release:false leaves the finger down (trajectory hint visible). Returns the parse.
      gesture(samples, { release = true } = {}) {
        if (!playerPending || sh.throwing || !samples || !samples.length) return null;
        const ev = (s) => ({ timeStamp: s.t * 1000, clientX: s.x, clientY: s.y });
        const fresh = !sh.held;
        if (fresh) grab(ev(samples[0]));
        for (const s of fresh ? samples.slice(1) : samples) addSample(ev(s));
        const f = parseFlick(sh.samples, Math.min(cssW, cssH));
        if (release) letGo();
        return f;
      },
      get unit() { return Math.min(cssW, cssH); },
      set freezeHint(v) { hintFreeze = !!v; },
      dieScreen(i, k = 0) { const b = physics.sets[k].dice[i]; return worldToScreen(dieWorld(b)); },
    },
  };
  return table;
}

function injectStyle(fontUrl) {
  if (document.getElementById('ce-engine-style')) return;
  const s = document.createElement('style');
  s.id = 'ce-engine-style';
  s.textContent = `
@font-face{font-family:"CeeFX";src:url(${fontUrl}) format("woff2");font-display:swap}
.ce-ui{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5}
.ce-hand{position:absolute;left:58%;bottom:0;height:64%;max-height:440px;transform:translate(-50%,110%);transform-origin:50% 90%;
  filter:drop-shadow(0 6px 0 rgba(17,17,17,.25));user-select:none;-webkit-user-select:none;pointer-events:none;will-change:transform}
.ce-hold{--hs:clamp(96px,19vmin,150px);position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:var(--hs);height:var(--hs);
  border-radius:50%;border:5px solid #111;background:#E3A92B;color:#111;font-family:"Bangers","CeeFX","Bungee",Impact,"Arial Black",sans-serif;
  box-shadow:6px 7px 0 #111, inset 0 -8px 0 rgba(0,0,0,.12);display:none;flex-direction:column;align-items:center;justify-content:center;
  transform:rotate(-6deg);pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;
  background-image:radial-gradient(rgba(17,17,17,.18) 18%,transparent 19%);background-size:9px 9px;cursor:pointer;line-height:.9;letter-spacing:1px}
.ce-hold.ce-show{display:flex;animation:ce-pulse 1.1s ease-in-out infinite}
.ce-hintc{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ce-zone{position:absolute;inset:0;pointer-events:none;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.ce-zone.ce-on{pointer-events:auto;cursor:grab}
.ce-zone.ce-on:active{cursor:grabbing}
.ce-flickcue{position:absolute;left:50%;bottom:36%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;opacity:0;transition:opacity .25s;pointer-events:none}
.ce-flickcue.ce-show{opacity:.9}
.ce-flickcue i{display:block;width:26px;height:26px;border-left:7px solid #FBF1DE;border-top:7px solid #FBF1DE;transform:rotate(45deg);
  filter:drop-shadow(2px 0 0 #111) drop-shadow(-2px 0 0 #111) drop-shadow(0 2px 0 #111) drop-shadow(0 -2px 0 #111);animation:ce-cue 1s ease-in-out infinite}
.ce-flickcue i:nth-child(2){animation-delay:-.33s}.ce-flickcue i:nth-child(3){animation-delay:-.66s}
@keyframes ce-cue{0%{opacity:.15;transform:translateY(10px) rotate(45deg)}50%{opacity:1}100%{opacity:.15;transform:translateY(-10px) rotate(45deg)}}
.ce-flickcue.ce-nudge{animation:ce-nudge .5s ease-out}
@keyframes ce-nudge{0%,100%{transform:translateX(-50%)}25%{transform:translateX(-50%) translateY(-14px) scale(1.25)}}
.ce-hold.ce-down{background-color:#FF3E9A;animation:ce-rattle .09s linear infinite;box-shadow:2px 3px 0 #111}
.ce-hold.ce-on-beat{box-shadow:0 0 0 6px #FBF1DE,0 0 0 10px #111,6px 7px 0 10px rgba(17,17,17,.4)}
.ce-hold-big{font-size:clamp(26px,6vmin,44px);-webkit-text-stroke:1px #111;color:#FBF1DE;text-shadow:3px 3px 0 #111}
.ce-hold-small{font-size:clamp(13px,3vmin,19px);margin-top:3px}
@keyframes ce-pulse{0%,100%{transform:rotate(-6deg) scale(1)}50%{transform:rotate(-3deg) scale(1.07)}}
@keyframes ce-rattle{0%{transform:rotate(-8deg) translate(1px,0)}50%{transform:rotate(-4deg) translate(-1px,1px)}100%{transform:rotate(-8deg) translate(1px,0)}}
.ce-beat{--hs:clamp(96px,19vmin,150px);position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:var(--hs);height:var(--hs);display:none;pointer-events:none}
.ce-beat.ce-show{display:block}
.ce-beat-ring{position:absolute;inset:-6px;border-radius:50%;border:5px solid #FF3E9A;box-shadow:0 0 0 3px #111,inset 0 0 0 3px #111}
.ce-beat-ring.ce-r2{border-color:#6FD3B4}
.ce-beat.ce-flash-hit .ce-beat-ring{animation:ce-hit .25s ease-out}
.ce-beat.ce-flash-miss .ce-beat-ring{animation:ce-miss .25s ease-out}
@keyframes ce-hit{0%{border-color:#7CFF6B;box-shadow:0 0 0 6px #111,0 0 22px 8px #7CFF6B}100%{}}
@keyframes ce-miss{0%{border-color:#8F9098}100%{}}
.ce-pips{position:absolute;left:50%;top:-22px;transform:translateX(-50%);display:flex;gap:4px}
.ce-pips i{width:11px;height:11px;border-radius:50%;border:2px solid #111;display:block}
.ce-pips i.ce-hit{background:#7CFF6B}.ce-pips i.ce-miss{background:#8F9098}
.ce-blow{position:absolute;right:calc(max(14px,env(safe-area-inset-right)) + clamp(96px,19vmin,150px) + 16px);bottom:max(18px,env(safe-area-inset-bottom));
  width:clamp(58px,12vmin,78px);height:clamp(58px,12vmin,78px);border-radius:50%;border:4px solid #111;background:#6FD3B4;box-shadow:4px 5px 0 #111;
  display:none;flex-direction:column;align-items:center;justify-content:center;pointer-events:auto;touch-action:none;overflow:hidden;
  font-family:"Bangers","CeeFX",Impact,sans-serif;font-size:clamp(12px,2.8vmin,16px);letter-spacing:1px;color:#111;transform:rotate(5deg);
  -webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;cursor:pointer}
.ce-blow.ce-show{display:flex}
.ce-blow span,.ce-blow svg{position:relative;z-index:1}
.ce-blow-meter{position:absolute;left:0;right:0;bottom:0;height:100%;background:rgba(251,241,222,.85);transform-origin:50% 100%;transform:scaleY(0)}
.ce-blow.ce-tap{animation:ce-tap .18s ease-out}
.ce-blow.ce-listening{border-color:#FF3E9A}
.ce-blow.ce-blown{background:#FFD84A}
@keyframes ce-tap{0%{transform:rotate(5deg) scale(.86)}100%{transform:rotate(5deg) scale(1)}}
`;
  document.head.appendChild(s);
}
