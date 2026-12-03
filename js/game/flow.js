// CEE-LO-FI game flow: event cards, betting, special moves, power-ups, side bets, roast battles, heat streaks,
// rising stakes, put-up-your-stuff, double down, concurrent rival rolls, walk-ins, crowd hype.
import { evaluate, rollRandom, toBills, KIND, effective, resolveRound, beatProb, nastiestDie, kindestDie } from './rules.js';
import { chooseCall, respond, eggTarget, wantsToReact, thinkTime, callsDouble, MOVES, wantsMove } from './ai.js';
import * as talk from './talk.js';
import { createDeck, RULE_CARDS } from './events.js';
import { playVoice, setQuiet, prefetchVoice } from './voice.js';
import { ITEMS } from './hud.js';
import ui from './uisfx.js';

const START_CASH = 60;
const MAX_VISIBLE_REROLLS = 4;
const minBetFor = r => (r >= 10 ? 20 : r >= 7 ? 10 : r >= 4 ? 5 : 1);
const SHOWDOWN_ROUND = 14;          // from here on nobody can sit out or fold
// Late-game ante (pacing): from round 12 everybody antes before the call, doubling every 2 rounds
// ($5, $10, $20, $40, ...). Bets stay capped at $20, so without this a heads-up between two big stacks never ends.
const ANTE_FROM = 12;
const anteFor = r => (r < ANTE_FROM ? 0 : 5 * 2 ** Math.floor((r - ANTE_FROM) / 2));
const MAX_WALKINS = 3;
const SIDE_STAKE = 5;
// ---- pacing (user: too much going on, too fast — keep it interesting, not a constant barrage) ----
const PACE = {
  happeningFirst: [3, 4], happeningGap: [4, 5], happeningMax: 3, // sprinklers, the dog, trains…: between rounds only
  moveFrom: 3, moveGap: 3,                                        // rival special moves: from round 3, 3+ rounds apart
  roastFirst: [5, 6], roastGap: [6, 7], roastMax: 2,               // roast battles: twice a match at most
  sideBetFrom: 3, sideBetGap: 4, sideBetChance: 0.5,               // you betting on rivals: now and then
  rivalSideFrom: 2, rivalSideChance: 0.15,                         // a rival backing / fading you
  doubleFrom: 2, doubleGap: 2,                                     // DOUBLE DOWN: only on a strong hand
  rerollFrom: 2, rerollGap: 3,                                     // RE-ROLL offer: only on a weak hand, every 3+ rounds
  betweenRounds: 1100,                                             // breather after each round (ms)
};
// what a RULE card means once its round is on
const RULE_NOW = { plates: 'House put $10 in the pot', icecream: 'Everybody in tosses an extra $1', sprinkler: 'Wet cardboard — slippery dice',
  dj: 'Shake on the beat — twice the window', grandma_watching: 'No raises this round', lowball: 'Lowest hand wins — 1-2-3 is the boss',
  neighbor: 'Quiet round — max bet $5', sauce_spill: 'Sticky sauce — a stuck die is cocked', double_or_nothing: 'Win with 4-5-6 or trips — house doubles the pot',
  quirk_cannonball: 'Soaked cardboard — slippery dice' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const between = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));
const HEAT_BONUS = [0, 2, 5, 10];   // house bonus for winning while already on heat 1/2/3
const POWER_CHARGES = 3;
const RIVAL_ITEMS = { boxcars: 'KEYS', hot_hand: 'APRON', glitch: 'HELMET', snake_eyes: 'TATTOO GUN', professor: 'TWEED JACKET', big_sauce: 'TONGS', payday: 'KICKS', cloud: 'BUCKET HAT', coach_mac: 'WHISTLE', miss_lucille: 'CHURCH HAT' };
// event card reveal sound (engine audio: recorded file if present, else its synth; quirk cards get theirs from table.fx)
const EVENT_SFX = { plates: ['money'], dj: ['record_scratch'], grandma_watching: ['crowd_ooh', { n: 4 }],
  lowball: ['record_scratch'], sauce_spill: ['smoke_puff'], birthday: ['airhorn'], double_or_nothing: ['airhorn'], group_photo: ['crowd_cheer', { n: 4 }] };
const pick = a => a[Math.floor(Math.random() * a.length)];
const NONE_HAND = evaluate([1, 2, 4]);
const HAPTIC = { celebrate: [40, 50, 40, 50, 40, 50, 160], sad: [220, 90, 380], potWin: [25, 35, 25, 35, 25, 35, 25, 35, 140], tick: [12] };

export async function runGame({ tx, hud, cast, rivals, pool = [], quirks = [] }) {
  const T = window.__ceelo || (window.__ceelo = {});
  const wait = ms => hud.wait(ms);
  const nameOf = c => (cast[c] && cast[c].name) || talk.speechName(c);
  const vib = (p, name) => {
    const hp = tx.haptics;
    if (hp && name && hp[name]) { try { hp[name](); } catch (_) {} return; }
    try { navigator.vibrate && navigator.vibrate(p); } catch (_) {}
  };
  const pauseAt = async name => {
    if (T.pauseAt !== name) return;
    T.pausedAt = name;
    await new Promise(res => { T.resume = () => { T.pausedAt = null; T.pauseAt = null; T.resume = null; res(); }; });
  };

  const player = { id: 'player', isPlayer: true, name: talk.PLAYER_NAME, cash: START_CASH, heat: 0, charges: POWER_CHARGES, jammed: false, items: { chain: 'avail', kicks: 'avail', watch: 'avail', shades: 'avail' }, pendingItem: null };
  const mkRival = (seat, char, cash = START_CASH) => ({ id: seat, char, name: nameOf(char), cash, mood: 0, heat: 0, tilt: 0, moveUsed: false, itemUsed: false, pendingItem: null });
  let players = [player, ...rivals.map(r => mkRival(r.seat, r.char))];
  let walkPool = [...pool];
  let walkIns = 0;
  let callerIdx = Math.floor(Math.random() * players.length);
  let carry = 0, pot = 0;
  let crowdHype = 0;
  let nextRoast = T.forceRoast ? 1 : between(PACE.roastFirst), roasts = 0;
  let nextHappening = between(PACE.happeningFirst), happenings = 0, pendingRule = null;
  let nextMoveRound = PACE.moveFrom, nextSideOffer = PACE.sideBetFrom, nextDouble = PACE.doubleFrom, nextReroll = PACE.rerollFrom, bigPotShown = 0;
  const deck = createDeck(quirks);
  T.state = { players, round: 0, pot: 0, event: null, phase: 'start' };
  T.stats = T.stats || { pots: 0 };

  tx.setSeats(rivals.map(r => ({ seat: r.seat, char: r.char })));
  hud.setRivals(players.filter(p => !p.isPlayer).map(r => ({ seat: r.id, char: r.char, name: r.name, cash: r.cash })));
  hud.setCash(player.cash);
  hud.setPot(0);
  hud.setHeat('player', 0);
  hud.setPlayerItems([]);
  tx.potMood(0);

  const rivalsIn = () => players.filter(p => !p.isPlayer);
  const others = (p, list = rivalsIn()) => list.filter(o => o !== p);
  const tKey = p => (p == null ? 'player' : typeof p === 'string' ? p : p.isPlayer ? 'player' : p.char);
  const tName = p => (p.isPlayer ? 'YOU' : p.name);

  // ---------------------------------------------------------------- talk
  const poses = new Map();
  function safePose(id, pose) { poses.set(id, pose); tx.setPose(id, pose); }
  function speak(p, situation, vars = {}, { pose = 'trash', ms, hold = true } = {}) {
    if (!p || p.isPlayer || !players.includes(p)) return Promise.resolve();
    const line = talk.say(p.char, situation, { amount: vars.amount, target: vars.target != null ? tKey(vars.target) : undefined });
    T.lastLine = line;
    if (pose) safePose(p.id, pose);
    const pr = hud.say(p.id, line.caption, ms);
    playVoice(p.char, line.caption).then(d => { if (d && pr.extend) pr.extend(Math.max(ms || 0, d + 250)); });
    if (pose && pose !== 'idle') pr.then(() => { if (poses.get(p.id) === pose) safePose(p.id, 'idle'); });
    return hold ? pr : Promise.resolve();
  }
  // pick a rival's next line for this situation now and decode its voice clip ahead (speak() then uses that exact line)
  function prep(p, situation, vars = {}) {
    if (!p || p.isPlayer) return;
    try { const l = talk.peek(p.char, situation, { amount: vars.amount, target: vars.target != null ? tKey(vars.target) : undefined }); prefetchVoice(p.char, l.caption); } catch (_) {}
  }
  const timed = (pr, ms) => Promise.race([Promise.resolve(pr).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
  const someRival = (exclude = []) => pick(rivalsIn().filter(r => !exclude.includes(r) && r.cash > 0)) || null;

  // ---------------------------------------------------------------- money
  async function putIn(p, amount) {
    const amt = Math.min(amount, p.cash);
    if (amt <= 0) return 0;
    p.cash -= amt; pot += amt;
    if (p.isPlayer) hud.setCash(p.cash); else hud.setRivalCash(p.id, p.cash);
    const tosses = toBills(amt).map((v, i) => new Promise(res => setTimeout(() => {
      if (tx.mock) ui.bill();
      tx.tossBill(p.id, v).then(res);
    }, i * 100)));
    await Promise.race([Promise.all(tosses), new Promise(r => setTimeout(r, p.isPlayer ? 900 : 260))]);
    setPot(pot);
    return amt;
  }
  function setPot(v) { pot = v; hud.setPot(v); T.state.pot = v; updateCrowd(); tx.potMood(v); }
  function pay(p, amount, where) { // house money or side-bet settlement (no bills)
    if (!amount) return;
    p.cash = Math.max(0, p.cash + amount);
    if (p.isPlayer) hud.setCash(p.cash); else hud.setRivalCash(p.id, p.cash);
    hud.cashPop(where || p.id, amount);
    if (amount > 0) ui.ching();
  }
  function setHeat(p, n) {
    p.heat = Math.max(0, Math.min(3, n));
    hud.setHeat(p.id, p.heat);
    tx.setHeat(p.id, p.heat);
  }

  // ---------------------------------------------------------------- crowd
  // Background partygoers are switched off for now (user: too many / distracting).
  // Crowd count still drives crowd sound effects. Re-enable with ?crowd=1.
  const SHOW_CROWD = /[?&]crowd=1\b/.test(location.search);
  let lastCrowd = 0;
  function updateCrowd(mood = null) {
    const n = Math.max(1, Math.min(10, 2 + Math.floor(pot / 15) + crowdHype));
    tx.setCrowd(SHOW_CROWD ? n : 0, mood || undefined);
    if (SHOW_CROWD && !tx.hasCrowd) hud.setCrowdMeter(n, mood || 'idle');
    T.state.crowd = n;
    if (SHOW_CROWD && n - lastCrowd >= 3 && Math.random() < 0.5) speak(someRival(), 'crowd_hype', {}, { hold: false, pose: null, ms: 1100 });
    lastCrowd = n;
  }
  function hype(n, mood = 'cheer') { crowdHype = Math.max(0, Math.min(6, crowdHype + n)); updateCrowd(mood); }

  // ---------------------------------------------------------------- power-ups
  let decisionResolver = null; // when the decision window is open, MULLIGAN from the dock resolves it
  function refreshDock(can = {}) {
    hud.setPower({ charges: player.charges, jammed: player.jammed, can: { mulligan: false, block: false, hype: player.heat < 3 && player.cash > 0, ...can } });
  }
  function spendCharge() { // -> true if the power-up works, false if Miss Lucille's fan fizzles it
    if (player.charges <= 0) return false;
    player.charges--;
    if (player.jammed) { player.jammed = false; hud.stamp('fizzle', { ms: 800, who: 'FAN SNAP — POWER-UP CANCELED' }); refreshDock(); return false; }
    refreshDock();
    return true;
  }
  hud.onPower = id => {
    if (id === 'hype') {
      if (player.charges <= 0 || player.heat >= 3) return;
      if (!spendCharge()) return;
      setHeat(player, player.heat + 1);
      hud.stamp('heat', { ms: 800, who: `HYPE — HEAT ${player.heat}` });
      tx.sfx('heat_fire'); hype(1);
      refreshDock();
    } else if (id === 'mulligan' && decisionResolver) decisionResolver('mulligan');
  };
  refreshDock();

  // ---------------------------------------------------------------- special moves
  let movesThisRound = 0;
  async function maybeMove(phase, ctx = {}) {
    if (movesThisRound >= 1 && !T.forceMove) return null;
    if (!T.forceMove && T.state.round < nextMoveRound) return null; // pacing: moves are rare, spaced out
    const cands = rivalsIn().filter(r => r.cash > 0 && !r.moveUsed && MOVES[r.char] && MOVES[r.char].phase === phase);
    const forced = cands.find(r => T.forceMove === r.char);
    const r = forced || pick(cands.filter(c => wantsMove(c.char, phase, { round: T.state.round, pot, playerCharges: player.charges, playerLead: player.cash / Math.max(1, avgRivalCash()), ...ctx })));
    if (!r) return null;
    if (forced) T.forceMove = null;
    r.moveUsed = true; movesThisRound++; nextMoveRound = T.state.round + PACE.moveGap;
    const m = MOVES[r.char];
    T.lastMove = { char: r.char, id: m.id, round: T.state.round };
    prep(r, 'special_move');
    hud.clearBubbles();
    await hud.moveSplash({ char: r.char, name: m.name, rival: r.name, desc: m.desc });
    // broom / lag decorate their own rerollDice; munch steals its bill when it resolves; smoke stays until the rivals roll
    if (m.id === 'smoke') tx.fx('smoke', { seat: r.id, on: true });
    else if (m.id === 'jinx') tx.fx('jinx', { seat: r.id, on: true });
    else if (m.id === 'rain') tx.fx('rain', { seat: r.id, value: 5 });
    else if (!['broom', 'lag', 'munch'].includes(m.id)) tx.fx(m.fx, { seat: r.id });
    speak(r, 'special_move', {}, { hold: false, ms: 1500 });
    if (player.charges > 0 && player.cash >= 0) {
      refreshDock({ block: true });
      const block = await hud.blockPrompt(m.name);
      refreshDock();
      if (block) {
        if (spendCharge()) {
          await hud.stamp('blocked', { ms: 800, who: `YOU BLOCKED ${m.name}` });
          hype(1);
          speak(r, 'special_hit', {}, { ms: 1100 });
          return null;
        }
      }
    }
    await wait(350);
    return { id: m.id, rival: r };
  }
  const avgRivalCash = () => { const r = rivalsIn(); return r.length ? r.reduce((s, x) => s + x.cash, 0) / r.length : 1; };

  // ---------------------------------------------------------------- rolling helpers
  function handLabel(hand, lowball) {
    if (!hand || hand.reroll) return 'NO HAND';
    if (hand.kind === KIND.WIN) return lowball ? '4-5-6 (OUT)' : '4-5-6!';
    if (hand.kind === KIND.LOSS) return lowball ? '1-2-3 BOSS!' : '1-2-3';
    if (hand.kind === KIND.TRIPS) return `TRIP ${hand.value}s`;
    return `POINT ${hand.value}`;
  }
  function handKind(hand, lowball) {
    const f = effective(hand, { lowball });
    return f.instantWin ? 'win' : f.instantLoss ? 'bad' : hand.kind === KIND.TRIPS ? 'good' : hand.value >= 5 ? 'good' : '';
  }

  // everybody's dice + score stay posted next to them until the round is over
  const diceOf = new Map();
  function scoreTag(p, hand, E, { note = '', kind = null, dice = null } = {}) {
    const d = dice || diceOf.get(p) || null;
    if (dice) diceOf.set(p, dice);
    const label = handLabel(hand, E.lowball) + (note ? ' · ' + note : '');
    const k = kind != null ? kind : handKind(hand, E.lowball);
    if (p.isPlayer) hud.setPlayerScore(label, k, d);
    else hud.handTag(p.id, label, k, d);
  }

  const HINT = '<b>YOUR ROLL</b> — Shake to mix · Flick to throw';
  async function coachShot() { // test hook (?auto): show the coach mark over the live throw UI, pause, carry on
    if (!T.coachShot || T.coached) return;
    T.coached = true;
    hud.banner(HINT, 0);
    const c = hud.coachMark(tx.raw);
    await pauseAt('coach');
    c.close(); hud.hideBanner();
  }
  async function playerThrow(opts) {
    if (T.autoRoll && !tx.mock && tx.debug && tx.debug.press && tx.debug.release) {
      const pr = tx.playerRoll(opts);
      await coachShot();
      await new Promise(r => setTimeout(r, 120));
      tx.debug.press();
      await new Promise(r => setTimeout(r, 200 + Math.random() * 300));
      tx.debug.release(0.25 + Math.random() * 0.6, Math.random() * 0.8 - 0.4);
      return pr;
    }
    await coachShot();
    if (T.autoRoll && !tx.mock) {
      const r = await tx.rollFor('player');
      if (r && r.dice) return r;
      return { dice: rollRandom(), offBoard: false };
    }
    hud.banner(HINT, 0);
    // first throw of the session: quick coach mark (pointer-transparent; follows the engine's grab / flick events)
    let seen = 0; try { seen = +localStorage.getItem('ceelofi.coached') || 0; } catch (_) {}
    const coach = !T.coached && !T.autoRoll && seen < 3 ? hud.coachMark(tx.raw) : null; // first 3 sessions only
    if (coach) { T.coached = true; try { localStorage.setItem('ceelofi.coached', String(seen + 1)); } catch (_) {} }
    try { return await tx.playerRoll(opts); } finally { hud.hideBanner(); if (coach) coach.close(); }
  }
  const stickyFallback = E => E.sticky && !tx.has('setSticky') && Math.random() < 0.18;
  // what happened to a throw: 'ok' | 'pool' | 'sticky' | 'cocked' | 'off' | 'cleared'
  function classify(r, E) {
    if (!r) return 'cleared';
    if (r.reason === 'cleared') return 'cleared';
    if (r.reason === 'pool' || (Array.isArray(r.pool) && r.pool.length)) return 'pool';
    if ((Array.isArray(r.sticky) ? r.sticky.length > 0 : !!r.sticky) || stickyFallback(E)) return 'sticky';
    if (r.cocked) return 'cocked';
    if (r.offBoard) return 'off';
    return 'ok';
  }
  const KIND_STAMP = { pool: ['offboard', 'SPLASH — IN THE POOL'], sticky: ['cocked', 'STUCK IN THE SAUCE'], cocked: ['cocked', ''], off: ['offboard', ''], cleared: ['rollagain', ''] };
  const keyBonus = r => (r && r.zones && Array.isArray(r.zones.key) && r.zones.key.length ? 2 : r && (r.inKey || r.bonus) ? (r.bonus || 2) : 0);

  // Player rolls until they have a hand. Rival moves can strike. Returns {hand, dice, smoke}.
  async function playerTurn(E, { moves = true, label = 'YOUR ROLL' } = {}) {
    let keys = false, jinx = false, smoke = false;
    if (moves) {
      const pm = await maybeMove('preroll');
      if (pm && pm.id === 'keys') keys = true;
      if (pm && pm.id === 'jinx') jinx = true;
    }
    let attempts = 0, bonusUsed = false, postTried = !moves, whistled = false;
    for (;;) {
      hud.banner(`<b>${label}</b>`, 900);
      let r;
      if (attempts >= MAX_VISIBLE_REROLLS) { let d; do { d = rollRandom(); } while (evaluate(d).reroll); r = { dice: d, offBoard: false, virtual: true }; }
      else r = await playerThrow({ beat: E.dj ? { window: 0.18 } : true, allowBlow: true, energyScale: keys ? 0.5 : 1 });
      if (T.forceDice && T.forceDice.player) r = { ...r, dice: [...T.forceDice.player], offBoard: false, cocked: false, sticky: [], pool: [], reason: '' };
      T.lastRoll = { id: 'player', ...r };
      const kind = classify(r, E);
      if (kind !== 'ok') {
        attempts++;
        const [st, why] = KIND_STAMP[kind];
        hud.setPlayerScore({ pool: 'IN THE POOL', sticky: 'STUCK', cocked: 'COCKED', off: 'OFF THE BOARD', cleared: 'AGAIN' }[kind] + ' — ROLL AGAIN', 'bad', null);
        if (kind !== 'cleared') await hud.stamp(st, { ms: 900, who: why || 'YOU' });
        tx.clearDice(); continue;
      }
      let dice = [...r.dice];
      let hand = evaluate(dice);
      hud.showDice(dice);
      // BLESSED (shake on the beat) / blow on the dice: free re-roll of the worst die on a weak result
      if (!bonusUsed && (r.blessed || r.blown || T.forceBlessed)) {
        bonusUsed = true;
        if (!r.blessed && !r.blown) tx.fx('blessed', { who: 'player', seat: 'player' });
        hud.stamp('blessed', { ms: 900, who: r.blown ? 'BLEW ON THE BONES' : 'ON THE BEAT' });
        hype(1);
        speak(someRival(), r.blown ? 'blow_dice' : 'blessed', {}, { hold: false, ms: 1200 });
        const weak = hand.reroll || (hand.kind === KIND.POINT && (E.lowball ? hand.value >= 4 : hand.value <= 3));
        if (weak) {
          await wait(500);
          const idx = kindestDie(dice, { lowball: E.lowball });
          const rr = await tx.rerollDice([idx], { fx: 'auto', seat: 'player' }, dice);
          dice = [...rr.dice]; hand = evaluate(dice);
          if (rr.virtual) tx.clearDice();
          hud.showDice(dice, { changed: [idx] });
        }
      }
      // Snake Eyes' jinx: the highest die is forced to re-roll once
      if (jinx && !hand.reroll) {
        jinx = false;
        const hi = dice.indexOf(Math.max(...dice));
        await hud.stamp('jinx', { ms: 650, who: 'YOUR HIGH DIE RE-ROLLS' });
        const rr = await tx.rerollDice([hi], { fx: 'jinx', seat: 'player' }, dice);
        dice = [...rr.dice]; hand = evaluate(dice);
        if (rr.virtual) tx.clearDice();
        tx.fx('jinx', { on: false });
        hud.showDice(dice, { changed: [hi] });
      }
      if (hand.reroll) { attempts++; hud.setPlayerScore('NO HAND — ROLL AGAIN', '', dice); await hud.stamp('rollagain', { ms: 800, who: 'YOU' }); tx.clearDice(); continue; }
      // rival moves that strike after your dice settle
      if (!postTried) {
        postTried = true;
        const st = 1 - beatProb(hand, { lowball: E.lowball });
        const m = await maybeMove('postroll', { playerStrength: st });
        if (m && m.id === 'whistle' && !whistled) {
          whistled = true;
          await hud.stamp('penalty', { ms: 700, who: 'RE-THROW THE WHOLE ROLL' });
          tx.clearDice(); hud.hideDice();
          continue;
        }
        if (m && (m.id === 'broom' || m.id === 'lag')) {
          const idx = nastiestDie(dice, { lowball: E.lowball });
          const rr = await tx.rerollDice([idx], { fx: m.id, seat: 'player' }, dice);
          dice = [...rr.dice]; hand = evaluate(dice);
          if (rr.virtual) tx.clearDice();
          hud.showDice(dice, { changed: [idx] });
          await wait(400);
          if (hand.reroll) { attempts++; await hud.stamp('rollagain', { ms: 600, who: 'YOU' }); tx.clearDice(); continue; }
        }
        if (m && m.id === 'smoke') smoke = true;
      }
      // blacktop: a die in the painted key = +$2
      if (keyBonus(r)) { pay(player, keyBonus(r), 'player'); tx.fx('key_bonus', { dice: r.zones && r.zones.key, amount: keyBonus(r) }); hud.banner('<b>IN THE PAINT</b> +$2', 900); }
      diceOf.set(player, dice);
      return { hand, dice, smoke };
    }
  }

  async function showResult(p, hand, E, { quick = false } = {}) {
    const who = tName(p);
    const f = effective(hand, { lowball: E.lowball });
    scoreTag(p, hand, E);
    if (f.instantWin) {
      vib(HAPTIC.celebrate, 'celebrate');
      if (p.isPlayer && !E.lowball) { try { const a = tx.audio; a && a.sting && a.sting('456'); } catch (_) {} }
      hype(2, 'cheer');
      if (!p.isPlayer) safePose(p.id, 'win');
      const st = E.lowball ? hud.stamp('lowball', { ms: 1500, who: `${who} — 1-2-3 IS THE BOSS` }) : hud.stamp('456', { ms: 1500, who });
      if (!p.isPlayer) { speak(p, E.lowball ? 'event_react' : 'r456', {}, { pose: 'win', hold: !quick }); await st; } else await st;
      return;
    }
    if (f.instantLoss) {
      vib(HAPTIC.sad, 'sad'); updateCrowd('gasp');
      const st = E.lowball ? hud.stamp('lowball', { ms: 1300, who: `${who} — 4-5-6 IS OUT` }) : hud.stamp('123', { ms: 1300, who: `${who} — CRAPPED OUT` });
      if (!p.isPlayer) { speak(p, 'r123', {}, { pose: 'broke', ms: 1100, hold: false }); await st; }
      else { await st; rivalReact(p, 'react_bad', 1, false); }
      if (!p.isPlayer) safePose(p.id, 'idle');
      return;
    }
    if (hand.kind === KIND.TRIPS) {
      const st = hud.stamp('trips', { ms: quick ? 1000 : 1300, who: `${who} — TRIP ${hand.value}s` });
      if (!p.isPlayer) { speak(p, 'trips', {}, { pose: 'win', ms: 1100, hold: false }); await st; }
      else { await st; rivalReact(p, 'react_good', 0.8, false); }
      return;
    }
    const pc = hud.pointCallout(hand.value, who, quick ? 900 : 1250);
    const good = E.lowball ? hand.value <= 2 : hand.value >= 5;
    const bad = E.lowball ? hand.value >= 5 : hand.value <= 2;
    if (!p.isPlayer) {
      if (wantsToReact(p.char, quick ? 0.35 : 0.7)) speak(p, good || hand.value === 4 ? 'good' : 'meh', {}, { ms: 1000, hold: false });
      await pc;
    } else {
      if (good) rivalReact(p, 'react_good', 0.6, false);
      else if (bad) rivalReact(p, 'react_bad', 0.6, false);
      await pc;
    }
  }
  async function rivalReact(subject, situation, mul = 1, hold = true) {
    const pool = others(subject).filter(r => r.cash > 0);
    const r = pool.length && pick(pool);
    if (r && wantsToReact(r.char, mul)) await speak(r, situation, {}, { ms: 1100, hold });
  }

  // Rivals roll together (engine rollMany, else one by one) until everyone has a hand.
  async function rollRivals(list, E) {
    const res = new Map();
    let pending = [...list], attempts = 0;
    for (const p of pending) if (Math.random() < 0.2) { speak(p, 'preroll', {}, { pose: null, hold: false, ms: 900 }); break; }
    while (pending.length) {
      let rs;
      if (attempts >= MAX_VISIBLE_REROLLS) rs = pending.map(p => { let d; do { d = rollRandom(); } while (evaluate(d).reroll); return { seat: p.id, dice: d, offBoard: false, virtual: true }; });
      else rs = await tx.rollMany(pending.map(p => p.id), {});
      const next = [], offs = new Set();
      for (let i = 0; i < pending.length; i++) {
        const p = pending[i];
        let r = rs[i] || { dice: rollRandom() };
        if (T.forceDice && T.forceDice[p.id]) r = { ...r, dice: [...T.forceDice[p.id]], offBoard: false, cocked: false, sticky: [], pool: [], reason: '' };
        T.lastRoll = { id: p.id, ...r };
        const kind = classify(r, E);
        if (kind !== 'ok') { hud.handTag(p.id, { pool: 'IN THE POOL', sticky: 'STUCK IN SAUCE', cocked: 'COCKED — AGAIN', off: 'OFF THE BOARD', cleared: 'AGAIN' }[kind], 'bad'); next.push(p); if (kind === 'off' || kind === 'pool') offs.add(p); continue; }
        const hand = evaluate(r.dice);
        if (hand.reroll) { hud.handTag(p.id, 'NO HAND — AGAIN', '', r.dice); next.push(p); continue; }
        if (keyBonus(r)) { pay(p, keyBonus(r)); tx.fx('key_bonus', { dice: r.zones && r.zones.key, amount: keyBonus(r) }); }
        res.set(p, { hand, dice: r.dice }); diceOf.set(p, [...r.dice]);
      }
      attempts++;
      if (next.length) {
        if (attempts === 1 && Math.random() < 0.4) { const w = pick(next); speak(w, offs.has(w) ? 'offboard' : 'nohand', {}, { pose: null, hold: false, ms: 800 }); }
        await wait(next.length === pending.length ? 700 : 900); // let you read who has to go again
        tx.clearDice();
      }
      pending = next;
    }
    return res;
  }

  // ---------------------------------------------------------------- events
  // a RULE card drawn between rounds takes effect for the round after it (its fx already played)
  function applyEvent(ev) {
    const E = { id: ev ? ev.id : null, card: ev };
    if (!ev) return E;
    switch (ev.id) {
      case 'plates': E.plates = 10; break;
      case 'icecream': E.icecream = true; break;
      case 'sprinkler': case 'quirk_cannonball': E.slip = true; tx.setPhysics({ friction: 0.12, slip: 0.7 }); break;
      case 'dj': E.dj = true; break;
      case 'grandma_watching': E.noRaise = true; break;
      case 'lowball': E.lowball = true; break;
      case 'neighbor': E.quiet = true; E.maxBet = 5; setQuiet(true); break;
      case 'sauce_spill': E.sticky = true; tx.setSticky(true); break;
      case 'double_or_nothing': E.doubleOrNothing = true; break;
    }
    return E;
  }
  function endEvent(E) {
    if (E.slip) tx.setPhysics({});
    if (E.sticky) tx.setSticky(null);
    if (E.quiet) setQuiet(false);
  }

  // ---------------------------------------------------------------- happenings (between rounds)
  // Sprinklers, the dog, the train, pigeons… a couple of times a match, only after a round is done,
  // so they never cut into betting or rolling. RULE cards set up the next round; the rest play out now.
  const stackVictim = (min = 2) => pick(players.filter(p => p.cash > min)) || null;
  async function happening() {
    happenings++;
    nextHappening = T.state.round + between(PACE.happeningGap);
    const forced = T.forceEvent; if (T.forceEventOnce) T.forceEvent = null;
    const ev = deck.draw(forced);
    T.state.event = ev.id; T.state.phase = 'happening';
    hud.clearHandTags(); hud.hideDice(); hud.setEventChip(null);
    const isRule = RULE_CARDS.has(ev.id);
    const evSfx = EVENT_SFX[ev.id];
    if (evSfx) setTimeout(() => tx.sfx(evSfx[0], evSfx[1] || {}), 150);
    // the spectacle runs while the card is up
    const fxName = ev.id === 'quirk_cannonball' ? 'cannonball' : ev.id === 'group_photo' ? null : ev.quirk ? (ev.fx || ev.quirk) : ['dog', 'sprinkler', 'icecream'].includes(ev.id) ? ev.id : null;
    const fxOpts = fxName === 'wind' || fxName === 'pigeon' ? { steal: false } : {};
    const fxP = fxName ? timed(tx.fx(fxName, fxOpts), 3500) : Promise.resolve();
    const reactor = Math.random() < 0.6 ? someRival() : null;
    prep(reactor, 'event_react');
    await hud.eventCard(ev, 2300);
    if (reactor) speak(reactor, 'event_react', {}, { hold: false, pose: null, ms: 1500 });
    if (isRule) {
      pendingRule = ev;
      hud.setEventChip({ ...ev, title: 'NEXT: ' + ev.title });
    } else if (ev.id === 'dog') {
      const v = stackVictim(2);
      if (v) { await wait(500); pay(v, -2, v.isPlayer ? 'player' : v.id); hud.banner(`<b>THE DOG</b> ran off with ${v.isPlayer ? 'YOUR' : v.name + "'s"} $2`, 1800); }
    } else if (ev.id === 'birthday') {
      const bday = someRival();
      if (bday) {
        hud.banner(`<b>HAPPY BIRTHDAY ${bday.name.toUpperCase()}</b> — everybody gives $1`, 1900);
        for (const p of players) if (p !== bday && p.cash > 1) { pay(p, -1, p.isPlayer ? 'player' : p.id); pay(bday, 1); }
        await wait(600);
      }
    } else if (ev.id === 'group_photo') {
      for (const r of rivalsIn()) safePose(r.id, 'win');
      await timed(tx.fx('photo_flash'), 2500); hype(2, 'cheer');
      for (const r of rivalsIn()) safePose(r.id, 'idle');
    } else if (ev.quirk === 'wind' || ev.quirk === 'pigeon') {
      const v = stackVictim(1);
      if (v) { await wait(400); pay(v, -1, v.isPlayer ? 'player' : v.id); hud.banner(`<b>${ev.quirk === 'wind' ? 'GONE WITH THE WIND' : 'PIGEON THIEF'}</b> — ${v.isPlayer ? 'YOU lose' : v.name + ' loses'} $1`, 1700); }
    }
    await fxP;
    await wait(900);
    hud.clearBubbles();
  }

  // ---------------------------------------------------------------- roast battle
  async function roastBattle() {
    roasts++; nextRoast = T.state.round + between(PACE.roastGap);
    const r = pick(rivalsIn().filter(x => x.cash > 0 && !x.tilt)) || someRival();
    if (!r) return;
    T.state.phase = 'roast';
    const options = talk.comebacks(r.char);
    for (const o of options) prefetchVoice('player', o.caption);
    for (const t of ['savage', 'mid', 'weak']) prep(r, 'comeback_reaction_' + t);
    hud.banner(`<b>ROAST BATTLE</b> — ${r.name} vs YOU`, 1400);
    speak(r, 'roast_battle_open', {}, { hold: false, ms: 4600 });
    await wait(900);
    const choice = await hud.roastBattle({ rivalName: r.name, options });
    let tier = 'weak';
    if (choice) {
      tier = choice.tier;
      hud.clearBubbles();
      const pp = hud.sayPlayer(choice.caption);
      playVoice('player', choice.caption).then(d => { if (d && pp.extend) pp.extend(d + 250); });
      await wait(1200);
    } else hud.banner('<b>TOO SLOW!</b> the crowd laughs at you', 1200);
    T.lastRoast = { char: r.char, tier };
    if (tier === 'savage') {
      r.tilt = 2; hud.setTilt(r.id, true); r.mood = 1;
      hype(2, 'cheer'); tx.sfx('crowd_ooh', { n: T.state.crowd || 4 });
      hud.stamp('roasted', { ms: 900, who: `${r.name} GOT ROASTED — TILTED` });
      await speak(r, 'comeback_reaction_savage', {}, { ms: 1300 });
    } else if (tier === 'mid') {
      await speak(r, 'comeback_reaction_mid', {}, { ms: 1100 });
    } else {
      setHeat(r, r.heat + 1);
      hype(1, 'laugh'); tx.sfx('crowd_laugh', { n: T.state.crowd || 4 });
      hud.stamp('roasted', { ms: 900, who: `YOU GOT ROASTED — ${r.name} HEATS UP` });
      await speak(r, 'comeback_reaction_weak', {}, { ms: 1200 });
    }
    hud.clearBubbles();
  }

  // ---------------------------------------------------------------- one round
  async function round() {
    const R = ++T.state.round;
    movesThisRound = 0;
    pot = carry; carry = 0; setPot(pot);
    hud.clearHandTags(); hud.hideDice();
    const active = players.filter(p => p.cash > 0);
    callerIdx = callerIdx % active.length;
    let caller = active[callerIdx];
    callerIdx++;
    const put = new Map(); const folded = new Set();
    let bet = 0;
    crowdHype = Math.max(0, crowdHype - 1);
    for (const r of rivalsIn()) if (r.tilt > 0) { r.tilt--; if (!r.tilt) { hud.setTilt(r.id, false); r.mood = Math.min(r.mood, 0.3); } }

    // --- stakes ---
    const minBet = minBetFor(R);
    const showdown = R >= SHOWDOWN_ROUND;
    T.state.phase = 'stakes';
    if (R > 1 && minBet !== minBetFor(R - 1)) {
      ui.whoosh();
      speak(someRival(), 'stakes_up', {}, { hold: false, ms: 1300 });
      await hud.stamp('stakes', { ms: 1100, who: `$${minBet} MINIMUM`, hold: 'stakes' });
    }
    if (R === SHOWDOWN_ROUND) { hud.banner(`<b>SHOWDOWN!</b> no more sitting out`, 1800); await wait(1100); }
    else if (!(R > 1 && minBet !== minBetFor(R - 1))) { hud.banner(`<b>ROUND ${R}</b> · $${Math.min(minBet, 20)} minimum`, 1100); await wait(700); }

    // --- this round's rule (set up by a happening between rounds; most rounds have none) ---
    T.state.phase = 'event';
    const ev = pendingRule; pendingRule = null;
    T.state.event = ev ? ev.id : null;
    const E = applyEvent(ev);
    const maxBet = E.maxBet || 20;
    if (ev) {
      const now = RULE_NOW[ev.id] || ev.rule;
      hud.setEventChip({ ...ev, rule: now });
      hud.banner(`<b>${esc(ev.title)}</b> — ${esc(now)}`, 2200);
      await wait(1300);
    } else hud.setEventChip(null);
    if (E.plates) { setPot(pot + E.plates); hud.cashPop('pot', E.plates); ui.ching(); await wait(500); }

    // --- showdown ante ---
    const ante = anteFor(R);
    const anted = [];
    if (ante) {
      T.state.phase = 'ante';
      if (ante !== anteFor(R - 1)) { ui.whoosh(); await hud.stamp('stakes', { ms: 900, who: `ANTE UP · $${ante} EACH` }); }
      hud.banner(`<b>ANTE</b> — everybody in for <em>$${ante}</em>`, 1300);
      for (const p of active) if (await putIn(p, ante)) anted.push(p);
      if (caller.cash <= 0) caller = active.find(p => p.cash > 0) || caller;
    }

    // --- start-of-round moves + roast battle ---
    const fan = await maybeMove('start');
    if (fan && fan.id === 'fan') { player.jammed = true; refreshDock(); hud.banner('<b>FAN SNAP</b> — your next power-up is canceled', 1400); }
    if (R >= nextRoast && roasts < PACE.roastMax && rivalsIn().length) await roastBattle();

    // --- the call ---
    T.state.phase = 'betting';
    const capBet = v => Math.min(v, maxBet);
    if (caller.isPlayer && player.cash <= 0) bet = 0; // everybody went all-in on the ante: straight to the dice
    else if (caller.isPlayer) {
      hud.banner('<b>YOUR CALL</b>', 1400);
      bet = await hud.askCall(player.cash, Math.min(minBet, maxBet), !showdown, maxBet);
      if (!bet) { folded.add(player); await rivalSitoutRoast(); caller = active.find(p => !p.isPlayer); }
    }
    if (!caller.isPlayer) {
      const tableMin = Math.min(...active.map(p => p.cash));
      bet = chooseCall(caller.char, caller.cash, { mood: caller.mood, tableMin, maxBet, tilted: caller.tilt > 0 });
      if (bet < Math.min(minBet, maxBet)) bet = Math.min(minBet, maxBet, caller.cash);
      hud.banner(`<b>${caller.name}</b> calls <em>$${bet}</em>`, 1400);
      await wait(thinkTime(caller.char));
      speak(caller, 'call', { amount: bet }, { hold: false });
    }
    put.set(caller, await putIn(caller, bet));
    await wait(500);

    // --- going around ---
    const start = active.indexOf(caller);
    const order = active.slice(start + 1).concat(active.slice(0, start)).filter(p => !folded.has(p));
    let raised = null;
    const decide = async (p, canRaise) => {
      const have = put.get(p) || 0;
      if (have >= bet || p.cash <= 0) return;
      canRaise = canRaise && !E.noRaise;
      if (p.isPlayer) {
        const egger = rivalsIn().find(r => r.cash > 0 && eggTarget(r.char, [{ id: 'player' }], 0.5));
        if (egger) speak(egger, 'egg', { target: player }, { hold: false, ms: 1500 });
        const a = await hud.askBet({ bet, put: have, cash: p.cash, canRaise, canFold: !showdown, maxBet });
        hud.clearBubbles();
        if (a.action === 'fold') { folded.add(p); if (have === 0) await rivalSitoutRoast(); else hud.banner('<b>YOU</b> fold', 900); return; }
        if (a.action === 'raise' && canRaise) { bet = capBet(a.to); raised = p; hud.banner(`<b>YOU</b> raise to <em>$${bet}</em>`, 1200); ui.whoosh(); }
        else hud.banner(`<b>YOU</b> ${have ? 'top up' : 'match'} <em>$${Math.min(p.cash, bet - have)}</em>`, 900);
        put.set(p, have + await putIn(p, bet - have));
        return;
      }
      let egged = false;
      const eggers = others(p).filter(o => !folded.has(o) && o.cash > 0);
      const eg = eggers.length && pick(eggers);
      if (eg && eggTarget(eg.char, [{ id: p.id }], 0.5)) { egged = true; speak(eg, 'egg', { target: p }, { hold: false, ms: 1400 }); await wait(500); }
      await wait(thinkTime(p.char));
      const d = respond(p.char, { bankroll: p.cash, put: have, bet, canRaise, egged, mood: p.mood, tilted: p.tilt > 0, maxBet });
      if (showdown && d.action === 'fold') d.action = 'match';
      if (d.action === 'fold') { folded.add(p); hud.markRival(p.id, 'folded'); speak(p, 'fold', {}, { pose: 'idle', ms: 1000, hold: false }); await wait(350); return; }
      if (d.action === 'raise' && canRaise && d.to > bet) {
        bet = capBet(d.to); raised = p;
        const victim = pick(others(p, active).filter(o => !folded.has(o))) || player;
        hud.banner(`<b>${p.name}</b> raises to <em>$${bet}</em>`, 1300);
        ui.whoosh();
        speak(p, 'raise', { amount: bet, target: victim }, { hold: false });
      } else if (Math.random() < 0.25) speak(p, 'match', { amount: bet }, { hold: false, pose: null, ms: 1100 });
      put.set(p, have + await putIn(p, bet - have));
      await wait(350);
    };
    for (const p of order) { if (!folded.has(p)) await decide(p, !raised); }
    if (raised) {
      const again = active.slice(start).concat(active.slice(0, start)).filter(p => !folded.has(p) && p !== raised && (put.get(p) || 0) < bet && p.cash > 0);
      for (const p of again) await decide(p, false);
    }
    hud.clearBubbles();
    for (const p of anted) if (!folded.has(p) && !put.has(p)) put.set(p, 0); // all-in on the ante: still in the round
    let inRound = active.filter(p => !folded.has(p) && put.has(p));

    // --- after the bets: ice cream, make-it-rain, fanum tax ---
    if (E.icecream && inRound.length > 1) { hud.banner('<b>ICE CREAM MONEY</b> — $1 each in the pot', 1400); for (const p of inRound) await putIn(p, 1); }
    if (inRound.length > 1) {
      const m = await maybeMove('bets', {});
      if (m && m.id === 'rain' && m.rival.cash > 0) {
        const rain = Math.min(5, m.rival.cash);
        await putIn(m.rival, rain);
        if (!inRound.includes(m.rival)) inRound.push(m.rival);
        for (const p of [...inRound]) {
          if (p === m.rival || p.cash <= 0) continue;
          let ok;
          if (p.isPlayer) ok = (await hud.matchOrFold({ title: `${m.rival.name.toUpperCase()} MADE IT RAIN`, sub: 'Match the extra or fold', amount: Math.min(rain, p.cash) })) === 'match';
          else ok = callsDouble(p.char, null, { extra: rain, bankroll: p.cash, tilted: p.tilt > 0, rolled: { beats: Math.random() < 0.6 } });
          if (ok) await putIn(p, rain); else { folded.add(p); inRound = inRound.filter(x => x !== p); if (!p.isPlayer) hud.markRival(p.id, 'folded'); else hud.banner('<b>YOU</b> fold', 900); }
        }
      }
      if (m && m.id === 'munch' && pot > 0) {
        const got = await timed(tx.fx('munch', { seat: m.rival.id, value: 1 }), 2500);
        const amt = Math.max(1, Math.min(pot, (got && +got.stolen) || 1));
        setPot(pot - amt); pay(m.rival, amt, 'pot');
      }
    }
    if (pot >= 60 && pot >= bigPotShown + 40) { bigPotShown = pot; hud.stamp('bigpot', { ms: 1100 }); speak(pick(inRound.filter(p => !p.isPlayer)), 'bigpot', {}, { ms: 1000, hold: false }); hype(1); }
    updateCrowd();

    if (inRound.length === 1) { endEvent(E); await payout(inRound[0], { uncontested: true, E, entries: [], put }); return; }

    // --- rolling: player first (so DOUBLE DOWN means something), then rivals together ---
    T.state.phase = 'rolling';
    const entries = [];
    let instant = null, smokeHidden = null;
    const playerIn = inRound.includes(player);
    let rivalBet = null;
    // side bets are occasional: decide now whether this round has one (yours on rivals, or a rival's on you)
    const rivalCount = inRound.filter(p => !p.isPlayer).length;
    const offerSide = !T.noSideBets && R >= nextSideOffer && rivalCount >= 2 && player.cash >= SIDE_STAKE * 2 && (T.forceSideBets || Math.random() < PACE.sideBetChance);
    if (offerSide) nextSideOffer = R + PACE.sideBetGap;
    if (playerIn) {
      // a rival side-bets on you (now and then, never in a round you get your own side bets)
      const sb = pick(rivalsIn().filter(r => r.cash >= 10));
      if (sb && !offerSide && R >= PACE.rivalSideFrom && Math.random() < PACE.rivalSideChance) {
        rivalBet = { r: sb, back: Math.random() < 0.45 };
        hud.banner(`<b>${sb.name}</b> ${rivalBet.back ? 'bets $' + SIDE_STAKE + ' you roll good' : 'bets $' + SIDE_STAKE + ' you roll trash'}`, 1800);
        await wait(1200);
      }
      const pt = await playerTurn(E);
      let { hand, dice } = pt;
      if (pt.smoke) {
        smokeHidden = { hand, dice };
        hud.showDice(dice, { hidden: true, label: 'SMOKED OUT' });
        hud.setPlayerScore('HIDDEN IN SMOKE', '', null);
        hud.stamp('smoke', { ms: 900, who: 'RESULT HIDDEN TILL THE RIVALS ROLL' });
      } else {
        await showResult(player, hand, E);
        // ONE clear choice after your roll, and only when it matters:
        //   strong hand -> DOUBLE DOWN?   weak hand + a power-up left -> RE-ROLL A DIE?
        const f = effective(hand, { lowball: E.lowball });
        if (!f.instantWin && !f.instantLoss) {
          const strength = 1 - beatProb(hand, { lowball: E.lowball });
          const extra = Math.min(bet, player.cash);
          const othersIn = inRound.some(p => !p.isPlayer);
          const canDouble = othersIn && extra > 0 && !E.noRaise && R >= nextDouble && strength >= 0.6;
          const canMull = !canDouble && player.charges > 0 && R >= nextReroll && strength <= 0.36;
          if (canDouble || canMull) {
            await wait(400);
            refreshDock({ mulligan: canMull });
            if (canMull) nextReroll = R + PACE.rerollGap;
            const choice = await new Promise(res => { decisionResolver = res; hud.decision({ double: canDouble ? extra : null, mulligan: canMull, ms: 4500 }).then(res); });
            decisionResolver = null; hud.closePrompts(); refreshDock();
            if (choice === 'mulligan') {
              const idx = await hud.pickDie(dice);
              hud.showDice(dice);
              if (idx != null && spendCharge()) {
                const rr = await tx.rerollDice([idx], { fx: 'mulligan', seat: 'player' }, dice);
                dice = [...rr.dice]; hand = evaluate(dice);
                if (rr.virtual) tx.clearDice();
                hud.showDice(dice, { changed: [idx] });
                if (hand.reroll) { hud.setPlayerScore('NO HAND — ROLL AGAIN', '', dice); await hud.stamp('rollagain', { ms: 800, who: 'YOU' }); tx.clearDice(); ({ hand, dice } = await playerTurn(E, { moves: false })); }
                await showResult(player, hand, E, { quick: true });
              }
            } else if (choice === 'double') {
              nextDouble = R + PACE.doubleGap;
              await putIn(player, extra);
              hud.stamp('double', { ms: 1100, who: `+$${extra} — MATCH OR FOLD` });
              hype(1);
              speak(pick(inRound.filter(p => !p.isPlayer)), 'double_down', {}, { hold: false, ms: 1300 });
              await wait(900);
              for (const p of inRound.filter(x => !x.isPlayer)) {
                const ok = callsDouble(p.char, hand, { extra, bankroll: p.cash, tilted: p.tilt > 0, lowball: E.lowball });
                if (ok && p.cash > 0) { await putIn(p, extra); hud.handTag(p.id, 'MATCHED', ''); }
                else { folded.add(p); hud.markRival(p.id, 'folded'); hud.handTag(p.id, 'FOLDED', 'bad'); speak(p, 'fold', {}, { hold: false, pose: 'idle', ms: 900 }); }
                await wait(350);
              }
              inRound = inRound.filter(p => !folded.has(p));
              await wait(500);
            }
          }
        }
        // The Professor peeks and raises on a weak hand
        if (inRound.length > 1 && !effective(hand, { lowball: E.lowball }).instantWin) {
          const m = await maybeMove('reveal', { playerStrength: 1 - beatProb(hand, { lowball: E.lowball }) });
          if (m && m.id === 'peek' && m.rival.cash > 0) {
            const extra = Math.min(10, m.rival.cash);
            await putIn(m.rival, extra);
            if (!inRound.includes(m.rival)) inRound.push(m.rival);
            const a = await hud.matchOrFold({ title: `${m.rival.name.toUpperCase()} RAISES $${extra}`, sub: 'He peeked at your dice. Match or fold?', amount: Math.min(extra, player.cash), canMatch: player.cash > 0 });
            if (a === 'match') await putIn(player, extra); else { folded.add(player); hud.banner('<b>YOU</b> fold', 1100); }
            for (const p of inRound.filter(x => !x.isPlayer && x !== m.rival)) {
              if (callsDouble(p.char, hand, { extra, bankroll: p.cash, lowball: E.lowball }) && p.cash > 0) await putIn(p, extra);
              else { folded.add(p); hud.markRival(p.id, 'folded'); }
            }
            inRound = inRound.filter(p => !folded.has(p));
          }
        }
      }
      if (inRound.includes(player)) {
        entries.push({ id: player, hand });
        if (effective(hand, { lowball: E.lowball }).instantWin && !smokeHidden) instant = player;
      }
      if (rivalBet && rivalBet.r.cash > 0) {
        const good = hand.kind === KIND.WIN || hand.kind === KIND.TRIPS || (hand.kind === KIND.POINT && hand.value >= 5);
        const won = good === rivalBet.back;
        pay(rivalBet.r, won ? SIDE_STAKE : -Math.min(SIDE_STAKE, rivalBet.r.cash));
        speak(rivalBet.r, won ? 'sidebet_win' : 'sidebet_lose', {}, { hold: false, ms: 1300 });
        await wait(700);
      }
    }

    // --- rivals roll ---
    const rivalRollers = inRound.filter(p => !p.isPlayer);
    const pEntry = entries.find(e => e.id === player);
    if (!instant && !smokeHidden && pEntry && rivalRollers.length === 1 && effective(pEntry.hand, { lowball: E.lowball }).instantLoss) instant = rivalRollers[0];
    if (!instant && rivalRollers.length && (inRound.length > 1)) {
      if (playerIn) await wait(900); // let your result sink in before the rivals go
      tx.clearDice();
      if (smokeHidden) tx.fx('smoke', { on: false });
      let picks = new Map();
      if (offerSide && player.cash >= SIDE_STAKE) {
        T.state.phase = 'sidebets';
        picks = await hud.sideBets(rivalRollers.map(p => ({ seat: p.id, char: p.char, name: p.name })), { stake: SIDE_STAKE });
      }
      T.state.phase = 'rivals';
      hud.banner(rivalRollers.length > 1 ? '<b>RIVALS ROLL</b>' : `<b>${rivalRollers[0].name}</b> rolls`, 1200);
      const res = await rollRivals(rivalRollers, E);
      // reveal: tags for everyone, one stamp for the loudest result, a line or two
      const ordered = rivalRollers.map(p => ({ p, ...res.get(p) }));
      for (const o of ordered) scoreTag(o.p, o.hand, E, { dice: o.dice });
      const loud = ordered.slice().sort((a, b) => (effective(b.hand, E).instantWin ? 3 : b.hand.kind === KIND.TRIPS ? 2 : effective(b.hand, E).instantLoss ? 1 : 0) - (effective(a.hand, E).instantWin ? 3 : a.hand.kind === KIND.TRIPS ? 2 : effective(a.hand, E).instantLoss ? 1 : 0))[0];
      if (loud) await showResult(loud.p, loud.hand, E, { quick: true });
      for (const o of ordered) entries.push({ id: o.p, hand: o.hand });
      await wait(900); // everybody's score is up: take it in
      // settle side bets
      let net = 0;
      for (const [seat, kind] of picks) {
        const o = ordered.find(x => x.p.id === seat); if (!o || player.cash <= 0 && kind) continue;
        const h = o.hand;
        const good = h.kind === KIND.WIN || h.kind === KIND.TRIPS || (h.kind === KIND.POINT && h.value >= 5);
        const won = (kind === 'back') === good;
        const amt = won ? SIDE_STAKE : -Math.min(SIDE_STAKE, player.cash);
        net += amt; pay(player, amt, seat);
        scoreTag(o.p, h, E, { note: won ? 'YOUR BET +$5' : 'YOUR BET -$5', kind: won ? 'good' : 'bad' });
      }
      if (picks.size) { T.stats.sideBets = (T.stats.sideBets || 0) + picks.size; await wait(1100); }
      if (net < 0 && Math.random() < 0.5) speak(someRival(), 'react_bad', {}, { hold: false, ms: 1000 });
    }

    // smoke clears
    if (smokeHidden) {
      tx.fx('smoke', { on: false });
      hud.showDice(smokeHidden.dice, { label: 'SMOKE CLEARS' });
      await showResult(player, smokeHidden.hand, E, { quick: true });
      if (effective(smokeHidden.hand, E).instantWin && inRound.includes(player)) instant = player;
    }

    // --- resolve + shoot-offs ---
    let winner = instant;
    let res = winner ? null : resolveRound(entries, { lowball: E.lowball });
    let finalEntries = entries;
    let shootoffs = 0;
    while (!winner && res && res.tie) {
      const tied = res.tie;
      if (++shootoffs > 4) { winner = pick(tied); hud.banner(`<b>COIN FLIP</b> — ${tName(winner)} takes it`, 1300); await wait(700); break; }
      await hud.stamp('shootoff', { ms: 1300, who: tied.map(tName).join(' vs ') });
      const loudT = tied.find(t => !t.isPlayer);
      if (loudT) await speak(loudT, 'shootoff', {}, { ms: 1000 });
      tx.clearDice();
      const again = [];
      if (tied.includes(player)) {
        const { hand } = await playerTurn(E, { moves: false, label: 'SHOOT-OFF' });
        await showResult(player, hand, E, { quick: true });
        again.push({ id: player, hand });
      }
      const tr = tied.filter(t => !t.isPlayer);
      if (tr.length) {
        const rr = await rollRivals(tr, E);
        for (const t of tr) { const h = rr.get(t).hand; again.push({ id: t, hand: h }); scoreTag(t, h, E, { dice: rr.get(t).dice }); }
        const best = again.filter(a => !a.id.isPlayer).sort((a, b) => (effective(b.hand, E).rank || 0) - (effective(a.hand, E).rank || 0))[0];
        if (best) await showResult(best.id, best.hand, E, { quick: true });
      }
      finalEntries = again;
      res = resolveRound(again, { lowball: E.lowball });
    }
    if (!winner && res && res.winner) winner = res.winner;
    endEvent(E);
    if (!winner) {
      carry = pot; pot = 0;
      hud.banner('<b>EVERYBODY CRAPPED OUT</b> — pot rolls over!', 2000);
      await wait(1800);
      tx.clearDice();
      return;
    }
    const winHand = (finalEntries.find(e => e.id === winner) || entries.find(e => e.id === winner) || {}).hand;
    await payout(winner, { E, winHand, inRound, put });
  }

  async function rivalSitoutRoast() {
    hud.banner('<b>YOU</b> sit this one out', 1000);
    ui.boo(); updateCrowd('boo');
    await speak(someRival(), 'sitout', {}, { ms: 1100 });
  }

  // ---------------------------------------------------------------- payout
  async function payout(winner, { uncontested = false, E = {}, winHand = null, inRound = [], put = new Map() } = {}) {
    T.state.phase = 'payout';
    if (E.photo) { tx.fx('photo_flash'); hype(2, 'cheer'); await wait(300); }
    if (E.doubleOrNothing && winHand && (winHand.kind === KIND.WIN || winHand.kind === KIND.TRIPS) && !uncontested) {
      hud.banner('<b>DOUBLE OR NOTHING</b> — the house doubles the pot!', 1500);
      setPot(pot * 2); hud.cashPop('pot', pot / 2); await wait(700);
    }
    const amount = pot;
    const how = winHand && !uncontested ? ` with ${handLabel(winHand, E.lowball)}` : '';
    hud.winTag(winner.isPlayer ? 'player' : winner.id);
    hud.banner(`<b>${winner.isPlayer ? 'YOU TAKE' : winner.name + ' takes'}</b> the pot <em>$${amount}</em>${how}${uncontested ? ' — nobody wanted it' : ''}`, 2400);
    if (!winner.isPlayer) { safePose(winner.id, 'win'); prep(winner, 'win'); }
    ui.ching();
    if (winner.isPlayer && tx.mock) vib(HAPTIC.potWin);
    await tx.payPot(winner.id);
    winner.cash += amount; pot = 0; setPot(0);
    if (winner.isPlayer) hud.setCash(winner.cash); else hud.setRivalCash(winner.id, winner.cash);
    T.stats.pots++;
    // heat streaks + house bonus
    if (!uncontested) {
      const bonus = HEAT_BONUS[winner.heat] || 0;
      if (bonus) pay(winner, bonus);
      const before = winner.heat;
      setHeat(winner, winner.heat + 1);
      for (const p of players) if (p !== winner && put.has(p) && p.heat) setHeat(p, 0);
      if (winner.heat >= 2 && winner.heat > before) {
        hud.stamp('heat', { ms: 900, who: `${tName(winner)} · HEAT ${winner.heat}${bonus ? ` · HOUSE +$${bonus}` : ''}` });
        if (T.pauseAt === 'heat') { await new Promise(r => setTimeout(r, 120)); await pauseAt('heat'); }
      } else if (bonus) hud.stamp('bonus', { ms: 800, who: `HEAT ${winner.heat} · +$${bonus}` });
      if (winner.heat >= 2 && winner.heat > before) {
        tx.sfx('heat_fire');
        if (winner.isPlayer) speak(someRival(), 'heat_player', {}, { hold: false, ms: 1300 });
        else speak(winner, 'heat_on', {}, { hold: false, ms: 1300 });
      }
    }
    // put-up items change hands
    if (player.pendingItem && put.has(player)) {
      const it = player.pendingItem; player.pendingItem = null;
      if (winner.isPlayer) { player.items[it] = 'kept'; hud.banner(`<b>YOU KEPT YOUR ${ITEMS[it].name}</b>`, 1200); }
      else { player.items[it] = 'lost'; hud.giveItem(winner.id, it); hud.banner(`<b>${winner.name}</b> takes your ${ITEMS[it].name}`, 1400); }
      paintItems();
    }
    for (const r of rivalsIn()) if (r.pendingItem && put.has(r)) {
      const it = r.pendingItem; r.pendingItem = null;
      if (winner !== r && !winner.isPlayer) hud.giveItem(winner.id, it);
      if (winner.isPlayer) T.stats.wonItems = (T.stats.wonItems || []).concat(it);
    }
    for (const r of rivalsIn()) { r.mood = Math.max(-1, Math.min(1, r.mood + (r === winner ? -0.15 : 0.12))); hud.markRival(r.id, 'folded', false); }
    if (!winner.isPlayer) {
      const loser = pick(others(winner).filter(o => o.cash > 0 && put.has(o)));
      const w = speak(winner, 'win', {}, { pose: 'win', ms: 1200 });
      if (loser && Math.random() < 0.4) { await wait(450); speak(loser, 'lose', {}, { ms: 1100, hold: false }); }
      await w;
    } else {
      hype(1, 'cheer');
      await speak(someRival(), 'youwin', {}, { ms: 1100 });
    }
    safePose(winner.id, 'idle');
    tx.clearDice();
  }
  function paintItems() { hud.setPlayerItems(Object.entries(player.items).filter(([, s]) => s === 'lost').map(([id]) => ({ id, state: 'lost' }))); }

  // ---------------------------------------------------------------- broke rivals, walk-ins
  async function checkBroke() {
    const broke = rivalsIn().filter(r => r.cash <= 0);
    const freed = [];
    for (const r of broke) {
      if (!r.itemUsed && Math.random() < (T.rivalPutUpChance != null ? T.rivalPutUpChance : 0.45)) {
        r.itemUsed = true; r.pendingItem = RIVAL_ITEMS[r.char] || 'STUFF';
        r.cash = 10; hud.setRivalCash(r.id, r.cash);
        hud.banner(`<b>${r.name}</b> puts up the ${r.pendingItem} — $10`, 1500);
        await speak(r, 'put_up_item', {}, { ms: 1400 });
        continue;
      }
      safePose(r.id, 'broke');
      const sp = speak(r, 'broke', {}, { pose: null, ms: T.pauseOnBroke ? 600000 : 1400 });
      T.brokeNow = r.id;
      if (T.pauseOnBroke) { await new Promise(res => { T.resumeBroke = res; }); hud.skip(); }
      await sp;
      const roaster = pick(others(r).filter(o => o.cash > 0));
      if (roaster) await speak(roaster, 'roast', { target: r }, { ms: 1200 });
      hud.removeRival(r.id);
      await tx.leaveSeat(r.id);
      players = players.filter(p => p !== r);
      T.state.players = players;
      T.stats.brokeRivals = (T.stats.brokeRivals || 0) + 1;
      freed.push(r.id);
      if (T.onRivalBroke) await T.onRivalBroke(r);
    }
    for (const seat of freed) await walkIn(seat);
  }
  async function walkIn(seat) {
    if (T.noWalkIns || walkIns >= MAX_WALKINS || !walkPool.length || player.cash <= 0 && !Object.values(player.items).includes('avail')) return;
    await wait(T.walkInDelay != null ? T.walkInDelay : 1600);
    const char = walkPool.splice(Math.floor(Math.random() * walkPool.length), 1)[0];
    walkIns++;
    const cash = 40 + 5 * Math.floor(Math.random() * 9);
    const r = mkRival(seat, char, cash);
    players.push(r); T.state.players = players;
    T.stats.walkIns = (T.stats.walkIns || 0) + 1;
    const all = rivalsIn().map(x => ({ seat: x.id, char: x.char }));
    prep(r, 'walkin_arrive');
    hud.banner(`<b>WALK-IN!</b> ${r.name} pulls up with $${cash}`, 1800);
    const st = hud.stamp('walkin', { ms: 1300, who: `${r.name} · $${cash}` });
    await tx.arrive(seat, char, all);
    await st; // the entrance line comes after the stamp (it would cover the bubble)
    hud.addRival({ seat, char, name: r.name, cash }, { fresh: true });
    hype(1, 'cheer');
    const arriveLine = speak(r, 'walkin_arrive', {}, { ms: 1500 });
    await wait(250);
    await pauseAt('walkin');
    await arriveLine;
    const greeter = pick(others(r).filter(o => o.cash > 0));
    if (greeter) await speak(greeter, 'walkin_greet', { target: r }, { ms: 1300 });
  }

  // ---------------------------------------------------------------- player broke: put up your stuff
  async function offerItems() {
    const avail = Object.keys(player.items).filter(k => player.items[k] === 'avail');
    if (!avail.length || !rivalsIn().length) return false;
    T.state.phase = 'putup';
    hud.hideDice(); hud.clearBubbles();
    const id = await hud.putUp(avail);
    if (!id) return false;
    player.items[id] = 'up';
    player.pendingItem = id;
    player.cash += ITEMS[id].value; hud.setCash(player.cash); hud.cashPop('player', ITEMS[id].value);
    hud.banner(`<b>YOU</b> put up your ${ITEMS[id].name} — $${ITEMS[id].value}`, 1500);
    T.stats.putUps = (T.stats.putUps || 0) + 1;
    await speak(someRival(), 'put_up_react', {}, { ms: 1300 });
    return true;
  }

  // ---------------------------------------------------------------- main loop
  hud.setPlaying(true);
  refreshDock();
  updateCrowd();
  await wait(300);
  for (;;) {
    await round();
    await wait(PACE.betweenRounds); // the scores stay posted for a beat before the table resets
    hud.clearCallouts(); hud.clearHandTags(); hud.hideDice(); hud.setEventChip(null);
    await checkBroke();
    if (player.cash <= 0 && !(await offerItems())) {
      hud.setPlaying(false);
      const r = someRival();
      if (r) await speak(r, 'roast', { target: player }, { ms: 1400 });
      return { result: 'broke', rounds: T.state.round };
    }
    if (!rivalsIn().length) {
      hud.setPlaying(false);
      return { result: 'won', rounds: T.state.round, cash: player.cash };
    }
    // a couple of times a match, something happens at the cookout — only here, between rounds
    if ((T.state.round >= nextHappening || T.forceEvent) && happenings < PACE.happeningMax) await happening();
    await wait(500);
  }
}
