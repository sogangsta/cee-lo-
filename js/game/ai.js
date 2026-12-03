// Rival personalities: calling, raising, folding, egging each other on. Bankroll-aware.
import { DENOMS } from './rules.js';

export const PERSONALITY = {
  snake_eyes: { aggro: 0.8, raise: 0.34, fold: 0.06, egg: 0.55, react: 0.6, bets: [5, 10, 20, 20] },
  glitch:     { aggro: 0.65, raise: 0.3, fold: 0.1, egg: 0.6, react: 0.7, bets: [5, 5, 10, 20] },
  professor:  { aggro: 0.35, raise: 0.16, fold: 0.18, egg: 0.35, react: 0.5, bets: [1, 5, 5, 10] },
  boxcars:    { aggro: 0.5, raise: 0.22, fold: 0.12, egg: 0.45, react: 0.5, bets: [5, 10, 10, 20] },
  hot_hand:   { aggro: 0.6, raise: 0.27, fold: 0.1, egg: 0.55, react: 0.6, bets: [5, 10, 10, 20] },
};
const DEFAULT = { aggro: 0.5, raise: 0.2, fold: 0.12, egg: 0.4, react: 0.5, bets: [5, 10] };
export const pers = c => PERSONALITY[c] || DEFAULT;

const pick = a => a[Math.floor(Math.random() * a.length)];
const largestBillAtMost = n => DENOMS.find(d => d <= n) || 0;

// Rival names the bet. mood: -1..1 (tilt after losses pushes up), tableMin: smallest bankroll at table.
export function chooseCall(char, bankroll, { mood = 0, tableMin = 60 } = {}) {
  const p = pers(char);
  let want = pick(p.bets);
  if (Math.random() < Math.max(0, mood) * 0.5) want = Math.min(20, want * 2);
  // bankroll caution: don't open with more than ~45% of stack unless aggressive & short
  const cap = bankroll <= 12 ? bankroll : Math.max(1, Math.floor(bankroll * (0.3 + p.aggro * 0.25)));
  want = Math.min(want, cap, 20);
  // aggressive rivals smell blood: open big when someone at the table is nearly broke
  if (tableMin <= 10 && p.aggro > 0.55 && bankroll >= 20 && Math.random() < 0.5) want = Math.max(want, 10);
  return Math.max(1, largestBillAtMost(Math.min(want, bankroll)));
}

// Rival response to the current bet.
// ctx: {bankroll, put (already in this round), bet (current bet per head), canRaise, egged (bool), mood}
// -> {action: 'match'|'raise'|'fold', to?: number}
export function respond(char, ctx) {
  const p = pers(char);
  const { bankroll, put = 0, bet, canRaise, egged = false, mood = 0 } = ctx;
  const toCall = Math.max(0, bet - put);
  if (toCall === 0) return { action: 'match' };
  const share = toCall / Math.max(1, bankroll);
  // fold logic: bankroll pressure + personality; never fold if it would be cheap
  let foldP = p.fold + Math.max(0, share - 0.35) * 0.9 - (egged ? 0.08 : 0) - mood * 0.05;
  if (toCall >= bankroll) foldP = 0.55 - p.aggro * 0.45; // all-in decision
  if (toCall <= 1) foldP *= 0.3;
  if (put > 0) foldP *= 0.5; // already committed
  if (Math.random() < foldP) return { action: 'fold' };
  // raise logic
  if (canRaise && bet < 20 && bankroll > toCall + 1) {
    const raiseP = p.raise + (egged ? 0.25 : 0) + mood * 0.1 - Math.max(0, share - 0.3) * 0.6;
    if (Math.random() < raiseP) {
      const options = [5, 10, 20].filter(v => v > bet && v - put <= bankroll);
      if (options.length) {
        const to = p.aggro > 0.6 && Math.random() < 0.5 ? options[options.length - 1] : options[0];
        return { action: 'raise', to };
      }
    }
  }
  return { action: 'match' };
}

// Should `char` egg somebody on this beat? Returns a target id from candidates or null.
// candidates: [{id, char}] (other rivals and/or 'player'). Rivals prefer egging rivals they're feuding with.
export function eggTarget(char, candidates, chanceMul = 1) {
  if (!candidates.length || Math.random() > pers(char).egg * chanceMul) return null;
  return pick(candidates).id;
}

export function wantsToReact(char, mul = 1) {
  return Math.random() < pers(char).react * mul;
}

// How long a rival "thinks" (ms) before acting — kept tiny for pace.
export function thinkTime(char) {
  return 180 + (1 - pers(char).aggro) * 260;
}
