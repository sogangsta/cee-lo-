// Sound: WebAudio buses (sfx / voice / music / ambience), sample files with synthesized fallbacks.
// Sample files are optional: audio/sfx/<name>.mp3, audio/amb/<mood>.mp3, assets/voice/<key>.mp3, assets/music/<id>.mp3
// (names listed in data/audio.js). Anything missing is synthesized or skipped silently.
import { SFX_FILES, SURFACE } from './data/audio.js';
import { exists } from './assets.js';

let ctx = null, master, bus = {};
const vols = { master: 0.9, sfx: 0.9, voice: 1, music: 0.5, amb: 0.6 };
const buffers = new Map(); // url -> Promise<AudioBuffer|null>
let noiseBuf = null;
let ambNodes = null, musicEl = null, musicNode = null, radioFilter = null;
let duckCount = 0;

export function audioReady() { return !!ctx && ctx.state === 'running'; }

// Must be called from a user gesture at least once.
export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain(); master.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      comp.connect(master);
      for (const k of ['sfx', 'voice', 'music', 'amb']) { bus[k] = ctx.createGain(); bus[k].connect(comp); }
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      applyVolumes();
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (_) {}
}

export function setVolumes(v) { Object.assign(vols, v); applyVolumes(); }
function applyVolumes() {
  if (!ctx) return;
  master.gain.value = vols.master;
  bus.sfx.gain.value = vols.sfx;
  bus.voice.gain.value = vols.voice * 1.2;
  bus.music.gain.value = vols.music * (duckCount ? 0.35 : 1);
  bus.amb.gain.value = vols.amb * (duckCount ? 0.5 : 1);
  if (musicEl && !musicNode) musicEl.volume = Math.min(1, vols.music * vols.master * (duckCount ? 0.35 : 1));
}

function loadBuffer(url) {
  if (!ctx) return Promise.resolve(null);
  if (buffers.has(url)) return buffers.get(url);
  if (!exists(url)) { const n = Promise.resolve(null); buffers.set(url, n); return n; }
  const p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((ab) => (ab ? new Promise((res) => ctx.decodeAudioData(ab, res, () => res(null))) : null))
    .catch(() => null);
  buffers.set(url, p);
  return p;
}
export function prefetchAudio(urls) { urls.forEach((u) => loadBuffer(u)); }

function playBuffer(buf, { gain = 1, rate = 1, dest = 'sfx', pan = 0 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = gain;
  let node = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  s.connect(g); node.connect(bus[dest]);
  s.start();
  return s;
}

// ---------------- synth building blocks ----------------
function noise(t, dur, { type = 'bandpass', f = 2000, q = 1, gain = 0.5, attack = 0.001, dest = 'sfx', f2 = null, pan = 0 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
  s.connect(fl); fl.connect(g); out.connect(bus[dest]);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
function tone(t, dur, { f = 440, f2 = null, type = 'sine', gain = 0.3, attack = 0.005, dest = 'sfx' } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus[dest]); o.start(t); o.stop(t + dur + 0.05);
}

const SYNTH = {
  // dice on asphalt / concrete
  ground(v) {
    const t = ctx.currentTime, a = Math.min(1, v / 14);
    noise(t, 0.05 + a * 0.05, { f: 2400 + Math.random() * 1600, q: 1.4, gain: 0.25 + a * 0.6 });
    tone(t, 0.06, { f: 180 + Math.random() * 60, f2: 90, gain: 0.15 + a * 0.3 });
    noise(t + 0.004, 0.12, { type: 'highpass', f: 5000, gain: 0.05 + a * 0.12 }); // grit
  },
  dice(v) {
    const t = ctx.currentTime, a = Math.min(1, v / 12);
    noise(t, 0.035, { f: 4200 + Math.random() * 1800, q: 6, gain: 0.3 + a * 0.5 });
    tone(t, 0.04, { f: 2300 + Math.random() * 900, type: 'triangle', gain: 0.08 + a * 0.12 });
  },
  wall(v) {
    const t = ctx.currentTime, a = Math.min(1, v / 14);
    tone(t, 0.09, { f: 120, f2: 70, gain: 0.25 + a * 0.4 });
    noise(t, 0.06, { type: 'lowpass', f: 900, gain: 0.2 + a * 0.3 });
  },
  rattle(i = 0.5) { // dice clacking in a fist
    const t = ctx.currentTime;
    for (let k = 0; k < 3; k++) noise(t + k * 0.018 + Math.random() * 0.012, 0.03, { f: 3000 + Math.random() * 2500, q: 5, gain: 0.12 + i * 0.25 });
    noise(t, 0.05, { type: 'lowpass', f: 600, gain: 0.05 + i * 0.08 }); // skin
  },
  blow() { const t = ctx.currentTime; noise(t, 0.5, { type: 'lowpass', f: 1200, f2: 400, gain: 0.25, attack: 0.08 }); },
  cash() {
    const t = ctx.currentTime;
    for (let k = 0; k < 6; k++) noise(t + k * 0.045, 0.08, { f: 3500 + Math.random() * 2000, q: 0.8, gain: 0.12 });
  },
  chips() { const t = ctx.currentTime; for (let k = 0; k < 4; k++) noise(t + k * 0.03, 0.04, { f: 6000, q: 3, gain: 0.1 }); },
  stamp() {
    const t = ctx.currentTime;
    tone(t, 0.18, { f: 95, f2: 45, gain: 0.7 });
    noise(t, 0.1, { type: 'lowpass', f: 1400, gain: 0.5 });
  },
  tick() { const t = ctx.currentTime; tone(t, 0.03, { f: 1800, type: 'square', gain: 0.05 }); },
  pager() { // 90s pager chirp
    const t = ctx.currentTime;
    for (let k = 0; k < 3; k++) { tone(t + k * 0.16, 0.07, { f: 3100, type: 'square', gain: 0.06 }); tone(t + k * 0.16 + 0.08, 0.06, { f: 2600, type: 'square', gain: 0.05 }); }
  },
  siren() {
    const t = ctx.currentTime;
    for (let k = 0; k < 2; k++) tone(t + k * 0.9, 0.85, { f: 650, f2: 1250, type: 'sawtooth', gain: 0.025 });
    noise(t, 2, { type: 'lowpass', f: 300, gain: 0.04, attack: 0.5 });
  },
  win() { const t = ctx.currentTime; [523, 659, 784].forEach((f, i) => tone(t + i * 0.07, 0.4, { f, type: 'triangle', gain: 0.08 })); },
  lose() { const t = ctx.currentTime; tone(t, 0.6, { f: 220, f2: 110, type: 'sawtooth', gain: 0.05 }); },
  whoosh() { const t = ctx.currentTime; noise(t, 0.35, { f: 400, f2: 2400, q: 1, gain: 0.2, attack: 0.1 }); },
  scuffle() { const t = ctx.currentTime; for (let k = 0; k < 4; k++) { tone(t + k * 0.12, 0.08, { f: 90, f2: 50, gain: 0.4 }); noise(t + k * 0.12, 0.1, { type: 'lowpass', f: 1500, gain: 0.3 }); } },
  carhorn() { const t = ctx.currentTime; tone(t, 0.4, { f: 392, type: 'square', gain: 0.04 }); tone(t, 0.4, { f: 494, type: 'square', gain: 0.03 }); },
};

// Play a named effect: sample file if present (decoded), else synth.
export function sfx(name, v = 8, opts = {}) {
  if (!ctx || ctx.state !== 'running') return;
  const files = (SFX_FILES[name] || []).filter(exists);
  if (files.length) {
    const url = files[Math.floor(Math.random() * files.length)];
    const p = buffers.get(url);
    if (!p) loadBuffer(url);
    p && p.then((b) => {
      if (b) playBuffer(b, { gain: opts.gain ?? Math.min(1, 0.3 + v / 14), rate: 0.92 + Math.random() * 0.16, pan: opts.pan || 0 });
      else SYNTH[name] && SYNTH[name](v);
    });
    if (p) return;
  }
  SYNTH[name] && SYNTH[name](v);
}

// ---------------- voice ----------------
// assets/voice/index.json (optional, written by the voice agent): ["deuce_talk_01", ...]. When present it is the
// source of truth for which keys exist (no 404 storms); when absent each key is tried on demand.
let voiceIndex; // undefined = not loaded, null = no index, Set = keys
const voiceIndexP = (!exists('assets/voice/index.json') ? Promise.resolve({ ok: false }) : fetch('assets/voice/index.json')).then((r) => (r.ok ? r.json() : null)).then((j) => {
  voiceIndex = Array.isArray(j) ? new Set(j) : (j && typeof j === 'object' ? new Set(Object.keys(j)) : null);
}).catch(() => { voiceIndex = null; });

async function voiceBuffer(key) {
  if (!ctx || !key) return null;
  await Promise.race([voiceIndexP, new Promise((r) => setTimeout(r, 800))]);
  if (voiceIndex && !voiceIndex.has(key)) return null;
  if (!exists(`assets/voice/${key}.mp3`)) return null;
  return Promise.race([loadBuffer(`assets/voice/${key}.mp3`), new Promise((r) => setTimeout(() => r(null), 1200))]);
}
export function prefetchVoices(keys) {
  voiceIndexP.then(() => { keys.filter((k) => (voiceIndex ? voiceIndex.has(k) : true) && exists(`assets/voice/${k}.mp3`)).slice(0, 80).forEach((k) => loadBuffer(`assets/voice/${k}.mp3`)); });
}
let currentVoice = null;
// Plays assets/voice/<key>.mp3. Returns null if there is no recording, else {done: Promise, stop()}.
export async function voice(key) {
  const b = await voiceBuffer(key);
  if (!b || ctx.state !== 'running') return null;
  if (currentVoice) currentVoice.stop();
  duck(true);
  const s = playBuffer(b, { dest: 'voice' });
  let ended = false;
  const h = {
    dur: b.duration,
    done: new Promise((res) => { s.onended = () => { if (!ended) { ended = true; duck(false); } if (currentVoice === h) currentVoice = null; res(); }; }),
    stop() { try { s.stop(); } catch (_) {} },
  };
  currentVoice = h;
  return h;
}
function duck(on) { duckCount = Math.max(0, duckCount + (on ? 1 : -1)); applyVolumes(); }

// ---------------- ambience ----------------
const MOODS = {
  street: { lp: 500, gain: 0.25, events: ['car', 'dog', 'heli'] }, neon: { lp: 650, gain: 0.25, events: ['car', 'buzz'] },
  chinatown: { lp: 700, gain: 0.22, events: ['car', 'kitchen'] }, garage: { lp: 380, gain: 0.3, events: ['buzz', 'drip'] },
  projects: { lp: 520, gain: 0.25, events: ['dog', 'car', 'heli'] }, laundry: { lp: 300, gain: 0.35, events: ['buzz'] },
  park: { lp: 600, gain: 0.2, events: ['car', 'dog'] }, river: { lp: 900, gain: 0.32, events: ['car', 'drip'] },
  barber: { lp: 420, gain: 0.25, events: ['buzz'] }, motel: { lp: 500, gain: 0.25, events: ['car', 'buzz'] },
  carwash: { lp: 1200, gain: 0.25, events: ['drip'] }, rooftop: { lp: 700, gain: 0.3, events: ['heli', 'car'] },
};
// The recorded dice-landing clip for this location's surface (once per throw).
let surface = 'asphalt';
export function setSurface(locId) { surface = SURFACE[locId] || 'asphalt'; }
export function landing(v = 8) {
  if (!ctx || ctx.state !== 'running') return;
  const files = [1, 2].map((n) => `assets/sfx/dice_${surface}_${n}.mp3`).filter(exists);
  if (!files.length) return;
  loadBuffer(files[Math.floor(Math.random() * files.length)]).then((b) => b && playBuffer(b, { gain: Math.min(0.9, 0.35 + v / 20), rate: 0.95 + Math.random() * 0.1 }));
}
export function prefetchSurface() { [1, 2].forEach((n) => loadBuffer(`assets/sfx/dice_${surface}_${n}.mp3`)); }

export function ambience(mood, { rain = false, loc = null } = {}) {
  if (!ctx) return;
  stopAmbience();
  const M = MOODS[mood] || MOODS.street;
  const nodes = { srcs: [], timer: null };
  const out = ctx.createGain(); out.gain.value = 0; out.connect(bus.amb);
  out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
  nodes.out = out;
  // try a recorded bed first, else a brown-noise city hum
  const bed = loc && exists(`assets/ambience/${loc}.mp3`) ? `assets/ambience/${loc}.mp3` : `audio/amb/${mood}.mp3`;
  loadBuffer(bed).then((b) => {
    if (nodes.dead) return;
    if (b) {
      const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
      const g = ctx.createGain(); g.gain.value = 0.8; s.connect(g); g.connect(out); s.start(); nodes.srcs.push(s);
    } else {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = M.lp;
      const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = M.lp * 0.6;
      const g = ctx.createGain(); g.gain.value = M.gain;
      s.connect(f); f.connect(f2); f2.connect(g); g.connect(out); s.start(); nodes.srcs.push(s);
    }
  });
  if (rain) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
    const g = ctx.createGain(); g.gain.value = 0.12;
    s.connect(f); f.connect(g); g.connect(out); s.start(); nodes.srcs.push(s);
  }
  const ev = () => {
    if (nodes.dead) return;
    const e = M.events[Math.floor(Math.random() * M.events.length)];
    const t = ctx.currentTime;
    if (e === 'car') noise(t, 3.5, { type: 'lowpass', f: 200, f2: 900, gain: 0.12, attack: 1.6, dest: 'amb', pan: Math.random() * 2 - 1 });
    if (e === 'heli') for (let k = 0; k < 30; k++) noise(t + k * 0.085, 0.06, { type: 'lowpass', f: 260, gain: 0.05 * Math.sin((k / 30) * Math.PI), dest: 'amb' });
    if (e === 'dog') for (let k = 0; k < 2; k++) tone(t + k * 0.35, 0.12, { f: 520, f2: 300, type: 'sawtooth', gain: 0.015, dest: 'amb' });
    if (e === 'buzz') tone(t, 1.5, { f: 120, type: 'sawtooth', gain: 0.012, attack: 0.2, dest: 'amb' });
    if (e === 'drip') tone(t, 0.08, { f: 1400, f2: 700, gain: 0.04, dest: 'amb' });
    if (e === 'kitchen') noise(t, 0.4, { f: 3000, q: 2, gain: 0.04, dest: 'amb' });
    nodes.timer = setTimeout(ev, 5000 + Math.random() * 12000);
  };
  nodes.timer = setTimeout(ev, 3000);
  ambNodes = nodes;
}
export function stopAmbience() {
  if (!ambNodes) return;
  const n = ambNodes; ambNodes = null; n.dead = true;
  clearTimeout(n.timer);
  try { n.out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8); } catch (_) {}
  setTimeout(() => n.srcs.forEach((s) => { try { s.stop(); } catch (_) {} }), 1000);
}

// ---------------- music (car radio) ----------------
export function music(id, { radio = true } = {}) {
  stopMusic();
  if (!id || !exists(`assets/music/${id}.mp3`)) return;
  const el = new Audio();
  el.crossOrigin = 'anonymous'; el.loop = true; el.preload = 'auto';
  el.src = `assets/music/${id}.mp3`;
  musicEl = el;
  try {
    if (ctx) {
      musicNode = ctx.createMediaElementSource(el);
      radioFilter = ctx.createBiquadFilter();
      radioFilter.type = radio ? 'bandpass' : 'allpass';
      radioFilter.frequency.value = 1400; radioFilter.Q.value = 0.6;
      musicNode.connect(radioFilter); radioFilter.connect(bus.music);
    }
  } catch (_) { musicNode = null; }
  applyVolumes();
  el.play().catch(() => {});
  el.onerror = () => { if (musicEl === el) stopMusic(); };
}
export function stopMusic() {
  if (musicEl) { try { musicEl.pause(); } catch (_) {} musicEl.removeAttribute('src'); }
  try { musicNode && musicNode.disconnect(); } catch (_) {}
  musicEl = null; musicNode = null;
}
export function setRadio(on) { if (radioFilter) radioFilter.type = on ? 'bandpass' : 'allpass'; }
