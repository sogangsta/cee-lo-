// Dice physics (cannon-es), adapted from the v1 build (the one part that felt right).
// The v1 feel constants are kept as-is: gravity 45, dice/ground friction 0.3 restitution 0.35,
// dice/dice 0.22/0.38, walls 0.1/0.5, damping 0.08/0.12, sleep 0.06/0.5, throw speed 7+15e,
// spin 10+26e, loose-triangle release with a short dice-vs-dice ignore window.
// What changed: the arena is a cardboard rectangle centred on the origin with low invisible
// walls around it, and throws can come from any point/direction (player near edge or a rival seat).
// No three.js / DOM in here (runs in node for the headless test).
// World units: 1 = one die edge. Ground y=0, x right, z towards the player (near edge at +halfD).
import * as CANNON from '../../vendor/cannon-es.js';

export const HALF = 0.5;

// Face values for local axes [+x, -x, +y, -y, +z, -z]; opposite faces sum to 7.
// (Same order as THREE.BoxGeometry material groups.)
export const FACE_VALUES = [3, 4, 1, 6, 2, 5];
const AXES = [
  new CANNON.Vec3(1, 0, 0), new CANNON.Vec3(-1, 0, 0),
  new CANNON.Vec3(0, 1, 0), new CANNON.Vec3(0, -1, 0),
  new CANNON.Vec3(0, 0, 1), new CANNON.Vec3(0, 0, -1),
];
const COCKED_COS = Math.cos(25 * Math.PI / 180);

export class DicePhysics {
  // halfW / halfD: half-size of the cardboard in die units.
  // margin: distance from the board edge to the invisible walls (x = both sides).
  constructor({ halfW = 7, halfD = 5, margin = { x: 2, far: 1.0, near: 1.8 }, wallH = 9, ceiling = 9, onImpact } = {}) {
    this.onImpact = onImpact || (() => {});
    this.halfW = halfW; this.halfD = halfD;
    this.arena = {
      xWall: halfW + margin.x, zBack: -(halfD + margin.far), zFront: halfD + margin.near,
      wallH, ceiling,
    };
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
    this.time = 0;
  }

  _staticBody(shape, pos, euler, material, kind) {
    const b = new CANNON.Body({ mass: 0, material, type: CANNON.Body.STATIC });
    b.addShape(shape);
    b.position.set(pos[0], pos[1], pos[2]);
    if (euler) b.quaternion.setFromEuler(euler[0], euler[1], euler[2]);
    b.userData = { kind };
    this.world.addBody(b);
    return b;
  }

  _buildArena() {
    const A = this.arena;
    this._staticBody(new CANNON.Plane(), [0, 0, 0], [-Math.PI / 2, 0, 0], this.mGround, 'ground');
    // invisible walls (finite boxes) + ceiling: dice can never leave the visible yard
    const t = 0.5, h = A.wallH;
    const lenX = A.xWall + 2, lenZ = (A.zFront - A.zBack) / 2 + 2, midZ = (A.zFront + A.zBack) / 2;
    this._staticBody(new CANNON.Box(new CANNON.Vec3(t, h / 2, lenZ)), [-A.xWall - t, h / 2, midZ], null, this.mWall, 'wall');
    this._staticBody(new CANNON.Box(new CANNON.Vec3(t, h / 2, lenZ)), [A.xWall + t, h / 2, midZ], null, this.mWall, 'wall');
    this._staticBody(new CANNON.Box(new CANNON.Vec3(lenX, h / 2, t)), [0, h / 2, A.zBack - t], null, this.mWall, 'wall');
    this._staticBody(new CANNON.Box(new CANNON.Vec3(lenX, h / 2, t)), [0, h / 2, A.zFront + t], null, this.mWall, 'wall');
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

  onBoard(p, inset = 0) { return Math.abs(p.x) <= this.halfW - inset && Math.abs(p.z) <= this.halfD - inset; }

  _collide(self, e) {
    if (!this.active) return;
    const other = e.body;
    const kind = other.userData ? other.userData.kind : 'ground';
    if (kind === 'dice' && other.id < self.id) return; // report dice-dice once
    let v = 0;
    try { v = Math.abs(e.contact.getImpactVelocityAlongNormal()); } catch (_) { v = 0; }
    if (v < 1.2) return; // skip tiny contacts / resting jitter
    const p = self.position;
    const surface = kind === 'ground' ? (this.onBoard(p) ? 'cardboard' : 'concrete') : kind;
    this.onImpact({ v, kind, surface, index: self.userData.index, time: this.time, pos: { x: p.x, y: p.y, z: p.z } });
  }

  // Player throw from the near edge (towards -z). energy 0..1 (shake strength), aim -1..1.
  // Mapped into the v1 energy range that keeps most throws on this (bigger) cardboard:
  // a lazy throw still tumbles, a wild one risks sailing off the far edge.
  throwPlayer(energy, { aim = 0, rng = Math.random } = {}) {
    const e = 0.22 + 0.6 * Math.min(1, Math.max(0, energy));
    return this.throw(e, { speedScale: 0.75,
      origin: { x: aim * 1.2 + (rng() - 0.5) * 0.8, y: 1.3, z: this.halfD + 1.1 },
      dir: { x: 0, z: -1 }, aim, rng,
    });
  }

  // Rival throw from a seat position (die units, ground plane). Released just outside the board
  // edge nearest the seat, aimed roughly at the board centre.
  throwFromSeat(seat, energy, { rng = Math.random, speedScale = null } = {}) {
    let dx = -seat.x, dz = -seat.z;
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    // start point: walk from centre towards the seat until just past the board edge
    const tx = Math.abs(dx) > 1e-6 ? (this.halfW - 0.3) / Math.abs(dx) : 1e9;
    const tz = Math.abs(dz) > 1e-6 ? (this.halfD - 0.3) / Math.abs(dz) : 1e9;
    const t = Math.min(tx, tz, L);
    const ox = -dx * t, oz = -dz * t;
    // wobble the direction a little so rivals don't throw identically
    const a = (rng() - 0.5) * 0.5;
    const c = Math.cos(a), s = Math.sin(a);
    const dir = { x: dx * c - dz * s, z: dx * s + dz * c };
    // board extent along the throw direction decides how hard a rival can throw
    const across = Math.abs(dir.x) > Math.abs(dir.z) ? 2 * this.halfW : 2 * this.halfD;
    return this.throw(energy, { origin: { x: ox, y: 1.3, z: oz }, dir, rng, speedScale: speedScale ?? (across > 12 ? 0.6 : 0.5) });
  }

  // Throw all three dice from `origin` along horizontal direction `dir` ({x,z}, normalised).
  // energy 0..1 (weak throws still tumble). aim -1..1 sideways bias. Returns a promise of
  // { faces, cocked, offBoard, reason } once everything has settled.
  throw(energy, { origin, dir, rng = Math.random, aim = 0, speedScale = 1 } = {}) {
    if (this._resolve) this.park();
    const e = Math.min(1, Math.max(0.18, energy));
    aim = Math.max(-1, Math.min(1, aim || 0));
    const dx = dir.x, dz = dir.z;
    const sx = -dz, sz = dx; // sideways (right of dir)
    const speed = (7 + e * 15) * speedScale; // forward units/s (v1)
    const spin = 10 + e * 26;                // rad/s (v1)
    this.dice.forEach((b, i) => {
      b.type = CANNON.Body.DYNAMIC;
      b.mass = 1;
      b.updateMassProperties();
      // loose triangle, like dice leaving a cupped hand
      const lat = [-0.9, 0.9, 0][i] + (rng() - 0.5) * 0.25;
      const fwd = (i === 2 ? 0.35 : -0.35) + (rng() - 0.5) * 0.2;
      b.position.set(origin.x + sx * lat + dx * fwd, origin.y + (i === 2 ? 1.0 : 0) + rng() * 0.3, origin.z + sz * lat + dz * fwd);
      b.collisionFilterMask = 1; // ignore each other briefly so they don't explode out of the hand
      b.quaternion.setFromEuler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2);
      // v1: slight pull towards the throw line + aim + noise
      const side = -lat * (0.15 + rng() * 0.25) + aim * (2.2 + e * 2.5) + (rng() - 0.5) * 1.6;
      const fw = speed * (0.85 + rng() * 0.3);
      b.velocity.set(dx * fw + sx * side, 1.5 + rng() * 3 + e * 2, dz * fw + sz * side);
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

  // Hide dice (picked up). Physics stops simulating them.
  park() {
    this.active = false;
    if (this._resolve) { const r = this._resolve; this._resolve = null; r({ faces: [0, 0, 0], cocked: true, offBoard: true, reason: 'parked' }); }
    this.dice.forEach((b, i) => {
      b.type = CANNON.Body.STATIC;
      b.velocity.setZero(); b.angularVelocity.setZero();
      b.position.set(0, -50 - i * 3, 0);
    });
  }

  get parked() { return this.dice[0].position.y < -20; }

  // Max linear speed of the dice (for the camera to ease in as they slow).
  maxSpeed() {
    let m = 0;
    for (const b of this.dice) m = Math.max(m, b.velocity.length());
    return m;
  }

  step(dt) {
    this.time += dt;
    this.world.step(1 / 60, Math.min(dt, 0.1), 5);
    if (!this.active || !this._resolve) return;
    const t = this.time - this.throwTime;
    const A = this.arena;
    if (t > 0.12) for (const b of this.dice) b.collisionFilterMask = 1 | 2;
    let moving = false, out = false;
    for (const b of this.dice) {
      const p = b.position;
      if (p.y < -2 || Math.abs(p.x) > A.xWall + 1 || p.z < A.zBack - 1 || p.z > A.zFront + 1) out = true;
      if (b.sleepState !== CANNON.Body.SLEEPING &&
          (b.velocity.lengthSquared() > 0.02 || b.angularVelocity.lengthSquared() > 0.05)) moving = true;
    }
    if (out) return this._finish({ ...this.read(), cocked: true, offBoard: true, reason: 'out' });
    if (!moving && t > 0.4) {
      this.stillTime += dt;
      if (this.stillTime > 0.3) {
        const res = this.read();
        // a die asleep on an edge / propped on an invisible wall feels unfair: settle nudge
        if (res.cocked && this.nudges < 3 && t < 7 && this._nudgeLeaners()) { this.nudges++; this.stillTime = 0; return; }
        return this._finish(res);
      }
    } else this.stillTime = 0;
    if (t > 8) return this._finish({ ...this.read(), cocked: true, offBoard: true, reason: 'timeout' });
  }

  _nudgeLeaners() {
    const A = this.arena;
    let any = false;
    for (const b of this.dice) {
      if (this._upDot(b) >= COCKED_COS && b.position.y < HALF + 0.35) continue;
      const p = b.position;
      const nx = p.x < -A.xWall + 1.2 ? 1 : p.x > A.xWall - 1.2 ? -1 : 0;
      const nz = p.z < A.zBack + 1.2 ? 1 : p.z > A.zFront - 1.2 ? -1 : 0;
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

  // Which face points up for each die; cocked if none within 25 deg, or resting on another die.
  // offBoard if any die's centre rests outside the cardboard rectangle (cocked also counts as a
  // no-roll, so it is folded into offBoard; `cocked` is reported separately too).
  read() {
    const faces = [];
    let cocked = false, off = false, reason = '';
    const tmp = new CANNON.Vec3();
    for (const b of this.dice) {
      let best = -2, bestI = 0;
      AXES.forEach((ax, i) => {
        b.quaternion.vmult(ax, tmp);
        if (tmp.y > best) { best = tmp.y; bestI = i; }
      });
      faces.push(FACE_VALUES[bestI]);
      if (best < COCKED_COS) { cocked = true; reason = 'cocked'; }
      else if (b.position.y > HALF + 0.35) { cocked = true; reason = 'stacked'; }
      if (!this.onBoard(b.position)) { off = true; reason = reason || 'offBoard'; }
    }
    return { faces, cocked, offBoard: off || cocked, outside: off, reason };
  }
}
