// Comic-panel HUD over the engine canvas: wallet, rival badges, speech bubbles, pot starburst,
// stamps, point callouts, betting controls, title + splash screens, confetti.
import { billSrc } from './bills.js';
import { toBills } from './rules.js';
import ui from './uisfx.js';

const $ = (sel, el = document) => el.querySelector(sel);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const STAMPS = ['456', 'trips', '123', 'shootoff', 'rollagain', 'offboard', 'bigpot'];
const STAMP_TEXT = { '456': '4-5-6!', trips: 'TRIPS!', '123': '1-2-3 YIKES!', shootoff: 'SHOOT-OFF!', rollagain: 'ROLL AGAIN!', offboard: 'OFF THE BOARD!', bigpot: 'BIG POT!' };

// Probe an image once; resolves true/false.
const probeCache = new Map();
export function probe(url) {
  if (!probeCache.has(url)) probeCache.set(url, new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = url; }));
  return probeCache.get(url);
}

export function createHud(root, { speed = 1 } = {}) {
  root.innerHTML = `
    <div class="hud-layer badges"></div>
    <div class="hud-layer bubbles"></div>
    <div class="pot-burst hidden"><span class="lbl">POT</span><b>$0</b></div>
    <div class="banner hidden"></div>
    <img class="hand-cash" src="assets/ui/hand_cash.webp" alt="" draggable="false">
    <div class="wallet"><div class="stack"></div><div class="cash"><small>YOU</small><b>$60</b></div></div>
    <div class="betbar hidden"></div>
    <div class="callout-layer"></div>
    <button class="mute-btn" type="button" aria-label="mute">♪</button>
    <canvas class="confetti"></canvas>
    <div class="screen title-screen hidden"></div>
    <div class="screen splash-screen hidden"></div>
  `;
  const badgesEl = $('.badges', root), bubblesEl = $('.bubbles', root), potEl = $('.pot-burst', root);
  const bannerEl = $('.banner', root), walletEl = $('.wallet', root), betbar = $('.betbar', root);
  const calloutEl = $('.callout-layer', root), handEl = $('.hand-cash', root);
  const titleEl = $('.title-screen', root), splashEl = $('.splash-screen', root);
  const confettiEl = $('.confetti', root);
  handEl.onerror = () => handEl.remove();
  const muteBtn = $('.mute-btn', root);
  muteBtn.onclick = e => { e.stopPropagation(); ui.setMuted(!ui.muted); muteBtn.classList.toggle('off', ui.muted); if (hud.onMute) hud.onMute(ui.muted); };

  let table = null, cast = {};
  const seats = new Map(); // seat -> {badge, bubble, char, name}
  let raf = 0;

  // ---------- anchoring ----------
  function anchor(id) {
    try { const a = table && table.anchorOnScreen(id); if (a && isFinite(a.x) && isFinite(a.y)) return a; } catch (_) {}
    return { x: innerWidth / 2, y: innerHeight / 2 };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function tick() { raf = requestAnimationFrame(tick); layoutHud(); }
  // Feet position: mock exposes feetOnScreen; engine exposes debug.worldToScreen (+ rival positions);
  // otherwise estimate from the head anchor.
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
    const compact = W < 640;
    root.classList.toggle('compact', compact);
    const boxes = [], badgeBoxes = [];
    for (const [seat, s] of seats) {
      const a = anchor(seat);
      const f = feet(seat, a, H);
      const bw = s.badge.offsetWidth || 120, bh = s.badge.offsetHeight || 50;
      // badge: name plate on the ground at the rival's feet
      let bx = clamp(f.x - bw / 2, 6, W - bw - 6), by = clamp(f.y - bh * 0.3, 6, H - bh - 6);
      for (const o of badgeBoxes) if (bx < o.x + o.w && bx + bw > o.x && by < o.y + o.h && by + bh > o.y) by = clamp(o.y + o.h + 4, 6, H - bh - 6);
      badgeBoxes.push({ x: bx, y: by, w: bw, h: bh });
      s.badge.style.transform = `translate(${bx}px,${by}px) rotate(${s.rot}deg)`;
      if (s.bubble) {
        const ew = s.bubble.offsetWidth, eh = s.bubble.offsetHeight;
        let x, y, side = 'down';
        const headTop = (a.rawY != null ? a.rawY : a.y);
        if (headTop - eh - 18 >= 4) { // room above the head
          x = clamp(a.x - ew / 2, 6, W - ew - 6); y = headTop - eh - 18;
        } else { // beside the head, toward the screen centre
          const toRight = a.x < W / 2;
          side = toRight ? 'left' : 'right';
          x = toRight ? a.x + 46 : a.x - 46 - ew;
          x = clamp(x, 6, W - ew - 6); y = clamp(a.y + 4, 6, H - eh - 6);
        }
        // avoid stacking on another bubble
        for (const o of boxes) if (x < o.x + o.w && x + ew > o.x && y < o.y + o.h && y + eh > o.y) y = Math.min(H - eh - 6, o.y + o.h + 6);
        boxes.push({ x, y, w: ew, h: eh });
        s.bubble.dataset.side = side;
        s.bubble.style.transform = `translate(${x}px,${y}px)`;
        if (side === 'down') s.bubble.style.setProperty('--tail', clamp(a.x - x, 22, ew - 22) + 'px');
        else s.bubble.style.setProperty('--tailY', clamp(a.y + 18 - y, 16, eh - 16) + 'px');
      }
    }
    if (!potEl.classList.contains('hidden')) {
      const p = anchor('pot');
      const pw = potEl.offsetWidth, ph = potEl.offsetHeight, m = Math.min(W, H);
      const all = badgeBoxes.concat(boxes);
      const hit = (x, y) => all.reduce((n, o) => n + Math.max(0, Math.min(x + pw, o.x + o.w) - Math.max(x, o.x)) * Math.max(0, Math.min(y + ph, o.y + o.h) - Math.max(y, o.y)), 0);
      const cands = [[0.2, -0.9], [-0.2, -0.9], [0.3, -0.3], [-0.3, -0.3], [0.25, 0.25], [-0.25, 0.25]].map(([dx, dy]) => [clamp(p.x + m * dx - pw / 2, 6, W - pw - 6), clamp(p.y + ph * dy, 6, H - ph - 6)]);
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

  const holdMul = () => (window.__ceelo && window.__ceelo.holdMul) || 1; // test hook: keep callouts up longer

  // ---------- waits (skippable) ----------
  const waiters = new Set();
  function wait(ms) {
    return new Promise(res => {
      const w = { res };
      w.t = setTimeout(() => { waiters.delete(w); res(); }, ms * speed);
      waiters.add(w);
    });
  }
  function skip() { for (const w of waiters) { clearTimeout(w.t); w.res(); } waiters.clear(); }
  window.addEventListener('pointerdown', e => { if (!(e.target.closest && e.target.closest('button, .betbar, .screen'))) skip(); });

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

  // ---------- rivals ----------
  function setRivals(list) { // [{seat, char, name, cash}]
    badgesEl.innerHTML = ''; bubblesEl.innerHTML = ''; seats.clear();
    for (const r of list) {
      const b = h('div', 'badge');
      b.style.setProperty('--accent', (cast[r.char] && cast[r.char].accent) || '#E3A92B');
      b.innerHTML = `<div class="face"></div><div class="meta"><span class="nm"></span><b class="money">$${r.cash}</b></div>`;
      $('.nm', b).textContent = r.name;
      faceStyle($('.face', b), r.char);
      badgesEl.appendChild(b);
      seats.set(r.seat, { badge: b, bubble: null, char: r.char, name: r.name, rot: (Math.random() * 4 - 2).toFixed(1) });
    }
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
    s.badge.classList.add('gone'); if (s.bubble) s.bubble.remove();
    setTimeout(() => s.badge.remove(), 500); seats.delete(seat);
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
  function clearBubbles() { for (const s of seats.values()) if (s.bubble) { s.bubble.remove(); s.bubble = null; } }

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
  async function stamp(kind, { ms = 1100, who = '' } = {}) {
    ms *= holdMul();
    const url = `assets/ui/stamp_${kind}.webp`;
    const has = await probe(url);
    const wrap = h('div', 'stamp' + (kind === 'rollagain' || kind === 'offboard' ? ' small' : ''));
    wrap.style.setProperty('--rot', (Math.random() * 16 - 8).toFixed(1) + 'deg');
    if (has) { const im = h('img'); im.src = url; im.alt = STAMP_TEXT[kind]; wrap.appendChild(im); }
    else wrap.appendChild(h('div', 'stamp-text', STAMP_TEXT[kind] || kind));
    if (who) wrap.appendChild(h('div', 'stamp-who', who));
    calloutEl.appendChild(wrap);
    ui.stamp();
    await wait(ms);
    wrap.classList.add('out'); setTimeout(() => wrap.remove(), 260);
  }
  async function pointCallout(value, who = '', ms = 1000) {
    ms *= holdMul();
    const el = h('div', 'point-callout');
    el.innerHTML = `${who ? `<small></small>` : ''}<span>POINT</span><b>${value}</b>`;
    if (who) $('small', el).textContent = who;
    el.style.setProperty('--rot', (Math.random() * 10 - 5).toFixed(1) + 'deg');
    calloutEl.appendChild(el);
    ui.point();
    await wait(ms);
    el.classList.add('out'); setTimeout(() => el.remove(), 260);
  }
  function clearCallouts() { calloutEl.innerHTML = ''; }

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

  // Player names the bet: resolves amount or 0 (sit out)
  function askCall(cash, minBet = 1, canSit = true) {
    return new Promise(resolve => {
      betbar.innerHTML = `<div class="bb-title">YOUR CALL — NAME THE BET</div><div class="bb-row bills"></div><div class="bb-row acts"></div>`;
      for (const v of [1, 5, 10, 20]) {
        const b = billButton(v, '$' + v);
        if (v > cash || (v < minBet && cash >= minBet)) b.disabled = true;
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
      autoPick(() => { if (canSit && Math.random() < 0.04) return 0; const opts = [1, 5, 5, 10, 20].filter(v => v <= cash && (v >= minBet || cash < minBet)); return opts[Math.floor(Math.random() * opts.length)] || 0; }, resolve);
    });
  }

  // Player responds: resolves {action:'match'} | {action:'raise', to} | {action:'fold'}
  function askBet({ bet, put, cash, canRaise, canFold = true }) {
    return new Promise(resolve => {
      const toCall = Math.min(cash, bet - put);
      betbar.innerHTML = `<div class="bb-title"></div><div class="bb-row acts"></div><div class="bb-row bills raise-row hidden"></div>`;
      $('.bb-title', betbar).textContent = put > 0 ? `TOP UP $${toCall} MORE?` : `BET IS $${bet}`;
      const match = h('button', 'act match');
      match.type = 'button';
      match.innerHTML = `<span>${toCall < bet - put ? 'ALL IN' : 'MATCH'}</span><b>$${toCall}</b>`;
      match.onclick = () => { ui.tap(); hideBetbar(); resolve({ action: 'match' }); };
      $('.acts', betbar).appendChild(match);
      const raiseOpts = canRaise ? [5, 10, 20].filter(v => v > bet && v - put <= cash) : [];
      if (raiseOpts.length) {
        const rb = h('button', 'act raise', '<span>RAISE</span><b>▲</b>'); rb.type = 'button';
        rb.onclick = () => {
          ui.tap();
          const row = $('.raise-row', betbar); row.classList.toggle('hidden');
          rb.classList.toggle('on');
        };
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
        if (canFold && r > 0.93 && put === 0) return { action: 'fold' };
        return { action: 'match' };
      }, resolve);
    });
  }
  function autoPick(fn, resolve) {
    const T = window.__ceelo;
    if (T && T.autoBet) setTimeout(() => { if (!betbar.classList.contains('hidden')) { hideBetbar(); resolve(fn()); } }, (T.betDelay || 250));
  }

  // ---------- title / splash ----------
  function showTitle() {
    return new Promise(resolve => {
      titleEl.innerHTML = `<div class="title-bg"></div><img class="logo" src="assets/ui/logo.webp" alt="WIN THE BBQ"><div class="tap">TAP TO PLAY</div><div class="sub">street dice · last one with cash wins</div>`;
      $('.logo', titleEl).onerror = e => { e.target.replaceWith(h('div', 'logo-text', 'WIN THE<br>BBQ')); };
      titleEl.classList.remove('hidden');
      const go = e => { e.preventDefault(); titleEl.removeEventListener('pointerup', go); resolve(); };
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
      img.onload = () => $('.splash-fallback', splashEl).remove();
      img.src = `assets/ui/splash_${won ? 'won' : 'broke'}.webp`;
      $('.splash-line', splashEl).textContent = line;
      splashEl.classList.remove('hidden');
      if (won) { confetti(); ui.fanfare(); } else ui.sad();
      const btn = $('button', splashEl);
      btn.onclick = () => { ui.tap(); splashEl.classList.add('hidden'); stopConfetti(); resolve(); };
      const T = window.__ceelo; if (T && T.autoBet) setTimeout(() => { if (!splashEl.classList.contains('hidden')) btn.click(); }, T.splashDelay || 900);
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
    wait, skip, setCash, setRivals, setRivalCash, markRival, removeRival, say, clearBubbles,
    setPot, banner, hideBanner, stamp, pointCallout, clearCallouts, askCall, askBet, hideBetbar, showHand,
    showTitle, hideTitle, titleLoading, splash, confetti, stopConfetti,
    setPlaying(on) { root.classList.toggle('playing', !!on); },
    onMute: null,
  };
  return hud;
}
