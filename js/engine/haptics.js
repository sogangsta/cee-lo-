// navigator.vibrate patterns (Android Chrome). Silently no-ops elsewhere.
const can = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
let enabled = true;
let lastTick = 0;

export const PATTERNS = {
  rattle: [14],                              // one shake peak (rhythmic while shaking)
  throw: [45],                               // release thump
  land: [9],                                 // each die landing tick
  celebrate: [40, 50, 40, 50, 40, 50, 160],  // 4-5-6
  sad: [220, 90, 380],                       // 1-2-3
  potWin: [25, 35, 25, 35, 25, 35, 25, 35, 140],
  bill: [6],
};

function vib(p) {
  if (!enabled || !can) return false;
  try { return navigator.vibrate(p); } catch (_) { return false; }
}

export const haptics = {
  setEnabled(on) { enabled = !!on; if (!on && can) try { navigator.vibrate(0); } catch (_) {} },
  get enabled() { return enabled; },
  vibrate: vib,
  rattle(intensity = 0.5) { vib(Math.round(8 + 12 * Math.min(1, Math.max(0, intensity)))); },
  throw() { vib(PATTERNS.throw); },
  land(v = 3) {
    const now = performance.now();
    if (now - lastTick < 60) return;
    lastTick = now;
    vib(Math.round(Math.min(26, 5 + v * 0.9)));
  },
  celebrate() { vib(PATTERNS.celebrate); },
  sad() { vib(PATTERNS.sad); },
  potWin() { vib(PATTERNS.potWin); },
  bill() { vib(PATTERNS.bill); },
  // generic by name: haptics.play('celebrate')
  play(name) { if (PATTERNS[name]) vib(PATTERNS[name]); },
};
export default haptics;
