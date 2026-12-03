// Dice physics (cannon-es), adapted from the v1 build (the one part that felt right).
// The v1 feel constants are kept as-is: gravity 45, dice/ground friction 0.3 restitution 0.35,
// dice/dice 0.22/0.38, walls 0.1/0.5, damping 0.08/0.12, sleep 0.06/0.5, throw speed 7+15e,
// spin 10+26e, loose-triangle release with a short dice-vs-dice ignore window.
// What changed: the arena is a cardboard rectangle centred on the origin with low invisible
// walls around it, and throws can come from any point/direction (player near edge or a rival seat).
// Pass 1: several dice *sets* (3 dice each) can be in the air at once (rollMany), single dice of a
// set can be re-rolled (rerollDice), and table modifiers exist (friction/slip, a sticky zone that
// counts as cocked, pools that swallow dice, wind/jitter forces, a basketball body). With no
// modifiers active, set 0 behaves exactly like the original single-set simulation.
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
const BASE_FRICTION = 0.3;

// collision groups
export const G_GROUND = 1, G_DICE = 2, G_BALL = 4, G_WALL = 8;
const MASK_DICE = G_GROUND | G_DICE | G_BALL | G_WALL;
const MASK_DICE_LOOSE = G_GROUND | G_BALL | G_WALL; // first 0.12 s after release: ignore other dice

function inPoly(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (((a[1] > z) !== (b[1] > z)) && (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])) c = !c;
  }
  return c;
}

export class DicePhysics {
  // halfW / halfD: half-size of the cardboard in die units.
  // margin: distance from the board edge to the invisible walls (x = both sides).
  constructor({ halfW = 7, halfD = 5, margin = { x: 2, far: 1.0, near: 1.8 }, wallH = 9, ceiling = 9, onImpact, onPool } = {}) {
    this.onImpact = onImpact || (() => {});
    this.onPool = onPool || (() => {});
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
    this.mBall = new CANNON.Material('ball');
    this.cmGround = new CANNON.ContactMaterial(this.mDice, this.mGround, { friction: BASE_FRICTION, restitution: 0.35 });
    w.addContactMaterial(this.cmGround);
    w.addContactMaterial(new CANNON.ContactMaterial(this.mDice, this.mDice, { friction: 0.22, restitution: 0.38 }));
    w.addContactMaterial(new CANNON.ContactMaterial(this.mDice, this.mWall, { friction: 0.1, restitution: 0.5 }));
    w.addContactMaterial(new CANNON.ContactMaterial(this.mBall, this.mGround, { friction: 0.5, restitution: 0.8 }));
    w.addContactMaterial(new CANNON.ContactMaterial(this.mBall, this.mDice, { friction: 0.2, restitution: 0.55 }));

    this._buildArena();
    this.sets = [];
    this.ensureSet(0);
    this.dice = this.sets[0].dice;       // set 0 = the classic single roll (player / rollFor)
    this.time = 0;
    this.mods = { friction: BASE_FRICTION, slip: 0 };
    this.sticky = null;   // {x, z, r} die units: a die resting inside counts as cocked
    this.pools = [];      // polygons [[x,z],...] die units: dice landing inside sink (offBoard)
    this.zones = {};      // name -> polygon (die units); results report which dice rest inside
    this.forces = [];     // {until, fn(body, dt, set)} applied to dice of rolling sets
    this.balls = [];
  }

  _staticBody(shape, pos, euler, material, kind, group = G_GROUND) {
    const b = new CANNON.Body({ mass: 0, material, type: CANNON.Body.STATIC, collisionFilterGroup: group });
    b.addShape(shape);
    b.position.set(pos[0], pos[1], pos[2]);
    if (euler) b.quaternion.setFromEuler(euler[0], euler[1], euler[2]);
    b.userData = { kind };
    this.world.addBody(b);
    return b;
  }

  _buildArena() {
    const A = this.arena;
    this._staticBody(new CANNON.Plane(), [0, 0, 0], [-Math.PI / 2, 0, 0], this.mGround, 'ground', G_GROUND);
    // invisible walls (finite boxes) + ceiling: dice can never leave the visible yard
    const t = 0.5, h = A.wallH;
    const lenX = A.xWall + 2, lenZ = (A.zFront - A.zBack) / 2 + 2, midZ = (A.zFront + A.zBack) / 2;
    this._staticBody(new CANNON.Box(new CANNON.Vec3(t, h / 2, lenZ)), [-A.xWall - t, h / 2, midZ], null, this.mWall, 'wall', G_WALL);
    this._staticBody(new CANNON.Box(new CANNON.Vec3(t, h / 2, lenZ)), [A.xWall + t, h / 2, midZ], null, this.mWall, 'wall', G_WALL);
    this._staticBody(new CANNON.Box(new CANNON.Vec3(lenX, h / 2, t)), [0, h / 2, A.zBack - t], null, this.mWall, 'wall', G_WALL);
    this._staticBody(new CANNON.Box(new CANNON.Vec3(lenX, h / 2, t)), [0, h / 2, A.zFront + t], null, this.mWall, 'wall', G_WALL);
    this._staticBody(new CANNON.Plane(), [0, A.ceiling, 0], [Math.PI / 2, 0, 0], this.mWall, 'wall', G_WALL);
  }

  ensureSet(k) {
    while (this.sets.length <= k) {
      const si = this.sets.length;
      const S = { index: si, dice: [], active: false, resolve: null, throwTime: -1e9, stillTime: 0, nudges: 0, holdUntil: 0 };
      for (let i = 0; i < 3; i++) S.dice.push(this._makeDie(si, i));
      this.sets.push(S);
    }
    return this.sets[k];
  }

  _makeDie(si, i) {
    const b = new CANNON.Body({
      mass: 1,
      material: this.mDice,
      shape: new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF)),
      linearDamping: 0.08,
      angularDamping: 0.12,
      allowSleep: true,
      collisionFilterGroup: G_DICE,
      collisionFilterMask: MASK_DICE,
      sleepSpeedLimit: 0.06,
      sleepTimeLimit: 0.5,
    });
    b.userData = { kind: 'dice', index: i, set: si };
    b.addEventListener('collide', (e) => this._collide(b, e));
    this._parkBody(b, si, i);
    this.world.addBody(b);
    return b;
  }

  _parkBody(b, si, i) {
    b.type = CANNON.Body.STATIC; // parked until thrown
    b.velocity.setZero(); b.angularVelocity.setZero();
    b.position.set(si * 4, -50 - i * 3, 0);
  }

  onBoard(p, inset = 0) { return Math.abs(p.x) <= this.halfW - inset && Math.abs(p.z) <= this.halfD - inset; }

  _collide(self, e) {
    const S = this.sets[self.userData.set];
    if (!S || !S.active) return;
    const other = e.body;
    const kind = other.userData ? other.userData.kind : 'ground';
    if (kind === 'dice' && other.id < self.id && this.sets[other.userData.set] && this.sets[other.userData.set].active) return; // report dice-dice once
    let v = 0;
    try { v = Math.abs(e.contact.getImpactVelocityAlongNormal()); } catch (_) { v = 0; }
    if (v < 1.2) return; // skip tiny contacts / resting jitter
    const p = self.position;
    const surface = kind === 'ground' ? (this.onBoard(p) ? 'cardboard' : 'concrete') : kind;
    this.onImpact({ v, kind, surface, index: self.userData.index, set: self.userData.set, time: this.time, pos: { x: p.x, y: p.y, z: p.z } });
  }

  // Player throw from the near edge (towards -z). energy 0..1 (shake strength), aim -1..1.
  // Mapped into the v1 energy range that keeps most throws on this (bigger) cardboard:
  // a lazy throw still tumbles, a wild one risks sailing off the far edge.
  throwPlayer(energy, { aim = 0, rng = Math.random, set = 0 } = {}) {
    const e = 0.22 + 0.6 * Math.min(1, Math.max(0, energy));
    return this.throwSet(set, e, { speedScale: 0.75,
      origin: { x: aim * 1.2 + (rng() - 0.5) * 0.8, y: 1.3, z: this.halfD + 1.1 },
      dir: { x: 0, z: -1 }, aim, rng,
    });
  }

  // Rival throw from a seat position (die units, ground plane). Released just outside the board
  // edge nearest the seat, aimed roughly at the board centre.
  throwFromSeat(seat, energy, { rng = Math.random, speedScale = null, set = 0 } = {}) {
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
    return this.throwSet(set, energy, { origin: { x: ox, y: 1.3, z: oz }, dir, rng, speedScale: speedScale ?? (across > 12 ? 0.6 : 0.5) });
  }

  // Throw set 0 (classic API).
  throw(energy, opts = {}) { return this.throwSet(0, energy, opts); }

  // ---- the player's skill throw ------------------------------------------------------------
  // Dice in the hand: orientations that the shake keeps jumbling (random at pick-up).
  pickUp(set = 0, rng = Math.random) {
    const S = this.ensureSet(set);
    S.hand = S.dice.map(() => new CANNON.Quaternion().setFromEuler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2));
    S.spinBias = new CANNON.Vec3(0, 0, 0);
  }
  // one shake jolt: rotate each die in the hand by a random amount (bigger jolt = bigger tumble);
  // dir {x,y,z} (optional) biases the spin axis the dice leave the hand with
  jumble(set = 0, amount = 0.5, dir = null, rng = Math.random) {
    const S = this.ensureSet(set);
    if (!S.hand) this.pickUp(set, rng);
    const q = new CANNON.Quaternion(), ax = new CANNON.Vec3();
    for (const h of S.hand) {
      ax.set(rng() - 0.5, rng() - 0.5, rng() - 0.5); if (ax.lengthSquared() < 1e-6) ax.set(1, 0, 0); ax.normalize();
      q.setFromAxisAngle(ax, (0.3 + rng()) * Math.PI * Math.min(1.5, amount));
      h.copy(q.mult(h)); h.normalize();
    }
    if (dir) { S.spinBias.x += dir.x * amount; S.spinBias.y += (dir.y || 0) * amount; S.spinBias.z += dir.z * amount; S.spinBias.scale(0.9, S.spinBias); }
  }
  // Release the hand with flick parameters (flick.js flickThrow): fwd die units/s, yaw rad,
  // up (launch vertical speed), curve -1..1 (side spin/hook), spin (tumble rad/s). Same loose
  // triangle + noise as every other throw; the physics decides everything after release.
  throwFlick({ fwd, yaw = 0, up = 3, curve = 0, spin = 18 }, { rng = Math.random, set = 0, originX = 0 } = {}) {
    const S = this.ensureSet(set);
    if (S.resolve) this.parkSet(set);
    const hand = S.hand, bias = S.spinBias;
    const dx = Math.sin(yaw), dz = -Math.cos(yaw);
    const sx = -dz, sz = dx;
    const origin = { x: originX + (rng() - 0.5) * 0.6, y: 1.3, z: this.halfD + 1.1 };
    S.dice.forEach((b, i) => {
      b.type = CANNON.Body.DYNAMIC;
      b.mass = 1;
      b.updateMassProperties();
      const lat = [-0.9, 0.9, 0][i] + (rng() - 0.5) * 0.25;
      const fwdOff = (i === 2 ? 0.35 : -0.35) + (rng() - 0.5) * 0.2;
      b.position.set(origin.x + sx * lat + dx * fwdOff, origin.y + (i === 2 ? 1.0 : 0) + rng() * 0.3, origin.z + sz * lat + dz * fwdOff);
      b.collisionFilterMask = MASK_DICE_LOOSE;
      if (hand && hand[i]) b.quaternion.copy(hand[i]);
      else b.quaternion.setFromEuler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2);
      const side = -lat * (0.15 + rng() * 0.25) + curve * 1.6 + (rng() - 0.5) * 1.4;
      const fw = Math.max(0, fwd) * (0.88 + rng() * 0.24);
      b.velocity.set(dx * fw + sx * side, up + rng() * 1.2, dz * fw + sz * side);
      const bx = bias ? Math.max(-1, Math.min(1, bias.x)) : 0, bz = bias ? Math.max(-1, Math.min(1, bias.z)) : 0;
      b.angularVelocity.set((rng() - 0.5 + bz * 0.35) * 2 * spin, (rng() - 0.5) * spin - curve * 12, (rng() - 0.5 - bx * 0.35) * 2 * spin);
      b.force.setZero(); b.torque.setZero();
      b.wakeUp();
    });
    S.hand = null;
    S.active = true;
    S.throwTime = this.time;
    S.stillTime = 0;
    S.nudges = 0;
    S.holdUntil = 0;
    S.loose = true;
    return new Promise((resolve) => { S.resolve = resolve; });
  }

  // Throw all three dice of set k from `origin` along horizontal direction `dir` ({x,z}, normalised).
  // energy 0..1 (weak throws still tumble). aim -1..1 sideways bias. Returns a promise of
  // { faces, cocked, offBoard, reason } once everything has settled.
  throwSet(k, energy, { origin, dir, rng = Math.random, aim = 0, speedScale = 1 } = {}) {
    const S = this.ensureSet(k);
    if (S.resolve) this.parkSet(k);
    const e = Math.min(1, Math.max(0.18, energy));
    aim = Math.max(-1, Math.min(1, aim || 0));
    const dx = dir.x, dz = dir.z;
    const sx = -dz, sz = dx; // sideways (right of dir)
    const speed = (7 + e * 15) * speedScale; // forward units/s (v1)
    const spin = 10 + e * 26;                // rad/s (v1)
    S.dice.forEach((b, i) => {
      b.type = CANNON.Body.DYNAMIC;
      b.mass = 1;
      b.updateMassProperties();
      // loose triangle, like dice leaving a cupped hand
      const lat = [-0.9, 0.9, 0][i] + (rng() - 0.5) * 0.25;
      const fwd = (i === 2 ? 0.35 : -0.35) + (rng() - 0.5) * 0.2;
      b.position.set(origin.x + sx * lat + dx * fwd, origin.y + (i === 2 ? 1.0 : 0) + rng() * 0.3, origin.z + sz * lat + dz * fwd);
      b.collisionFilterMask = MASK_DICE_LOOSE; // ignore each other briefly so they don't explode out of the hand
      b.quaternion.setFromEuler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2);
      // v1: slight pull towards the throw line + aim + noise
      const side = -lat * (0.15 + rng() * 0.25) + aim * (2.2 + e * 2.5) + (rng() - 0.5) * 1.6;
      const fw = speed * (0.85 + rng() * 0.3);
      b.velocity.set(dx * fw + sx * side, 1.5 + rng() * 3 + e * 2, dz * fw + sz * side);
      b.angularVelocity.set((rng() - 0.5) * 2 * spin, (rng() - 0.5) * spin, (rng() - 0.5) * 2 * spin);
      b.force.setZero(); b.torque.setZero();
      b.wakeUp();
    });
    S.active = true;
    S.throwTime = this.time;
    S.stillTime = 0;
    S.nudges = 0;
    S.holdUntil = 0;
    S.loose = true;
    return new Promise((resolve) => { S.resolve = resolve; });
  }

  // Re-roll some dice of a settled (or settling) set, in place. style:
  //  'hop'   - the die jumps straight up with a wild spin (blessed auto re-roll, whistle, jinx)
  //  'sweep' - shoved sideways along the board, tumbling (broom); opts.dir {x,z} = push direction
  //  'blink' - teleported up with a random orientation and dropped (glitch)
  // Resolves like a throw with the re-read result of the whole set.
  reroll(k, indices, { style = 'hop', dir = null, rng = Math.random } = {}) {
    const S = this.sets[k];
    if (!S || S.dice[0].type === CANNON.Body.STATIC) return Promise.resolve(null);
    if (S.resolve) { const r = S.resolve; S.resolve = null; r({ ...this.read(k), reason: 'interrupted' }); }
    const idx = (indices || []).filter((i) => i >= 0 && i < 3);
    for (const i of idx) {
      const b = S.dice[i];
      const p = b.position;
      // bias towards the middle of the board so a re-roll rarely leaves it
      let cx = -p.x, cz = -p.z; const L = Math.hypot(cx, cz) || 1; cx /= L; cz /= L;
      const spin = 20 + rng() * 12;
      b.wakeUp();
      if (style === 'sweep') {
        let ux = dir ? dir.x : cx, uz = dir ? dir.z : cz; const UL = Math.hypot(ux, uz) || 1; ux /= UL; uz /= UL;
        // keep the shove from launching it off the far side: scale with the room ahead
        const room = Math.min(Math.abs(ux) > 1e-3 ? (this.halfW - Math.sign(ux) * p.x) / Math.abs(ux) : 99,
                              Math.abs(uz) > 1e-3 ? (this.halfD - Math.sign(uz) * p.z) / Math.abs(uz) : 99);
        const sp = Math.max(4.5, Math.min(10, 3 + room * 0.75)) * (0.85 + rng() * 0.3);
        b.velocity.set(ux * sp + (rng() - 0.5) * 1.2, 3 + rng() * 2.5, uz * sp + (rng() - 0.5) * 1.2);
        // tumbling about the axis perpendicular to the push, plus noise
        b.angularVelocity.set(uz * spin + (rng() - 0.5) * 10, (rng() - 0.5) * 12, -ux * spin + (rng() - 0.5) * 10);
      } else if (style === 'blink') {
        p.set(p.x + cx * 0.8 + (rng() - 0.5), 2.6 + rng() * 0.8, p.z + cz * 0.8 + (rng() - 0.5));
        b.quaternion.setFromEuler(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2);
        b.velocity.set(cx * 1.5 + (rng() - 0.5) * 2, 2 + rng() * 2, cz * 1.5 + (rng() - 0.5) * 2);
        b.angularVelocity.set((rng() - 0.5) * 2 * spin, (rng() - 0.5) * spin, (rng() - 0.5) * 2 * spin);
      } else { // hop: straight up, random orientation mid-air, moderate spin (big spin turns into
        // sideways skids on landing and throws the die off the board)
        const out = Math.max(0, Math.hypot(p.x / this.halfW, p.z / this.halfD) - 0.3);
        const hs = 0.5 + rng() * 0.8 + out * 3;
        b.velocity.set(cx * hs + (rng() - 0.5) * 0.8, 12 + rng() * 2.5, cz * hs + (rng() - 0.5) * 0.8);
        const sp2 = 9 + rng() * 6;
        b.angularVelocity.set((rng() - 0.5) * 2 * sp2, (rng() - 0.5) * sp2, (rng() - 0.5) * 2 * sp2);
      }
    }
    for (const b of S.dice) b.wakeUp();
    S.active = true;
    S.throwTime = this.time;
    S.stillTime = 0;
    S.nudges = 0;
    S.loose = false;
    return new Promise((resolve) => { S.resolve = resolve; });
  }

  // Hide dice (picked up). Physics stops simulating them. No argument = every set.
  park(k) {
    if (k == null) { for (let i = 0; i < this.sets.length; i++) this.parkSet(i); return; }
    this.parkSet(k);
  }

  parkSet(k) {
    const S = this.sets[k];
    if (!S) return;
    S.active = false;
    if (S.resolve) { const r = S.resolve; S.resolve = null; r({ faces: [0, 0, 0], cocked: true, offBoard: true, reason: 'parked' }); }
    S.dice.forEach((b, i) => this._parkBody(b, k, i));
  }

  setParked(k) { const S = this.sets[k]; return !S || S.dice[0].position.y < -20; }
  get parked() { return this.sets.every((S, k) => this.setParked(k)); }
  get active() { return this.sets.some((S) => S.active); }
  get throwTime() { let t = -1e9; for (const S of this.sets) if (S.active || S.dice[0].position.y > -20) t = Math.max(t, S.throwTime); return t; }

  // Max linear speed of the dice (for the camera to ease in as they slow).
  maxSpeed(k) {
    let m = 0;
    const sets = k == null ? this.sets : [this.sets[k]].filter(Boolean);
    for (const S of sets) for (const b of S.dice) if (b.position.y > -20) m = Math.max(m, b.velocity.length());
    return m;
  }

  // ---- table modifiers -------------------------------------------------------------------
  // friction: dice/cardboard friction coefficient (default 0.3). slip 0..1: wet/slippery on top.
  // cannon-es caps friction *impulses* per step with a force-sized limit, so friction is effectively
  // very strong: anything >= ~0.06 feels the same and dice only start to slide below ~0.02. Hence the
  // exponential slip curve: slip 0.5 -> x0.115 (~0.035), 0.8 -> x0.03 (~0.01), 1 -> x0.013 (~0.004).
  setMods({ friction = BASE_FRICTION, slip = 0 } = {}) {
    this.mods = { friction, slip: Math.max(0, Math.min(1, slip)) };
    this.cmGround.friction = Math.max(0.002, friction * Math.pow(0.0133, this.mods.slip));
  }

  setSticky(zone) { this.sticky = zone && zone.r > 0 ? { x: zone.x, z: zone.z, r: zone.r } : null; }

  // Push dice of every rolling set for `dur` seconds; fn(body, dt, set). Rolls wait for it to end.
  addForce(dur, fn) {
    const until = this.time + dur;
    this.forces.push({ until, fn });
    this.holdRolling(dur);
  }
  // keep rolling sets from resolving for `dur` seconds (an outside disturbance is on its way)
  holdRolling(dur) { for (const S of this.sets) if (S.active) S.holdUntil = Math.max(S.holdUntil, this.time + dur); }
  rollingSets() { return this.sets.filter((S) => S.active); }

  // Basketball: enters from one side, bounces across the board (collides with ground + dice, not
  // walls) and leaves. target {x,z} die units (where the first bounce lands).
  launchBall({ target = { x: 0, z: 0 }, side = 1, radius = 1.2, speed = 17, rng = Math.random } = {}) {
    const b = new CANNON.Body({ mass: 0.9, material: this.mBall, shape: new CANNON.Sphere(radius),
      linearDamping: 0.05, angularDamping: 0.1, collisionFilterGroup: G_BALL, collisionFilterMask: G_GROUND | G_DICE, allowSleep: false });
    const startX = side * (this.arena.xWall + 4), startY = 5.5 + rng();
    const startZ = target.z + (rng() - 0.5) * 3;
    const dx = target.x - startX, dz = target.z - startZ, L = Math.hypot(dx, dz) || 1;
    const t = L / speed;
    b.position.set(startX, startY, startZ);
    b.velocity.set(dx / L * speed, (radius - startY + 22.5 * t * t) / t, dz / L * speed);
    b.angularVelocity.set((rng() - 0.5) * 6, (rng() - 0.5) * 6, -side * 12);
    b.userData = { kind: 'ball', born: this.time };
    b.addEventListener('collide', (e) => {
      let v = 0; try { v = Math.abs(e.contact.getImpactVelocityAlongNormal()); } catch (_) {}
      const kind = e.body.userData ? e.body.userData.kind : 'ground';
      if (v > 1.5) this.onImpact({ v, kind: 'ball', surface: kind === 'dice' ? 'dice' : 'ball', index: -1, set: -1, ball: true, time: this.time, pos: { x: b.position.x, y: b.position.y, z: b.position.z } });
    });
    this.world.addBody(b);
    this.balls.push(b);
    this.holdRolling(2.4);
    return b;
  }

  _updateBalls() {
    const A = this.arena;
    for (const b of this.balls.slice()) {
      const p = b.position;
      if (this.time - b.userData.born > 3.2 || Math.abs(p.x) > A.xWall + 9 || p.z < A.zBack - 10 || p.z > A.zFront + 10 || p.y < -3) {
        this.world.removeBody(b); this.balls.splice(this.balls.indexOf(b), 1); b.userData.gone = true;
      }
    }
  }

  step(dt) {
    this.time += dt;
    // outside forces / sticky sauce act on the dice of rolling sets
    const rolling = this.sets.filter((S) => S.active);
    if (rolling.length) {
      this.forces = this.forces.filter((f) => f.until > this.time);
      for (const S of rolling) {
        for (const b of S.dice) {
          if (b.type === CANNON.Body.STATIC) continue;
          for (const f of this.forces) f.fn(b, dt, S);
          const st = this.sticky;
          if (st && b.position.y < 0.8 && Math.hypot(b.position.x - st.x, b.position.z - st.z) < st.r) {
            const k = Math.exp(-dt * 7);
            b.velocity.x *= k; b.velocity.z *= k; b.angularVelocity.scale(k, b.angularVelocity);
          }
        }
      }
    } else if (this.forces.length) this.forces = this.forces.filter((f) => f.until > this.time);
    this.world.step(1 / 60, Math.min(dt, 0.1), 5);
    if (this.balls.length) this._updateBalls();
    for (const S of rolling) this._checkSet(S, dt);
  }

  _checkSet(S, dt) {
    if (!S.active || !S.resolve) return;
    const t = this.time - S.throwTime;
    const A = this.arena;
    if (S.loose && t > 0.12) { for (const b of S.dice) b.collisionFilterMask = MASK_DICE; S.loose = false; }
    let moving = false, out = false;
    for (let i = 0; i < 3; i++) {
      const b = S.dice[i];
      const p = b.position;
      if (this.pools.length && p.y < 1.4 && p.y > -1 && !this.onBoard(p)) {
        for (const poly of this.pools) if (inPoly(p.x, p.z, poly)) {
          this.onPool({ set: S.index, index: i, pos: { x: p.x, y: p.y, z: p.z } });
          const faces = this.read(S.index).faces;
          b.type = CANNON.Body.STATIC; b.velocity.setZero(); b.angularVelocity.setZero(); p.set(S.index * 4 + i, -40, 0);
          return this._finish(S, { faces, cocked: true, offBoard: true, outside: true, reason: 'pool', pool: [i], sticky: [], zones: {} });
        }
      }
      if (p.y < -2 || Math.abs(p.x) > A.xWall + 1 || p.z < A.zBack - 1 || p.z > A.zFront + 1) out = true;
      if (b.sleepState !== CANNON.Body.SLEEPING &&
          (b.velocity.lengthSquared() > 0.02 || b.angularVelocity.lengthSquared() > 0.05)) moving = true;
    }
    if (out) return this._finish(S, { ...this.read(S.index), cocked: true, offBoard: true, reason: 'out' });
    if (this.time < S.holdUntil) { S.stillTime = 0; if (t > 9) return this._finish(S, { ...this.read(S.index), cocked: true, offBoard: true, reason: 'timeout' }); return; }
    if (!moving && t > 0.4) {
      S.stillTime += dt;
      if (S.stillTime > 0.3) {
        const res = this.read(S.index);
        // a die asleep on an edge / propped on an invisible wall feels unfair: settle nudge
        if (res.cocked && res.reason !== 'sticky' && S.nudges < 3 && t < 7 && this._nudgeLeaners(S)) { S.nudges++; S.stillTime = 0; return; }
        return this._finish(S, res);
      }
    } else S.stillTime = 0;
    if (t > 8) return this._finish(S, { ...this.read(S.index), cocked: true, offBoard: true, reason: 'timeout' });
  }

  _nudgeLeaners(S) {
    const A = this.arena;
    let any = false;
    for (const b of S.dice) {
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

  _finish(S, res) {
    const r = S.resolve;
    S.resolve = null;
    S.active = false;
    if (!res.faces) res.faces = [0, 0, 0];
    r && r(res);
  }

  // Which face points up for each die; cocked if none within 25 deg, or resting on another die,
  // or resting in the sticky zone. offBoard if any die's centre rests outside the cardboard
  // rectangle (cocked also counts as a no-roll, so it is folded into offBoard; `cocked` is
  // reported separately too). zones: {name: [die indices resting inside that polygon]}.
  read(k = 0) {
    const S = this.sets[k] || this.sets[0];
    const faces = [];
    let cocked = false, off = false, reason = '';
    const sticky = [], zones = {};
    const tmp = new CANNON.Vec3();
    S.dice.forEach((b, i) => {
      let best = -2, bestI = 0;
      AXES.forEach((ax, j) => {
        b.quaternion.vmult(ax, tmp);
        if (tmp.y > best) { best = tmp.y; bestI = j; }
      });
      faces.push(FACE_VALUES[bestI]);
      if (best < COCKED_COS) { cocked = true; reason = 'cocked'; }
      else if (b.position.y > HALF + 0.35) { cocked = true; reason = 'stacked'; }
      if (!this.onBoard(b.position)) { off = true; reason = reason || 'offBoard'; }
      const st = this.sticky;
      if (st && Math.hypot(b.position.x - st.x, b.position.z - st.z) < st.r) { sticky.push(i); cocked = true; reason = reason || 'sticky'; }
      for (const [name, poly] of Object.entries(this.zones)) if (inPoly(b.position.x, b.position.z, poly)) (zones[name] = zones[name] || []).push(i);
    });
    return { faces, cocked, offBoard: off || cocked, outside: off, reason, sticky, zones };
  }
}
