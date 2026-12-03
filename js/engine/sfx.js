// All sound effects synthesised with WebAudio (no files).
let ctx = null, master = null, noiseBuf = null;
let muted = false;
let lastHit = 0;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function noise(t, dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, f2 = null, offset = Math.random() } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, offset, dur + 0.05);
  return g;
}

function tone(t, dur, { freq = 440, f2 = null, type = 'sine', gain = 0.3, attack = 0.002 } = {}) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

const ok = () => !muted && ensure() && ctx.state === 'running';

export const sfx = {
  // call from a user gesture to unlock audio
  unlock() { if (!ensure()) return; if (ctx.state !== 'running') ctx.resume().catch(() => {}); },
  setMuted(m) { muted = !!m; },
  get muted() { return muted; },

  // one burst of dice clacking inside a cupped fist (call on each shake peak)
  rattle(intensity = 0.5) {
    if (!ok()) return;
    const t = ctx.currentTime;
    const n = 2 + Math.floor(Math.random() * 2 + intensity * 2);
    for (let i = 0; i < n; i++) {
      const tt = t + i * (0.018 + Math.random() * 0.03);
      noise(tt, 0.03, { freq: 2600 + Math.random() * 2200, q: 3.5, gain: 0.18 + intensity * 0.25 });
      tone(tt, 0.025, { freq: 1300 + Math.random() * 900, gain: 0.04 + intensity * 0.04, type: 'triangle' });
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
      tone(t, 0.04, { freq: 2100 + Math.random() * 600, gain: 0.05 + k * 0.1, type: 'triangle' });
    } else { // concrete / wall
      noise(t, 0.045, { type: 'highpass', freq: 1800, q: 0.7, gain: 0.2 + k * 0.55 });
      tone(t, 0.06, { freq: 1700 + Math.random() * 500, gain: 0.06 + k * 0.14, type: 'triangle' });
      tone(t, 0.05, { freq: 700 + Math.random() * 200, gain: 0.05 + k * 0.1 });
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
    for (let i = 0; i < 6; i++) noise(t + 0.05 + i * 0.09, 0.05, { type: 'highpass', freq: 2500 + Math.random() * 2000, q: 0.7, gain: 0.07 });
    tone(t + 0.55, 0.25, { freq: 880, gain: 0.08, type: 'triangle' });
    tone(t + 0.62, 0.3, { freq: 1320, gain: 0.07, type: 'triangle' });
  },

  pop() { // pose swap / UI blip
    if (!ok()) return;
    const t = ctx.currentTime;
    tone(t, 0.08, { freq: 500, f2: 900, gain: 0.06, type: 'square' });
  },
};
export default sfx;
