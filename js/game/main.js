// Boot: title screen (CLEAN / UNCUT), level + cast pick, engine (or mock) table, game loop.
import { enterFull, installed } from './fullscreen.js';
import { createHud } from './hud.js';
import { runGame } from './flow.js';
import { refreshBills } from './bills.js';
import { wrapTable } from './compat.js';
import { initVoice, setVoiceMuted } from './voice.js';
import { getMode, setMode, SPEECH_NAMES } from './talk.js';
import ui from './uisfx.js';

const ALL_KEYS = Object.keys(SPEECH_NAMES); // 10-character cast
const NAMES = { snake_eyes: 'Snake Eyes', glitch: 'Glitch', professor: 'The Professor', boxcars: 'Boxcars', hot_hand: 'Hot Hand', big_sauce: 'Big Sauce', payday: 'Payday', cloud: 'Cloud', coach_mac: 'Coach Mac', miss_lucille: 'Miss Lucille' };
const ACCENTS = { snake_eyes: '#6FD3B4', glitch: '#FF3E9A', professor: '#8C6A7A', boxcars: '#E3A92B', hot_hand: '#FF3E9A', big_sauce: '#8A5A44', payday: '#E3A92B', cloud: '#6FD3B4', coach_mac: '#8F9098', miss_lucille: '#8C6A7A' };
const SEATS = ['left', 'far', 'right'];
// SPEC_PASS1 §6 — used when a level JSON doesn't list its own "quirks" yet
// (names as the level JSONs use them; the engine also accepts ball / key)
const LEVEL_QUIRKS = { bbq_yard: ['train'], driveway: ['sprinkler'], sidewalk: ['pedestrian', 'bus'], blacktop: ['basketball', 'key_bonus'], rooftop: ['wind', 'pigeon'], carshow: ['hydraulics'], poolparty: ['pool', 'cannonball'] };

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
  let names = Array.isArray(idx) ? idx.map(n => (typeof n === 'string' ? n : n && n.id)).filter(Boolean) : [];
  if (forced) names = [forced];
  for (const name of shuffle(names)) {
    const url = `assets/levels/${name}.json`;
    const lv = await getJSON(url);
    if (lv) return { url, name, level: lv };
  }
  return { url: 'assets/levels/bbq_yard.json', name: 'bbq_yard', level: (await getJSON('assets/levels/bbq_yard.json')) || {} };
}

// Cast: every character in cast.json whose idle art actually exists. Missing art => skipped.
async function loadCast() {
  const c = (await getJSON('assets/data/cast.json')) || {};
  const keys = Object.keys(c).filter(k => c[k] && typeof c[k] === 'object');
  const ok = await Promise.all(keys.map(async k => {
    const src = c[k].poses && c[k].poses.idle && c[k].poses.idle.src;
    return src ? exists(src) : false;
  }));
  const playable = keys.filter((k, i) => ok[i]);
  // characters whose art landed before cast.json lists them: the engine builds poses from
  // assets/chars/{key}_{pose}.webp (feet at bottom-centre), so they can play too
  const extra = ALL_KEYS.filter(k => !c[k] || !(c[k].poses && Object.keys(c[k].poses).length));
  const extraOk = await Promise.all(extra.map(k => exists(`assets/chars/${k}_idle.webp`)));
  const faceOk = await Promise.all(extra.map((k, i) => (extraOk[i] ? exists(`assets/chars/${k}_face.webp`) : false)));
  extra.forEach((k, i) => {
    if (!extraOk[i]) return;
    const poses = {};
    for (const p of ['idle', 'shake', 'trash', 'win', 'broke']) poses[p] = { src: `assets/chars/${k}_${p}.webp` };
    c[k] = { ...(c[k] || {}), poses, artOnly: true };
    if (faceOk[i] && !c[k].face) c[k].face = `assets/chars/${k}_face.webp`;
    if (!playable.includes(k)) playable.push(k);
  });
  for (const k of playable) {
    c[k].name = c[k].name || NAMES[k] || k;
    c[k].accent = c[k].accent || ACCENTS[k] || '#E3A92B';
  }
  // keep the talk-only keys known for names/accents even if not playable
  for (const k of ALL_KEYS) if (!c[k]) c[k] = { name: NAMES[k], accent: ACCENTS[k], missing: true };
  return { cast: c, playable: playable.length >= 3 ? playable : ALL_KEYS.slice(0, 5) };
}

async function makeTable(container, opts) {
  if (!params.has('mock')) {
    let mod = null;
    try { mod = await import('../engine/table.js'); } catch (e) { console.warn('[ceelo-fi] engine table.js not available — using mock table.', e && e.message); }
    if (mod && mod.createTable) {
      try { return await mod.createTable(container, opts); }
      catch (e) { console.warn('[ceelo-fi] engine createTable failed — using mock table.', e); container.innerHTML = ''; }
    }
  } else console.warn('[ceelo-fi] ?mock — using mock table.');
  const { createTable } = await import('./mock_table.js');
  return createTable(container, opts);
}

async function requestMotion() {
  try { const DM = window.DeviceMotionEvent; if (DM && typeof DM.requestPermission === 'function') await DM.requestPermission(); } catch (_) {}
}
async function unlockAudio(table) {
  ui.unlock();
  try { table && table.audio && table.audio.unlock && table.audio.unlock(); } catch (_) {}
  try { const m = await import('../engine/audio.js'); (m.audio || m.default)?.unlock?.(); } catch (_) {}
  try { const m = await import('../engine/sfx.js'); (m.sfx || m.default)?.unlock?.(); } catch (_) {}
}

async function boot() {
  document.title = 'CEE-LO-FI — street dice';
  const stage = document.getElementById('stage');
  const hud = createHud(document.getElementById('hud'), { speed: T.speed });
  T.hud = hud;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshBills);
  if (params.has('clean')) setMode('clean');

  const castP = loadCast();
  const tableP = (async () => {
    const { cast, playable } = await castP;
    const lv = await pickLevel();
    T.levelUrl = lv.url; T.level = lv.name;
    const table = await makeTable(stage, { levelUrl: lv.url, castUrl: 'assets/data/cast.json' });
    try { table.on && table.on('diceHit', () => {}); } catch (_) {}
    let tq = null; try { tq = table.quirks; } catch (_) {}
    const quirks = Array.isArray(lv.level.quirks) ? lv.level.quirks : Array.isArray(tq) && tq.length ? tq : (LEVEL_QUIRKS[lv.name] || []);
    return { table, cast, playable, quirks };
  })();
  tableP.catch(e => console.error('[ceelo-fi] table failed', e));

  await hud.showTitle({ mode: getMode(), onMode: m => { setMode(m); T.mode = m; } });
  unlockAudio(null); requestMotion();
  // phones: go full screen (and landscape) on that first tap; the ⛶ button brings it back if it drops out
  if (!T.autoBet && !installed() && matchMedia('(pointer: coarse)').matches) enterFull();
  hud.titleLoading(true);
  const { table, cast, playable, quirks } = await tableP;
  unlockAudio(table);
  if (T.speed < 1 && table.setSpeed) { try { table.setSpeed(Math.min(4, 1 / T.speed), { physics: true }); } catch (_) {} } // ?fast (tests)
  const tx = wrapTable(table, hud);
  T.table = table; T.tx = tx; T.playable = playable; T.quirks = quirks;
  initVoice(table);
  ui.useEngine(table.audio || null);
  hud.onMute = m => { setVoiceMuted(m); try { table.audio && table.audio.setMuted && table.audio.setMuted(m); } catch (_) {} };
  hud.titleLoading(false);
  hud.attach(table, cast);
  hud.hideTitle();

  for (;;) {
    const forcedCast = (T.forceCast || []).filter(k => playable.includes(k));
    const order = [...forcedCast, ...shuffle(playable.filter(k => !forcedCast.includes(k)))];
    const rivals = order.slice(0, 3).map((c, i) => ({ seat: SEATS[i], char: c }));
    const pool = order.slice(3);
    T.games = (T.games || 0) + 1;
    const res = await runGame({ tx, hud, cast, rivals, pool, quirks });
    T.lastResult = res;
    (T.results = T.results || []).push(res.result);
    tx.clearDice();
    try { table.audio && table.audio.sting && table.audio.sting(res.result === 'won' ? 'win' : 'broke'); } catch (_) {}
    if (res.result === 'won') await hud.splash('won', { line: `Last one standing with $${res.cash}. Grab a plate.`, button: 'PLAY AGAIN' });
    else await hud.splash('broke', { line: 'Pockets out. Walk it off.', button: 'RETRY' });
  }
}

boot().catch(e => { console.error(e); });
