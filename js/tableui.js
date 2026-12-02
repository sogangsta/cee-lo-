// The table on screen: implements the `io` interface that game.js's Table drives
// (talk, betting, throws, results, payouts, raids) on top of the 3D Stage, the physics and the HUD.
import { Table } from './game.js';
import { ROSTER } from './data/roster.js';
import { ITEMS } from './data/items.js';
import { LINES } from './data/lines.js';
import { pickLine } from './talk.js';
import { round5 } from './ai.js';
import { $, el, money, sleep, beat, modal, toast, stamp, ticker, esc } from './ui.js';
import { img, setImg, A, portraitUrls } from './assets.js';
import { sfx, voice, prefetchVoices } from './audio.js';
import * as H from './haptics.js';
import { VIBE } from './config.js';
import { Rail } from './rail.js';

const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const nameOf = (id) => (id === 'you' ? 'You' : id === 'andre' ? 'Andre' : (ROSTER[id] && ROSTER[id].name) || ({ earl: 'Old Man Earl', moe: 'Moe', marcus: 'Marcus', tasha: 'Tasha', jojo: 'Jojo', table: 'The Table' }[id] || id));

export class TableUI {
  constructor(app) {
    this.app = app;
    this.stage = app.stage;
    this.physics = app.physics;
    this.chips = new Map();
    this.speaking = null;
    this.rail = new Rail($('#rail'), { videos: () => app.settings.videos !== false });
  }

  // ---------------------------------------------------------------- night
  // cfg: {rivals, you:{cash, items}, baseAnte, rounds, raidChance, loan: fn|null, title, mode, aggro}
  async playNight(cfg) {
    const app = this.app;
    this.cfg = cfg;
    const t = this.table = new Table({
      rivals: cfg.rivals, you: cfg.you, baseAnte: cfg.baseAnte, io: this, raidChance: cfg.raidChance ?? 0.05,
    });
    for (const p of t.players) if (!p.you && cfg.aggro) {
      p.temp.aggression = Math.max(0, Math.min(1, p.temp.aggression + cfg.aggro));
      p.temp.caution = Math.max(0, Math.min(1, p.temp.caution - cfg.aggro * 0.7));
    }
    if (cfg.grudges) for (const p of t.players) if (cfg.grudges[p.id]) p.tilt = Math.min(0.6, (p.tilt || 0) + 0.25);
    this.stats = { won: 0, lost: 0, biggestPot: 0, headcracks: 0, trips: 0, raids: 0, rounds: 0, wonItems: [], lostItems: [] };
    await this.stage.setRivals(cfg.rivals.map((id) => ({ id, img: [A.circle(id), A.char(id)] })));
    this.buildChips();
    // voice prefetch for the people at this table
    const keys = [];
    for (const id of [...cfg.rivals, 'andre', 'table']) for (const arr of Object.values(LINES[id] || {})) arr.forEach((l) => keys.push(l.k));
    prefetchVoices(keys);
    app.showHUD(true);
    this.updateHUD();
    let reason = null;
    for (;;) {
      if (cfg.rounds && t.round >= cfg.rounds) { reason = 'dawn'; break; }
      const res = await t.playRound();
      this.stats.rounds = t.round;
      if (res.youBroke) {
        if (cfg.loan) {
          const got = await cfg.loan(t.you, 'broke');
          if (got > 0) { t.you.cash += got; this.updateHUD(); continue; }
        }
        reason = 'broke'; break;
      }
      if (res.tableCleared) { reason = 'cleared'; break; }
      if (res.youLeft) { reason = 'walk'; break; }
      await t.sweep();
      this.updateHUD();
      if (!t.rivals.length) { reason = 'cleared'; break; }
      if (t.you.cash <= 0 && !t.you.items.length && !cfg.loan) { reason = 'broke'; break; }
      const left = cfg.rounds ? cfg.rounds - t.round : null;
      const c = await this.betweenRounds(left);
      if (c === 'walk') { reason = 'walk'; break; }
    }
    this.clearPanel();
    this.physics.park(); this.app.diceVisible = false;
    return { reason, cash: t.you.cash, items: t.you.items, stats: this.stats, table: t };
  }

  // ---------------------------------------------------------------- HUD
  // Rival portraits live in the rail (rail.js); the old floating 3D-anchored chips are gone.
  buildChips() {
    $('#chips').innerHTML = '';
    this.chips.clear();
    this.rail.build(this.table.players.filter((p) => !p.you), nameOf, (id) => this.profile(id));
    this._needMeasure = true;
  }
  onResize() { this._needMeasure = true; }

  profile(id) {
    const R = ROSTER[id]; if (!R) return;
    const T = R.temperament;
    const bar = (v) => `<span class="bar"><i style="width:${Math.round(v * 100)}%"></i></span>`;
    modal({
      img: portraitUrls(id), kicker: R.crew || R.role, title: R.nickname || R.name,
      body: `<p>${esc(R.bio)}</p><div class="temper">Aggression ${bar(T.aggression)}<br>Bluff ${bar(T.bluff)}<br>Caution ${bar(T.caution)}</div>`,
      buttons: [{ id: 'ok', label: 'BACK' }], dismiss: 'ok', cls: 'compact',
    });
  }

  layoutChips() {
    if (!this.table || !this._needMeasure) return;
    this._needMeasure = false;
    const bottom = this.rail.measure();
    if (bottom) document.documentElement.style.setProperty('--bubble-top', Math.round(bottom + 10) + 'px');
  }

  updateHUD() {
    const t = this.table; if (!t) return;
    for (const p of t.players) {
      if (p.you) continue;
      let st = '';
      if (p.out) st = 'TAPPED';
      else if (p.folded) st = 'FOLD';
      else if (p.allIn) st = 'ALL IN';
      else if (p.hand) st = p.hand.label;
      else if (p.bet) st = 'BET ' + money(p.bet);
      this.rail.update(p.id, { cash: money(p.cash) + (p.items.length ? ` +${p.items.length}` : ''), status: st, active: this.active === p, folded: p.folded, out: p.out, allin: p.allIn && !p.folded });
      this.stage.setRivalState(p.id, p.out ? 'out' : p.folded ? 'folded' : this.active === p ? 'active' : 'idle');
    }
    const you = t.you;
    const tier = this.app.tierFor(you.cash);
    if (this._tier !== tier) { this._tier = tier; setImg($('#you-face'), this.app.heroPortrait()); }
    $('#you-cash').textContent = money(you.cash);
    $('#you-items').textContent = you.items.length ? `${you.items.length} item${you.items.length > 1 ? 's' : ''}` : 'no items';
    $('#you-status').textContent = you.folded ? 'FOLDED' : you.allIn ? 'ALL IN' : you.hand ? you.hand.label : '';
    const pv = t.potValue();
    $('#pot-amt').textContent = money(pv);
    const pi = $('#pot-items'); pi.innerHTML = '';
    for (const it of t.pot.items.slice(-4)) pi.appendChild(img([A.item(it.id)], 'pot-item'));
    this.stage.setPot(pv, t.anteFor(Math.max(1, t.round)));
    this.app.pagerUpdate && this.app.pagerUpdate(you.cash);
  }

  setActive(p) {
    this.active = p;
    $('#you-box').classList.toggle('active', !!p && p.you);
    this.updateHUD();
  }

  // ---------------------------------------------------------------- talk
  // Show a bubble from `who` (char id, 'andre' or 'table'); voice if recorded, else timed by length. Tap skips.
  async say(who, line, { wait = true, short = false } = {}) {
    if (!line) return;
    const b = $('#bubble');
    const isYou = who === 'andre' || who === 'you';
    b.className = 'bubble in ' + (isYou ? 'you' : who === 'table' ? 'caller' : 'rival');
    const face = b.querySelector('.bubble-face');
    if (who === 'table') face.style.visibility = 'hidden';
    else setImg(face, isYou ? this.app.heroPortrait() : portraitUrls(who));
    b.querySelector('.bubble-name').textContent = isYou ? 'ANDRE' : nameOf(who).toUpperCase();
    b.querySelector('.bubble-text').textContent = line.t;
    const c = this.rail.tiles.get(who);
    const W = window.innerWidth;
    b.classList.remove('tail');
    if (c && c.x != null) {
      b.style.setProperty('--tail', Math.max(24, Math.min(W - 24, c.x)) + 'px');
      b.classList.add('tail');
    }
    if (this.app.settings.subtitles === false) b.querySelector('.bubble-text').textContent = '';
    this.stage.setRivalState(who, 'active');
    const v = await voice(line.k);
    const ms = (short ? 700 : 1100) + line.t.length * (short ? 35 : 48);
    if (wait) {
      if (v) await Promise.race([v.done, beat(v.dur * 1000 + 3000)]);
      else await beat(ms);
      if (v) v.stop();
      b.classList.remove('in');
      await sleep(120);
    } else {
      clearTimeout(this._bubbleT);
      this._bubbleT = setTimeout(() => b.classList.remove('in'), v ? v.dur * 1000 + 200 : ms);
    }
    this.updateHUD();
  }

  bark(id, cat, opts = {}) {
    const line = pickLine(id, cat, { present: this.table ? this.table.ids() : [] });
    return this.say(id, line, { short: true, ...opts });
  }

  async talk(script) {
    let atYou = null;
    for (const l of script) {
      await this.say(l.char, l);
      if (l.to === 'you') atYou = l.char;
    }
    const live = this.table.live().filter((p) => !p.you);
    if (!live.length) return;
    if (!atYou && Math.random() < 0.35 && script.length) atYou = script[script.length - 1].char;
    if (atYou && this.table.players.find((p) => p.id === atYou && !p.out)) await this.talkBack(atYou);
  }

  // Pick 1 of 3 comebacks: cool (calms them), slick (tilts them), hard (can start a scuffle).
  async talkBack(target) {
    const opts = ['cool', 'slick', 'hard'].map((tone) => ({ tone, line: pickLine('andre', tone) })).filter((o) => o.line);
    const panel = this.panel('talkback');
    panel.appendChild(el('div', 'panel-title', `${esc(nameOf(target).toUpperCase())} IS TALKING TO YOU`));
    const timer = el('div', 'timer'); timer.appendChild(el('i'));
    panel.appendChild(timer);
    const choice = await new Promise((res) => {
      for (const o of opts) {
        const b = el('button', 'btn talk ' + o.tone);
        b.innerHTML = `<small>${o.tone.toUpperCase()}</small>${esc(o.line.t)}`;
        b.onclick = () => { H.gestureTick(); res(o); };
        panel.appendChild(b);
      }
      const skip = el('button', 'btn ghost', 'SAY NOTHING');
      skip.onclick = () => res(null);
      panel.appendChild(skip);
      setTimeout(() => res(null), 8000);
    });
    this.clearPanel();
    if (!choice) return;
    await this.say('andre', choice.line);
    const p = this.table.players.find((q) => q.id === target);
    if (!p) return;
    if (choice.tone === 'cool') { p.tilt = Math.max(-0.2, (p.tilt || 0) - 0.15); return; }
    if (choice.tone === 'slick') {
      p.tilt = Math.min(0.8, (p.tilt || 0) + 0.25 + Math.random() * 0.15);
      await this.bark(target, 'burned');
      ticker(`${esc(nameOf(target))} is <b>tilted</b>`);
      return;
    }
    // hard
    p.tilt = Math.min(0.9, (p.tilt || 0) + 0.35);
    const scuffleP = 0.3 + p.temp.aggression * 0.35;
    if (Math.random() > scuffleP) { await this.bark(target, 'burned'); return; }
    await this.scuffle(p);
  }

  async scuffle(p) {
    sfx('scuffle'); H.vibrate(VIBE.scuffle);
    this.stage.impactKick = 1.5;
    await this.bark(p.id, 'scuffle');
    const t = this.table, you = t.you;
    const r = Math.random();
    let body;
    if (r < 0.4 && !p.folded) {
      p.folded = true; p.tilt = 0.9;
      body = `${esc(nameOf(p.id))} kicks the pot money back at the circle and storms off for the round. His stake stays in.`;
    } else if (r < 0.75 && you.cash > 0) {
      const lose = Math.min(you.cash, round5(t.anteFor(t.round)));
      you.cash -= lose; you.contrib += lose; t.pot.cash += lose;
      body = `Somebody shoves you. ${money(lose)} falls out of your hand into the pot. Nobody's giving it back.`;
    } else {
      p.tilt = 0.9; p.temp.caution = Math.max(0, p.temp.caution - 0.2);
      body = `They pull ${esc(nameOf(p.id))} back. He sits down shaking. He'll be betting angry now.`;
    }
    await modal({ img: ['story/scuffle_shove', 'story/scuffle_flip'], kicker: 'SCUFFLE', title: 'HANDS UP', body: `<p>${body}</p>`, buttons: [{ id: 'ok', label: 'BACK TO THE DICE' }] });
    this.app.app && this.app.app.onScuffle && this.app.app.onScuffle(p.id);
    this.updateHUD();
  }

  // ---------------------------------------------------------------- io: flow
  async roundStart({ round, ante }) {
    for (const p of this.table.players) if (!p.you) this.stage.setRivalState(p.id, p.out ? 'out' : 'idle');
    ticker(`ROUND ${round} &nbsp;·&nbsp; ANTE <b>${money(ante)}</b>`);
    this.physics.park(); this.app.diceVisible = false;
    sfx('chips');
    this.updateHUD();
    await sleep(350);
  }

  async potChanged() { this.updateHUD(); }

  async itemIn(p, it, why) {
    toast(`${esc(nameOf(p.id))} throws in <b>${esc(ITEMS[it].name)}</b> (${money(ITEMS[it].value)})`, { icon: [A.item(it)] });
    this.updateHUD();
    await sleep(500);
  }

  async youShort({ ante }) {
    const you = this.table.you;
    const buttons = [];
    for (const it of you.items) buttons.push({ id: 'item:' + it, label: `${ITEMS[it].name.toUpperCase()}`, sub: money(ITEMS[it].value), cls: 'item' });
    if (this.cfg.loan) buttons.push({ id: 'loan', label: 'CALL FOR A LOAN', cls: 'warn' });
    if (you.cash > 0) buttons.push({ id: 'allin', label: `ALL IN ${money(you.cash)}` });
    buttons.push({ id: 'leave', label: 'LEAVE THE TABLE', cls: 'ghost' });
    const c = await modal({ img: ['ui/pockets'], kicker: 'SHORT', title: `ANTE IS ${money(ante)}`, body: `<p>You've got ${money(you.cash)}. Throw something in, call somebody, or get up.</p>`, buttons, cls: 'pockets' });
    if (c && c.startsWith('item:')) { const it = c.slice(5); await this.say('andre', pickLine('andre', 'item'), { wait: false }); return { item: it }; }
    if (c === 'loan') {
      const got = await this.cfg.loan(you, 'short');
      if (got > 0) { you.cash += got; this.updateHUD(); return this.youShort({ ante }); }
      return this.youShort({ ante });
    }
    if (c === 'allin') return null;
    if (c === 'leave') return { leave: true };
    return null;
  }

  // ---------------------------------------------------------------- io: betting
  async yourAction(ctx) {
    const { toCall, minRaise, raises, raiseCap, table } = ctx;
    const you = table.you;
    this.setActive(you);
    const panel = this.panel('bet');
    const head = el('div', 'panel-title', toCall > 0 ? `${money(toCall)} TO CALL` : 'YOUR ACTION');
    panel.appendChild(head);
    const row1 = el('div', 'row');
    const row2 = el('div', 'row');
    panel.append(row1, row2);
    let raiseAmt = minRaise;
    const maxRaise = Math.max(0, you.cash - toCall);
    const act = await new Promise((res) => {
      const mk = (label, cls, fn, dis = false) => { const b = el('button', 'btn ' + cls, label); b.disabled = dis; b.onclick = () => { H.gestureTick(); sfx('tick'); fn(); }; return b; };
      row1.appendChild(mk(toCall > 0 ? 'FOLD' : 'CHECK', toCall > 0 ? 'fold' : 'call', () => res({ type: toCall > 0 ? 'fold' : 'check' })));
      if (toCall > 0) row1.appendChild(mk(you.cash >= toCall ? `CALL ${money(toCall)}` : `CALL ${money(you.cash)}`, 'call', () => res({ type: 'call' }), you.cash <= 0));
      row1.appendChild(mk(`ALL IN<small>${money(you.cash)}</small>`, 'allin', () => res({ type: 'allin' }), you.cash <= 0));
      const canRaise = raises < raiseCap && maxRaise >= minRaise;
      const minus = mk('−', 'step', () => { raiseAmt = Math.max(minRaise, raiseAmt - minRaise); upd(); }, !canRaise);
      const plus = mk('+', 'step', () => { raiseAmt = Math.min(maxRaise, raiseAmt + minRaise); upd(); }, !canRaise);
      const rb = mk('', 'raise', () => res({ type: 'raise', amount: raiseAmt }), !canRaise);
      const upd = () => { rb.innerHTML = `RAISE<small>+${money(raiseAmt)}</small>`; };
      upd();
      row2.append(minus, rb, plus);
      row2.appendChild(mk('POCKETS', 'item', async () => {
        const it = await this.pickItem('Throw something in the pot');
        if (it) res({ type: 'item', item: it });
      }, !you.items.length));
    });
    this.clearPanel();
    this.setActive(null);
    return act;
  }

  async pickItem(title) {
    const you = this.table.you;
    const grid = el('div', 'itemgrid');
    let chosen = null;
    const c = await modal({
      kicker: 'POCKETS', title, body: grid, cls: 'pockets',
      buttons: [{ id: 'cancel', label: 'NEVER MIND', cls: 'ghost' }],
      onMount: (card, close) => {
        for (const it of you.items) {
          const b = el('button', 'itemcard');
          b.appendChild(img([A.item(it)], ''));
          b.appendChild(el('div', 'n', esc(ITEMS[it].name)));
          b.appendChild(el('div', 'v', money(ITEMS[it].value)));
          b.onclick = () => { chosen = it; close('pick'); };
          grid.appendChild(b);
        }
      },
    });
    return c === 'pick' ? chosen : null;
  }

  async action(p, act, { amount }) {
    const T = act.type;
    if (p.you) {
      const cat = { raise: 'raise', call: 'call', fold: 'fold', allin: 'allin', item: 'item' }[T];
      if (T === 'raise' || T === 'allin') { H.vibrate(VIBE[T]); stamp(T, { small: true, ms: 700 }); }
      if (cat && Math.random() < 0.6) this.say('andre', pickLine('andre', cat), { wait: false, short: true });
      if (T === 'item') this.stats.lostItems.push(act.item);
      ticker(`You ${T === 'check' ? 'check' : T === 'item' ? 'throw in ' + esc(ITEMS[act.item].name) : T === 'raise' ? 'raise ' + money(act.amount) : T}`);
      this.updateHUD();
      return;
    }
    this.setActive(p);
    let txt = '';
    if (T === 'fold') txt = 'folds';
    else if (T === 'check') txt = 'checks';
    else if (T === 'call') txt = `calls ${money(amount)}`;
    else if (T === 'raise') txt = `raises <b>${money(act.amount)}</b>`;
    else if (T === 'allin') txt = `goes <b>ALL IN</b> (${money(amount)})`;
    else if (T === 'item') txt = `throws in <b>${esc(ITEMS[act.item].name)}</b>`;
    ticker(`${esc(nameOf(p.id))} ${txt}`);
    if (T === 'raise' || T === 'allin') { H.vibrate(VIBE[T]); sfx('chips'); }
    if (T === 'item') toast(`${esc(nameOf(p.id))} throws in <b>${esc(ITEMS[act.item].name)}</b> (${money(ITEMS[act.item].value)})`, { icon: [A.item(act.item)] });
    const cat = T === 'allin' ? 'raise' : T === 'item' ? 'raise' : T === 'check' ? null : T;
    if (cat && (T !== 'call' || Math.random() < 0.45)) await this.bark(p.id, cat);
    else await sleep(T === 'check' ? 350 : 550);
    this.setActive(null);
  }

  async uncontested(w) {
    ticker(`Everybody folds. ${w.you ? 'You take it.' : esc(nameOf(w.id)) + ' takes it.'}`);
    await sleep(500);
  }

  // ---------------------------------------------------------------- io: dice
  async roll(p, { shootOff, tries }) {
    this.setActive(p);
    if (p.you) return this.yourThrow(shootOff, tries);
    ticker(`${esc(nameOf(p.id))} ${tries > 1 ? 'rolls again' : shootOff ? 'shoots off' : 'is rolling'}…`);
    this.physics.park(); this.app.diceVisible = false;
    // rattle in their fist, with their full-body throw still up while they shake
    const fast = this.app.settings.fastRivals;
    const card = (tries > 1 && Math.random() < 0.6) ? null : this.rail.throwCard(p.id, `${esc(nameOf(p.id).toUpperCase())}<small>${shootOff ? 'SHOOT OFF' : tries > 1 ? 'AGAIN' : 'ROLLING'}</small>`, fast ? 650 : 1000);
    for (let i = 0; i < (card ? (fast ? 5 : 7) : 4); i++) { sfx('rattle', 6, { pan: this.stage.seatX(p.id) / 4 }); await sleep(90 + Math.random() * 60); }
    const T = p.temp || { aggression: 0.5 };
    const energy = 0.35 + Math.random() * 0.4 + T.aggression * 0.2 + (p.tilt || 0) * 0.2;
    this.app.timeScale = this.app.settings.fastRivals ? 1.7 : 1;
    this.app.diceVisible = true;
    this.app.startRecording();
    const res = await this.physics.throw(energy, { from: 'opponent', seat: this.stage.seatX(p.id) * 0.8, aim: (Math.random() - 0.5) * 0.3 });
    this.app.timeScale = 1;
    return res;
  }

  async yourThrow(shootOff, tries) {
    const app = this.app;
    this.physics.park(); app.diceVisible = false;
    const panel = this.panel('throw');
    panel.appendChild(el('div', 'panel-title', shootOff ? 'SHOOT OFF' : tries > 1 ? 'ROLL AGAIN' : 'YOUR ROLL'));
    const hint = el('div', 'hint', app.motionHint());
    panel.appendChild(hint);
    const btn = $('#throwBtn');
    panel.appendChild(btn);
    btn.style.display = '';
    const aimEl = el('div', 'aim'); aimEl.appendChild(el('i'));
    panel.appendChild(aimEl);
    app.aimEl = aimEl;
    const energy = await app.awaitThrow();
    const aim = app.settings.tiltAim ? app.currentAim() : 0;
    $('#hud-bottom').appendChild(btn); btn.style.display = 'none';
    this.clearPanel();
    app.diceVisible = true;
    app.timeScale = 1;
    app.startRecording();
    return this.physics.throw(energy, { from: 'player', aim });
  }

  async cocked(p, res) {
    stamp('cocked', { small: true, ms: 800 });
    H.vibrate(VIBE.cocked);
    this.say('table', pickLine('table', 'cocked'), { wait: false, short: true });
    await sleep(700);
  }

  async rolled(p, h) {
    const T = h.type;
    p.hand = h.scoring ? h : null;
    this.updateHUD();
    if (!h.scoring) {
      H.vibrate(VIBE.nodice);
      ticker(`${esc(nameOf(p.id))}: <b>${h.dice.join('-')}</b> — nothing, roll again`);
      if (Math.random() < 0.5) this.say('table', pickLine('table', 'nothing'), { wait: false, short: true });
      await sleep(650);
      return;
    }
    if (T === '456' || T === 'trips') {
      if (this.app.settings.replays) await this.app.playReplay();
      H.vibrate(VIBE[T]);
      if (p.you && T === '456') this.stats.headcracks++;
      if (p.you && T === 'trips') this.stats.trips++;
      await Promise.all([stamp(T, { ms: 1200 }), this.say('table', pickLine('table', T === '456' ? 'headcrack' : 'trips'), { short: true })]);
    } else if (T === '123') {
      H.vibrate(VIBE['123']);
      await Promise.all([stamp('123', { ms: 1100 }), this.say('table', pickLine('table', 'onetwothree'), { short: true })]);
    } else {
      H.vibrate(VIBE.point);
      ticker(`${esc(nameOf(p.id))}: <b>${h.label}</b> (${h.dice.join('-')})`);
      if (h.value === 1) { stamp('acedout', { small: true, ms: 800 }); this.say('table', pickLine('table', 'acedout'), { wait: false, short: true }); }
      await sleep(900);
    }
    this.setActive(null);
  }

  async shootOff(best) {
    H.vibrate(VIBE.shootoff);
    ticker(`TIE: ${best.map((p) => esc(nameOf(p.id))).join(' vs ')}`);
    await Promise.all([stamp('shootoff', { ms: 1000 }), this.say('table', pickLine('table', 'shootoff'), { short: true })]);
    for (const p of best) p.hand = null;
  }

  // ---------------------------------------------------------------- io: money
  async payout(result) {
    const t = this.table;
    const youWon = result.winners.includes('you');
    const youIn = !t.you.folded;
    const pv = result.potValue;
    this.stats.biggestPot = Math.max(this.stats.biggestPot, pv);
    const yourCash = (result.payouts.find((q) => q.id === 'you') || {}).cash || 0;
    for (const w of result.winners) this.stage.flyCash(w === 'you' ? 'you' : w, Math.min(18, 4 + Math.floor(pv / 60)));
    sfx('cash');
    setTimeout(() => this.updateHUD(), 700); // cash lands on the winner's tile as the bills fly
    if (youWon) {
      this.stats.won += yourCash;
      for (const it of result.items) if (it.to === 'you' && it.from !== 'you') this.stats.wonItems.push(it.id);
      H.vibrate(VIBE.potWin); sfx('win');
      ticker(`You take <b>${money(yourCash)}</b>${result.items.length ? ' + ' + result.items.map((i) => esc(ITEMS[i.id].name)).join(', ') : ''}`);
      const loser = result.losers.find((id) => id !== 'you');
      this.react(result.losers.filter((id) => id !== 'you'), 'lose');
      if (pv >= 300) sfx('cheer');
      await Promise.all([stamp(result.split ? 'push' : 'payday', { ms: 1100 }), this.say('andre', pickLine('andre', 'win'), { short: true })]);
      if (loser && Math.random() < 0.6) await this.bark(loser, 'lose');
      if (pv >= 600 && !result.split) this.app.offerPolaroid && this.app.offerPolaroid(pv, result);
    } else {
      const w = result.winners[0];
      this.stage.setRivalState(w, 'win');
      for (const id of result.winners) if (id !== 'you') this.rail.setMode(id, 'win');
      this.react(result.losers.filter((id) => id !== 'you' && !result.winners.includes(id)), 'lose', 1);
      sfx(youIn ? 'groan' : 'cheer');
      ticker(`${esc(nameOf(w))} takes the pot: <b>${money(pv)}</b>`);
      if (youIn) { H.vibrate(VIBE.potLose); sfx('lose'); this.stats.lost += t.you.contrib; }
      for (const it of result.lostItems) toast(`Your <b>${esc(ITEMS[it.id].name)}</b> goes to ${esc(nameOf(w))}`, { icon: [A.item(it.id)], cls: 'bad' });
      await Promise.all([youIn ? stamp('collected', { ms: 1000 }) : sleep(300), this.bark(w, 'win')]);
      if (youIn && Math.random() < 0.5) this.say('andre', pickLine('andre', 'lose'), { wait: false, short: true });
    }
    this.updateHUD();
    await sleep(400);
  }

  // play a one-shot reaction on up to `max` rivals (keeps video decoders in check)
  react(ids, mode, max = 2) {
    const live = ids.filter((id) => this.rail.tiles.has(id));
    for (const id of live.sort(() => Math.random() - 0.5).slice(0, max)) this.rail.setMode(id, mode);
  }

  async raid({ split, potValue, lostItems }) {
    this.stats.raids++;
    this.stage.triggerPolice();
    sfx('siren'); H.vibrate(VIBE.police);
    const ids = this.table.ids().slice(0, 2);
    await stamp('fiveoh', { ms: 1000 });
    for (const id of ids) await this.bark(id, 'fiveoh');
    await modal({
      img: ['story/raid', 'story/police2'], kicker: 'FIVE-OH', title: split ? 'GRAB AND GO' : 'THE POT IS GONE',
      body: split ? `<p>Spotlight hits the circle. Everybody snatches back what they put in and scatters. Nobody wins, nobody loses.</p>`
        : `<p>Spotlight. Sirens. Everybody runs. ${money(potValue)} stays on the ground for the cops.${lostItems.length ? ' Your ' + lostItems.map((i) => esc(ITEMS[i.id].name)).join(', ') + ' with it.' : ''}</p>`,
      buttons: [{ id: 'ok', label: 'COME BACK WHEN IT\'S CLEAR' }],
    });
    this.updateHUD();
  }

  async tappedOut(p) {
    this.stage.setRivalState(p.id, 'out');
    this.rail.setMode(p.id, 'lose', { hold: 4000 });
    H.vibrate(VIBE.stamp);
    await Promise.all([stamp('tappedout', { ms: 900, small: true }), this.bark(p.id, 'broke')]);
    this.updateHUD();
  }

  async betweenRounds(left) {
    const panel = this.panel('between');
    panel.appendChild(el('div', 'panel-title', left != null ? `${left} ROUND${left === 1 ? '' : 'S'} LEFT TONIGHT` : 'NEXT ROUND?'));
    const row = el('div', 'row');
    panel.appendChild(row);
    const c = await new Promise((res) => {
      const walk = el('button', 'btn ghost', this.cfg.mode === 'quick' ? 'CASH OUT' : 'WALK AWAY');
      walk.onclick = () => { H.gestureTick(); res('walk'); };
      const nxt = el('button', 'btn go', 'NEXT ROUND ▶');
      nxt.onclick = () => { H.gestureTick(); sfx('tick'); res('next'); };
      row.append(walk, nxt);
      this._autoNext = setTimeout(() => res('next'), 12000);
    });
    clearTimeout(this._autoNext);
    this.clearPanel();
    return c;
  }

  // ---------------------------------------------------------------- panel helpers
  panel(kind) {
    const p = $('#panel');
    p.innerHTML = '';
    p.className = 'panel ' + kind;
    return p;
  }
  clearPanel() { const p = $('#panel'); p.innerHTML = ''; p.className = 'panel'; }
}
