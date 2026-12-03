// BBQ event cards (one per round, deck with no repeats until exhausted) + level quirks as extra cards.
// Card art: assets/ui/event_{id}.webp (falls back to a CSS card with title + rule text).

export const EVENTS = {
  plates:            { title: 'PLATES UP!', rule: 'House drops $10 in the pot', color: '#E3A92B' },
  dog:               { title: 'DOG ON THE LOOSE', rule: 'After the rolls, the dog bumps one roller — re-roll', color: '#8A5A44' },
  icecream:          { title: 'ICE CREAM TRUCK', rule: 'Everybody in tosses an extra $1', color: '#FF3E9A' },
  sprinkler:         { title: 'SPRINKLER!', rule: 'Wet cardboard — slippery dice', color: '#6FD3B4' },
  dj:                { title: 'DJ DROPS THE BEAT', rule: 'Shake on the beat — twice the window', color: '#FF3E9A' },
  grandma_watching:  { title: "GRANDMA'S WATCHING", rule: 'No raises this round', color: '#8C6A7A' },
  lowball:           { title: 'LOWBALL!', rule: 'Lowest hand wins — 1-2-3 is the boss', color: '#111111' },
  neighbor:          { title: 'NEIGHBOR COMPLAINED', rule: 'Quiet round — whispers only, max bet $5', color: '#8F9098' },
  sauce_spill:       { title: 'SAUCE SPILL', rule: 'Sticky patch — a die stuck in sauce is cocked', color: '#8A5A44' },
  birthday:          { title: "IT'S SOMEBODY'S BIRTHDAY", rule: 'Everybody gives the birthday rival $1', color: '#6FD3B4' },
  group_photo:       { title: 'GROUP PHOTO!', rule: 'Smile on the result — crowd goes wild', color: '#E3A92B' },
  double_or_nothing: { title: 'DOUBLE OR NOTHING', rule: 'Win with 4-5-6 or trips — house doubles the pot', color: '#FF3E9A' },
};

// Level quirks (level JSON "quirks": [...]). Each becomes an extra card on that level.
export const QUIRKS = {
  train:      { title: 'TRAIN RUMBLE', rule: 'The ground shakes — dice jitter mid-roll', fx: 'train', color: '#8F9098' },
  sprinkler:  { title: 'SPRINKLER!', rule: 'Wet cardboard — slippery dice', alias: 'sprinkler' },
  pedestrian: { title: 'EXCUSE ME…', rule: 'Somebody steps over the box — one die gets nudged', fx: 'pedestrian', color: '#6FD3B4' },
  bus:        { title: 'BUS RUMBLE', rule: 'The bus rolls by — dice jitter', fx: 'bus', color: '#E3A92B' },
  basketball: { title: 'STRAY BALL!', rule: 'A basketball bounces through mid-throw', fx: 'ball', color: '#E3A92B' },
  key_bonus:  { title: 'IN THE PAINT', rule: 'Land a die in the key: +$2 bonus', color: '#FF3E9A' },
  ball:       { title: 'STRAY BALL!', rule: 'A basketball bounces through mid-throw', fx: 'ball', color: '#E3A92B' },
  key:        { title: 'IN THE PAINT', rule: 'Land a die in the key: +$2 bonus', color: '#FF3E9A' },
  wind:       { title: 'WIND GUST', rule: 'Dice get pushed — and a bill blows off the pot', fx: 'wind', color: '#6FD3B4' },
  pigeon:     { title: 'PIGEON THIEF', rule: 'A pigeon swipes $1 from the pot', fx: 'pigeon', color: '#8F9098' },
  hydraulics: { title: 'HYDRAULICS!', rule: 'The lowrider hops — dice jump', fx: 'hydraulics', color: '#FF3E9A' },
  pool:       { title: 'POOLSIDE', rule: 'Dice in the pool are off the board', color: '#6FD3B4' },
  cannonball: { title: 'CANNONBALL!', rule: 'Soaked cardboard — slippery dice', fx: 'cannonball', color: '#6FD3B4' },
};

export function quirkCard(q) {
  const d = QUIRKS[q];
  if (d && d.alias) return { id: d.alias, ...EVENTS[d.alias], quirk: q };
  return { id: 'quirk_' + q, quirk: q, title: (d && d.title) || q.toUpperCase().replace(/_/g, ' '), rule: (d && d.rule) || 'Something is going down…', fx: (d && d.fx) || q, color: (d && d.color) || '#E3A92B' };
}

const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Deck: all base events + level quirks (sprinkler-type quirks add an extra copy -> "more likely").
export function createDeck(quirks = []) {
  const base = Object.keys(EVENTS).map(id => ({ id, ...EVENTS[id] }));
  const extra = (quirks || []).filter(q => typeof q === 'string').map(quirkCard);
  let pile = [];
  return {
    draw(forced) {
      if (forced) { const c = EVENTS[forced] ? { id: forced, ...EVENTS[forced] } : quirkCard(String(forced).replace(/^quirk_/, '')); return c; }
      if (!pile.length) pile = shuffle(base.concat(extra));
      return pile.pop();
    },
    get size() { return base.length + extra.length; },
  };
}
