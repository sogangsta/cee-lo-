// Chunky comic dice: cream rounded cube, black pips, thick black inverted-hull outline,
// 3-step toon shading, soft contact shadow blob.
import * as THREE from '../../vendor/three.module.js';
import { FACE_VALUES } from './dice.js';

const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.27, 0.23], [0.73, 0.23], [0.27, 0.5], [0.73, 0.5], [0.27, 0.77], [0.73, 0.77]],
};

function faceTexture(n) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#FBF1DE';
  g.fillRect(0, 0, S, S);
  // faint halftone dots towards one corner for an inked, printed feel
  g.fillStyle = 'rgba(140,106,122,0.22)';
  for (let y = 8; y < S; y += 14) for (let x = 8 + ((y / 14) % 2) * 7; x < S; x += 14) {
    const d = (x + y) / (2 * S);
    const r = Math.max(0, (d - 0.55) * 9);
    if (r > 0.2) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  }
  // inked border inside the face (reads as the rounded edge line)
  g.strokeStyle = '#111'; g.lineWidth = 9;
  g.strokeRect(4.5, 4.5, S - 9, S - 9);
  const pr = n === 1 ? 30 : 23;
  for (const [u, v] of PIPS[n]) {
    g.fillStyle = n === 1 ? '#E0245E' : '#111';
    g.beginPath(); g.arc(u * S, v * S, pr, 0, Math.PI * 2); g.fill();
    // little highlight nick on each pip, comic style
    g.fillStyle = 'rgba(251,241,222,0.55)';
    g.beginPath(); g.arc(u * S - pr * 0.35, v * S - pr * 0.35, pr * 0.22, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Rounded cube with the six BoxGeometry material groups preserved.
function roundedBox(size, radius, seg = 5) {
  const g = new THREE.BoxGeometry(size, size, size, seg, seg, seg);
  const pos = g.attributes.position, nor = g.attributes.normal;
  const h = size / 2 - radius;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    c.set(THREE.MathUtils.clamp(v.x, -h, h), THREE.MathUtils.clamp(v.y, -h, h), THREE.MathUtils.clamp(v.z, -h, h));
    n.subVectors(v, c);
    if (n.lengthSq() < 1e-12) n.fromBufferAttribute(nor, i); else n.normalize();
    v.copy(c).addScaledVector(n, radius);
    pos.setXYZ(i, v.x, v.y, v.z);
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  pos.needsUpdate = true; nor.needsUpdate = true;
  return g;
}

let _gradient = null;
export function toonGradient() {
  if (_gradient) return _gradient;
  const data = new Uint8Array([90, 90, 90, 255, 190, 190, 190, 255, 255, 255, 255, 255]);
  _gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  _gradient.minFilter = _gradient.magFilter = THREE.NearestFilter;
  _gradient.needsUpdate = true;
  return _gradient;
}

export function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(17,17,17,0.75)');
  gr.addColorStop(0.45, 'rgba(17,17,17,0.45)');
  gr.addColorStop(1, 'rgba(17,17,17,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let _shared = null;
function shared() {
  if (_shared) return _shared;
  const geo = roundedBox(1, 0.17);
  const grad = toonGradient();
  // FACE_VALUES lists the value on each BoxGeometry face (+x,-x,+y,-y,+z,-z)
  const mats = FACE_VALUES.map((v) => new THREE.MeshToonMaterial({ map: faceTexture(v), gradientMap: grad }));
  const hullMat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
  _shared = { geo, mats, hullMat, blobTex: blobTexture() };
  return _shared;
}

// One set of three dice. Several sets can be on the table at once (rollMany).
export class DiceView {
  // scale: metres per physics unit (= die edge in metres)
  constructor(scene, scale) {
    this.scale = scale;
    const sh = shared();
    this.baseMats = sh.mats;
    this.tint = null;
    this.dice = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(sh.geo, sh.mats);
      const hull = new THREE.Mesh(sh.geo, sh.hullMat);
      hull.scale.setScalar(1.11);
      g.add(hull, body);
      g.scale.setScalar(scale);
      g.visible = false;
      scene.add(g);
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: sh.blobTex, transparent: true, depthWrite: false }));
      blob.rotation.x = -Math.PI / 2;
      blob.renderOrder = 1;
      blob.visible = false;
      scene.add(blob);
      this.dice.push({ g, blob, body });
    }
  }

  // tint the dice towards a roller's accent colour (null = classic cream)
  setTint(color, amount = 0.5) {
    const key = color ? color + ':' + amount : null;
    if (key === this.tint) return;
    this.tint = key;
    if (this.tintMats) { this.tintMats.forEach((m) => m.dispose()); this.tintMats = null; }
    let mats = this.baseMats;
    if (color) {
      // low-saturation accents (greys, mauves) get a saturation boost so sets stay tellable apart
      const acc = new THREE.Color(color), hsl = {};
      acc.getHSL(hsl);
      acc.setHSL(hsl.h || 0.6, Math.max(hsl.s, 0.55), Math.min(0.62, Math.max(0.45, hsl.l)));
      const c = new THREE.Color(0xffffff).lerp(acc, amount);
      mats = this.tintMats = this.baseMats.map((m) => { const k = m.clone(); k.color.copy(c); return k; });
    }
    for (const d of this.dice) d.body.material = mats;
  }

  sync(bodies) {
    const s = this.scale;
    bodies.forEach((b, i) => {
      const d = this.dice[i];
      const p = b.position;
      const vis = p.y > -10;
      d.g.visible = d.blob.visible = vis;
      if (!vis) return;
      d.g.position.set(p.x * s, p.y * s, p.z * s);
      d.g.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      const h = Math.max(0, p.y - 0.5);
      const k = 1 / (1 + h * 0.5);
      d.blob.position.set(p.x * s + 0.08 * s, 0.0015, p.z * s + 0.1 * s);
      d.blob.scale.setScalar(s * 1.9 * (1 + h * 0.15));
      d.blob.material.opacity = 0.85 * k;
    });
  }
}
