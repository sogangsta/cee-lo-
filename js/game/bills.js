// Cartoon dollar bills ($1/$5/$10/$20) — fictional comic currency, drawn procedurally.
// billCanvas(value) -> HTMLCanvasElement (512x220). Used by ENGINE for textures and by the HUD
// as a fallback when assets/ui/bill_{v}.webp is missing.

export const BILL_W = 512, BILL_H = 220;

const STYLE = {
  1: { base: '#6FD3B4', dark: '#2E8C73', ink: '#111', word: 'ONE' },
  5: { base: '#E3A92B', dark: '#9C6A0E', ink: '#111', word: 'FIVE' },
  10: { base: '#FF3E9A', dark: '#A8125C', ink: '#111', word: 'TEN' },
  20: { base: '#8C6A7A', dark: '#4E3442', ink: '#111', word: 'TWENTY' },
};
const CREAM = '#FBF1DE', INK = '#111';
const DISPLAY = '"Bungee", "Bangers", Impact, "Arial Black", sans-serif';
const HAND = '"Permanent Marker", "Bangers", "Comic Sans MS", cursive';

const cache = new Map();

export function billCanvas(value) {
  const v = STYLE[value] ? value : 1;
  if (cache.has(v)) return cache.get(v);
  const c = makeCanvas(BILL_W, BILL_H);
  draw(c.getContext('2d'), v);
  cache.set(v, c);
  return c;
}

// Clears the cache (call after web fonts finish loading so text uses the real faces).
export function refreshBills() { cache.clear(); }

function makeCanvas(w, h) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  return new OffscreenCanvas(w, h);
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function halftone(ctx, x0, y0, w, h, color, step, maxR, gradFn) {
  ctx.fillStyle = color;
  for (let y = y0, row = 0; y < y0 + h; y += step, row++) {
    for (let x = x0 + (row % 2 ? step / 2 : 0); x < x0 + w; x += step) {
      const r = maxR * gradFn((x - x0) / w, (y - y0) / h);
      if (r < 0.4) continue;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function starburst(ctx, cx, cy, rO, rI, n, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? rI : rO, a = rot + (i / (n * 2)) * Math.PI * 2;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

function outlinedText(ctx, txt, x, y, font, fill, stroke, lw, align = 'center') {
  ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(txt, x, y);
  ctx.fillStyle = fill; ctx.fillText(txt, x, y);
}

// Grinning dice mascot
function mascot(ctx, cx, cy, s, st, value) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-0.12);
  // side face (3D-ish)
  ctx.fillStyle = st.dark; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(s / 2, -s / 2); ctx.lineTo(s / 2 + s * 0.22, -s / 2 - s * 0.16);
  ctx.lineTo(s / 2 + s * 0.22, s / 2 - s * 0.16); ctx.lineTo(s / 2, s / 2); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#F3E2BF';
  ctx.beginPath();
  ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(-s / 2 + s * 0.22, -s / 2 - s * 0.16);
  ctx.lineTo(s / 2 + s * 0.22, -s / 2 - s * 0.16); ctx.lineTo(s / 2, -s / 2); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // pips on top/side
  ctx.fillStyle = INK;
  [[0.05, -0.58], [0.35, -0.58]].forEach(([px, py]) => { ctx.beginPath(); ctx.ellipse(px * s, py * s, s * 0.05, s * 0.025, 0, 0, 7); ctx.fill(); });
  [[0.61, -0.2], [0.61, 0.12]].forEach(([px, py]) => { ctx.beginPath(); ctx.ellipse(px * s, py * s, s * 0.025, s * 0.05, 0, 0, 7); ctx.fill(); });
  // front face
  rr(ctx, -s / 2, -s / 2, s, s, s * 0.16);
  ctx.fillStyle = CREAM; ctx.fill(); ctx.lineWidth = 6; ctx.stroke();
  // eyes (pips as eyes) with shines
  for (const ex of [-0.2, 0.2]) {
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(ex * s, -0.14 * s, s * 0.09, s * 0.11, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex * s + s * 0.03, -0.18 * s, s * 0.03, 0, 7); ctx.fill();
  }
  // eyebrows (cocky)
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-0.32 * s, -0.33 * s); ctx.lineTo(-0.1 * s, -0.29 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.1 * s, -0.27 * s); ctx.lineTo(0.32 * s, -0.36 * s); ctx.stroke();
  // grin
  ctx.beginPath();
  ctx.moveTo(-0.3 * s, 0.08 * s);
  ctx.quadraticCurveTo(0, 0.5 * s, 0.32 * s, 0.04 * s);
  ctx.quadraticCurveTo(0, 0.2 * s, -0.3 * s, 0.08 * s);
  ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
  // tongue + gold tooth
  ctx.fillStyle = '#FF3E9A'; ctx.beginPath(); ctx.ellipse(0.02 * s, 0.24 * s, s * 0.1, s * 0.05, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#E3A92B'; ctx.fillRect(0.06 * s, 0.11 * s, s * 0.08, s * 0.07);
  ctx.lineWidth = 2; ctx.strokeRect(0.06 * s, 0.11 * s, s * 0.08, s * 0.07);
  // cheek blush dots
  ctx.fillStyle = 'rgba(255,62,154,.55)';
  for (const bx of [-0.36, 0.36]) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(bx * s + (i - 1) * 6, 0.06 * s, 2.6, 0, 7); ctx.fill(); }
  ctx.restore();
}

function draw(ctx, value) {
  const st = STYLE[value], W = BILL_W, H = BILL_H;
  ctx.clearRect(0, 0, W, H);
  // body
  rr(ctx, 6, 6, W - 12, H - 12, 18);
  ctx.fillStyle = st.base; ctx.fill();
  ctx.save(); ctx.clip();
  // paper halftone gradient
  halftone(ctx, 0, 0, W, H, 'rgba(0,0,0,.16)', 10, 3.3, (u, v) => Math.max(0, (u * 0.6 + v * 0.8) - 0.35));
  // sun-ray guilloche behind portrait
  ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = CREAM;
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2, a1 = a0 + Math.PI / 48;
    ctx.beginPath(); ctx.moveTo(330, 112);
    ctx.lineTo(330 + Math.cos(a0) * 400, 112 + Math.sin(a0) * 400);
    ctx.lineTo(330 + Math.cos(a1) * 400, 112 + Math.sin(a1) * 400); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
  // inner frame
  ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.setLineDash([10, 6]);
  rr(ctx, 22, 22, W - 44, H - 44, 10); ctx.stroke(); ctx.setLineDash([]);
  // portrait oval
  ctx.save();
  ctx.beginPath(); ctx.ellipse(330, 112, 84, 72, 0, 0, Math.PI * 2);
  ctx.fillStyle = CREAM; ctx.fill(); ctx.clip();
  halftone(ctx, 246, 40, 170, 150, st.base, 9, 3.6, (u, v) => Math.max(0, v - 0.25));
  ctx.restore();
  ctx.lineWidth = 6; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.ellipse(330, 112, 84, 72, 0, 0, Math.PI * 2); ctx.stroke();
  mascot(ctx, 322, 118, 78, st, value);
  // big numeral starburst on the left
  starburst(ctx, 128, 116, 86, 64, 14, 0.1);
  ctx.fillStyle = CREAM; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
  const big = '$' + value;
  const fs = big.length > 2 ? 64 : 86;
  ctx.save(); ctx.translate(128, 120); ctx.rotate(-0.08);
  outlinedText(ctx, big, 6, 6, `${fs}px ${DISPLAY}`, INK, INK, 10); // drop shadow
  outlinedText(ctx, big, 0, 0, `${fs}px ${DISPLAY}`, st.base, INK, 10);
  ctx.restore();
  // banner
  ctx.save(); ctx.translate(W / 2 + 24, 38); ctx.rotate(-0.02);
  ctx.fillStyle = INK; ctx.fillRect(-120, -16, 240, 32);
  ctx.fillStyle = CREAM; ctx.fillRect(-116, -13, 232, 26);
  outlinedText(ctx, 'BANK OF THE BBQ', 0, 1, `20px ${DISPLAY}`, INK, CREAM, 1);
  ctx.restore();
  // corner values
  for (const [x, y] of [[44, 40], [W - 44, 40], [W - 44, H - 38]]) {
    ctx.beginPath(); ctx.arc(x, y, 22, 0, 7); ctx.fillStyle = CREAM; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    outlinedText(ctx, big, x, y + 1, `${big.length > 2 ? 15 : 19}px ${DISPLAY}`, INK, CREAM, 1);
  }
  // footer text
  outlinedText(ctx, `$${value}`, 128, H - 34, `26px ${DISPLAY}`, CREAM, INK, 6);
  ctx.save(); ctx.translate(458, 118); ctx.rotate(Math.PI / 2);
  outlinedText(ctx, 'GOOD FOR 1 BBQ PLATE', 0, 0, `14px ${HAND}`, INK, st.base, 1);
  ctx.restore();
  outlinedText(ctx, `No. ${String(value * 7919 % 100000).padStart(6, '0')}★`, 330, H - 26, `14px ${HAND}`, INK, st.base, 1);
  // outer ink border
  rr(ctx, 6, 6, W - 12, H - 12, 18);
  ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
}

// ---- asset-aware helpers for the HUD ----
const srcCache = new Map();
// Resolves to an image URL: assets/ui/bill_{v}.webp if it loads, else a dataURL of billCanvas(v).
export function billSrc(value) {
  if (srcCache.has(value)) return srcCache.get(value);
  const p = new Promise(res => {
    const url = `assets/ui/bill_${value}.webp`;
    const img = new Image();
    img.onload = () => res(url);
    img.onerror = () => res(billCanvas(value).toDataURL('image/png'));
    img.src = url;
  });
  srcCache.set(value, p);
  return p;
}
