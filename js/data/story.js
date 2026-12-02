// DEAD MONEY - the fixed story, as a list of beats run in order by js/story.js.
// Beat types:
//   scene   {img:[ids], lines:[{who, k}]}            motion-comic panel; lines are voiced keys from data/lines.js
//   night   {loc, rivals, ante, rounds, weather, time, title, sitIn}   a night at the table
//   hub     {}                                         between nights: pawn shop, pager, apartment
//   collect {creditor}                                 pay up or take the vig + a strike; too many strikes -> bad ending
//   ending  {id}
// Image ids are paths under assets/ without extension; each beat lists fallbacks.
const n = (i) => ({ who: 'andre', k: 'andre_narr_' + String(i).padStart(2, '0') });

export const CREDITORS = {
  deuce: { name: 'Deuce', debt: 500, crew: 'blueset', loc: 'alley' },
  rook: { name: 'Rook', debt: 1000, crew: 'redset', loc: 'liquorlot' },
  lau: { name: 'Uncle Lau', debt: 2500, crew: 'lotus', loc: 'chinatown' },
  pops: { name: 'Pops', debt: 5000, crew: 'pops', loc: 'garage' },
};

export const STORY = [
  { id: 'prologue', type: 'scene', img: ['story/prologue', 'story/title'], lines: [n(1), n(2), n(3), n(4)] },
  { id: 'earl', type: 'scene', img: ['chars/earl', 'story/loading_01'], lines: [n(5)], tutorial: true },

  // ---------- Chapter 1: Deuce ----------
  { id: 'ch1', type: 'scene', chapter: 'BLUE MONDAY', img: ['story/iou_deuce', 'chars/deuce'], lines: [n(6)], pager: '911 DEUCE 500' },
  { id: 'n1', type: 'night', title: 'The Alley', loc: 'alley', rivals: ['smokey', 'tray', 'kat'], ante: 15, rounds: 8, intro: n(7) },
  { id: 'h1', type: 'hub', lines: [{ who: 'tasha', k: 'tasha_story_01' }, { who: 'andre', k: 'andre_story_02' }], img: ['story/apartment_t1', 'story/payphone'] },
  { id: 'n2', type: 'night', title: 'Liquor Lot', loc: 'liquorlot', rivals: ['deuce', 'chuy', 'ree', 'bigmo'], ante: 20, rounds: 8, intro: n(8) },
  { id: 'c1', type: 'collect', creditor: 'deuce' },

  // ---------- Chapter 2: Rook ----------
  { id: 'ch2', type: 'scene', chapter: 'RED LIGHT', img: ['story/iou_rook', 'chars/rook'], lines: [n(9), { who: 'jojo', k: 'jojo_story_01' }, n(26)], pager: '911 ROOK 1000' },
  { id: 'n3', type: 'night', title: 'The Projects', loc: 'projects', rivals: ['kat', 'tray', 'ox', 'sarge'], ante: 25, rounds: 8, intro: n(10), weather: 'fog' },
  { id: 'h2', type: 'hub', lines: [{ who: 'marcus', k: 'marcus_story_02' }, { who: 'andre', k: 'andre_story_01' }, n(27)], img: ['story/marcus_stepsup', 'chars/marcus'] },
  { id: 'n4', type: 'night', title: 'Handball Court', loc: 'handball', rivals: ['rook', 'bigmo', 'rico', 'ree'], ante: 35, rounds: 8, intro: n(11) },
  { id: 'c2', type: 'collect', creditor: 'rook' },

  // ---------- Chapter 3: Uncle Lau ----------
  { id: 'ch3', type: 'scene', chapter: 'GOLDEN LOTUS', img: ['story/iou_lau', 'chars/lau'], lines: [n(12), { who: 'earl', k: 'earl_phone_02' }], pager: '911 LAU 2500' },
  { id: 'n5', type: 'night', title: 'Barbershop Back Room', loc: 'barbershop', rivals: ['professor', 'duke', 'jin'], ante: 40, rounds: 8, intro: n(13) },
  { id: 'h3', type: 'hub', lines: [{ who: 'tasha', k: 'tasha_story_02' }, n(25)], img: ['story/tasha_bailout', 'chars/tasha'], gift: { from: 'tasha', cash: 400, once: 'tasha_bailout' } },
  { id: 'n6', type: 'night', title: 'Chinatown Back Lot', loc: 'chinatown', rivals: ['kenny', 'jin', 'rico', 'ree', 'duke'], ante: 50, rounds: 9, intro: n(14), weather: 'rain' },
  { id: 'c3', type: 'collect', creditor: 'lau' },

  // ---------- Chapter 4: Pops ----------
  { id: 'ch4', type: 'scene', chapter: 'DEAD MONEY', img: ['story/iou_pops', 'chars/pops'], lines: [n(15), { who: 'earl', k: 'earl_phone_03' }], pager: '911 POPS 5000' },
  { id: 'n7', type: 'night', title: 'Motel Lot', loc: 'motel', rivals: ['rico', 'ree', 'sarge', 'ox'], ante: 60, rounds: 9, intro: n(16) },
  { id: 'h4', type: 'hub', lines: [{ who: 'jojo', k: 'jojo_story_03' }, { who: 'andre', k: 'andre_story_03' }], img: ['story/jojo_betrayal', 'chars/jojo'] },
  { id: 'n8', type: 'night', title: 'Rooftop', loc: 'rooftop', rivals: ['duke', 'professor', 'jin', 'rico', 'bigmo'], ante: 75, rounds: 9, intro: n(17), time: 'dusk' },
  { id: 'n9', type: 'night', title: "Pops' Garage", loc: 'garage', rivals: ['pops', 'kenny', 'rook', 'deuce'], ante: 100, rounds: 10, intro: n(18) },
  { id: 'c4', type: 'collect', creditor: 'pops', final: true },
  { id: 'end', type: 'ending', ending: 'good' },
];

export const ENDINGS = {
  good: { title: 'NOBODY OWNS ME', img: ['story/ending_good'], lines: [n(21), { who: 'andre', k: 'andre_ending_01' }] },
  bad_deuce: { title: 'BLUE MONDAY', img: ['story/ending_bad_deuce'], lines: [n(22)] },
  bad_rook: { title: 'RED LIGHT', img: ['story/ending_bad_rook'], lines: [n(22)] },
  bad_lau: { title: 'GOLDEN LOTUS', img: ['story/ending_bad_lau'], lines: [n(22)] },
  bad_pops: { title: 'DEAD MONEY', img: ['story/ending_bad_pops'], lines: [n(22)] },
  broke: { title: 'TAPPED OUT', img: ['story/ending_loseall_1', 'story/ending_bad_pops'], lines: [n(23)] },
};
