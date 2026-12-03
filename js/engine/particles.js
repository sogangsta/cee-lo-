// Cheap camera-facing particle quads (one instanced draw per system). Works in the 3D scene
// (metres) and in the backdrop scene (image pixels, ortho camera), since billboarding happens in
// view space. Each particle: position/velocity/accel/drag, size (start -> end), rotation, alpha
// envelope (fadeIn/fadeOut), atlas frame (optionally animated), tint colour.
import * as THREE from '../../vendor/three.module.js';

const VS = `
attribute vec3 iPos; attribute vec2 iSize; attribute float iRot; attribute float iAlpha; attribute float iFrame; attribute vec3 iColor;
uniform float uFrames;
varying vec2 vUv; varying float vAlpha; varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iRot), s = sin(iRot);
  vec2 q = position.xy * iSize;
  mv.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  gl_Position = projectionMatrix * mv;
  vUv = vec2((uv.x + iFrame) / uFrames, uv.y);
  vAlpha = iAlpha; vColor = iColor;
}`;
const FS = `
uniform sampler2D map;
varying vec2 vUv; varying float vAlpha; varying vec3 vColor;
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(t.rgb * vColor, a);
  #include <colorspace_fragment>
}`;

export class Particles {
  constructor(tex, { max = 128, additive = false, depthTest = true, renderOrder = 6, frames = null } = {}) {
    this.max = max;
    this.frames = frames || (tex.userData && tex.userData.frames) || 1;
    this.aspect = (tex.userData && tex.userData.aspect) || 1;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('uv', base.attributes.uv);
    const mk = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
    this.a = { iPos: mk(3), iSize: mk(2), iRot: mk(1), iAlpha: mk(1), iFrame: mk(1), iColor: mk(3) };
    for (const [k, v] of Object.entries(this.a)) g.setAttribute(k, v);
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uFrames: { value: this.frames } },
      vertexShader: VS, fragmentShader: FS,
      transparent: true, depthWrite: false, depthTest,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.list = [];
  }
  // o: {x,y,z, vx,vy,vz, ax,ay,az, drag, size, size1, aspect, w, h, rot, vr, alpha, life, fadeIn, fadeOut,
  //     frame, fps, color:[r,g,b] (linear 0..1), hold (stay until released), update(p, dt)}
  spawn(o) {
    if (this.list.length >= this.max) this.list.shift();
    const p = Object.assign({ age: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, drag: 0,
      size: 0.1, size1: null, aspect: this.aspect, rot: 0, vr: 0, alpha: 1, fadeIn: 0.06, fadeOut: 0.3, frame: 0, fps: 0, color: null, hold: false }, o);
    this.list.push(p);
    return p;
  }
  clear() { this.list.length = 0; this.geo.instanceCount = 0; }
  release(fn) { for (const p of this.list) if (!fn || fn(p)) { p.hold = false; p.life = p.age + (p.releaseLife || 0.6); p.fadeOut = Math.min(p.fadeOut, p.releaseLife || 0.6); } }
  update(dt) {
    const a = this.a;
    let n = 0;
    const keep = [];
    for (const p of this.list) {
      p.age += dt;
      if (!p.hold && p.age >= p.life) continue;
      keep.push(p);
      p.vx += p.ax * dt; p.vy += p.ay * dt; p.vz += p.az * dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.vr * dt;
      if (p.update) p.update(p, dt);
      const k = p.hold ? Math.min(1, p.age / Math.max(0.001, p.life)) : p.age / p.life;
      const s = p.size1 == null ? p.size : p.size + (p.size1 - p.size) * k;
      let al = p.alpha * Math.min(1, p.age / Math.max(0.001, p.fadeIn));
      if (!p.hold) al *= Math.min(1, (p.life - p.age) / Math.max(0.001, p.fadeOut));
      if (n >= this.max) break;
      a.iPos.array[n * 3] = p.x; a.iPos.array[n * 3 + 1] = p.y; a.iPos.array[n * 3 + 2] = p.z;
      a.iSize.array[n * 2] = p.w != null ? p.w : s * p.aspect; a.iSize.array[n * 2 + 1] = p.h != null ? p.h : s;
      a.iRot.array[n] = p.rot;
      a.iAlpha.array[n] = Math.max(0, al);
      const fr = p.fps ? Math.floor(p.age * p.fps + p.frame) % this.frames : p.frame;
      a.iFrame.array[n] = fr;
      const c = p.color;
      a.iColor.array[n * 3] = c ? c[0] : 1; a.iColor.array[n * 3 + 1] = c ? c[1] : 1; a.iColor.array[n * 3 + 2] = c ? c[2] : 1;
      n++;
    }
    this.list = keep;
    this.geo.instanceCount = n;
    for (const v of Object.values(a)) v.needsUpdate = true;
    this.mesh.visible = n > 0;
  }
}

// hex -> linear rgb triple for particle tints
const _c = new THREE.Color();
export function lin(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }
