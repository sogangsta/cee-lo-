// Tunables in one place. tools/sync_config.py copies "pager_lcd" from status/world.json into PAGER_LCD.
export const PAGER_LCD = { x: 0.175, y: 0.322, w: 0.645, h: 0.255 }; // LCD window as fractions of pager.png
export const PAGER_LCD_COLOR = { bg: '#8fa676', ink: '#1d2a17', glow: 'rgba(160,200,120,0.25)' };

export const FLOOR = { curbFrac: 0.85, poolX: 0.5, poolY: 0.45 }; // where the curb edge sits in <loc>_floor.jpg

export const SHAKE = {
  hi: 13,          // m/s^2 (gravity removed) to register a peak
  lo: 6,           // must fall below this to re-arm (hysteresis)
  minGap: 70,      // ms between peaks
  peakGain: 0.17,  // energy per peak (+ intensity bonus)
  decay: 0.32,     // energy lost per second while holding without shaking
  holdTime: 1.2,   // seconds to full energy without motion sensors
  wiggleGain: 0.0022,
};

export const MAX_DPR = 2;
export const MAX_VIDEOS = 6;

export const STORY = {
  startCash: 300,
  debts: { deuce: 500, rook: 1000, lau: 2500, pops: 5000 },
  order: ['deuce', 'rook', 'lau', 'pops'],
  ante: { deuce: 20, rook: 35, lau: 60, pops: 100 },
  roundsPerNight: 10,
  vig: 1.5,
};
export const QUICK = { startCash: 500, ante: 25 };
export const SAVE_KEY = 'deadmoney.save.v1';
export const SETTINGS_KEY = 'deadmoney.settings.v1';

// Stamp id -> candidate files in assets/stamps/ (first that loads wins) + CSS fallback text/colour.
export const STAMPS = {
  '456':      { files: ['456', 'fourfivesix', 'headcrack'], text: '4-5-6', color: 'good' },
  trips:      { files: ['trips'], text: 'TRIPS', color: 'good' },
  point:      { files: ['point'], text: 'POINT', color: 'neutral' },
  '123':      { files: ['onetwothree', '123'], text: '1-2-3', color: 'bad' },
  nodice:     { files: ['nodice'], text: 'NO DICE', color: 'info' },
  cocked:     { files: ['cocked'], text: 'COCKED', color: 'info' },
  shootoff:   { files: ['shootoff'], text: 'SHOOT OFF', color: 'neutral' },
  collected:  { files: ['collected'], text: 'COLLECTED', color: 'bad' },
  push:       { files: ['push'], text: 'PUSH', color: 'info' },
  tappedout:  { files: ['tappedout'], text: 'TAPPED OUT', color: 'bad' },
  fiveoh:     { files: ['fiveoh'], text: 'FIVE-OH', color: 'police' },
  payday:     { files: ['payday'], text: 'PAYDAY', color: 'good' },
  houseeats:  { files: ['houseeats'], text: 'HOUSE EATS', color: 'bad' },
  lastchance: { files: ['lastchance'], text: 'LAST CHANCE', color: 'bad' },
  raise:      { files: ['raise'], text: 'RAISE', color: 'neutral' },
  call:       { files: ['call'], text: 'CALL', color: 'info' },
  fold:       { files: ['fold'], text: 'FOLD', color: 'info' },
  allin:      { files: ['allin'], text: 'ALL IN', color: 'bad' },
  pawned:     { files: ['pawned'], text: 'PAWNED', color: 'neutral' },
  paid:       { files: ['paid'], text: 'PAID', color: 'good' },
  pastdue:    { files: ['pastdue', 'past_due'], text: 'PAST DUE', color: 'bad' },
  broke:      { files: ['broke'], text: 'BROKE', color: 'bad' },
};

// Outcome vibration patterns.
export const VIBE = {
  '456': [60, 40, 60, 40, 220],
  trips: [40, 30, 40, 30, 40],
  '123': [400],
  point: [25],
  nodice: [8, 40, 8],
  cocked: [15, 30, 15, 30, 15],
  potWin: [30, 60, 30, 60, 90],
  potLose: [180, 80, 60],
  raise: [20, 35, 20],
  call: [18],
  fold: [10, 60, 10],
  allin: [50, 30, 50, 30, 160],
  police: [90, 90, 90, 90, 90, 90, 90, 90],
  stamp: [45],
  scuffle: [70, 40, 110, 40, 70],
  pager: [30, 50, 30, 50, 30],
  shootoff: [30, 30, 30, 30, 30, 30],
  impactWall: [12],
};
// Difficulty presets (story). vig: multiplier on a missed payment; strikes: missed payments before the creditor ends you.
export const DIFFICULTY = {
  easy:   { label: 'Corner Store', startCash: 450, anteMul: 0.8, rivalAggro: -0.12, vig: 1.25, strikes: 3, raid: 0.03, img: 'ui/diff_easy' },
  normal: { label: 'The Alley',    startCash: 300, anteMul: 1,   rivalAggro: 0,     vig: 1.5,  strikes: 2, raid: 0.05, img: 'ui/diff_normal' },
  hard:   { label: 'The Garage',   startCash: 200, anteMul: 1.2, rivalAggro: 0.12,  vig: 1.75, strikes: 1, raid: 0.07, img: 'ui/diff_hard' },
};
