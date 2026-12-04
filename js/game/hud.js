// CEE-LO-FI comic-panel HUD over the engine canvas: wallet, rival badges (heat/tilt/items), speech bubbles,
// pot starburst, stamps, callouts, betting controls, event cards, move splashes, power-ups, side bets,
// roast battles, decision windows, put-up-your-stuff, dice strip, crowd meter, FX fallbacks, title + splash.
import { fullscreenSupported, installed, isFull, toggleFull, onFullChange } from './fullscreen.js';
import { billSrc } from './bills.js';
import { toBills } from './rules.js';
import ui from './uisfx.js';

const $ = (sel, el = document) => el.querySelector(sel);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STAMP_TEXT = { '456': '4-5-6!', trips: 'TRIPS!', '123': '1-2-3 YIKES!', shootoff: 'SHOOT-OFF!', rollagain: 'ROLL AGAIN!', offboard: 'OFF THE BOARD!', bigpot: 'BIG POT!', stakes: 'STAKES UP!', blessed: 'BLESSED!', cocked: 'COCKED DICE!', double: 'DOUBLE DOWN!', blocked: 'BLOCKED!', fizzle: 'FIZZLED!', lowball: 'LOWBALL!', heat: 'ON FIRE!', walkin: 'WALK-IN!', bonus: 'HOUSE BONUS!', jinx: 'JINXED!', penalty: 'PENALTY!', smoke: 'SMOKED OUT!', roasted: 'ROASTED!', newchallenger: 'NEW CHALLENGER!' };
// stamp kind -> art file (assets/ui/stamp_{art}.webp); falls back to stamp_{kind}.webp, then CSS text
const STAMP_ART = { stakes: 'stakesup', double: 'doubledown', heat: 'onfire', walkin: 'newchallenger' };
const SMALL_STAMPS = new Set(['rollagain', 'offboard', 'cocked', 'fizzle', 'blocked', 'jinx', 'penalty', 'smoke', 'bonus', 'heat', 'roasted']);
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export const ITEMS = { chain: { name: 'CHAIN', value: 20 }, kicks: { name: 'KICKS', value: 15 }, watch: { name: 'WATCH', value: 10 }, shades: { name: 'SHADES', value: 5 } };
const POWERS = { mulligan: 'RE-ROLL', block: 'BLOCK', hype: 'HYPE' };

const probeCache = new Map();
export function probe(url) {
  if (!probeCache.has(url)) probeCache.set(url, new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = url; }));
  return probeCache.get(url);
}
const T = () => window.__ceelo || {};
// Test hook: hold a UI state for screenshots (window.__ceelo.pauseAt = 'event' | 'move' | ...).
async function pausePoint(name) {
  const t = T();
  if (!t.pauseAt || t.pauseAt !== name) return;
  t.pausedAt = name;
  await new Promise(res => { t.resume = () => { t.pausedAt = null; t.pauseAt = null; t.resume = null; res(); }; });
}

export function createHud(root, { speed = 1 } = {}) {
  root.innerHTML = `
    <div class="fx-layer"></div>
    <div class="hud-layer badges"></div>
    <div class="hud-layer tags"></div>
    <div class="hud-layer bubbles"></div>
    <div class="pot-burst hidden"><span class="lbl">POT</span><b>$0</b></div>
    <div class="top-left"><div class="event-chip hidden"></div><div class="crowd-meter hidden"></div></div>
    <div class="banner hidden"></div>
    <img class="hand-cash" src="assets/ui/hand_cash.webp" alt="" draggable="false">
    <div class="wallet"><div class="stack"></div><div class="cash"><small>YOU</small><b>$60</b><i class="heat"></i></div><div class="w-items"></div></div>
    <div class="dice-strip hidden"></div>
    <div class="power-dock hidden"></div>
    <div class="betbar hidden"></div>
    <div class="sidebets hidden"></div>
    <div class="prompt-layer"></div>
    <div class="callout-layer"></div>
    <div class="event-layer"></div>
    <div class="move-splash hidden"></div>
    <button class="mute-btn" type="button" aria-label="mute">♪</button>
    <button class="fs-btn hidden" type="button" aria-label="full screen"></button>
    <canvas class="confetti"></canvas>
    <div class="screen title-screen hidden"></div>
    <div class="screen splash-screen hidden"></div>
  `;
  const badgesEl = $('.badges', root), tagsEl = $('.tags', root), bubblesEl = $('.bubbles', root), potEl = $('.pot-burst', root);
  const bannerEl = $('.banner', root), walletEl = $('.wallet', root), betbar = $('.betbar', root);
  const calloutEl = $('.callout-layer', root), handEl = $('.hand-cash', root), fxEl = $('.fx-layer', root);
  const titleEl = $('.title-screen', root), splashEl = $('.splash-screen', root), confettiEl = $('.confetti', root);
  const chipEl = $('.event-chip', root), crowdEl = $('.crowd-meter', root), stripEl = $('.dice-strip', root);
  const dockEl = $('.power-dock', root), sideEl = $('.sidebets', root), promptEl = $('.prompt-layer', root);
  const eventLayer = $('.event-layer', root), moveEl = $('.move-splash', root);
  handEl.onerror = () => handEl.remove();
  const muteBtn = $('.mute-btn', root);
  muteBtn.onclick = e => { e.stopPropagation(); ui.setMuted(!ui.muted); muteBtn.classList.toggle('off', ui.muted); if (hud.onMute) hud.onMute(ui.muted); };
  // full-screen toggle (hidden when the game runs as an installed app, or the browser can't do it)
  const fsBtn = $('.fs-btn', root);
  const FS_IN = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  const FS_OUT = '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';
  const paintFs = () => { fsBtn.innerHTML = isFull() ? FS_OUT : FS_IN; fsBtn.classList.toggle('hidden', !fullscreenSupported || installed()); };
  fsBtn.onclick = e => { e.stopPropagation(); ui.tap(); toggleFull().then(paintFs); };
  onFullChange(paintFs); paintFs();

  let table = null, cast = {};
  const seats = new Map(); // seat -> {badge, bubble, tag, char, name, rot}
  let playerBubble = null;
  let raf = 0;

  // ---------- anchoring ----------
  function anchor(id) {
    try { const a = table && table.anchorOnScreen(id); if (a && isFinite(a.x) && isFinite(a.y)) return a; } catch (_) {}
    return { x: innerWidth / 2, y: innerHeight / 2 };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function tick() { raf = requestAnimationFrame(tick); layoutHud(); }
  function feet(id, head, H) {
    try {
      if (table.feetOnScreen) { const f = table.feetOnScreen(id); if (f) return f; }
      const d = table.debug;
      if (d && d.worldToScreen) {
        const r = d.rivals && d.rivals.get && d.rivals.get(id);
        const pos = (r && r.group && r.group.position) || (d.seatDefs && d.seatDefs[id] && d.seatDefs[id].pos);
        if (pos) { const f = d.worldToScreen(pos); if (f && isFinite(f.x)) return f; }
      }
    } catch (_) {}
    return { x: head.x, y: head.y + H * 0.36 };
  }
  function layoutHud() {
    const W = root.clientWidth, H = root.clientHeight;
    root.classList.toggle('compact', W < 640);
    root.classList.toggle('short', H < 430);
    const boxes = [], badgeBoxes = [], bodies = [];
    for (const [seat, s] of seats) {
      const a = anchor(seat);
      const f = feet(seat, a, H);
      const bh0 = Math.max(40, f.y - (a.rawY != null ? a.rawY : a.y));
      bodies.push({ x: a.x - bh0 * 0.32, y: f.y - bh0, w: bh0 * 0.64, h: bh0 }); // the rival's sprite, roughly
      const bw = s.badge.offsetWidth || 120, bh = s.badge.offsetHeight || 50;
      let bx = clamp(f.x - bw / 2, 6, W - bw - 6), by = clamp(f.y - bh * 0.3, 6, H - bh - 6);
      for (const o of badgeBoxes) if (bx < o.x + o.w && bx + bw > o.x && by < o.y + o.h && by + bh > o.y) by = clamp(o.y + o.h + 4, 6, H - bh - 6);
      badgeBoxes.push({ x: bx, y: by, w: bw, h: bh });
      s.box = { x: bx, y: by, w: bw, h: bh };
      s.badge.style.transform = `translate(${bx}px,${by}px) rotate(${s.rot}deg)`;
      if (s.tag) {
        const tw = s.tag.offsetWidth, th = s.tag.offsetHeight;
        s.tag.style.transform = `translate(${clamp(bx + bw / 2 - tw / 2, 4, W - tw - 4)}px,${clamp(by - th - 4, 4, H - th - 4)}px) rotate(${-s.rot}deg)`;
      }
      if (s.bubble) {
        const ew = s.bubble.offsetWidth, eh = s.bubble.offsetHeight;
        let x, y, side = 'down';
        const headTop = (a.rawY != null ? a.rawY : a.y);
        if (headTop - eh - 18 >= 4) { x = clamp(a.x - ew / 2, 6, W - ew - 6); y = headTop - eh - 18; }
        else {
          const toRight = a.x < W / 2;
          side = toRight ? 'left' : 'right';
          x = toRight ? a.x + 46 : a.x - 46 - ew;
          x = clamp(x, 6, W - ew - 6); y = clamp(a.y + 4, 6, H - eh - 6);
        }
        for (const o of boxes) if (x < o.x + o.w && x + ew > o.x && y < o.y + o.h && y + eh > o.y) y = Math.min(H - eh - 6, o.y + o.h + 6);
        boxes.push({ x, y, w: ew, h: eh });
        s.bubble.dataset.side = side;
        s.bubble.style.transform = `translate(${x}px,${y}px)`;
        if (side === 'down') s.bubble.style.setProperty('--tail', clamp(a.x - x, 22, ew - 22) + 'px');
        else s.bubble.style.setProperty('--tailY', clamp(a.y + 18 - y, 16, eh - 16) + 'px');
      }
    }
    if (playerBubble) {
      const ew = playerBubble.offsetWidth, eh = playerBubble.offsetHeight;
      const wb = walletEl.getBoundingClientRect(), rb = root.getBoundingClientRect();
      const x = clamp(wb.left - rb.left + 20, 6, W - ew - 6), y = clamp(wb.top - rb.top - eh - 22, 6, H - eh - 6);
      playerBubble.style.transform = `translate(${x}px,${y}px)`;
      playerBubble.style.setProperty('--tail', '40px');
    }
    if (!potEl.classList.contains('hidden')) {
      const p = anchor('pot');
      const pw = potEl.offsetWidth, ph = potEl.offsetHeight, m = Math.min(W, H);
      const rb = root.getBoundingClientRect();
      const fixed = [walletEl, stripEl, dockEl, betbar].filter(e => e && !e.classList.contains('hidden')).map(e => { const r = e.getBoundingClientRect(); return { x: r.left - rb.left, y: r.top - rb.top, w: r.width, h: r.height }; });
      const all = badgeBoxes.concat(boxes, bodies, fixed);
      const hit = (x, y) => all.reduce((n, o) => n + Math.max(0, Math.min(x + pw, o.x + o.w) - Math.max(x, o.x)) * Math.max(0, Math.min(y + ph, o.y + o.h) - Math.max(y, o.y)), 0);
      // beside / in front of the bill pile first (on the cardboard), then above it
      const cands = [[0.25, 0.3], [-0.25, 0.3], [0.3, -0.3], [-0.3, -0.3], [0, 0.7], [0.2, -0.9], [-0.2, -0.9]].map(([dx, dy]) => [clamp(p.x + m * dx - pw / 2, 10, W - pw - 14), clamp(p.y + ph * dy, 10, H - ph - 16)]);
      let best = cands[0], bh = Infinity;
      for (const c of cands) { const v = hit(c[0], c[1]); if (v < bh - 1) { bh = v; best = c; } }
      potEl.style.transform = `translate(${best[0]}px,${best[1]}px)`;
    }
  }

  function faceStyle(el, char) {
    const c = cast[char] || {};
    const f = c.face;
    const fallback = (c.poses && c.poses.idle && c.poses.idle.src) || `assets/chars/${char}_idle.webp`;
    if (typeof f === 'string') { el.style.backgroundImage = `url("${f}")`; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; return; }
    if (f && typeof f === 'object') {
      const src = f.src || fallback;
      const crop = f.crop || f.rect || (f.w ? [f.x, f.y, f.w, f.h] : null);
      const iw = f.img_w || (c.poses && c.poses.idle && c.poses.idle.w);
      const ih = f.img_h || (c.poses && c.poses.idle && c.poses.idle.h);
      el.style.backgroundImage = `url("${src}")`;
      if (crop && iw && ih) {
        const [x, y, w, hh] = crop; const size = 100 * iw / w;
        el.style.backgroundSize = `${size}% auto`;
        el.style.backgroundPosition = `${100 * x / Math.max(1, iw - w)}% ${100 * y / Math.max(1, ih - hh)}%`;
      } else { el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center top'; }
      return;
    }
    el.style.backgroundImage = `url("${fallback}")`;
    el.style.backgroundSize = '230% auto';
    el.style.backgroundPosition = '50% 2%';
  }

  const holdMul = () => T().holdMul || 1;

  // ---------- waits (skippable; extendable) ----------
  const waiters = new Set();
  function wait(ms) {
    let w;
    const p = new Promise(res => {
      w = { res };
      w.t = setTimeout(() => { waiters.delete(w); res(); }, ms * speed);
      waiters.add(w);
    });
    p.extend = total => { if (!waiters.has(w)) return; clearTimeout(w.t); w.t = setTimeout(() => { waiters.delete(w); w.res(); }, total * speed); };
    return p;
  }
  function skip() { for (const w of waiters) { clearTimeout(w.t); w.res(); } waiters.clear(); }
  window.addEventListener('pointerdown', e => { if (!(e.target.closest && e.target.closest('button, .betbar, .screen, .prompt-card, .sidebets, .dice-strip.pick'))) skip(); });
  const plainTimer = ms => new Promise(r => setTimeout(r, ms * Math.max(speed, 0.5)));

  // ---------- wallet ----------
  let walletCash = -1;
  async function setCash(v) {
    if (v === walletCash) return; const prev = walletCash; walletCash = v;
    $('.cash b', walletEl).textContent = '$' + v;
    if (prev >= 0) { walletEl.classList.remove('bump'); void walletEl.offsetWidth; walletEl.classList.add('bump'); }
    const stack = $('.stack', walletEl);
    const bills = toBills(v).slice(0, 7).reverse();
    const srcs = await Promise.all(bills.map(b => billSrc(b)));
    if (walletCash !== v) return;
    stack.innerHTML = '';
    srcs.forEach((s, i) => { const im = h('img'); im.src = s; im.alt = ''; im.style.setProperty('--i', i); im.style.setProperty('--r', ((i * 37) % 11 - 5) + 'deg'); stack.appendChild(im); });
  }
  function cashPop(where, amount) { // where: seat id | 'player' | 'pot'
    const el = h('div', 'cash-pop ' + (amount >= 0 ? 'plus' : 'minus'), (amount >= 0 ? '+$' : '-$') + Math.abs(amount));
    let x, y;
    if (where === 'player') { const r = walletEl.getBoundingClientRect(), rb = root.getBoundingClientRect(); x = r.left - rb.left + r.width * 0.7; y = r.top - rb.top; }
    else if (seats.has(where) && seats.get(where).box) { const b = seats.get(where).box; x = b.x + b.w / 2; y = b.y; }
    else { const a = anchor(where === 'pot' ? 'pot' : where); x = a.x; y = a.y; }
    el.style.left = x + 'px'; el.style.top = y + 'px';
    root.appendChild(el); setTimeout(() => el.remove(), 1300);
  }

  // ---------- rivals ----------
  function makeBadge(r) {
    const b = h('div', 'badge');
    b.style.setProperty('--accent', (cast[r.char] && cast[r.char].accent) || '#E3A92B');
    b.innerHTML = `<div class="face"></div><div class="meta"><span class="nm"></span><b class="money">$${r.cash}</b></div><i class="heat"></i><i class="steam"></i><div class="items"></div>`;
    $('.nm', b).textContent = r.name;
    faceStyle($('.face', b), r.char);
    return b;
  }
  function setRivals(list) {
    badgesEl.innerHTML = ''; bubblesEl.innerHTML = ''; tagsEl.innerHTML = ''; seats.clear(); playerBubble = null;
    for (const r of list) addRival(r, { quiet: true });
    if (!raf) tick();
  }
  function addRival(r, { quiet = false, fresh = false } = {}) {
    const old = seats.get(r.seat); if (old) { old.badge.remove(); if (old.bubble) old.bubble.remove(); if (old.tag) old.tag.remove(); }
    const b = makeBadge(r);
    if (fresh) b.classList.add('fresh');
    badgesEl.appendChild(b);
    seats.set(r.seat, { badge: b, bubble: null, tag: null, char: r.char, name: r.name, rot: (Math.random() * 4 - 2).toFixed(1) });
    if (fresh) setTimeout(() => b.classList.remove('fresh'), 2600);
    if (!quiet) layoutHud();
    if (!raf) tick();
  }
  function setRivalCash(seat, v) {
    const s = seats.get(seat); if (!s) return;
    const m = $('.money', s.badge); m.textContent = '$' + v;
    s.badge.classList.remove('bump'); void s.badge.offsetWidth; s.badge.classList.add('bump');
    s.badge.classList.toggle('low', v > 0 && v <= 10);
  }
  function markRival(seat, cls, on = true) { const s = seats.get(seat); if (s) s.badge.classList.toggle(cls, on); }
  function removeRival(seat) {
    const s = seats.get(seat); if (!s) return;
    s.badge.classList.add('gone'); if (s.bubble) s.bubble.remove(); if (s.tag) s.tag.remove();
    setTimeout(() => s.badge.remove(), 500); seats.delete(seat);
  }
  function setHeat(who, n) {
    const el = who === 'player' ? $('.cash .heat', walletEl) : seats.get(who) && $('.heat', seats.get(who).badge);
    if (!el) return;
    const prev = +(el.dataset.n || 0);
    el.dataset.n = n; el.className = 'heat h' + n;
    el.textContent = n ? '×' + n : '';
    if (n > prev) { el.classList.add('pop'); }
  }
  function setTilt(seat, on) { markRival(seat, 'tilted', on); }
  function giveItem(seat, itemId) {
    const s = seats.get(seat); if (!s) return;
    const it = h('span', 'item-chip');
    it.title = ITEMS[itemId] ? ITEMS[itemId].name : itemId;
    (ITEMS[itemId] ? probe(`assets/ui/item_${itemId}.webp`) : Promise.resolve(false)).then(ok => { if (ok) it.style.backgroundImage = `url("assets/ui/item_${itemId}.webp")`; else { const n = ITEMS[itemId] ? ITEMS[itemId].name : String(itemId); it.textContent = n.length <= 7 ? n : n.split(' ').pop().slice(0, 7); } it.classList.toggle('txt', !ok); });
    $('.items', s.badge).appendChild(it);
  }
  function setPlayerItems(list) { // [{id, state:'up'|'lost'}]
    const el = $('.w-items', walletEl); el.innerHTML = '';
    for (const it of list) { const c = h('span', 'item-chip txt ' + it.state, ITEMS[it.id] ? ITEMS[it.id].name : it.id); el.appendChild(c); }
  }
  // hand result tags above rival badges
  const miniDie = v => `<i class="md">${Array.from({ length: 9 }, (_, i) => `<b class="${PIPS[v] && PIPS[v].includes(i) ? 'on' : ''}"></b>`).join('')}</i>`;
  // result tag over a rival's badge: their three dice + the score (stays up until the round is over)
  function handTag(seat, text, kind = '', dice = null) {
    const s = seats.get(seat); if (!s) return;
    if (!s.tag) { s.tag = h('div', 'hand-tag'); tagsEl.appendChild(s.tag); }
    s.tag.className = 'hand-tag ' + kind + (dice ? ' has-dice' : '');
    s.tag.innerHTML = (dice ? `<span class="ht-dice">${dice.map(miniDie).join('')}</span>` : '') + `<span class="ht-txt">${esc(text)}</span>`;
    s.tag.classList.remove('pop'); void s.tag.offsetWidth; s.tag.classList.add('pop');
    layoutHud();
  }
  function clearHandTags() { for (const s of seats.values()) if (s.tag) { s.tag.remove(); s.tag = null; } setPlayerScore(null); }
  // the winner's score lights up
  function winTag(seat) {
    if (seat === 'player') { if (pScore) { pScore.kind = 'win'; paintScore(); } return; }
    const s = seats.get(seat); if (s && s.tag) { s.tag.classList.add('win'); s.tag.classList.remove('pop'); void s.tag.offsetWidth; s.tag.classList.add('pop'); }
  }

  // ---------- speech bubbles ----------
  function say(seat, text, ms) {
    const s = seats.get(seat); if (!s) return Promise.resolve();
    if (s.bubble) s.bubble.remove();
    const b = h('div', 'bubble' + (text.length > 46 ? ' long' : ''));
    b.textContent = text;
    bubblesEl.appendChild(b); s.bubble = b;
    ui.bubble();
    layoutHud();
    const dur = (ms != null ? ms : Math.min(2300, 900 + text.length * 22)) * holdMul();
    const p = wait(dur);
    p.then(() => { if (s.bubble === b) { b.classList.add('out'); setTimeout(() => b.remove(), 200); s.bubble = null; } });
    return p;
  }
  function sayPlayer(text, ms) {
    if (playerBubble) playerBubble.remove();
    const b = h('div', 'bubble player' + (text.length > 46 ? ' long' : ''));
    b.textContent = text;
    bubblesEl.appendChild(b); playerBubble = b;
    ui.bubble(); layoutHud();
    const p = wait((ms != null ? ms : Math.min(2600, 1000 + text.length * 24)) * holdMul());
    p.then(() => { if (playerBubble === b) { b.classList.add('out'); setTimeout(() => b.remove(), 200); playerBubble = null; } });
    return p;
  }
  function clearBubbles() {
    for (const s of seats.values()) if (s.bubble) { s.bubble.remove(); s.bubble = null; }
    if (playerBubble) { playerBubble.remove(); playerBubble = null; }
  }

  // ---------- pot ----------
  let potShown = 0;
  function setPot(v) {
    potEl.classList.toggle('hidden', !v);
    if (v === potShown) return; potShown = v;
    $('b', potEl).textContent = '$' + v;
    potEl.classList.remove('bump'); void potEl.offsetWidth; potEl.classList.add('bump');
    potEl.classList.toggle('big', v >= 60);
  }

  // ---------- banner ----------
  let bannerT = 0;
  function banner(html, ms = 1600) {
    bannerEl.innerHTML = html; bannerEl.classList.remove('hidden', 'pop'); void bannerEl.offsetWidth; bannerEl.classList.add('pop');
    clearTimeout(bannerT); if (ms) bannerT = setTimeout(() => bannerEl.classList.add('hidden'), ms * speed);
  }
  function hideBanner() { bannerEl.classList.add('hidden'); }

  // ---------- stamps + callouts ----------
  async function stamp(kind, { ms = 1100, who = '', hold } = {}) {
    ms *= holdMul();
    let url = `assets/ui/stamp_${STAMP_ART[kind] || kind}.webp`;
    let has = await probe(url);
    if (!has && STAMP_ART[kind]) { url = `assets/ui/stamp_${kind}.webp`; has = await probe(url); }
    const wrap = h('div', 'stamp' + (SMALL_STAMPS.has(kind) ? ' small' : '') + ' k-' + kind);
    wrap.style.setProperty('--rot', (Math.random() * 16 - 8).toFixed(1) + 'deg');
    if (has) { const im = h('img'); im.src = url; im.alt = STAMP_TEXT[kind] || kind; wrap.appendChild(im); }
    else wrap.appendChild(h('div', 'stamp-text', esc(STAMP_TEXT[kind] || kind)));
    if (who) wrap.appendChild(h('div', 'stamp-who', esc(who)));
    calloutEl.appendChild(wrap);
    ui.stamp();
    if (hold) await pausePoint(hold);
    await wait(ms);
    wrap.classList.add('out'); setTimeout(() => wrap.remove(), 260);
  }
  async function pointCallout(value, who = '', ms = 1000, label = 'POINT') {
    ms *= holdMul();
    const el = h('div', 'point-callout');
    el.innerHTML = `${who ? `<small></small>` : ''}<span>${esc(label)}</span><b>${esc(value)}</b>`;
    if (who) $('small', el).textContent = who;
    el.style.setProperty('--rot', (Math.random() * 10 - 5).toFixed(1) + 'deg');
    calloutEl.appendChild(el);
    ui.point();
    await wait(ms);
    el.classList.add('out'); setTimeout(() => el.remove(), 260);
  }
  function clearCallouts() { calloutEl.innerHTML = ''; }

  // ---------- event card ----------
  async function eventCard(ev, ms = 1500) {
    const card = h('div', 'event-card');
    card.style.setProperty('--ev', ev.color || '#E3A92B');
    card.style.setProperty('--rot', (Math.random() * 6 - 3).toFixed(1) + 'deg');
    let art = `assets/ui/event_${ev.id}.webp`;
    let ok = await probe(art);
    if (!ok && ev.quirk) { art = `assets/ui/event_${ev.quirk}.webp`; ok = await probe(art); } // quirk cards: event_quirk_train or event_train
    if (ok) card.classList.add('has-art');
    card.innerHTML = ok
      ? `<img src="${art}" alt=""><div class="ev-rule"></div>`
      : `<div class="ev-kicker">BBQ EVENT</div><div class="ev-title"></div><div class="ev-rule"></div>`;
    if (!ok) $('.ev-title', card).textContent = ev.title;
    $('.ev-rule', card).textContent = ev.rule;
    eventLayer.appendChild(card);
    ui.whoosh();
    await pausePoint('event');
    await wait(ms * holdMul());
    card.classList.add('out'); setTimeout(() => card.remove(), 300);
    setEventChip(ev);
  }
  function setEventChip(ev) {
    if (!ev) { chipEl.classList.add('hidden'); return; }
    chipEl.textContent = ev.title; chipEl.style.setProperty('--ev', ev.color || '#E3A92B'); chipEl.title = ev.rule;
    chipEl.classList.remove('hidden');
  }

  // ---------- move splash ----------
  async function moveSplash({ char, name, rival, desc }, ms = 800) {
    const art = `assets/ui/move_${char}.webp`;
    const ok = await probe(art);
    moveEl.className = 'move-splash' + (ok ? ' art' : '');
    moveEl.style.setProperty('--accent', (cast[char] && cast[char].accent) || '#FF3E9A');
    // the move art carries its own lettering (SWEEP!, LAG!…): with art, the name + rule go in a caption strip under the panel
    moveEl.innerHTML = ok
      ? `<div class="ms-wrap"><div class="ms-panel"><img src="${art}" alt=""></div><div class="ms-cap"><small></small><b></b><span></span></div></div>`
      : `<div class="ms-panel"><div class="ms-face"></div><div class="ms-text"><small></small><b></b><span></span></div></div>`;
    $('small', moveEl).textContent = rival || '';
    $('b', moveEl).textContent = name;
    $('span', moveEl).textContent = desc || '';
    if (!ok) faceStyle($('.ms-face', moveEl), char);
    ui.stamp();
    await pausePoint('move');
    await wait(ms * holdMul());
    moveEl.classList.add('out');
    setTimeout(() => { moveEl.className = 'move-splash hidden'; moveEl.innerHTML = ''; }, 220);
  }

  // ---------- first-throw coach mark (pointer-transparent: touches go straight through to the engine) ----------
  let coachEl = null;
  function coachMark(tbl) {
    if (coachEl) coachEl.close();
    const el = h('div', 'coach step-shake');
    el.innerHTML = `<div class="coach-card">
      <div class="coach-row r-shake"><i class="ci phone"><b></b></i><p><b>SHAKE</b> to mix<small>hold the table · shake the phone</small></p></div>
      <div class="coach-row r-flick"><i class="ci flick"><b></b></i><p><b>FLICK</b> to throw<small>direction = aim · speed = power · curve = arc</small></p></div>
      <div class="coach-nudge">FLICK IT — DON'T JUST LET GO!</div></div>`;
    root.appendChild(el);
    let closed = false; const offs = [];
    const step = s => { if (!closed) el.className = 'coach step-' + s; };
    const sub = (ev, fn) => { try { const off = tbl && tbl.on && tbl.on(ev, fn); if (typeof off === 'function') offs.push(off); } catch (_) {} };
    sub('shakeStart', () => step('flick'));
    sub('flickCancel', () => { step('flick'); el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); });
    sub('shakeEnd', () => api.close());
    const api = el.api = {
      close() { if (closed) return; closed = true; for (const f of offs) { try { f(); } catch (_) {} } el.classList.add('out'); setTimeout(() => el.remove(), 260); if (coachEl === api) coachEl = null; },
      step,
    };
    coachEl = api;
    return api;
  }

  // ---------- power-up dock ----------
  let dockState = { charges: 0, can: {} };
  function setPower(state) {
    dockState = { ...dockState, ...state, can: { ...dockState.can, ...(state.can || {}) } };
    if (!dockEl.firstChild) {
      dockEl.innerHTML = `<div class="pw-pips"></div>` + Object.keys(POWERS).map(id => `<button type="button" class="pw pw-${id}" data-id="${id}"><i></i><span>${POWERS[id]}</span></button>`).join('');
      for (const b of dockEl.querySelectorAll('.pw')) {
        const id = b.dataset.id;
        probe(`assets/ui/pw_${id}.webp`).then(ok => { if (ok) { $('i', b).style.backgroundImage = `url("assets/ui/pw_${id}.webp")`; b.classList.add('art'); } });
        b.onclick = e => { e.stopPropagation(); if (b.disabled) return; ui.tap(); hud.onPower && hud.onPower(id); };
      }
    }
    $('.pw-pips', dockEl).innerHTML = Array.from({ length: 3 }, (_, i) => `<i class="${i < dockState.charges ? 'on' : ''}"></i>`).join('');
    for (const b of dockEl.querySelectorAll('.pw')) {
      const on = dockState.charges > 0 && !!dockState.can[b.dataset.id];
      b.disabled = !on; b.classList.toggle('ready', on);
    }
    dockEl.classList.toggle('jammed', !!dockState.jammed);
    dockEl.classList.remove('hidden');
  }

  // ---------- dice strip (player's dice; tap a die to pick it) ----------
  function dieHtml(v) { return `<div class="sd" data-v="${v}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v] && PIPS[v].includes(i) ? 'on' : ''}"></i>`).join('')}</div>`; }
  let pScore = null; // {text, kind}: your score, posted by your dice
  function paintScore() {
    let el = $('.p-score', stripEl);
    if (!pScore) { if (el) el.remove(); return; }
    if (!el) { el = h('div', 'p-score'); stripEl.appendChild(el); }
    el.className = 'p-score ' + (pScore.kind || '');
    el.textContent = pScore.text;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }
  function setPlayerScore(text, kind = '', dice = null) {
    pScore = text ? { text, kind } : null;
    if (text && dice && stripEl.classList.contains('hidden')) showDice(dice);
    else paintScore();
  }
  function showDice(dice, { label = 'YOUR DICE', changed = [], hidden = false } = {}) {
    stripEl.className = 'dice-strip' + (hidden ? ' smoke' : '');
    stripEl.innerHTML = `<small>${esc(label)}</small><div class="sd-row">${dice.map((v, i) => `<button type="button" class="sd-btn${changed.includes(i) ? ' changed' : ''}" data-i="${i}">${hidden ? '<div class="sd q">?</div>' : dieHtml(v)}</button>`).join('')}</div>`;
    paintScore();
  }
  function hideDice() { stripEl.className = 'dice-strip hidden'; stripEl.innerHTML = ''; pScore = null; }
  function pickDie(dice, label = 'TAP A DIE TO RE-ROLL') {
    showDice(dice, { label });
    stripEl.classList.add('pick');
    return new Promise(resolve => {
      let done = false;
      const fin = i => { if (done) return; done = true; stripEl.classList.remove('pick'); resolve(i); };
      for (const b of stripEl.querySelectorAll('.sd-btn')) b.onclick = e => { e.stopPropagation(); ui.tap(); fin(+b.dataset.i); };
      const t = T();
      if (t.autoBet) setTimeout(() => fin(Math.floor(Math.random() * 3)), 300);
      setTimeout(() => fin(null), 8000);
    });
  }

  // ---------- generic prompt card ----------
  function promptCard({ title, sub = '', buttons, ms = 3000, timer = 'plain', pauseName, auto, cls = '' }) {
    return new Promise(async resolve => {
      const card = h('div', 'prompt-card ' + cls);
      card.innerHTML = `<div class="pc-title"></div>${sub ? '<div class="pc-sub"></div>' : ''}<div class="pc-row"></div><div class="pc-timer"><i></i></div>`;
      $('.pc-title', card).textContent = title;
      if (sub) $('.pc-sub', card).textContent = sub;
      let done = false;
      const fin = v => { if (done) return; done = true; card.classList.add('out'); setTimeout(() => card.remove(), 200); resolve(v); };
      for (const bdef of buttons) {
        const b = h('button', 'act ' + (bdef.cls || ''));
        b.type = 'button'; b.innerHTML = bdef.html || esc(bdef.label);
        if (bdef.disabled) b.disabled = true;
        b.onclick = e => { e.stopPropagation(); ui.tap(); fin(bdef.value); };
        $('.pc-row', card).appendChild(b);
      }
      promptEl.appendChild(card);
      if (pauseName) await pausePoint(pauseName);
      if (ms) {
        const bar = $('.pc-timer i', card);
        bar.style.animationDuration = (ms * Math.max(speed, 0.5)) + 'ms'; bar.classList.add('run');
        const tp = timer === 'skippable' ? wait(ms) : plainTimer(ms);
        tp.then(() => fin(buttons.find(b => b.isDefault) ? buttons.find(b => b.isDefault).value : null));
      } else $('.pc-timer', card).remove();
      const t = T();
      if (t.autoBet && auto) setTimeout(() => fin(auto()), t.promptDelay || 220);
    });
  }
  function closePrompts() { promptEl.innerHTML = ''; }

  // after the player's roll: DOUBLE / MULLIGAN / continue
  function decision({ double = null, mulligan = false, ms = 3000 }) {
    const buttons = [];
    if (double != null) buttons.push({ value: 'double', cls: 'raise dbl', html: `<span>DOUBLE</span><b>+$${double}</b>` });
    if (mulligan) buttons.push({ value: 'mulligan', cls: 'mull', html: '<span>RE-ROLL</span><b>1 DIE</b>' });
    buttons.push({ value: null, cls: 'sit', label: double != null ? 'NO THANKS' : 'KEEP IT', isDefault: true });
    return promptCard({ title: double != null ? 'STRONG HAND — DOUBLE DOWN?' : 'WEAK HAND — RE-ROLL A DIE?',
      sub: double != null ? `Throw in $${double} more. Everybody still in has to match it or fold.` : 'Uses 1 power-up. Tap the die you want to throw again.', buttons, ms, timer: 'skippable', pauseName: 'double', cls: 'decision',
      auto: () => { const r = Math.random(); return double != null && r < 0.4 ? 'double' : mulligan && r > 0.85 ? 'mulligan' : null; } });
  }
  function matchOrFold({ title, sub = '', amount, ms = 5000, canMatch = true }) {
    return promptCard({ title, sub, ms, timer: 'plain', pauseName: 'matchfold', cls: 'matchfold',
      buttons: [{ value: 'match', cls: 'match', html: `<span>MATCH</span><b>$${amount}</b>`, isDefault: canMatch, disabled: !canMatch }, { value: 'fold', cls: 'sit', label: 'FOLD', isDefault: !canMatch }],
      auto: () => (canMatch && Math.random() < 0.8 ? 'match' : 'fold') });
  }
  function blockPrompt(moveName, ms = 3200) {
    return promptCard({ title: `BLOCK ${moveName}?`, sub: 'Uses 1 power-up to stop it', ms, timer: 'plain', pauseName: 'block', cls: 'blockp',
      buttons: [{ value: true, cls: 'raise', html: '<span>BLOCK!</span>' }, { value: false, cls: 'sit', label: 'TAKE IT', isDefault: true }],
      auto: () => Math.random() < 0.5 });
  }

  // ---------- roast battle ----------
  function roastBattle({ rivalName, options, ms = 6000 }) { // options: [{tier, caption}]
    return promptCard({ title: `COMEBACK ON ${rivalName.toUpperCase()}!`, ms, timer: 'plain', pauseName: 'roast', cls: 'roast',
      buttons: options.map(o => ({ value: o, cls: 'cb', label: o.caption })),
      auto: () => options[Math.floor(Math.random() * options.length)] });
  }

  // ---------- side bets ----------
  function sideBets(list, { stake = 5, ms = 5500 } = {}) { // list: [{seat, char, name}] -> Map seat -> 'back'|'fade'
    return new Promise(async resolve => {
      const picks = new Map();
      sideEl.innerHTML = `<div class="sb-title">SIDE BET? · $${stake} each</div><div class="sb-sub">BACK = they roll point 5+, trips or 4-5-6 · FADE = they don't</div><div class="sb-list"></div><div class="pc-timer"><i></i></div>`;
      for (const r of list) {
        const pill = h('div', 'sb-pill');
        pill.style.setProperty('--accent', (cast[r.char] && cast[r.char].accent) || '#E3A92B');
        pill.innerHTML = `<div class="face"></div><span class="nm"></span><button type="button" class="sb back">BACK</button><button type="button" class="sb fade">FADE</button>`;
        faceStyle($('.face', pill), r.char);
        $('.nm', pill).textContent = r.name;
        $('.back', pill).title = 'Wins on point 5+, trips or 4-5-6';
        $('.fade', pill).title = 'Wins on anything worse';
        for (const kind of ['back', 'fade']) {
          $('.' + kind, pill).onclick = e => {
            e.stopPropagation(); ui.tap();
            if (picks.get(r.seat) === kind) { picks.delete(r.seat); pill.dataset.pick = ''; }
            else { picks.set(r.seat, kind); pill.dataset.pick = kind; }
          };
        }
        $('.sb-list', sideEl).appendChild(pill);
      }
      sideEl.classList.remove('hidden');
      await pausePoint('sidebet');
      const bar = $('.pc-timer i', sideEl);
      bar.style.animationDuration = (ms * Math.max(speed, 0.5)) + 'ms'; bar.classList.add('run');
      const t = T();
      let skipSide = () => {};
      if (t.autoBet) setTimeout(() => { for (const r of list) { const k = t.sideBetPick ? t.sideBetPick() : (Math.random() < 0.3 ? 'back' : Math.random() < 0.3 ? 'fade' : null); if (k) picks.set(r.seat, k); } skipSide(); }, t.promptDelay || 200);
      await Promise.race([wait(ms), new Promise(r => { skipSide = r; })]);
      sideEl.classList.add('hidden'); sideEl.innerHTML = '';
      resolve(picks);
    });
  }

  // ---------- put up your stuff ----------
  function putUp(available) { // ['chain', ...] -> item id | null
    return new Promise(async resolve => {
      const card = h('div', 'prompt-card putup');
      card.innerHTML = `<div class="pc-title">BROKE? PUT UP YOUR STUFF</div><div class="pc-sub">Lose it and the winner wears it</div><div class="pc-row items"></div><div class="pc-row"><button type="button" class="act sit walk">WALK AWAY</button></div>`;
      let done = false;
      const fin = v => { if (done) return; done = true; card.classList.add('out'); setTimeout(() => card.remove(), 200); resolve(v); };
      for (const id of available) {
        const it = ITEMS[id];
        const b = h('button', 'item-btn');
        b.type = 'button';
        b.innerHTML = `<i class="ic"></i><span>${it.name}</span><b>$${it.value}</b>`;
        probe(`assets/ui/item_${id}.webp`).then(ok => { const ic = $('.ic', b); if (ok) ic.style.backgroundImage = `url("assets/ui/item_${id}.webp")`; else { ic.textContent = it.name[0]; ic.classList.add('txt'); } });
        b.onclick = e => { e.stopPropagation(); ui.tap(); fin(id); };
        $('.items', card).appendChild(b);
      }
      $('.walk', card).onclick = e => { e.stopPropagation(); ui.tap(); fin(null); };
      promptEl.appendChild(card);
      await pausePoint('putup');
      const t = T();
      if (t.autoBet) setTimeout(() => fin(t.putUpPick !== undefined ? t.putUpPick : available[0]), t.promptDelay || 250);
    });
  }

  // ---------- crowd meter (only when the engine has no crowd) ----------
  function setCrowdMeter(n, mood = 'idle', show = true) {
    if (!show) { crowdEl.classList.add('hidden'); return; }
    crowdEl.classList.remove('hidden');
    crowdEl.className = 'crowd-meter m-' + mood;
    crowdEl.innerHTML = `<small>CROWD</small>` + Array.from({ length: Math.max(1, n) }, (_, i) => `<i style="--d:${(i * 0.13) % 0.5}s"></i>`).join('');
  }

  // ---------- FX fallbacks (when the engine has no table.fx) ----------
  function fxFallback(name, { ms = 1100, on } = {}) {
    if (on === false) { for (const e of fxEl.querySelectorAll('.fx-' + name)) e.remove(); return; }
    const el = h('div', 'fx fx-' + name);
    if (name === 'rain') el.innerHTML = Array.from({ length: 14 }, (_, i) => `<b style="--x:${(i * 7.3) % 100}%;--d:${(i % 5) * 0.08}s">$</b>`).join('');
    if (name === 'smoke') ms = 2200;
    fxEl.appendChild(el);
    if (['keys', 'train', 'bus', 'hydraulics', 'ball', 'stamp_shake', 'cannonball', 'dog', 'pedestrian'].includes(name)) { root.parentElement.classList.remove('shake-screen'); void root.offsetWidth; root.parentElement.classList.add('shake-screen'); setTimeout(() => root.parentElement.classList.remove('shake-screen'), 700); }
    setTimeout(() => el.remove(), ms);
  }

  // ---------- betting controls ----------
  function billButton(v, label, cls = '') {
    const b = h('button', 'billbtn ' + cls);
    b.type = 'button';
    b.innerHTML = `<img alt=""><span>${label}</span>`;
    billSrc(v).then(s => { $('img', b).src = s; });
    return b;
  }
  function showHand(on) { handEl.classList.toggle('show', !!on); }
  function hideBetbar() { betbar.classList.add('hidden'); betbar.innerHTML = ''; showHand(false); }

  function askCall(cash, minBet = 1, canSit = true, maxBet = 20) {
    return new Promise(resolve => {
      betbar.innerHTML = `<div class="bb-title">YOUR CALL — NAME THE BET</div><div class="bb-row bills"></div><div class="bb-row acts"></div>`;
      for (const v of [1, 5, 10, 20]) {
        const b = billButton(v, '$' + v);
        if (v > cash || v > maxBet || (v < minBet && cash >= minBet && minBet <= maxBet)) b.disabled = true;
        b.onclick = () => { ui.tap(); hideBetbar(); resolve(v); };
        $('.bills', betbar).appendChild(b);
      }
      if (cash < 1) { hideBetbar(); return resolve(0); }
      if (canSit) {
        const so = h('button', 'act sit', 'SIT OUT'); so.type = 'button';
        so.onclick = () => { ui.tap(); hideBetbar(); resolve(0); };
        $('.acts', betbar).appendChild(so);
      }
      betbar.classList.remove('hidden'); showHand(true);
      autoPick(() => { if (canSit && Math.random() < 0.04) return 0; const lo = Math.min(minBet, maxBet); const opts = [1, 5, 5, 10, 20].filter(v => v <= cash && v <= maxBet && (v >= lo || cash < lo)); return opts[Math.floor(Math.random() * opts.length)] || Math.min(cash, maxBet); }, resolve);
    });
  }
  function askBet({ bet, put, cash, canRaise, canFold = true, maxBet = 20 }) {
    return new Promise(resolve => {
      const toCall = Math.min(cash, bet - put);
      betbar.innerHTML = `<div class="bb-title"></div><div class="bb-row acts"></div><div class="bb-row bills raise-row hidden"></div>`;
      $('.bb-title', betbar).textContent = put > 0 ? `TOP UP $${toCall} MORE?` : `BET IS $${bet}`;
      const match = h('button', 'act match');
      match.type = 'button';
      match.innerHTML = `<span>${toCall < bet - put ? 'ALL IN' : 'MATCH'}</span><b>$${toCall}</b>`;
      match.onclick = () => { ui.tap(); hideBetbar(); resolve({ action: 'match' }); };
      $('.acts', betbar).appendChild(match);
      const raiseOpts = canRaise ? [5, 10, 20].filter(v => v > bet && v <= maxBet && v - put <= cash) : [];
      if (raiseOpts.length) {
        const rb = h('button', 'act raise', '<span>RAISE</span><b>▲</b>'); rb.type = 'button';
        rb.onclick = () => { ui.tap(); $('.raise-row', betbar).classList.toggle('hidden'); rb.classList.toggle('on'); };
        $('.acts', betbar).appendChild(rb);
        for (const v of raiseOpts) {
          const b = billButton(v, 'TO $' + v);
          b.onclick = () => { ui.tap(); hideBetbar(); resolve({ action: 'raise', to: v }); };
          $('.raise-row', betbar).appendChild(b);
        }
      }
      if (canFold) {
        const so = h('button', 'act sit', put > 0 ? 'FOLD' : 'SIT OUT'); so.type = 'button';
        so.onclick = () => { ui.tap(); hideBetbar(); resolve({ action: 'fold' }); };
        $('.acts', betbar).appendChild(so);
      }
      betbar.classList.remove('hidden'); showHand(true);
      autoPick(() => {
        const r = Math.random();
        if (raiseOpts.length && r < 0.2) return { action: 'raise', to: raiseOpts[0] };
        if (canFold && r > 0.95 && put === 0) return { action: 'fold' };
        return { action: 'match' };
      }, resolve);
    });
  }
  function autoPick(fn, resolve) {
    const t = T();
    if (t.autoBet) setTimeout(() => { if (!betbar.classList.contains('hidden')) { hideBetbar(); resolve(fn()); } }, (t.betDelay || 250));
  }

  // ---------- title / splash ----------
  function showTitle({ mode = 'uncut', onMode } = {}) {
    return new Promise(resolve => {
      titleEl.innerHTML = `<div class="title-bg"></div><img class="logo" src="assets/ui/logo.webp" alt="CEE-LO-FI">
        <div class="tap">TAP TO PLAY</div><div class="sub">street dice · last one with cash wins the BBQ</div>
        <div class="mode-toggle" role="group" aria-label="language"><button type="button" data-m="clean">CLEAN</button><button type="button" data-m="uncut">UNCUT</button></div>`;
      $('.logo', titleEl).onerror = e => { e.target.replaceWith(h('div', 'logo-text', 'CEE-LO<br>-FI')); };
      const tog = $('.mode-toggle', titleEl);
      const paint = m => { for (const b of tog.querySelectorAll('button')) b.classList.toggle('on', b.dataset.m === m); tog.dataset.mode = m; };
      paint(mode);
      for (const b of tog.querySelectorAll('button')) b.onclick = e => { e.stopPropagation(); ui.tap(); paint(b.dataset.m); onMode && onMode(b.dataset.m); };
      tog.addEventListener('pointerup', e => e.stopPropagation());
      titleEl.classList.remove('hidden');
      const go = e => { if (e.target.closest('.mode-toggle')) return; e.preventDefault(); titleEl.removeEventListener('pointerup', go); resolve(); };
      titleEl.addEventListener('pointerup', go);
    });
  }
  function hideTitle() { titleEl.classList.add('out'); setTimeout(() => { titleEl.classList.add('hidden'); titleEl.classList.remove('out'); }, 350); }
  function titleLoading(on) { titleEl.classList.toggle('loading', !!on); const t = $('.tap', titleEl); if (t) t.textContent = on ? 'SETTING UP THE TABLE…' : 'TAP TO PLAY'; }

  function splash(kind, { line = '', button = 'PLAY AGAIN' } = {}) {
    return new Promise(resolve => {
      const won = kind === 'won';
      splashEl.innerHTML = `<div class="splash-card ${won ? 'won' : 'broke'}"><img alt=""><div class="splash-fallback">${won ? 'YOU WON<br>THE BBQ!' : 'BROKE!'}</div><div class="splash-side"><p class="splash-line"></p><button type="button" class="act big">${button}</button></div></div>`;
      const img = $('img', splashEl);
      img.onerror = () => img.remove();
      img.onload = () => { const f = $('.splash-fallback', splashEl); if (f) f.remove(); };
      img.src = `assets/ui/splash_${won ? 'won' : 'broke'}.webp`;
      $('.splash-line', splashEl).textContent = line;
      splashEl.classList.remove('hidden');
      if (won) { confetti(); ui.fanfare(); } else ui.sad();
      const btn = $('button', splashEl);
      btn.onclick = () => { ui.tap(); splashEl.classList.add('hidden'); stopConfetti(); resolve(); };
      const t = T(); if (t.autoBet) setTimeout(() => { if (!splashEl.classList.contains('hidden')) btn.click(); }, t.splashDelay || 900);
    });
  }

  // ---------- confetti ----------
  let confRaf = 0;
  function confetti() {
    const c = confettiEl, dpr = Math.min(2, devicePixelRatio || 1);
    c.width = root.clientWidth * dpr; c.height = root.clientHeight * dpr; c.classList.add('on');
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    const cols = ['#E3A92B', '#FF3E9A', '#6FD3B4', '#FBF1DE', '#8C6A7A'];
    const W = root.clientWidth, H = root.clientHeight;
    const parts = Array.from({ length: 160 }, () => ({ x: Math.random() * W, y: -Math.random() * H, vx: Math.random() * 2 - 1, vy: 2 + Math.random() * 3, r: Math.random() * 6, vr: Math.random() * 0.3 - 0.15, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, c: cols[Math.floor(Math.random() * cols.length)] }));
    const step = () => {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.x += p.vx + Math.sin(p.y * 0.02); p.y += p.vy; p.r += p.vr;
        if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      confRaf = requestAnimationFrame(step);
    };
    cancelAnimationFrame(confRaf); step();
  }
  function stopConfetti() { cancelAnimationFrame(confRaf); confettiEl.classList.remove('on'); }

  const hud = {
    attach(t, c) { table = t; cast = c || {}; },
    wait, skip, setCash, cashPop, setRivals, addRival, setRivalCash, markRival, removeRival, setHeat, setTilt, giveItem, setPlayerItems,
    handTag, clearHandTags, winTag, setPlayerScore, say, sayPlayer, clearBubbles,
    setPot, banner, hideBanner, stamp, pointCallout, clearCallouts, eventCard, setEventChip, moveSplash, coachMark,
    setPower, showDice, hideDice, pickDie, decision, matchOrFold, blockPrompt, roastBattle, sideBets, putUp, closePrompts,
    setCrowdMeter, fxFallback, askCall, askBet, hideBetbar, showHand,
    showTitle, hideTitle, titleLoading, splash, confetti, stopConfetti,
    setPlaying(on) { root.classList.toggle('playing', !!on); if (!on) { dockEl.classList.add('hidden'); hideDice(); setEventChip(null); crowdEl.classList.add('hidden'); } },
    onMute: null, onPower: null,
  };
  return hud;
}
