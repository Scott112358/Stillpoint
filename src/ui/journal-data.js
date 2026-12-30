import { villageText } from '../core/village-name.js';
// The save and download boundaries share a whitelist. Never serialise a game
// event, actor, memory, or transcript. Bound legacy input before indexing it.
export const NOTE_LIMIT = 1000;
const clean = (s, length = 180) => typeof s === 'string' ? s.slice(0, length)
  .replace(/[\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, '').replace(/\s+/gu, ' ').trim()
  .replace(/\b(?:sk-[\w-]{10,}|Bearer\s+\S+|(?:api[_ -]?key|password|token)\s*[:=]\s*\S+)/gi, '[redacted]') : '';
const positive = n => Number.isSafeInteger(n) && n > 0;
export function entry(raw, village = false) {
  if (!raw || typeof raw.text !== 'string') return null;
  const text = clean(raw.text, 4096);
  if (!text) return null;
  const row = {
    day: positive(raw.day) ? raw.day : null,
    clock: typeof raw.clock === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw.clock) ? raw.clock : null,
    kind: clean(raw.kind, 64) || 'note', text,
  };
  if (!village) row.paused = raw.paused === true;
  if (!village && raw.starred === true) row.starred = true;
  for (const key of village ? ['id','eventId','source','reason','selection','origin','place'] : ['place']) {
    const value = clean(raw[key], key === 'reason' ? 800 : 256);
    if (value) row[key] = value;
  }
  for (const key of village ? ['people','peopleIds','related'] : ['people']) {
    if (Array.isArray(raw[key])) row[key] = raw[key].slice(0, 64).map(value => clean(value)).filter(Boolean);
  }
  if (village) for (const key of ['evidenceCount','observedDay']) if (positive(raw[key])) row[key] = raw[key];
  if (village) for (const key of ['directCount','otherCount']) if (raw[key] === 0 || positive(raw[key])) row[key] = raw[key];
  return row;
}

export function playerNotes(ctx, ui, changed) {
  const notes = ui.notes = [];
  let discarded = 0;
  function record(text, kind = 'note', extra = {}, distinct = false) {
    const {time} = ctx;
    const note = entry({text, kind, day:time.day, clock:time.clockString(), paused:time.paused, ...extra});
    if (!note) return;
    const last = notes.at(-1);
    if (!distinct && last && ['text','kind','day','clock','paused'].every(key => last[key] === note[key])) return;
    notes.push(note);
    if (notes.length > NOTE_LIMIT) { notes.shift(); discarded++; }
    changed();
  }
  ui.addNote = (text, kind) => record(text, kind);
  const on = (event, fn) => ctx.bus.on(event, data => {
    if (ui.gameStarted && !ctx.catchingUp) fn(data || {});
  });
  on('npc:dialogueEnd', ({npc, transcript}) => {
    if (!npc?.name || !transcript?.length) return;
    const place = npc.inside && npc.at && villageText(ctx.layout?.place?.(npc.at)?.name);
    record('Spoke with ' + npc.name + (place ? ' at ' + place : '') + '.', 'conversation', {people:[npc.name], place});
  });
  function purchase({id, price, placeId, comp}) {
    if (!id || !Number.isFinite(price)) return;
    const item = ctx.player?.inventory?.get?.(id)?.name || ctx.econ?.goods?.[id]?.name || String(id).replace(/_/g,' ');
    const place = villageText(ctx.econ?.shops?.[placeId]?.title || ctx.layout?.place?.(placeId)?.name);
    record(item[0].toUpperCase() + item.slice(1) + (place ? ' at ' + place : '') + (comp ? ', on the house.' : ' for £' + price.toFixed(2) + '.'),
      'shopping', {place}, true);
  }
  on('shop:bought', purchase);
  on('shop:tookPaused', purchase);
  on('player:eat', ({item}) => {
    if (!item?.name) return;
    const food = item.name[0].toLowerCase() + item.name.slice(1);
    const article = /^(?:a |an |the |water$)/i.test(food) ? '' : /^[aeiou]/i.test(food) ? 'an ' : 'a ';
    record('Had ' + article + food + '.', 'food & drink', {}, true);
  });
  on('player:rested', ({sleep, hours}) => {
    if (!(Number.isFinite(hours) && hours > 0)) return;
    const mins = Math.max(1, Math.round(hours * 60)), h = Math.floor(mins / 60), m = mins % 60;
    const duration = [h && h + (h === 1 ? ' hour' : ' hours'), m && m + (m === 1 ? ' minute' : ' minutes')].filter(Boolean).join(' ');
    record((sleep ? 'Slept' : 'Rested') + ' for ' + duration + '.', 'rest');
  });
  function load(s) {
    const rows = Array.isArray(s?.notes) ? s.notes : [];
    discarded = (positive(s?.notesDiscarded) ? s.notesDiscarded : 0) + Math.max(0, rows.length - NOTE_LIMIT);
    const restored = rows.slice(-NOTE_LIMIT).map(row => entry(row)).filter(Boolean);
    notes.splice(0, notes.length, ...restored);
    changed();
  }
  ctx.bus.on('game:start', data => { if (!data?.continued) load(); });
  return {
    load, save: () => ({notes:notes.map(row => entry(row)).filter(Boolean), notesDiscarded:discarded}),
    meta: () => ({limit:NOTE_LIMIT, discarded}),
  };
}

const fold = s => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export function selectRows(rows, {search = '', kind, person, from, to, order, starred}) {
  const terms = fold(search).split(/\s+/).filter(Boolean);
  const result = rows.filter(r => {
    if (starred && !r.starred) return false;
    if ((kind && r.kind !== kind) || (person && !r.people?.includes(person))) return false;
    if ((from && (!r.day || r.day < +from)) || (to && (!r.day || r.day > +to))) return false;
    if (!terms.length) return true;
    const haystack = fold([r.text, r.kind, r.place, r.people?.join(' '), r.source, r.reason,
      r.selection, r.origin, r.clock, r.day && 'Day ' + r.day, r.paused ? 'stillness' : ''].join(' '));
    return terms.every(term => haystack.includes(term));
  });
  // Daily reviews have no exact clock time. Keep them after timed events in
  // either direction and use insertion order to resolve equal timestamps.
  const direction = order === 'oldest' ? 1 : -1;
  if (direction < 0) result.reverse();
  return result.sort((a,b) => direction * ((a.day || 0) - (b.day || 0))
    || Number(!a.clock) - Number(!b.clock)
    || direction * (a.clock || '').localeCompare(b.clock || ''));
}

export function journalMeta(meta) {
  const out = {};
  for (const key of ['version','limit','retained','discarded','dropped','reviewedThrough','firstDay','lastDay',
    'dailyLimit','kindLimit','accountLimit','omitted']) {
    if (meta?.[key] === null || positive(meta?.[key]) || meta?.[key] === 0) out[key] = meta[key];
  }
  if (typeof meta?.selection === 'string') out.selection = clean(meta.selection, 1000);
  return out;
}

// Only follow explicit links from the simulation. Matching names or subject
// text cannot establish a relationship between two stories.
export function relatedRows(rows, current) {
  if (!current.id) return [];
  return rows.filter(r => r.id && r.id !== current.id &&
    (current.related?.includes(r.id) || r.related?.includes(current.id)));
}

export function output(scope, rows, rawMeta, day, format, filters = {}, total = rows.length) {
  const meta = journalMeta(rawMeta);
  const village = scope === 'village';
  const entries = rows.map(row => entry(row, village)).filter(Boolean);
  const title = village ? 'Village chronicle' : 'My notes';
  const selection = 'All matches across pages, in the selected order';
  const view = { order: filters.order === 'oldest' ? 'oldest' : 'newest',
    fromDay: +filters.from || null, toDay: +filters.to || null, starredOnly: !!filters.starred,
    kind: clean(filters.kind) || null, person: clean(filters.person) || null,
    textSearchApplied: !!filters.search?.trim() }; // Never copy arbitrary search strings.
  if (format === 'json') return JSON.stringify({
    schema:'stillpoint.journal.v1', scope, asOfDay:day, selection, view, count:entries.length,
    retained:total, partial:entries.length !== total, meta, entries,
  }, null, 2);
  const lines = ['Stillpoint · ' + title, 'Day ' + day + ' · ' + entries.length + ' entries', selection];
  if (meta.selection) lines.push(meta.selection);
  if (meta.limit) lines.push('Retention · ' + meta.limit + ' entries · ' + (meta.dropped || meta.discarded || 0) + ' older entries omitted');
  for (const r of entries) {
    lines.push('', [r.day ? 'Day ' + r.day : 'Undated', r.clock, r.kind, r.paused && 'In the stillness', r.starred && 'Starred', r.id].filter(Boolean).join(' · '), r.text);
    if (r.people?.length) lines.push('People · ' + r.people.join(', '));
    if (r.place) lines.push('Place · ' + r.place);
    if (r.reason) lines.push('Why recorded · ' + r.reason);
    const evidence = [r.source, r.selection, r.origin, r.evidenceCount && 'Evidence count ' + r.evidenceCount,
      r.directCount != null && 'Direct ' + r.directCount, r.otherCount != null && 'Other ' + r.otherCount,
      r.observedDay && 'Observed day ' + r.observedDay, r.eventId].filter(Boolean);
    if (evidence.length) lines.push(evidence.join(' · '));
    if (r.related?.length) lines.push('Related · ' + r.related.join(', '));
  }
  return lines.join('\n') + '\n';
}
