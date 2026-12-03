// Cee-lo hand evaluation + comparison (street rules, three dice).
//
// evaluate([a,b,c]) -> {
//   kind:  '456' | 'trips' | 'point' | '123' | 'none',
//   value: trips face or point face (0 otherwise),
//   rank:  comparable number (higher is better); null for 'none',
//   label: comic callout text,
//   instantWin / instantLoss / reroll flags
// }

export const KIND = { WIN: '456', TRIPS: 'trips', POINT: 'point', LOSS: '123', NONE: 'none' };

export function evaluate(dice) {
  if (!Array.isArray(dice) || dice.length !== 3) throw new Error('evaluate needs 3 dice');
  const d = dice.map(Number);
  for (const v of d) if (!(v >= 1 && v <= 6) || Math.floor(v) !== v) throw new Error('bad die ' + v);
  const s = [...d].sort((x, y) => x - y);
  const [a, b, c] = s;
  if (a === 4 && b === 5 && c === 6) return mk(KIND.WIN, 0, 1000, '4-5-6!!');
  if (a === 1 && b === 2 && c === 3) return mk(KIND.LOSS, 0, 0, '1-2-3 ... yikes');
  if (a === b && b === c) return mk(KIND.TRIPS, a, 100 + a, `TRIP ${a}s`);
  if (a === b) return mk(KIND.POINT, c, 10 + c, `POINT ${c}`);
  if (b === c) return mk(KIND.POINT, a, 10 + a, `POINT ${a}`);
  return mk(KIND.NONE, 0, null, 'NO HAND — ROLL AGAIN');
}

function mk(kind, value, rank, label) {
  return {
    kind, value, rank, label,
    instantWin: kind === KIND.WIN,
    instantLoss: kind === KIND.LOSS,
    reroll: kind === KIND.NONE,
  };
}

// >0 if a beats b, <0 if b beats a, 0 for an exact tie. 'none' hands are not comparable.
export function compare(a, b) {
  if (a.rank == null || b.rank == null) throw new Error('cannot compare a no-hand');
  return a.rank - b.rank;
}

// hands: array of {id, hand}. Ignores ids whose hand is 123 (out of the round).
// Returns {winner:id} | {tie:[ids]} | {none:true} (everyone crapped out).
export function resolve(entries) {
  const live = entries.filter(e => e.hand && e.hand.rank != null && e.hand.kind !== KIND.LOSS);
  const instant = live.find(e => e.hand.kind === KIND.WIN);
  if (instant) return { winner: instant.id };
  if (!live.length) return { none: true };
  const best = Math.max(...live.map(e => e.hand.rank));
  const top = live.filter(e => e.hand.rank === best).map(e => e.id);
  return top.length === 1 ? { winner: top[0] } : { tie: top };
}

// Hand strength 0..1 for AI reactions / confidence.
export function strength(hand) {
  if (!hand || hand.rank == null) return 0;
  if (hand.kind === KIND.WIN) return 1;
  if (hand.kind === KIND.LOSS) return 0;
  if (hand.kind === KIND.TRIPS) return 0.85 + hand.value * 0.02;
  return 0.15 + (hand.value - 1) * 0.12; // point 1..6 -> 0.15..0.75
}

export function rollRandom(rng = Math.random) {
  return [0, 0, 0].map(() => 1 + Math.floor(rng() * 6));
}

// Split an amount into the fewest bills (20/10/5/1).
export const DENOMS = [20, 10, 5, 1];
export function toBills(amount) {
  const out = [];
  let left = Math.max(0, Math.floor(amount));
  for (const d of DENOMS) while (left >= d) { out.push(d); left -= d; }
  return out;
}

// ---- pass 1: lowball + odds helpers ----
// Effective ranking for a round. In LOWBALL the order flips: 1-2-3 is the instant win, 4-5-6 crapped out,
// any point beats any trips, point 1 is the best point.
export function effective(hand, { lowball = false } = {}) {
  if (!hand || hand.rank == null) return { rank: null, instantWin: false, instantLoss: false };
  if (!lowball) return { rank: hand.rank, instantWin: hand.kind === KIND.WIN, instantLoss: hand.kind === KIND.LOSS };
  let rank;
  if (hand.kind === KIND.LOSS) rank = 1000;
  else if (hand.kind === KIND.WIN) rank = 0;
  else if (hand.kind === KIND.TRIPS) rank = 100 - hand.value; // 94..99 -> below every point
  else rank = 200 - hand.value; // point 1 = 199 (best)
  return { rank, instantWin: hand.kind === KIND.LOSS, instantLoss: hand.kind === KIND.WIN };
}

// entries: [{id, hand}] -> {winner} | {tie:[ids]} | {none:true}, honouring lowball.
export function resolveRound(entries, opts = {}) {
  const live = entries.map(e => ({ e, f: effective(e.hand, opts) })).filter(x => x.f.rank != null && !x.f.instantLoss);
  const inst = live.filter(x => x.f.instantWin);
  if (inst.length === 1) return { winner: inst[0].e.id };
  if (inst.length > 1) return { tie: inst.map(x => x.e.id) };
  if (!live.length) return { none: true };
  const best = Math.max(...live.map(x => x.f.rank));
  const top = live.filter(x => x.f.rank === best).map(x => x.e.id);
  return top.length === 1 ? { winner: top[0] } : { tie: top };
}

// Distribution of a "roll until you have a hand" result (108 hand outcomes of 216).
const HAND_OUTCOMES = (() => {
  const out = [];
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
    const h = evaluate([a, b, c]); if (!h.reroll) out.push(h);
  }
  return out;
})();
// Probability that a fresh roller beats `hand` (ties count half).
export function beatProb(hand, opts = {}) {
  const mine = effective(hand, opts);
  if (mine.rank == null) return 0.5;
  let s = 0;
  for (const h of HAND_OUTCOMES) {
    const f = effective(h, opts);
    if (f.instantLoss) continue;
    if (f.rank > mine.rank) s += 1; else if (f.rank === mine.rank) s += 0.5;
  }
  return s / HAND_OUTCOMES.length;
}
// Expected strength (0..1) of a hand after re-rolling die `i` (a no-hand counts as a fresh roll ~0.45).
export function rerollValue(dice, i, opts = {}) {
  let s = 0;
  for (let v = 1; v <= 6; v++) {
    const d = [...dice]; d[i] = v; const h = evaluate(d);
    s += h.reroll ? 0.45 : 1 - beatProb(h, opts);
  }
  return s / 6;
}
// The die whose re-roll hurts this hand the most (for broom / lag).
export function nastiestDie(dice, opts = {}) {
  let best = 0, bv = Infinity;
  for (let i = 0; i < 3; i++) { const v = rerollValue(dice, i, opts); if (v < bv) { bv = v; best = i; } }
  return best;
}
// The die whose re-roll helps the most (for blessed / auto re-roll).
export function kindestDie(dice, opts = {}) {
  let best = 0, bv = -Infinity;
  for (let i = 0; i < 3; i++) { const v = rerollValue(dice, i, opts); if (v > bv) { bv = v; best = i; } }
  return best;
}
