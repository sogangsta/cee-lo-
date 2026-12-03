// Optional full-screen pass, only used while an effect needs it (glitch RGB split + block tears +
// scanlines for 'lag'/'glitch', a sine wobble for 'keys', a white flash). Otherwise the table
// renders straight to the canvas like before.
import * as THREE from '../../vendor/three.module.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = `
uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uSplit, uBlock, uScan, uWobble, uFlash, uTint;
uniform vec3 uTintColor;
varying vec2 vUv;
float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  uv.x += uWobble * 0.014 * sin(uv.y * 16.0 + uTime * 11.0);
  uv.y += uWobble * 0.010 * sin(uv.x * 12.0 + uTime * 8.0);
  float t = floor(uTime * 16.0);
  float by = floor(uv.y * 22.0);
  float r = rnd(vec2(by, t));
  if (r < uBlock * 0.4) uv.x += (rnd(vec2(by, t + 7.0)) - 0.5) * 0.16 * uBlock;
  float bx = floor(uv.x * 9.0);
  if (rnd(vec2(bx, t + by * 0.1)) < uBlock * 0.06) uv.y += (rnd(vec2(bx, t)) - 0.5) * 0.08;
  vec2 off = vec2(uSplit / uRes.x, uSplit * 0.35 / uRes.y) * (1.0 + 2.5 * step(0.75, r) * uBlock);
  vec3 c;
  c.r = texture2D(tDiffuse, clamp(uv + off, 0.001, 0.999)).r;
  c.g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
  c.b = texture2D(tDiffuse, clamp(uv - off, 0.001, 0.999)).b;
  float line = step(0.5, fract(gl_FragCoord.y / 4.0));
  c *= 1.0 - uScan * 0.22 * line;
  c += uBlock * 0.25 * step(0.985, rnd(vec2(floor(gl_FragCoord.y / 3.0), t))) ;
  c = mix(c, uTintColor, uTint);
  c = mix(c, vec3(1.0), uFlash);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export class Post {
  constructor() {
    this.u = {
      tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
      uSplit: { value: 0 }, uBlock: { value: 0 }, uScan: { value: 0 }, uWobble: { value: 0 }, uFlash: { value: 0 },
      uTint: { value: 0 }, uTintColor: { value: new THREE.Color(0x8a2be2) },
    };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false });
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    q.frustumCulled = false;
    this.scene.add(q);
    this.rt = null;
    this.failed = false;
    this._v = new THREE.Vector2();
  }
  get active() {
    if (this.failed) return false;
    const u = this.u;
    return u.uSplit.value > 0.01 || u.uBlock.value > 0.005 || u.uScan.value > 0.01 || u.uWobble.value > 0.005 || u.uFlash.value > 0.005 || u.uTint.value > 0.005;
  }
  begin(renderer) {
    renderer.getDrawingBufferSize(this._v);
    const w = Math.max(1, this._v.x), h = Math.max(1, this._v.y);
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) {
      if (this.rt) this.rt.dispose();
      this.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
      this.rt.texture.colorSpace = THREE.SRGBColorSpace;
      this.u.uRes.value.set(w, h);
    }
    renderer.setRenderTarget(this.rt);
  }
  end(renderer, t) {
    renderer.setRenderTarget(null);
    this.u.tDiffuse.value = this.rt.texture;
    this.u.uTime.value = t;
    renderer.render(this.scene, this.cam);
  }
}
