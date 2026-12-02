// DEAD MONEY - the 17 people at the tables. All crews fictional.
// temperament 0..1: aggression (raises, pushes), bluff (raises on weak reads / talks big), caution (folds when it gets expensive).
// prop: idle animation prop (smoke | drink). voice: casting note for the voice agent.
// Asset paths derive from id: assets/chars/<id>.jpg|_win.jpg|_lose.jpg|_throw.jpg, assets/anim/<id>_idle|_win|_lose.mp4
export const ROSTER = {
  // ---------------- creditors ----------------
  deuce: {
    name: 'Deuce', nickname: 'Big Deuce', role: 'creditor', crew: 'Blue set',
    bio: 'Blue set OG. Nineteen years on the same block, scar through one eyebrow, never raises his voice.',
    temperament: { aggression: 0.6, bluff: 0.35, caution: 0.5 }, bank: 1400,
    allies: [], enemies: ['rook'], prop: 'drink',
    voice: 'Late-30s Black man, low and level, unhurried, dry menace.',
  },
  rook: {
    name: 'Rook', nickname: 'Rook', role: 'creditor', crew: 'Red set',
    bio: 'Red set shooter. Twenty-two, red satin jacket, toothpick, all gas no brakes.',
    temperament: { aggression: 0.85, bluff: 0.5, caution: 0.2 }, bank: 1600,
    allies: [], enemies: ['deuce', 'tray'], prop: 'smoke',
    voice: 'Early-20s Black man, fast, loud, cocky, quick to anger.',
  },
  lau: {
    name: 'Uncle Lau', nickname: 'Uncle Lau', role: 'creditor', crew: 'Golden Lotus',
    bio: 'Runs the Golden Lotus out of a mahjong room above a bakery. Owns more of Chinatown than the city does.',
    temperament: { aggression: 0.3, bluff: 0.7, caution: 0.7 }, bank: 3600,
    allies: ['kenny'], enemies: ['pops'], prop: 'smoke',
    voice: 'Man in his 60s, soft-spoken, precise diction, amused, never hurried. No accent affectation.',
  },
  kenny: {
    name: 'Kenny', nickname: 'Kenny Two-Times', role: 'enforcer', crew: 'Golden Lotus',
    bio: "Lau's enforcer. Undercut, leather jacket, a scar on his cheek he never explains.",
    temperament: { aggression: 0.7, bluff: 0.25, caution: 0.4 }, bank: 1500,
    allies: ['lau'], enemies: ['jin'], prop: 'smoke',
    voice: 'Mid-20s man, clipped, flat, cold, very few words.',
  },
  pops: {
    name: 'Pops', nickname: 'Pops', role: 'creditor', crew: 'loan shark',
    bio: 'Loan shark. Bucket hat, shades after dark, gold tooth. Everybody in South LA has his number, most of them twice.',
    temperament: { aggression: 0.5, bluff: 0.6, caution: 0.55 }, bank: 6000,
    allies: [], enemies: ['lau'], prop: 'smoke',
    voice: 'Black man in his 50s, warm gravelly chuckle, smooth salesman charm over menace.',
  },
  // ---------------- rivals ----------------
  smokey: {
    name: 'Smokey', nickname: 'Smokey', role: 'rival',
    bio: 'Pitmaster. Black Pendleton, shades at midnight, sauce on the apron string. Nobody rushes Smokey.',
    temperament: { aggression: 0.4, bluff: 0.5, caution: 0.5 }, bank: 900,
    allies: ['chuy'], enemies: ['tray'], prop: 'smoke',
    voice: 'Heavyset man in his 50s, deep, slow, laid-back, honeyed.',
  },
  tray: {
    name: 'Tray', nickname: 'Tray Deuce', role: 'rival',
    bio: 'Twenty years old, cornrows, gold grill, a mouth that never stops. Thinks every night is his night.',
    temperament: { aggression: 0.9, bluff: 0.75, caution: 0.1 }, bank: 500,
    allies: [], enemies: ['kat', 'bigmo', 'rook'], prop: 'drink',
    voice: '20-year-old man, hyper, fast-talking, high energy, cracks when excited.',
  },
  bigmo: {
    name: 'Big Mo', nickname: 'Big Mo', role: 'rival',
    bio: 'Bodybuilder, gold rope chain, ribbed tank in any weather. Says one word where you would say twenty.',
    temperament: { aggression: 0.6, bluff: 0.15, caution: 0.4 }, bank: 1000,
    allies: [], enemies: ['ox', 'tray'], prop: 'drink',
    voice: 'Huge man in his 30s, very deep, monosyllabic, quiet threat.',
  },
  chuy: {
    name: 'Chuy', nickname: 'Chuy', role: 'rival',
    bio: "Builds lowriders in a garage off Florence. Creased khakis, rosary, the calmest man on any block.",
    temperament: { aggression: 0.35, bluff: 0.3, caution: 0.6 }, bank: 800,
    allies: ['smokey', 'ox'], enemies: [], prop: 'drink',
    voice: 'Man in his 30s, calm, mellow, easy warmth, no accent affectation.',
  },
  ree: {
    name: 'Lady Ree', nickname: 'Lady Ree', role: 'rival',
    bio: 'Hustler. Door-knocker earrings, black leather blazer, keeps books on every man who ever owed her.',
    temperament: { aggression: 0.6, bluff: 0.8, caution: 0.4 }, bank: 1100,
    allies: ['kat'], enemies: ['rico'], prop: 'smoke',
    voice: 'Black woman in her 30s, sultry, sharp, unimpressed, cutting.',
  },
  professor: {
    name: 'The Professor', nickname: 'Professor', role: 'rival',
    bio: 'Ran numbers on this street for thirty years. Wire glasses, cardigan, writes down every roll.',
    temperament: { aggression: 0.2, bluff: 0.35, caution: 0.85 }, bank: 1200,
    allies: ['duke'], enemies: ['jin'], prop: 'smoke',
    voice: 'Man in his 60s, measured, professorial, dry wit.',
  },
  sarge: {
    name: 'Sarge', nickname: 'Sarge', role: 'rival',
    bio: 'Vietnam vet. Olive field jacket, dog tags, a stare that goes past you. Never bluffed in his life.',
    temperament: { aggression: 0.5, bluff: 0.05, caution: 0.6 }, bank: 900,
    allies: ['ox'], enemies: ['rico', 'rook'], prop: 'smoke',
    voice: 'Man in his 50s, gravelly, terse, drill-sergeant clip.',
  },
  rico: {
    name: 'Rico', nickname: 'Rico Silk', role: 'rival',
    bio: 'High roller. Slicked hair, silk shirt open to the sternum, a ring on every finger and a car double-parked.',
    temperament: { aggression: 0.75, bluff: 0.6, caution: 0.2 }, bank: 2000,
    allies: [], enemies: ['ree', 'jin', 'sarge'], prop: 'drink',
    voice: 'Man in his 40s, smug, silky, self-amused.',
  },
  kat: {
    name: 'Kat', nickname: 'Kat', role: 'rival',
    bio: 'Box braids, black hoodie, gum. Grew up in the projects, afraid of nothing and nobody.',
    temperament: { aggression: 0.7, bluff: 0.5, caution: 0.25 }, bank: 600,
    allies: ['ree'], enemies: ['tray', 'rook'], prop: 'drink',
    voice: 'Woman in her 20s, fearless, quick, sardonic.',
  },
  ox: {
    name: 'Ox', nickname: 'Ox', role: 'rival',
    bio: 'Huge, quiet, polite to a fault. Forearm tattoos. Gentle until the moment he is not.',
    temperament: { aggression: 0.3, bluff: 0.1, caution: 0.5 }, bank: 900,
    allies: ['sarge', 'chuy'], enemies: ['bigmo'], prop: 'drink',
    voice: 'Big man in his 30s, soft, gentle, polite, a hint of danger underneath.',
  },
  duke: {
    name: 'Duke', nickname: 'The Duke', role: 'rival',
    bio: 'Seventy-something. Fedora, three-piece suit, cane. Was shooting dice on this corner before your daddy could walk.',
    temperament: { aggression: 0.4, bluff: 0.75, caution: 0.6 }, bank: 1500,
    allies: ['professor'], enemies: ['pops'], prop: 'smoke',
    voice: 'Black man in his 70s, old-school, velvet, theatrical, dignified.',
  },
  jin: {
    name: 'Jin', nickname: 'Jin', role: 'rival',
    bio: 'Koreatown card shark. Bomber jacket, slick hair, cigarette. Reads tells for a living.',
    temperament: { aggression: 0.55, bluff: 0.85, caution: 0.45 }, bank: 1300,
    allies: [], enemies: ['rico', 'kenny', 'professor'], prop: 'smoke',
    voice: 'Man in his 30s, cool, low, minimal, confident. No accent affectation.',
  },
};

export const CREDITORS = ['deuce', 'rook', 'lau', 'pops'];
export const RIVALS = ['smokey', 'tray', 'bigmo', 'chuy', 'ree', 'professor', 'sarge', 'rico', 'kat', 'ox', 'duke', 'jin'];

export function charImg(id, variant = '') { return `assets/chars/${id}${variant ? '_' + variant : ''}.jpg`; }
export function charAnim(id, kind) { return `assets/anim/${id}_${kind}.mp4`; }
export default ROSTER;
