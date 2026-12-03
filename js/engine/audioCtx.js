// One shared WebAudio context for the whole game + mix buses:
//   tracks -> musicDuck -> music ─┐
//   loops  -> ambDuck   -> ambience ├─> master -> compressor -> speakers
//   synth/file sfx      -> sfx   ───┤
//   voices              -> voice ──┘
let ctx = null;
const bus = {};

export function getAudio() {
  if (ctx) return { ctx, bus };
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try { ctx = new AC({ latencyHint: 'interactive' }); } catch (_) { ctx = new AC(); }
  bus.master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  bus.master.connect(comp); comp.connect(ctx.destination);
  for (const k of ['music', 'ambience', 'sfx', 'voice']) { bus[k] = ctx.createGain(); bus[k].connect(bus.master); }
  bus.sfx.gain.value = 0.9;
  bus.music.gain.value = 0.55;
  bus.ambience.gain.value = 0.5;
  bus.musicDuck = ctx.createGain(); bus.musicDuck.connect(bus.music);
  bus.ambDuck = ctx.createGain(); bus.ambDuck.connect(bus.ambience);
  return { ctx, bus };
}

export function audioRunning() { return !!ctx && ctx.state === 'running'; }

// call from a user gesture
export function resumeAudio() {
  const a = getAudio();
  if (!a) return Promise.resolve(false);
  if (a.ctx.state === 'running') return Promise.resolve(true);
  return a.ctx.resume().then(() => true).catch(() => false);
}
