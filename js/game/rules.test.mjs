// node js/game/rules.test.mjs
import assert from 'node:assert/strict';
import { evaluate, compare, resolve, toBills, strength, rollRandom, KIND } from './rules.js';

let n = 0;
const t = (name, fn) => { fn(); n++; };

t('456 any order', () => {
  for (const d of [[4, 5, 6], [6, 5, 4], [5, 4, 6]]) {
    const h = evaluate(d);
    assert.equal(h.kind, KIND.WIN); assert.ok(h.instantWin); assert.equal(h.label, '4-5-6!!');
  }
});
t('123 any order', () => {
  for (const d of [[1, 2, 3], [3, 1, 2]]) {
    const h = evaluate(d);
    assert.equal(h.kind, KIND.LOSS); assert.ok(h.instantLoss); assert.equal(h.rank, 0);
  }
});
t('trips', () => {
  for (let v = 1; v <= 6; v++) {
    const h = evaluate([v, v, v]);
    assert.equal(h.kind, KIND.TRIPS); assert.equal(h.value, v); assert.equal(h.label, `TRIP ${v}s`);
  }
});
t('points', () => {
  assert.deepEqual([evaluate([2, 2, 5]).kind, evaluate([2, 2, 5]).value], ['point', 5]);
  assert.equal(evaluate([5, 2, 2]).value, 5);
  assert.equal(evaluate([6, 6, 1]).value, 1);
  assert.equal(evaluate([1, 6, 6]).value, 1);
  assert.equal(evaluate([3, 4, 3]).value, 4);
  assert.equal(evaluate([3, 4, 3]).label, 'POINT 4');
});
t('no hand', () => {
  for (const d of [[1, 2, 4], [2, 3, 5], [1, 3, 6], [2, 4, 6], [1, 5, 6]]) {
    const h = evaluate(d);
    assert.equal(h.kind, KIND.NONE); assert.ok(h.reroll); assert.equal(h.rank, null);
  }
});
t('exhaustive: every combo classified', () => {
  const counts = {};
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
    const k = evaluate([a, b, c]).kind; counts[k] = (counts[k] || 0) + 1;
  }
  assert.equal(counts['456'], 6); assert.equal(counts['123'], 6); assert.equal(counts.trips, 6);
  assert.equal(counts.point, 90); assert.equal(counts.none, 216 - 108);
});
t('ordering', () => {
  const order = [[1, 2, 3], [2, 2, 1], [2, 2, 3], [1, 1, 6], [1, 1, 1], [3, 3, 3], [6, 6, 6], [4, 5, 6]].map(evaluate);
  for (let i = 1; i < order.length; i++) assert.ok(compare(order[i], order[i - 1]) > 0, `${order[i].label} > ${order[i - 1].label}`);
  assert.equal(compare(evaluate([2, 2, 5]), evaluate([3, 5, 3])), 0);
  assert.throws(() => compare(evaluate([1, 2, 4]), evaluate([1, 1, 1])));
});
t('resolve', () => {
  const H = (id, d) => ({ id, hand: evaluate(d) });
  assert.deepEqual(resolve([H('a', [2, 2, 3]), H('b', [4, 4, 1]), H('c', [5, 5, 6])]), { winner: 'c' });
  assert.deepEqual(resolve([H('a', [2, 2, 6]), H('b', [4, 4, 6])]), { tie: ['a', 'b'] });
  assert.deepEqual(resolve([H('a', [1, 2, 3]), H('b', [4, 4, 1])]), { winner: 'b' });
  assert.deepEqual(resolve([H('a', [1, 2, 3]), H('b', [3, 2, 1])]), { none: true });
  assert.deepEqual(resolve([H('a', [6, 6, 6]), H('b', [6, 5, 4])]), { winner: 'b' });
  assert.deepEqual(resolve([H('a', [1, 1, 1]), H('b', [6, 6, 5])]), { winner: 'a' });
});
t('bills', () => {
  assert.deepEqual(toBills(36), [20, 10, 5, 1]);
  assert.deepEqual(toBills(60), [20, 20, 20]);
  assert.deepEqual(toBills(7), [5, 1, 1]);
  assert.deepEqual(toBills(0), []);
});
t('strength monotone', () => {
  const seq = [[1, 2, 3], [2, 2, 1], [2, 2, 6], [1, 1, 1], [6, 6, 6], [4, 5, 6]].map(d => strength(evaluate(d)));
  for (let i = 1; i < seq.length; i++) assert.ok(seq[i] > seq[i - 1]);
});
t('rollRandom', () => {
  for (let i = 0; i < 200; i++) { const r = rollRandom(); assert.equal(r.length, 3); r.forEach(v => assert.ok(v >= 1 && v <= 6)); }
});
console.log(`rules: ${n} tests passed`);

// ---- pass 1 additions ----
{
  const { effective, resolveRound, beatProb, nastiestDie, kindestDie, evaluate: ev } = await import('./rules.js');
  const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
  ok(effective(ev([1, 2, 3]), { lowball: true }).instantWin, 'lowball 123 wins');
  ok(effective(ev([4, 5, 6]), { lowball: true }).instantLoss, 'lowball 456 out');
  ok(resolveRound([{ id: 'a', hand: ev([2, 2, 1]) }, { id: 'b', hand: ev([3, 3, 3]) }], { lowball: true }).winner === 'a', 'lowball point beats trips');
  ok(resolveRound([{ id: 'a', hand: ev([2, 2, 1]) }, { id: 'b', hand: ev([2, 2, 6]) }]).winner === 'b', 'normal point 6 beats 1');
  ok(resolveRound([{ id: 'a', hand: ev([4, 5, 6]) }, { id: 'b', hand: ev([6, 5, 4]) }]).tie.length === 2, 'double 456 tie');
  const p6 = beatProb(ev([2, 2, 6])), p1 = beatProb(ev([2, 2, 1]));
  ok(p6 < 0.2 && p1 > 0.8, `beatProb point6=${p6.toFixed(2)} point1=${p1.toFixed(2)}`);
  ok(beatProb(ev([4, 5, 6])) < 0.05, 'only a tie with 456');
  ok([0, 1, 2].includes(nastiestDie([5, 5, 6])), 'nastiest die index');
  ok(kindestDie([2, 2, 1]) === 2, 'kindest die on point 1 is the point die');
}
