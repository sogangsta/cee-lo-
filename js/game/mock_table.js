// MOCK of the ENGINE table API (js/engine/table.js) — DOM placeholders + random dice.
// Used only when the real engine is missing or fails to start. Same API as SPEC.
import { billSrc } from './bills.js';

const CAST_KEYS = ['snake_eyes', 'glitch', 'professor', 'boxcars', 'hot_hand', 'big_sauce', 'payday', 'cloud', 'coach_mac', 'miss_lucille'];
const NAMES = { snake_eyes: 'Snake Eyes', glitch: 'Glitch', professor: 'The Professor', boxcars: 'Boxcars', hot_hand: 'Hot Hand', big_sauce: 'Big Sauce', payday: 'Payday', cloud: 'Cloud', coach_mac: 'Coach Mac', miss_lucille: 'Miss Lucille' };
const DEFAULT_LEVEL = {
  image: 'assets/levels/bbq_yard.webp', width: 2576, height: 1437,
  cardboard: { corners_px: [[880, 830], [1740, 830], [2060, 1290], [530, 1290]], size_m: [1.4, 1.0] },
  seats: [
    { id: 'far', anchor_px: [1310, 800], scale_hint: 0.8 },
    { id: 'left', anchor_px: [380, 1230], scale_hint: 1.05 },
    { id: 'right', anchor_px: [2230, 1230], scale_hint: 1.05 },
    { id: 'far_left', anchor_px: [900, 800], scale_hint: 0.8 },
    { id: 'far_right', anchor_px: [1720, 800], scale_hint: 0.8 },
  ],
};
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const sleep = ms => new Promise(r => setTimeout(r, ms * ((window.__ceelo && window.__ceelo.speed) || 1)));
const rnd = (a, b) => a + Math.random() * (b - a);

async function getJSON(url) {
  try { const r = await fetch(url); if (!r.ok) return null; return await r.json(); } catch (_) { return null; }
}

export async function createTable(container, { levelUrl, castUrl } = {}) {
  const level = Object.assign({}, DEFAULT_LEVEL, (levelUrl && await getJSON(levelUrl)) || {});
  const seatsDef = {};
  for (const s of DEFAULT_LEVEL.seats) seatsDef[s.id] = s;
  for (const s of level.seats || []) seatsDef[s.id] = s;
  let cast = (castUrl && await getJSON(castUrl)) || null;
  if (!cast) {
    cast = {};
    for (const k of CAST_KEYS) {
      cast[k] = { name: NAMES[k], poses: {} };
      for (const p of ['idle', 'shake', 'trash', 'win', 'broke']) cast[k].poses[p] = { src: `assets/chars/${k}_${p}.webp` };
    }
  }

  const listeners = {};
  const emit = (ev, ...a) => (listeners[ev] || []).forEach(fn => { try { fn(...a); } catch (e) { console.error(e); } });

  const root = document.createElement('div');
  root.className = 'mock-table';
  root.innerHTML = `<div class="mt-world"><img class="mt-bg" alt=""><div class="mt-board"></div><div class="mt-sprites"></div><div class="mt-pot"></div><div class="mt-dice"></div></div>
    <div class="mt-label">MOCK TABLE</div><button class="mt-hold" type="button"><span>SHAKE</span><small>then flick</small></button>`;
  container.appendChild(root);
  const world = root.querySelector('.mt-world');
  const bg = root.querySelector('.mt-bg');
  const board = root.querySelector('.mt-board');
  const spritesEl = root.querySelector('.mt-sprites');
  const potEl = root.querySelector('.mt-pot');
  const diceEl = root.querySelector('.mt-dice');
  const holdBtn = root.querySelector('.mt-hold');

  let bgOk = true;
  bg.onerror = () => { bgOk = false; bg.style.display = 'none'; board.style.display = 'block'; };
  bg.src = level.image;

  // image px -> screen px transform
  let s = 1, ox = 0, oy = 0, W = 1, H = 1;
  const corners = level.cardboard.corners_px;
  const cx = (corners[0][0] + corners[1][0] + corners[2][0] + corners[3][0]) / 4;
  const cy = (corners[0][1] + corners[1][1] + corners[2][1] + corners[3][1]) / 4;
  function layout() {
    const r = container.getBoundingClientRect();
    W = r.width || innerWidth; H = r.height || innerHeight;
    const iw = level.width, ih = level.height;
    s = Math.max(W / iw, Math.min(H / ih, (W * 1.7) / iw));
    ox = W / 2 - cx * s;
    ox = Math.min(0, Math.max(W - iw * s, ox));
    oy = ih * s >= H ? Math.min(0, Math.max(H - ih * s, H * 0.62 - cy * s)) : (H - ih * s) * 0.6;
    Object.assign(bg.style, { left: ox + 'px', top: oy + 'px', width: iw * s + 'px', height: ih * s + 'px' });
    const pts = corners.map(toScreen);
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    Object.assign(board.style, { left: Math.min(...xs) + 'px', top: Math.min(...ys) + 'px', width: Math.max(...xs) - Math.min(...xs) + 'px', height: Math.max(...ys) - Math.min(...ys) + 'px' });
    for (const [id, st] of seats) placeSprite(id, st);
    const p = anchorOnScreen('pot');
    Object.assign(potEl.style, { left: p.x + 'px', top: p.y + 'px' });
  }
  const toScreen = ([x, y]) => ({ x: ox + x * s, y: oy + y * s });

  function inBoard(x, y) { // screen pt inside cardboard quad
    const q = corners.map(toScreen);
    let inside = false;
    for (let i = 0, j = 3; i < 4; j = i++) {
      if ((q[i].y > y) !== (q[j].y > y) && x < (q[j].x - q[i].x) * (y - q[i].y) / (q[j].y - q[i].y) + q[i].x) inside = !inside;
    }
    return inside;
  }
  function boardPoint(u, v) { // bilinear in quad, u: left->right, v: far->near
    const q = corners.map(toScreen);
    const top = { x: q[0].x + (q[1].x - q[0].x) * u, y: q[0].y + (q[1].y - q[0].y) * u };
    const bot = { x: q[3].x + (q[2].x - q[3].x) * u, y: q[3].y + (q[2].y - q[3].y) * u };
    return { x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v };
  }

  // ---- seats / sprites ----
  const seats = new Map(); // id -> {char, img, pose}
  function placeSprite(id, st) {
    const def = seatsDef[id]; if (!def) return;
    const a = toScreen(def.anchor_px);
    const hgt = def.height_px ? def.height_px * s : level.height * s * 0.4 * (def.scale_hint || 1);
    Object.assign(st.img.style, { left: a.x + 'px', top: a.y + 'px', height: hgt + 'px' });
    st.h = hgt;
  }
  function setSeats(list) {
    for (const st of seats.values()) st.img.remove();
    seats.clear();
    for (const { seat, char } of list) {
      const img = document.createElement('img');
      img.className = 'mt-sprite'; img.alt = char;
      const st = { char, img, pose: 'idle' };
      seats.set(seat, st);
      img.src = poseSrc(char, 'idle');
      spritesEl.appendChild(img);
      placeSprite(seat, st);
    }
  }
  const poseSrc = (char, pose) => (cast[char] && cast[char].poses && cast[char].poses[pose] && cast[char].poses[pose].src) || `assets/chars/${char}_${pose}.webp`;
  function setPose(seat, pose) {
    const st = seats.get(seat); if (!st || st.pose === pose) return;
    st.pose = pose; st.img.src = poseSrc(st.char, pose);
    st.img.classList.remove('bounce'); void st.img.offsetWidth; st.img.classList.add('bounce');
  }
  async function leaveSeat(seat) {
    const st = seats.get(seat); if (!st) return;
    setPose(seat, 'broke');
    await sleep(500);
    st.img.classList.add('leaving');
    st.img.style.transform = `translate(${seat.includes('left') ? -150 : seat === 'far' ? 0 : 150}vw, 0)`;
    await sleep(700);
    st.img.remove(); seats.delete(seat);
  }

  function anchorOnScreen(id) {
    if (id === 'pot') return boardPoint(0.5, 0.45);
    if (id === 'player') return { x: W / 2, y: H - 10 };
    const def = seatsDef[id];
    if (!def) return { x: W / 2, y: H / 2 };
    const f = toScreen(def.anchor_px), st = seats.get(id);
    const hh = st && st.h ? st.h : (def.height_px ? def.height_px * s : level.height * s * 0.4);
    return { x: f.x, y: Math.max(6, f.y - hh * 0.97) }; // top of head (same as engine)
  }
  function feetOnScreen(id) { const def = seatsDef[id]; return def ? toScreen(def.anchor_px) : null; }

  // ---- dice ----
  let dice = [];
  function dieEl(v) {
    const d = document.createElement('div');
    d.className = 'mt-die';
    d.innerHTML = Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? 'on' : ''}"></i>`).join('');
    return d;
  }
  function setDie(d, v) { d.querySelectorAll('i').forEach((p, i) => p.className = PIPS[v].includes(i) ? 'on' : ''); }
  function clearDice() { diceEl.innerHTML = ''; dice = []; }

  let lastSet = null; // player's last dice (for rerollDice)
  async function throwDice(from, { clear = true, tint = null } = {}) {
    if (clear) clearDice();
    const vals = [0, 0, 0].map(() => 1 + Math.floor(Math.random() * 6));
    const off = Math.random() < 0.07;
    const els = vals.map(() => dieEl(1));
    const ds = Math.max(22, Math.min(W, H) * 0.075);
    const lane = tint ? rnd(-0.2, 0.2) : 0;
    const targets = vals.map((_, i) => {
      if (off && i === 0) { const p = boardPoint(Math.random() < 0.5 ? -0.25 : 1.25, rnd(0.2, 0.8)); return p; }
      return boardPoint(0.3 + i * 0.2 + rnd(-0.06, 0.06) + lane * 0.5, rnd(0.3, 0.7) + lane);
    });
    els.forEach((d, i) => {
      d.style.width = d.style.height = ds + 'px';
      if (tint) d.style.borderColor = tint;
      d.style.left = from.x + 'px'; d.style.top = from.y + 'px';
      d.style.transition = 'none';
      diceEl.appendChild(d);
    });
    void diceEl.offsetWidth;
    const dur = 620 * ((window.__ceelo && window.__ceelo.speed) || 1);
    els.forEach((d, i) => {
      d.style.transition = `left ${dur}ms cubic-bezier(.2,.7,.3,1), top ${dur}ms cubic-bezier(.3,1.4,.5,1), transform ${dur}ms ease-out`;
      d.style.left = targets[i].x + 'px'; d.style.top = targets[i].y + 'px';
      d.style.transform = `translate(-50%,-50%) rotate(${rnd(-540, 540)}deg)`;
    });
    const t0 = performance.now();
    while (performance.now() - t0 < dur) {
      els.forEach(d => setDie(d, 1 + Math.floor(Math.random() * 6)));
      if (Math.random() < 0.5) emit('diceHit', { surface: 'cardboard', v: rnd(1, 6) });
      await sleep(70);
    }
    els.forEach((d, i) => { setDie(d, vals[i]); d.style.transform = `translate(-50%,-50%) rotate(${rnd(-20, 20)}deg)`; });
    dice = clear ? els : dice.concat(els);
    lastSet = { els, vals };
    const offBoard = targets.some(t => !inBoard(t.x, t.y));
    els.forEach((d, i) => d.classList.toggle('off', !inBoard(targets[i].x, targets[i].y)));
    await sleep(280);
    emit('settled', { dice: vals, offBoard });
    return { dice: vals, offBoard };
  }

  async function rollFor(seat) {
    if (seat === 'player') return throwDice({ x: W / 2, y: H + 20 });
    setPose(seat, 'shake');
    await sleep(380);
    const a = anchorOnScreen(seat);
    const st = seats.get(seat);
    const r = await throwDice({ x: a.x, y: a.y + (st ? st.h * 0.5 : 60) });
    setPose(seat, 'idle');
    return r;
  }

  function playerRoll(opts = {}) {
    return new Promise(resolve => {
      clearDice();
      holdBtn.classList.add('show');
      let held = false, t0 = 0, timer = null;
      const down = e => {
        e.preventDefault(); held = true; t0 = performance.now();
        holdBtn.classList.add('held'); emit('shakeStart');
        timer = setInterval(() => emit('diceHit', { surface: 'hand', v: 1 }), 120);
      };
      const up = async e => {
        if (!held) return; held = false; e && e.preventDefault();
        clearInterval(timer);
        holdBtn.classList.remove('held', 'show');
        holdBtn.removeEventListener('pointerdown', down);
        window.removeEventListener('pointerup', up);
        emit('shakeEnd', { duration: performance.now() - t0 });
        const r = await throwDice({ x: W / 2, y: H + 20 });
        const T = window.__ceelo || {};
        r.onBeat = Math.random() < 0.15; r.blessed = r.onBeat || !!T.mockBlessed; r.blown = !!(opts.allowBlow && T.mockBlown);
        resolve(r);
      };
      holdBtn.addEventListener('pointerdown', down);
      window.addEventListener('pointerup', up);
      const auto = window.__ceelo && window.__ceelo.autoRoll;
      if (auto) setTimeout(() => { down({ preventDefault() {} }); setTimeout(() => up(), 120); }, 80);
    });
  }

  // ---- bills / pot ----
  let pile = [];
  async function tossBill(from, value) {
    const src = await billSrc(value);
    const a = from === 'player' ? { x: W * 0.5, y: H + 30 } : anchorOnScreen(from);
    const st = seats.get(from);
    const start = from === 'player' ? a : { x: a.x, y: a.y + (st ? st.h * 0.5 : 40) };
    const p = anchorOnScreen('pot');
    const img = document.createElement('img');
    img.className = 'mt-bill'; img.src = src;
    const bw = Math.max(40, Math.min(W, H) * 0.16);
    img.style.width = bw + 'px';
    img.style.left = start.x + 'px'; img.style.top = start.y + 'px';
    world.appendChild(img);
    void img.offsetWidth;
    const tx = p.x + rnd(-bw * 0.5, bw * 0.5), ty = p.y + rnd(-bw * 0.2, bw * 0.2);
    img.style.left = tx + 'px'; img.style.top = ty + 'px';
    img.style.transform = `translate(-50%,-50%) rotate(${rnd(-40, 40)}deg) scale(.9)`;
    pile.push(img);
    await sleep(360);
  }
  async function payPot(to) {
    const a = to === 'player' ? { x: W / 2, y: H + 60 } : anchorOnScreen(to);
    pile.forEach((img, i) => {
      img.style.transitionDelay = i * 18 + 'ms';
      img.style.left = a.x + 'px'; img.style.top = (a.y + (to === 'player' ? 0 : 60)) + 'px';
      img.style.opacity = '0';
      img.style.transform = 'translate(-50%,-50%) rotate(0deg) scale(.4)';
    });
    await sleep(520 + pile.length * 18);
    pile.forEach(i => i.remove()); pile = [];
  }

  // ---- pass-1 API (mock versions) ----
  async function rollMany(list) {
    clearDice();
    const tints = ['#FF3E9A', '#6FD3B4', '#E3A92B', '#8C6A7A'];
    const outs = await Promise.all(list.map(async ({ seat }, i) => {
      setPose(seat, 'shake');
      await sleep(200 + i * 90);
      const a = anchorOnScreen(seat), st = seats.get(seat);
      const r = await throwDice({ x: a.x, y: a.y + (st ? st.h * 0.5 : 60) }, { clear: false, tint: tints[i % tints.length] });
      setPose(seat, 'idle');
      return { seat, ...r };
    }));
    return outs;
  }
  async function rerollDice(indices, opts = {}) {
    if (!lastSet) return { dice: [1, 2, 4].map(() => 1 + Math.floor(Math.random() * 6)), offBoard: false };
    const vals = [...lastSet.vals];
    for (const i of indices) {
      const d = lastSet.els[i]; if (!d) continue;
      for (let k = 0; k < 6; k++) { setDie(d, 1 + Math.floor(Math.random() * 6)); d.style.transform = `translate(-50%,-50%) rotate(${rnd(-180, 180)}deg)`; await sleep(60); }
      vals[i] = 1 + Math.floor(Math.random() * 6); setDie(d, vals[i]);
      d.style.outline = '4px solid #FF3E9A';
    }
    lastSet.vals = vals;
    await sleep(200);
    return { dice: vals, offBoard: false };
  }
  const fxLog = [];
  function fx(name, opts = {}) { fxLog.push(name); return { unsupported: true }; }
  const heat = {}; let crowd = { n: 0, mood: 'idle' };
  function setHeat(seat, n) { heat[seat] = n; }
  function setCrowd(n, mood) { crowd = { n, mood }; }
  async function arrive(seat, char) {
    const img = document.createElement('img');
    img.className = 'mt-sprite'; img.alt = char;
    const st = { char, img, pose: 'idle' };
    seats.set(seat, st);
    img.src = poseSrc(char, 'idle');
    img.style.opacity = '0';
    spritesEl.appendChild(img);
    placeSprite(seat, st);
    img.style.transform = `translate(${seat.includes('left') ? -120 : 120}vw, 0)`;
    void img.offsetWidth;
    img.style.transition = 'transform .8s cubic-bezier(.2,.8,.3,1), opacity .3s';
    img.style.opacity = '1'; img.style.transform = '';
    await sleep(850);
    img.style.transition = '';
  }
  const physics = {}; let sticky = null;
  function setPhysics(o) { Object.assign(physics, o || {}); }
  function setSticky(z) { sticky = z; }

  addEventListener('resize', layout);
  layout();
  bg.onload = layout;

  return {
    mock: true,
    setSeats, setPose, leaveSeat, rollFor, playerRoll, tossBill, payPot, clearDice, anchorOnScreen, feetOnScreen,
    rollMany, rerollDice, fx, setHeat, setCrowd, arrive, setPhysics, setSticky,
    get _mockState() { return { fxLog, heat, crowd, physics, sticky }; },
    on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    off(ev, fn) { listeners[ev] = (listeners[ev] || []).filter(f => f !== fn); },
    get hasBackdrop() { return bgOk; },
  };
}
