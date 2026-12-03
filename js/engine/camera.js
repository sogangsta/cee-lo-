// Camera solve: find a pinhole camera (focal length + pose) that maps a real W x D metre
// rectangle on the ground (y=0, centred on origin, near edge at +z) onto the 4 painted
// cardboard corners in the level image. Levenberg-Marquardt over 7 params:
//   [f, yaw, pitch, roll, Cx, Cy, Cz]  (Euler order YXZ, three.js camera convention, looks down -Z)
import * as THREE from '../../vendor/three.module.js';

const _m = new THREE.Matrix4();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

function rotFromParams(p) {
  _e.set(p[2], p[1], p[3], 'YXZ');
  _m.makeRotationFromEuler(_e);
  return _m.elements.slice(); // column-major 4x4
}

// project world point with params -> image px
export function projectParams(p, P, imgW, imgH) {
  const e = rotFromParams(p);
  const dx = P[0] - p[4], dy = P[1] - p[5], dz = P[2] - p[6];
  // camera-space = R^T * d ; R columns are e[0..2], e[4..6], e[8..10]
  const qx = e[0] * dx + e[1] * dy + e[2] * dz;
  const qy = e[4] * dx + e[5] * dy + e[6] * dz;
  const qz = e[8] * dx + e[9] * dy + e[10] * dz;
  const zf = -qz;
  return [imgW / 2 + p[0] * qx / zf, imgH / 2 - p[0] * qy / zf, zf];
}

function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-12) return null;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = M[r][c] / d;
      for (let k2 = c; k2 <= n; k2++) M[r][k2] -= k * M[c][k2];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

// corners: [[FL],[FR],[NR],[NL]] image px. size: [W, D] metres.
export function solveCamera(corners, size, imgW, imgH) {
  const [W, D] = size;
  const world = [[-W / 2, 0, -D / 2], [W / 2, 0, -D / 2], [W / 2, 0, D / 2], [-W / 2, 0, D / 2]];
  const resid = (p) => {
    const r = [];
    for (let i = 0; i < 4; i++) {
      const [u, v, z] = projectParams(p, world[i], imgW, imgH);
      if (z <= 0.01) { r.push(1e4, 1e4); continue; }
      r.push(u - corners[i][0], v - corners[i][1]);
    }
    return r;
  };
  const cost = (r) => r.reduce((s, x) => s + x * x, 0);
  let best = null;
  // a few starts (focal length / distance) to avoid local minima
  for (const f0 of [0.6, 0.9, 1.3]) for (const dist of [1.0, 1.6]) {
    let p = [f0 * imgW, 0, -0.6, 0, 0, dist * 0.55, dist];
    let r = resid(p), c = cost(r), lam = 1e-2;
    for (let it = 0; it < 300; it++) {
      // numeric jacobian
      const J = [];
      for (let j = 0; j < 7; j++) {
        const h = j === 0 ? 1 : 1e-5;
        const q = p.slice(); q[j] += h;
        const rq = resid(q);
        J.push(rq.map((x, i) => (x - r[i]) / h));
      }
      const JtJ = [], Jtr = [];
      for (let a = 0; a < 7; a++) {
        JtJ.push([]);
        Jtr.push(J[a].reduce((s, x, i) => s + x * r[i], 0));
        for (let b = 0; b < 7; b++) JtJ[a].push(J[a].reduce((s, x, i) => s + x * J[b][i], 0));
      }
      // roll is weakly regularised towards 0 (a squatting player holds the phone level-ish)
      JtJ[3][3] += 2000; Jtr[3] += 2000 * p[3];
      let improved = false;
      for (let tries = 0; tries < 10; tries++) {
        const A = JtJ.map((row, i) => row.map((x, k) => x + (i === k ? lam * (x + 1e-9) : 0)));
        const dp = solveLinear(A, Jtr.map((x) => -x));
        if (!dp) { lam *= 10; continue; }
        const q = p.map((x, i) => x + dp[i]);
        if (q[0] < imgW * 0.2) q[0] = imgW * 0.2;
        const rq = resid(q), cq = cost(rq);
        if (cq < c) { p = q; r = rq; c = cq; lam = Math.max(1e-7, lam / 3); improved = true; break; }
        lam *= 4;
      }
      if (!improved || c < 1e-6) break;
    }
    if (!best || c < best.cost) best = { p, cost: c };
  }
  const p = best.p;
  const rms = Math.sqrt(best.cost / 8);
  return {
    focal: p[0],
    position: new THREE.Vector3(p[4], p[5], p[6]),
    quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(p[2], p[1], p[3], 'YXZ')),
    euler: { yaw: p[1], pitch: p[2], roll: p[3] },
    rms,
    params: p,
  };
}

// Configure a THREE.PerspectiveCamera for the solved intrinsics (full frame = level image).
export function applyCamera(cam, sol, imgW, imgH) {
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan((imgH / 2) / sol.focal));
  cam.aspect = imgW / imgH;
  cam.position.copy(sol.position);
  cam.quaternion.copy(sol.quaternion);
  cam.near = 0.02; cam.far = 60;
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
}
