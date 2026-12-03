// Synthesised sound effects (WebAudio, no files). audio.js prefers files from
// assets/audio/sfx/ when they exist and falls back to these.
import { getAudio, resumeAudio } from './audioCtx.js';

let ctx = null, out = null, noiseBuf = null;
let muted = false;
let lastHit = 0;

function ensure() {
  if (ctx) return ctx;
  const a = getAudio();
  if (!a) return null;
  ctx = a.ctx; out = a.bus.sfx;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function noise(t, dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, f2 = null, offset = Math.random() * 0.4, loop = false } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  if (loop || dur > 1.0) { src.loop = true; }
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(out);
  if (src.loop) { src.start(t, offset); src.stop(t + dur + 0.05); } else src.start(t, offset, dur + 0.05);
  return { g, f };
}

function tone(t, dur, { freq = 440, f2 = null, type = 'sine', gain = 0.3, attack = 0.002, vib = 0, vibHz = 0 } = {}) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  if (vib) {
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = vibHz || 6; lg.gain.value = vib;
    l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out);
  o.start(t); o.stop(t + dur + 0.05);
}

// sustained swell: attack -> hold -> release (for rumbles / crowd)
function swell(t, dur, { type = 'lowpass', freq = 200, q = 0.7, gain = 0.4, attack = 0.3, release = 0.5, am = 0, amHz = 0 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.setValueAtTime(gain, t + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  if (am) {
    const m = ctx.createGain(); m.gain.value = 1 - am;
    const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = amHz || 7; lg.gain.value = am;
    l.connect(lg); lg.connect(m.gain); l.start(t); l.stop(t + dur + 0.05);
    f.connect(m); m.connect(g);
  } else f.connect(g);
  g.connect(out);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

const ok = () => !muted && ensure() && ctx.state === 'running';
const R = Math.random;

export const sfx = {
  // call from a user gesture to unlock audio
  unlock() { if (!ensure()) return; resumeAudio(); },
  setMuted(m) { muted = !!m; },
  get muted() { return muted; },

  // one burst of dice clacking inside a cupped fist (call on each shake peak)
  rattle(intensity = 0.5) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const n = 2 + Math.floor(R() * 2 + intensity * 2);
    for (let i = 0; i < n; i++) {
      const tt = t + i * (0.018 + R() * 0.03);
      noise(tt, 0.03, { freq: 2600 + R() * 2200, q: 3.5, gain: 0.18 + intensity * 0.25 });
      tone(tt, 0.025, { freq: 1300 + R() * 900, gain: 0.04 + intensity * 0.04, type: 'triangle' });
    }
    // hollow cupped-hand thump
    noise(t, 0.06, { type: 'lowpass', freq: 500, q: 0.8, gain: 0.12 + intensity * 0.15 });
  },

  // surface: 'cardboard' | 'concrete' | 'dice' | 'wall'; v = impact speed (die units/s)
  hit(surface, v = 4) {
    if (!ok()) return;
    const now = ctx.currentTime;
    if (now - lastHit < 0.025) return;
    lastHit = now;
    const k = Math.min(1, v / 14);
    const t = now;
    if (surface === 'cardboard') {
      noise(t, 0.09, { type: 'lowpass', freq: 700, q: 1.2, gain: 0.25 + k * 0.55 });
      tone(t, 0.11, { freq: 150, f2: 80, gain: 0.2 + k * 0.4 });
      noise(t, 0.025, { freq: 1800, q: 2, gain: 0.05 + k * 0.08 });
    } else if (surface === 'dice') {
      noise(t, 0.03, { freq: 3800, q: 5, gain: 0.15 + k * 0.4 });
      tone(t, 0.04, { freq: 2100 + R() * 600, gain: 0.05 + k * 0.1, type: 'triangle' });
    } else { // concrete / wall
      noise(t, 0.045, { type: 'highpass', freq: 1800, q: 0.7, gain: 0.2 + k * 0.55 });
      tone(t, 0.06, { freq: 1700 + R() * 500, gain: 0.06 + k * 0.14, type: 'triangle' });
      tone(t, 0.05, { freq: 700 + R() * 200, gain: 0.05 + k * 0.1 });
    }
  },

  throw() {
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.22, { freq: 500, f2: 1800, q: 1.2, gain: 0.25, attack: 0.03 });
  },

  whoosh() { // bill toss
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.32, { freq: 350, f2: 2400, q: 1.6, gain: 0.22, attack: 0.05 });
    noise(t + 0.3, 0.06, { type: 'highpass', freq: 3000, q: 0.7, gain: 0.08 }); // paper flap landing
  },

  sweep() { // pot swept to the winner
    if (!ok()) return;
    const t = ctx.currentTime;
    noise(t, 0.7, { freq: 2400, f2: 500, q: 0.9, gain: 0.25, attack: 0.08 });
    for (let i = 0; i < 6; i++) noise(t + 0.05 + i * 0.09, 0.05, { type: 'highpass', freq: 2500 + R() * 2000, q: 0.7, gain: 0.07 });
    tone(t + 0.55, 0.25, { freq: 880, gain: 0.08, type: 'triangle' });
    tone(t + 0.62, 0.3, { freq: 1320, gain: 0.07, type: 'triangle' });
  },

  pop() { // pose swap / UI blip
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.08, { freq: 500, f2: 900, gain: 0.06, type: 'square' });
  },

  // ---- pass 1: FX sounds ------------------------------------------------------------------
  whistle() {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.55, { freq: 2950, gain: 0.22, attack: 0.02, vib: 220, vibHz: 26 });
    tone(t + 0.62, 0.32, { freq: 2950, gain: 0.2, attack: 0.02, vib: 220, vibHz: 26 });
    noise(t, 0.5, { freq: 3000, q: 2, gain: 0.05, attack: 0.03 });
  },
  keys() {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 14; i++) {
      const tt = t + R() * 0.9;
      tone(tt, 0.09 + R() * 0.08, { freq: 3200 + R() * 3500, gain: 0.05 + R() * 0.05, type: 'triangle' });
      noise(tt, 0.03, { type: 'highpass', freq: 6000, q: 0.7, gain: 0.04 });
    }
  },
  broom() {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.38, { freq: 700, f2: 3800, q: 0.9, gain: 0.3, attack: 0.06 });
    noise(t + 0.18, 0.3, { type: 'highpass', freq: 2500, q: 0.6, gain: 0.12, attack: 0.03 });
  },
  glitch() {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 16; i++) {
      const tt = t + i * 0.035 + R() * 0.01;
      if (R() < 0.6) tone(tt, 0.03, { freq: 120 + R() * 2400, gain: 0.06, type: R() < 0.5 ? 'square' : 'sawtooth' });
      else noise(tt, 0.03, { freq: 400 + R() * 5000, q: 6, gain: 0.12 });
    }
  },
  smoke() {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 1.2, { type: 'lowpass', freq: 300, f2: 900, q: 0.6, gain: 0.25, attack: 0.25 });
  },
  rain() {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 26; i++) noise(t + R() * 1.5, 0.05, { type: 'highpass', freq: 2500 + R() * 3000, q: 0.7, gain: 0.05 + R() * 0.06 });
    [1568, 1976, 2349, 3136].forEach((f, i) => tone(t + i * 0.07, 0.25, { freq: f, gain: 0.05, type: 'triangle' }));
  },
  chomp() {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const tt = t + i * 0.22;
      tone(tt, 0.12, { freq: 110, f2: 60, gain: 0.35 });
      for (let k = 0; k < 4; k++) noise(tt + 0.02 + k * 0.03, 0.04, { freq: 1500 + R() * 2500, q: 0.9, gain: 0.18 });
    }
  },
  fan() {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.035, { type: 'highpass', freq: 2200, q: 0.7, gain: 0.5 });
    tone(t, 0.04, { freq: 900, gain: 0.12, type: 'square' });
    noise(t + 0.03, 0.3, { freq: 600, f2: 2600, q: 0.8, gain: 0.18, attack: 0.04 });
  },
  wind() {
    if (!ok()) return; const t = ctx.currentTime;
    swell(t, 1.8, { type: 'bandpass', freq: 650, q: 0.9, gain: 0.35, attack: 0.45, release: 0.9, am: 0.3, amHz: 2.5 });
    noise(t + 0.2, 1.2, { freq: 900, f2: 1700, q: 2.5, gain: 0.08, attack: 0.3 });
  },
  pigeon() {
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 7; i++) noise(t + i * 0.075, 0.05, { type: 'lowpass', freq: 900, q: 0.8, gain: 0.22 });
    tone(t + 0.25, 0.32, { freq: 380, gain: 0.12, vib: 40, vibHz: 9 });
    tone(t + 0.62, 0.22, { freq: 330, gain: 0.1, vib: 30, vibHz: 9 });
  },
  ball(v = 8) {
    if (!ok()) return; const t = ctx.currentTime; const k = Math.min(1, v / 16);
    tone(t, 0.16, { freq: 150, f2: 70, gain: 0.25 + k * 0.35 });
    noise(t, 0.06, { type: 'lowpass', freq: 500, q: 1, gain: 0.15 + k * 0.2 });
    noise(t, 0.02, { type: 'highpass', freq: 2500, q: 0.7, gain: 0.06 + k * 0.08 });
  },
  hydraulics() {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.28, { type: 'highpass', freq: 3000, q: 0.7, gain: 0.22, attack: 0.02 });
    tone(t + 0.05, 0.3, { freq: 70, f2: 38, gain: 0.5 });
    noise(t + 0.05, 0.15, { type: 'lowpass', freq: 250, q: 1, gain: 0.35 });
  },
  splash(big = false) {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, big ? 1.1 : 0.55, { freq: 1400, f2: 350, q: 0.8, gain: big ? 0.5 : 0.32, attack: 0.01 });
    for (let i = 0; i < (big ? 14 : 7); i++) tone(t + 0.08 + R() * (big ? 1 : 0.5), 0.05, { freq: 700 + R() * 1400, f2: 1800 + R() * 900, gain: 0.04 });
  },
  cannonball() {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.45, { freq: 75, f2: 35, gain: 0.6 });
    noise(t, 0.3, { type: 'lowpass', freq: 600, q: 1, gain: 0.5 });
    sfx.splash(true);
  },
  train(dur = 2.4) {
    if (!ok()) return; const t = ctx.currentTime;
    swell(t, dur, { type: 'lowpass', freq: 120, q: 0.8, gain: 0.55, attack: 0.5, release: 0.8 });
    tone(t, dur, { freq: 46, gain: 0.18, attack: 0.5, type: 'triangle' });
    for (let i = 0; i < Math.floor(dur / 0.33); i++) {
      const tt = t + 0.3 + i * 0.33;
      noise(tt, 0.05, { freq: 900, q: 1.5, gain: 0.12 }); noise(tt + 0.09, 0.05, { freq: 800, q: 1.5, gain: 0.1 });
    }
  },
  footstep() {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.18, { freq: 80, f2: 42, gain: 0.55 });
    noise(t, 0.1, { type: 'lowpass', freq: 350, q: 1, gain: 0.4 });
    noise(t, 0.03, { type: 'highpass', freq: 1500, q: 0.7, gain: 0.08 });
  },
  bus(dur = 2.6) {
    if (!ok()) return; const t = ctx.currentTime;
    swell(t, dur, { type: 'lowpass', freq: 170, q: 1.2, gain: 0.5, attack: 0.6, release: 1.0, am: 0.25, amHz: 11 });
    tone(t, dur, { freq: 48, gain: 0.14, attack: 0.6, type: 'sawtooth' });
    noise(t + dur - 0.5, 0.5, { type: 'highpass', freq: 2500, q: 0.6, gain: 0.15, attack: 0.03 }); // air brake
  },
  shutter() {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.22, { freq: 1800, f2: 5200, gain: 0.03, attack: 0.15 });
    noise(t + 0.2, 0.015, { type: 'highpass', freq: 3000, q: 0.7, gain: 0.45 });
    noise(t + 0.27, 0.02, { type: 'highpass', freq: 2200, q: 0.7, gain: 0.3 });
  },
  stamp() {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.18, { freq: 95, f2: 48, gain: 0.5 });
    noise(t, 0.08, { type: 'lowpass', freq: 700, q: 1, gain: 0.35 });
  },
  jinx() {
    if (!ok()) return; const t = ctx.currentTime;
    [660, 622, 523, 392].forEach((f, i) => tone(t + i * 0.12, 0.5, { freq: f, f2: f * 0.7, gain: 0.08, vib: 14, vibHz: 7, type: 'triangle' }));
    swell(t, 1.2, { type: 'bandpass', freq: 500, q: 3, gain: 0.12, attack: 0.3, release: 0.6 });
  },
  zap() {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.2, { freq: 1600, f2: 120, gain: 0.12, type: 'square' });
    noise(t, 0.12, { freq: 3000, q: 1.5, gain: 0.15 });
  },
  blessed() {
    if (!ok()) return; const t = ctx.currentTime;
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(t + i * 0.06, 0.35, { freq: f, gain: 0.07, type: 'triangle' }));
  },
  fire() {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.6, { type: 'lowpass', freq: 500, f2: 1600, q: 0.8, gain: 0.3, attack: 0.08 });
    for (let i = 0; i < 9; i++) noise(t + R() * 0.7, 0.02, { type: 'highpass', freq: 2500 + R() * 3000, q: 0.7, gain: 0.08 });
  },
  cheer(n = 4) {
    if (!ok()) return; const t = ctx.currentTime; const k = Math.min(1, n / 8);
    swell(t, 1.8, { type: 'bandpass', freq: 900, q: 0.7, gain: 0.12 + 0.3 * k, attack: 0.15, release: 0.9, am: 0.35, amHz: 9 });
    swell(t, 1.5, { type: 'bandpass', freq: 2200, q: 1.2, gain: 0.05 + 0.12 * k, attack: 0.1, release: 0.7, am: 0.5, amHz: 13 });
    for (let i = 0; i < 3 + n; i++) tone(t + R() * 0.8, 0.25, { freq: 500 + R() * 500, f2: 800 + R() * 600, gain: 0.02 + 0.02 * k, type: 'sawtooth' });
  },
  boo(n = 4) {
    if (!ok()) return; const t = ctx.currentTime; const k = Math.min(1, n / 8);
    swell(t, 1.4, { type: 'bandpass', freq: 320, q: 2, gain: 0.15 + 0.3 * k, attack: 0.2, release: 0.6, am: 0.2, amHz: 4 });
  },
  ooh(n = 4) {
    if (!ok()) return; const t = ctx.currentTime; const k = Math.min(1, n / 8);
    swell(t, 1.1, { type: 'bandpass', freq: 520, q: 3, gain: 0.12 + 0.25 * k, attack: 0.15, release: 0.6 });
  },
  laugh(n = 4) {
    if (!ok()) return; const t = ctx.currentTime; const k = Math.min(1, n / 8);
    swell(t, 1.3, { type: 'bandpass', freq: 800, q: 1.5, gain: 0.1 + 0.25 * k, attack: 0.08, release: 0.5, am: 0.8, amHz: 6 });
  },
  tick(accent = false) {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.035, { freq: accent ? 2000 : 1500, gain: accent ? 0.07 : 0.04, type: 'triangle' });
  },
  onBeat() {
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.08, { freq: 1320, gain: 0.07, type: 'triangle' }); tone(t + 0.04, 0.08, { freq: 1760, gain: 0.05, type: 'triangle' });
  },
  poof() {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.25, { type: 'lowpass', freq: 700, f2: 250, q: 0.8, gain: 0.3, attack: 0.01 });
  },
  blow() {
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.45, { freq: 900, q: 0.5, gain: 0.2, attack: 0.06 });
  },
  rumble(dur = 0.5) {
    if (!ok()) return; const t = ctx.currentTime;
    swell(t, dur, { type: 'lowpass', freq: 110, q: 0.8, gain: 0.45, attack: 0.05, release: dur * 0.6 });
  },
};
export default sfx;
