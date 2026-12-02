// three.js scene: location floor, curb, rival cut-outs around the circle, lights, dice, cash, cameras, replays.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ARENA, DIE } from './physics.js';
import * as TX from './textures.js';
import { loadImage } from './assets.js';

// <loc>_floor.jpg layout: the curb's top edge sits ~85% down the image; light pool around (0.52, 0.40).
const GROUND = 11;
const CURB_FRAC = 0.85;
const GROUND_CZ = ARENA.curbZ - (CURB_FRAC - 0.5) * GROUND; // plane centre z
const POOL = new THREE.Vector3((0.52 - 0.5) * GROUND, 0, GROUND_CZ + (0.40 - 0.5) * GROUND);
const SEAT_Z = ARENA.zBack - 0.35;
const PERSON_H = 5.2;
const ARC = { cz: -1.7, r: 4.35, maxDeg: 52 };

// Camera presets. 'shoulder' = high over Andre's shoulder (default), 'low' = low and close to the asphalt.
const CAMS = {
  shoulder: { pos: new THREE.Vector3(0, 15.5, 8.4), look: new THREE.Vector3(0, 0, -0.9) },
  low: { pos: new THREE.Vector3(0, 6.4, 10.6), look: new THREE.Vector3(0, 0.9, -2.0) },
};

const DENOMS = [1, 5, 10, 20, 50, 100];

export class Stage {
  constructor(canvasEl, { quality = 'high' } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.setClearColor(0x030303, 1);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    r.setPixelRatio(this.dpr);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x030303, 20, 40);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 90);
    this.camMode = 'shoulder';
    this.camPos = CAMS.shoulder.pos.clone();
    this.camLook = CAMS.shoulder.look.clone();
    this.fov = 40; this.fovTarget = 40;
    this.replayFocus = null;
    this.shake = 0;
    this.impactKick = 0;
    this.time = 0;
    this.rivalSprites = [];
    this.flying = [];
    this.policeEnabled = true;
    this.police = { t: -1, next: 25 + Math.random() * 30, onStart: null };

    this._env();
    this._ground();
    this._wall();
    this._lights();
    this._dice();
    this._cash();
    this._rain();
    this.setLocation(null);
    this.setQuality(quality);
  }

  _env() {
    const pm = new THREE.PMREMGenerator(this.renderer);
    const tex = new THREE.CanvasTexture(TX.envCanvas());
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.scene.environment = pm.fromEquirectangular(tex).texture;
    tex.dispose(); pm.dispose();
  }

  _ground() {
    const mat = this.groundMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.85, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.5, envMapIntensity: 0.6,
    });
    const geo = new THREE.PlaneGeometry(GROUND, GROUND, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const g = this.ground = new THREE.Mesh(geo, mat);
    g.position.set(0, 0, GROUND_CZ);
    g.receiveShadow = true;
    this.scene.add(g);

    const cw = GROUND, cd = GROUND_CZ + GROUND / 2 - ARENA.curbZ, ch = ARENA.curbH;
    const cg = new THREE.BoxGeometry(cw, ch, cd);
    const pos = cg.attributes.position, uv = cg.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i), wz = pos.getZ(i) + ARENA.curbZ + cd / 2;
      uv.setXY(i, wx / GROUND + 0.5, 1 - ((wz - GROUND_CZ) / GROUND + 0.5));
    }
    const curb = this.curb = new THREE.Mesh(cg, mat);
    curb.position.set(0, ch / 2, ARENA.curbZ + cd / 2);
    curb.receiveShadow = true; curb.castShadow = true;
    this.scene.add(curb);

    const sur = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0b0907, roughness: 0.95 }));
    sur.position.y = -0.01; sur.receiveShadow = true;
    this.scene.add(sur);
    this._applyGroundImage(TX.fallbackGround(), true);
  }

  // Try each url in turn; first one that loads becomes the floor.
  async setFloor(urls) {
    const token = (this._floorToken = (this._floorToken || 0) + 1);
    for (const u of urls) {
      const img = await loadImage(u);
      if (token !== this._floorToken) return;
      if (img) { this._applyGroundImage(img, false); return; }
    }
  }

  _applyGroundImage(src, isFallback) {
    const map = isFallback ? new THREE.CanvasTexture(src) : new THREE.Texture(src);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    map.needsUpdate = true;
    let rough = null;
    try {
      const S = 512, cv = TX.canvas(S), c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(src, 0, 0, S, S);
      const d = c.getImageData(0, 0, S, S), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const l = (0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]) / 255;
        const sat = (Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2])) / 255;
        const t = Math.min(1, Math.max(0, (l - 0.03) / 0.28));
        let r = 0.12 + 0.8 * t * t * (3 - 2 * t) + sat * 0.1;
        r = Math.min(0.97, r * (this.wet ? 0.6 : 1));
        p[i] = p[i + 1] = p[i + 2] = r * 255; p[i + 3] = 255;
      }
      c.putImageData(d, 0, 0);
      rough = new THREE.CanvasTexture(cv);
    } catch (e) { rough = null; }
    const m = this.groundMat;
    for (const k of ['map', 'roughnessMap', 'clearcoatRoughnessMap']) if (m[k] && m[k] !== map) m[k].dispose();
    m.map = map;
    m.bumpMap = map; m.bumpScale = 1.2;
    m.roughnessMap = rough; m.clearcoatRoughnessMap = rough;
    m.roughness = rough ? 1 : 0.7;
    m.clearcoat = this.wet ? 0.8 : 0.35;
    m.needsUpdate = true;
  }

  _wall() {
    const tex = TX.wallTexture();
    tex.repeat.set(2.6, 1);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, color: 0x7a7066 });
    const w = this.wall = new THREE.Mesh(new THREE.PlaneGeometry(GROUND * 2.2, 6), m);
    w.position.set(0, 3, ARENA.zBack - 4.2);
    w.receiveShadow = true;
    this.scene.add(w);
  }

  _lights() {
    const s = this.scene;
    const key = this.key = new THREE.SpotLight(0xff9a3c, 700, 44, 0.55, 0.85, 2);
    key.position.set(POOL.x + 0.3, 13, POOL.z + 1.4);
    key.target.position.copy(POOL);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 6; key.shadow.camera.far = 26;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
    s.add(key, key.target);
    this.fill = new THREE.HemisphereLight(0x2a3650, 0x080604, 0.22);
    s.add(this.fill);
    this.neons = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 22, 2); s.add(l); return l; });
    this.policeLight = new THREE.PointLight(0xff0000, 0, 30, 2);
    s.add(this.policeLight);
    this.bulb = new THREE.PointLight(0xffb066, 0, 16, 2);
    this.bulb.position.set(-1.6, 4.2, -3.0);
    s.add(this.bulb);
  }

  // loc: entry from data/locations.js (or null for the default alley). opts: {weather, time}
  setLocation(loc, { weather = 'clear', time = 'night' } = {}) {
    const L = loc || { id: 'alley', tint: 0xff9a3c, fill: 0x2a3650, keyI: 1, exposure: 1, neons: [] };
    this.loc = L;
    this.weather = weather;
    this.wet = weather === 'rain';
    this.key.color.set(L.tint);
    let keyI = L.keyI ?? 1, exposure = L.exposure ?? 1, fillI = 0.22;
    const fill = new THREE.Color(L.fill);
    if (time === 'dusk') { fill.lerp(new THREE.Color(0x6a4a7a), 0.5); fillI = 0.5; }
    if (time === 'dawn') { fill.lerp(new THREE.Color(0x8a7a90), 0.6); fillI = 0.7; keyI *= 0.6; }
    if (weather === 'heat') { this.key.color.lerp(new THREE.Color(0xff7020), 0.3); exposure *= 1.05; }
    if (weather === 'fog') { this.scene.fog.near = 9; this.scene.fog.far = 26; this.scene.fog.color.set(0x15130f); }
    else { this.scene.fog.near = 20; this.scene.fog.far = 40; this.scene.fog.color.set(0x030303); }
    this.keyBase = 700 * keyI;
    this.key.intensity = this.keyBase;
    this.fill.color.copy(fill); this.fill.intensity = fillI;
    this.renderer.toneMappingExposure = exposure;
    this.fluorescent = !!L.fluorescent;
    this.neons.forEach((l, i) => {
      const n = (L.neons || [])[i];
      l.userData = n || null; l.intensity = 0;
      if (n) { l.color.set(n.color); l.position.set(...n.pos); }
    });
    this.bulb.intensity = 0;
    this.rain.visible = weather === 'rain';
    if (loc) {
      const base = `assets/loc/${L.id}_floor`;
      const urls = this.wet ? [base + '_rain.jpg', base + '.jpg'] : [base + '.jpg'];
      urls.push('assets/loc/alley_floor.jpg');
      this.setFloor(urls);
    }
  }

  setQuality(q) {
    this.quality = q;
    const r = this.renderer;
    const shadows = q !== 'low';
    if (r.shadowMap.enabled !== shadows) {
      r.shadowMap.enabled = shadows;
      this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    }
    const size = q === 'high' ? 1024 : 512;
    if (this.key.shadow.mapSize.x !== size) {
      this.key.shadow.mapSize.set(size, size);
      if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    }
    const cap = q === 'low' ? 1 : q === 'med' ? 1.5 : 2;
    this.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  // ---------- rain ----------
  _rain() {
    const N = 700, pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - 0.5) * 16, y = Math.random() * 14, z = (Math.random() - 0.5) * 18 - 1;
      pos.set([x, y, z, x + 0.05, y - 0.5, z + 0.05], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9aa8b8, transparent: true, opacity: 0.35 }));
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  // ---------- dice ----------
  _dice() {
    const geo = new RoundedBoxGeometry(DIE, DIE, DIE, 4, 0.13);
    this.diceMats = this._proceduralDiceMats();
    const shTex = TX.blobShadowTexture();
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.8 });
    const shGeo = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2);
    this.diceMeshes = []; this.diceShadows = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(geo, this.diceMats);
      m.castShadow = true; m.receiveShadow = true; m.visible = false;
      this.scene.add(m);
      const sh = new THREE.Mesh(shGeo, shMat.clone());
      sh.renderOrder = 1; sh.visible = false;
      this.scene.add(sh);
      this.diceMeshes.push(m); this.diceShadows.push(sh);
    }
  }

  _proceduralDiceMats() {
    // BoxGeometry group order: +x, -x, +y, -y, +z, -z ; must match physics FACE_VALUES
    return [3, 4, 1, 6, 2, 5].map((v) => {
      const f = TX.dieFace(v);
      const map = new THREE.CanvasTexture(f.map); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      const bump = new THREE.CanvasTexture(f.bump);
      return new THREE.MeshPhysicalMaterial({
        map, bumpMap: bump, bumpScale: 3, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25,
        envMapIntensity: 0.8, color: 0xf2ead8,
      });
    });
  }

  // set: 'classic' or one of the dice sets with assets/ui/dice_<set>_faces.jpg (3x2 grid: 1 2 3 / 4 5 6)
  async setDiceSet(set) {
    this.diceSet = set;
    let mats = null;
    if (set && set !== 'classic') {
      const img = await loadImage(`assets/ui/dice_${set}_faces.jpg`);
      if (img && this.diceSet === set) {
        const cw = img.width / 3, ch = img.height / 2, ins = 0.05;
        const face = (v) => {
          const col = (v - 1) % 3, row = Math.floor((v - 1) / 3);
          const cv = TX.canvas(256), c = cv.getContext('2d');
          c.drawImage(img, (col + ins) * cw, (row + ins) * ch, cw * (1 - 2 * ins), ch * (1 - 2 * ins), 0, 0, 256, 256);
          const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
          return t;
        };
        const glassy = set === 'casino' || set === 'jade';
        mats = [3, 4, 1, 6, 2, 5].map((v) => new THREE.MeshPhysicalMaterial({
          map: face(v), roughness: glassy ? 0.15 : set === 'gold' ? 0.3 : 0.5, metalness: set === 'gold' ? 0.8 : 0,
          clearcoat: glassy ? 1 : 0.4, clearcoatRoughness: 0.15, envMapIntensity: set === 'gold' ? 1.5 : 0.8,
        }));
      }
    }
    if (!mats) mats = this._proceduralDiceMats();
    this.diceMats = mats;
    this.diceMeshes.forEach((m) => { m.material = mats; });
  }

  syncDice(bodies, visible) {
    bodies.forEach((b, i) => {
      const m = this.diceMeshes[i], sh = this.diceShadows[i];
      m.visible = sh.visible = visible;
      if (!visible) return;
      m.position.set(b.position.x, b.position.y, b.position.z);
      m.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      const floor = b.position.z > ARENA.curbZ ? ARENA.curbH : 0;
      const h = Math.max(0, b.position.y - floor - 0.5);
      sh.position.set(b.position.x, floor + 0.012, b.position.z);
      const k = Math.max(0, 1 - h / 3);
      sh.material.opacity = 0.75 * k;
      sh.scale.setScalar(1 + h * 0.4);
    });
  }

  diceCentroid() {
    const c = new THREE.Vector3();
    this.diceMeshes.forEach((m) => c.add(m.position));
    return c.multiplyScalar(1 / 3);
  }

  // ---------- rivals around the circle ----------
  // list: [{id, img: [urls...]}]. Seats spread along the far edge, edges slightly forward.
  async setRivals(list) {
    for (const s of this.rivalSprites) { this.scene.remove(s.group); s.mat.dispose(); if (s.tex) s.tex.dispose(); }
    this.rivalSprites = [];
    const n = list.length;
    const half = n === 1 ? 0 : Math.min(ARC.maxDeg, 14 + n * 8) * Math.PI / 180;
    list.forEach((r, i) => {
      const a = n === 1 ? 0 : -half + (2 * half * i) / (n - 1);
      const x = Math.sin(a) * ARC.r;
      const z = ARC.cz - Math.cos(a) * ARC.r - (i % 2 ? 0.25 : 0);
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
      const mat = new THREE.MeshBasicMaterial({ color: 0x2a2a2a, transparent: true, alphaTest: 0.08, depthWrite: true, fog: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(PERSON_H * 0.62, PERSON_H, 1);
      group.add(mesh);
      this.scene.add(group);
      const s = { id: r.id, x, z, group, mesh, mat, tex: null, state: 'idle', glow: 0, target: 1 };
      this.rivalSprites.push(s);
      this._loadRivalTex(s, r.img);
    });
    this._leanRivals();
  }

  async _loadRivalTex(s, urls) {
    for (const u of urls) {
      const img = await loadImage(u);
      if (!img) continue;
      let src = img, cut = /\.png$/.test(u);
      if (!cut) src = TX.portraitCard(img); // portrait fallback: vignetted card
      const t = new THREE.Texture(src); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      t.anisotropy = 4;
      s.tex = t; s.mat.map = t; s.mat.color.set(0xffffff); s.mat.needsUpdate = true;
      const aspect = src.width / src.height;
      const h = cut ? PERSON_H : PERSON_H * 0.62;
      s.mesh.scale.set(h * aspect, h, 1);
      if (!cut) s.mesh.position.y = 0.6;
      return;
    }
  }

  _leanRivals() {
    const p = this.camPos, l = this.camLook;
    const elev = Math.atan2(p.y - l.y, Math.hypot(p.z - l.z, p.x - l.x));
    const lean = Math.min(0.75, Math.max(0, Math.PI / 2 - elev - 0.05));
    for (const s of this.rivalSprites) {
      s.group.rotation.set(-lean, 0, 0);
      s.group.rotation.y = Math.atan2(p.x - s.x, p.z - s.z) * 0.8;
    }
  }

  // state: 'idle' | 'active' | 'folded' | 'out' | 'win' | 'lose'
  setRivalState(id, state) {
    const s = this.rivalSprites.find((r) => r.id === id);
    if (s) s.state = state;
  }

  seatX(id) {
    const s = this.rivalSprites.find((r) => r.id === id);
    return s ? s.x : 0;
  }

  // Screen position (CSS px) of a rival's feet, for DOM chips.
  rivalScreen(id) {
    const s = this.rivalSprites.find((r) => r.id === id);
    if (!s || !this.W) return null;
    const v = new THREE.Vector3(s.x, 0, s.z + 0.25).project(this.camera);
    const top = new THREE.Vector3(0, s.mesh.scale.y * 0.95, 0);
    s.group.localToWorld(top); top.project(this.camera);
    return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H, top: (1 - top.y) / 2 * this.H };
  }

  // ---------- cash pile on the curb ----------
  _cash() {
    const group = this.cashGroup = new THREE.Group();
    group.position.set(2.15, ARENA.curbH, ARENA.curbZ + 0.85);
    this.scene.add(group);
    this.billMats = DENOMS.map((d, i) => new THREE.MeshStandardMaterial({ map: TX.billTexture(d, i + 1), roughness: 0.85, side: THREE.DoubleSide }));
    DENOMS.forEach(async (d, i) => {
      const img = await loadImage(`assets/ui/bills/${d}_front.jpg`);
      if (!img) return;
      const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 4;
      this.billMats[i].map = t; this.billMats[i].needsUpdate = true;
    });
    const geos = this.billGeos = [];
    for (let v = 0; v < 6; v++) {
      const g = new THREE.PlaneGeometry(0.98, 0.42, 8, 4);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      const a = Math.random() * 6, f = 0.5 + Math.random();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        p.setY(i, Math.sin(x * 5 * f + a) * 0.035 + Math.cos(z * 9 + a * 2) * 0.025 + x * x * 0.12 * (v % 2 ? 1 : -0.6) + (Math.random() - 0.5) * 0.02);
      }
      g.computeVertexNormals();
      geos.push(g);
    }
    this.bills = [];
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 44; i++) {
      const di = i < 8 ? 3 : i < 16 ? 2 : i < 26 ? 4 : i < 34 ? 5 : i % 6;
      const m = new THREE.Mesh(geos[i % geos.length], this.billMats[di]);
      const ang = rnd() * Math.PI * 2, rad = Math.sqrt(rnd()) * (0.25 + i * 0.012);
      m.position.set(Math.cos(ang) * rad, 0.04 + i * 0.018, Math.sin(ang) * rad * 0.8);
      m.rotation.set((rnd() - 0.5) * 0.5, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.5);
      m.castShadow = true; m.receiveShadow = true; m.visible = false;
      group.add(m);
      this.bills.push(m);
    }
    this.cashTarget = 0; this.cashShown = 0;
  }

  setPot(pot, minBet) {
    this.cashTarget = pot <= 0 ? 0 : Math.min(this.bills.length, 2 + Math.floor((pot / Math.max(1, minBet)) * 1.4));
  }

  // Bills fly off the pile toward a winner ('you' or a rival id), fluttering like paper.
  flyCash(to, n = 10) {
    const from = new THREE.Vector3(); this.cashGroup.getWorldPosition(from);
    let dest;
    if (to === 'you') dest = new THREE.Vector3(0, 6, ARENA.zFront + 3);
    else { const s = this.rivalSprites.find((r) => r.id === to); dest = s ? new THREE.Vector3(s.x, 1.2, s.z + 0.4) : new THREE.Vector3(0, 1, -5); }
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.billGeos[i % this.billGeos.length], this.billMats[(i * 7) % 6]);
      m.castShadow = true;
      m.position.copy(from).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.2 + i * 0.02, (Math.random() - 0.5) * 0.4));
      this.scene.add(m);
      this.flying.push({ m, from: m.position.clone(), to: dest.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.5, (Math.random() - 0.5) * 0.8)),
        t: -i * 0.05, dur: 0.9 + Math.random() * 0.4, spin: new THREE.Vector3(Math.random() * 8, Math.random() * 6, Math.random() * 8), arc: 2 + Math.random() * 2 });
    }
  }

  // ---------- framing ----------
  setCameraMode(mode) {
    if (!CAMS[mode]) mode = 'shoulder';
    this.camMode = mode;
    if (this.W) this._fit();
  }

  // Slow-mo replay: camera swoops low onto a point (null to end).
  setReplayFocus(p) {
    this.replayFocus = p ? p.clone() : null;
    if (!p && this.W) this._fit();
  }

  resize(w, h, stage) {
    this.renderer.setSize(w, h, false);
    this.W = w; this.H = h; this.stageBand = stage;
    this._fit(true);
  }

  _fit(snap = false) {
    const w = this.W, h = this.H, stage = this.stageBand;
    const top = stage ? stage.top : 0, bottom = stage ? stage.bottom : h;
    const Hs = Math.max(120, bottom - top), yc = (top + bottom) / 2;
    const preset = CAMS[this.camMode];
    const cam = this.camera;
    cam.position.copy(preset.pos); cam.lookAt(preset.look); cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    const A = ARENA;
    const pts = this.camMode === 'low'
      ? [[-A.xWall + 0.4, 0, -1.5], [A.xWall - 0.4, 0, -1.5], [0, PERSON_H * 0.9, ARC.cz - ARC.r - 0.6], [0, A.curbH, A.curbZ + 0.5]]
      : [[-A.xWall, 0, A.zBack], [A.xWall, 0, A.zBack], [0, PERSON_H * 0.86, ARC.cz - ARC.r - PERSON_H * 0.5], [-A.xWall, A.curbH, A.curbZ + 1.5], [A.xWall, A.curbH, A.curbZ + 1.5]];
    let tv = 0, th = 0;
    const v = new THREE.Vector3();
    for (const p of pts) {
      v.set(...p).applyMatrix4(inv);
      tv = Math.max(tv, Math.abs(v.y / v.z)); th = Math.max(th, Math.abs(v.x / v.z));
    }
    const aspectStage = w / Hs;
    const tanStage = Math.max(tv, th / aspectStage) * 1.04;
    const Hv = 2 * Math.max(yc, h - yc);
    const tanV = tanStage * (Hv / Hs);
    this.fovTarget = 2 * Math.atan(tanV) * 180 / Math.PI;
    this.view = { Hv, yc };
    if (snap) { this.fov = this.fovTarget; this.camPos.copy(preset.pos); this.camLook.copy(preset.look); }
    this._applyProjection();
    this._leanRivals();
  }

  _applyProjection() {
    const cam = this.camera, w = this.W, h = this.H;
    if (!this.view) return;
    const { Hv, yc } = this.view;
    cam.fov = this.fov;
    cam.aspect = w / Hv;
    cam.setViewOffset(w, Hv, 0, Hv / 2 - yc, w, h);
    cam.updateProjectionMatrix();
  }

  setPixelRatio(dpr) {
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    if (this.W) this.renderer.setSize(this.W, this.H, false);
  }

  triggerPolice() { this.police.t = 0; if (this.police.onStart) this.police.onStart(); }

  update(dt) {
    const t = this.time += dt;
    let k = 1 + Math.sin(t * 1.3) * 0.015;
    if (this.fluorescent) {
      if (Math.random() < 0.006) this._flick = 0.25;
      if (this._flick > 0) { this._flick -= dt; k *= Math.random() < 0.5 ? 0.35 : 1; }
    }
    this.key.intensity = this.keyBase * k;
    this.neons.forEach((l, i) => {
      const n = l.userData; if (!n) return;
      let f = 1;
      if (n.mode === 'buzz') f = (Math.random() < 0.04 ? 0.2 : 1) * (0.92 + Math.sin(t * 50 + i) * 0.08);
      else if (n.mode === 'blink') f = (Math.floor(t * 1.2) % 5 === 4) ? 0.05 : (Math.random() < 0.02 ? 0.3 : 1);
      l.intensity = n.i * f;
    });
    // police sweep
    const P = this.police;
    if (P.t < 0 && this.policeEnabled) { P.next -= dt; if (P.next <= 0) this.triggerPolice(); }
    if (P.t >= 0) {
      P.t += dt;
      const u = P.t / 5;
      const env = Math.sin(Math.min(1, u) * Math.PI);
      const red = Math.floor(P.t * 6) % 2 === 0;
      this.policeLight.color.set(red ? 0xff1010 : 0x1840ff);
      this.policeLight.intensity = 90 * env * env;
      this.policeLight.position.set(-14 + 28 * u, 3.5, 3 - 4 * u);
      if (u >= 1) { P.t = -1; P.next = 40 + Math.random() * 50; this.policeLight.intensity = 0; }
    }
    // rain
    if (this.rain.visible) {
      this.rain.position.y -= dt * 22;
      if (this.rain.position.y < -7) this.rain.position.y += 7;
    }
    // cash pile
    if (this.cashShown !== this.cashTarget) {
      this.cashShown += this.cashShown < this.cashTarget ? 1 : -1;
      this.bills.forEach((b, i) => { b.visible = i < this.cashShown; });
    }
    // flying bills
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt;
      const u = Math.max(0, f.t / f.dur);
      if (u >= 1) { this.scene.remove(f.m); this.flying.splice(i, 1); continue; }
      const e = u * u * (3 - 2 * u);
      f.m.position.lerpVectors(f.from, f.to, e);
      f.m.position.y += Math.sin(u * Math.PI) * f.arc + Math.sin(t * 9 + i) * 0.05;
      f.m.rotation.set(f.spin.x * u, f.spin.y * u, f.spin.z * u);
    }
    // rival sprites: tint by state, breathe
    for (const s of this.rivalSprites) {
      if (!s.tex) continue;
      const tgt = { idle: 0.78, active: 1.08, folded: 0.32, out: 0.12, win: 1.15, lose: 0.6 }[s.state] ?? 0.78;
      s.glow += (tgt - s.glow) * Math.min(1, dt * 6);
      const c = Math.min(1, s.glow);
      s.mat.color.setRGB(c, c * (s.state === 'lose' ? 0.85 : 1), c * (s.state === 'lose' ? 0.85 : 1));
      const breathe = 1 + Math.sin(t * 1.6 + s.x * 3) * 0.006 + (s.state === 'active' ? 0.03 : 0);
      s.group.scale.setScalar(breathe);
    }
    // camera
    let tp = CAMS[this.camMode].pos, tl = CAMS[this.camMode].look, fov = this.fovTarget;
    if (this.replayFocus) {
      const f = this.replayFocus;
      tl = f; tp = new THREE.Vector3(f.x * 0.6 + 1.2, 2.6, f.z + 4.2); fov = 38;
    }
    const kk = Math.min(1, dt * (this.replayFocus ? 2.2 : 3.5));
    this.camPos.lerp(tp, kk); this.camLook.lerp(tl, kk);
    if (Math.abs(this.fov - fov) > 0.01) { this.fov += (fov - this.fov) * kk; this._applyProjection(); }
    this.impactKick = Math.max(0, this.impactKick - dt * 4);
    const s = this.shake * 0.06 + this.impactKick * 0.05;
    const cam = this.camera;
    cam.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z + (Math.random() - 0.5) * s);
    cam.lookAt(this.camLook);
    this._leanRivals();
    this.renderer.render(this.scene, cam);
  }
}
