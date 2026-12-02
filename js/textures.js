// Procedural canvas textures: dice faces, bills, fallback ground, back wall, film grain, environment.
import * as THREE from 'three';

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function speckle(ctx, w, h, n, r, alphaMax, rng, light = false) {
  for (let i = 0; i < n; i++) {
    const a = rng() * alphaMax;
    ctx.fillStyle = light ? `rgba(255,240,210,${a})` : `rgba(30,20,10,${a})`;
    const rr = rng() * r + 0.4;
    ctx.beginPath(); ctx.arc(rng() * w, rng() * h, rr, 0, Math.PI * 2); ctx.fill();
  }
}

const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

// Returns { map, bump } canvases for one die face.
export function dieFace(value, size = 256) {
  const rng = rand(value * 7919);
  const S = size;
  const col = canvas(S), bmp = canvas(S);
  const c = col.getContext('2d'), b = bmp.getContext('2d');
  // ivory base with grime toward the edges
  c.fillStyle = '#e6dcc4'; c.fillRect(0, 0, S, S);
  const g = c.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(70,52,30,0.35)');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  speckle(c, S, S, 260, 1.4, 0.18, rng);
  speckle(c, S, S, 30, 4, 0.06, rng);
  // a faint smudge
  c.fillStyle = 'rgba(60,45,30,0.08)';
  c.beginPath(); c.ellipse(S * rng(), S * rng(), S * 0.2, S * 0.07, rng() * 3, 0, Math.PI * 2); c.fill();

  b.fillStyle = '#fff'; b.fillRect(0, 0, S, S);
  const r = (value === 1 ? 0.13 : 0.095) * S;
  for (const [px, py] of PIPS[value]) {
    const x = px * S, y = py * S;
    // engraved pip: dark well, a lighter lip at the top edge
    const pg = c.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.1, x, y, r);
    const red = value === 1;
    pg.addColorStop(0, red ? '#3a0606' : '#050403');
    pg.addColorStop(0.8, red ? '#5c0b0b' : '#14100c');
    pg.addColorStop(1, 'rgba(40,30,20,0.6)');
    c.fillStyle = pg; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    const bg = b.createRadialGradient(x, y, r * 0.55, x, y, r * 1.05);
    bg.addColorStop(0, '#000'); bg.addColorStop(1, '#fff');
    b.fillStyle = bg; b.beginPath(); b.arc(x, y, r * 1.05, 0, Math.PI * 2); b.fill();
  }
  return { map: col, bump: bmp };
}

// Generic, obviously-not-real banknote: grey-green paper, border, oval, denomination.
export function billTexture(denom, seed) {
  const rng = rand(seed);
  const W = 256, H = 112;
  const cv = canvas(W, H), c = cv.getContext('2d');
  c.fillStyle = '#8d987f'; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(30,45,30,0.7)'; c.lineWidth = 3; c.strokeRect(6, 6, W - 12, H - 12);
  c.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    c.strokeStyle = `rgba(40,60,40,${0.1 + rng() * 0.15})`;
    c.beginPath(); c.moveTo(10, 12 + i * 2.2); c.bezierCurveTo(80, rng() * H, 170, rng() * H, W - 10, 12 + i * 2.2); c.stroke();
  }
  c.fillStyle = '#7d8a70'; c.beginPath(); c.ellipse(W / 2, H / 2, 30, 38, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(25,35,25,0.65)'; c.beginPath(); c.ellipse(W / 2, H / 2 + 4, 17, 24, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(25,40,25,0.85)'; c.font = 'bold 26px Georgia, serif';
  c.fillText(String(denom), 14, 36); c.fillText(String(denom), W - 18 - c.measureText(String(denom)).width, H - 14);
  // grime + creases
  speckle(c, W, H, 200, 1.2, 0.25, rng);
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = `rgba(255,255,240,${0.08 + rng() * 0.1})`; c.lineWidth = 1 + rng();
    c.beginPath(); c.moveTo(rng() * W, 0); c.lineTo(rng() * W, H); c.stroke();
  }
  c.fillStyle = 'rgba(40,30,15,0.25)'; c.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Fallback for a missing ground.jpg: wet cracked asphalt, sodium pool, curb strip along the bottom.
export function fallbackGround(size = 1024) {
  const rng = rand(99);
  const cv = canvas(size), c = cv.getContext('2d');
  const S = size;
  c.fillStyle = '#1b1712'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const v = 20 + rng() * 40;
    c.fillStyle = `rgba(${v + 8},${v},${v - 6},${0.35 + rng() * 0.4})`;
    c.fillRect(rng() * S, rng() * S, 1 + rng() * 2.5, 1 + rng() * 2.5);
  }
  // puddles
  for (let i = 0; i < 7; i++) {
    c.fillStyle = 'rgba(5,4,3,0.55)';
    c.beginPath(); c.ellipse(rng() * S, rng() * S * 0.8, 40 + rng() * 120, 20 + rng() * 60, rng() * 3, 0, Math.PI * 2); c.fill();
  }
  // cracks
  c.strokeStyle = 'rgba(0,0,0,0.75)';
  for (let i = 0; i < 10; i++) {
    let x = rng() * S, y = rng() * S * 0.85; c.lineWidth = 1 + rng() * 2;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 14; k++) { x += (rng() - 0.5) * 60; y += (rng() - 0.5) * 60; c.lineTo(x, y); }
    c.stroke();
  }
  const g = c.createRadialGradient(S * 0.52, S * 0.4, S * 0.05, S * 0.52, S * 0.4, S * 0.62);
  g.addColorStop(0, 'rgba(255,150,60,0.45)'); g.addColorStop(0.5, 'rgba(200,100,30,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.6)');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  // curb
  const cy = S * 0.85;
  c.fillStyle = '#4a443c'; c.fillRect(0, cy, S, S - cy);
  for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(0,0,0,${rng() * 0.3})`; c.fillRect(rng() * S, cy + rng() * (S - cy), 2, 2); }
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, cy - 6, S, 8);
  for (let x = 0; x < S; x += S / 5) c.fillRect(x, cy, 3, S - cy);
  return cv;
}

// Dark grimy concrete/brick wall for the far side.
export function wallTexture() {
  const rng = rand(5);
  const W = 512, H = 256;
  const cv = canvas(W, H), c = cv.getContext('2d');
  c.fillStyle = '#2a2520'; c.fillRect(0, 0, W, H);
  // cinder blocks
  const bw = 64, bh = 32;
  for (let y = 0; y < H; y += bh) for (let x = -((y / bh) % 2) * bw / 2; x < W; x += bw) {
    const v = 30 + rng() * 18;
    c.fillStyle = `rgb(${v + 4},${v},${v - 4})`; c.fillRect(x + 2, y + 2, bw - 4, bh - 4);
  }
  speckle(c, W, H, 3000, 1.5, 0.35, rng);
  // water stains running down
  for (let i = 0; i < 14; i++) {
    const x = rng() * W, w = 6 + rng() * 30;
    const g = c.createLinearGradient(0, H * 0.2, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
    c.fillStyle = g; c.fillRect(x, H * 0.2 + rng() * 60, w, H);
  }
  // faded painted line and some tag-free grime
  c.fillStyle = 'rgba(160,140,90,0.16)'; c.fillRect(0, H * 0.62, W, 10);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Small equirect environment: black night with a warm lamp overhead and a few far lights.
export function envCanvas() {
  const W = 256, H = 128;
  const cv = canvas(W, H), c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#141010'); g.addColorStop(0.5, '#07070a'); g.addColorStop(1, '#030303');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const blob = (x, y, r, col) => {
    const rg = c.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  blob(W * 0.5, 6, 26, 'rgba(255,170,80,0.9)');
  blob(W * 0.1, H * 0.48, 10, 'rgba(255,120,40,0.5)');
  blob(W * 0.7, H * 0.47, 8, 'rgba(120,160,255,0.35)');
  blob(W * 0.85, H * 0.5, 6, 'rgba(255,60,60,0.35)');
  return cv;
}

// Film grain frames (as data URLs) for the CSS overlay.
export function grainFrames(n = 4, size = 160) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const cv = canvas(size), c = cv.getContext('2d');
    const img = c.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    out.push(cv.toDataURL('image/png'));
  }
  return out;
}

export function blobShadowTexture() {
  const cv = canvas(64), c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.6, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

// Fallback for a missing circle cut-out: the square portrait as a vignetted, rounded card.
export function portraitCard(img) {
  const W = 300, H = 380;
  const cv = canvas(W, H), c = cv.getContext('2d');
  const r = 26;
  c.beginPath();
  c.moveTo(r, 0); c.arcTo(W, 0, W, H, r); c.arcTo(W, H, 0, H, r); c.arcTo(0, H, 0, 0, r); c.arcTo(0, 0, W, 0, r); c.closePath();
  c.save(); c.clip();
  const s = Math.max(W / img.width, H / img.height);
  c.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  const g = c.createRadialGradient(W / 2, H * 0.42, W * 0.25, W / 2, H / 2, W * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.restore();
  c.lineWidth = 6; c.strokeStyle = 'rgba(20,16,12,0.9)'; c.stroke();
  return cv;
}
