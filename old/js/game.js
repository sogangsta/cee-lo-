// The table: antes, trash talk, betting, rolls, shoot-offs, side pots, items, raids.
// Pure game logic. Everything visual/audible goes through `io` (see tableio.js; test/table.sim.mjs fakes it).
import { evaluate } from './rules.js';
import { ROSTER } from './data/roster.js';
import { ITEMS, RIVAL_ITEMS } from './data/items.js';
import { decide, round5 } from './ai.js';
import { talkScript } from './talk.js';

export const RAISE_CAP = 3;

export class Table {
  // rivals: [id]; you: {cash, items:[id]}; baseAnte; rng; io
  constructor({ rivals, you, baseAnte = 20, rng = Math.random, io, raidChance = 0.05, rivalBank = null, rivalItems = true }) {
    this.rng = rng;
    this.io = io;
    this.baseAnte = baseAnte;
    this.raidChance = raidChance;
    this.raided = false;
    this.round = 0;
    this.dealer = 0;
    this.players = [{ id: 'you', you: true, cash: you.cash, items: [...you.items], temp: null, tilt: 0 }];
    for (const id of rivals) {
      const R = ROSTER[id];
      const bank = rivalBank ? rivalBank(id, R.bank) : R.bank;
      const items = [];
      if (rivalItems) {
        const n = rng() < 0.55 ? 1 : rng() < 0.4 ? 2 : 0;
        for (let k = 0; k < n; k++) {
          const it = RIVAL_ITEMS[Math.floor(rng() * RIVAL_ITEMS.length)];
          if (!items.includes(it)) items.push(it);
        }
      }
      this.players.push({ id, you: false, cash: round5(bank * (0.8 + rng() * 0.4)), items, temp: { ...R.temperament }, tilt: 0 });
    }
    this.pot = { cash: 0, items: [] };
  }

  get you() { return this.players[0]; }
  get rivals() { return this.players.filter((p) => !p.you && !p.out); }
  get seated() { return this.players.filter((p) => !p.out); }
  potValue() { return this.pot.cash + this.pot.items.reduce((s, it) => s + it.value, 0); }
  anteFor(round) { return round5(this.baseAnte * (1 + 0.22 * (round - 1))); }
  live() { return this.players.filter((p) => !p.out && !p.folded); }
  canAct(p) { return !p.out && !p.folded && !p.allIn; }
  ids(list = this.seated) { return list.filter((p) => !p.you).map((p) => p.id); }

  // Seat order starting left of the dealer.
  order() {
    const s = this.seated;
    const d = this.dealer % s.length;
    return [...s.slice(d + 1), ...s.slice(0, d + 1)];
  }

  putCash(p, amt) {
    amt = Math.max(0, Math.min(amt, p.cash));
    p.cash -= amt; p.bet += amt; p.contrib += amt;
    this.pot.cash += amt;
    if (p.cash <= 0 && !(p.you && p.items.length)) p.allIn = true;
    return amt;
  }

  putItem(p, itemId) {
    const i = p.items.indexOf(itemId);
    if (i < 0) return 0;
    p.items.splice(i, 1);
    let value = ITEMS[itemId].value;
    this.pot.items.push({ id: itemId, from: p.id, value });
    p.bet += value; p.contrib += value;
    return value;
  }

  async playRound() {
    const io = this.io;
    this.round++;
    const ante = this.anteFor(this.round);
    const minRaise = ante;
    this.pot = { cash: 0, items: [] };
    for (const p of this.players) Object.assign(p, { folded: false, allIn: false, bet: 0, contrib: 0, hand: null, tb: [] });

    // who can't play leaves
    for (const p of this.rivals) {
      if (p.cash <= 0 && !p.items.length) await this.tapOut(p);
    }
    if (!this.rivals.length) return { tableCleared: true };
    if (this.you.cash <= 0 && !this.you.items.length) return { youBroke: true };

    await io.roundStart({ round: this.round, ante, table: this });

    // ---- antes ---- (you decide first if you can't cover it: pawn an item, borrow, go short, or leave)
    let youChoice = null;
    if (this.you.cash < ante) {
      youChoice = await io.youShort({ ante, table: this });
      if (youChoice && youChoice.leave) return { youLeft: true };
      if (!(youChoice && youChoice.item) && this.you.cash <= 0) return { youBroke: true };
    }
    for (const p of this.order()) {
      if (p.cash >= ante) { this.putCash(p, ante); continue; }
      if (p.you) {
        if (youChoice && youChoice.item) this.putItem(p, youChoice.item);
        else { this.putCash(p, p.cash); p.allIn = true; }
      } else if (p.items.length && (p.cash <= 0 || this.rng() < 0.5)) {
        const it = p.items[Math.floor(this.rng() * p.items.length)];
        this.putItem(p, it);
        await io.itemIn(p, it, 'ante');
      } else this.putCash(p, p.cash);
    }
    for (const p of this.players) p.bet = 0;
    await io.potChanged(this);

    // ---- trash talk ----
    const present = this.ids();
    const script = talkScript(present, this.rng, present.length >= 4 ? 3 : 2);
    await io.talk(script, this);

    // ---- betting ----
    const ended = await this.betting(ante, minRaise);
    const live = this.live();
    if (live.length === 1) {
      const w = live[0];
      await io.uncontested(w, this);
      return this.award([w], { uncontested: true });
    }

    // ---- 5-0 raid (rare, once a night) ----
    if (!this.raided && this.round >= 2 && this.rng() < this.raidChance) {
      this.raided = true;
      return this.raid();
    }

    // ---- rolls ----
    for (const p of this.order().filter((q) => !q.folded)) {
      p.hand = await this.rollUntilScore(p);
    }
    // ---- shoot off ----
    let best = this.bestOf(live);
    let guard = 0;
    while (best.length > 1 && guard++ < 6) {
      await io.shootOff(best, this);
      for (const p of best) {
        const h = await this.rollUntilScore(p, true);
        p.tb.push(h.rank);
      }
      best = this.bestOf(best);
    }
    return this.award(best.length === 1 ? best : best, { split: best.length > 1 });
  }

  bestOf(list) {
    const key = (p) => [p.hand ? p.hand.rank : -1, ...p.tb];
    let best = [];
    let bk = null;
    for (const p of list) {
      const k = key(p);
      const c = bk ? cmpKey(k, bk) : 1;
      if (c > 0) { best = [p]; bk = k; } else if (c === 0) best.push(p);
    }
    return best;
  }

  async rollUntilScore(p, shootOff = false) {
    let tries = 0;
    for (;;) {
      tries++;
      const res = await this.io.roll(p, { shootOff, tries, table: this });
      if (res.cocked) { await this.io.cocked(p, res, this); continue; }
      const h = evaluate(res.faces);
      await this.io.rolled(p, h, this);
      if (h.scoring) return h;
      if (tries > 40) return evaluate([1, 2, 3]); // safety valve, never seen in practice
    }
  }

  async betting(ante, minRaise) {
    const io = this.io;
    let currentBet = 0, raises = 0;
    const order = this.order();
    let needs = new Set(order.filter((p) => this.canAct(p)));
    let i = 0, guard = 0;
    while (needs.size && this.live().length > 1 && guard++ < 200) {
      const p = order[i++ % order.length];
      if (!needs.has(p)) continue;
      if (!this.canAct(p)) { needs.delete(p); continue; }
      const toCall = Math.max(0, currentBet - p.bet);
      const others = this.live().filter((q) => q !== p);
      // nobody left to bet against and nothing owed
      if (toCall === 0 && others.every((q) => !this.canAct(q)) && currentBet > 0) { needs.delete(p); continue; }
      const enemies = (ROSTER[p.id] && ROSTER[p.id].enemies) || [];
      const ctx = {
        toCall, currentBet, minRaise, pot: this.potValue(), raises, raiseCap: RAISE_CAP, round: this.round, ante,
        enemiesLive: others.some((q) => enemies.includes(q.id)), table: this, player: p,
      };
      let act = p.you ? await io.yourAction(ctx) : decide(p, ctx, this.rng);
      if (!act) act = { type: 'fold' };
      if (act.type === 'raise' && raises >= RAISE_CAP) act = { type: 'call' };
      let amount = 0;
      switch (act.type) {
        case 'fold':
          p.folded = true; needs.delete(p); break;
        case 'check':
        case 'call':
          amount = this.putCash(p, toCall);
          if (toCall > 0 && amount < toCall) p.allIn = true;
          act.type = toCall > 0 ? 'call' : 'check';
          needs.delete(p); break;
        case 'raise': {
          const r = Math.max(minRaise, Math.min(act.amount || minRaise, p.cash - toCall));
          amount = this.putCash(p, toCall + r);
          act.amount = r;
          if (p.bet > currentBet) { currentBet = p.bet; raises++; needs = new Set(order.filter((q) => q !== p && this.canAct(q))); }
          needs.delete(p); break;
        }
        case 'allin':
          amount = this.putCash(p, p.cash);
          p.allIn = true;
          if (p.bet > currentBet) {
            const reopen = p.bet - currentBet >= minRaise;
            currentBet = p.bet;
            if (reopen) { raises++; needs = new Set(order.filter((q) => q !== p && this.canAct(q))); }
            else order.forEach((q) => { if (q !== p && this.canAct(q) && q.bet < currentBet) needs.add(q); });
          }
          needs.delete(p); break;
        case 'item': {
          amount = this.putItem(p, act.item);
          if (p.bet > currentBet) {
            currentBet = p.bet; raises++;
            needs = new Set(order.filter((q) => q !== p && this.canAct(q)));
            needs.delete(p);
          } else if (p.bet >= currentBet) needs.delete(p);
          // else: still owes, acts again
          if (p.cash <= 0 && !p.items.length && p.bet < currentBet) { p.allIn = true; needs.delete(p); }
          break;
        }
      }
      await io.action(p, act, { amount, toCall, currentBet, table: this });
      await io.potChanged(this);
      // anyone now unable to cover simply stays in for what they have (table stakes)
    }
    for (const p of this.players) p.bet = 0;
    return true;
  }

  // Side pots by contribution; items go with the top layer's winner.
  award(winners, { uncontested = false, split = false } = {}) {
    const live = this.live();
    const contenders = uncontested ? winners : live;
    const payouts = new Map();
    const add = (p, v) => payouts.set(p, (payouts.get(p) || 0) + v);
    const all = this.players;
    const levels = [...new Set(contenders.map((p) => p.contrib))].sort((a, b) => a - b);
    let prev = 0, total = 0;
    levels.forEach((L, li) => {
      let layer = 0;
      for (const q of all) layer += Math.max(0, Math.min(q.contrib, L) - Math.min(q.contrib, prev));
      if (li === levels.length - 1) for (const q of all) layer += Math.max(0, q.contrib - L); // dead money above
      const elig = contenders.filter((p) => p.contrib >= L);
      const win = uncontested ? elig : this.bestOf(elig);
      const share = layer / win.length;
      win.forEach((p) => add(p, share));
      total += layer;
      prev = L;
    });
    // Convert value shares into cash + items. The overall winner takes the items and the remainder.
    const top = winners[0];
    let cashLeft = this.pot.cash;
    const result = { winners: winners.map((p) => p.id), payouts: [], items: [], lostItems: [], potValue: total, split };
    const ordered = [...payouts.entries()].sort((a, b) => (a[0] === top) - (b[0] === top)); // top last
    if (!payouts.has(top)) ordered.push([top, 0]);
    for (const [p, v] of ordered) {
      const cash = Math.max(0, Math.floor(p === top ? cashLeft : Math.min(cashLeft, Math.round(v))));
      cashLeft -= cash;
      p.cash += cash;
      result.payouts.push({ id: p.id, cash });
    }
    for (const it of this.pot.items) {
      top.items.push(it.id);
      result.items.push({ ...it, to: top.id });
      if (it.from === 'you' && top.id !== 'you') result.lostItems.push(it);
    }
    // moods: losers tilt, winners cool off
    for (const p of this.players) {
      if (p.out) continue;
      if (winners.includes(p)) p.tilt = Math.max(-0.2, (p.tilt || 0) - 0.1);
      else if (!p.folded) p.tilt = Math.min(0.6, (p.tilt || 0) + 0.15);
      else p.tilt = (p.tilt || 0) * 0.8;
    }
    this.pot = { cash: 0, items: [] };
    this.dealer++;
    result.losers = live.filter((p) => !winners.includes(p)).map((p) => p.id);
    result.uncontested = uncontested;
    return this.io.payout(result, this).then(() => result);
  }

  async raid() {
    const io = this.io;
    const split = this.rng() < 0.5;
    if (split) {
      for (const p of this.players) {
        const cashBack = Math.max(0, p.contrib - this.pot.items.filter((it) => it.from === p.id).reduce((s, it) => s + it.value, 0));
        p.cash += cashBack;
      }
      for (const it of this.pot.items) { const o = this.players.find((p) => p.id === it.from); if (o) o.items.push(it.id); }
    }
    const lost = split ? [] : this.pot.items.filter((it) => it.from === 'you');
    const potValue = this.potValue();
    this.pot = { cash: 0, items: [] };
    this.dealer++;
    await io.raid({ split, potValue, lostItems: lost }, this);
    return { raid: true, split, potValue };
  }

  async tapOut(p) {
    p.out = true;
    await this.io.tappedOut(p, this);
  }

  // After a round: rivals at $0 with nothing to pawn leave.
  async sweep() {
    for (const p of this.rivals) if (p.cash <= 0 && !p.items.length) await this.tapOut(p);
  }
}

function cmpKey(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i] ?? -Infinity, y = b[i] ?? -Infinity;
    if (x !== y) return x - y;
  }
  return 0;
}
