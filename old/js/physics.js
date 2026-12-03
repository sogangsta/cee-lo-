// Dice physics (cannon-es). No three.js / DOM here so it can be simulated from node.
//
// World units: one die = 1.0. Player sits at +z (the curb), opponents at -z.
import * as CANNON from 'cannon-es';

export const DIE = 1.0;
export const HALF = DIE / 2;
export const ARENA = {
  xWall: 3.3,      // invisible side walls at +-x
  zBack: -5.6,     // far wall (opponents' side)
  curbZ: 3.2,      // street/curb edge: z > curbZ is the raised curb
  curbH: 0.35,     // height of the curb step
  zFront: 5.8,     // invisible wall behind the player's hands
  ceiling: 9,
};

// Face values for local axes [+x, -x, +y, -y, +z, -z]; opposite faces sum to 7.
export const FACE_VALUES = [3, 4, 1, 6, 2, 5];
const AXES = [
  new CANNON.Vec3(1, 0, 0), new CANNON.Vec3(-1, 0, 0),
  new CANNON.Vec3(0, 1, 0), new CANNON.Vec3(0, -1, 0),
  new CANNON.Vec3(0, 0, 1), new CANNON.Vec3(0, 0, -1),
];
const COCKED_COS = Math.cos(25 * Math.PI / 180);

export class DicePhysics {
  constructor({ onImpact } = {}) {
    this.onImpact = onImpact || (() => {});
    const w = this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -45, 0) });
    w.allowSleep = true;
    w.broadphase = new CANNON.NaiveBroadphase();
    w.solver.iterations = 14;
    w.defaultContactMaterial.friction = 0.3;
    w.defaultContactMaterial.restitution = 0.35;

    this.mGround = new CANNON.Material('ground');
    this.mDice = new CANNON.Material('dice');
    this.mWall = new CANNON.Material('wall');
    w.addContactMaterial(new CANNON.ContactMaterial(this.mDice, this.mGround, { friction: 0.3, restitution: 0.35 }));
    w.addContactMaterial(new CANNON.ContactMaterial(this.mDice, this.mDice, { friction: 0.22, restitution: 0.38 }));
    w.addContactMaterial(new CANNON.ContactMaterial(this.mDice, this.mWall, { friction: 0.1, restitution: 0.5 }));

    this._buildArena();
    this.dice = [];
    for (let i = 0; i < 3; i++) this.dice.push(this._makeDie(i));
    this.active = false;
    this.lastImpact = 0;
    this.time = 0;
  }

  _staticBody(shape, pos, quat, material, kind) {
    const b = new CANNON.Body({ mass: 0, material, type: CANNON.Body.STATIC });
    b.addShape(shape);
    b.position.set(pos[0], pos[1], pos[2]);
    if (quat) b.quaternion.setFromEuler(quat[0], quat[1], quat[2]);
    b.userData = { kind };
    this.world.addBody(b);
    return b;
  }

  _buildArena() {
    const A = ARENA;
    // street (infinite plane, normal +y)
    this._staticBody(new CANNON.Plane(), [0, 0, 0], [-Math.PI / 2, 0, 0], this.mGround, 'ground');
    // curb: a raised slab beyond curbZ
    this._staticBody(new CANNON.Box(new CANNON.Vec3(8, A.curbH / 2, 2)), [0, A.curbH / 2, A.curbZ + 2], null, this.mGround, 'ground');
    // invisible walls
    this._staticBody(new CANNON.Plane(), [-A.xWall, 0, 0], [0, Math.PI / 2, 0], this.mWall, 'wall');
    this._staticBody(new CANNON.Plane(), [A.xWall, 0, 0], [0, -Math.PI / 2, 0], this.mWall, 'wall');
    this._staticBody(new CANNON.Plane(), [0, 0, A.zBack], null, this.mWall, 'wall');
    this._staticBody(new CANNON.Plane(), [0, 0, A.zFront], [0, Math.PI, 0], this.mWall, 'wall');
    this._staticBody(new CANNON.Plane(), [0, A.ceiling, 0], [Math.PI / 2, 0, 0], this.mWall, 'wall');
  }

  _makeDie(i) {
    const b = new CANNON.Body({
      mass: 1,
      material: this.mDice,
      shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)),
      linearDamping: 0.08,
      angularDamping: 0.12,
      allowSleep: true,
      collisionFilterGroup: 2,
      collisionFilterMask: 1 | 2,
      sleepSpeedLimit: 0.06,
      sleepTimeLimit: 0.5,
    });
    b.userData = { kind: 'dice', index: i };
    b.addEventListener('collide', (e) => this._collide(b, e));
    b.position.set(0, -50 - i * 3, 0);
    b.type = CANNON.Body.STATIC; // parked until thrown
    this.world.addBody(b);
    return b;
  }

  _collide(self, e) {
    if (!this.active) return;
    const other = e.body;
    const kind = other.userData ? other.userData.kind : 'ground';
    if (kind === 'dice' && other.id < self.id) return; // report dice-dice once
    let v = 0;
    try { v = Math.abs(e.contact.getImpactVelocityAlongNormal()); } catch (_) { v = 0; }
    if (v < 1.2) return; // skip tiny contacts / resting jitter
    this.onImpact({ v, kind, index: self.userData.index, time: this.time });
  }

  // Throw all three dice. energy 0..1. from: 'player' (curb side, +z) or 'opponent' (far side).
  // Returns a promise resolved with { faces, cocked, reason } once everything has settled.
  throw(energy, { from = 'player', seat = 0, rng = Math.random, aim = 0 } = {}) {
    aim = Math.max(-1, Math.min(1, aim || 0));
    const A = ARENA;
    const e = Math.min(1, Math.max(0.18, energy)); // weak throws still tumble
    const dir = from === 'player' ? -1 : 1;
    const baseZ = from === 'player' ? A.curbZ + 0.9 : A.zBack + 1.4;
    const seatX = from === 'player' ? 0 : seat;
    const speed = (7 + e * 15) * (from === 'player' ? 1 : 0.8); // forward units/s
    const spin = 10 + e * 26;        // rad/s

    this.dice.forEach((b, i) => {
      b.type = CANNON.Body.DYNAMIC;
      b.mass = 1;
      b.updateMassProperties();
      // loose triangle, like dice leaving a cupped hand
      const x = seatX + [-0.9, 0.9, 0][i] + (rng() - 0.5) * 0.25;
      const y = (from === 'player' ? A.curbH : 0) + 1.3 + (i === 2 ? 1.0 : 0) + rng() * 0.3;
      b.position.set(x, y, baseZ + (i === 2 ? -0.35 : 0.35) * -dir + (rng() - 0.5) * 0.2);
      b.collisionFilterMask = 1; // ignore each other for a moment so they don't explode out of the hand
      b.quaternion.setFromEuler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2);
      const toCentre = -x * (0.15 + rng() * 0.25);
      b.velocity.set(toCentre + aim * (2.2 + e * 2.5) + (rng() - 0.5) * 1.6, 1.5 + rng() * 3 + e * 2, dir * speed * (0.85 + rng() * 0.3));
      b.angularVelocity.set((rng() - 0.5) * 2 * spin, (rng() - 0.5) * spin, (rng() - 0.5) * 2 * spin);
      b.force.setZero(); b.torque.setZero();
      b.wakeUp();
    });
    this.active = true;
    this.throwTime = this.time;
    this.stillTime = 0;
    this.nudges = 0;
    return new Promise((resolve) => { this._resolve = resolve; });
  }

  // Hide dice (in hand). Physics stops simulating them.
  park() {
    this.active = false;
    this._resolve = null;
    this.dice.forEach((b, i) => {
      b.type = CANNON.Body.STATIC;
      b.velocity.setZero(); b.angularVelocity.setZero();
      b.position.set(0, -50 - i * 3, 0);
    });
  }

  step(dt) {
    this.time += dt;
    this.world.step(1 / 60, Math.min(dt, 0.1), 5);
    if (!this.active || !this._resolve) return;
    const t = this.time - this.throwTime;
    const A = ARENA;
    if (t > 0.12) for (const b of this.dice) b.collisionFilterMask = 1 | 2;
    let moving = false, out = false;
    for (const b of this.dice) {
      const p = b.position;
      if (p.y < -2 || Math.abs(p.x) > A.xWall + 1 || p.z < A.zBack - 1 || p.z > A.zFront + 1) out = true;
      if (b.sleepState !== CANNON.Body.SLEEPING &&
          (b.velocity.lengthSquared() > 0.02 || b.angularVelocity.lengthSquared() > 0.05)) moving = true;
    }
    if (out) return this._finish({ cocked: true, reason: 'out' });
    if (!moving && t > 0.4) {
      this.stillTime += dt;
      if (this.stillTime > 0.3) {
        const res = this.read();
        // A die propped against an invisible wall would feel unfair: give it one settle nudge.
        if (res.cocked && this.nudges < 3 && t < 7 && this._nudgeWallLeaners()) { this.nudges++; this.stillTime = 0; return; }
        return this._finish(res);
      }
    } else this.stillTime = 0;
    if (t > 8) return this._finish({ ...this.read(), cocked: true, reason: 'timeout' });
  }

  // Dice can fall asleep balanced on an edge, or propped against an invisible wall, which
  // feels unfair. Give tilted dice a small settle nudge (away from any wall) before calling it cocked.
  _nudgeWallLeaners() {
    const A = ARENA;
    let any = false;
    for (const b of this.dice) {
      if (this._upDot(b) >= COCKED_COS) continue;
      const p = b.position;
      const nx = p.x < -A.xWall + 1 ? 1 : p.x > A.xWall - 1 ? -1 : 0;
      const nz = p.z < A.zBack + 1 ? 1 : (p.z > A.curbZ - 1 && p.z < A.curbZ + 0.6) ? -1 : 0;
      b.wakeUp();
      b.velocity.set(nx * 1.6 + (Math.random() - 0.5) * 0.6, 1.6, nz * 1.6 + (Math.random() - 0.5) * 0.6);
      b.angularVelocity.set((Math.random() - 0.5) * 7, 0, (Math.random() - 0.5) * 7);
      any = true;
    }
    return any;
  }

  _upDot(b) {
    const tmp = new CANNON.Vec3();
    let best = -2;
    for (const ax of AXES) { b.quaternion.vmult(ax, tmp); if (tmp.y > best) best = tmp.y; }
    return best;
  }

  _finish(res) {
    const r = this._resolve;
    this._resolve = null;
    this.active = false;
    if (!res.faces) res.faces = [0, 0, 0];
    r && r(res);
  }

  // Which face points up for each die; cocked if none within 25 degrees, or resting on another die.
  read() {
    const faces = [];
    let cocked = false, reason = '';
    const tmp = new CANNON.Vec3();
    for (const b of this.dice) {
      let best = -2, bestI = 0;
      AXES.forEach((ax, i) => {
        b.quaternion.vmult(ax, tmp);
        if (tmp.y > best) { best = tmp.y; bestI = i; }
      });
      faces.push(FACE_VALUES[bestI]);
      const onCurb = b.position.z > ARENA.curbZ - 0.1;
      const restY = HALF + (onCurb ? ARENA.curbH : 0);
      if (best < COCKED_COS) { cocked = true; reason = 'cocked'; }
      else if (b.position.y > restY + 0.35) { cocked = true; reason = 'stacked'; }
    }
    return { faces, cocked, reason };
  }
}
