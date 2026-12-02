// HOLD · SHAKE · RELEASE. Builds a 0..1 shake energy from devicemotion peaks (with hysteresis),
// or, with no motion sensor, from hold time plus pointer wiggle. Spacebar works too.
import { SHAKE } from './config.js';
import { gestureTick } from './haptics.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export class ShakeInput {
  constructor(button, { onStart, onPeak, onRelease, onEnergy } = {}) {
    this.btn = button;
    this.cb = { onStart, onPeak, onRelease, onEnergy };
    this.enabled = false;
    this.holding = false;
    this.energy = 0;
    this.shakeE = 0;
    this.permAsked = false;
    this.motionOK = false;
    this.lastMotion = 0;
    this.armed = true;
    this.lastPeak = 0;
    this.grav = null;
    this.lastMove = null;
    this.lastDir = 0;
    this.synthT = 0;
    this.sens = 1;          // user sensitivity multiplier (higher = easier)
    this.calib = null;      // {hi, lo} from calibration
    this.onMag = null;      // raw magnitude tap (calibration)

    const down = (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      try { button.setPointerCapture(e.pointerId); } catch (_) {}
      this.press();
    };
    const up = (e) => { if (this.holding) { e.preventDefault(); this.release(); } };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', up);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', (e) => this._wiggle(e));
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || e.repeat) return;
      if (!this.enabled) return;
      e.preventDefault(); this.press();
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space' && this.holding) { e.preventDefault(); this.release(); } });
    this._onMotion = (e) => this._motion(e);
    window.addEventListener('devicemotion', this._onMotion);
  }

  setEnabled(on) {
    this.enabled = on;
    this.btn.classList.toggle('ready', on);
    this.btn.disabled = !on;
    if (!on && this.holding) { this.holding = false; }
  }

  press() {
    if (this.holding) return;
    // iOS 13+: permission must be requested inside the gesture, first press only
    if (!this.permAsked && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      this.permAsked = true;
      DeviceMotionEvent.requestPermission().then((s) => { this.permission = s; }).catch(() => { this.permission = 'denied'; });
    }
    this.permAsked = true;
    gestureTick();
    this.holding = true;
    this.t0 = performance.now();
    this.energy = 0; this.shakeE = 0; this.wiggleE = 0;
    this.lastMove = null;
    this.synthT = 0;
    this.pressX = null; this.lastX = null;
    this.btn.classList.add('held');
    this.cb.onStart && this.cb.onStart();
  }

  release() {
    if (!this.holding) return;
    this.holding = false;
    gestureTick();
    this.btn.classList.remove('held');
    const e = clamp(this.energy);
    this.cb.onRelease && this.cb.onRelease(e);
  }

  get motionLive() { return this.motionOK && performance.now() - this.lastMotion < 500; }

  _motion(e) {
    let a = e.acceleration;
    let x, y, z;
    if (a && a.x != null) { x = a.x; y = a.y; z = a.z; }
    else {
      const g = e.accelerationIncludingGravity;
      if (!g || g.x == null) return;
      if (!this.grav) this.grav = { x: g.x, y: g.y, z: g.z };
      const k = 0.85; // low-pass gravity estimate, high-pass the rest
      this.grav.x = k * this.grav.x + (1 - k) * g.x; this.grav.y = k * this.grav.y + (1 - k) * g.y; this.grav.z = k * this.grav.z + (1 - k) * g.z;
      x = g.x - this.grav.x; y = g.y - this.grav.y; z = g.z - this.grav.z;
    }
    const mag = Math.sqrt(x * x + y * y + z * z);
    if (!isFinite(mag)) return;
    this.motionOK = true;
    this.lastMotion = performance.now();
    if (this.onMag) this.onMag(mag);
    if (!this.holding) return;
    const now = performance.now();
    const hi = (this.calib ? this.calib.hi : SHAKE.hi) / this.sens;
    const lo = (this.calib ? this.calib.lo : SHAKE.lo) / this.sens;
    if (this.armed && mag > hi && now - this.lastPeak > SHAKE.minGap) {
      this.armed = false;
      this.lastPeak = now;
      const inten = clamp(0.3 + (mag - hi) / 25);
      this.shakeE = clamp(this.shakeE + SHAKE.peakGain + inten * 0.12);
      this.cb.onPeak && this.cb.onPeak(inten);
    } else if (!this.armed && mag < lo) this.armed = true;
  }

  _wiggle(e) {
    if (!this.holding) return;
    const p = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (this.pressX == null) this.pressX = p.x;
    this.lastX = p.x;
    if (this.lastMove) {
      const dx = p.x - this.lastMove.x, dy = p.y - this.lastMove.y;
      const d = Math.hypot(dx, dy);
      this.wiggleE = clamp(this.wiggleE + d * SHAKE.wiggleGain * this.sens);
      const dir = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * 2;
      if (d > 6 && dir && this.lastDir && dir !== this.lastDir && p.t - this.lastPeak > SHAKE.minGap) {
        this.lastPeak = p.t;
        this.cb.onPeak && this.cb.onPeak(clamp(0.3 + d / 60));
      }
      if (d > 3) this.lastDir = dir;
    }
    this.lastMove = p;
  }

  update(dt) {
    if (!this.holding) return;
    const held = (performance.now() - this.t0) / 1000;
    const timeE = clamp(held / SHAKE.holdTime);
    const eased = timeE * timeE * (3 - 2 * timeE);
    this.shakeE = Math.max(0, this.shakeE - SHAKE.decay * dt);
    this.wiggleE = Math.max(0, (this.wiggleE || 0) - SHAKE.decay * 0.5 * dt);
    if (this.motionLive) this.energy = clamp(Math.max(this.shakeE, eased * 0.35) + this.wiggleE * 0.5);
    else {
      this.energy = clamp(eased * 0.85 + this.wiggleE + this.shakeE);
      // no sensor: synthesise rattles so holding still sounds like dice in a fist
      this.synthT -= dt;
      if (this.synthT <= 0) {
        this.synthT = 0.16 - this.energy * 0.07 + Math.random() * 0.05;
        this.cb.onPeak && this.cb.onPeak(0.2 + this.energy * 0.6, true);
      }
    }
    this.cb.onEnergy && this.cb.onEnergy(this.energy);
  }
}
