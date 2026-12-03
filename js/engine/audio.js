// CEE-LO-FI audio: music (mood crossfades + beat clock), per-level ambience, sfx from custom files
// (synth stand-ins only with ?synth=1), voice lines (ducking, max 2 at once), master volume / mute, unlock on first tap.
// Every file is optional: missing manifests / files simply fall back (silent sfx, silent music with
// a virtual 90 BPM beat clock, captions without voice).
//
// Files (all under site/):
//   assets/audio/music/music.json  [{id, bpm, beat_offset_s, loop_start_s, loop_end_s, file, mood?}]
//        mood: when missing (or equal to the id) it is derived from the id: lofi_day_1 -> 'day',
//        lofi_tension -> 'tension', lofi_sunset -> 'sunset', lofi_lights -> 'lights'; sting_* are stingers.
//   assets/audio/sfx/sfx.json      {name: [variant files]} (also accepted: ["name"...], [{name, src}], {name: src})
//   assets/audio/ambience/ambience.json  {level: file}   (fallback ambience/{level}.mp3)
//   assets/audio/voice/index.json  {char: {caption: "assets/audio/voice/char/file.mp3"}}
// Engine sfx names (dice_hit_cardboard, dice_rattle, broom_swish, …) are aliased onto the manifest
// names (dice_cardboard_1, dice_shake, broom_swipe, …) — see ALIAS. Every play picks a random
// variant with slight pitch/volume variation; quiet files are peak-normalised at decode.
import { getAudio, resumeAudio, audioRunning } from './audioCtx.js';
import { sfx as synth } from './sfx.js';

const SITE = new URL('../../', import.meta.url);
const url = (p) => new URL(p, SITE).href;
let BASE = 'assets/audio/';           // test hook: audio.setBase('js/engine/placeholder/audio/')
const aurl = (p) => url(BASE + p);
async function getJSON(u) {
  try { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) return null; return await r.json(); } catch (_) { return null; }
}
const VIRTUAL_BPM = 90;
const DUCK_MUSIC = 0.4;   // -8 dB
const DUCK_AMB = 0.5;

// debug-only synth stand-ins by sfx name (?synth=1; opts are passed through)
const SYNTH = {
  dice_rattle: (o) => synth.rattle(o.intensity ?? 0.5),
  dice_hit_cardboard: (o) => synth.hit('cardboard', o.v ?? 6),
  dice_hit_concrete: (o) => synth.hit('concrete', o.v ?? 6),
  dice_hit_dice: (o) => synth.hit('dice', o.v ?? 6),
  dice_hit_wall: (o) => synth.hit('wall', o.v ?? 6),
  throw: () => synth.throw(), bill_whoosh: () => synth.whoosh(), pot_sweep: () => synth.sweep(), pop: () => synth.pop(),
  whistle: () => synth.whistle(), keys_jingle: () => synth.keys(), broom_swish: () => synth.broom(), glitch: () => synth.glitch(),
  smoke_puff: () => synth.smoke(), cash_rain: () => synth.rain(), chomp: () => synth.chomp(), fan_snap: () => synth.fan(),
  wind_gust: () => synth.wind(), pigeon: () => synth.pigeon(), ball_bounce: (o) => synth.ball(o.v ?? 8),
  hydraulics: () => synth.hydraulics(), splash: () => synth.splash(false), cannonball: () => synth.cannonball(),
  train_rumble: (o) => synth.train(o.dur ?? 2.4), footstep: () => synth.footstep(), bus_rumble: (o) => synth.bus(o.dur ?? 2.6),
  camera_flash: () => synth.shutter(), stamp: () => synth.stamp(), jinx: () => synth.jinx(), zap: () => synth.zap(),
  blessed: () => synth.blessed(), heat_fire: () => synth.fire(),
  crowd_cheer: (o) => synth.cheer(o.n ?? 4), crowd_boo: (o) => synth.boo(o.n ?? 4), crowd_ooh: (o) => synth.ooh(o.n ?? 4), crowd_laugh: (o) => synth.laugh(o.n ?? 4),
  beat_tick: (o) => synth.tick(!!o.accent), on_beat: () => synth.onBeat(), poof: () => synth.poof(), blow: () => synth.blow(),
  rumble: (o) => synth.rumble(o.dur ?? 0.5),
};

// engine name -> manifest names (first that exists wins; a function picks by opts).
// gap: a file of this name plays at most every `gap` ms (extra calls inside the gap are dropped).
const ALIAS = {
  // dice: every physics contact plays its own short custom one-shot (cardboard / concrete / dice-on-dice);
  // gap only stops identical flams when several contacts land in the same few ms
  dice_hit_cardboard: { names: ['dice_tap_cardboard', 'dice_cardboard_1'], gap: 22, vol: 0.9 },
  dice_hit_concrete: { names: ['dice_tap_concrete', 'dice_concrete'], gap: 22, vol: 0.85 },
  dice_hit_wall: { names: ['dice_tap_concrete', 'dice_concrete'], gap: 30, vol: 0.6 },
  dice_hit_dice: { names: ['dice_clack'], gap: 22, vol: 0.75 },
  dice_rattle: { names: ['dice_rattle_short', 'dice_shake'], gap: 60, vol: 0.9 },
  throw: { names: ['dice_throw', 'bill_whoosh'] },
  broom_swish: { names: ['broom_swipe'] },
  cash_rain: { names: ['money_rain'] },
  chomp: { names: ['chip_crunch'] },
  pigeon: { names: ['pigeon_flap'] },
  ball_bounce: { names: ['basketball_bounce'], gap: 350 },
  bus_rumble: { names: ['bus_pass'] },
  stamp: { names: ['stamp_slam'] },
  heat_fire: { names: ['fire_whoosh'], gap: 250 },
  crowd_ooh: { names: ['crowd_ohh'], crowd: true },
  crowd_boo: { names: ['crowd_groan'], crowd: true },
  crowd_cheer: { names: ['crowd_cheer'], crowd: true },
  crowd_laugh: { names: ['crowd_laugh'], crowd: true },
  crowd_groan: { names: ['crowd_groan'], crowd: true },
  crowd_ohh: { names: ['crowd_ohh'], crowd: true },
  smoke_puff: { names: ['grill_sizzle'] },
  dog: { names: ['dog_bark_run'] },
  icecream: { names: ['ice_cream_truck'] },
  photo: { names: ['camera_flash'] },
  money: { names: ['cash_count'] },
  beat_tick: { names: ['beat_tick'], vol: 0.7 },
  pop: { names: ['pop'], gap: 400, vol: 0.6 },
  // HUD / menu sounds (game/uisfx.js)
  ui_tap: { names: ['ui_tap'], gap: 40, vol: 0.35 },
  ui_bubble: { names: ['ui_bubble'], gap: 60, vol: 0.45 },
  ui_point: { names: ['ui_point'], vol: 0.55 },
  ui_ching: { names: ['ui_ching', 'cash_count'], gap: 120, vol: 0.6 },
  ui_fanfare: { names: ['ui_fanfare'], vol: 0.85 },
  ui_sad: { names: ['ui_sad'], vol: 0.8 },
  ui_whoosh: { names: ['ui_whoosh', 'bill_whoosh'], gap: 80, vol: 0.45 },
};
// Every sound in the game is a custom recorded file. The old WebAudio synth stand-ins only play
// when the page is opened with ?synth=1 (debugging without the audio files).
const SYNTH_OK = typeof location !== 'undefined' && /[?&]synth=1\b/.test(location.search);

const normCaption = (s) => String(s || '').replace(/\[[^\]]*\]/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
// mood of a music.json entry (see header)
function moodOf(d) {
  if (/^sting/i.test(d.id)) return 'sting';
  const m = d.mood && d.mood !== d.id ? String(d.mood) : String(d.id).replace(/^lofi_/i, '').replace(/[_-]?\d+$/, '');
  return m.toLowerCase();
}
const MOOD_FALLBACK = { lights: ['sunset', 'day'], sunset: ['lights', 'day'], tension: ['sunset', 'day'], day: ['sunset', 'lights'], chill: ['day'] };
// pot size ($) -> mood: small pots day, mid pots sunset/lights, big pots tension
export function moodForPot(pot) { return pot >= 50 ? 'tension' : pot >= 25 ? 'sunset' : 'day'; }

function createAudio() {
  const listeners = new Set();
  const st = {
    inited: false, initP: null,
    musicDefs: [], musicById: {},
    sfxMap: {},            // name -> [url]
    ambMap: {},            // level -> url
    voiceIdx: {}, voiceNorm: {},
    buffers: new Map(),    // url -> Promise<AudioBuffer|null>
    ready: new Map(),      // url -> decoded AudioBuffer
    norm: new Map(),       // url -> gain that brings the file's peak to ~-4 dBFS (sfx only)
    lastFile: {},          // sfx name -> performance.now() of the last *file* play
    plays: [],             // recent sfx plays (tests): {name, how, src, rate, vol, t}
    cur: null, prev: null, // music tracks {def, src, gain, t0, ls, le, period, offset, startOff}
    mood: null, wantMusic: false, loopsOnTrack: 0,
    amb: null, ambLevel: null, wantAmb: null,
    voices: [],            // {src, gain, t, ended}
    volume: 1, muted: false,
    lastBeatIdx: null, lastPhase: 0,
    unlocked: false,
  };

  function A() { return getAudio(); }

  function loadBuffer(u) {
    if (st.buffers.has(u)) return st.buffers.get(u);
    const a = A();
    const p = (async () => {
      if (!a) return null;
      try {
        const r = await fetch(u);
        if (!r.ok) return null;
        const ab = await r.arrayBuffer();
        return await new Promise((res) => a.ctx.decodeAudioData(ab, res, () => res(null)));
      } catch (_) { return null; }
    })();
    st.buffers.set(u, p);
    p.then((b) => { if (b) st.ready.set(u, b); });
    // keep memory bounded: forget the oldest decoded voice clips (never sfx / music)
    if (st.buffers.size > 160) {
      for (const k of st.buffers.keys()) if (/\/voice\//.test(k)) { st.buffers.delete(k); st.ready.delete(k); break; }
    }
    return p;
  }
  // sfx: decode + measure the peak once so quiet files (rumbles, sizzles) come up to a usable level
  function loadSfx(u) {
    const p = loadBuffer(u);
    p.then((b) => {
      if (!b || st.norm.has(u)) return;
      let pk = 0;
      for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i += 3) { const x = Math.abs(d[i]); if (x > pk) pk = x; } }
      st.norm.set(u, pk > 1e-4 ? Math.min(8, 0.63 / pk) : 1);
    });
    return p;
  }
  const fileUrl = (f, dir) => (/^(https?:|\/|assets\/|js\/)/.test(f) ? url(f) : aurl(dir + f));

  function init() {
    if (st.initP) return st.initP;
    st.initP = (async () => {
      const [music, sfxList, voice, amb] = await Promise.all([
        getJSON(aurl('music/music.json')),
        getJSON(aurl('sfx/sfx.json')),
        getJSON(aurl('voice/index.json')),
        getJSON(aurl('ambience/ambience.json')),
      ]);
      if (Array.isArray(music)) {
        st.musicDefs = music.filter((d) => d && d.id).map((d) => ({ ...d, mood: moodOf(d), url: fileUrl(d.file || d.src || `${d.id}.mp3`, 'music/') }));
        for (const d of st.musicDefs) st.musicById[d.id] = d;
      }
      const addSfx = (name, src) => {
        if (!name) return;
        const u = src ? fileUrl(src, 'sfx/') : aurl(`sfx/${name}.mp3`);
        const list = st.sfxMap[name] = st.sfxMap[name] || [];
        if (!list.includes(u)) list.push(u);
      };
      const isFile = (s) => typeof s === 'string' && /\.(mp3|ogg|wav|m4a|webm)$/i.test(s);
      if (Array.isArray(sfxList)) {
        for (const e of sfxList) {
          if (typeof e === 'string') { const n = e.replace(/^.*\//, '').replace(/\.(mp3|ogg|wav|m4a)$/i, ''); addSfx(n, isFile(e) ? e : null); const b = n.replace(/[_-]\d+$/, ''); if (b !== n) addSfx(b, isFile(e) ? e : `${n}.mp3`); }
          else if (e) addSfx(e.name || e.id, e.src || e.file);
        }
      } else if (sfxList && typeof sfxList === 'object') {
        for (const [k, v] of Object.entries(sfxList)) {
          if (Array.isArray(v)) { for (const f of v) addSfx(k, typeof f === 'string' ? f : f && (f.src || f.file)); }
          else addSfx(k, typeof v === 'string' ? v : v && (v.src || v.file));
        }
      }
      if (amb && typeof amb === 'object' && !Array.isArray(amb)) for (const [lv, f] of Object.entries(amb)) if (typeof f === 'string') st.ambMap[lv] = fileUrl(f, 'ambience/');
      if (voice && typeof voice === 'object') {
        st.voiceIdx = voice;
        for (const [ch, m] of Object.entries(voice)) {
          if (!m || typeof m !== 'object') continue;
          const n = st.voiceNorm[ch] = {};
          for (const [cap, src] of Object.entries(m)) n[normCaption(cap)] = src;
        }
      }
      st.inited = true;
      // sfx files are small: decode them up front so the first play is instant
      for (const list of Object.values(st.sfxMap)) for (const u of list) loadSfx(u);
      return true;
    })();
    return st.initP;
  }

  // ---- unlock / visibility ---------------------------------------------------------------
  function unlock() {
    const a = A();
    if (!a) return Promise.resolve(false);
    return resumeAudio().then((okk) => {
      if (okk && !st.unlocked) {
        st.unlocked = true;
        if (st.wantMusic && !st.cur) playMood(st.mood);
        if (st.wantAmb && !st.amb) ambience(st.wantAmb);
      }
      return okk;
    });
  }
  if (typeof document !== 'undefined') {
    const once = () => { unlock(); };
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, once, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      const a = A(); if (!a) return;
      if (document.hidden) a.ctx.suspend().catch(() => {});
      else if (st.unlocked) a.ctx.resume().catch(() => {});
    });
  }

  // ---- volume -----------------------------------------------------------------------------
  function applyMaster() {
    const a = A(); if (!a) return;
    const v = st.muted ? 0 : st.volume;
    a.bus.master.gain.setTargetAtTime(v, a.ctx.currentTime, 0.03);
  }

  // ---- music ------------------------------------------------------------------------------
  function trackPos(tr, ctxT) {
    let p = ctxT - tr.t0 + tr.startOff;
    if (p < 0) return p;
    if (p > tr.le && tr.le > tr.ls) p = tr.ls + ((p - tr.ls) % (tr.le - tr.ls));
    return p;
  }
  function heardCtxTime(perfMs) {
    const a = A(); if (!a) return 0;
    const pm = perfMs ?? performance.now();
    if (a.ctx.getOutputTimestamp) {
      const ts = a.ctx.getOutputTimestamp();
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (pm - ts.performanceTime) / 1000;
    }
    return a.ctx.currentTime - (a.ctx.outputLatency || a.ctx.baseLatency || 0) + (pm - performance.now()) / 1000;
  }
  function beatTrack() {
    // the track whose beat we follow: the incoming one once it is dominant
    return st.cur && audioRunning() ? st.cur : null;
  }
  function beatAt(perfMs) {
    const tr = beatTrack();
    if (tr && tr.period) {
      const pos = trackPos(tr, heardCtxTime(perfMs));
      const b = (pos - tr.offset) / tr.period;
      return { bpm: 60 / tr.period, period: tr.period, beats: b, hasMusic: true, id: tr.def.id };
    }
    const period = 60 / VIRTUAL_BPM;
    const b = (perfMs ?? performance.now()) / 1000 / period;
    return { bpm: VIRTUAL_BPM, period, beats: b, hasMusic: false, id: null };
  }

  async function startTrack(def, fade = 2.5) {
    const a = A(); if (!a || !def) return false;
    st.pending = def;
    const buf = await loadBuffer(def.url);
    if (!buf) return false;
    if (st.cur && st.cur.def === def) return true;
    if (st.pending !== def) return false; // a newer mood change won the race
    if (!st.wantMusic) return false;
    const ctx = a.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const ls = Math.max(0, def.loop_start_s ?? 0), le = def.loop_end_s && def.loop_end_s > ls ? Math.min(def.loop_end_s, buf.duration) : buf.duration;
    src.loopStart = ls; src.loopEnd = le;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(a.bus.musicDuck);
    const period = def.bpm ? 60 / def.bpm : 0;
    const offset = def.beat_offset_s || 0;
    let t = ctx.currentTime + 0.06, startOff = 0;
    const old = st.cur;
    if (old) {
      // land the new track's first downbeat on the old track's next beat
      if (old.period && period) {
        const pos = trackPos(old, t);
        const nb = Math.ceil((pos - old.offset) / old.period);
        t += Math.max(0, (old.offset + nb * old.period) - pos);
        startOff = offset;
      }
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(old.gain.gain.value, t);
      old.gain.gain.linearRampToValueAtTime(0, t + fade);
      try { old.src.stop(t + fade + 0.1); } catch (_) {}
      st.prev = old;
    }
    src.start(t, startOff);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + (old ? fade : 0.8));
    st.cur = { def, src, gain: g, t0: t, ls, le, period, offset, startOff, dur: buf.duration, loops: 0 };
    st.loopsOnTrack = 0;
    return true;
  }

  function tracksFor(mood) { return st.musicDefs.filter((d) => d.mood === mood && d.mood !== 'sting'); }
  // tracks for a mood, else its fallbacks, else any non-sting track
  function pickList(mood) {
    for (const m of [mood, ...(MOOD_FALLBACK[mood] || [])]) { const l = m ? tracksFor(m) : []; if (l.length) return l; }
    return st.musicDefs.filter((d) => d.mood !== 'sting');
  }
  async function playMood(mood, fade) {
    await init();
    st.wantMusic = true;
    if (mood) st.mood = mood;
    if (!audioRunning()) return false;
    const list = pickList(st.mood);
    if (!list.length) return false;
    if (st.cur && list.includes(st.cur.def)) return true;
    const def = list[Math.floor(Math.random() * list.length)];
    return startTrack(def, fade);
  }

  // ---- ambience ---------------------------------------------------------------------------
  async function ambience(level) {
    const a = A();
    st.wantAmb = level || null;
    if (!a) return false;
    if (st.amb && (!level || st.amb.level !== level)) {
      const o = st.amb; st.amb = null;
      o.gain.gain.setTargetAtTime(0, a.ctx.currentTime, 0.4);
      try { o.src.stop(a.ctx.currentTime + 2); } catch (_) {}
    }
    if (!level || !audioRunning()) return false;
    if (st.amb) return true;
    await init();
    const buf = await loadBuffer(st.ambMap[level] || aurl(`ambience/${level}.mp3`));
    if (!buf || st.wantAmb !== level || st.amb) return false;
    const src = a.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = a.ctx.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(a.bus.ambDuck);
    src.start();
    g.gain.setTargetAtTime(1, a.ctx.currentTime, 0.8);
    st.amb = { src, gain: g, level };
    return true;
  }

  // ---- sfx ------------------------------------------------------------------------------
  const lastPlay = {};
  function playBuffer(buf, { vol = 1, rate = 1, detune = 0, when = 0 } = {}) {
    const a = A();
    const s = a.ctx.createBufferSource(); s.buffer = buf;
    s.playbackRate.value = rate; if (detune) s.detune.value = detune;
    const g = a.ctx.createGain(); g.gain.value = vol;
    s.connect(g); g.connect(a.bus.sfx);
    s.start(a.ctx.currentTime + when);
    return s;
  }
  // manifest url list for an engine / manifest sfx name
  function filesFor(name, opts) {
    const al = ALIAS[name];
    const names = al ? (typeof al.names === 'function' ? al.names(opts) : al.names) : [];
    for (const n of [...names, name]) { const l = st.sfxMap[n]; if (l && l.length) return { list: l, key: n }; }
    return null;
  }
  const lastVariant = {};
  // play a named sfx: a decoded file variant if present (random variant, slight pitch/volume
  // variation, never the same variant twice in a row), otherwise the synth fallback.
  // opts: {vol, rate, jitter (pitch ±), volJitter, v (impact speed), intensity, n (crowd size),
  // dur, minGapMs, when}. Returns 'file' | 'synth' | false.
  function sfx(name, opts = {}) {
    const now = performance.now();
    if (opts.minGapMs && lastPlay[name] && now - lastPlay[name] < opts.minGapMs) return false;
    lastPlay[name] = now;
    if (!audioRunning()) return false;
    const al = ALIAS[name] || {};
    const f = filesFor(name, opts);
    let how = false;
    const gapOk = !al.gap || !st.lastFile[name] || now - st.lastFile[name] >= al.gap;
    if (f && gapOk) {
      const ready = f.list.filter((u) => st.ready.has(u));
      if (ready.length) {
        let pick = ready.length > 1 ? ready.filter((u) => u !== lastVariant[f.key]) : ready;
        const u = pick[Math.floor(Math.random() * pick.length)];
        lastVariant[f.key] = u;
        const buf = st.ready.get(u);
        const rate = opts.rate ?? (1 + (Math.random() - 0.5) * 2 * (opts.jitter ?? 0.045));
        let vol = (opts.vol ?? 1) * (al.vol ?? 1) * (st.norm.get(u) || 1) * (1 + (Math.random() - 0.5) * 2 * (opts.volJitter ?? 0.1));
        if (name.startsWith('dice_hit')) vol *= 0.35 + 0.65 * Math.min(1, (opts.v ?? 8) / 14);
        if (name === 'dice_rattle') vol *= 0.45 + 0.55 * Math.min(1, opts.intensity ?? 0.6);
        if (name === 'beat_tick' && opts.accent) vol *= 1.6;
        if (al.crowd || name.startsWith('crowd_')) {
          // crowd sfx scale with the number of partygoers: louder, and a second layer for big crowds
          const n = Math.max(1, opts.n ?? 4);
          vol *= Math.min(1.25, 0.45 + 0.12 * n);
          if (n >= 5 && ready.length > 1) {
            const u2 = ready.find((x) => x !== u) || u;
            playBuffer(st.ready.get(u2), { vol: vol * 0.55 * (st.norm.get(u2) || 1) / (st.norm.get(u) || 1), rate: rate * (0.93 + Math.random() * 0.04), when: 0.06 + Math.random() * 0.12 });
          }
        }
        playBuffer(buf, { vol, rate, when: opts.when || 0 });
        st.lastFile[name] = now;
        how = 'file';
      } else for (const u of f.list) loadSfx(u);
    }
    if (!how && SYNTH_OK && !f) {
      const fn = SYNTH[name];
      if (fn) { try { fn(opts); } catch (_) {} how = 'synth'; }
    }
    if (how) { st.plays.push({ name, how, t: now }); if (st.plays.length > 40) st.plays.shift(); }
    return how;
  }

  // ---- voice ------------------------------------------------------------------------------
  function voiceSrc(char, caption) {
    const m = st.voiceIdx[char];
    if (m && m[caption]) return m[caption];
    const n = st.voiceNorm[char];
    if (n) return n[normCaption(caption)] || null;
    return null;
  }
  function duck(on) {
    const a = A(); if (!a) return;
    const t = a.ctx.currentTime;
    a.bus.musicDuck.gain.setTargetAtTime(on ? DUCK_MUSIC : 1, t, on ? 0.06 : 0.25);
    a.bus.ambDuck.gain.setTargetAtTime(on ? DUCK_AMB : 1, t, on ? 0.06 : 0.25);
  }
  async function say(char, caption, { volume = 1, whisper = false } = {}) {
    const none = { played: false, duration: 0, ended: Promise.resolve() };
    await init();
    const src = voiceSrc(char, caption);
    const a = A();
    if (!src || !a || !audioRunning()) return none;
    const buf = await loadBuffer(url(src));
    if (!buf) return none;
    // max 2 voices: fade out the oldest
    while (st.voices.length >= 2) {
      const o = st.voices.shift();
      o.gain.gain.setTargetAtTime(0, a.ctx.currentTime, 0.03);
      try { o.src.stop(a.ctx.currentTime + 0.15); } catch (_) {}
    }
    const s = a.ctx.createBufferSource(); s.buffer = buf;
    const g = a.ctx.createGain(); g.gain.value = volume * (whisper ? 0.45 : 1);
    if (whisper) {
      const hp = a.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 650;
      s.connect(hp); hp.connect(g);
    } else s.connect(g);
    g.connect(a.bus.voice);
    let resolveEnd; const ended = new Promise((r) => { resolveEnd = r; });
    const v = { src: s, gain: g, ended };
    st.voices.push(v);
    duck(true);
    s.onended = () => {
      const i = st.voices.indexOf(v); if (i >= 0) st.voices.splice(i, 1);
      if (!st.voices.length) duck(false);
      resolveEnd();
    };
    s.start();
    return { played: true, duration: buf.duration, ended };
  }

  // ---- per-frame: beat events + track rotation --------------------------------------------
  function tick() {
    const b = beatAt();
    const idx = Math.floor(b.beats);
    if (st.lastBeatIdx !== null && idx !== st.lastBeatIdx && listeners.size) {
      const ev = { index: idx, bpm: b.bpm, hasMusic: b.hasMusic };
      for (const fn of listeners) { try { fn(ev); } catch (e) { console.error(e); } }
    }
    st.lastBeatIdx = idx;
    // rotate between tracks of the same mood every ~2 loops
    const tr = st.cur, a = A();
    if (tr && a && audioRunning()) {
      const el = a.ctx.currentTime - tr.t0 + tr.startOff;
      const loopLen = tr.le - tr.ls;
      const loops = loopLen > 1 ? Math.floor(Math.max(0, el - tr.ls) / loopLen) : 0;
      if (loops >= 2 && !tr.rotating) {
        const others = tracksFor(st.mood || tr.def.mood).filter((d) => d !== tr.def);
        if (others.length) { tr.rotating = true; startTrack(others[Math.floor(Math.random() * others.length)], 3); }
      }
    }
  }

  const api = {
    init,
    unlock,
    setBase(b) { if (!st.initP) BASE = b.endsWith('/') ? b : b + '/'; },
    get unlocked() { return st.unlocked && audioRunning(); },
    get ready() { return init(); },
    // master volume 0..1 and mute
    setVolume(v) { st.volume = Math.max(0, Math.min(1, +v || 0)); applyMaster(); },
    get volume() { return st.volume; },
    setMuted(m) { st.muted = !!m; applyMaster(); },
    get muted() { return st.muted; },
    // bus volumes: 'music' | 'ambience' | 'sfx' | 'voice'
    setBusVolume(name, v) { const a = A(); if (a && a.bus[name]) a.bus[name].gain.setTargetAtTime(Math.max(0, Math.min(1.5, v)), a.ctx.currentTime, 0.05); },
    // music: setMood('day'|'tension'|'sunset'|…) crossfades to a track of that mood (starts music)
    setMood(mood, { fade = 2.5 } = {}) { return playMood(mood, fade); },
    get mood() { return st.mood; },
    // pot-driven mood: day (< $25) -> sunset ($25+) -> tension ($50+); no-op if the mood is unchanged
    setPot(pot, { fade = 3 } = {}) { const m = moodForPot(+pot || 0); return st.mood === m && st.cur ? Promise.resolve(true) : playMood(m, fade); },
    moodForPot,
    get moods() { return [...new Set(st.musicDefs.map((d) => d.mood).filter((m) => m !== 'sting'))]; },
    get track() { return st.cur ? st.cur.def.id : null; },
    playMusic(idOrMood, { fade = 2.5 } = {}) {
      st.wantMusic = true;
      return init().then(() => (st.musicById[idOrMood] && audioRunning() ? startTrack(st.musicById[idOrMood], fade) : playMood(idOrMood, fade)));
    },
    stopMusic({ fade = 1.5 } = {}) {
      st.wantMusic = false;
      const a = A(); const tr = st.cur; st.cur = null;
      if (tr && a) { tr.gain.gain.setTargetAtTime(0, a.ctx.currentTime, fade / 4); try { tr.src.stop(a.ctx.currentTime + fade + 0.2); } catch (_) {} }
    },
    // one-shot stinger over the (ducked) music: 'win' | 'broke' (music id sting_{name})
    async sting(name) {
      await init();
      const a = A(); if (!a || !audioRunning()) return false;
      const def = st.musicById['sting_' + name] || st.musicById[name];
      const buf = def ? await loadBuffer(def.url) : null;
      if (!buf) return false;
      const s = a.ctx.createBufferSource(); s.buffer = buf; s.connect(a.bus.music);
      const t = a.ctx.currentTime;
      a.bus.musicDuck.gain.setTargetAtTime(0.25, t, 0.05);
      s.onended = () => { if (!st.voices.length) a.bus.musicDuck.gain.setTargetAtTime(1, a.ctx.currentTime, 0.4); };
      s.start(t);
      return true;
    },
    // per-level ambience loop (assets/audio/ambience/{level}.mp3); null stops it
    ambience,
    // sfx by name (file if present else synth). opts: {vol, rate, jitter, v, intensity, n, dur, minGapMs}
    sfx,
    has(kind, name) {
      if (kind === 'sfx') return !!filesFor(name, {});
      if (kind === 'music') return !!st.musicById[name];
      if (kind === 'voice') { const [c, cap] = Array.isArray(name) ? name : [null, name]; return !!voiceSrc(c, cap); }
      return false;
    },
    // voice: plays the mapped clip for exactly this caption. Resolves when playback STARTS:
    // {played, duration, ended: Promise}. Ducks music −8 dB while any voice plays; max 2 at once.
    say,
    hasVoice(char, caption) { return !!voiceSrc(char, caption); },
    // decode a line ahead of time (e.g. while the bubble animates in) so say() starts instantly
    async prefetch(char, caption) { await init(); const s = voiceSrc(char, caption); if (!s || !A()) return false; return !!(await loadBuffer(url(s))); },
    stopVoices() {
      const a = A(); if (!a) return;
      for (const v of st.voices.splice(0)) { try { v.src.stop(); } catch (_) {} }
      duck(false);
    },
    // beat clock (what the player hears now). phase 0..1 (0 = on the beat).
    get beat() {
      const b = beatAt();
      const phase = b.beats - Math.floor(b.beats);
      return { bpm: b.bpm, period: b.period, phase, index: Math.floor(b.beats), nextBeatIn: (1 - phase) * b.period, hasMusic: b.hasMusic, track: b.id };
    },
    // signed seconds from the nearest beat at a performance.now() timestamp (e.g. an event's timeStamp)
    beatOffset(perfMs) {
      const b = beatAt(perfMs);
      const f = b.beats - Math.round(b.beats);
      return f * b.period;
    },
    onBeat(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    tick,
    // internals for tests
    _state: st,
  };
  return api;
}

export const audio = createAudio();
export default audio;
