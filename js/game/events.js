// BBQ happenings: a couple per match, only BETWEEN rounds (pacing). Base events + level quirks as extra cards.
// RULE cards change the NEXT round (chip shows while it's on); the rest play out right there and then.
// Card art: assets/ui/event_{id}.webp (falls back to a CSS card with title + rule text).

export const EVENTS = {
  plates:            { title: 'PLATES UP!', rule: 'House drops $10 in the next pot', color: '#E3A92B' },
  dog:               { title: 'DOG ON THE LOOSE', rule: 'The dog runs through and snatches $2 off somebody', color: '#8A5A44' },
  icecream:          { title: 'ICE CREAM TRUCK', rule: 'Next round everybody in tosses an extra $1', color: '#FF3E9A' },
  sprinkler:         { title: 'SPRINKLER!', rule: 'Wet cardboard — slippery dice next round', color: '#6FD3B4' },
  dj:                { title: 'DJ DROPS THE BEAT', rule: 'Next round: shake on the beat — twice the window', color: '#FF3E9A' },
  grandma_watching:  { title: "GRANDMA'S WATCHING", rule: 'Next round: no raises', color: '#8C6A7A' },
  lowball:           { title: 'LOWBALL!', rule: 'Next round lowest hand wins — 1-2-3 is the boss', color: '#111111' },
  neighbor:          { title: 'NEIGHBOR COMPLAINED', rule: 'Next round is quiet — whispers only, max bet $5', color: '#8F9098' },
  sauce_spill:       { title: 'SAUCE SPILL', rule: 'Sticky patch next round — a die stuck in sauce is cocked', color: '#8A5A44' },
  birthday:          { title: "IT'S SOMEBODY'S BIRTHDAY", rule: 'Everybody gives the birthday rival $1', color: '#6FD3B4' },
  group_photo:       { title: 'GROUP PHOTO!', rule: 'Everybody squeeze in — say cheese!', color: '#E3A92B' },
  double_or_nothing: { title: 'DOUBLE OR NOTHING', rule: 'Next round: win with 4-5-6 or trips and the house doubles the pot', color: '#FF3E9A' },
};

// Level quirks (level JSON "quirks": [...]). Each becomes an extra card on that level.
export const QUIRKS = {
  train:      { title: 'TRAIN RUMBLE', rule: 'The el train rolls by — everybody waits it out', fx: 'train', color: '#8F9098' },
  sprinkler:  { title: 'SPRINKLER!', rule: 'Wet cardboard — slippery dice next round', alias: 'sprinkler' },
  pedestrian: { title: 'EXCUSE ME…', rule: 'Somebody steps right over the box', fx: 'pedestrian', color: '#6FD3B4' },
  bus:        { title: 'BUS RUMBLE', rule: 'The bus rolls by and blows the dust up', fx: 'bus', color: '#E3A92B' },
  basketball: { title: 'STRAY BALL!', rule: 'A basketball bounces through the game', fx: 'ball', color: '#E3A92B' },
  key_bonus:  { title: 'IN THE PAINT', rule: 'Land a die in the key: +$2 bonus', color: '#FF3E9A' },
  ball:       { title: 'STRAY BALL!', rule: 'A basketball bounces through the game', fx: 'ball', color: '#E3A92B' },
  key:        { title: 'IN THE PAINT', rule: 'Land a die in the key: +$2 bonus', color: '#FF3E9A' },
  wind:       { title: 'WIND GUST', rule: 'A bill blows right off somebody\'s stack — $1 gone', fx: 'wind', color: '#6FD3B4' },
  pigeon:     { title: 'PIGEON THIEF', rule: 'A pigeon swipes $1 off somebody\'s stack', fx: 'pigeon', color: '#8F9098' },
  hydraulics: { title: 'HYDRAULICS!', rule: 'The lowrider hits the switches — crowd goes crazy', fx: 'hydraulics', color: '#FF3E9A' },
  pool:       { title: 'POOLSIDE', rule: 'Dice in the pool are off the board', color: '#6FD3B4' },
  cannonball: { title: 'CANNONBALL!', rule: 'Soaked cardboard — slippery dice next round', fx: 'cannonball', color: '#6FD3B4' },
};

export function quirkCard(q) {
  const d = QUIRKS[q];
  if (d && d.alias) return { id: d.alias, ...EVENTS[d.alias], quirk: q };
  return { id: 'quirk_' + q, quirk: q, title: (d && d.title) || q.toUpperCase().replace(/_/g, ' '), rule: (d && d.rule) || 'Something is going down…', fx: (d && d.fx) || q, color: (d && d.color) || '#E3A92B' };
}

const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Cards that change the next round; everything else plays out on the spot.
export const RULE_CARDS = new Set(['plates', 'icecream', 'sprinkler', 'dj', 'grandma_watching', 'lowball', 'neighbor', 'sauce_spill',
  'double_or_nothing', 'quirk_cannonball']);
// always-on level features (not happenings)
const NOT_HAPPENINGS = new Set(['key', 'key_bonus', 'pool']);

// Deck: base events + level quirks. Level quirks come up first so each place shows off its own flavour;
// no repeats until the pile runs out.
export function createDeck(quirks = []) {
  const base = Object.keys(EVENTS).map(id => ({ id, ...EVENTS[id] }));
  const seen = new Set();
  const extra = (quirks || []).filter(q => typeof q === 'string' && !NOT_HAPPENINGS.has(q)).map(quirkCard)
    .filter(c => !seen.has(c.id) && seen.add(c.id));
  let pile = [], local = shuffle(extra), drawn = 0;
  return {
    draw(forced) {
      if (forced) { const c = EVENTS[forced] ? { id: forced, ...EVENTS[forced] } : quirkCard(String(forced).replace(/^quirk_/, '')); return c; }
      drawn++;
      // odd draws prefer this level's own quirks (train, pigeons, hydraulics…)
      if (drawn % 2 === 1 && local.length) return local.pop();
      if (!pile.length) pile = shuffle(base.concat(extra));
      return pile.pop();
    },
    get size() { return base.length + extra.length; },
  };
}
