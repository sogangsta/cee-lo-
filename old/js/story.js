// Runs data/story.js beat by beat: scenes, nights, hub, collections, endings. Saves after every beat.
import { STORY, CREDITORS, ENDINGS } from './data/story.js';
import { LOCATIONS } from './data/locations.js';
import { ITEMS, PLAYER_START_ITEMS } from './data/items.js';
import { LINE_BY_KEY } from './data/lines.js';
import { pickLine } from './talk.js';
import { DIFFICULTY } from './config.js';
import { saveGame, clearGame, loadProfile, saveProfile } from './save.js';
import { modal, money, esc, el, stamp, toast } from './ui.js';
import { A, img } from './assets.js';
import { sfx } from './audio.js';
import * as H from './haptics.js';

export function newStory(diff = 'normal', hardcore = false) {
  const D = DIFFICULTY[diff] || DIFFICULTY.normal;
  return {
    mode: 'story', v: 1, beat: 0, diff, hardcore,
    cash: D.startCash, items: ['watch', 'chain', 'ring', 'walkman', 'sneakers'],
    debts: Object.fromEntries(Object.entries(CREDITORS).map(([k, c]) => [k, c.debt])),
    strikes: {}, flags: {}, pawned: [], grudges: {}, rep: 0, nights: 0,
    stats: { won: 0, lost: 0, headcracks: 0, trips: 0, biggestPot: 0, raids: 0 },
  };
}

const lineOf = (l) => (l && l.k && LINE_BY_KEY[l.k]) || null;

export async function runStory(app, save) {
  const D = DIFFICULTY[save.diff] || DIFFICULTY.normal;
  while (save.beat < STORY.length) {
    const b = STORY[save.beat];
    if (b.type === 'scene') {
      if (b.chapter) { const { checkpoint, ...rest } = save; save.checkpoint = JSON.stringify(rest); saveGame(save); }
      if (b.pager) app.pagerMessage(b.pager);
      await app.presentScene({ img: b.img, lines: b.lines.map(lineOf).filter(Boolean).map((l) => ({ ...l, who: l.char })), chapter: b.chapter });
      if (b.tutorial && !save.flags.tutorialSeen) { save.flags.tutorialSeen = true; await app.tutorial(); }
    } else if (b.type === 'night') {
      const r = await runNight(app, save, b, D);
      if (r === 'quit') return 'quit';
      if (r && r.ending) return finish(app, save, r.ending);
    } else if (b.type === 'hub') {
      const r = await hub(app, save, b);
      if (r === 'quit') return 'quit';
    } else if (b.type === 'collect') {
      const r = await collect(app, save, b, D);
      if (r && r.ending) return finish(app, save, r.ending);
    } else if (b.type === 'ending') {
      return finish(app, save, b.ending);
    }
    save.beat++;
    saveGame(save);
  }
  return finish(app, save, 'good');
}

async function runNight(app, save, b, D) {
  const loc = LOCATIONS[b.loc] || LOCATIONS.alley;
  const weather = b.weather || app.rollWeather();
  const time = b.time || 'night';
  save.nights++;
  await app.locationIntro(loc, { title: b.title, weather, time, narr: lineOf(b.intro), night: save.nights });
  const res = await app.playTable({
    rivals: b.rivals, you: { cash: save.cash, items: save.items }, baseAnte: Math.round(b.ante * D.anteMul / 5) * 5 || 5,
    rounds: app.debugRounds || b.rounds, raidChance: D.raid, aggro: D.rivalAggro, loc, weather, time, mode: 'story', grudges: save.grudges,
    loan: (you, why) => offerLoan(app, save, you, why),
    title: b.title,
  });
  if (res === 'quit') return 'quit';
  const before = save.cash;
  save.cash = res.cash; save.items = [...res.items];
  for (const k of ['won', 'lost', 'headcracks', 'trips', 'raids']) save.stats[k] = (save.stats[k] || 0) + (res.stats[k] || 0);
  save.stats.biggestPot = Math.max(save.stats.biggestPot || 0, res.stats.biggestPot || 0);
  // grudges: anybody you tapped out tonight comes back angrier
  for (const p of res.table.players) if (!p.you && p.out) save.grudges[p.id] = (save.grudges[p.id] || 0) + 1;
  const delta = save.cash - before;
  await modal({
    img: [A.loc(loc.id, 'intro_dawn'), A.loc(loc.id, 'intro')], kicker: `NIGHT ${save.nights} · ${loc.name.toUpperCase()}`,
    title: res.reason === 'broke' ? 'TAPPED OUT' : res.reason === 'cleared' ? 'TABLE CLEARED' : 'SUN\'S COMING UP',
    body: `<p class="big ${delta >= 0 ? 'good' : 'bad'}">${delta >= 0 ? '+' : ''}${money(delta)}</p><p>You walk with ${money(save.cash)}${save.items.length ? ' and ' + save.items.length + ' item(s)' : ''}.</p>${debtTable(save)}`,
    buttons: [{ id: 'ok', label: 'CONTINUE' }],
  });
  if (save.cash <= 0 && !save.items.length) {
    // one more chance: a loan, or it's over
    const got = await offerLoan(app, save, { cash: 0 }, 'broke');
    if (got > 0) save.cash += got;
    else return { ending: 'broke' };
  }
  return null;
}

// Mid-game loans from Pops' runner. Brutal vig: it all lands on Pops' tab.
export async function offerLoan(app, save, you, why) {
  save.flags.loansTonight = (save.flags.loansTonight || 0);
  if (save.flags.loansTonight >= 3) { toast('Pops stopped answering your pages.'); return 0; }
  const opts = [100, 250, 500];
  const vig = 1.6;
  const c = await modal({
    img: ['chars/pops', 'story/payphone'], kicker: 'PAYPHONE · POPS', title: why === 'broke' ? 'YOU\'RE TAPPED' : 'NEED A LITTLE SOMETHING?',
    body: `<p>Pops' runner can bring cash to the curb. Every dollar comes back at <b>${Math.round((vig - 1) * 100)}% vig</b> on Pops' tab.</p><p class="small">Pops' tab now: ${money(save.debts.pops || 0)}</p>`,
    buttons: [...opts.map((v) => ({ id: String(v), label: `BORROW ${money(v)}`, sub: `owe ${money(v * vig)}`, cls: 'warn' })), { id: 'no', label: 'NO', cls: 'ghost' }],
  });
  if (!c || c === 'no') return 0;
  const v = +c;
  save.debts.pops = (save.debts.pops || 0) + Math.round(v * vig);
  save.flags.loansTonight++;
  sfx('cash'); H.vibrate([30, 40, 30]);
  stamp('loan', { small: true, ms: 700 });
  return v;
}

function debtTable(save) {
  const rows = Object.entries(save.debts).filter(([, v]) => v > 0)
    .map(([k, v]) => `<tr><td>${esc(CREDITORS[k].name)}</td><td>${money(v)}</td><td>${save.strikes[k] ? '✕'.repeat(save.strikes[k]) : ''}</td></tr>`).join('');
  return rows ? `<table class="ledger">${rows}</table>` : '<p class="good">Nobody owns you.</p>';
}

async function hub(app, save, b) {
  save.flags.loansTonight = 0;
  if (b.lines && b.lines.length) await app.presentScene({ img: b.img, lines: b.lines.map(lineOf).filter(Boolean).map((l) => ({ ...l, who: l.char })) });
  if (b.gift && !save.flags[b.gift.once]) {
    save.flags[b.gift.once] = true;
    save.cash += b.gift.cash;
    toast(`Tasha left ${money(b.gift.cash)} on the table.`, { ms: 3000 });
  }
  for (;;) {
    const tier = app.tierFor(save.cash);
    const c = await modal({
      img: [A.story('apartment_' + tier), A.story('apartment_t1'), A.story('payphone')], kicker: 'DAYTIME', title: 'BEFORE THE NEXT GAME',
      body: `<p>Cash: <b>${money(save.cash)}</b></p>${debtTable(save)}`,
      buttons: [{ id: 'pawn', label: 'PAWN SHOP', sub: 'Moe' }, { id: 'go', label: 'HIT THE STREETS ▶', cls: 'go' }, { id: 'quit', label: 'SAVE & QUIT', cls: 'ghost' }],
    });
    if (c === 'pawn') await pawnShop(app, save);
    else if (c === 'quit') { saveGame(save); return 'quit'; }
    else return null;
  }
}

export async function pawnShop(app, save) {
  const RATE = 0.6;
  for (;;) {
    const body = el('div');
    body.appendChild(el('p', '', `<i>“${esc((pickLine('moe', 'shop') || { t: '' }).t)}”</i>`));
    const grid = el('div', 'itemgrid');
    body.appendChild(grid);
    let pick = null;
    const c = await modal({
      img: ['ui/pawn_counter', 'story/pawnshop_intro', 'chars/moe'], kicker: 'MOE\'S PAWN', title: `YOU HAVE ${money(save.cash)}`,
      body, cls: 'pockets',
      buttons: [{ id: 'leave', label: 'LEAVE', cls: 'ghost' }],
      onMount: (card, close) => {
        for (const it of save.items) {
          const b = el('button', 'itemcard');
          b.appendChild(img([A.item(it)], ''));
          b.appendChild(el('div', 'n', esc(ITEMS[it].name)));
          b.appendChild(el('div', 'v', 'SELL ' + money(Math.round(ITEMS[it].value * RATE))));
          b.onclick = () => { pick = { sell: it }; close('pick'); };
          grid.appendChild(b);
        }
        for (const it of save.pawned) {
          const price = ITEMS[it].value;
          const b = el('button', 'itemcard buy');
          b.disabled = save.cash < price;
          b.appendChild(img([`assets/pawn/${it}.jpg`, A.item(it)], ''));
          b.appendChild(el('div', 'n', esc(ITEMS[it].name)));
          b.appendChild(el('div', 'v', 'BUY BACK ' + money(price)));
          b.onclick = () => { pick = { buy: it }; close('pick'); };
          grid.appendChild(b);
        }
      },
    });
    if (c !== 'pick' || !pick) return;
    if (pick.sell) {
      const v = Math.round(ITEMS[pick.sell].value * RATE);
      save.items.splice(save.items.indexOf(pick.sell), 1);
      save.pawned.push(pick.sell);
      save.cash += v; sfx('cash');
      stamp('pawned', { small: true, ms: 700 });
    } else if (pick.buy) {
      const v = ITEMS[pick.buy].value;
      if (save.cash >= v) { save.cash -= v; save.pawned.splice(save.pawned.indexOf(pick.buy), 1); save.items.push(pick.buy); sfx('cash'); }
    }
    saveGame(save);
  }
}

async function collect(app, save, b, D) {
  // everyone whose chapter has come due and isn't paid, the named creditor last (the scene is theirs)
  const order = Object.keys(CREDITORS);
  const upto = order.indexOf(b.creditor);
  const due = order.slice(0, upto + 1).filter((k) => save.debts[k] > 0);
  if (b.final) for (const k of order) if (save.debts[k] > 0 && !due.includes(k)) due.push(k);
  for (const cr of due) {
    const C = CREDITORS[cr];
    const owed = save.debts[cr];
    const collectLine = pickLine(cr, 'collect');
    app.pagerMessage(`911 ${cr.toUpperCase()} ${owed}`);
    sfx('pager'); H.vibrate([30, 50, 30, 50, 30]);
    const canPay = save.cash >= owed;
    const c = await modal({
      img: [A.char(cr), A.story('collect')], kicker: `${C.name.toUpperCase()} WANTS ${money(owed)}`, title: 'COLLECTION',
      body: `<p><i>“${esc(collectLine ? collectLine.t : 'Pay up.')}”</i></p><p>You have <b>${money(save.cash)}</b>.</p>`,
      buttons: [
        { id: 'pay', label: `PAY ${money(owed)}`, cls: 'go', disabled: !canPay },
        { id: 'pawn', label: 'PAWN SOMETHING FIRST', disabled: !save.items.length },
        { id: 'part', label: canPay ? 'PAY PART' : `GIVE HIM ${money(save.cash)}`, cls: 'warn', disabled: save.cash <= 0 },
        { id: 'none', label: 'I DON\'T HAVE IT', cls: 'ghost' },
      ],
      onMount: () => { if (collectLine) app.voiceLine(collectLine); },
    });
    if (c === 'pawn') { await pawnShop(app, save); due.splice(due.indexOf(cr) + 1, 0, cr); continue; }
    if (c === 'pay') {
      save.cash -= owed; save.debts[cr] = 0;
      const pl = pickLine(cr, 'paid');
      await stamp('paid', { ms: 900 });
      await app.presentScene({ img: [A.story('paid_' + cr), A.char(cr, 'win'), A.char(cr)], lines: [pl && { ...pl, who: cr }, { ...LINE_BY_KEY.andre_narr_19, who: 'andre' }].filter(Boolean) });
      continue;
    }
    const pay = c === 'part' ? Math.min(save.cash, owed) : 0;
    save.cash -= pay;
    const rest = owed - pay;
    save.strikes[cr] = (save.strikes[cr] || 0) + 1;
    const sl = pickLine(cr, 'short');
    if (save.strikes[cr] >= D.strikes || b.final) return { ending: 'bad_' + cr };
    save.debts[cr] = Math.round(rest * D.vig / 5) * 5;
    await stamp('pastdue', { ms: 900 });
    await modal({
      img: [A.story('vig'), A.char(cr, 'lose'), A.char(cr)], kicker: 'PAST DUE', title: `NOW YOU OWE ${money(save.debts[cr])}`,
      body: `<p><i>“${esc(sl ? sl.t : 'Next time.')}”</i></p><p>${money(rest)} short, times ${D.vig} vig. Strike ${save.strikes[cr]} of ${D.strikes}. It comes due again next collection.</p>`,
      buttons: [{ id: 'ok', label: 'I HEAR YOU' }],
      onMount: () => { if (sl) app.voiceLine(sl); },
    });
  }
  return null;
}

async function finish(app, save, id) {
  const E = ENDINGS[id] || ENDINGS.good;
  const prof = loadProfile();
  prof.endings[id] = (prof.endings[id] || 0) + 1;
  if (id === 'good') { prof.unlocks.goldDice = true; prof.unlocks.marcus = true; }
  if (id.startsWith('bad_')) prof.unlocks.jojo = true;
  saveProfile(prof);
  await app.presentScene({ img: E.img, lines: E.lines.map(lineOf).filter(Boolean).map((l) => ({ ...l, who: l.char })), chapter: E.title });
  await modal({
    kicker: id === 'good' ? 'THE END' : 'GAME OVER', title: E.title,
    body: `<p>Nights played: ${save.nights}. Biggest pot: ${money(save.stats.biggestPot || 0)}. Head cracks: ${save.stats.headcracks || 0}.</p>${debtTable(save)}${id === 'good' ? '<p class="good">Unlocked: gold dice, Marcus.</p>' : ''}`,
    buttons: [{ id: 'ok', label: 'TITLE' }],
  });
  if (id === 'good' || save.hardcore || !save.checkpoint) clearGame();
  else { const cp = JSON.parse(save.checkpoint); cp.checkpoint = save.checkpoint; saveGame(cp); } // retry the chapter
  return id;
}
