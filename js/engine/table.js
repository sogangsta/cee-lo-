// CEE-LO v2 — the 3D table. Public API (see SPEC.md):
//   const table = await createTable(containerEl, { levelUrl, castUrl });
//   table.setSeats([{seat, char}]), setPose(seatId, pose), leaveSeat(seatId): Promise,
//   rollFor(seatId): Promise<{dice, offBoard}>, playerRoll(): Promise<{dice, offBoard}>,
//   tossBill(fromSeatId|'player', value): Promise, payPot(toSeatId|'player'): Promise,
//   clearDice(), anchorOnScreen(seatId|'pot'|'player'): {x, y}, on(event, fn) -> unsubscribe
//   events: 'diceHit' {surface, v, index, kind, roller}, 'settled' {dice, offBoard, ...},
//           'shakeStart', 'shakeEnd' {energy, aim}
//
// How it hangs together: the level painting is the backdrop. A pinhole camera is solved so the
// cardboard's 4 painted corners line up with a real size_m rectangle on the ground (y=0). The
// visible window is a rectangle in *image pixels* ("view rect"); both the backdrop (an ortho
// camera in image-pixel space) and the 3D camera (setViewOffset) use the same rect every frame,
// so zooming / screen-shake crop painting and 3D identically and they never drift apart.
import * as THREE from '../../vendor/three.module.js';
import { solveCamera, applyCamera } from './camera.js';
import { DicePhysics } from './dice.js';
import { DiceView, blobTexture } from './diceView.js';
import { haptics } from './haptics.js';
import { sfx } from './sfx.js';

const SITE = new URL('../../', import.meta.url);          // site root (…/site/)
const url = (p) => new URL(p, SITE).href;
const PLACEHOLDER_LEVEL = new URL('./placeholder/bbq_yard.json', import.meta.url).href;

const DIE_M = 0.1;            // die edge in metres (chunky comic dice)
const SQUAT_H = 0.95;         // world height (m) of a squatting rival cut-out (whole image height)
const POSE_SCALE = { idle: 1, shake: 1, trash: 1, win: 1.28, broke: 1.28 }; // standing poses are taller
const BILL_W = 0.2;           // bill card width (m)
const POT_CENTRE = [0, -0.22];// pot pile centre on the cardboard, fraction of [W, D] (far half)
const PAPER = 0xfbf1de;
const ZOOM_HOLD = 1.1;        // seconds held on the result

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
export async function createTable(container, { levelUrl = 'assets/levels/bbq_yard.json', castUrl = 'assets/data/cast.json', autoSfx = true } = {}) {
  // ---- data -------------------------------------------------------------------------------
  let level = await getJSON(url(levelUrl));
  let bgTex = level ? await loadTex(url(level.image)) : null;
  if (!level || !bgTex) {
    console.warn('[table] level', levelUrl, level ? 'image missing' : 'json missing', '- using engine placeholder');
    level = await getJSON(PLACEHOLDER_LEVEL);
    bgTex = await loadTex(url(level.image));
  }
  const cast = (await getJSON(url(castUrl))) || {};
  const IW = level.width, IH = level.height;
  const [BW, BD] = level.cardboard.size_m;
  bgTex.anisotropy = 4;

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

  // backdrop: quad covering the image in image-pixel space (x right, y down => -y up)
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(0, IW, 0, -IH, -1, 1);
  const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(IW, IH), new THREE.MeshBasicMaterial({ map: bgTex, depthTest: false, depthWrite: false }));
  bgQuad.position.set(IW / 2, -IH / 2, 0);
  bgScene.add(bgQuad);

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
    computeBase();
  }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(container);

  // ---- dice ------------------------------------------------------------------------------
  const listeners = {};
  const emit = (ev, data) => (listeners[ev] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });
  let roller = null; // 'player' | seatId during a roll
  const shake = { amp: 0, x: 0, y: 0 };
  const physics = new DicePhysics({
    halfW: BW / 2 / DIE_M, halfD: BD / 2 / DIE_M,
    onImpact: (e) => {
      const hit = { surface: e.surface, v: e.v, index: e.index, kind: e.kind, roller };
      emit('diceHit', hit);
      if (autoSfx) sfx.hit(e.surface === 'wall' ? 'concrete' : e.surface, e.v);
      if (roller === 'player') haptics.land(e.v);
      if (e.v > 6 && physics.time - physics.throwTime < 1.6) shake.amp = Math.max(shake.amp, clamp((e.v - 6) / 14, 0.15, 1));
    },
  });
  const diceView = new DiceView(scene, DIE_M);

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
  const rivals = new Map();
  const texCache = new Map();
  function poseTex(src) { if (!texCache.has(src)) texCache.set(src, loadTex(url(src))); return texCache.get(src); }

  class Rival {
    constructor(seatId, charKey) {
      this.seatId = seatId; this.char = charKey;
      this.def = seatDefs[seatId];
      this.data = cast[charKey] || { poses: {} };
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
      this.pop = -10; this.walk = null; this.rattle = 0;
      this.geoms = {};
      this.pose = null;
      this.setPose('idle', false);
    }
    async setPose(pose, popIt = true) {
      const pd = this.data.poses[pose] || this.data.poses.idle;
      if (!pd) return;
      this.pose = pose;
      const tex = await poseTex(pd.src);
      if (!tex || this.pose !== pose || this.dead) return;
      if (!this.geoms[pose]) {
        const w = pd.w || tex.image.width, h = pd.h || tex.image.height;
        const [fx, fy] = pd.foot_px || [w / 2, h];
        const g = new THREE.PlaneGeometry(w / h, 1);
        g.translate((w / 2 - fx) / h, (fy - h / 2) / h, 0); // origin at the foot pixel
        this.geoms[pose] = g;
      }
      this.mesh.geometry = this.geoms[pose];
      this.mat.map = tex; this.mat.needsUpdate = true;
      this.scaleK = POSE_SCALE[pose] || 1;
      this.mesh.visible = this.shadow.visible = true;
      if (popIt) { this.pop = now(); if (autoSfx) sfx.pop(); }
    }
    update(t, dt) {
      const H = this.def.H * this.scaleK;
      // squash & stretch pop (damped spring), idle breathing bob, rattle jiggle while shaking
      let sy = 1 + 0.012 * Math.sin(t * 2.6 + this.phase), sx = 1 - 0.006 * Math.sin(t * 2.6 + this.phase);
      const pt = t - this.pop;
      if (pt >= 0 && pt < 0.8) { const k = -0.16 * Math.exp(-pt * 7) * Math.cos(pt * 24); sy *= 1 + k; sx *= 1 - k * 0.6; }
      let roll = 0.015 * Math.sin(t * 1.3 + this.phase), lift = 0;
      if (this.rattle > 0) { roll += (Math.random() - 0.5) * 0.06 * this.rattle; lift = Math.random() * 0.012 * this.rattle; }
      if (this.walk) {
        const w = this.walk; w.t += dt;
        const hop = Math.abs(Math.sin(w.t * 9));
        this.group.position.addScaledVector(w.dir, w.speed * Math.min(1, w.t * 2) * dt);
        lift = hop * 0.05; roll = Math.sin(w.t * 9) * 0.08; sy *= 1 - 0.05 * (1 - hop);
        const sp = worldToImg(this.group.position);
        const half = H * sol.focal / Math.max(0.2, camDepth(this.group.position)) * 0.5;
        const off = sp.x < base.x - half || sp.x > base.x + base.w + half;
        if (off || w.t > 6) { this.remove(); w.resolve(); return; }
      }
      this.mesh.quaternion.copy(cam.quaternion);
      if (roll) this.mesh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
      this.mesh.position.y = lift;
      this.mesh.scale.set(H * sx, H * sy, 1);
      this.shadow.material.opacity = 0.5 * (1 - lift * 6);
    }
    headWorld() {
      const H = this.def.H * this.scaleK;
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      return this.group.position.clone().addScaledVector(up, H * 0.97);
    }
    remove() { this.dead = true; scene.remove(this.group); this.mat.dispose(); this.shadow.material.dispose(); rivals.delete(this.seatId); }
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

  const tweens = new Set();
  function tween(dur, fn) {
    return new Promise((resolve) => tweens.add({ t: 0, dur, fn, resolve }));
  }
  const wait = (s) => tween(s, () => {});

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
    const tex = billTex[v];
    const aspect = tex && tex.image ? tex.image.height / tex.image.width : 0.47;
    if (!billGeos[v]) billGeos[v] = billGeo(aspect);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(billGeos[v], mat);
    mesh.renderOrder = 1;
    const start = seatOrigin(from);
    const ang = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * 0.11;
    const end = potCentre.clone().add(new THREE.Vector3(Math.cos(ang) * rad * 1.4, 0.002 + pot.length * 0.0016, Math.sin(ang) * rad));
    const yaw0 = Math.random() * 6.28, yaw1 = yaw0 + (Math.random() - 0.5) * 5;
    const spinX = (Math.random() - 0.5) * 1.2;
    mesh.position.copy(start);
    scene.add(mesh);
    pot.push({ mesh, value: v });
    if (autoSfx) sfx.whoosh();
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
    if (autoSfx) sfx.sweep();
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

  // ---- zoom ------------------------------------------------------------------------------
  const zoom = { t: 0, goal: 0, rect: null, holdUntil: 0, settled: false, active: false };
  function diceBoxImg() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
    for (const b of physics.dice) {
      if (b.position.y < -10) continue;
      const p = worldToImg(new THREE.Vector3(b.position.x * DIE_M, b.position.y * DIE_M, b.position.z * DIE_M));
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
        const f = 1 - Math.exp(-dt * 5);
        for (const k of ['x', 'y', 'w', 'h']) zoom.rect[k] += (tr[k] - zoom.rect[k]) * f;
      }
    }
    if (physics.parked) zoom.goal = 0;
    const rate = zoom.goal > zoom.t ? 3.0 : 2.4;
    zoom.t += (zoom.goal - zoom.t) * (1 - Math.exp(-dt * rate));
    if (zoom.t < 0.002 && zoom.goal === 0) { zoom.t = 0; if (!zoom.active) zoom.rect = null; }
  }
  function currentRect() {
    let r = base;
    if (zoom.rect && zoom.t > 0) {
      const e = smooth(clamp(zoom.t, 0, 1));
      r = { x: base.x + (zoom.rect.x - base.x) * e, y: base.y + (zoom.rect.y - base.y) * e, w: base.w + (zoom.rect.w - base.w) * e, h: base.h + (zoom.rect.h - base.h) * e };
    } else r = { ...base };
    if (shake.amp > 0.01) {
      const px = 5 * shake.amp * (r.w / cssW);
      r.x += (Math.random() - 0.5) * 2 * px; r.y += (Math.random() - 0.5) * 2 * px;
    }
    return r;
  }

  // ---- rolls -----------------------------------------------------------------------------
  let rollBusy = null;
  async function runRoll(who, doThrow) {
    roller = who;
    zoom.active = true; zoom.settled = false; zoom.goal = 0; zoom.rect = null;
    const res = await doThrow();
    if (res.reason === 'parked') { roller = null; return { dice: res.faces, offBoard: true, cocked: true, reason: 'cleared' }; }
    zoom.settled = true; zoom.goal = 1; zoom.holdUntil = now() + ZOOM_HOLD + Math.max(0, 0.6 - zoom.t);
    const out = { dice: res.faces.slice(), offBoard: !!res.offBoard, cocked: !!res.cocked, reason: res.reason || '' };
    roller = null;
    emit('settled', { ...out, roller: who });
    return out;
  }

  async function rollFor(seatId) {
    const r = rivals.get(seatId);
    const def = seatDefs[seatId];
    const prevPose = r ? r.pose : null;
    if (r) { r.setPose('shake'); r.rattle = 1; }
    for (let i = 0; i < 5; i++) { if (autoSfx) sfx.rattle(0.35); await wait(0.13 + Math.random() * 0.05); }
    if (r) r.rattle = 0;
    if (autoSfx) sfx.throw();
    const p = (r ? r.group.position : def ? def.pos : new THREE.Vector3(0, 0, -1));
    const seat = { x: p.x / DIE_M, z: p.z / DIE_M };
    const result = runRoll(seatId, () => physics.throwFromSeat(seat, 0.3 + Math.random() * 0.35));
    if (r) setTimeout(() => { if (r.pose === 'shake') r.setPose(prevPose && prevPose !== 'shake' ? prevPose : 'idle'); }, 350);
    return result;
  }

  // ---- player hold / shake / throw UI --------------------------------------------------------
  injectStyle();
  const ui = document.createElement('div');
  ui.className = 'ce-ui';
  ui.innerHTML = `<img class="ce-hand" alt="" draggable="false"><button class="ce-hold" type="button"><span class="ce-hold-big">HOLD</span><span class="ce-hold-small">&amp; SHAKE</span></button>`;
  container.appendChild(ui);
  const handEl = ui.querySelector('.ce-hand');
  const holdBtn = ui.querySelector('.ce-hold');
  const handSrc = { shake: url('assets/ui/hand_shake.webp'), throw: url('assets/ui/hand_throw.webp') };
  new Image().src = handSrc.throw;
  handEl.src = handSrc.shake;
  handEl.onerror = () => { handEl.style.visibility = 'hidden'; };
  const hand = { state: 'hidden', y: 1.1, jolt: 0, t0: 0 };

  const sh = { held: false, energy: 0, motion: false, lastRattle: 0, pa: null, lastMotionT: 0, samples: [], startT: 0 };
  function onMotion(e) {
    if (!sh.held) return;
    const a = (e.acceleration && e.acceleration.x != null) ? e.acceleration : e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const tt = now();
    const dt = sh.lastMotionT ? clamp(tt - sh.lastMotionT, 0.005, 0.1) : 0.016;
    sh.lastMotionT = tt;
    if (sh.pa) {
      const j = Math.hypot(a.x - sh.pa.x, a.y - sh.pa.y, a.z - sh.pa.z);
      if (j > 0.5) sh.motion = true;
      shakeInput(clamp(j / 22, 0, 1), dt);
    }
    sh.pa = { x: a.x, y: a.y, z: a.z };
  }
  function shakeInput(intensity, dt) {
    sh.energy = clamp(sh.energy * Math.exp(-dt * 0.7) + intensity * dt * 1.6, 0, 1);
    const tt = now();
    if (intensity > 0.3 && tt - sh.lastRattle > 0.09) {
      sh.lastRattle = tt;
      if (autoSfx) sfx.rattle(intensity);
      haptics.rattle(intensity);
      hand.jolt = Math.max(hand.jolt, 0.4 + intensity * 0.6);
    }
  }
  window.addEventListener('devicemotion', onMotion);

  let playerPending = null;
  function playerRoll() {
    if (playerPending) return playerPending.promise;
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    playerPending = { promise, resolve };
    holdBtn.classList.add('ce-show');
    hand.state = 'ready'; handEl.src = handSrc.shake;
    return promise;
  }
  async function release(energyOverride, aimOverride) {
    if (!playerPending || !sh.held) return;
    sh.held = false;
    const tt = now();
    // flick: pointer velocity over the last ~120 ms (upwards = negative y)
    const lastT = sh.samples.length ? sh.samples[sh.samples.length - 1].t : 0;
    // peak upward segment speed in the last 0.3 s (robust to sparse/coalesced move events)
    const recent = sh.samples.filter((s) => lastT - s.t < 0.3).slice(-8);
    let vx = 0, vy = 0;
    for (let k = 1; k < recent.length; k++) {
      const a = recent[k - 1], b = recent[k], d = clamp(b.t - a.t, 0.008, 0.25);
      const sy = (b.y - a.y) / d;
      if (sy < vy) { vy = sy; vx = (b.x - a.x) / d; }
    }
    const flick = clamp(-vy / 2200, 0, 1);
    const held = tt - sh.startT;
    let energy = Math.max(sh.energy, flick, held > 0.5 ? 0.3 : 0.2); // always playable minimum
    if (sh.motion) energy = Math.max(sh.energy, flick * 0.8, 0.2);
    let aim = clamp(vx / 1800, -1, 1) * 0.8;
    if (energyOverride != null) energy = energyOverride;
    if (aimOverride != null) aim = aimOverride;
    emit('shakeEnd', { energy, aim });
    holdBtn.classList.remove('ce-show', 'ce-down');
    hand.state = 'throw'; hand.t0 = tt; handEl.src = handSrc.throw;
    if (autoSfx) sfx.throw();
    haptics.throw();
    const pend = playerPending;
    const result = await runRoll('player', () => physics.throwPlayer(energy, { aim }));
    playerPending = null;
    pend.resolve(result);
  }
  function press(e) {
    if (!playerPending || sh.held) return;
    if (e) { e.preventDefault(); try { holdBtn.setPointerCapture(e.pointerId); } catch (_) {} }
    sfx.unlock();
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      DeviceMotionEvent.requestPermission().catch(() => {});
    }
    physics.park();
    Object.assign(sh, { held: true, energy: 0, motion: false, pa: null, lastMotionT: 0, samples: [], startT: now(), lastRattle: 0 });
    if (e) sh.samples.push({ t: e.timeStamp / 1000, x: e.clientX, y: e.clientY });
    holdBtn.classList.add('ce-down');
    hand.state = 'shake';
    emit('shakeStart', {});
  }
  holdBtn.addEventListener('pointerdown', press);
  holdBtn.addEventListener('pointermove', (e) => {
    if (!sh.held) return;
    const tt = e.timeStamp / 1000;
    const last = sh.samples[sh.samples.length - 1];
    sh.samples.push({ t: tt, x: e.clientX, y: e.clientY });
    if (sh.samples.length > 40) sh.samples.shift();
    if (last && !sh.motion) {
      const d = Math.max(0.008, tt - last.t);
      const sp = Math.hypot(e.clientX - last.x, e.clientY - last.y) / d;
      shakeInput(clamp(sp / 2600, 0, 1) * 0.8, d);
    }
  });
  const up = (e) => { if (sh.held) { if (e) sh.samples.push({ t: e.timeStamp / 1000, x: e.clientX, y: e.clientY }); release(); } };
  holdBtn.addEventListener('pointerup', up);
  holdBtn.addEventListener('pointercancel', up);
  holdBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  function updateHand(dt, t) {
    let target = 1.1;
    if (hand.state === 'ready') target = 0.78;
    if (hand.state === 'shake') target = 0.34;
    if (hand.state === 'throw') {
      const k = t - hand.t0;
      target = k < 0.25 ? 0.12 : 1.15;
      if (k > 0.9) hand.state = 'hidden';
    }
    // idle rattle while held without motion so it always feels alive
    if (hand.state === 'shake' && !sh.motion && t - sh.lastRattle > 0.24) {
      sh.lastRattle = t; if (autoSfx) sfx.rattle(0.25); haptics.rattle(0.2); hand.jolt = Math.max(hand.jolt, 0.35);
    }
    hand.y += (target - hand.y) * (1 - Math.exp(-dt * (hand.state === 'throw' ? 14 : 9)));
    hand.jolt *= Math.exp(-dt * 9);
    const j = hand.jolt;
    const rx = (Math.random() - 0.5) * 30 * j, ry = (Math.random() - 0.5) * 22 * j, rr = (Math.random() - 0.5) * 14 * j;
    const shakeTilt = hand.state === 'shake' ? Math.sin(t * 22) * 4 * (0.3 + sh.energy) : 0;
    handEl.style.transform = `translate(calc(-50% + ${rx}px), calc(${(hand.y * 100).toFixed(1)}% + ${ry}px)) rotate(${(rr + shakeTilt - (hand.state === 'throw' ? 6 : 0)).toFixed(1)}deg)`;
    handEl.style.opacity = hand.state === 'hidden' && hand.y > 1 ? '0' : '1';
  }

  // ---- main loop -------------------------------------------------------------------------
  let last = now(), running = true;
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const t = now();
    const dt = Math.min(0.05, t - last); last = t;
    physics.step(dt);
    diceView.sync(physics.dice);
    for (const tw of [...tweens]) {
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.fn(k);
      if (k >= 1) { tweens.delete(tw); tw.resolve(); }
    }
    for (const r of [...rivals.values()]) r.update(t, dt);
    updateZoom(dt, t);
    shake.amp *= Math.exp(-dt * 10);
    updateHand(dt, t);
    const r = currentRect();
    cam.setViewOffset(IW, IH, r.x, r.y, r.w, r.h);
    bgCam.left = r.x; bgCam.right = r.x + r.w; bgCam.top = -r.y; bgCam.bottom = -(r.y + r.h);
    bgCam.updateProjectionMatrix();
    renderer.clear();
    renderer.render(bgScene, bgCam);
    renderer.clearDepth();
    renderer.render(scene, cam);
  }
  requestAnimationFrame(frame);

  // ---- public API ------------------------------------------------------------------------
  const table = {
    level, cast,
    get seats() { return Object.keys(seatDefs); },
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
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
      const goRight = seatId === 'far' ? Math.random() < 0.5 : sx > base.x + base.w / 2;
      const begin = () => { r.walk = { t: 0, dir: goRight ? right : right.clone().negate(), speed: 1.0, resolve, promise }; };
      if (r.pose !== 'broke') { r.setPose('broke'); setTimeout(begin, 650); } else setTimeout(begin, 200);
      return promise;
    },
    rollFor(seatId) { return rollFor(seatId); },
    playerRoll,
    tossBill,
    payPot,
    clearDice() { physics.park(); zoom.active = false; zoom.goal = 0; },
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
    on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); return () => { listeners[ev] = listeners[ev].filter((f) => f !== fn); }; },
    off(ev, fn) { if (listeners[ev]) listeners[ev] = listeners[ev].filter((f) => f !== fn); },
    get potTotal() { return pot.reduce((s, b) => s + b.value, 0); },
    sfx, haptics,
    destroy() { running = false; ro.disconnect(); window.removeEventListener('devicemotion', onMotion); renderer.dispose(); canvas.remove(); ui.remove(); },
    // test / tuning hooks (not part of the game contract)
    debug: {
      physics, camera: cam, solve: sol, seatDefs, rivals,
      get zoom() { return { t: zoom.t, goal: zoom.goal, rect: zoom.rect, base }; },
      worldToScreen, worldToImg, imgToGround,
      imgToScreen(u, v) { const r = currentRect(); return { x: (u - r.x) / r.w * cssW, y: (v - r.y) / r.h * cssH }; },
      get shakeState() { return sh; },
      press: () => press(null),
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
      dieScreen(i) { const b = physics.dice[i]; return worldToScreen(new THREE.Vector3(b.position.x * DIE_M, b.position.y * DIE_M, b.position.z * DIE_M)); },
    },
  };
  return table;
}

function injectStyle() {
  if (document.getElementById('ce-engine-style')) return;
  const s = document.createElement('style');
  s.id = 'ce-engine-style';
  s.textContent = `
.ce-ui{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5}
.ce-hand{position:absolute;left:50%;bottom:0;height:78%;max-height:520px;transform:translate(-50%,110%);transform-origin:50% 90%;
  filter:drop-shadow(0 6px 0 rgba(17,17,17,.25));user-select:none;-webkit-user-select:none;pointer-events:none;will-change:transform}
.ce-hold{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:clamp(96px,19vmin,150px);height:clamp(96px,19vmin,150px);
  border-radius:50%;border:5px solid #111;background:#E3A92B;color:#111;font-family:"Bangers","Bungee",Impact,"Arial Black",sans-serif;
  box-shadow:6px 7px 0 #111, inset 0 -8px 0 rgba(0,0,0,.12);display:none;flex-direction:column;align-items:center;justify-content:center;
  transform:rotate(-6deg);pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;
  background-image:radial-gradient(rgba(17,17,17,.18) 18%,transparent 19%);background-size:9px 9px;cursor:pointer;line-height:.9;letter-spacing:1px}
.ce-hold.ce-show{display:flex;animation:ce-pulse 1.1s ease-in-out infinite}
.ce-hold.ce-down{background-color:#FF3E9A;animation:ce-rattle .09s linear infinite;box-shadow:2px 3px 0 #111}
.ce-hold-big{font-size:clamp(26px,6vmin,44px);-webkit-text-stroke:1px #111;color:#FBF1DE;text-shadow:3px 3px 0 #111}
.ce-hold-small{font-size:clamp(13px,3vmin,19px);margin-top:3px}
@keyframes ce-pulse{0%,100%{transform:rotate(-6deg) scale(1)}50%{transform:rotate(-3deg) scale(1.07)}}
@keyframes ce-rattle{0%{transform:rotate(-8deg) translate(1px,0)}50%{transform:rotate(-4deg) translate(-1px,1px)}100%{transform:rotate(-8deg) translate(1px,0)}}
`;
  document.head.appendChild(s);
}
