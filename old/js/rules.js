// Cee-lo hand evaluation. Pure functions, no DOM: unit-tested from node (test/rules.test.mjs).
//
// Ranking, high to low:
//   4-5-6                      rank 100
//   trips 6-6-6 .. 1-1-1       rank 50 + value  (56 .. 51)
//   point 6 .. 1 ("ace")       rank 10 + point  (16 .. 11)
//   1-2-3                      rank 0
//   anything else              no score (rank -1): same player rolls again

export const NO_SCORE = -1;

const POINT_NAMES = { 1: 'ACE', 2: 'POINT 2', 3: 'POINT 3', 4: 'POINT 4', 5: 'POINT 5', 6: 'POINT 6' };

export function evaluate(dice) {
  if (!Array.isArray(dice) || dice.length !== 3) throw new Error('evaluate needs 3 dice');
  const d = [...dice].sort((a, b) => a - b);
  const [a, b, c] = d;
  if (a === 4 && b === 5 && c === 6) {
    return hand('456', 6, 100, '4-5-6', '456', d);
  }
  if (a === 1 && b === 2 && c === 3) {
    return hand('123', 1, 0, '1-2-3', '123', d);
  }
  if (a === b && b === c) {
    return hand('trips', a, 50 + a, `TRIPS ${a}s`, 'trips', d);
  }
  if (a === b || b === c) {
    const point = a === b ? c : a;
    return hand('point', point, 10 + point, POINT_NAMES[point], point === 1 ? 'ace' : 'point' + point, d);
  }
  return hand('none', 0, NO_SCORE, 'NOTHING', 'nothing', d);
}

function hand(type, value, rank, label, voice, dice) {
  return { type, value, rank, label, voice, dice, scoring: rank !== NO_SCORE };
}

// Positive if a beats b.
export function compare(a, b) {
  return a.rank - b.rank;
}

// Indices of the best hand(s) among an array of evaluated hands (null entries ignored).
export function bestIndices(hands) {
  let best = -Infinity;
  const out = [];
  hands.forEach((h, i) => {
    if (!h || !h.scoring) return;
    if (h.rank > best) { best = h.rank; out.length = 0; out.push(i); }
    else if (h.rank === best) out.push(i);
  });
  return out;
}

export function shortLabel(h) {
  if (!h) return '';
  return h.label + ' (' + h.dice.join('-') + ')';
}
