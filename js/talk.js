// Picks lines from data/lines.js without repeating, honouring who a line is aimed at.
import { LINES } from './data/lines.js';
import { ROSTER } from './data/roster.js';

const used = new Set();
export function pickLine(charId, cat, { present = [], rng = Math.random, prefer = null } = {}) {
  const pool = (LINES[charId] && LINES[charId][cat]) || [];
  if (!pool.length) return null;
  const ok = (l) => !l.to || l.to === 'you' || present.includes(l.to);
  let cands = pool.filter((l) => ok(l) && !used.has(l.k));
  if (!cands.length) { pool.forEach((l) => used.delete(l.k)); cands = pool.filter(ok); }
  if (!cands.length) return null;
  if (prefer) {
    const pc = cands.filter((l) => l.to === prefer);
    if (pc.length && rng() < 0.75) cands = pc;
  } else {
    // lines at enemies who are present are juicier
    const en = (ROSTER[charId] && ROSTER[charId].enemies) || [];
    const hot = cands.filter((l) => l.to && en.includes(l.to) && present.includes(l.to));
    if (hot.length && rng() < 0.5) cands = hot;
  }
  const l = cands[Math.floor(rng() * cands.length)];
  used.add(l.k);
  return l;
}

// Who speaks during the betting phase: weighted by aggression + bluff, and replies to being called out.
export function talkScript(ids, rng = Math.random, n = 3) {
  const out = [];
  let last = null;
  for (let i = 0; i < n; i++) {
    let speaker;
    if (last && last.to && ids.includes(last.to) && rng() < 0.6) speaker = last.to; // clap back
    else {
      const w = ids.map((id) => 0.3 + ROSTER[id].temperament.aggression + ROSTER[id].temperament.bluff * 0.5);
      let r = rng() * w.reduce((a, b) => a + b, 0);
      speaker = ids[ids.length - 1];
      for (let k = 0; k < ids.length; k++) { r -= w[k]; if (r <= 0) { speaker = ids[k]; break; } }
      if (out.length && out[out.length - 1].char === speaker && ids.length > 1) speaker = ids[(ids.indexOf(speaker) + 1) % ids.length];
    }
    const prefer = last && last.to === speaker ? last.char : null;
    const line = pickLine(speaker, 'talk', { present: ids, rng, prefer });
    if (!line) continue;
    out.push({ char: speaker, ...line });
    last = { char: speaker, to: line.to };
  }
  return out;
}
