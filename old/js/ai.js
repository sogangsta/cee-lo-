// Rival betting brains. Cee-lo betting happens BEFORE the roll, so decisions are pure temperament,
// stack pressure, grudges and how the night is going (tilt). No peeking at dice.
import { ITEMS } from './data/items.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const round5 = (v) => Math.max(5, Math.round(v / 5) * 5);

// p: player record. ctx: {toCall, minRaise, pot, raises, raiseCap, round, ante, enemiesLive}
export function decide(p, ctx, rng = Math.random) {
  const T = p.temp;
  const tilt = p.tilt || 0;
  const cash = p.cash;
  const { toCall, minRaise, pot, raises, raiseCap, round, ante } = ctx;
  const esc = clamp((round - 1) / 8);
  const feel = rng(); // the hot-hand superstition everyone at a dice game believes in
  const grudge = ctx.enemiesLive ? 0.12 : 0;
  const aggr = clamp(T.aggression + tilt * 0.25);

  if (toCall > 0) {
    const stackFrac = toCall / Math.max(1, cash);
    const potOdds = toCall / Math.max(1, pot + toCall);
    let foldP = T.caution * (0.1 + stackFrac * 1.3 + potOdds * 0.45) - aggr * 0.18 - feel * 0.1;
    if (raises >= 2) foldP += 0.12 * T.caution;
    if (toCall >= cash) foldP += 0.25 * T.caution;
    foldP = clamp(foldP, 0, 0.92);
    if (rng() < foldP) return { type: 'fold' };
  }
  // short and holding something pawnable: throw it in
  if (toCall > cash && p.items.length && rng() < 0.65) {
    const it = pickItem(p, toCall - cash, rng);
    if (it) return { type: 'item', item: it };
  }
  if (cash > 0) {
    const shortStack = cash <= ante * 3 || cash <= toCall;
    if ((shortStack && rng() < 0.45 + aggr * 0.4) || rng() < 0.015 + aggr * T.bluff * 0.05 * (1 + esc)) {
      return { type: 'allin' };
    }
  }
  if (raises < raiseCap && cash > toCall + minRaise) {
    const raiseP = 0.06 + aggr * 0.36 + T.bluff * 0.18 * feel + grudge + esc * aggr * 0.22
      - T.caution * 0.18 - raises * 0.13;
    if (rng() < raiseP) {
      // sometimes an item instead of cash, for show
      if (p.items.length && rng() < 0.15) {
        const it = pickItem(p, minRaise, rng);
        if (it && ITEMS[it].value >= toCall + minRaise) return { type: 'item', item: it };
      }
      const mult = 1 + Math.floor(rng() * (1 + aggr * 3 + esc * 2));
      const amount = Math.min(cash - toCall, round5(minRaise * mult));
      if (amount >= minRaise) return { type: 'raise', amount };
    }
  }
  return { type: toCall > 0 ? 'call' : 'check' };
}

// Smallest item that covers `need`, else the most valuable one.
export function pickItem(p, need, rng = Math.random) {
  if (!p.items.length) return null;
  const sorted = [...p.items].sort((a, b) => ITEMS[a].value - ITEMS[b].value);
  return sorted.find((id) => ITEMS[id].value >= need) || sorted[sorted.length - 1];
}
