// node js/game/export_voice.mjs [outPath]  — writes voice_lines.json for the TTS pass and validates talk.js.
import { writeFileSync } from 'node:fs';
import { LINES, COMEBACKS, CAST_KEYS, voiceDump, caption } from './talk.js';

const out = process.argv[2] || new URL('../../../voice_lines.json', import.meta.url).pathname;
const PROFANE = /\b(\w*fuck\w*|\w*shit\w*|damn\w*|dammit|ass|asses|\w+-ass|bitch\w*|bastard\w*|hell)\b/i;
const SLURS = /\b(n[i1]gg\w*|f[a4]gg?\w*|retard\w*|tranny|spic|chink|kike|dyke)\b/i;
const problems = [];
let total = 0, templated = 0;
const per = {};
for (const char of CAST_KEYS) {
  let n = 0, t = 0;
  for (const [sit, pool] of Object.entries(LINES[char] || {})) {
    for (const e of pool) {
      n++;
      const u = Array.isArray(e) ? e[0] : e, c = Array.isArray(e) ? e[1] : e;
      if (/\{(target|amount)\}/.test(u)) t++;
      if (!Array.isArray(e) && PROFANE.test(e)) problems.push(`${char}.${sit}: profanity without clean variant: ${e}`);
      if (Array.isArray(e) && PROFANE.test(c)) problems.push(`${char}.${sit}: clean variant still profane: ${c}`);
      if (SLURS.test(u) || SLURS.test(c)) problems.push(`${char}.${sit}: SLUR: ${u}`);
      const words = caption(u).split(/\s+/).length;
      if (words > 16) problems.push(`${char}.${sit}: long line (${words} words): ${u}`);
    }
  }
  per[char] = { lines: n, templated: t };
  total += n; templated += t;
  if (n < 45 || n > 70) problems.push(`${char}: ${n} lines (want 45-70)`);
}
for (const [rival, tiers] of Object.entries(COMEBACKS)) for (const [tier, pool] of Object.entries(tiers)) for (const e of pool) {
  if (!Array.isArray(e) && PROFANE.test(e)) problems.push(`comeback ${rival}.${tier}: profanity without clean variant: ${e}`);
  if (Array.isArray(e) && PROFANE.test(e[1])) problems.push(`comeback ${rival}.${tier}: clean still profane: ${e[1]}`);
}
const dump = voiceDump();
const ids = new Set();
for (const d of dump) { if (ids.has(d.id)) problems.push('duplicate id ' + d.id); ids.add(d.id); if (/[{}]/.test(d.caption)) problems.push('unexpanded template ' + d.id); }
writeFileSync(out, JSON.stringify(dump, null, 1));
console.log(JSON.stringify(per));
console.log(`lines=${total} templated=${templated} (${(100 * templated / total).toFixed(1)}%) voice entries=${dump.length} (clean=${dump.filter(d => d.clean).length}, uncut-only=${dump.filter(d => !d.clean).length}, player=${dump.filter(d => d.char === 'player').length}) -> ${out}`);
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exitCode = 1; }
