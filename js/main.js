// DEAD MONEY - app shell: boot, render loop, screens (title / settings / scenes / quick game / story), throw input.
import { Stage } from './scene.js';
import { DicePhysics } from './physics.js';
import { ShakeInput } from './shake.js';
import * as H from './haptics.js';
import { unlockAudio, sfx, setVolumes, ambience, stopAmbience, music, stopMusic, setRadio, voice, landing, setSurface, prefetchSurface } from './audio.js';
import { TableUI } from './tableui.js';
import { LOCATIONS, LOCATION_IDS } from './data/locations.js';
import { RIVALS, CREDITORS as CRED_IDS, ROSTER } from './data/roster.js';
import { LINE_BY_KEY } from './data/lines.js';
import { LOC_MUSIC } from './data/audio.js';
import { QUICK, PAGER_LCD, DIFFICULTY, VIBE } from './config.js';
import { loadSettings, saveSettings, loadGame, saveGame, clearGame, loadProfile, saveProfile } from './save.js';
import { newStory, runStory } from './story.js';
import { $, el, money, sleep, beat, modal, toast, stamp, esc, closeModals } from './ui.js';
import { A, img, setImg, prefetch, portraitUrls, loadImage } from './assets.js';
import { grainFrames } from './textures.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class App {
  constructor() {
    this.settings = loadSettings();
    this.profile = loadProfile();
    this.timeScale = 1;
    this.diceVisible = false;
    this.rec = []; this.recording = false; this.replaying = null;
    this.tilt = { gamma: null, base: 0, t: 0 };
    const q = new URLSearchParams(location.search);
    this.debugRounds = +q.get('rounds') || 0; // test hook: shorten story nights
  }

  async boot() {
    this.applySafeArea();
    const canvas = $('#gl');
    this.stage = new Stage(canvas, { quality: this.settings.quality === 'auto' ? 'high' : this.settings.quality });
    this.stage.setCameraMode(this.settings.camera);
    this.stage.police.onStart = () => { H.vibrate(VIBE.police); sfx('siren'); };
    this.physics = new DicePhysics({ onImpact: (e) => this.onImpact(e) });
    this.tableUI = new TableUI(this);
    this.shake = new ShakeInput($('#throwBtn'), {
      onStart: () => this.onShakeStart(),
      onPeak: (i, synthetic) => { sfx('rattle', 4 + i * 8); if (!synthetic) H.shakePulse(i); },
      onEnergy: (e) => { $('#throwBtn').style.setProperty('--e', e.toFixed(3)); },
      onRelease: (e) => this.onShakeRelease(e),
    });
    this.applySettings();
    H.initHaptics();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    window.addEventListener('deviceorientation', (e) => { if (e.gamma != null) { this.tilt.gamma = e.gamma; this.tilt.t = performance.now(); } });
    document.addEventListener('pointerdown', () => unlockAudio(), { capture: true });
    document.addEventListener('keydown', () => unlockAudio(), { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopMusic(); });
    $('#menuBtn').onclick = () => this.pauseMenu();
    $('#camBtn').onclick = () => this.toggleCamera();
    $('#you-box').onclick = () => this.tableUI.table && this.tableUI.pickItem('Your pockets').then(() => {});
    this.grain();
    this.resize();
    this.last = performance.now();
    this.perf = { t: 0, n: 0, acc: 0, level: this.stage.quality };
    requestAnimationFrame((t) => this.frame(t));
    prefetch(['assets/ui/logo.png', 'assets/story/title.jpg', 'assets/ui/pager.png', 'assets/loc/alley_floor.jpg']);
    this.registerSW();
    await this.title();
  }

  applySafeArea() {
    const vv = () => document.documentElement.style.setProperty('--vh', (window.innerHeight * 0.01) + 'px');
    vv(); window.addEventListener('resize', vv);
  }

  grain() {
    const frames = grainFrames(4, 140);
    const g = $('#grain');
    let i = 0;
    setInterval(() => { g.style.backgroundImage = `url(${frames[i++ % frames.length]})`; }, 90);
  }

  registerSW() {
    if (!('serviceWorker' in navigator)) return;
    try {
      // must be same-origin as the page (not the <base href> CDN)
      const url = new URL('sw.js', location.href.replace(/[^/]*$/, ''));
      navigator.serviceWorker.register(url.href).catch(() => {});
    } catch (_) {}
  }

  // ---------------------------------------------------------------- layout
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const top = $('#hud-top').getBoundingClientRect();
    const reserve = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-reserve')) || 230;
    const hudOn = !$('#hud').classList.contains('off');
    this.stage.resize(w, h, hudOn ? { top: top.bottom, bottom: h - reserve } : { top: 0, bottom: h });
    this.layoutPager();
    this.tableUI && this.tableUI.onResize();
  }

  layoutPager() {
    const p = $('#pager'), lcd = $('#pager .lcd');
    const r = p.getBoundingClientRect();
    if (!r.width) return;
    lcd.style.left = (PAGER_LCD.x * r.width) + 'px';
    lcd.style.top = (PAGER_LCD.y * r.height) + 'px';
    lcd.style.width = (PAGER_LCD.w * r.width) + 'px';
    lcd.style.height = (PAGER_LCD.h * r.height) + 'px';
    lcd.style.fontSize = Math.max(9, PAGER_LCD.h * r.height * 0.36) + 'px';
  }

  showHUD(on) {
    $('#hud').classList.toggle('off', !on);
    this.resize();
  }

  // ---------------------------------------------------------------- loop
  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.shake.update(dt);
    if (this.replaying) this.replayStep(dt);
    else {
      this.physics.step(dt * this.timeScale);
      this.stage.syncDice(this.physics.dice, this.diceVisible);
      if (this.recording && this.physics.active) this.recordFrame();
      else if (this.recording && !this.physics.active) this.recording = false;
    }
    this.stage.shake = this.shake.holding ? this.shake.energy : 0;
    this.stage.update(dt);
    this.tableUI.layoutChips();
    if (this.shake.holding && this.aimEl) {
      const a = this.currentAim();
      this.aimEl.firstChild.style.transform = `translateX(${(a * 50).toFixed(1)}%) rotate(${(a * 25).toFixed(1)}deg)`;
      const hands = $('#hands');
      hands.style.setProperty('--aim', a.toFixed(3));
    }
    this.autoQuality(dt);
    requestAnimationFrame((tt) => this.frame(tt));
  }

  autoQuality(dt) {
    if (this.settings.quality !== 'auto' || document.hidden) return;
    const P = this.perf;
    P.acc += dt; P.n++;
    if (P.acc < 3) return;
    const avg = P.acc / P.n;
    P.acc = 0; P.n = 0;
    const lv = this.stage.quality;
    if (avg > 0.024 && lv !== 'low') this.stage.setQuality(lv === 'high' ? 'med' : 'low');
    else if (avg < 0.0135 && lv !== 'high' && (P.up = (P.up || 0) + 1) > 3) { P.up = 0; this.stage.setQuality(lv === 'low' ? 'med' : 'high'); }
  }

  // ---------------------------------------------------------------- dice feel
  onImpact({ v, kind, index }) {
    const now = performance.now();
    sfx(kind === 'dice' ? 'dice' : kind === 'wall' ? 'wall' : 'ground', v, { pan: clamp(this.physics.dice[index].position.x / 4, -1, 1) });
    if (kind === 'ground' && !this._landed && v > 3) { this._landed = true; landing(v); }
    if (kind === 'wall') H.vibrate(VIBE.impactWall);
    else H.impact(kind === 'dice' ? v * 0.6 : v, now);
    if (v > 6) this.stage.impactKick = Math.min(1, this.stage.impactKick + v / 30);
  }

  awaitThrow() {
    this.shake.setEnabled(true);
    $('#throwBtn').style.setProperty('--e', 0);
    return new Promise((res) => { this._throwRes = res; });
  }

  onShakeStart() {
    unlockAudio();
    // iOS orientation permission (inside the gesture)
    if (!this._oriAsked && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      this._oriAsked = true;
      DeviceOrientationEvent.requestPermission().catch(() => {});
    }
    this.tilt.base = this.tilt.gamma ?? 0;
    const hands = $('#hands');
    setImg(hands, [A.heroCut(this.tier() + '_hands_shake'), 'assets/ui/hands_shake.png']);
    hands.className = 'shaking';
    sfx('rattle', 6);
  }

  onShakeRelease(e) {
    this.shake.setEnabled(false);
    const hands = $('#hands');
    setImg(hands, [A.heroCut(this.tier() + '_hands_release'), 'assets/ui/hand_release.png']);
    hands.className = 'release';
    setTimeout(() => { hands.className = ''; }, 450);
    sfx('whoosh');
    H.vibrate([18]);
    if (this._calib) { this._calib(e); return; }
    const r = this._throwRes; this._throwRes = null;
    r && r(e);
  }

  currentAim() {
    const T = this.tilt;
    if (T.gamma != null && performance.now() - T.t < 600) return clamp((T.gamma - T.base) / 22, -1, 1);
    const s = this.shake;
    if (s.pressX != null && s.lastX != null) return clamp((s.lastX - s.pressX) / 110, -1, 1);
    return 0;
  }

  motionHint() {
    return this.shake.motionLive || (this.tilt.gamma != null)
      ? 'HOLD · SHAKE PHONE · TILT TO AIM · LET GO'
      : 'HOLD · WIGGLE · DRAG TO AIM · LET GO';
  }

  // ---------------------------------------------------------------- replays
  startRecording() { this.rec = []; this.recording = true; this._landed = false; }
  recordFrame() {
    const f = new Float32Array(21);
    this.physics.dice.forEach((b, i) => {
      f.set([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 7);
    });
    this.rec.push(f);
    if (this.rec.length > 600) this.rec.shift();
  }
  playReplay() {
    if (this.rec.length < 20) return Promise.resolve();
    const frames = this.rec.slice(-Math.min(this.rec.length, 170));
    const final = this.stage.diceCentroid();
    this.stage.setReplayFocus(final);
    $('#replay').classList.add('on');
    return new Promise((res) => {
      this.replaying = { frames, i: 0, speed: 0.32, res };
    });
  }
  replayStep(dt) {
    const R = this.replaying;
    R.i += dt * 60 * R.speed;
    const k = Math.min(R.frames.length - 1, Math.floor(R.i));
    const f = R.frames[k];
    const bodies = [0, 1, 2].map((i) => ({
      position: { x: f[i * 7], y: f[i * 7 + 1], z: f[i * 7 + 2] },
      quaternion: { x: f[i * 7 + 3], y: f[i * 7 + 4], z: f[i * 7 + 5], w: f[i * 7 + 6] },
    }));
    this.stage.syncDice(bodies, true);
    if (R.i >= R.frames.length + 30) {
      this.replaying = null;
      this.stage.setReplayFocus(null);
      $('#replay').classList.remove('on');
      this.stage.syncDice(this.physics.dice, this.diceVisible);
      R.res();
    }
  }

  // ---------------------------------------------------------------- hero
  tierFor(cash) { return cash < 300 ? 't1' : cash < 1500 ? 't2' : cash < 5000 ? 't3' : 't4'; }
  tier() { const c = this.tableUI.table ? this.tableUI.table.you.cash : (this.save ? this.save.cash : 300); return this.tierFor(c); }
  heroPortrait() { const t = this.tier(); return [A.hero(t), A.hero('t2'), A.hero('hero')]; }

  // ---------------------------------------------------------------- pager
  pagerUpdate(cash) {
    const l1 = $('#pager .l1');
    let due = '';
    if (this.save && this.save.mode === 'story') {
      const d = Object.entries(this.save.debts).find(([, v]) => v > 0);
      if (d) due = ` ${d[0].slice(0, 4).toUpperCase()} ${d[1]}`;
    }
    l1.textContent = `$${Math.round(cash)}${due}`;
  }
  pagerMessage(msg) {
    const l2 = $('#pager .l2');
    l2.textContent = msg;
    l2.classList.remove('blink'); void l2.offsetWidth; l2.classList.add('blink');
    sfx('pager'); H.vibrate(VIBE.pager);
  }

  // ---------------------------------------------------------------- scenes (motion comic)
  // {img: [ids], lines: [{who, k, t}], chapter}
  async presentScene({ img: imgs = [], lines = [], chapter = null }) {
    const sc = $('#scene');
    sc.innerHTML = '';
    sc.className = 'on';
    const pic = el('div', 'scene-img');
    const urls = imgs.map((i) => (i.startsWith('assets/') ? i : `assets/${i}.jpg`));
    setImg(pic, urls, { bg: true });
    sc.appendChild(pic);
    if (chapter) sc.appendChild(el('div', 'scene-chapter', esc(chapter)));
    const cap = el('div', 'scene-cap');
    sc.appendChild(cap);
    const skip = el('button', 'scene-skip', 'SKIP ▶▶');
    sc.appendChild(skip);
    let skipped = false;
    skip.onclick = (e) => { e.stopPropagation(); skipped = true; };
    await sleep(chapter ? 1400 : 500);
    for (const l of lines) {
      if (skipped) break;
      const who = l.who || l.char;
      cap.innerHTML = `${who && who !== 'andre' ? `<b>${esc(this.nameOf(who))}</b> ` : ''}<span>${esc(l.t)}</span>`;
      cap.className = 'scene-cap in ' + (who === 'andre' && l.cat === 'narr' ? 'narr' : '');
      const v = await voice(l.k);
      const ms = 1500 + l.t.length * 52;
      if (v) await Promise.race([v.done, beat(v.dur * 1000 + 4000)]); else await beat(ms);
      if (v) v.stop();
      cap.classList.remove('in');
      await sleep(150);
    }
    if (!lines.length && !skipped) await beat(1800);
    sc.className = 'out';
    await sleep(350);
    sc.className = '';
    sc.innerHTML = '';
  }

  nameOf(id) { return (ROSTER[id] && ROSTER[id].name) || { andre: 'Andre', earl: 'Old Man Earl', moe: 'Moe', marcus: 'Marcus', tasha: 'Tasha', jojo: 'Jojo' }[id] || id; }

  voiceLine(l) { voice(l.k); }

  async tutorial() {
    const steps = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => LINE_BY_KEY['earl_tut_0' + i]).filter(Boolean);
    const c = await modal({ img: ['chars/earl', 'story/loading_01'], kicker: 'OLD MAN EARL', title: 'WANT A LESSON?', body: '<p>Earl can walk you through the rules. Takes a minute.</p>', buttons: [{ id: 'yes', label: 'SHOW ME', cls: 'go' }, { id: 'no', label: 'I KNOW HOW TO PLAY', cls: 'ghost' }] });
    if (c !== 'yes') return;
    for (let i = 0; i < steps.length; i++) {
      await this.presentScene({ img: [`tutorial/step${i + 1}`, 'chars/earl', 'ui/dice_faces'], lines: [{ ...steps[i], who: 'earl' }] });
    }
  }

  rollWeather() {
    const r = Math.random();
    return r < 0.12 ? 'rain' : r < 0.2 ? 'fog' : r < 0.26 ? 'heat' : 'clear';
  }

  async locationIntro(loc, { title, weather, time, narr, night }) {
    const variant = weather !== 'clear' ? '_' + weather : time !== 'night' ? '_' + time : '';
    const urls = [A.loc(loc.id, 'intro' + variant), A.loc(loc.id, 'intro')];
    this.stage.setLocation(loc, { weather, time });
    prefetch([`assets/loc/${loc.id}_floor.jpg`]);
    stopAmbience();
    setSurface(loc.id); prefetchSurface();
    ambience(loc.mood, { rain: weather === 'rain', loc: loc.id });
    if (LOC_MUSIC[loc.id] && this.settings.vol.music > 0) music(LOC_MUSIC[loc.id], { radio: this.settings.radio });
    await this.presentScene({ img: urls.map((u) => u), lines: narr ? [{ ...narr, who: 'andre' }] : [], chapter: `${night ? 'NIGHT ' + night + ' · ' : ''}${(title || loc.name).toUpperCase()}${weather !== 'clear' ? ' · ' + weather.toUpperCase() : ''}` });
  }

  async playTable(cfg) {
    this.inTable = true;
    const res = await this.tableUI.playNight(cfg);
    this.inTable = false;
    this.showHUD(false);
    this.stage.setRivals([]);
    stopMusic();
    return this._quit ? 'quit' : res;
  }

  // ---------------------------------------------------------------- title & menus
  async title() {
    for (;;) {
      this._quit = false;
      this.showHUD(false);
      this.save = null;
      stopAmbience();
      this.stage.setLocation(LOCATIONS.alley);
      this.stage.setRivals([]);
      const T = $('#title');
      T.classList.add('on');
      const saved = loadGame();
      $('#t-continue').style.display = saved && saved.mode === 'story' ? '' : 'none';
      const choice = await new Promise((res) => {
        T.querySelectorAll('button[data-go]').forEach((b) => { b.onclick = () => { unlockAudio(); H.gestureTick(); sfx('tick'); res(b.dataset.go); }; });
      });
      T.classList.remove('on');
      ambience('street');
      try {
        if (choice === 'continue') await this.story(loadGame());
        else if (choice === 'new') await this.newGame();
        else if (choice === 'quick') await this.quickGame();
        else if (choice === 'settings') await this.settingsMenu();
        else if (choice === 'how') await this.howTo();
      } catch (err) {
        console.error(err);
        closeModals();
        await modal({ kicker: 'ERROR', title: 'SOMETHING BROKE', body: `<p>${esc(err && err.message)}</p>`, buttons: [{ id: 'ok', label: 'BACK TO TITLE' }] });
      }
    }
  }

  async newGame() {
    const ex = loadGame();
    if (ex && ex.mode === 'story') {
      const c = await modal({ kicker: 'NEW STORY', title: 'START OVER?', body: '<p>Your saved story will be erased.</p>', buttons: [{ id: 'yes', label: 'START OVER', cls: 'warn' }, { id: 'no', label: 'BACK', cls: 'ghost' }] });
      if (c !== 'yes') return;
    }
    let hardcore = false;
    const c = await modal({
      kicker: 'NEW STORY', title: 'HOW HARD?',
      body: '<p>Difficulty sets your starting cash, the vig on missed payments and how many strikes you get.</p><label class="check"><input type="checkbox" id="hc"> HARDCORE: one save, a bad ending erases it</label>',
      buttons: Object.entries(DIFFICULTY).map(([k, d]) => ({ id: k, label: d.label.toUpperCase(), sub: `${money(d.startCash)} · vig ${d.vig}x · ${d.strikes} strike${d.strikes > 1 ? 's' : ''}`, cls: k === 'normal' ? 'go' : '' })).concat([{ id: 'back', label: 'BACK', cls: 'ghost' }]),
      onMount: (card) => { const cb = card.querySelector('#hc'); cb.onchange = () => { hardcore = cb.checked; }; },
    });
    if (!DIFFICULTY[c]) return;
    clearGame();
    const s = newStory(c, hardcore);
    saveGame(s);
    await this.story(s);
  }

  async story(save) {
    if (!save) return;
    this.save = save;
    const r = await runStory(this, save);
    this.save = null;
    return r;
  }

  async quickGame() {
    const locIds = LOCATION_IDS;
    const loc = LOCATIONS[locIds[Math.floor(Math.random() * locIds.length)]];
    const n = 3 + Math.floor(Math.random() * 3);
    const pool = [...RIVALS, ...CRED_IDS].sort(() => Math.random() - 0.5).slice(0, n);
    const weather = this.rollWeather();
    this.save = { mode: 'quick', debts: {}, loans: 0 };
    await this.locationIntro(loc, { title: 'QUICK GAME · ' + loc.name, weather, time: 'night', narr: LINE_BY_KEY.andre_narr_28 });
    let loans = 0;
    const res = await this.playTable({
      rivals: pool, you: { cash: QUICK.startCash, items: ['watch', 'chain', 'ring'] }, baseAnte: QUICK.ante, rounds: 0,
      raidChance: 0.05, loc, weather, mode: 'quick',
      loan: async () => {
        const c = await modal({ img: ['chars/pops'], kicker: 'POPS', title: 'BORROW $200?', body: '<p>Costs you $300 off your final score.</p>', buttons: [{ id: 'y', label: 'BORROW $200', cls: 'warn' }, { id: 'n', label: 'NO', cls: 'ghost' }] });
        if (c === 'y') { loans += 300; return 200; }
        return 0;
      },
    });
    if (res === 'quit') { this.save = null; return; }
    const score = res.cash - loans;
    const prof = loadProfile();
    const best = prof.stats.quickBest || 0;
    prof.stats.games = (prof.stats.games || 0) + 1;
    prof.stats.biggestPot = Math.max(prof.stats.biggestPot || 0, res.stats.biggestPot);
    if (score > best) prof.stats.quickBest = score;
    saveProfile(prof);
    await modal({
      img: [A.loc(loc.id, 'intro_dawn'), A.loc(loc.id, 'intro')], kicker: 'QUICK GAME', title: res.reason === 'broke' ? 'TAPPED OUT' : res.reason === 'cleared' ? 'YOU CLEARED THE TABLE' : 'CASHED OUT',
      body: `<p class="big ${score >= QUICK.startCash ? 'good' : 'bad'}">${money(score)}</p><p>Rounds: ${res.stats.rounds} · Biggest pot: ${money(res.stats.biggestPot)} · Head cracks: ${res.stats.headcracks}${loans ? ` · Loans: -${money(loans)}` : ''}</p><p>${score > best ? '<b class="good">NEW BEST</b>' : 'Best: ' + money(best)}</p>`,
      buttons: [{ id: 'ok', label: 'TITLE' }],
    });
    this.save = null;
  }

  async howTo() {
    await modal({
      kicker: 'HOW TO PLAY', title: 'CEE-LO',
      body: `<ul class="rules">
        <li><b>Bet first.</b> Everybody antes, then talks, then bets: CHECK, CALL, RAISE, FOLD or go ALL IN. Short on cash? Throw an item from your pockets in the pot.</li>
        <li><b>Throw.</b> Hold the button, shake the phone, tilt to aim, let go. No motion sensor? Hold and wiggle, drag to aim.</li>
        <li><b>4-5-6</b> (head crack) beats everything. <b>Trips</b> next, higher trips win. Then a <b>point</b>: a pair plus an odd die, the odd die is your point (6 best, 1 = ace, worst). <b>1-2-3</b> loses.</li>
        <li><b>Nothing</b> or <b>cocked</b> dice: roll again. Ties shoot off.</li>
        <li>Best hand takes the pot. Story mode: pay your creditors on time or else.</li>
      </ul>`,
      buttons: [{ id: 'ok', label: 'GOT IT' }],
    });
  }

  async pauseMenu() {
    H.gestureTick();
    const c = await modal({
      kicker: 'PAUSED', title: 'MENU', cls: 'compact',
      buttons: [{ id: 'resume', label: 'RESUME', cls: 'go' }, { id: 'cam', label: `CAMERA: ${this.stage.camMode === 'low' ? 'LOW & CLOSE' : 'OVER THE SHOULDER'}` }, { id: 'settings', label: 'SETTINGS' }, { id: 'how', label: 'HOW TO PLAY' }, { id: 'quit', label: this.save && this.save.mode === 'story' ? 'SAVE & QUIT' : 'QUIT TO TITLE', cls: 'ghost' }],
      dismiss: 'resume',
    });
    if (c === 'cam') this.toggleCamera();
    if (c === 'settings') await this.settingsMenu();
    if (c === 'how') await this.howTo();
    if (c === 'quit') {
      const ok = await modal({ kicker: 'QUIT', title: 'LEAVE THE GAME?', body: this.save && this.save.mode === 'story' ? '<p>Story progress is saved at the start of tonight.</p>' : '<p>This game will be lost.</p>', buttons: [{ id: 'y', label: 'QUIT', cls: 'warn' }, { id: 'n', label: 'STAY', cls: 'ghost' }] });
      if (ok === 'y') location.reload();
    }
  }

  toggleCamera() {
    const m = this.stage.camMode === 'low' ? 'shoulder' : 'low';
    this.settings.camera = m; saveSettings(this.settings);
    this.stage.setCameraMode(m);
    toast(m === 'low' ? 'Camera: low & close' : 'Camera: over the shoulder', { ms: 1200 });
  }

  applySettings() {
    const s = this.settings;
    H.setHaptics(s.haptics);
    setVolumes(s.vol);
    this.shake.sens = s.sensitivity;
    this.shake.calib = s.calib;
    if (s.quality !== 'auto') this.stage.setQuality(s.quality);
    this.stage.setCameraMode(s.camera);
    setRadio(s.radio);
    this.stage.setDiceSet(s.diceSet || 'classic');
  }

  async settingsMenu() {
    const s = this.settings;
    const body = el('div', 'settings');
    const row = (label, input) => { const r = el('label', 'set-row'); r.appendChild(el('span', '', label)); r.appendChild(input); body.appendChild(r); return input; };
    const slider = (v, min, max, step, on) => { const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = v; i.oninput = () => on(+i.value); return i; };
    const check = (v, on) => { const i = el('input'); i.type = 'checkbox'; i.checked = v; i.onchange = () => on(i.checked); return i; };
    const select = (v, opts, on) => { const i = el('select'); for (const [k, l] of opts) { const o = el('option', '', l); o.value = k; i.appendChild(o); } i.value = v; i.onchange = () => on(i.value); return i; };
    row('Shake sensitivity', slider(s.sensitivity, 0.4, 2, 0.05, (v) => { s.sensitivity = v; }));
    const cal = el('button', 'btn small', s.calib ? 'RECALIBRATE' : 'CALIBRATE SHAKE');
    cal.onclick = async (e) => { e.preventDefault(); await this.calibrate(); cal.textContent = 'RECALIBRATE'; };
    body.appendChild(cal);
    row('Tilt to aim', check(s.tiltAim, (v) => { s.tiltAim = v; }));
    row('Haptics', check(s.haptics, (v) => { s.haptics = v; H.setHaptics(v); if (v) H.vibrate([20, 40, 20]); }));
    row('Camera', select(s.camera, [['shoulder', 'Over the shoulder'], ['low', 'Low & close']], (v) => { s.camera = v; this.stage.setCameraMode(v); }));
    row('Quality', select(s.quality, [['auto', 'Auto'], ['high', 'High'], ['med', 'Medium'], ['low', 'Low']], (v) => { s.quality = v; this.stage.setQuality(v === 'auto' ? 'high' : v); }));
    row('Slow-mo replays', check(s.replays, (v) => { s.replays = v; }));
    row('Fast rival throws', check(s.fastRivals, (v) => { s.fastRivals = v; }));
    row('Subtitles', check(s.subtitles, (v) => { s.subtitles = v; }));
    row('Rival video portraits', check(s.videos !== false, (v) => { s.videos = v; }));
    row('Car-radio filter', check(s.radio, (v) => { s.radio = v; setRadio(v); }));
    const prof = loadProfile();
    const sets = [['classic', 'Classic ivory'], ['casino', 'Casino red'], ['bone', 'Bone'], ['jade', 'Jade'], ['jail', 'Jailhouse soap'], ['evidence', 'Evidence bag']];
    if (prof.unlocks.goldDice) sets.push(['gold', 'Gold']);
    row('Dice', select(s.diceSet || 'classic', sets, (v) => { s.diceSet = v; this.stage.setDiceSet(v); }));
    for (const [k, l] of [['master', 'Master'], ['music', 'Music'], ['voice', 'Voices'], ['sfx', 'Effects'], ['amb', 'Ambience']]) {
      row(l + ' volume', slider(s.vol[k], 0, 1, 0.05, (v) => { s.vol[k] = v; setVolumes(s.vol); }));
    }
    await modal({ kicker: 'SETTINGS', title: 'SETUP', body, buttons: [{ id: 'ok', label: 'DONE', cls: 'go' }], cls: 'settings-modal' });
    saveSettings(s);
    this.applySettings();
  }

  // Hold + shake like a real throw; peaks set the detection thresholds.
  async calibrate() {
    const mags = [];
    this.shake.onMag = (m) => { if (this.shake.holding) mags.push(m); };
    const holder = el('div', 'calib');
    const btn = $('#throwBtn');
    const prevParent = btn.parentNode;
    const p = modal({
      kicker: 'CALIBRATE', title: 'SHAKE LIKE YOU MEAN IT', body: holder,
      buttons: [{ id: 'cancel', label: 'CANCEL', cls: 'ghost' }],
      onMount: (card, close) => {
        holder.appendChild(el('p', '', 'Hold the button, shake the phone the way you would for a real throw for about two seconds, then let go.'));
        holder.appendChild(btn); btn.style.display = '';
        this.shake.setEnabled(true);
        this._calib = () => close('done');
      },
    });
    const r = await p;
    this._calib = null;
    this.shake.onMag = null;
    this.shake.setEnabled(false);
    prevParent.appendChild(btn); btn.style.display = 'none';
    if (r !== 'done') return;
    if (mags.length < 10) { toast('No motion sensor found: using hold-and-wiggle.', { ms: 2600 }); this.settings.calib = null; return; }
    const sorted = [...mags].sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)];
    const hi = clamp(p90 * 0.55, 5, 30);
    this.settings.calib = { hi, lo: hi * 0.46 };
    this.shake.calib = this.settings.calib;
    saveSettings(this.settings);
    toast(`Calibrated: peak ${p90.toFixed(1)} m/s²`, { ms: 2200 });
  }
}

const app = new App();
window.__app = app; // for tests
app.boot().catch((e) => {
  console.error(e);
  const f = document.getElementById('fatal');
  if (f) { f.style.display = 'block'; f.textContent = 'Could not start: ' + (e && e.message); }
});
