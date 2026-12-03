// Game flow: betting rounds, rolling, shoot-offs, payouts, broke rivals, win/lose.
import { evaluate, resolve as resolveHands, rollRandom, toBills, strength, KIND } from './rules.js';
import { chooseCall, respond, eggTarget, wantsToReact, thinkTime } from './ai.js';
import { say as line, PLAYER_NAME } from './talk.js';
import ui from './uisfx.js';

const START_CASH = 60;
const MAX_VISIBLE_REROLLS = 5;
// Stakes climb so a session lands in ~5-8 minutes.
const minBetFor = round => (round <= 2 ? 1 : round <= 4 ? 5 : round <= 6 ? 10 : 20);
const SHOWDOWN_ROUND = 9; // from here on nobody can sit out or fold
const pick = a => a[Math.floor(Math.random() * a.length)];
let engineHaptics = null;
const vib = (p, name) => {
  if (engineHaptics && name && engineHaptics[name]) { try { engineHaptics[name](); } catch (_) {} return; }
  try { navigator.vibrate && navigator.vibrate(p); } catch (_) {}
};
const HAPTIC = { celebrate: [40, 50, 40, 50, 40, 50, 160], sad: [220, 90, 380], potWin: [25, 35, 25, 35, 25, 35, 25, 35, 140] };

export async function runGame({ table, hud, cast, rivals }) {
  const T = window.__ceelo || (window.__ceelo = {});
  engineHaptics = table.haptics || null;
  const wait = ms => hud.wait(ms);
  const nameOf = c => (cast[c] && cast[c].name) || c;

  const player = { id: 'player', isPlayer: true, name: PLAYER_NAME, cash: START_CASH };
  const rivalsP = rivals.map(r => ({ id: r.seat, char: r.char, name: nameOf(r.char), cash: START_CASH, mood: 0 }));
  let players = [player, ...rivalsP];
  let callerIdx = Math.floor(Math.random() * players.length);
  let carry = 0;
  T.state = { players, round: 0 };

  table.setSeats(rivals.map(r => ({ seat: r.seat, char: r.char })));
  hud.setRivals(rivalsP.map(r => ({ seat: r.id, char: r.char, name: r.name, cash: r.cash })));
  hud.setCash(player.cash);
  hud.setPot(0);

  const rivalsIn = () => players.filter(p => !p.isPlayer);
  const others = (p, pool = rivalsIn()) => pool.filter(o => o !== p);
  const tName = p => (p.isPlayer ? PLAYER_NAME : p.name);

  async function speak(p, situation, vars = {}, { pose = 'trash', ms, hold = true } = {}) {
    if (!p || p.isPlayer) return;
    const text = line(p.char, situation, { ...vars, target: vars.target && typeof vars.target === 'object' ? tName(vars.target) : vars.target });
    if (pose) safePose(p.id, pose);
    const pr = hud.say(p.id, text, ms);
    if (pose && pose !== 'idle') pr.then(() => { if (poses.get(p.id) === pose) safePose(p.id, 'idle'); });
    if (hold) await pr;
    return pr;
  }
  const poses = new Map();
  function safePose(id, pose) { poses.set(id, pose); try { table.setPose(id, pose); } catch (_) {} }

  // ----- money -----
  let pot = 0;
  async function putIn(p, amount) {
    const amt = Math.min(amount, p.cash);
    if (amt <= 0) return 0;
    p.cash -= amt; pot += amt;
    if (p.isPlayer) hud.setCash(p.cash); else hud.setRivalCash(p.id, p.cash);
    const bills = toBills(amt);
    const tosses = bills.map((v, i) => new Promise(res => setTimeout(() => {
      if (table.mock) ui.bill(); // the engine plays its own whoosh
      Promise.resolve(table.tossBill(p.id, v)).catch(() => {}).then(res);
    }, i * 110)));
    await Promise.race([Promise.all(tosses), new Promise(r => setTimeout(r, 2500))]);
    hud.setPot(pot);
    return amt;
  }

  // ----- player roll (with test hook) -----
  async function playerThrow() {
    if (T.autoRoll && !table.mock && table.debug && table.debug.press && table.debug.release) {
      // test hook: drive the real HOLD/throw path
      const pr = table.playerRoll();
      await new Promise(r => setTimeout(r, 120));
      table.debug.press();
      await new Promise(r => setTimeout(r, 200 + Math.random() * 300));
      table.debug.release(0.25 + Math.random() * 0.6, Math.random() * 0.8 - 0.4);
      return pr;
    }
    if (T.autoRoll && !table.mock) {
      try {
        const r = await Promise.race([table.rollFor('player'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 9000))]);
        if (r && r.dice) return r;
      } catch (e) { console.warn('[ceelo] autoRoll via rollFor(player) unavailable, using random dice', e.message); }
      await wait(300);
      return { dice: rollRandom(), offBoard: false };
    }
    hud.banner('<b>YOUR ROLL</b> — hold, shake, let go', 0);
    try { return await table.playerRoll(); } finally { hud.hideBanner(); }
  }

  async function throwFor(p) {
    const r = p.isPlayer ? await playerThrow() : await table.rollFor(p.id);
    return r || { dice: rollRandom(), offBoard: false };
  }

  // Rolls until p has a hand. Returns the hand.
  async function rollUntilHand(p, { first = true } = {}) {
    let attempts = 0;
    if (!p.isPlayer && first && Math.random() < 0.55) speak(p, 'preroll', {}, { pose: null, hold: false, ms: 900 });
    for (;;) {
      let r;
      if (attempts >= MAX_VISIBLE_REROLLS) {
        // keep it fast: silent auto re-rolls
        let d; do { d = rollRandom(); } while (evaluate(d).reroll);
        r = { dice: d, offBoard: false };
      } else {
        r = await throwFor(p);
      }
      if (T.forceDice && T.forceDice[p.id]) r = { dice: [...T.forceDice[p.id]], offBoard: false }; // test hook
      T.lastRoll = { id: p.id, ...r };
      if (r.offBoard) {
        attempts++;
        hud.stamp('offboard', { ms: 750, who: tName(p) });
        if (!p.isPlayer && Math.random() < 0.6) await speak(p, 'offboard', {}, { ms: 900 }); else await wait(700);
        clearDice();
        continue;
      }
      let hand; // a cocked / unreadable die = no roll
      try { hand = r.cocked ? evaluate([1, 2, 4]) : evaluate(r.dice); } catch (_) { hand = evaluate([1, 2, 4]); }
      if (hand.reroll) {
        attempts++;
        hud.stamp('rollagain', { ms: 650, who: tName(p) });
        if (!p.isPlayer && Math.random() < 0.35) await speak(p, 'nohand', {}, { pose: null, ms: 800 }); else await wait(650);
        clearDice();
        continue;
      }
      await showResult(p, hand);
      return hand;
    }
  }

  async function showResult(p, hand) {
    const who = tName(p);
    if (hand.kind === KIND.WIN) {
      vib(HAPTIC.celebrate, 'celebrate');
      if (!p.isPlayer) safePose(p.id, 'win');
      const st = hud.stamp('456', { ms: 1300, who });
      if (!p.isPlayer) await speak(p, 'r456', {}, { pose: 'win' }); else await st;
      return;
    }
    if (hand.kind === KIND.LOSS) {
      vib(HAPTIC.sad, 'sad');
      const st = hud.stamp('123', { ms: 1100, who });
      if (!p.isPlayer) await speak(p, 'r123', {}, { pose: 'broke', ms: 1100 });
      else { await st; await rivalReact(p, 'react_bad'); }
      if (!p.isPlayer) safePose(p.id, 'idle');
      return;
    }
    if (hand.kind === KIND.TRIPS) {
      const st = hud.stamp('trips', { ms: 1000, who: `${who} — TRIP ${hand.value}s` });
      if (!p.isPlayer) await speak(p, 'trips', {}, { pose: 'win', ms: 1100 });
      else { await st; await rivalReact(p, 'react_good'); }
      return;
    }
    // point
    const pc = hud.pointCallout(hand.value, who, 900);
    if (!p.isPlayer) {
      if (wantsToReact(p.char, 0.8)) await speak(p, hand.value >= 5 ? 'good' : hand.value <= 3 ? 'meh' : 'good', {}, { ms: 1000 });
      else await pc;
    } else {
      await pc;
      if (hand.value >= 5) await rivalReact(p, 'react_good', 0.6);
      else if (hand.value <= 2) await rivalReact(p, 'react_bad', 0.6);
    }
  }

  async function rivalReact(subject, situation, mul = 1) {
    const pool = others(subject);
    const r = pool.length && pick(pool);
    if (r && wantsToReact(r.char, mul)) await speak(r, situation, { target: subject }, { ms: 1000 });
  }

  function clearDice() { try { table.clearDice(); } catch (_) {} }

  // ----- one round -----
  async function round() {
    T.state.round++;
    pot = carry; carry = 0;
    hud.setPot(pot);
    const active = players.filter(p => p.cash > 0);
    callerIdx = callerIdx % active.length;
    let caller = active[callerIdx];
    callerIdx++;
    const put = new Map(); const folded = new Set();
    let bet = 0;

    // --- stakes ---
    const minBet = minBetFor(T.state.round);
    const showdown = T.state.round >= SHOWDOWN_ROUND;
    if (T.state.round === SHOWDOWN_ROUND) {
      hud.banner(`<b>SHOWDOWN!</b> $${minBet} minimum — no more sitting out`, 1800);
      ui.whoosh();
      await wait(1300);
    } else if (minBet !== minBetFor(T.state.round - 1)) {
      hud.banner(`<b>STAKES GO UP!</b> minimum bet <em>$${minBet}</em>`, 1500);
      ui.whoosh();
      await wait(1100);
    }
    // --- the call ---
    if (caller.isPlayer) {
      hud.banner('<b>YOUR CALL</b>', 1400);
      bet = await hud.askCall(player.cash, minBet, !showdown);
      if (!bet) {
        folded.add(player);
        await rivalSitoutRoast();
        caller = active.find(p => !p.isPlayer);
      }
    }
    if (!caller.isPlayer) {
      const tableMin = Math.min(...active.map(p => p.cash));
      bet = chooseCall(caller.char, caller.cash, { mood: caller.mood, tableMin });
      if (bet < minBet) bet = Math.min(minBet, caller.cash);
      hud.banner(`<b>${caller.name}</b> calls <em>$${bet}</em>`, 1500);
      await wait(thinkTime(caller.char));
      speak(caller, 'call', { amount: bet }, { hold: false });
    }
    put.set(caller, await putIn(caller, bet));
    await wait(250);

    // --- going around ---
    const start = active.indexOf(caller);
    const order = active.slice(start + 1).concat(active.slice(0, start)).filter(p => !folded.has(p));
    let raised = null;
    const decide = async (p, canRaise) => {
      const have = put.get(p) || 0;
      if (have >= bet || p.cash <= 0) return;
      if (p.isPlayer) {
        // rivals egg the player on sometimes
        const egger = rivalsIn().find(r => eggTarget(r.char, [{ id: 'player' }], 0.5));
        if (egger) speak(egger, 'egg', { target: player }, { hold: false, ms: 1500 });
        const a = await hud.askBet({ bet, put: have, cash: p.cash, canRaise, canFold: !showdown });
        hud.clearBubbles();
        if (a.action === 'fold') {
          folded.add(p);
          if (have === 0) await rivalSitoutRoast(); else hud.banner('<b>YOU</b> fold', 900);
          return;
        }
        if (a.action === 'raise' && canRaise) {
          bet = a.to; raised = p;
          hud.banner(`<b>YOU</b> raise to <em>$${bet}</em>`, 1200);
          ui.whoosh();
        } else hud.banner(`<b>YOU</b> ${have ? 'top up' : 'match'} <em>$${Math.min(p.cash, bet - have)}</em>`, 900);
        put.set(p, have + await putIn(p, bet - have));
        return;
      }
      // rival
      let egged = false;
      const eggers = others(p).filter(o => !folded.has(o));
      const eg = eggers.length && pick(eggers);
      if (eg && eggTarget(eg.char, [{ id: p.id }], 0.6)) { egged = true; speak(eg, 'egg', { target: p }, { hold: false, ms: 1500 }); await wait(650); }
      await wait(thinkTime(p.char));
      const d = respond(p.char, { bankroll: p.cash, put: have, bet, canRaise, egged, mood: p.mood });
      if (showdown && d.action === 'fold') d.action = 'match';
      if (d.action === 'fold') {
        folded.add(p); hud.markRival(p.id, 'folded');
        await speak(p, 'fold', {}, { pose: 'idle', ms: 1000 });
        return;
      }
      if (d.action === 'raise' && canRaise && d.to > bet) {
        bet = d.to; raised = p;
        const victim = pick(others(p, active).filter(o => !folded.has(o))) || player;
        hud.banner(`<b>${p.name}</b> raises to <em>$${bet}</em>`, 1300);
        ui.whoosh();
        speak(p, 'raise', { amount: bet, target: victim }, { hold: false });
      } else if (Math.random() < 0.45) speak(p, 'match', { amount: bet }, { hold: false, pose: null, ms: 1000 });
      put.set(p, have + await putIn(p, bet - have));
      await wait(220);
    };
    for (const p of order) {
      if (folded.has(p)) continue;
      await decide(p, !raised);
    }
    // top-ups after a raise (no further raises)
    if (raised) {
      const again = active.slice(start).concat(active.slice(0, start)).filter(p => !folded.has(p) && p !== raised && (put.get(p) || 0) < bet && p.cash > 0);
      for (const p of again) await decide(p, false);
    }
    hud.clearBubbles();
    if (pot >= 60) { await hud.stamp('bigpot', { ms: 900 }); const r = pick(rivalsIn().filter(x => !folded.has(x))); if (r) await speak(r, 'bigpot', {}, { ms: 1000 }); }

    const inRound = active.filter(p => !folded.has(p) && put.has(p));
    if (inRound.length === 1) {
      await payout(inRound[0], { uncontested: true });
      return;
    }

    // --- rolling ---
    const cIdx = inRound.indexOf(caller);
    const rollers = cIdx >= 0 ? inRound.slice(cIdx).concat(inRound.slice(0, cIdx)) : inRound;
    let entries = [];
    let instant = null;
    for (const p of rollers) {
      hud.banner(p.isPlayer ? '<b>YOUR ROLL</b>' : `<b>${p.name}</b> rolls`, 900);
      const hand = await rollUntilHand(p);
      entries.push({ id: p, hand });
      if (hand.instantWin) { instant = p; break; }
      await wait(250);
      clearDice();
    }
    let winner = instant;
    let res = winner ? null : resolveHands(entries);
    while (!winner && res && res.tie) {
      const tied = res.tie;
      await hud.stamp('shootoff', { ms: 1000, who: tied.map(tName).join(' vs ') });
      const loud = tied.find(t => !t.isPlayer);
      if (loud) await speak(loud, 'shootoff', { target: tied.find(t => t !== loud) }, { ms: 1100 });
      entries = [];
      clearDice();
      for (const p of tied) {
        hud.banner(p.isPlayer ? '<b>YOUR ROLL</b> — shoot-off!' : `<b>${p.name}</b> — shoot-off`, 900);
        const hand = await rollUntilHand(p, { first: false });
        entries.push({ id: p, hand });
        if (hand.instantWin) { winner = p; break; }
        await wait(200); clearDice();
      }
      if (!winner) res = resolveHands(entries);
    }
    if (!winner && res && res.winner) winner = res.winner;
    if (!winner) { // everyone crapped out: pot rolls over
      carry = pot; pot = 0;
      hud.banner('<b>EVERYBODY CRAPPED OUT</b> — pot rolls over!', 1600);
      await wait(1400);
      clearDice();
      return;
    }
    await payout(winner);
  }

  async function rivalSitoutRoast() {
    hud.banner('<b>YOU</b> sit this one out', 1000);
    ui.boo();
    const r = pick(rivalsIn());
    if (r) await speak(r, 'sitout', { target: player }, { ms: 1100 });
  }

  async function payout(winner, { uncontested = false } = {}) {
    const amount = pot;
    hud.banner(`<b>${winner.isPlayer ? 'YOU TAKE' : winner.name + ' takes'}</b> the pot <em>$${amount}</em>${uncontested ? ' — nobody wanted it' : ''}`, 1500);
    if (!winner.isPlayer) safePose(winner.id, 'win');
    ui.ching();
    if (winner.isPlayer && table.mock) vib(HAPTIC.potWin); // the engine buzzes on payPot('player') itself
    await Promise.race([Promise.resolve(table.payPot(winner.id)).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
    winner.cash += amount; pot = 0;
    hud.setPot(0);
    if (winner.isPlayer) hud.setCash(winner.cash); else hud.setRivalCash(winner.id, winner.cash);
    T.stats = T.stats || { pots: 0 }; T.stats.pots++;
    for (const r of rivalsIn()) { r.mood = Math.max(-1, Math.min(1, r.mood + (r === winner ? -0.15 : 0.12))); hud.markRival(r.id, 'folded', false); }
    if (!winner.isPlayer) {
      await speak(winner, 'win', { amount }, { pose: 'win', ms: 1300 });
      const loser = pick(others(winner).filter(o => o.cash > 0));
      if (loser && Math.random() < 0.45) await speak(loser, 'lose', { target: winner }, { ms: 1100 });
    } else {
      const r = pick(rivalsIn());
      if (r) await speak(r, 'youwin', { target: player }, { ms: 1200 });
    }
    safePose(winner.id, 'idle');
    clearDice();
  }

  async function checkBroke() {
    const broke = rivalsIn().filter(r => r.cash <= 0);
    for (const r of broke) {
      safePose(r.id, 'broke');
      const sp = speak(r, 'broke', {}, { pose: null, ms: T.pauseOnBroke ? 600000 : 1400 });
      T.brokeNow = r.id;
      if (T.pauseOnBroke) { await new Promise(res => { T.resumeBroke = res; }); hud.skip(); }
      await sp;
      const roaster = pick(others(r).filter(o => o.cash > 0));
      if (roaster) await speak(roaster, 'roast', { target: r }, { ms: 1200 });
      hud.removeRival(r.id);
      await Promise.race([Promise.resolve(table.leaveSeat(r.id)).catch(() => {}), new Promise(res => setTimeout(res, 3000))]);
      players = players.filter(p => p !== r);
      T.state.players = players;
      T.stats = T.stats || {}; T.stats.brokeRivals = (T.stats.brokeRivals || 0) + 1;
      if (T.onRivalBroke) await T.onRivalBroke(r);
    }
  }

  // ----- main loop -----
  hud.setPlaying(true);
  await wait(300);
  for (;;) {
    await round();
    hud.clearCallouts();
    await checkBroke();
    if (player.cash <= 0) {
      hud.setPlaying(false);
      const r = pick(rivalsIn());
      if (r) await speak(r, 'roast', { target: player }, { ms: 1400 });
      return { result: 'broke', rounds: T.state.round };
    }
    if (!rivalsIn().length) {
      hud.setPlaying(false);
      return { result: 'won', rounds: T.state.round, cash: player.cash };
    }
    await wait(350);
  }
}
