// Background partygoers: cut-outs (assets/crowd/crowd_{n}_{idle|cheer}.webp) planted on level
// crowd spots (level JSON "crowd": [{anchor_px:[x,y], height_px}] or [[x,y,h_px], …]); procedural
// silhouettes until art exists. setCrowd(n, mood) pops people in/out; they bop to the beat and
// react to moods: idle | bop | cheer | boo | laugh | gasp.
import * as THREE from '../../vendor/three.module.js';

const MOODS = ['idle', 'bop', 'cheer', 'boo', 'laugh', 'gasp'];
const SHIRTS = ['#8C6A7A', '#6FD3B4', '#E3A92B', '#FF3E9A', '#8A5A44', '#5B7DB1', '#C2B8A3', '#7B9E5A'];
const SKINS = ['#6B4632', '#8D5A3B', '#A66E48', '#C68B5E', '#4E3226', '#D9A57A'];
const HAIR = ['afro', 'cap', 'bun', 'flat', 'locs', 'bald', 'hat'];
async function getJSON(u) { try { const r = await fetch(u, { cache: 'no-cache' }); return r.ok ? await r.json() : null; } catch (_) { return null; } }
const texLoader = new THREE.TextureLoader();
const loadTex = (u) => new Promise((res) => texLoader.load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, () => res(null)));

// flat comic extra, 2 poses (0 idle, 1 cheer)
function silhouette(seed) {
  const W = 256, H = 512;
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H;
  const g = c.getContext('2d');
  const rr = (k) => { const x = Math.sin(seed * 31.7 + k * 12.9) * 43758.5; return x - Math.floor(x); };
  const shirt = SHIRTS[Math.floor(rr(1) * SHIRTS.length)], skin = SKINS[Math.floor(rr(2) * SKINS.length)];
  const pants = ['#2E3550', '#3B3B3B', '#6A5A4A', '#4A3B5A'][Math.floor(rr(3) * 4)];
  const hair = HAIR[Math.floor(rr(4) * HAIR.length)];
  const wide = 0.85 + rr(5) * 0.35, tall = 0.92 + rr(6) * 0.1;
  for (let pose = 0; pose < 2; pose++) {
    g.save(); g.translate(pose * W, 0);
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#111'; g.lineWidth = 9;
    const cx = W / 2, top = H * (1 - tall) + 20, headR = 34;
    const sh = top + headR * 2 + 14, hip = H * 0.6, foot = H - 10;
    const bw = 62 * wide;
    // legs
    g.fillStyle = pants;
    g.beginPath(); g.roundRect(cx - bw * 0.75, hip - 10, bw * 0.68, foot - hip, 14); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(cx + bw * 0.07, hip - 10, bw * 0.68, foot - hip, 14); g.fill(); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.ellipse(cx - bw * 0.42, foot - 4, bw * 0.48, 12, 0, 0, 6.283); g.ellipse(cx + bw * 0.42, foot - 4, bw * 0.48, 12, 0, 0, 6.283); g.fill();
    // arms
    const arm = (side) => {
      g.fillStyle = shirt;
      g.save(); g.translate(cx + side * bw * 0.95, sh + 16);
      g.rotate(pose ? side * (2.6 + rr(7) * 0.3) : side * 0.12);
      g.beginPath(); g.roundRect(-14, 0, 28, 150, 14); g.fill(); g.stroke();
      g.fillStyle = skin; g.beginPath(); g.arc(0, 158, 17, 0, 6.283); g.fill(); g.stroke();
      g.restore();
    };
    arm(-1); arm(1);
    // torso
    g.fillStyle = shirt;
    g.beginPath(); g.roundRect(cx - bw, sh, bw * 2, hip - sh + 18, 26); g.fill(); g.stroke();
    // halftone shade on torso
    g.save(); g.beginPath(); g.roundRect(cx - bw, sh, bw * 2, hip - sh + 18, 26); g.clip();
    g.fillStyle = 'rgba(17,17,17,0.22)';
    for (let y = sh; y < hip + 20; y += 9) for (let x = cx - bw + ((y / 9) % 2) * 4.5; x < cx + bw; x += 9) { const r = Math.max(0, (x - cx) / bw) * 3.4; if (r > 0.5) { g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); } }
    g.restore();
    // neck + head
    g.fillStyle = skin;
    g.beginPath(); g.roundRect(cx - 13, sh - 22, 26, 30, 8); g.fill(); g.stroke();
    g.beginPath(); g.arc(cx, top + headR, headR, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = '#111';
    if (hair === 'afro') { g.beginPath(); g.arc(cx, top + headR - 10, headR * 1.25, Math.PI * 0.95, Math.PI * 2.05); g.fill(); }
    else if (hair === 'cap') { g.beginPath(); g.arc(cx, top + headR - 4, headR + 2, Math.PI, 0); g.fill(); g.fillRect(cx, top + headR - 10, headR * 1.4, 10); }
    else if (hair === 'bun') { g.beginPath(); g.arc(cx, top + headR - 6, headR + 1, Math.PI, 0); g.fill(); g.beginPath(); g.arc(cx, top - 4, 18, 0, 6.283); g.fill(); }
    else if (hair === 'flat') { g.fillRect(cx - headR, top - 18, headR * 2, headR * 0.9); }
    else if (hair === 'locs') { g.beginPath(); g.arc(cx, top + headR - 6, headR + 3, Math.PI, 0); g.fill(); for (let k = -3; k <= 3; k++) g.fillRect(cx + k * 10 - 4, top + headR - 10, 8, 52 + Math.abs(k) * 4); }
    else if (hair === 'hat') { g.fillStyle = SHIRTS[Math.floor(rr(9) * SHIRTS.length)]; g.beginPath(); g.ellipse(cx, top + 14, headR * 1.6, 12, 0, 0, 6.283); g.fill(); g.stroke(); g.beginPath(); g.roundRect(cx - headR * 0.8, top - 26, headR * 1.6, 40, 8); g.fill(); g.stroke(); }
    // shades (everyone at a cookout has shades)
    if (rr(8) < 0.6) { g.fillStyle = '#111'; g.beginPath(); g.roundRect(cx - 27, top + headR - 8, 24, 13, 5); g.roundRect(cx + 3, top + headR - 8, 24, 13, 5); g.fill(); }
    // cheer: open mouth
    if (pose) { g.fillStyle = '#7A1E3A'; g.beginPath(); g.ellipse(cx, top + headR + 16, 10, 8, 0, 0, 6.283); g.fill(); }
    g.restore();
  }
  // placeholders recede: legs dissolve into the background, colours knocked back a little
  g.globalCompositeOperation = 'destination-out';
  const gr = g.createLinearGradient(0, H * 0.58, 0, H * 0.86);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = gr; g.fillRect(0, H * 0.58, W * 2, H * 0.42);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(140,106,122,0.25)'; g.fillRect(0, 0, W * 2, H);
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, frames: 2, w: W, h: H };
}

export async function createCrowd({ scene, level, imgToGround, camDepth, focal, cam, url, IW, IH, seatDefs, sfx, topY = null }) {
  // --- spots ---------------------------------------------------------------------------------
  let spots = [];
  for (const c of (Array.isArray(level.crowd) ? level.crowd : [])) {
    if (Array.isArray(c)) spots.push({ u: c[0], v: c[1], hpx: c[2] || null });
    else if (c && Array.isArray(c.anchor_px)) spots.push({ u: c.anchor_px[0], v: c.anchor_px[1], hpx: c.height_px || null, flip: !!c.flip });
  }
  if (!spots.length) {
    // fallback (level JSON has no "crowd" yet): a back row behind the rivals, over the board's width,
    // far enough back that a standing adult's head stays below `topY` (top of the frame on wide
    // screens) and they read as background (<= 26% of the image tall)
    const corners = level.cardboard.corners_px;
    const farY = Math.min(...corners.map((p) => p[1]));
    const fl = corners[0][0], fr = corners[1][0];
    const minHead = (topY ?? IH * 0.14) + IH * 0.015;
    let best = null;
    for (let v = farY - 10; v > IH * 0.15; v -= 5) {
      const p = imgToGround((fl + fr) / 2, v);
      if (!p) break;
      const hpx = 1.65 * focal / camDepth(p);
      if (hpx <= IH * 0.26 && v - hpx >= minHead) { best = v; break; }
    }
    const v = best || farY - IH * 0.12;
    spots = [-0.3, 1.3, 0.12, 0.88, 0.36, 0.64, -0.55, 1.55].map((k, i) => ({ u: fl + (fr - fl) * k, v: v - (i % 2) * 4, hpx: null }));
  }
  // --- art -----------------------------------------------------------------------------------
  // assets/crowd/crowd.json (any of):
  //   [{id:"crowd_1", idle:"assets/crowd/crowd_1_idle.webp" | {src,w,h,foot_px}, cheer: …}, …]
  //   {"crowd_1": {idle: …, cheer: …} | {poses:{idle, cheer}}, …}      (cast.json style)
  //   ["crowd_1", "crowd_2", …] | [1, 2, …]                             (conventional file names)
  // else assets/crowd/index.json (legacy list), else probe crowd_{n}_idle.webp for n = 1…12.
  const art = [];
  const pose = (p, fallbackSrc) => {
    if (!p) return fallbackSrc ? { src: fallbackSrc } : null;
    if (typeof p === 'string') return { src: p };
    return p.src ? p : null;
  };
  const conv = (id) => { const k = /^\d+$/.test(String(id)) ? `crowd_${id}` : String(id); return { id: k, idle: { src: `assets/crowd/${k}_idle.webp` }, cheer: { src: `assets/crowd/${k}_cheer.webp` } }; };
  let entries = null;
  const cj = await getJSON(url('assets/crowd/crowd.json'));
  if (Array.isArray(cj)) entries = cj.map((e) => (typeof e === 'string' || typeof e === 'number' ? conv(e) : e && { id: e.id || e.name, idle: pose(e.idle || (e.poses && e.poses.idle), e.src), cheer: pose(e.cheer || (e.poses && e.poses.cheer)) })).filter(Boolean);
  else if (cj && typeof cj === 'object') entries = Object.entries(cj).filter(([k]) => !k.startsWith('_')).map(([k, e]) => ({ id: k, idle: pose(e && (e.idle || (e.poses && e.poses.idle)), e && e.src), cheer: pose(e && (e.cheer || (e.poses && e.poses.cheer))) }));
  if (!entries) {
    const idx = await getJSON(url('assets/crowd/index.json'));
    if (Array.isArray(idx)) entries = idx.map(conv);
  }
  const loadPose = async (p) => { if (!p || !p.src) return null; const t = await loadTex(url(p.src)); return t ? { tex: t, w: p.w || t.image.width, h: p.h || t.image.height, foot: p.foot_px || null } : null; };
  if (entries) {
    const got = await Promise.all(entries.map(async (e) => { const idle = await loadPose(e.idle); if (!idle) return null; const cheer = await loadPose(e.cheer); return { idle, cheer: cheer || idle }; }));
    for (const g of got) if (g) art.push(g);
  } else {
    for (let n = 1; n <= 12; n++) {
      const idle = await loadPose({ src: `assets/crowd/crowd_${n}_idle.webp` });
      if (!idle) break;
      const cheer = await loadPose({ src: `assets/crowd/crowd_${n}_cheer.webp` });
      art.push({ idle, cheer: cheer || idle });
    }
  }
  // --- members -------------------------------------------------------------------------------
  const members = spots.map((s, i) => {
    const pos = imgToGround(s.u, s.v);
    if (!pos) return null;
    const H = s.hpx ? s.hpx * camDepth(pos) / focal : 1.65;
    let tex, aspect, foot = null, ph = 1;
    if (art.length) {
      // shuffle-free but spread: neighbours in the row get different people
      const a = art[(i * 5) % art.length];
      tex = { idle: a.idle.tex, cheer: a.cheer.tex };
      aspect = a.idle.w / a.idle.h;
      if (a.idle.foot) foot = [a.idle.foot[0] / a.idle.w, a.idle.foot[1] / a.idle.h];
    } else {
      const sil = silhouette(i + 1);
      const t0 = sil.tex, t1 = sil.tex.clone();
      t0.repeat.set(0.5, 1); t1.repeat.set(0.5, 1); t1.offset.set(0.5, 0); t1.needsUpdate = true;
      tex = { idle: t0, cheer: t1 }; aspect = sil.w / sil.h;
    }
    const mat = new THREE.MeshBasicMaterial({ map: tex.idle, transparent: true, alphaTest: 0.04, depthWrite: true, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(aspect, 1);
    // origin at the feet: foot_px when given, else bottom-centre
    if (foot) { ph = foot[1]; geo.translate((0.5 - foot[0]) * aspect, ph - 0.5, 0); } else geo.translate(0, 0.5, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    const group = new THREE.Group(); group.position.copy(pos); group.add(mesh); group.visible = false;
    scene.add(group);
    return { group, mesh, mat, tex, H, flip: s.flip || (i % 2 === 1), phase: Math.random() * 6.28, on: false, pop: 0, scale: 0, mood: 'bop', react: 0, delay: Math.random() * 0.12 };
  }).filter(Boolean);

  const st = { n: 0, mood: 'bop', moodT: 0 };
  function setCrowd(n, mood) {
    n = Math.max(0, Math.min(members.length, Math.round(n ?? st.n)));
    const prev = st.n;
    st.n = n;
    members.forEach((m, i) => { const on = i < n; if (on !== m.on) { m.on = on; m.pop = performance.now() / 1000 + (on ? i - prev : 0) * 0.08; } });
    if (mood && MOODS.includes(mood)) {
      st.mood = mood; st.moodT = performance.now() / 1000;
      for (const m of members) { m.mood = mood; m.react = st.moodT + Math.random() * 0.15; }
      const count = Math.max(1, n);
      if (n > 0) {
        if (mood === 'cheer') sfx('crowd_cheer', { n: count, vol: 0.4 + 0.1 * count });
        else if (mood === 'boo') sfx('crowd_boo', { n: count, vol: 0.4 + 0.1 * count });
        else if (mood === 'laugh') sfx('crowd_laugh', { n: count, vol: 0.4 + 0.1 * count });
        else if (mood === 'gasp') sfx('crowd_ooh', { n: count, vol: 0.4 + 0.1 * count });
      }
    }
    return n;
  }

  const up = new THREE.Vector3();
  function update(dt, t, beat) {
    const ph = beat ? beat.phase : (t * 1.5) % 1;
    for (const m of members) {
      // pop in/out
      const target = m.on ? 1 : 0;
      if (t >= m.pop) m.scale += (target - m.scale) * (1 - Math.exp(-dt * 12));
      m.group.visible = m.scale > 0.02;
      if (!m.group.visible) continue;
      const since = t - m.react;
      let bob = 0, sx = 1, sy = 1, roll = 0, cheer = false;
      // reactions last ~1.8 s, then everyone goes back to bopping
      const mood = since < 1.8 ? m.mood : (m.mood === 'idle' ? 'idle' : 'bop');
      if (mood === 'bop') { const b = Math.abs(Math.sin((ph + m.delay) * Math.PI)); bob = (1 - b) * 0.025; sy = 1 - b * 0.02 + 0.02; roll = Math.sin(t * 1.3 + m.phase) * 0.03; }
      else if (mood === 'idle') { sy = 1 + 0.01 * Math.sin(t * 2 + m.phase); }
      else if (mood === 'cheer') { cheer = true; bob = Math.abs(Math.sin(since * 9 + m.phase)) * 0.09; roll = Math.sin(since * 7 + m.phase) * 0.06; }
      else if (mood === 'boo') { roll = Math.sin(since * 14 + m.phase) * 0.05; sy = 0.97; }
      else if (mood === 'laugh') { sy = 1 + Math.sin(since * 22 + m.phase) * 0.03; roll = 0.06 * Math.sin(since * 3); }
      else if (mood === 'gasp') { const k = Math.exp(-since * 3); sy = 1 + 0.08 * k; bob = 0.03 * k; cheer = since < 0.6; }
      const want = cheer ? m.tex.cheer : m.tex.idle;
      if (m.mat.map !== want) { m.mat.map = want; m.mat.needsUpdate = true; }
      // pop squash
      const pt = t - m.pop;
      if (pt > 0 && pt < 0.6) { const k = -0.18 * Math.exp(-pt * 8) * Math.cos(pt * 22); sy *= 1 + k; sx *= 1 - k * 0.6; }
      m.mesh.quaternion.copy(cam.quaternion);
      if (roll) m.mesh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(up.set(0, 0, 1), roll));
      up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      m.mesh.position.copy(up).multiplyScalar(bob * m.H);
      const s = m.H * m.scale;
      m.mesh.scale.set(s * sx * (m.flip ? -1 : 1), s * sy, 1);
    }
  }
  return {
    setCrowd, update,
    get count() { return st.n; },
    get max() { return members.length; },
    get mood() { return st.mood; },
    get usingArt() { return art.length > 0; },
    members,
  };
}
