// Flick gesture -> throw parameters. Pure functions (no DOM / three.js) so node tests can use them.
//
// The player's throw is a skill: a swipe/flick on the screen. Pointer samples [{t (s), x, y}] in CSS px
// are reduced to the release velocity and the shape of the final stroke:
//   speed  - release speed in "thumb units" per second (1 unit = min(screen width, height), so the
//            same physical thumb motion means the same in portrait and landscape)
//   aim    - swipe angle from straight up the screen (rad, + = right)
//   length - length of the final stroke (units): a long sweeping swipe lobs, a short snap flies flat
//   curve  - how much the stroke bends (-1..1, + = bends right): side spin / hook
// flickThrow() then maps these straight to the physics release (no scripted outcomes): forward
// speed, yaw, launch elevation, side spin and tumble. Results stay 100% physics.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export const FLICK = {
  VEL_WINDOW: 0.075,  // s of motion used for the release velocity
  STROKE_MAX: 0.45,   // s: the final stroke is at most this long
  MIN_POWER: 0.5,     // below this a release is "not a throw" (dice stay in the hand)
  MAX_AIM: 0.62,      // rad of swipe angle used for aiming (beyond: clamped)
};

export function parseFlick(samples, unit) {
  if (!samples || samples.length < 2 || !(unit > 0)) return null;
  const n = samples.length, end = samples[n - 1];
  // release velocity: displacement over the last ~75 ms (at least one segment)
  let i = n - 2;
  while (i > 0 && end.t - samples[i - 1].t <= FLICK.VEL_WINDOW) i--;
  const a = samples[i];
  const dt = Math.max(0.008, end.t - a.t);
  let vx = (end.x - a.x) / dt, vy = (end.y - a.y) / dt;
  // robust to a slight slow-down right at lift-off: take the fastest ~40 ms segment of the last 120 ms
  for (let k = n - 1; k > 0 && end.t - samples[k].t < 0.12; k--) {
    let j = k - 1; while (j > 0 && samples[k].t - samples[j].t < 0.035) j--;
    const d = Math.max(0.008, samples[k].t - samples[j].t);
    const sx = (samples[k].x - samples[j].x) / d, sy = (samples[k].y - samples[j].y) / d;
    if (Math.hypot(sx, sy) > Math.hypot(vx, vy) * 1.15) { vx = sx; vy = sy; }
  }
  // final stroke: back from the end while still moving roughly the same way, max STROKE_MAX s
  let j = n - 1;
  const relDir = Math.atan2(vx, -vy);
  while (j > 0 && end.t - samples[j - 1].t <= FLICK.STROKE_MAX) {
    const p = samples[j - 1], q = samples[j];
    const seg = Math.hypot(q.x - p.x, q.y - p.y);
    if (seg > 2 && Math.abs(wrap(Math.atan2(q.x - p.x, -(q.y - p.y)) - relDir)) > 1.6) break; // a reversal = end of the shake wiggle
    j--;
  }
  const stroke = samples.slice(j);
  let len = 0;
  for (let k = 1; k < stroke.length; k++) len += Math.hypot(stroke[k].x - stroke[k - 1].x, stroke[k].y - stroke[k - 1].y);
  // curvature: direction of the first half vs the second half of the *fast* part of the stroke
  // (segments slower than 45% of the release speed are left out, so a shake wiggle that runs
  // into the flick doesn't read as a hook)
  let curve = 0;
  const relSp = Math.hypot(vx, vy);
  let f0 = 0;
  while (f0 < stroke.length - 3) {
    const p = stroke[f0], q = stroke[f0 + 1];
    if (Math.hypot(q.x - p.x, q.y - p.y) / Math.max(0.004, q.t - p.t) >= relSp * 0.45) break;
    f0++;
  }
  const fast = stroke.slice(f0);
  let flen = 0;
  for (let k = 1; k < fast.length; k++) flen += Math.hypot(fast[k].x - fast[k - 1].x, fast[k].y - fast[k - 1].y);
  if (fast.length >= 3 && flen > unit * 0.05) {
    const f = fast[0], m = fast[Math.floor(fast.length / 2)];
    const a1 = Math.atan2(m.x - f.x, -(m.y - f.y)), a2 = Math.atan2(end.x - m.x, -(end.y - m.y));
    curve = clamp(wrap(a2 - a1) / 0.45, -1, 1);
  }
  const speed = relSp / unit;
  const aim = Math.atan2(vx, -vy);
  return { speed, aim, up: -vy / unit, side: vx / unit, length: len / unit, curve, dt };
}

// flick (parseFlick output) + shake energy 0..1 -> physics release parameters (die units)
export function flickThrow(f, shake = 0) {
  if (!f) return null;
  const aim = clamp(f.aim, -Math.PI, Math.PI);
  // only the component of the swipe that goes up the screen (towards the board) throws
  const power = Math.max(0, f.speed * Math.cos(clamp(aim, -1.45, 1.45))) * (Math.abs(aim) > 1.45 ? 0 : 1);
  const arc = clamp((f.length - 0.12) / 0.5, 0, 1);
  return {
    power,
    fwd: 3.2 * Math.pow(power, 0.85),           // forward speed (die units/s): power ~4 (≈1650 px/s on a phone) = mid-board
    yaw: clamp(aim, -FLICK.MAX_AIM, FLICK.MAX_AIM) * 0.8,
    up: 1.4 + 4 * arc + 0.25 * Math.min(power, 8),
    arc,
    curve: clamp(f.curve || 0, -1, 1),
    spin: 10 + 16 * clamp(shake, 0, 1) + 2.5 * Math.min(power, 6),
    isThrow: power >= FLICK.MIN_POWER,
  };
}

// first ballistic landing (die centre reaches y=0.5) for the middle die: {x, z, t} die units, for the hint
export function predictLanding(p, { originZ, originY = 1.3, g = 45 }) {
  const dx = Math.sin(p.yaw), dz = -Math.cos(p.yaw);
  const vy = p.up + 0.6, h = originY - 0.5;
  const t = (vy + Math.sqrt(vy * vy + 2 * g * h)) / g;
  const lat = (p.curve || 0) * 1.6;
  return { x: (dx * p.fwd - dz * lat) * t, z: originZ + (dz * p.fwd + dx * lat) * t, t, vy, dx, dz, lat };
}
