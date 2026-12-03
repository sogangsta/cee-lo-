# CEE-LO-FI engine API (`js/engine/table.js`)

Owner: ENGINE agent. GAME codes against this. Every asset is optional: missing files fall back
(placeholder level, synth sfx, silent virtual 90 BPM beat clock, captions without voice, still
backdrop, procedural crowd silhouettes) and never throw.

```js
import { createTable } from './engine/table.js';
const table = await createTable(containerEl, {
  levelUrl: 'assets/levels/bbq_yard.json',   // level JSON (SPEC.md contract + pass-1 keys below)
  castUrl: 'assets/data/cast.json',
  autoSfx: true,          // engine plays its own sfx (dice hits, whooshes, fx)
  autoMusic: true,        // start music (mood 'day') once audio is unlocked
  videoUrl: undefined,    // backdrop loop; default level.loop || assets/levels/{level}_loop.mp4; null = still only
  speed: 1,               // engine pacing (tweens, zoom hold, walks, fx); see setSpeed
  audioBase: null,        // tests: alternative audio folder
});
```

## Classic (SPEC.md)
| call | returns | notes |
|---|---|---|
| `setSeats([{seat, char}])` | – | places rivals; seats from level JSON (`far`, `left`, `right`, `far_left`, `far_right`) |
| `setPose(seat, pose)` | – | `idle|shake|trash|win|broke`, squash/bounce pop |
| `leaveSeat(seat)` | Promise | broke pose, walks off screen |
| `rollFor(seat, {quirk, tint})` | Promise<Result> | rival throw from their seat; `rollFor('player')` = auto throw from the near edge (no UI) |
| `playerRoll(opts)` | Promise<PlayerResult> | skill throw, see below |
| `tossBill(from, value)` | Promise | `from` = seat or `'player'`; value 1/5/10/20 |
| `payPot(to)` | Promise | pile sweeps to seat / `'player'` |
| `clearDice()` | – | parks every dice set, clears tags/jinx/blessed |
| `anchorOnScreen(seat|'pot'|'player')` | `{x,y,rawX,rawY}` | CSS px in the container, zoom-aware (head top / pot top / bottom centre) |
| `feetOnScreen(seat)` | `{x,y}`/null | where the rival's feet are (name plates) |
| `on(ev, fn)` → unsubscribe fn, `off(ev, fn)` | | events below |
| `potTotal` | number | $ on the cardboard |

`Result = {dice:[a,b,c], offBoard, cocked, reason, sticky:[i], zones:{key:[i]}, pool:[i]}`
- `offBoard` = re-roll needed (any die off the cardboard, cocked, stacked, in the sticky sauce, in the pool, timeout).
- `reason`: `''` ok | `offBoard` | `out` (left the yard) | `cocked` | `stacked` | `sticky` | `pool` | `timeout` | `cleared` (clearDice interrupted it).
- `zones.key` = dice resting inside the level's `key_poly_px` (blacktop +$2 bonus).

## Player skill throw — `playerRoll(opts)`
Results are 100% physics-random; the gesture only sets the release.
- **SHAKE**: press and hold anywhere on the table (the zone covers the screen) and/or shake the phone
  (devicemotion). Each jolt jumbles the dice orientations in the hand + biases their spin axis;
  first-person hand `assets/ui/hand_shake.webp` rattles at the bottom. Desktop: hold + wiggle the mouse.
  Beat impulses (phone acceleration peaks, or drag direction reversals) are judged here.
- **FLICK**: swipe up and let go. Release velocity → forward speed (power), swipe angle → aim across the
  cardboard (±~30°), stroke length → launch arc (long sweep = lob, short snap = flat), stroke bend → side
  spin / hook, phone tossed upward at release → extra loft. A faint dotted arc to the first bounce, a dashed skid and a ring at the
  estimated resting spot (≈1.5× the first-bounce distance; matches the headless mean within ~5 %) show while the finger
  is moving up (mint = on the board, pink = off); it fades when the finger stops. Hint canvas sits above the hand. Too weak falls short of the near
  edge, too hard sails off the far edge → `offBoard:true` (re-throw). A release without an upward flick
  is not a throw: the dice stay in the hand.
- opts: `{beat: true | {window: 0.09} | 0.18, allowBlow: bool, energyScale: 1 (boxcars keys 0.5), quirk: fxName|null, hint: 0..1 (0.7)}`
- `PlayerResult = Result + {onBeat, blessed, blown, beatHits, beatTotal, flick:{power, aim, arc, curve, toss, shake}}`
  - `onBeat`: ≥4 impulses and ≥70 % within ±window of the music beat. `blown`: mic blow ≥0.4 s or BLOW tapped 3× fast.
  - `blessed = onBeat || blown` (engine shows the sparkle; GAME decides the free re-roll via `rerollDice`).
- events: `shakeStart`, `beatImpulse {hit, offset}`, `flickCancel {flick}`, `shakeEnd {energy, aim, power, arc, curve, toss, onBeat, beatHits, beatTotal, blown}`, `blow {how}`.

## Pass 1 (SPEC_PASS1 §7)
- `rollMany([{seat}|seat, …], {quirk, tint=true, tags=true})` → `Promise<[{seat, ...Result}]>` all sets thrown together, each tinted to its roller's cast accent with a name tag (accents that would look alike, e.g. Glitch pink vs Hot Hand mauve, get a distinct spare colour). One seat = plain `rollFor`. `'player'` allowed (auto throw).
- `rerollDice(indices, {fx:'auto'|'mulligan'|'broom'|'glitch'|'lag'|'whistle'|'jinx', seat})` → `Promise<Result + {rerolled}>` re-rolls those dice of the latest set (or `seat`'s set) in place with the decoration.
- `fx(name, opts)` → Promise (resolves when the effect is done; thieves return `{stolen: $}`). `fxNames` lists them:
  `broom {seat,target,onHit}`, `jinx {on}` (purple aura on the player's dice until `{on:false}`/clearDice), `peek {seat}`, `lag {dur}`,
  `keys {seat,dur}`, `smoke {on,dur}` (covers the board until `{on:false}` or dur), `rain {value,count}` (decoration — use tossBill for money),
  `munch {seat,value}` (steals a bill from the pot to seat), `whistle {seat}`, `fan {seat}`, `wind {dir,strength,steal,value,dur}` (pushes rolling dice, blows a bill away),
  `pigeon {steal,value,side}`, `ball {side}` (physical basketball knocks rolling dice), `hydraulics {hops}` (ground jolt, dice jump),
  `splash {at:'pool'|{x,z},big}`, `cannonball` (wet cardboard decals), `train {dur}` (rumble, dice jitter), `pedestrian {die}` (nudges a die), `bus {dur}`,
  `photo_flash {hold,caption}` (polaroid freeze-frame), `stamp_shake {amp}`, `heat_burst {who}`, `blessed {who}`, `confetti`, `dog {side}`,
  `sprinkler {dur}`, `icecream`, `key_bonus {dice,amount}`, `splash {at, big, scale}`.
  Aliases accepted by `fx()` / `quirk` (and listed in `fxNames`): level-JSON quirk names `basketball`→ball, `key`→key_bonus, `pool`→splash, plus `photo`/`flash`→photo_flash, `glitch`→lag, `stamp`→stamp_shake, `gust`→wind. Canonical list: `table.debug.fx.names`.
  Physical quirks during a roll: pass `quirk:'train'|'ball'|'wind'|'pedestrian'|'hydraulics'|'bus'` to rollFor/rollMany/playerRoll — fires mid-flight and the roll waits for it.
- `setHeat(seat|'player', 0..3)` flames on that roller's dice (burst on increase); `getHeat(who)`.
- `setCrowd(n, mood)` → n; moods `idle|bop|cheer|boo|laugh|gasp` (crowd sfx scale with n). `crowd` → `{count,max,mood,art}`.
- `arrive(seat, char)` → Promise: walk-in from the nearest screen edge, then squats idle.
- `setPhysics({friction=0.3, slip=0..1, dry})` wet/slippery cardboard (+ wet decals); `setPhysics(null)` resets.
- `setSticky(true|'random'|{x,z,r}|null)` sauce zone (metres, board centre origin); a die resting in it → `sticky:[i]`, `offBoard:true`. `sticky` getter.
- `setSpeed(s)` 0.25–4 engine pacing (not the dice physics).
- `quirks` getter: level JSON `quirks` array. `levelName`, `level`, `cast`, `seats`.
- `backdrop` → `{video, playing, emitters}` living background state.

## Audio — `table.audio` (also `import { audio } from './engine/audio.js'`)
Files (all optional): `assets/audio/music/music.json` `[{id,bpm,beat_offset_s,loop_start_s,loop_end_s,file,mood?}]`
(mood from id: `lofi_day_*`→day, `lofi_tension`→tension, `lofi_sunset`→sunset, `lofi_lights`→lights, `sting_*` = stingers),
`sfx/sfx.json` `{name:[variants]}`, `ambience/ambience.json` `{level:file}`, `voice/index.json` `{char:{caption:file}}` (char `player` for comebacks).
- `unlock()` (also automatic on the first pointer/key event), `setVolume(0..1)`, `setMuted(bool)`, `setBusVolume('music'|'ambience'|'sfx'|'voice', v)`.
- `setMood(mood, {fade})` crossfade (beat-aligned) to a track of that mood; `setPot($)` picks mood by pot (day < $25 ≤ sunset < $50 ≤ tension); `playMusic(idOrMood)`, `stopMusic()`; same-mood tracks rotate every ~2 loops.
- `sting('win'|'broke'|'456'|id)` one-shot over ducked music.
- `ambience(level|null)` per-level loop (table starts it); ducks under voice.
- `sfx(name, opts)` → `'file'|'synth'|false`: random variant (never the same twice in a row), ±4.5 % pitch, ±10 % volume; engine names alias to manifest names. opts `{vol, rate, jitter, v, intensity, n (crowd size), minGapMs}`.
- `prefetch(char, caption)` decodes a line ahead (call when the bubble is chosen) so `say` starts instantly.
- `say(char, caption, {volume, whisper})` → `{played, duration, ended}`; exact caption lookup (bracket cues / quotes / dashes normalised); ducks music −8 dB + ambience; max 2 voices at once. `hasVoice(char, caption)`, `stopVoices()`.
- Beat clock: `beat` → `{bpm, period, phase (0 = on the beat), index, nextBeatIn, hasMusic, track}`; `beatOffset(perfMs)`; `onBeat(fn)`; table also emits `'beat'`.

## Events (`table.on`)
`diceHit {surface:'cardboard'|'concrete'|'dice'|'wall', v, index, set, roller}`, `settled {...Result, roller, set, reroll?}`,
`shakeStart`, `shakeEnd`, `beatImpulse`, `flickCancel`, `blow`, `beat {index,bpm,hasMusic}`, `pool {set,index,roller}`.

## Level JSON (pass-1 keys, all optional)
`loop` (mp4, default `{name}_loop.mp4`), `quirks: [...]`, `fx: [{type:'smoke'|'birds'|'lights_twinkle'|'flies'|'heat_shimmer'|'leaves', rect_px:[x,y,w,h], density}]`,
`crowd: [{anchor_px:[x,y], height_px, flip}]` (else auto spots in a back row behind the rivals), `pool_poly_px`, `pools_px` (dice landing inside → `reason:'pool'`, splash; the invisible back wall is moved to just past the pool's near edge so wild throws can reach it), `key_poly_px` (→ `zones.key`), `arena_margin_m {x,far,near}`, seat `height_px`.
Crowd art: `assets/crowd/crowd.json` `[{id, src, w, h, foot_px}]` (or idle/cheer pairs).

## Tests
`js/engine/harness.html` (buttons for everything; `?level=…&board&speed=2&nobubbles`), `engine_tests/p1_engine.py` (Playwright 915×412 DPR2 touch),
`engine_tests/p1_flick.mjs` (headless flick → landing distribution), `engine_tests/p1_physics.mjs` (50-roll checks incl. rollMany).

## Status (pass 1, 2026-12-03 evening)
Done + verified (Playwright 915×412 DPR2 touch, shots in `/home/claude/v2/engine_shots/pass1/`): skill throw (phone shake + finger/mouse
flick through the real DOM path, hint, hand), beat/blow, rollMany (distinct tints), rerollDice (all decorations), every fx, heat, crowd
(level `crowd` anchors or fallback row), arrive/leave, slip/sticky, 7 levels incl. pool + key zones, living backdrop video (driveway_loop.mp4),
audio (music moods/crossfade/beat clock, sfx variants, ambience, stings; voice waits for voice/index.json), portrait.
Reports: `flick_distribution.txt` (node, synthetic flicks → landing distribution), `physics_50roll.txt` (node, rollFor/rollMany/reroll/slip/sticky),
`browser_roll50.txt` (50 rounds of flick playerRoll + rollFor + rollMany(3) + rerollDice in the browser).
Hand: `hand_shake.webp` (rattles while shaking/held, right of centre in landscape, left of the buttons in portrait), `hand_throw.webp` at release.
