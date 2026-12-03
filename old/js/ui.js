// DOM helpers: modals, toasts, stamps, speech bubbles, money formatting. Street-ephemera look lives in css/style.css.
import { STAMPS } from './config.js';
import { img, setImg, A } from './assets.js';
import { sfx } from './audio.js';
import * as H from './haptics.js';

export const $ = (s, r = document) => r.querySelector(s);
export const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
export const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Wait for ms, or less if the player taps (skippable beats).
export function beat(ms) {
  return new Promise((res) => {
    let done = false;
    const fin = () => { if (done) return; done = true; clearTimeout(t); window.removeEventListener('pointerdown', tap, true); res(); };
    const tap = (e) => { if (e.target.closest && e.target.closest('button, .modal, input, #hud-bottom')) return; fin(); };
    const t = setTimeout(fin, ms);
    setTimeout(() => window.addEventListener('pointerdown', tap, true), 120);
  });
}

// ---------- modal ----------
// opts: {img: [urls] | url, video, kicker, title, body (html), buttons: [{id, label, cls, disabled}], cls, dismiss}
// Resolves with the clicked button id.
export function modal(opts) {
  const root = $('#modals');
  const m = el('div', 'modal ' + (opts.cls || ''));
  const card = el('div', 'card');
  if (opts.img) {
    const urls = [].concat(opts.img);
    const fig = el('div', 'modal-img');
    fig.appendChild(img(urls, '', ''));
    card.appendChild(fig);
  }
  if (opts.kicker) card.appendChild(el('div', 'kicker', esc(opts.kicker)));
  if (opts.title) card.appendChild(el('h2', '', esc(opts.title)));
  if (opts.body) { const b = el('div', 'body'); if (typeof opts.body === 'string') b.innerHTML = opts.body; else b.appendChild(opts.body); card.appendChild(b); }
  const row = el('div', 'btns');
  card.appendChild(row);
  m.appendChild(card);
  root.appendChild(m);
  requestAnimationFrame(() => m.classList.add('in'));
  return new Promise((resolve) => {
    const close = (id) => {
      m.classList.remove('in'); m.classList.add('out');
      setTimeout(() => m.remove(), 260);
      resolve(id);
    };
    m._close = close;
    for (const b of opts.buttons || [{ id: 'ok', label: 'OK' }]) {
      const bt = el('button', 'btn ' + (b.cls || ''), esc(b.label));
      if (b.sub) bt.appendChild(el('small', '', esc(b.sub)));
      bt.disabled = !!b.disabled;
      bt.onclick = () => { H.gestureTick(); sfx('tick'); close(b.id); };
      row.appendChild(bt);
    }
    if (opts.dismiss) m.addEventListener('pointerdown', (e) => { if (e.target === m) close(opts.dismiss); });
    if (opts.onMount) opts.onMount(card, close);
  });
}
export function closeModals() { document.querySelectorAll('#modals .modal').forEach((m) => m._close && m._close(null)); }

// ---------- toast ----------
export function toast(html, { ms = 2200, icon = null, cls = '' } = {}) {
  const t = el('div', 'toast ' + cls);
  if (icon) t.appendChild(img([].concat(icon), 'toast-icon'));
  t.appendChild(el('span', '', html));
  $('#toasts').appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, ms);
}

// ---------- stamp ----------
export async function stamp(id, { ms = 1100, small = false } = {}) {
  const S = STAMPS[id] || { files: [id], text: id.toUpperCase(), color: 'neutral' };
  const box = el('div', 'stamp ' + (small ? 'small ' : '') + 'c-' + S.color);
  const im = el('img'); im.alt = S.text; im.style.display = 'none';
  const txt = el('div', 'stamp-text', esc(S.text));
  box.append(im, txt);
  const r = (Math.random() - 0.5) * 14;
  box.style.setProperty('--rot', r + 'deg');
  $('#stamps').appendChild(box);
  setImg(im, S.files.map((f) => A.stamp(f)), { hideIfNone: true }).then((u) => { if (u) { im.style.display = ''; txt.style.display = 'none'; } });
  requestAnimationFrame(() => box.classList.add('in'));
  sfx('stamp'); H.vibrate([45]);
  await sleep(ms);
  box.classList.add('out');
  setTimeout(() => box.remove(), 400);
}

// ---------- ticker (one-line play-by-play) ----------
export function ticker(html) {
  const t = $('#ticker');
  if (!t) return;
  t.innerHTML = html;
  t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
}
