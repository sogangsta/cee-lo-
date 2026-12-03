// Optional recorded audio. Every file here may be missing: the game synthesizes a fallback.
// Paths are relative to the site root. Audio agents: drop files at exactly these paths.
export const SFX_FILES = {
  ground: ['audio/sfx/dice_ground_1.mp3', 'audio/sfx/dice_ground_2.mp3', 'audio/sfx/dice_ground_3.mp3'],
  dice: ['audio/sfx/dice_dice_1.mp3', 'audio/sfx/dice_dice_2.mp3'],
  wall: ['audio/sfx/dice_wall_1.mp3'],
  rattle: ['audio/sfx/rattle_1.mp3', 'audio/sfx/rattle_2.mp3', 'audio/sfx/rattle_3.mp3'],
  blow: ['audio/sfx/blow.mp3'],
  cash: ['assets/sfx/cash_slap.mp3', 'assets/sfx/cash_riffle.mp3', 'audio/sfx/cash_1.mp3', 'audio/sfx/cash_2.mp3'],
  cheer: ['assets/sfx/crowd_cheer_1.mp3', 'assets/sfx/crowd_cheer_2.mp3', 'assets/sfx/crowd_cheer_3.mp3'],
  groan: ['assets/sfx/crowd_groan_1.mp3', 'assets/sfx/crowd_groan_2.mp3', 'assets/sfx/crowd_groan_3.mp3'],
  lighter: ['assets/sfx/lighter_flick.mp3'],
  stamp: ['audio/sfx/stamp.mp3'],
  pager: ['assets/sfx/pager_beep.mp3', 'audio/sfx/pager.mp3'],
  siren: ['assets/sfx/police_siren_distant.mp3', 'audio/sfx/siren.mp3'],
  scuffle: ['audio/sfx/scuffle.mp3'],
  carhorn: ['audio/sfx/carhorn.mp3'],
  whoosh: ['audio/sfx/whoosh.mp3'],
};

// Ambience beds: audio/amb/<mood>.mp3 (loops). Moods come from data/locations.js.
export const AMB_MOODS = ['street', 'neon', 'chinatown', 'garage', 'projects', 'laundry', 'park', 'river', 'barber', 'motel', 'carwash', 'rooftop', 'walla'];

// Car-radio music: assets/music/<id>.mp3. Which station plays where.
export const MUSIC = {
  gfunk: { name: 'KDAY-style G-funk' }, boombap: { name: 'Boom bap' }, slowjam: { name: 'Slow jam' }, oldies: { name: 'Oldies soul' },
  altrock: { name: 'Alt rock' }, norteno: { name: 'Norteño' }, surf: { name: 'Surf rock' }, lounge: { name: 'Lounge jazz' },
};
export const LOC_MUSIC = {
  alley: 'gfunk', liquorlot: 'gfunk', chinatown: 'lounge', garage: 'oldies', projects: 'boombap', laundromat: 'slowjam',
  handball: 'boombap', lariver: 'gfunk', barbershop: 'oldies', motel: 'slowjam', carwash: 'gfunk', rooftop: 'slowjam',
  clubhouse: 'altrock', precinct: 'oldies', tacolot: 'norteno', docks: 'surf', chopshop: 'boombap', venice: 'altrock',
  bingohall: 'oldies', hills: 'lounge', poolhall: 'lounge', backyard: 'slowjam', dealership: 'oldies', casino: 'lounge',
  boxinggym: 'boombap', penthouse: 'lounge',
};

// One recorded dice-landing clip per throw (first hard ground hit), by rolling surface. assets/sfx/dice_<surface>_<n>.mp3
export const SURFACE = {
  laundromat: 'tile', barbershop: 'tile', motel: 'carpet', bingohall: 'carpet', casino: 'carpet', penthouse: 'carpet', poolhall: 'wood',
  backyard: 'wood', boxinggym: 'rubber', handball: 'rubber', lariver: 'wetconcrete', garage: 'wetconcrete', carwash: 'wetconcrete', docks: 'wetconcrete',
};
