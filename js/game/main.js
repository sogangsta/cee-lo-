// Boot: title screen, level + cast pick, engine (or mock) table, game loop.
import { createHud } from './hud.js';
import { runGame } from './flow.js';
import { refreshBills } from './bills.js';
import ui from './uisfx.js';

const CAST_KEYS = ['snake_eyes', 'glitch', 'professor', 'boxcars', 'hot_hand'];
const NAMES = { snake_eyes: 'Snake Eyes', glitch: 'Glitch', professor: 'The Professor', boxcars: 'Boxcars', hot_hand: 'Hot Hand' };
const ACCENTS = { snake_eyes: '#6FD3B4', glitch: '#FF3E9A', professor: '#8C6A7A', boxcars: '#E3A92B', hot_hand: '#FF3E9A' };
const SEATS = ['left', 'far', 'right'];

const params = new URLSearchParams(location.search);
const T = window.__ceelo = Object.assign(window.__ceelo || {}, {
  autoRoll: params.has('auto') || params.has('autoroll'),
  autoBet: params.has('auto'),
  speed: params.has('fast') ? 0.25 : 1,
});

const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
async function getJSON(url) { try { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch (_) { return null; } }
async function exists(url) { try { const r = await fetch(url, { method: 'HEAD', cache: 'no-cache' }); return r.ok; } catch (_) { return false; } }

async function pickLevel() {
  const forced = params.get('level');
  const idx = await getJSON('assets/levels/index.json');
  let names = Array.isArray(idx) ? idx.filter(n => typeof n === 'string') : [];
  if (forced) names = [forced];
  for (const name of shuffle(names)) {
    const url = `assets/levels/${name}.json`;
    if (await exists(url)) return url;
  }
  return 'assets/levels/bbq_yard.json';
}

async function loadCast() {
  const c = (await getJSON('assets/data/cast.json')) || {};
  for (const k of CAST_KEYS) {
    c[k] = c[k] || {};
    c[k].name = c[k].name || NAMES[k];
    c[k].accent = c[k].accent || ACCENTS[k];
    if (!c[k].poses) { c[k].poses = {}; for (const p of ['idle', 'shake', 'trash', 'win', 'broke']) c[k].poses[p] = { src: `assets/chars/${k}_${p}.webp` }; }
  }
  return c;
}

async function makeTable(container, opts) {
  if (!params.has('mock')) {
    let mod = null;
    try { mod = await import('../engine/table.js'); } catch (e) { console.warn('[ceelo] engine table.js not available — using mock table.', e && e.message); }
    if (mod && mod.createTable) {
      try { return await mod.createTable(container, opts); }
      catch (e) { console.warn('[ceelo] engine createTable failed — using mock table.', e); container.innerHTML = ''; }
    }
  } else console.warn('[ceelo] ?mock — using mock table.');
  const { createTable } = await import('./mock_table.js');
  return createTable(container, opts);
}

async function requestMotion() {
  try {
    const DM = window.DeviceMotionEvent;
    if (DM && typeof DM.requestPermission === 'function') await DM.requestPermission();
  } catch (_) {}
}

async function unlockAudio() {
  ui.unlock();
  try { const m = await import('../engine/sfx.js'); (m.sfx || m.default)?.unlock?.(); } catch (_) {}
}

async function boot() {
  const stage = document.getElementById('stage');
  const hud = createHud(document.getElementById('hud'), { speed: T.speed });
  T.hud = hud;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshBills);

  // Start loading the table behind the title screen.
  const castP = loadCast();
  const tableP = (async () => {
    const cast = await castP;
    const levelUrl = await pickLevel();
    T.levelUrl = levelUrl;
    const table = await makeTable(stage, { levelUrl, castUrl: 'assets/data/cast.json' });
    try { table.on && table.on('diceHit', () => {}); } catch (_) {}
    return { table, cast };
  })();
  tableP.catch(e => console.error('[ceelo] table failed', e));

  await hud.showTitle();
  unlockAudio(); requestMotion();
  if (!T.autoBet && document.documentElement.requestFullscreen && matchMedia('(pointer: coarse)').matches) {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }
  hud.titleLoading(true);
  const { table, cast } = await tableP;
  T.table = table;
  hud.titleLoading(false);
  hud.attach(table, cast);
  hud.hideTitle();

  for (;;) {
    const chars = shuffle(CAST_KEYS).slice(0, 3);
    const rivals = chars.map((c, i) => ({ seat: SEATS[i], char: c }));
    T.games = (T.games || 0) + 1;
    const res = await runGame({ table, hud, cast, rivals });
    T.lastResult = res;
    (T.results = T.results || []).push(res.result);
    try { table.clearDice(); } catch (_) {}
    if (res.result === 'won') await hud.splash('won', { line: `Last one standing with $${res.cash}. Grab a plate.`, button: 'PLAY AGAIN' });
    else await hud.splash('broke', { line: 'Pockets out. Walk it off.', button: 'RETRY' });
  }
}

boot().catch(e => { console.error(e); });
