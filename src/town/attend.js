// Getting people somewhere for real: meetings, the day itself, hustings, polling, the result at Clock Square.
// Their plan for today is changed through ctx.lives.divert (the same door PHONES and hosting use), so they walk there
// with their routine, go in to a spot or mill about outside, and go home after. Who comes depends on whether they are
// free (work, school, sleep, sick, hosting...), and on the caller's own weighting. present() is what's really there.
import { OUTDOOR } from './util.js';

export class Attend {
  constructor(T) { this.T = T; this.U = T.U; this.stats = { diverted: 0, refused: 0, kids: 0 }; }
  // block on today's plan for id from s to e (hours) at place; tag marks it ('town:<tag>') so shut doors don't turn them away
  divert(id, place, s, e, tag, seat) {
    const U = this.U, n = U.npc(id); if (!n) return false;
    const h = U.hour(), from = Math.max(s, h + 0.02), until = Math.min(23.9, e); if (!(until > from + 0.05)) return false;
    const lv = U.ctx.lives;
    try { if (lv && !lv.stub && typeof lv.divert === 'function') { const ok = lv.divert(id, { kind: 'leisure', place, from, until, reason: `town:${tag}`, tag: seat }); if (ok !== false) { this.stats.diverted++; return true; } } } catch (er) { console.warn('[town] divert', er); }
    // no LIVES: a plain plan block (the npc routine reads n.plan)
    if (!Array.isArray(n.plan)) return false;
    const out = []; for (const b of n.plan) { if (b.e <= from || b.s >= until) { out.push(b); continue; } if (b.s < from) out.push({ ...b, e: from }); if (b.e > until) out.push({ ...b, s: until }); }
    out.push({ s: from, e: until, kind: 'leisure', place, act: `town:${tag}`, tag: seat, nudged: true }); out.sort((a, b) => a.s - b.s); n.plan = out; this.stats.diverted++;
    return true;
  }
  free(id, s, e, except = null) {
    const n = this.U.npc(id);
    // Invitations can arrive before a booked meeting is written into today's walking plan.
    return !!n && !n.despawned && !n.life?.dead && !n.life?.collapsed && !n.onBus && !n.carried &&
      !this.U.ctx.justice?.isHeld?.(id) && !this.U.busy(n, s, e) &&
      !this.T.society?.reserved(id, s, e, except);
  }
  // ask a weighted list [[id, w], ...]; up to `max` who are free come (w = chance 0..1). Returns the ids diverted.
  gather(cands, place, s, e, tag, max = 30, opts = {}) {
    const U = this.U, R = this.T.R, got = [];
    for (const [id, w] of cands) {
      if (got.length >= max) break;
      // the part of it they can make: all of it, or an hour or two at the start, the middle or the end
      const len = e - s, part = Math.min(len, Math.max(1, len * 0.45));
      const wins = [[s, e], [s, s + part], [s + (len - part) / 2, s + (len + part) / 2], [e - part, e]];
      const win = wins.find(([a, b]) => this.free(id, a - 0.3, b)); if (!win) { this.stats.refused++; continue; }
      if (R() > w) continue;
      const n = U.npc(id); const whole = win[0] === s && win[1] === e;
      const late = whole && opts.stagger ? R() * opts.stagger : 0, leave = whole && opts.leaveEarly ? R() * opts.leaveEarly : 0;
      if (this.divert(id, place, win[0] + late, win[1] - leave, tag)) {
        got.push(id);
        // families come together: a parent brings the little ones if they're free too
        if (opts.kids && U.ctx.lives?.dependants) { try { for (const k of U.ctx.lives.dependants(id) || []) if (this.free(k, win[0], win[1]) && this.divert(k, place, win[0] + late, win[1] - leave, tag)) { got.push(k); this.stats.kids++; } } catch {} }
        if (n) n._townTag = tag;
      }
    }
    return got;
  }
  // who of `ids` is at the place right now (inside it, or within reach of an outdoor place / the door)
  present(place, ids) {
    const U = this.U, pos = U.placePos(place); const out = [];
    const R = OUTDOOR.has(place) ? (place === 'promenade' ? 110 : 55) : 16;
    for (const id of ids) {
      const n = U.npc(id); if (!n) continue;
      if (n.at === place) { out.push(id); continue; }
      if (pos && Math.hypot(n.position.x - pos.x, n.position.z - pos.z) < R && !n.onBus) out.push(id);
    }
    return out;
  }
}
