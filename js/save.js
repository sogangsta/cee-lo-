// Settings + save game in localStorage. Hardcore = one save slot that is wiped on a bad ending.
import { SAVE_KEY, SETTINGS_KEY } from './config.js';

export const DEFAULT_SETTINGS = {
  sensitivity: 1.0,       // shake sensitivity multiplier (0.4 .. 2.0)
  calib: null,            // {hi, lo} measured by calibration
  haptics: true,
  camera: 'shoulder',     // 'shoulder' | 'low'
  quality: 'auto',        // 'auto' | 'low' | 'med' | 'high'
  vol: { master: 0.9, sfx: 0.9, voice: 1, music: 0.5, amb: 0.6 },
  subtitles: true,
  fastRivals: true,       // speed up rival throws
  replays: true,
  videos: true,           // rival idle / win / lose video portraits
  tiltAim: true,
  radio: true,
};

const store = (() => {
  try { const k = '__dm'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; }
  catch (_) { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
})();

export function loadSettings() {
  try {
    const s = JSON.parse(store.getItem(SETTINGS_KEY) || 'null');
    return { ...DEFAULT_SETTINGS, ...(s || {}), vol: { ...DEFAULT_SETTINGS.vol, ...((s && s.vol) || {}) } };
  } catch (_) { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) { try { store.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (_) {} }

export function loadGame() {
  try { return JSON.parse(store.getItem(SAVE_KEY) || 'null'); } catch (_) { return null; }
}
export function saveGame(g) { try { g.savedAt = Date.now(); store.setItem(SAVE_KEY, JSON.stringify(g)); } catch (_) {} }
export function clearGame() { try { store.removeItem(SAVE_KEY); } catch (_) {} }

// Persistent profile: unlocks, badges, best quick-game, stats (survives new games).
const PROFILE_KEY = 'deadmoney.profile.v1';
export function loadProfile() {
  try {
    return { unlocks: {}, badges: {}, endings: {}, stats: { games: 0, quickBest: 0, rounds: 0, biggestPot: 0 }, ...(JSON.parse(store.getItem(PROFILE_KEY) || 'null') || {}) };
  } catch (_) { return { unlocks: {}, badges: {}, endings: {}, stats: { games: 0, quickBest: 0, rounds: 0, biggestPot: 0 } }; }
}
export function saveProfile(p) { try { store.setItem(PROFILE_KEY, JSON.stringify(p)); } catch (_) {} }
