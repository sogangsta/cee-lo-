// Feature-detecting adapter over the engine table (SPEC_PASS1 §7). Every pass-1 call degrades gracefully when the
// engine hasn't shipped it yet: rollMany -> sequential rollFor, rerollDice -> virtual re-roll (HUD dice strip),
// fx -> HUD overlay effect, setHeat/setCrowd/setPhysics/setSticky -> no-op (HUD shows heat/crowd itself).
import { rollRandom } from './rules.js';

const warned = new Set();
const warnOnce = (k, ...a) => { if (!warned.has(k)) { warned.add(k); console.warn('[ceelo-fi]', ...a); } };

export function wrapTable(table, hud) {
  const has = n => !!table && typeof table[n] === 'function';
  const T = () => window.__ceelo || {};
  const timeout = (p, ms, v) => Promise.race([Promise.resolve(p), new Promise(r => setTimeout(() => r(v), ms))]);

  const api = {
    raw: table,
    get mock() { return !!table.mock; },
    has,
    // ---- rolling ----
    async rollFor(seat, opts) {
      const r = await timeout(Promise.resolve().then(() => table.rollFor(seat, opts)).catch(e => { warnOnce('rollFor', 'rollFor failed', e && e.message); return null; }), 15000, null);
      return r && Array.isArray(r.dice) ? r : { dice: rollRandom(), offBoard: false, virtual: true };
    },
    /** seats: [seatId] -> [{seat, dice, offBoard, ...}] in the same order */
    async rollMany(seats, opts = {}) {
      if (!seats.length) return [];
      if (has('rollMany') && !T().noRollMany) {
        try {
          const r = await timeout(table.rollMany(seats.map(seat => ({ seat })), opts), 20000, null);
          if (Array.isArray(r) && r.length === seats.length) {
            return seats.map((seat, i) => { const x = r.find(o => o && o.seat === seat) || r[i] || {}; return Array.isArray(x.dice) ? { seat, ...x } : { seat, dice: rollRandom(), offBoard: false, virtual: true }; });
          }
          warnOnce('rollManyShape', 'rollMany returned an unexpected shape; rolling one by one');
        } catch (e) { warnOnce('rollManyErr', 'rollMany failed; rolling one by one', e && e.message); }
      }
      const out = [];
      for (const seat of seats) out.push({ seat, ...(await api.rollFor(seat, opts)) });
      return out;
    },
    playerRoll(opts) { return table.playerRoll(opts); },
    /** Re-roll some of the dice currently on the cardboard (the player's). Falls back to a virtual re-roll. */
    async rerollDice(indices, opts, prevDice) {
      if (has('rerollDice')) {
        try {
          const r = await timeout(table.rerollDice(indices, opts), 12000, null);
          if (r && Array.isArray(r.dice) && r.dice.length === 3) return r;
        } catch (e) { warnOnce('reroll', 'rerollDice failed; virtual re-roll', e && e.message); }
      }
      const d = [...(prevDice || rollRandom())];
      for (const i of indices) d[i] = 1 + Math.floor(Math.random() * 6);
      return { dice: d, offBoard: false, virtual: true };
    },
    clearDice() { try { table.clearDice(); } catch (_) {} },
    // ---- visuals ----
    /** engine supports roll quirks (train, ball, wind, pedestrian, hydraulics, bus) on the roll calls */
    get rollQuirks() { return has('rollMany'); },
    fx(name, opts = {}) {
      let r = null;
      const known = !Array.isArray(table.fxNames) || table.fxNames.includes(name);
      if (has('fx') && known) { try { r = table.fx(name, opts); } catch (e) { warnOnce('fx' + name, 'fx failed', name, e && e.message); } }
      if (!has('fx') || !known || (r && r.unsupported)) hud.fxFallback(name, opts);
      return Promise.resolve(r).catch(() => null);
    },
    setHeat(seat, n) { if (has('setHeat')) { try { table.setHeat(seat, n); } catch (_) {} } },
    setCrowd(n, mood) { if (has('setCrowd')) { try { table.setCrowd(n, mood === 'idle' ? 'bop' : mood); } catch (_) {} } },
    get hasCrowd() { return has('setCrowd'); },
    setPhysics(o) { if (has('setPhysics')) { try { table.setPhysics(o); } catch (_) {} } },
    setSticky(z) { if (has('setSticky')) { try { table.setSticky(z); } catch (_) {} } },
    async arrive(seat, char, allSeats) {
      if (has('arrive')) { try { await timeout(table.arrive(seat, char), 6000); return; } catch (e) { warnOnce('arrive', 'arrive failed', e && e.message); } }
      try { table.setSeats(allSeats); } catch (_) {}
    },
    setSeats(list) { try { table.setSeats(list); } catch (e) { console.warn('[ceelo-fi] setSeats', e); } },
    setPose(seat, pose) { try { table.setPose(seat, pose); } catch (_) {} },
    leaveSeat(seat) { return timeout(Promise.resolve().then(() => table.leaveSeat(seat)).catch(() => {}), 3500); },
    tossBill(from, v) { return Promise.resolve().then(() => table.tossBill(from, v)).catch(() => {}); },
    payPot(to) { return timeout(Promise.resolve().then(() => table.payPot(to)).catch(() => {}), 2600); },
    anchorOnScreen(id) { return table.anchorOnScreen(id); },
    get audio() { return table.audio || null; },
    get haptics() { return table.haptics || null; },
    get debug() { return table.debug; },
    sfx(name, o) { try { table.audio && table.audio.sfx && table.audio.sfx(name, o); } catch (_) {} },
    mood(m) { try { table.audio && table.audio.setMood && table.audio.mood !== m && table.audio.setMood(m); } catch (_) {} },
    /** music mood follows the pot (engine audio.setPot: day -> sunset -> tension), else day/tension by hand */
    potMood(pot) {
      const a = table.audio; if (!a) return;
      try { if (typeof a.setPot === 'function') a.setPot(pot); else api.mood(pot >= 50 ? 'tension' : 'day'); } catch (_) {}
    },
  };
  return api;
}
