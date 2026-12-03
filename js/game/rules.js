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
