// 12 locations. floor: top-down rolling surface (curb/step along the BOTTOM edge). intro: 9:16 establishing shot.
// tint: key light colour; fill: ambient; mood: ambience synth preset (see audio.js); neons: extra coloured lights.
const L = (id, name, blurb, tint, fill, mood, extra = {}) => ({
  id, name, blurb, floor: `assets/loc/${id}_floor.jpg`, intro: `assets/loc/${id}_intro.jpg`,
  tint, fill, mood, keyI: 1, exposure: 1, neons: [], ...extra,
});
export const LOCATIONS = {
  alley:      L('alley', 'The Alley', 'Behind the swap meet. Sodium light, wet asphalt.', 0xff9a3c, 0x2a3650, 'street'),
  liquorlot:  L('liquorlot', 'Liquor Lot', 'Corner store lot, neon buzzing, cars idling.', 0xff9440, 0x22303a, 'neon',
    { neons: [{ color: 0x2bff6e, pos: [-5.5, 2.6, -1.5], i: 32, mode: 'buzz' }, { color: 0xff2434, pos: [5.5, 2.4, -3.8], i: 28, mode: 'blink' }] }),
  chinatown:  L('chinatown', 'Chinatown Back Lot', 'Behind the mahjong room. Red light, kitchen steam.', 0xffb36e, 0x301216, 'chinatown',
    { neons: [{ color: 0xff1426, pos: [5.2, 3.0, -1.0], i: 40, mode: 'buzz' }] }),
  garage:     L('garage', 'Chop Garage', "Chuy's bay. Fluorescent tube, oil stains.", 0xd6ecff, 0x1a2630, 'garage', { keyI: 0.8, fluorescent: true }),
  projects:   L('projects', 'The Projects', 'Courtyard stairwell. Chalk marks, concrete, eyes in every window.', 0xffa850, 0x1c2430, 'projects'),
  laundromat: L('laundromat', 'Laundromat Lot', 'By the dryer vents. Warm lint air, cracked linoleum.', 0xf3e9c8, 0x24303a, 'laundry', { keyI: 0.85, fluorescent: true }),
  handball:   L('handball', 'Handball Court', 'Park court after hours. Chain-link, painted lines.', 0xffa040, 0x1a2840, 'park'),
  lariver:    L('lariver', 'LA River', 'Concrete channel under the freeway. Trickle of water, traffic roar.', 0xff9030, 0x203448, 'river'),
  barbershop: L('barbershop', 'Barbershop Back Room', 'Checkerboard floor, clippers humming out front.', 0xffd8a0, 0x2a1c18, 'barber', { keyI: 0.8 }),
  motel:      L('motel', 'Motel Lot', 'Painted stall numbers, ice machine glow.', 0xff9c48, 0x1a2a40, 'motel',
    { neons: [{ color: 0xff3a8a, pos: [-5.5, 2.8, -3.0], i: 30, mode: 'buzz' }, { color: 0x48c8ff, pos: [5.4, 1.6, -1.0], i: 18, mode: 'steady' }] }),
  carwash:    L('carwash', 'Coin Car Wash', 'Wet grated bay, soap foam, coin box ticking.', 0xbfe0ff, 0x10283a, 'carwash', { keyI: 0.85, fluorescent: true }),
  rooftop:    L('rooftop', 'Rooftop', 'Tar and gravel, AC units humming, downtown glowing.', 0xffb070, 0x24304a, 'rooftop', { keyI: 0.85 }),
};
export const LOCATION_IDS = Object.keys(LOCATIONS);
export default LOCATIONS;
