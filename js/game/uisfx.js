// HUD / menu sounds. Every one is a custom recorded file played through the engine audio
// (table.audio, assets/audio/sfx). The old WebAudio beeps below only play with ?synth=1.
import engineAudio from '../engine/audio.js';
let ctx = null, out = null, noiseBuf = null, muted = false, eng = engineAudio;
try { engineAudio.init(); } catch (_) {} // load the sfx manifest now so title-screen taps have sound
const SYNTH_OK = typeof location !== 'undefined' && /[?&]synth=1\b/.test(location.search);
// play the custom file for this sfx name through the engine; true if the engine took it
function viaEngine(name, kind, opts) {
  if (muted || !eng) return false;
  try { if (eng.has && eng.has('sfx', kind || name) && eng.unlocked !== false) { eng.sfx(name, opts || {}); return true; } } catch (_) {}
  return false;
}

function ensure() {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try { ctx = new AC(); } catch (_) { return null; }
  out = ctx.createGain(); out.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 5;
  out.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function ok() { return SYNTH_OK && !muted && ensure() && ctx.state === 'running'; }

function tone(t, dur, { freq = 440, f2 = null, type = 'sine', gain = 0.2, attack = 0.005 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}

function noise(t, dur, { type = 'bandpass', freq = 1200, f2 = null, q = 1, gain = 0.2, attack = 0.004 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.02);
}

export const ui = {
  unlock() {
    if (!SYNTH_OK || !ensure()) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    // silent blip so iOS/Android fully unlock
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
  },
  setMuted(m) { muted = !!m; },
  useEngine(a) { if (a && typeof a.sfx === 'function') eng = a; },
  get muted() { return muted; },
  tap() { if (viaEngine('ui_tap')) return; if (!ok()) return; const t = ctx.currentTime; tone(t, 0.07, { freq: 620, f2: 980, type: 'square', gain: 0.05 }); },
  bubble() { if (viaEngine('ui_bubble')) return; if (!ok()) return; const t = ctx.currentTime; tone(t, 0.09, { freq: 300 + Math.random() * 120, f2: 720, type: 'sine', gain: 0.12 }); },
  bill() {
    if (viaEngine('bill_whoosh', null, { vol: 0.7 })) return;
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.18, { freq: 900, f2: 3200, q: 1.4, gain: 0.16, attack: 0.02 });
    noise(t + 0.16, 0.05, { type: 'highpass', freq: 3500, gain: 0.07 });
  },
  stamp() {
    if (viaEngine('stamp', 'stamp_slam', { vol: 0.8 })) return;
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.22, { freq: 140, f2: 45, type: 'sine', gain: 0.5 });
    noise(t, 0.12, { type: 'lowpass', freq: 900, gain: 0.35 });
    noise(t + 0.01, 0.05, { type: 'highpass', freq: 2500, gain: 0.12 });
  },
  point() {
    if (viaEngine('ui_point')) return;
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.1, { freq: 520, type: 'triangle', gain: 0.12 });
    tone(t + 0.08, 0.16, { freq: 780, type: 'triangle', gain: 0.12 });
  },
  ching() {
    if (viaEngine('ui_ching')) return;
    if (!ok()) return; const t = ctx.currentTime;
    noise(t, 0.06, { type: 'highpass', freq: 4000, gain: 0.12 });
    [1568, 2093, 2637].forEach((f, i) => tone(t + 0.04 + i * 0.05, 0.5, { freq: f, type: 'triangle', gain: 0.08 }));
  },
  fanfare() {
    if (viaEngine('ui_fanfare')) return;
    if (!ok()) return; const t = ctx.currentTime;
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => {
      tone(t + i * 0.11, i === 5 ? 0.6 : 0.14, { freq: f, type: 'square', gain: 0.07 });
      tone(t + i * 0.11, i === 5 ? 0.6 : 0.14, { freq: f / 2, type: 'triangle', gain: 0.07 });
    });
  },
  sad() {
    if (viaEngine('ui_sad')) return;
    if (!ok()) return; const t = ctx.currentTime;
    [392, 370, 349, 262].forEach((f, i) => tone(t + i * 0.28, i === 3 ? 0.8 : 0.26, { freq: f, f2: i === 3 ? f * 0.85 : null, type: 'sawtooth', gain: 0.06 }));
  },
  boo() {
    if (viaEngine('crowd_boo', 'crowd_groan', { n: 5 })) return;
    if (!ok()) return; const t = ctx.currentTime;
    tone(t, 0.4, { freq: 220, f2: 140, type: 'sawtooth', gain: 0.06 });
  },
  whoosh() { if (viaEngine('ui_whoosh')) return; if (!ok()) return; noise(ctx.currentTime, 0.25, { freq: 400, f2: 2600, q: 1.2, gain: 0.12, attack: 0.04 }); },
};
export default ui;
