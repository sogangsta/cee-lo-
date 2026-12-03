// Procedural comic-ink sprite textures for FX (flat colours, thick black ink, halftone).
// Every sprite can be overridden by a file: if assets/fx/index.json lists the name, the engine
// loads assets/fx/{name}.webp instead (same frame layout: frames side by side, equal widths).
import * as THREE from '../../vendor/three.module.js';

const INK = '#111', CREAM = '#FBF1DE', MUSTARD = '#E3A92B', PINK = '#FF3E9A', MINT = '#6FD3B4', MAUVE = '#8C6A7A', BROWN = '#8A5A44', GREY = '#8F9098';
export const PALETTE = { INK, CREAM, MUSTARD, PINK, MINT, MAUVE, BROWN, GREY };

const cache = new Map();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, frames = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData = { frames, aspect: (c.width / frames) / c.height };
  return t;
}
// frames drawn side by side; draw(g, i, w, h) with the context translated to frame i
function atlas(frames, w, h, draw) {
  const c = canvas(w * frames, h);
  const g = c.getContext('2d');
  for (let i = 0; i < frames; i++) {
    g.save(); g.translate(i * w, 0);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.lineJoin = 'round'; g.lineCap = 'round';
    draw(g, i, w, h);
    g.restore();
  }
  return c;
}
function halftone(g, x0, y0, w, h, color, step = 8, fn = () => 0.5) {
  g.save(); g.fillStyle = color;
  for (let y = y0; y < y0 + h; y += step) for (let x = x0 + ((y / step) % 2) * step / 2; x < x0 + w; x += step) {
    const r = fn((x - x0) / w, (y - y0) / h) * step * 0.5;
    if (r > 0.4) { g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); }
  }
  g.restore();
}
function blobPath(g, cx, cy, r, lumps, seed, wob = 0.18) {
  g.beginPath();
  const n = lumps * 8;
  for (let k = 0; k <= n; k++) {
    const a = k / n * Math.PI * 2;
    const rr = r * (1 + wob * Math.abs(Math.sin(a * lumps / 2 + seed)) - wob * 0.5);
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    k ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
}
const R = (s) => { let x = Math.sin(s * 99.13) * 43758.5453; return x - Math.floor(x); };

const DRAW = {
  // comic flame tongue, 4 frames
  flame: () => atlas(4, 128, 192, (g, i, w, h) => {
    const sway = [0, 8, -6, 4][i], tip = [0.08, 0.12, 0.06, 0.1][i];
    const shape = (k, col) => {
      g.beginPath();
      g.moveTo(w * 0.5, h * 0.97);
      g.bezierCurveTo(w * (0.5 - 0.42 * k), h * 0.95, w * (0.5 - 0.44 * k), h * 0.55, w * 0.5 - 0.12 * w * k + sway * 0.5, h * 0.42);
      g.bezierCurveTo(w * 0.36 + sway, h * 0.3, w * 0.42 + sway, h * 0.25, w * 0.5 + sway * 1.6, h * (tip + 0.08 * (1 - k)));
      g.bezierCurveTo(w * 0.66 + sway, h * 0.3, w * (0.5 + 0.48 * k), h * 0.5, w * (0.5 + 0.4 * k), h * 0.8);
      g.bezierCurveTo(w * (0.5 + 0.36 * k), h * 0.95, w * 0.6, h * 0.97, w * 0.5, h * 0.97);
      g.closePath();
      g.fillStyle = col; g.fill();
    };
    shape(1, '#FF5A1F'); g.lineWidth = 7; g.strokeStyle = INK; g.stroke();
    shape(0.68, '#FFB021');
    shape(0.36, '#FFF2B0');
  }),
  // puffy smoke / dust cloud, 3 variants (lumpy outline, soft shaded underside, halftone)
  puff: () => atlas(3, 256, 256, (g, i, w, h) => {
    const lumps = [[0.5, 0.56, 0.27], [0.3, 0.6, 0.19], [0.7, 0.6, 0.2], [0.4, 0.4, 0.2], [0.61, 0.41, 0.18], [0.5, 0.68, 0.2]];
    const pts = lumps.map(([x, y, r], k) => [x + (R(i * 7 + k) - 0.5) * 0.08, y + (R(i * 3 + k) - 0.5) * 0.08, r * (0.9 + R(i + k * 5) * 0.25)]);
    const shape = (pad) => { g.beginPath(); for (const [x, y, r] of pts) { g.moveTo(x * w + r * w + pad, y * h); g.arc(x * w, y * h, r * w + pad, 0, 6.283); } };
    shape(6); g.fillStyle = INK; g.fill();
    shape(0); g.fillStyle = '#F3EEE3'; g.fill();
    g.save(); shape(0); g.clip();
    const gr = g.createLinearGradient(0, h * 0.3, 0, h * 0.9);
    gr.addColorStop(0, 'rgba(143,144,152,0)'); gr.addColorStop(1, 'rgba(120,118,130,0.55)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    halftone(g, 0, h * 0.35, w, h * 0.65, 'rgba(90,80,90,0.3)', 10, (u, v) => Math.max(0, v - 0.2) * 1.3);
    // inner contour lines for the comic "lumps"
    g.strokeStyle = 'rgba(17,17,17,0.35)'; g.lineWidth = 3;
    for (const [x, y, r] of pts.slice(1, 4)) { g.beginPath(); g.arc(x * w, y * h, r * w * 0.92, 3.6, 5.2); g.stroke(); }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.ellipse(w * 0.4, h * 0.33, w * 0.07, h * 0.035, -0.4, 0, 6.283); g.fill();
  }),
  // 4-point sparkle star, 2 frames (gold, white)
  sparkle: () => atlas(2, 128, 128, (g, i, w, h) => {
    const star = (r1, r2) => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 - Math.PI / 2, r = k % 2 ? r2 : r1; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } g.closePath(); };
    star(w * 0.46, w * 0.12); g.fillStyle = INK; g.fill();
    star(w * 0.38, w * 0.08); g.fillStyle = i ? '#FFFFFF' : '#FFD84A'; g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.06, 0, 6.283); g.fill();
  }),
  // water droplet, 2 frames (drop, round blob)
  droplet: () => atlas(2, 96, 128, (g, i, w, h) => {
    g.beginPath();
    if (i === 0) { g.moveTo(w / 2, h * 0.08); g.bezierCurveTo(w * 0.85, h * 0.5, w * 0.85, h * 0.92, w / 2, h * 0.92); g.bezierCurveTo(w * 0.15, h * 0.92, w * 0.15, h * 0.5, w / 2, h * 0.08); }
    else g.arc(w / 2, h * 0.55, w * 0.34, 0, 6.283);
    g.fillStyle = '#5EC8F2'; g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
    g.fillStyle = '#E8FAFF'; g.beginPath(); g.ellipse(w * 0.4, h * 0.62, w * 0.08, h * 0.12, 0.3, 0, 6.283); g.fill();
  }),
  // splash crown (side view)
  splash: () => atlas(1, 256, 192, (g, i, w, h) => {
    g.beginPath(); g.moveTo(w * 0.05, h * 0.95);
    const spikes = [[0.12, 0.45], [0.22, 0.75], [0.3, 0.2], [0.4, 0.6], [0.5, 0.05], [0.6, 0.62], [0.7, 0.18], [0.78, 0.72], [0.88, 0.4]];
    for (const [x, y] of spikes) g.lineTo(w * x, h * y);
    g.lineTo(w * 0.95, h * 0.95); g.closePath();
    g.fillStyle = '#5EC8F2'; g.fill(); g.lineWidth = 7; g.strokeStyle = INK; g.stroke();
    g.save(); g.clip();
    g.fillStyle = '#E8FAFF'; g.beginPath(); g.ellipse(w * 0.5, h * 0.92, w * 0.42, h * 0.22, 0, 0, 6.283); g.fill();
    halftone(g, 0, 0, w, h, 'rgba(30,120,170,0.4)', 9, (u, v) => (1 - v) * 0.9);
    g.restore();
  }),
  // chip shard / crumb, 3 frames
  crumb: () => atlas(3, 64, 64, (g, i, w, h) => {
    g.beginPath();
    const n = 3 + i; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i, r = w * (0.28 + R(k + i * 9) * 0.16); g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#F2C04A'; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    g.fillStyle = '#C98A1E'; g.beginPath(); g.arc(w * 0.45, h * 0.5, 3, 0, 6.283); g.fill();
  }),
  leaf: () => atlas(3, 64, 64, (g, i, w, h) => {
    g.save(); g.translate(w / 2, h / 2); g.rotate(i * 0.8);
    g.beginPath(); g.moveTo(-w * 0.38, 0); g.quadraticCurveTo(0, -h * 0.34, w * 0.38, 0); g.quadraticCurveTo(0, h * 0.34, -w * 0.38, 0); g.closePath();
    g.fillStyle = ['#7DB35A', '#C9A23A', '#A8643A'][i]; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.moveTo(-w * 0.3, 0); g.lineTo(w * 0.3, 0); g.lineWidth = 2; g.stroke();
    g.restore();
  }),
  feather: () => atlas(1, 64, 128, (g, i, w, h) => {
    g.beginPath(); g.moveTo(w / 2, h * 0.05); g.quadraticCurveTo(w * 0.95, h * 0.4, w / 2, h * 0.95); g.quadraticCurveTo(w * 0.05, h * 0.4, w / 2, h * 0.05);
    g.fillStyle = '#C9CBD3'; g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.moveTo(w / 2, h * 0.1); g.lineTo(w / 2, h * 0.98); g.lineWidth = 2; g.stroke();
  }),
  // broom: long handle + straw head (bristles at the bottom)
  broom: () => atlas(1, 256, 512, (g, i, w, h) => {
    // handle
    g.save(); g.translate(w * 0.5, 0);
    g.fillStyle = BROWN; g.strokeStyle = INK; g.lineWidth = 8;
    g.beginPath(); g.roundRect(-11, h * 0.02, 22, h * 0.6, 10); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-5, h * 0.05, 4, h * 0.55);
    // binding
    g.fillStyle = PINK; g.beginPath(); g.roundRect(-40, h * 0.56, 80, 34, 8); g.fill(); g.lineWidth = 7; g.stroke();
    // straw head
    g.beginPath(); g.moveTo(-40, h * 0.62); g.lineTo(40, h * 0.62); g.lineTo(w * 0.42, h * 0.97); g.lineTo(-w * 0.42, h * 0.97); g.closePath();
    g.fillStyle = MUSTARD; g.fill(); g.stroke();
    g.lineWidth = 3;
    for (let k = -8; k <= 8; k++) { g.beginPath(); g.moveTo(k * 4.5, h * 0.64); g.lineTo(k * w * 0.025, h * 0.96); g.stroke(); }
    halftone(g, -w * 0.45, h * 0.62, w * 0.9, h * 0.35, 'rgba(138,90,68,0.45)', 9, (u, v) => v);
    g.restore();
  }),
  // ring of keys, 2 frames (jangle)
  keys: () => atlas(2, 192, 192, (g, i, w, h) => {
    const cx = w * 0.5, cy = h * 0.3;
    g.lineWidth = 9; g.strokeStyle = INK; g.beginPath(); g.arc(cx, cy, 34, 0, 6.283); g.stroke();
    g.lineWidth = 5; g.strokeStyle = '#D8D9DE'; g.beginPath(); g.arc(cx, cy, 34, 0, 6.283); g.stroke();
    const angs = i ? [1.2, 1.7, 2.1, 0.7] : [1.0, 1.5, 2.3, 0.5];
    const cols = [MUSTARD, '#D8D9DE', MUSTARD, MINT];
    angs.forEach((a, k) => {
      g.save(); g.translate(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34); g.rotate(a - Math.PI / 2);
      g.fillStyle = cols[k]; g.strokeStyle = INK; g.lineWidth = 5;
      g.beginPath(); g.arc(0, 18, 17, 0, 6.283); g.fill(); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(0, 14, 5, 0, 6.283); g.fill();
      g.fillStyle = cols[k]; g.beginPath(); g.rect(-6, 32, 12, 52); g.fill(); g.stroke();
      g.beginPath(); g.rect(6, 62, 10, 7); g.rect(6, 74, 12, 7); g.fill(); g.stroke();
      g.restore();
    });
  }),
  // folding hand fan, 2 frames (closed, open)
  fan: () => atlas(2, 256, 256, (g, i, w, h) => {
    const cx = w / 2, cy = h * 0.88, spread = i ? 1.9 : 0.35, r = h * 0.78;
    const n = 9;
    for (let k = n - 1; k >= 0; k--) {
      const a0 = -Math.PI / 2 - spread / 2 + spread * k / n, a1 = a0 + spread / n;
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath();
      g.fillStyle = k % 2 ? PINK : '#FF8CC4'; g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
    }
    g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2 - spread / 2, -Math.PI / 2 + spread / 2); g.lineWidth = 9; g.stroke();
    // lace dots along the edge
    g.fillStyle = CREAM;
    for (let k = 0; k <= 14; k++) { const a = -Math.PI / 2 - spread / 2 + spread * k / 14; g.beginPath(); g.arc(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14), 4, 0, 6.283); g.fill(); }
    g.fillStyle = MUSTARD; g.beginPath(); g.arc(cx, cy, 12, 0, 6.283); g.fill(); g.lineWidth = 5; g.stroke();
  }),
  // pigeon, 2 frames (wings up / down), flying right
  pigeon: () => atlas(2, 256, 192, (g, i, w, h) => {
    g.strokeStyle = INK; g.lineWidth = 7;
    const wing = (up) => {
      g.beginPath(); g.moveTo(w * 0.42, h * 0.52);
      if (up) { g.quadraticCurveTo(w * 0.3, h * 0.05, w * 0.62, h * 0.08); g.quadraticCurveTo(w * 0.58, h * 0.35, w * 0.6, h * 0.5); }
      else { g.quadraticCurveTo(w * 0.32, h * 0.95, w * 0.62, h * 0.92); g.quadraticCurveTo(w * 0.6, h * 0.7, w * 0.6, h * 0.55); }
      g.closePath(); g.fillStyle = '#9EA2AE'; g.fill(); g.stroke();
      g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(w * (0.47 + k * 0.04), h * 0.5); g.lineTo(w * (0.44 + k * 0.05), up ? h * 0.2 : h * 0.82); g.stroke(); } g.lineWidth = 7;
    };
    if (i === 0) wing(true);
    // body
    g.beginPath(); g.ellipse(w * 0.5, h * 0.55, w * 0.25, h * 0.17, -0.1, 0, 6.283); g.fillStyle = '#B4B8C4'; g.fill(); g.stroke();
    // tail
    g.beginPath(); g.moveTo(w * 0.27, h * 0.55); g.lineTo(w * 0.08, h * 0.48); g.lineTo(w * 0.1, h * 0.66); g.closePath(); g.fillStyle = '#7E8290'; g.fill(); g.stroke();
    // head
    g.beginPath(); g.arc(w * 0.76, h * 0.42, h * 0.12, 0, 6.283); g.fillStyle = '#6F7385'; g.fill(); g.stroke();
    g.fillStyle = MINT; g.beginPath(); g.ellipse(w * 0.7, h * 0.55, w * 0.05, h * 0.05, 0, 0, 6.283); g.fill();
    g.fillStyle = '#FF7A1F'; g.beginPath(); g.moveTo(w * 0.86, h * 0.4); g.lineTo(w * 0.95, h * 0.44); g.lineTo(w * 0.86, h * 0.47); g.closePath(); g.fill(); g.lineWidth = 4; g.stroke();
    g.fillStyle = '#FFF'; g.beginPath(); g.arc(w * 0.78, h * 0.38, 7, 0, 6.283); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(w * 0.79, h * 0.38, 3.5, 0, 6.283); g.fill();
    if (i === 1) { g.lineWidth = 7; wing(false); }
  }),
  // sneaker, side view, toe pointing right, sole at the bottom
  foot: () => atlas(1, 384, 256, (g, i, w, h) => {
    g.strokeStyle = INK; g.lineWidth = 9;
    // leg
    g.fillStyle = '#3B4A7A'; g.beginPath(); g.roundRect(w * 0.18, -20, w * 0.26, h * 0.5, 18); g.fill(); g.stroke();
    // upper
    g.beginPath(); g.moveTo(w * 0.12, h * 0.42); g.lineTo(w * 0.5, h * 0.36); g.quadraticCurveTo(w * 0.92, h * 0.5, w * 0.95, h * 0.75); g.lineTo(w * 0.08, h * 0.78); g.closePath();
    g.fillStyle = MINT; g.fill(); g.stroke();
    g.fillStyle = CREAM; g.beginPath(); g.moveTo(w * 0.5, h * 0.37); g.quadraticCurveTo(w * 0.62, h * 0.5, w * 0.72, h * 0.48); g.lineTo(w * 0.6, h * 0.4); g.closePath(); g.fill(); g.lineWidth = 5; g.stroke();
    // swoosh-free stripe
    g.fillStyle = PINK; g.beginPath(); g.moveTo(w * 0.25, h * 0.66); g.quadraticCurveTo(w * 0.55, h * 0.48, w * 0.8, h * 0.62); g.quadraticCurveTo(w * 0.55, h * 0.6, w * 0.25, h * 0.7); g.closePath(); g.fill(); g.stroke();
    // sole
    g.lineWidth = 9; g.fillStyle = CREAM; g.beginPath(); g.roundRect(w * 0.06, h * 0.76, w * 0.9, h * 0.14, 14); g.fill(); g.stroke();
    g.lineWidth = 4; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(w * (0.12 + k * 0.095), h * 0.84); g.lineTo(w * (0.15 + k * 0.095), h * 0.9); g.stroke(); }
  }),
  // chomping mouth, 2 frames (open / shut)
  mouth: () => atlas(2, 256, 256, (g, i, w, h) => {
    const open = i === 0 ? 0.34 : 0.06;
    g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.44, h * (0.12 + open), 0, 0, 6.283); g.fillStyle = '#7A1E3A'; g.fill(); g.stroke();
    g.fillStyle = '#FFFFFF'; g.lineWidth = 5;
    for (let k = 0; k < 6; k++) {
      const x = w * (0.18 + k * 0.128);
      g.beginPath(); g.moveTo(x - 15, h / 2 - h * (0.1 + open) + 4); g.lineTo(x + 15, h / 2 - h * (0.1 + open) + 4); g.lineTo(x, h / 2 - h * (0.1 + open) + 34 * (open > 0.1 ? 1 : 0.4)); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x - 15, h / 2 + h * (0.1 + open) - 4); g.lineTo(x + 15, h / 2 + h * (0.1 + open) - 4); g.lineTo(x, h / 2 + h * (0.1 + open) - 34 * (open > 0.1 ? 1 : 0.4)); g.closePath(); g.fill(); g.stroke();
    }
    g.lineWidth = 12; g.strokeStyle = '#E86A7A';
    g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.47, h * (0.15 + open), 0, 0, 6.283); g.stroke();
    g.lineWidth = 6; g.strokeStyle = INK;
    g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.49, h * (0.17 + open), 0, 0, 6.283); g.stroke();
  }),
  // magnifying glass with an eye in the lens
  magnifier: () => atlas(1, 256, 320, (g, i, w, h) => {
    g.strokeStyle = INK; g.lineWidth = 10;
    g.save(); g.translate(w * 0.5, h * 0.62); g.rotate(-0.5);
    g.fillStyle = BROWN; g.beginPath(); g.roundRect(-16, 30, 32, 120, 12); g.fill(); g.stroke(); g.restore();
    g.beginPath(); g.arc(w * 0.5, h * 0.36, w * 0.38, 0, 6.283); g.fillStyle = 'rgba(200,240,255,0.92)'; g.fill();
    // eye
    g.save(); g.beginPath(); g.ellipse(w * 0.5, h * 0.36, w * 0.28, h * 0.13, 0, 0, 6.283); g.fillStyle = '#FFF'; g.fill(); g.lineWidth = 7; g.stroke(); g.clip();
    g.fillStyle = '#5B3A8C'; g.beginPath(); g.arc(w * 0.53, h * 0.37, w * 0.12, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(w * 0.53, h * 0.37, w * 0.055, 0, 6.283); g.fill();
    g.fillStyle = '#FFF'; g.beginPath(); g.arc(w * 0.5, h * 0.345, w * 0.025, 0, 6.283); g.fill();
    g.restore();
    g.lineWidth = 16; g.strokeStyle = MUSTARD; g.beginPath(); g.arc(w * 0.5, h * 0.36, w * 0.4, 0, 6.283); g.stroke();
    g.lineWidth = 7; g.strokeStyle = INK; g.beginPath(); g.arc(w * 0.5, h * 0.36, w * 0.44, 0, 6.283); g.stroke();
    g.beginPath(); g.arc(w * 0.5, h * 0.36, w * 0.35, 0, 6.283); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 8; g.beginPath(); g.arc(w * 0.5, h * 0.36, w * 0.28, 3.6, 4.3); g.stroke();
  }),
  // flat ground ring (ripples / shockwave on the cardboard)
  ring: () => atlas(1, 256, 256, (g, i, w, h) => {
    g.lineWidth = 16; g.strokeStyle = INK; g.beginPath(); g.arc(w / 2, h / 2, w * 0.42, 0, 6.283); g.stroke();
    g.lineWidth = 8; g.strokeStyle = '#E8FAFF'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.42, 0, 6.283); g.stroke();
  }),
  // BBQ sauce splat decal
  sauce: () => atlas(1, 512, 512, (g, i, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = INK;
    blobPath(g, cx, cy, w * 0.33, 7, 1.3, 0.3); g.fill();
    for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.3, r = w * (0.38 + R(k) * 0.07); g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, w * (0.025 + R(k + 3) * 0.03) + 5, 0, 6.283); g.fill(); }
    g.fillStyle = '#8E2A16';
    blobPath(g, cx, cy, w * 0.33 - 7, 7, 1.3, 0.3); g.fill();
    for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.3, r = w * (0.38 + R(k) * 0.07); g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, w * (0.025 + R(k + 3) * 0.03), 0, 6.283); g.fill(); }
    g.fillStyle = '#B8432A'; blobPath(g, cx - 8, cy - 10, w * 0.22, 5, 2, 0.25); g.fill();
    g.fillStyle = 'rgba(255,220,200,0.75)';
    g.beginPath(); g.ellipse(cx - w * 0.1, cy - h * 0.12, w * 0.07, h * 0.025, -0.5, 0, 6.283); g.fill();
    g.beginPath(); g.ellipse(cx + w * 0.08, cy + h * 0.05, w * 0.03, h * 0.012, -0.5, 0, 6.283); g.fill();
  }),
  // dark wet blotch for soaked cardboard
  wet: () => atlas(1, 256, 256, (g, i, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.48);
    gr.addColorStop(0, 'rgba(40,30,20,0.55)'); gr.addColorStop(0.7, 'rgba(40,30,20,0.4)'); gr.addColorStop(1, 'rgba(40,30,20,0)');
    g.fillStyle = gr; blobPath(g, w / 2, h / 2, w * 0.42, 6, 0.7, 0.25); g.fill();
  }),
  // soft radial glow (white; tint per particle)
  glow: () => atlas(1, 128, 128, (g, i, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }),
  // purple curse wisp, 3 frames
  wisp: () => atlas(3, 128, 128, (g, i, w, h) => {
    g.save(); g.translate(w / 2, h / 2); g.rotate(i * 2.1);
    g.lineWidth = 12; g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, w * 0.3, 0.2, 4.2); g.stroke();
    g.lineWidth = 6; g.strokeStyle = '#B36BFF'; g.beginPath(); g.arc(0, 0, w * 0.3, 0.2, 4.2); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(Math.cos(4.2) * w * 0.3, Math.sin(4.2) * w * 0.3, 11, 0, 6.283); g.fill();
    g.fillStyle = '#E2C4FF'; g.beginPath(); g.arc(Math.cos(4.2) * w * 0.3, Math.sin(4.2) * w * 0.3, 6, 0, 6.283); g.fill();
    g.restore();
  }),
  // little bird (gull "m"), 2 frames, for level fx
  bird: () => atlas(2, 64, 32, (g, i, w, h) => {
    g.strokeStyle = '#2A2A30'; g.lineWidth = 4;
    g.beginPath();
    if (i === 0) { g.moveTo(4, h * 0.4); g.quadraticCurveTo(w * 0.25, h * 0.05, w / 2, h * 0.6); g.quadraticCurveTo(w * 0.75, h * 0.05, w - 4, h * 0.4); }
    else { g.moveTo(4, h * 0.7); g.quadraticCurveTo(w * 0.25, h * 0.85, w / 2, h * 0.5); g.quadraticCurveTo(w * 0.75, h * 0.85, w - 4, h * 0.7); }
    g.stroke();
  }),
  fly: () => atlas(1, 32, 32, (g) => {
    g.fillStyle = 'rgba(220,230,240,0.8)'; g.beginPath(); g.ellipse(10, 11, 7, 4, -0.5, 0, 6.283); g.ellipse(22, 11, 7, 4, 0.5, 0, 6.283); g.fill();
    g.fillStyle = '#151515'; g.beginPath(); g.arc(16, 18, 5, 0, 6.283); g.fill();
  }),
  // heat shimmer streak (wavy translucent line)
  shimmer: () => atlas(1, 64, 256, (g, i, w, h) => {
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 5;
    g.beginPath(); for (let y = 0; y <= h; y += 4) g.lineTo(w / 2 + Math.sin(y / 18) * 10, y); g.stroke();
  }),
  // ember / spark dot
  ember: () => atlas(1, 32, 32, (g, i, w, h) => {
    g.fillStyle = INK; g.beginPath(); g.arc(16, 16, 11, 0, 6.283); g.fill();
    g.fillStyle = '#FFD84A'; g.beginPath(); g.arc(16, 16, 7, 0, 6.283); g.fill();
  }),
  // scruffy cookout dog running right, 2 frames (legs stretched / tucked)
  dog: () => atlas(2, 320, 224, (g, i, w, h) => {
    g.strokeStyle = INK; g.lineWidth = 8;
    const body = '#C98B4F', dark = '#8A5A44';
    const leg = (x, y, a, len = 62) => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = body; g.beginPath(); g.roundRect(-11, 0, 22, len, 10); g.fill(); g.stroke();
      g.fillStyle = CREAM; g.beginPath(); g.ellipse(4, len, 15, 9, 0, 0, 6.283); g.fill(); g.stroke();
      g.restore();
    };
    const st = i === 0 ? 1 : -0.35;
    // far legs first (darker), then body, then near legs
    g.save(); g.globalAlpha = 1; g.fillStyle = dark;
    leg(w * 0.3, h * 0.55, 0.9 * st + 0.1); leg(w * 0.66, h * 0.55, -0.8 * st);
    g.restore();
    // tail
    g.fillStyle = body; g.beginPath(); g.moveTo(w * 0.2, h * 0.42);
    g.quadraticCurveTo(w * 0.04, h * (i ? 0.12 : 0.2), w * 0.08, h * (i ? 0.05 : 0.1)); g.quadraticCurveTo(w * 0.14, h * 0.25, w * 0.24, h * 0.5); g.closePath(); g.fill(); g.stroke();
    // body
    g.beginPath(); g.ellipse(w * 0.46, h * 0.5, w * 0.29, h * 0.17, -0.05, 0, 6.283); g.fillStyle = body; g.fill(); g.stroke();
    halftone(g, w * 0.2, h * 0.36, w * 0.5, h * 0.3, 'rgba(17,17,17,0.18)', 9, (u, v) => v * 0.9);
    g.fillStyle = CREAM; g.beginPath(); g.ellipse(w * 0.5, h * 0.6, w * 0.16, h * 0.06, 0, 0, 6.283); g.fill();
    leg(w * 0.34, h * 0.58, 0.75 * -st); leg(w * 0.62, h * 0.58, -0.9 * -st + 0.1);
    // head
    g.fillStyle = body; g.beginPath(); g.ellipse(w * 0.79, h * 0.32, w * 0.13, h * 0.15, 0.15, 0, 6.283); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(w * 0.9, h * 0.38, w * 0.07, h * 0.08, 0.1, 0, 6.283); g.fillStyle = CREAM; g.fill(); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.ellipse(w * 0.955, h * 0.34, 9, 7, 0, 0, 6.283); g.fill();
    // ear flapping
    g.fillStyle = dark; g.beginPath(); g.moveTo(w * 0.72, h * 0.2); g.quadraticCurveTo(w * 0.6, h * (i ? 0.02 : 0.12), w * 0.64, h * (i ? 0.0 : 0.38)); g.quadraticCurveTo(w * 0.7, h * 0.3, w * 0.78, h * 0.24); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#FFF'; g.beginPath(); g.arc(w * 0.83, h * 0.27, 10, 0, 6.283); g.fill(); g.lineWidth = 4; g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(w * 0.85, h * 0.27, 5, 0, 6.283); g.fill();
    // tongue
    g.fillStyle = PINK; g.beginPath(); g.ellipse(w * 0.9, h * 0.5, 9, 15, 0.3, 0, 6.283); g.fill(); g.lineWidth = 4; g.stroke();
    // red collar
    g.lineWidth = 8; g.strokeStyle = INK; g.beginPath(); g.moveTo(w * 0.69, h * 0.26); g.lineTo(w * 0.72, h * 0.52); g.stroke();
    g.lineWidth = 5; g.strokeStyle = '#E2453C'; g.beginPath(); g.moveTo(w * 0.69, h * 0.26); g.lineTo(w * 0.72, h * 0.52); g.stroke();
  }),
  // soft-serve cone
  icecream: () => atlas(1, 128, 192, (g, i, w, h) => {
    g.strokeStyle = INK; g.lineWidth = 6;
    g.fillStyle = MUSTARD; g.beginPath(); g.moveTo(w * 0.22, h * 0.45); g.lineTo(w * 0.78, h * 0.45); g.lineTo(w * 0.5, h * 0.97); g.closePath(); g.fill(); g.stroke();
    g.lineWidth = 3; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(w * (0.22 + k * 0.14), h * 0.45); g.lineTo(w * 0.5 - (k - 2) * 6, h * 0.9); g.stroke(); }
    g.lineWidth = 6;
    for (const [y, r, c] of [[0.4, 0.3, CREAM], [0.27, 0.24, PINK], [0.15, 0.16, CREAM]]) { g.fillStyle = c; g.beginPath(); g.ellipse(w * 0.5, h * y, w * r, h * 0.08, 0, 0, 6.283); g.fill(); g.stroke(); }
    g.fillStyle = '#E2453C'; g.beginPath(); g.arc(w * 0.5, h * 0.06, 9, 0, 6.283); g.fill(); g.stroke();
  }),
  // basketball skin (equirectangular)
  basketball: () => {
    const c = canvas(512, 256), g = c.getContext('2d');
    g.fillStyle = '#E8752A'; g.fillRect(0, 0, 512, 256);
    halftone(g, 0, 0, 512, 256, 'rgba(150,60,20,0.35)', 8, () => 0.45);
    g.strokeStyle = INK; g.lineWidth = 9;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke();
    for (const x of [128, 384]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    for (const x0 of [0, 256]) { g.beginPath(); for (let y = 0; y <= 256; y += 4) g.lineTo(x0 + 64 + Math.sin(y / 256 * Math.PI) * 40 - 40 + 40 * Math.cos(y / 256 * Math.PI * 2) * 0.4, y); g.stroke(); }
    return c;
  },
};

// sprite texture by name; procedural unless an override image exists (see header)
let overrides = null;
export function setOverrides(list, baseUrl) { overrides = { names: new Set(list || []), base: baseUrl }; }
export function spriteTex(name, frames) {
  if (cache.has(name)) return cache.get(name);
  const c = DRAW[name] ? DRAW[name]() : DRAW.glow();
  const nFrames = frames || FRAME_COUNT[name] || 1;
  const t = toTex(c, nFrames);
  cache.set(name, t);
  if (overrides && overrides.names.has(name)) {
    new THREE.TextureLoader().load(new URL(`${name}.webp`, overrides.base).href, (img) => {
      t.image = img.image; t.needsUpdate = true;
    }, undefined, () => {});
  }
  return t;
}
const FRAME_COUNT = { flame: 4, puff: 3, sparkle: 2, droplet: 2, crumb: 3, leaf: 3, keys: 2, fan: 2, pigeon: 2, mouth: 2, wisp: 3, bird: 2, dog: 2 };
export function spriteCanvas(name) { return DRAW[name] ? DRAW[name]() : null; }
