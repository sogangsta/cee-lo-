// Vibration + the iOS fallback (Safari has no navigator.vibrate, but toggling an
// <input type=checkbox switch> inside a user gesture fires a system haptic tick on iOS 18+).
import { VIBE } from './config.js';

let enabled = true;
let lastImpact = 0;
let iosLabel = null;
const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function setHaptics(on) { enabled = !!on; }

export function initHaptics() {
  if (canVibrate || iosLabel) return;
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  iosLabel = label;
}

// Call only from inside a pointer/key gesture handler (press, release, button taps).
export function gestureTick() {
  if (!enabled) return;
  if (canVibrate) { try { navigator.vibrate(10); } catch (_) {} return; }
  if (iosLabel) { try { iosLabel.click(); } catch (_) {} }
}

export function vibrate(pattern) {
  if (!enabled || !canVibrate) return false;
  try { return navigator.vibrate(pattern); } catch (_) { return false; }
}

export function shakePulse(intensity) { vibrate(Math.round(8 + 7 * Math.min(1, Math.max(0, intensity)))); }

// Dice hitting floor / each other: throttled, scaled by impact speed.
export function impact(v, now = performance.now()) {
  if (now - lastImpact < 55) return;
  lastImpact = now;
  const ms = Math.round(Math.min(28, 4 + v * 1.1));
  if (ms >= 6) vibrate(ms);
}

export function outcome(kind) { if (VIBE[kind]) vibrate(VIBE[kind]); }
