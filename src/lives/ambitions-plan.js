// AMBITIONS: putting a session into someone's day. Only free time is used (the blocks the schedule filled between
// commitments: no act, not nudged, not an errand); work, school, sleep, the school run, hosting, guests, holidays and
// everything with a purpose stay as they are. Opening hours are respected (npc/schedule.js isOpen).
import { isOpen } from '../npc/schedule.js';

const BUSY = new Set(['sleep', 'work', 'school', 'rounds', 'patrol', 'patient', 'errand', 'church', 'visit']);
export const isFree = (b) => !!b && !BUSY.has(b.kind) && !b.act && !b.nudged && !b.amb && !b.tag && !b.errand && !b.patrol && !(b.kind === 'away' && b.place !== '@bus');

// [[s, e], ...] stretches of free time between `from` and `to`
export function freeWindows(plan, from = 0, to = 24) {
  const out = []; let cur = null;
  for (const b of plan || []) {
    if (b.e <= from || b.s >= to) continue;
    if (isFree(b)) { const s = Math.max(b.s, from), e = Math.min(b.e, to); if (cur && s <= cur[1] + 0.01) cur[1] = e; else out.push(cur = [s, e]); }
    else cur = null;
  }
  return out;
}
const intersect = (A, B) => { const out = []; for (const [a0, a1] of A) for (const [b0, b1] of B) { const s = Math.max(a0, b0), e = Math.min(a1, b1); if (e - s > 0.05) out.push([s, e]); } return out; };
// the earliest start in `wins` with `len` hours inside [w0, w1] where `place` is open (start and near the end)
export function fit(wins, len, w0, w1, place, wd, pref) {
  const ok = (s) => !place || place[0] === '@' || (isOpen(place, s + 0.05, wd === 6, wd) && isOpen(place, s + len - 0.3, wd === 6, wd));
  const starts = [];
  for (const [a, b] of wins) {
    const s0 = Math.max(a + 0.1, w0), e0 = Math.min(b - 0.05, w1); if (e0 - s0 < len) continue;
    for (let s = s0; s + len <= e0 + 1e-6; s += 0.25) if (ok(s)) starts.push(s);
  }
  if (!starts.length) return null;
  return pref == null ? starts[0] : starts[Math.floor(pref * starts.length) % starts.length];
}
// Place session `sp` (from SESSIONS, resolved) into n's plan today. Returns {s, e, place} or null.
export function placeOne(S, n, sp, tag, pref) {
  const from = Math.max(0, S.hour() + (S.ff ? 0.1 : 0.35)), wd = S.wd();
  const wins = freeWindows(n.plan, from, 24);
  const tries = [[sp.win, sp.place], sp.alt ? [sp.alt, sp.altPlace || sp.place] : null].filter(Boolean);
  const lens = sp.minLen ? [sp.len, (sp.len + sp.minLen) / 2, sp.minLen] : [sp.len]; // a long session (the stall) shrinks to fit
  for (const len of lens) for (const [w, place0] of tries) {
    const place = sp.kind === 'home' ? n.home : place0;
    const s = fit(wins, len, w[0], w[1], sp.kind === 'home' ? null : place, wd, pref);
    if (s != null) { put(S, n, s, s + len, sp, place, tag); return { s, e: s + len, place, len }; }
  }
  if (sp.altHome) { const len = sp.len, s = fit(wins, len, 19, 22.5, null, wd, pref); if (s != null) { const h = { ...sp, kind: "home", act: "amb", text: sp.altHome }; put(S, n, s, s + len, h, n.home, tag); return { s, e: s + len, place: n.home, len }; } }
  return null;
}
// Both of them, same place, same time (a date, a catch-up with a friend)
export function placeJoint(S, a, b, sp, tag, textA, textB, pref) {
  const from = Math.max(0, S.hour() + (S.ff ? 0.1 : 0.5)), wd = S.wd(), len = sp.len;
  const wins = intersect(freeWindows(a.plan, from, 24), freeWindows(b.plan, from, 24));
  for (const [w, place] of [[sp.win, sp.place], sp.alt ? [sp.alt, sp.altPlace || sp.place] : null].filter(Boolean)) {
    const s = fit(wins, len, w[0], w[1], place, wd, pref);
    if (s != null) { put(S, a, s, s + len, { ...sp, text: textA }, place, tag, b.id); put(S, b, s, s + len, { ...sp, text: textB }, place, tag, a.id); return { s, e: s + len, place }; }
  }
  return null;
}
export function put(S, n, s, e, sp, place, tag, withId) {
  const act = sp.act === 'amb' ? undefined : withId ? `${sp.act === 'date' ? 'on a date' : sp.act} with ${sp.text || 'a friend'}` : sp.act;
  const extra = { amb: tag, ...(act ? { act } : {}), ...(withId ? { with: withId } : {}) };
  if (!withId && sp.text && ['home', 'errand', 'shop', 'visit'].includes(sp.kind)) extra.text = sp.text;
  S.replan(n, s, e, sp.kind, place, extra);
}
// could this session fit around today's shift at all? (decided at midnight, before the plan is made)
export function feasible(sp, shift) {
  if (!shift || !sp.win) return true; const a = shift[0] - 1.3, b = shift[1] + 0.9, need = sp.minLen || sp.len;
  return [sp.win, sp.alt, sp.altHome ? [19, 22.5] : null].filter(Boolean).some(([w0, w1]) => Math.max(0, Math.min(w1, a) - w0) >= need || Math.max(0, w1 - Math.max(w0, b)) >= need);
}
// "cut down on the drinking": tonight's pub (free time or the after-work pint) turned down, if their resolve holds.
// Returns 'none' (no pub planned), 'held' (stayed in), 'slipped' (went anyway).
export function dryEvening(S, n, will, r) {
  const h = S.hour(); const pubs = (n.plan || []).filter((b) => b.kind === 'pub' && b.e > h + 0.3 && (!b.act || b.act === 'after work') && !b.nudged && !b.amb);
  if (!pubs.length) return 'none';
  if (r() > 0.25 + will * 0.75) return 'slipped';
  for (const b of pubs) { const s = Math.max(b.s, h + 0.05); S.replan(n, s, b.e, 'home', n.home, { amb: 'dry', text: 'staying in: no pub tonight' }); }
  return 'held';
}
