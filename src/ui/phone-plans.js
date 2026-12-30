// The phone's Plans app: the meet-ups you've agreed (who, where, when, where they've got to, how it was agreed), with
// Show on map, Text them, Running late (a real text: they wait 15 minutes longer and answer), Cancel (a real text and
// the usual cost of calling it off), Wait until (skip ahead to ten minutes before). Past: met, stood up, cancelled.
// Reads ctx.phones.plans.view()/history(n) (HUD builder) when present, else builds the same rows from plans.recs.
import { esc, face, clockOf, whenText, DAY } from './phone-kit.js';

const OPEN = new Set(['agreed', 'travel', 'waiting', 'met']);
export const LATE_TEXT = 'Running a bit late, sorry! Won\'t be long.';
export const CANCEL_TEXT = 'Sorry, I can\'t make it after all.';
const VIA = { text: 'by text', call: 'on the phone', face: 'face to face', phonebox: 'from the phone box', debug: '' };
const DAYNAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// the open plans, soonest first: { id, npcId, name, first, state, kind, placeId, placeName, x, z, code, at, atClock, dayLabel, etaMin, npcPos, via }
export function planView(ctx) {
  const pl = ctx.phones?.plans; if (!pl) return [];
  if (typeof pl.view === 'function') { try { const v = pl.view(); if (Array.isArray(v)) return v; } catch (e) { console.warn('[phone] plans.view', e); } }
  const now = ctx.time.worldSeconds, today = Math.floor(now / DAY), wd0 = DAYNAMES.indexOf(ctx.time.weekday);
  return (pl.recs || []).filter((r) => OPEN.has(r.state)).map((r) => {
    const n = ctx.npcs?.get?.(r.npc), d = Math.floor(r.at / DAY);
    let etaMin = null; if (r.state === 'travel' && n && pl.estimate) { try { etaMin = Math.max(1, Math.round(pl.estimate(n, r.place).game / 60)); } catch {} }
    return { id: r.id, npcId: r.npc, name: r.name, first: n?.first || r.name.split(' ')[0], state: r.state, kind: r.kind, placeId: r.place.id, placeName: r.place.name, x: r.place.x, z: r.place.z, code: r.place.code || null, at: r.at, atClock: clockOf(r.at),
      dayLabel: d === today ? 'today' : d === today + 1 ? 'tomorrow' : wd0 >= 0 ? DAYNAMES[(wd0 + d - today) % 7] : `day ${d + 1}`, etaMin, npcPos: n ? { x: n.position.x, z: n.position.z } : null, via: r.via };
  }).sort((a, b) => a.at - b.at);
}
// finished plans, newest first: { id, first, name, placeName, result, at, atClock, dayLabel }
export function planHistory(ctx, k = 8) {
  const pl = ctx.phones?.plans; if (!pl) return [];
  if (typeof pl.history === 'function') { try { const h = pl.history(k); if (Array.isArray(h)) return h.slice().sort((a, b) => (b.at ?? 0) - (a.at ?? 0)); } catch {} }
  const arr = Array.isArray(pl.past) ? pl.past : Array.isArray(pl.history) ? pl.history : [];
  return arr.slice(-k * 2).reverse().filter((r) => RESULT[r.result]).slice(0, k).map((r) => ({ id: r.id, npcId: r.npc, first: r.name.split(' ')[0], name: r.name, placeName: r.place?.name || '', result: r.result, at: r.at, atClock: clockOf(r.at), dayLabel: whenText(ctx, r.at).split(' ')[0] }));
}
const RESULT = { met: ['Met up', 'ok'], stoodup: ['You stood them up', 'bad'], stoodUp: ['You stood them up', 'bad'], cancelled: ['They cancelled', 'meh'], npcFailed: ['They never made it', 'meh'], playerCancelled: ['You cancelled', 'meh'] };
const raw = (ctx, id) => (ctx.phones?.plans?.recs || []).find((r) => r.id === id) || null;
export const waitingCount = (ctx) => planView(ctx).filter((p) => p.state === 'waiting').length;

export function createPlansApp(ctx, api, K) {
  const chat = api.chat, pl = () => api.plans;
  const armed = new Map(); // plan id → real ms until which "Cancel" asks "Sure?"
  const openFor = (npcId) => planView(ctx).find((p) => p.npcId === npcId && p.state !== 'met') || null;
  // "Running late": a real text through the normal send path, with the patience they give you extended
  function late(npcId, text = LATE_TEXT, typed = false) {
    const p = openFor(npcId), r = p && raw(ctx, p.id), n = ctx.npcs?.get?.(npcId); if (!n) return false;
    const line = r ? pl()?.life?.runningLate?.(r, n) : null;
    if (!typed) chat?.send(npcId, text, line ? { hint: { kind: 'late', line } } : {});
    else if (line) { const j = chat?.jobs?.get(npcId); if (j && j.state === 'unread') j.hint = { kind: 'late', line }; }
    K.stats.late = (K.stats.late || 0) + 1;
    if (!typed) ctx.ui?.toast?.(`Told ${n.first} you're running late.`, { icon: '✉', label: 'Plans', secs: 3 });
    return !!r;
  }
  // you typed it yourself ("running late", "be a bit late"): the same effect as the button
  // first person only: not "don't be late", "are you running late?" or "I'm not running late"
  const LATE_RX = /\b((i'?m|im|i am|we'?re|we are) (just |still )?running|(i'?ll|i will|we'?ll|i might|i may|i could|i'?m (gonna|going to)|gonna|going to) be) (a bit |a little |slightly |a few (minutes|mins) |quite |very |really )*late\b|^\s*(just |still |am )?running (a bit |a little |slightly |a few (minutes|mins) )*late\b/i;
  const NOT_LATE = /\?|\b(don'?t|do not|not|never|won'?t|wouldn'?t|you'?re|you are|you'?ll|are you|were you)\b[^.!]*\blate\b/i;
  function typedLate(npcId, text) { if (LATE_RX.test(text) && !NOT_LATE.test(text) && openFor(npcId)) late(npcId, text, true); }
  function cancel(npcId) {
    const n = ctx.npcs?.get?.(npcId); if (!n) return false;
    const k = pl()?.cancelByPlayer?.(npcId, 'text') || 0;
    chat?.send(npcId, CANCEL_TEXT); K.stats.cancelled = (K.stats.cancelled || 0) + 1;
    ctx.ui?.toast?.(`Called it off with ${n.first}.`, { icon: '✉', label: 'Plans', secs: 3 });
    return k > 0;
  }
  function stateText(p, r) {
    const now = ctx.time.worldSeconds;
    if (p.state === 'travel') return [`On the way${p.etaMin ? ` · ~${p.etaMin} min` : ''}`, 'go'];
    if (p.state === 'waiting') { const m = r?.arrivedAt ? Math.max(0, Math.round((now - r.arrivedAt) / 60)) : null; return [`Waiting for you${m != null ? ` · ${m} min` : ''}`, 'wait']; }
    if (p.state === 'met') return ['Together', 'met'];
    if (r?.leaveAt && r.leaveAt - now < 3600 && r.leaveAt > now) return [`Leaves ${clockOf(r.leaveAt)}`, 'soon'];
    return ['Agreed', 'ok'];
  }
  function card(p) {
    const n = ctx.npcs?.get?.(p.npcId), r = raw(ctx, p.id), [st, cls] = stateText(p, r), now = ctx.time.worldSeconds;
    const where = p.kind === 'wait' ? `Waiting ${p.placeName}` : p.placeName;
    const via = VIA[p.via] ?? ''; const sure = (armed.get(p.id) || 0) > performance.now();
    const canWait = (ctx.ui?.waitUntil || ctx.ui?.openWait) && p.state === 'agreed' && p.at - now > 900;
    const extra = r?.lateWarned ? `<div class="pl-note">You said you're running late${r.lateExtra ? ` · they'll wait ${r.lateExtra} min longer` : ''}</div>` : '';
    return `<div class="pl-card ${cls}" data-plan="${esc(p.id)}"><div class="pl-top">${face(n || { id: p.npcId, name: p.name }, 34)}<div class="tx"><b>${esc(p.name)}</b><span>${esc(where)}${p.code ? ` <em>${esc(p.code)}</em>` : ''}</span></div><span class="pl-st ${cls}">${esc(st)}</span></div>
      <div class="pl-when"><b>${esc(p.kind === 'wait' ? 'now' : `${p.dayLabel} ${p.atClock}`)}</b>${via ? ` · agreed ${esc(via)}` : ''}</div>${extra}
      <div class="pl-btns"><button data-pa="map" data-pid="${esc(p.id)}">Map</button><button data-pa="text" data-pid="${esc(p.id)}">Text</button>${p.state !== 'met' ? `<button data-pa="late" data-pid="${esc(p.id)}">Late</button><button data-pa="cancel" data-pid="${esc(p.id)}" class="${sure ? 'sure' : ''}">${sure ? 'Sure?' : 'Cancel'}</button>` : ''}${canWait ? `<button data-pa="wait" data-pid="${esc(p.id)}">Wait</button>` : ''}</div></div>`;
  }
  function render() {
    const open = planView(ctx), past = planHistory(ctx, 14).filter((h) => RESULT[h.result]).slice(0, 6);
    K.view.innerHTML = K.bar('Plans') + `<div class="ph-list ph-plans">${open.map(card).join('') || '<div class="ph-empty">No plans. Text someone “meet me at the pub at 7?” and it goes in here.</div>'}
      ${past.length ? `<div class="pl-h">Past</div>${past.map((h) => { const [w, c] = RESULT[h.result] || [h.result, 'meh']; return `<div class="pl-past ${c}"><b>${esc(h.first || h.name)}</b><span>${esc(h.placeName)} · ${esc(h.dayLabel === 'today' ? '' : `${h.dayLabel} `)}${esc(h.atClock)}</span><em>${esc(w)}</em></div>`; }).join('')}` : ''}</div>`;
    K.S.sig = open.map((p) => p.id + p.state + (p.etaMin || '')).join('|');
  }
  function click(d) {
    if (!d.pa) return false;
    const p = planView(ctx).find((x) => x.id === d.pid); if (!p) { render(); return true; }
    if (d.pa === 'map') { ctx.ui?.setWaypoint?.({ x: p.x, z: p.z, name: `${p.first} · ${p.placeName.replace(/^(in|outside|on) /, '')}`, id: p.id }); K.close(); ctx.ui?.openPanel?.('map'); }
    else if (d.pa === 'text') K.openThread(p.npcId);
    else if (d.pa === 'late') { late(p.npcId); render(); }
    else if (d.pa === 'cancel') { if ((armed.get(p.id) || 0) > performance.now()) { armed.delete(p.id); cancel(p.npcId); } else armed.set(p.id, performance.now() + 3000); render(); }
    else if (d.pa === 'wait') { const until = p.at - 600, reason = `Meeting ${p.first} at ${p.atClock}`; K.close(); if (ctx.ui?.waitUntil) ctx.ui.waitUntil(until, { reason }); else ctx.ui?.openWait?.({ until, reason }); }
    return true;
  }
  return { render, click, late, typedLate, cancel, openFor, view: () => planView(ctx), history: (k) => planHistory(ctx, k) };
}
