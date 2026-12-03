// Voice playback: assets/audio/voice/index.json -> { char: { "exact caption": "assets/audio/voice/<char>/<file>.mp3" } }.
// Routes through the engine audio (table.audio.say, or js/engine/audio.js directly) which ducks music and caps
// voices at 2; falls back to a tiny HTMLAudio player. Missing index / missing caption => text only.

let index = null, loading = null, table = null, eng = null, muted = false, quiet = false;
const live = new Set();

export function initVoice(t) {
  table = t || null;
  if (!eng && !(table && table.audio)) import('../engine/audio.js').then(m => { eng = m.audio || m.default || null; }).catch(() => {});
  if (!loading) {
    loading = fetch('assets/audio/voice/index.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : {})).catch(() => ({}))
      .then(j => { index = j && typeof j === 'object' ? j : {}; return index; });
  }
  return loading;
}
const audioApi = () => (table && table.audio && typeof table.audio.say === 'function' ? table.audio : eng && typeof eng.say === 'function' ? eng : null);
export function voiceUrl(char, caption) { return (index && index[char] && index[char][caption]) || null; }
export function hasVoice(char, caption) {
  if (voiceUrl(char, caption)) return true;
  const a = audioApi();
  try { return !!(a && a.hasVoice && a.hasVoice(char, caption)); } catch (_) { return false; }
}
export function setVoiceMuted(m) {
  muted = !!m;
  if (muted) { for (const a of live) { try { a.pause(); } catch (_) {} } try { audioApi()?.stopVoices?.(); } catch (_) {} }
}
/** neighbor event: quiet round — voices whisper (engine) or stay silent (fallback) */
export function setQuiet(q) { quiet = !!q; }
/** Decode a clip ahead of time (engine audio.prefetch) so say() starts instantly. No-op without a mapped clip. */
export function prefetchVoice(char, caption) {
  if (muted || !caption) return;
  const a = audioApi();
  try {
    if (a && typeof a.prefetch === 'function') { a.prefetch(char, caption); return; }
  } catch (_) { return; }
  const url = voiceUrl(char, caption);
  if (url && !a) { try { fetch(url).catch(() => {}); } catch (_) {} }
}
export function voiceStats() { return { loaded: !!index, chars: index ? Object.keys(index).length : 0, engine: !!audioApi() }; }

const toMs = v => (typeof v !== 'number' || !isFinite(v) || v <= 0 ? null : v < 60 ? v * 1000 : v);

/** Play the clip for this caption. Resolves to the clip duration in ms (or null if nothing plays). */
export function playVoice(char, caption) {
  if (muted) return Promise.resolve(null);
  const a = audioApi();
  if (a) {
    try {
      return Promise.resolve(a.say(char, caption, { whisper: quiet }))
        .then(r => (r && typeof r === 'object' ? (r.played === false ? null : toMs(r.durationMs != null ? r.durationMs : r.duration)) : toMs(r)))
        .catch(() => null);
    } catch (_) { return Promise.resolve(null); }
  }
  const url = voiceUrl(char, caption);
  if (quiet || !url) return Promise.resolve(null);
  if (live.size >= 2) { const first = live.values().next().value; try { first.pause(); } catch (_) {} live.delete(first); }
  return new Promise(res => {
    const el = new Audio(url);
    live.add(el);
    const done = () => { live.delete(el); };
    el.onended = done; el.onerror = () => { done(); res(null); };
    el.onloadedmetadata = () => res(toMs(el.duration));
    el.play().catch(() => { done(); res(null); });
    setTimeout(() => res(null), 700);
  });
}
