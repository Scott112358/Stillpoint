// The Merrowby Diary (ctx.diary): what happened in town, set down at the end of every game day.
// Records notable happenings from real bus events (diary-events.js), scores them for interest, and when the day
// turns writes an entry: a headline and short paragraphs in a warm, wry local voice. The offline writer
// (diary-write.js) is genuinely readable on its own; with a brain online one 'think' call per day rewrites it from the
// same numbered facts and is thrown away unless it checks out (no invented names or figures). Facts first.
// Self-contained: initialised from activities/index.js (not from town/index.js), saved inside the activities save.
import { wireEvents } from './diary-events.js';
import { compose, askAI, slim } from './diary-write.js';
import { scrub } from './diary-words.js';

const KEEP_DAYS = 60;

export function makeDiary(ctx, A) {
  const S = { entries: {}, items: [], seq: 0, wx: {}, last: Math.max(0, (ctx.time?.day || 1) - 1), plans: {} };
  const bus = ctx.bus;
  const listeners = new Set();
  const D = { S, ready: false, writing: new Set(), stats: { written: 0, ai: 0, aiRejected: 0, items: 0 } };

  D.npcName = (id) => ctx.npcs?.get?.(id)?.name || null;
  D.firstName = (id) => ctx.npcs?.get?.(id)?.first || (D.npcName(id) || '').split(' ')[0] || null;
  D.placeName = (id) => {
    if (!id) return 'town';
    const t = ctx.econ?.shops?.[id]?.title; if (t) return t;
    try { return ctx.npcs?.placeName?.(id) || id; } catch { return id; }
  };
  D.where = (at) => (at && Number.isFinite(at.x) ? A.placeName(at) : 'town');
  D.onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  const changed = (what, x) => { for (const f of listeners) { try { f(what, x); } catch {} } bus.emit('diary:changed', { what, ...x }); };

  // ── recording ──
  // spec: { kind, text, head?, w, npcs?, place?, at?, key?, tpl? }. A repeated `key` on the same day merges into the first item
  // (onMerge(old) updates its text/data), so ten shoppers who went without are one line, not ten.
  D.add = (spec, onMerge) => {
    if (!spec?.text) return null;
    spec.text = scrub(spec.text); if (spec.head) spec.head = scrub(spec.head);
    const day = ctx.time.day, t = ctx.time;
    if (spec.key) {
      const old = S.items.find((i) => i.day === day && i.key === spec.key);
      if (old) {
        old.count = (old.count || 1) + 1; old.w = Math.max(old.w, spec.w || 1) + 0.15;
        for (const n of spec.npcs || []) if (!old.npcs.includes(n)) old.npcs.push(n);
        if (onMerge) { onMerge(old); old.text = scrub(old.text); old.head = scrub(old.head); } changed('merge', { item: old }); return old;
      }
    }
    let w = spec.w ?? 1;
    for (const id of spec.npcs || []) { const n = ctx.npcs?.get?.(id); if (n && (n.metPlayer || (n.relationshipWithPlayer ?? 0) > 20)) { w += 0.5; break; } }
    const it = { id: ++S.seq, day, hour: +t.hour.toFixed(2), clock: t.clockString(), kind: spec.kind || 'misc', text: spec.text, head: spec.head || spec.text, w, npcs: [...new Set(spec.npcs || [])].filter(Boolean), place: spec.place || null, at: spec.at || null, key: spec.key || null, count: 1, data: spec.data || null };
    S.items.push(it); D.stats.items++;
    if (S.items.length > 500) { S.items.sort((a, b) => b.w - a.w || b.id - a.id); S.items.length = 400; S.items.sort((a, b) => a.id - b.id); }
    changed('add', { item: it }); return it;
  };
  D.itemsOf = (day) => S.items.filter((i) => i.day === day);
  D.noteWeather = (kind) => { const d = ctx.time.day; (S.wx[d] ||= []).push(kind); };
  D.weatherOf = (day) => { const a = S.wx[day] || []; const cur = ctx.world?.weather; const all = day === ctx.time.day && cur ? [...a, cur] : a; for (const k of ['storm', 'rain', 'fog']) if (all.includes(k)) return k; return 'clear'; };

  // ── writing ──
  D.liveEntry = (day = ctx.time.day) => compose(D, ctx, day, D.itemsOf(day), { live: true });
  D.writeDay = (day, { ai = true } = {}) => {
    const items = D.itemsOf(day), e = compose(D, ctx, day, items, {});
    S.entries[day] = e; D.stats.written++;
    S.items = S.items.filter((i) => i.day !== day || day === ctx.time.day); // today's raw items stay until the day turns
    for (const k of Object.keys(S.entries)) if (+k < day - KEEP_DAYS) delete S.entries[k];
    for (const k of Object.keys(S.wx)) if (+k < day - KEEP_DAYS) delete S.wx[k];
    if (day < ctx.time.day) S.last = Math.max(S.last, day);
    changed('written', { day, entry: e });
    if (ai) D.rewrite(day, items);
    return e;
  };
  D.rewrite = async (day, items) => {
    if (D.writing.has(day) || !ctx.brain?.online) return null;
    D.writing.add(day);
    try {
      const out = await askAI(D, ctx, day, items.length ? items : S.entries[day]?.items || []);
      if (out) { S.entries[day] = { ...S.entries[day], ...out, ai: true }; D.stats.ai++; changed('written', { day, entry: S.entries[day], ai: true }); } else if (out === false) D.stats.aiRejected++;
      return out;
    } catch (e) { console.warn('[diary] ai', e); return null; } finally { D.writing.delete(day); }
  };
  // test/debug: write an entry now (default: today so far, kept as a provisional entry until the day really turns)
  D.writeNow = (day = ctx.time.day, opts = {}) => D.writeDay(day, opts);
  bus.on('time:day', () => {
    const now = ctx.time.day;
    for (let d = S.last + 1; d < now; d++) { try { D.writeDay(d); } catch (e) { console.warn('[diary] write', e); S.last = d; } }
  });

  // ── reading ──
  D.entry = (day) => S.entries[day] || null;
  D.days = () => Object.keys(S.entries).map(Number).sort((a, b) => b - a);
  D.list = () => D.days().map((d) => { const e = S.entries[d]; return { day: d, weekday: e.weekday, weather: e.weather, headline: e.headline, paras: e.paras.length, items: e.items.length, ai: !!e.ai }; });
  // yesterday's (or, early on, today's) most interesting items, as newspaper-ready lines (activities/news.js)
  D.gazette = () => {
    const y = S.entries[ctx.time.day - 1] || S.entries[D.days()[0]];
    const src = y ? y.items : D.itemsOf(ctx.time.day).map(slim);
    return [...src].sort((a, b) => b.w - a.w).map((i) => ({ head: i.head, text: i.text, kind: i.kind, w: i.w, npcs: i.npcs, at: i.at, day: y ? y.day : ctx.time.day }));
  };

  // ── people ──
  D.known = (id) => { const n = ctx.npcs?.get?.(id); if (!n) return false; if (n.metPlayer || (n.relationshipWithPlayer ?? 0) >= 12) return true; try { return !!(ctx.phones?.contacts?.('player') || []).find((c) => c.id === id); } catch { return false; } };
  // set the HUD waypoint on a person (if the player knows them) or on a place the item happened at
  D.jumpTo = (id, item) => {
    const n = ctx.npcs?.get?.(id), say = (m) => A.say(m, 3.5, 'info');
    if (n && D.known(id)) {
      if (!ctx.ui?.setWaypoint) return false;
      ctx.ui.setWaypoint({ x: n.position.x, z: n.position.z, name: n.first, id: `diary:${id}` }); ctx.audio?.play('click'); say(`Marked ${n.first} on your map.`); return true;
    }
    if (item?.at && ctx.ui?.setWaypoint) { ctx.ui.setWaypoint({ x: item.at.x, z: item.at.z, name: item.place || 'Where it happened', id: `diary:at` }); say('Marked where it happened.'); return true; }
    say(n ? `You don’t know where to find ${n.first} yet.` : 'No one to find.'); return false;
  };

  // ── saving: rides inside the activities save (ctx.activities.serialize/load) ──
  D.serialize = () => ({ v: 1, last: S.last, seq: S.seq, entries: S.entries, wx: S.wx, items: S.items.filter((i) => i.day >= ctx.time.day - 1).map((i) => ({ ...i })) });
  D.load = (d) => {
    if (!d || d.v !== 1) return;
    S.entries = d.entries || {}; S.wx = d.wx || {}; S.seq = d.seq || 0; S.last = d.last ?? Math.max(0, ctx.time.day - 1); S.items = Array.isArray(d.items) ? d.items : [];
    changed('load', {});
  };

  wireEvents(D, ctx, A);
  D.ready = true;
  return D;
}
