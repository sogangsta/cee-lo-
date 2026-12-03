// Rival personalities: calling, raising, folding, egging each other on, double-down calls, special-move timing.
import { DENOMS, beatProb } from './rules.js';

export const PERSONALITY = {
  snake_eyes:   { aggro: 0.8, raise: 0.34, fold: 0.06, egg: 0.55, react: 0.6, bets: [5, 10, 20, 20] },
  glitch:       { aggro: 0.65, raise: 0.3, fold: 0.1, egg: 0.6, react: 0.7, bets: [5, 5, 10, 20] },
  professor:    { aggro: 0.35, raise: 0.16, fold: 0.18, egg: 0.35, react: 0.5, bets: [1, 5, 5, 10] },
  boxcars:      { aggro: 0.5, raise: 0.22, fold: 0.12, egg: 0.45, react: 0.5, bets: [5, 10, 10, 20] },
  hot_hand:     { aggro: 0.6, raise: 0.27, fold: 0.1, egg: 0.55, react: 0.6, bets: [5, 10, 10, 20] },
  big_sauce:    { aggro: 0.7, raise: 0.3, fold: 0.08, egg: 0.6, react: 0.7, bets: [5, 10, 20, 20] },
  payday:       { aggro: 0.85, raise: 0.4, fold: 0.05, egg: 0.5, react: 0.6, bets: [10, 20, 20, 20] },
  cloud:        { aggro: 0.3, raise: 0.1, fold: 0.15, egg: 0.25, react: 0.35, bets: [1, 5, 5, 10] },
  coach_mac:    { aggro: 0.6, raise: 0.28, fold: 0.1, egg: 0.65, react: 0.65, bets: [5, 10, 10, 20] },
  miss_lucille: { aggro: 0.55, raise: 0.25, fold: 0.1, egg: 0.45, react: 0.55, bets: [5, 5, 10, 20] },
};
const DEFAULT = { aggro: 0.5, raise: 0.2, fold: 0.12, egg: 0.4, react: 0.5, bets: [5, 10] };
export const pers = c => PERSONALITY[c] || DEFAULT;

const pick = a => a[Math.floor(Math.random() * a.length)];
const largestBillAtMost = n => DENOMS.find(d => d <= n) || 0;

// Rival names the bet. mood: -1..1 (tilt pushes up), tableMin: smallest bankroll at table, maxBet: event cap.
export function chooseCall(char, bankroll, { mood = 0, tableMin = 60, maxBet = 20, tilted = false } = {}) {
  const p = pers(char);
  let want = pick(p.bets);
  if (tilted || Math.random() < Math.max(0, mood) * 0.5) want = Math.min(20, want * 2);
  const cap = tilted ? bankroll : bankroll <= 12 ? bankroll : Math.max(1, Math.floor(bankroll * (0.3 + p.aggro * 0.25)));
  want = Math.min(want, cap, 20, maxBet);
  if (tableMin <= 10 && p.aggro > 0.55 && bankroll >= 20 && Math.random() < 0.5) want = Math.max(want, Math.min(10, maxBet));
  return Math.max(1, largestBillAtMost(Math.min(want, bankroll)));
}

// Rival response to the current bet.
// ctx: {bankroll, put, bet, canRaise, egged, mood, tilted, maxBet}
export function respond(char, ctx) {
  const p = pers(char);
  const { bankroll, put = 0, bet, canRaise, egged = false, mood = 0, tilted = false, maxBet = 20 } = ctx;
  const toCall = Math.max(0, bet - put);
  if (toCall === 0) return { action: 'match' };
  const share = toCall / Math.max(1, bankroll);
  let foldP = p.fold + Math.max(0, share - 0.35) * 0.9 - (egged ? 0.08 : 0) - mood * 0.05;
  if (toCall >= bankroll) foldP = 0.55 - p.aggro * 0.45;
  if (toCall <= 1) foldP *= 0.3;
  if (put > 0) foldP *= 0.5;
  if (tilted) foldP *= 0.2;
  if (Math.random() < foldP) return { action: 'fold' };
  if (canRaise && bet < Math.min(20, maxBet) && bankroll > toCall + 1) {
    const raiseP = p.raise + (egged ? 0.25 : 0) + mood * 0.1 + (tilted ? 0.4 : 0) - Math.max(0, share - 0.3) * 0.6;
    if (Math.random() < raiseP) {
      const options = [5, 10, 20].filter(v => v > bet && v <= maxBet && v - put <= bankroll);
      if (options.length) {
        const to = (tilted || p.aggro > 0.6) && Math.random() < 0.5 ? options[options.length - 1] : options[0];
        return { action: 'raise', to };
      }
    }
  }
  return { action: 'match' };
}

export function eggTarget(char, candidates, chanceMul = 1) {
  if (!candidates.length || Math.random() > pers(char).egg * chanceMul) return null;
  return pick(candidates).id;
}
export function wantsToReact(char, mul = 1) { return Math.random() < pers(char).react * mul; }
export function thinkTime(char) { return 450 + (1 - pers(char).aggro) * 450; } // slow enough to follow who does what

// Player doubled (or a rival forced a raise) on `hand`: does this rival match the extra?
export function callsDouble(char, hand, { extra, bankroll, tilted = false, lowball = false, rolled = null } = {}) {
  if (extra > bankroll) return Math.random() < 0.15 + pers(char).aggro * 0.2 && bankroll > 0;
  const p = pers(char);
  // rolled: the rival's own hand if already known; otherwise odds of a fresh roll beating `hand`
  const odds = rolled ? (rolled.beats ? 0.9 : 0.1) : beatProb(hand, { lowball });
  const nerve = p.aggro * 0.25 + (tilted ? 0.3 : 0) - (extra / Math.max(1, bankroll)) * 0.35;
  return Math.random() < Math.min(0.95, Math.max(0.05, odds + nerve + 0.08));
}

// ---- special moves ----
// phase: when the move can fire. 'start' (round start), 'bets' (after betting), 'preroll' (before the player's
// throw), 'postroll' (after the player's dice settle, before the result counts), 'reveal' (player result known).
export const MOVES = {
  hot_hand:     { id: 'broom', name: 'BROOM SWEEP', desc: 'Sweeps one of your dice — it re-rolls', phase: 'postroll', fx: 'broom' },
  snake_eyes:   { id: 'jinx', name: 'JINX', desc: 'Your highest die is cursed — it re-rolls', phase: 'preroll', fx: 'jinx' },
  professor:    { id: 'peek', name: 'THE PEEK', desc: 'He saw your result — he raises', phase: 'reveal', fx: 'peek' },
  glitch:       { id: 'lag', name: 'LAG SWITCH', desc: 'He picks one of your dice to re-roll', phase: 'postroll', fx: 'lag' },
  boxcars:      { id: 'keys', name: 'THE KEYS', desc: 'Jingle jangle — your shake is half power', phase: 'preroll', fx: 'keys' },
  big_sauce:    { id: 'smoke', name: 'GRILL SMOKE', desc: 'Your result is hidden till the rivals roll', phase: 'postroll', fx: 'smoke' },
  payday:       { id: 'rain', name: 'MAKE IT RAIN', desc: '+$5 in the pot — match it or fold', phase: 'bets', fx: 'rain' },
  cloud:        { id: 'munch', name: 'FANUM TAX', desc: 'Cloud snacks $1 out of the pot', phase: 'bets', fx: 'munch' },
  coach_mac:    { id: 'whistle', name: 'PENALTY!', desc: 'Whistle — re-throw your whole roll', phase: 'postroll', fx: 'whistle' },
  miss_lucille: { id: 'fan', name: 'FAN SNAP', desc: 'Cancels your next power-up', phase: 'start', fx: 'fan' },
};

// Should `char` use their move now? ctx: {round, playerStrength 0..1, playerLead (cash ratio), pot, playerCharges}
export function wantsMove(char, phase, ctx) {
  const m = MOVES[char]; if (!m || m.phase !== phase) return false;
  const late = Math.min(1, (ctx.round || 1) / 10);
  let p = 0.08 + late * 0.25;
  switch (m.id) {
    case 'broom': case 'lag': case 'whistle': p = ctx.playerStrength >= 0.6 ? 0.45 + late * 0.4 : 0; break;
    case 'smoke': p = ctx.playerStrength >= 0.5 ? 0.3 + late * 0.3 : 0; break;
    case 'peek': p = ctx.playerStrength <= 0.45 ? 0.4 + late * 0.4 : 0; break;
    case 'jinx': case 'keys': p = ctx.pot >= 20 ? 0.3 + late * 0.4 : 0.06; break;
    case 'rain': p = ctx.pot >= 10 ? 0.25 + late * 0.3 : 0.05; break;
    case 'munch': p = ctx.pot >= 6 ? 0.22 + late * 0.2 : 0; break;
    case 'fan': p = ctx.playerCharges > 0 ? 0.12 + late * 0.25 : 0; break;
  }
  if (ctx.playerLead > 1.4) p *= 1.4;
  return Math.random() < p;
}

// Side-bet autopick for tests
export function autoSideBet() { const r = Math.random(); return r < 0.3 ? 'back' : r < 0.55 ? 'fade' : null; }
