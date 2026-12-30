// One townsperson's memory file: fixed persona, mutable facts, memories (+ gists of older ones), meta.
// The file on disk is pretty-printed JSON (indent 1, as the server writes it). Every memory, gist,
// fact and relationship is ONE line, so the line count is exact arithmetic and the file stays readable:
//   "D3 14:20 | high | rescue +0.9 | The stranger in the red coat pulled me back from the bus. | about player,nell | sid s3"
import { accountLines, clearAccounts, decodeAccounts, encodeAccounts } from './accounts.js';
export const CAP = 500, HIGH_WATER = 470, TARGET = 400, MAX_RELS = 40;
// how much a kind of memory matters (gossip choice, compaction order, fame)
export const KIND_SAL = { rescue: 1, crime: 0.8, accident: 0.75, health: 0.7, news: 0.6, argument: 0.55, kindness: 0.5, uncanny: 0.45, gift: 0.45, talk: 0.4, event: 0.35, comp: 0.35,
  text: 0.25, shop: 0.2, career: 0.55, money: 0.5, hospital: 0.7, family: 0.3, emergency: 0.6, witness: 0.4, player: 0.4, phone: 0.2, favour: 0.35, life: 0.2, town: 0.2, library_press: 0.3, library_published: 0.5, library_read: 0.2, library_fame: 0.4, rumour: 0.5, fixation: 0.45, seen: 0.1, work: 0.08, chat: 0.08, routine: 0.05, gist: 0.3, other: 0.25 };
const PERSONA_KEYS = ['summary', 'social', 'temperament', 'outlook', 'values', 'traits', 'speech', 'want', 'worry', 'secret', 'backstory'];
const FACT_ORDER = ['job', 'workplace', 'home', 'household', 'routine', 'hobbies', 'beliefs', 'health'];
const clean = (s, n = 160) => String(s ?? '').replace(/\s*\|\s*/g, ' / ').replace(/\s+/g, ' ').trim().slice(0, n);
const norm = (s) => String(s).toLowerCase().replace(/[^a-z ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
export const stamp = (day, t) => { const m = Math.floor(((t % 86400) + 86400) % 86400 / 60); return `D${day} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const unstamp = (s) => { const m = /^D(\d+) (\d\d):(\d\d)$/.exec(s || ''); if (!m) return null; const day = +m[1]; return { day, t: (day - 1) * 86400 + (+m[2]) * 3600 + (+m[3]) * 60 }; };
export function salience(m) { return Math.min(1, (KIND_SAL[m.kind] ?? 0.25) * (m.priority === 'high' ? 1 : 0.6) + Math.abs(m.valence || 0) * 0.15); }
export function memKey(m) { return m.key || (m.sid ? `sid:${m.sid}` : `${m.kind}:${(m.about || []).join(',')}:${norm(m.text)}`); }

export class MindFile {
  constructor(id, name) {
    clearAccounts(this);
    this.id = id; this.name = name; this.age = null; this.persona = {}; this.facts = {}; this.factSrc = {};
    this.mems = []; this.gists = []; this.heard = new Set(); this.approached = new Set(); this.compactions = 0; this.dirty = true; this.updated = '';
  }
  // ── memories ──
  has(key) { return this.mems.some((m) => memKey(m) === key) || (key.startsWith('sid:') && this.heard.has(key.slice(4))); }
  find(key) { return this.mems.find((m) => memKey(m) === key) || null; }
  add(m) { // m already normalised; returns { mem, merged }
    const key = memKey(m), old = this.find(key);
    if (old) {
      old.n = (old.n || 1) + 1; old.lastDay = m.day; old.lastT = m.t;
      if (m.priority === 'high') old.priority = 'high';
      if (m.key) old.text = m.text; // keyed memories (chats, shifts) keep the latest wording
      old.valence = +((old.valence * 0.7 + m.valence * 0.3).toFixed(2));
      this.mems.splice(this.mems.indexOf(old), 1); this.mems.push(old); this.dirty = true;
      return { mem: old, merged: true };
    }
    this.mems.push(m); if (m.sid) this.heard.add(m.sid); this.dirty = true;
    return { mem: m, merged: false };
  }
  // ── size ──
  relCount(rels) { return Math.min(MAX_RELS, rels ? Object.keys(rels).length : 0); }
  lineCount(nRels) { // exact for toDisk() with JSON.stringify(obj, null, 1)
    const pk = PERSONA_KEYS.filter((k) => this.persona[k] != null).length;
    const fk = Object.keys(this.facts).filter((k) => k !== 'relationships' && this.facts[k] != null).length;
    const arr = (n) => (n ? n + 2 : 1), obj = (n) => (n ? n + 2 : 1);
    return 2 + 4 /* id name age updated */ + obj(pk) + (2 + fk + obj(nRels)) + arr(this.gists.length) + arr(this.mems.length) + obj(5) + accountLines(this);
  }
}

// ── normalising a memory coming in through the API ──
export function normalise(m, now) {
  const text = clean(m.text, 170); if (!text) return null;
  const about = (Array.isArray(m.about) ? m.about : m.about ? [m.about] : []).filter(Boolean).map(String).slice(0, 5);
  const out = { t: Number.isFinite(m.t) ? m.t : now.t, day: Number.isFinite(m.day) ? m.day : now.day, text, priority: m.priority === 'high' ? 'high' : 'low',
    kind: clean(m.kind || 'other', 24).replace(/\s/g, '_'), about, valence: Math.max(-1, Math.min(1, +m.valence || 0)), source: clean(m.source || 'self', 40) };
  if (m.heardFrom?.length) out.heardFrom = (Array.isArray(m.heardFrom) ? m.heardFrom : [m.heardFrom]).map(String).slice(0, 8);
  if (m.orig) out.orig = clean(m.orig, 170); if (m.drift) out.drift = clean(m.drift, 40).replace(/\s/g, ''); if (Number.isFinite(m.hops)) out.hops = m.hops;
  if (m.sid) out.sid = String(m.sid); if (m.tell) out.tell = clean(m.tell, 150); if (m.key) out.key = clean(m.key, 60).replace(/\s/g, '_');
  return out;
}

// ── recall: most relevant first ──
export function recall(file, { about, kind, n = 5, minPriority, gists = false, now } = {}) {
  const ab = about ? (Array.isArray(about) ? about : [about]) : null, ks = kind ? (Array.isArray(kind) ? kind : [kind]) : null;
  const pool = gists ? [...file.gists, ...file.mems] : file.mems; const T = now ?? (pool.length ? pool[pool.length - 1].t : 0);
  const out = [];
  for (const m of pool) {
    if (ks && !ks.includes(m.kind)) continue;
    if (ab && !(m.about || []).some((a) => ab.includes(a))) continue;
    if (minPriority === 'high' && m.priority !== 'high') continue;
    const age = Math.max(0, T - (m.lastT ?? m.t)) / 86400;
    out.push([m, (m.priority === 'high' ? 1.2 : 0.4) + salience(m) + Math.exp(-age / 1.5) + Math.min(0.4, (m.n || 1) * 0.05) + ((m.kind === 'rumour' || m.kind === 'fixation') && !/debunked|resolved/.test(m.drift || '') ? 0.6 : 0), m]); // a live rumour or fixation is on their mind
  }
  out.sort((a, b) => b[1] - a[1]);
  return out.slice(0, n).map((x) => x[0]);
}

// ── compaction: low-priority old memories → a few gist lines; high ones last much longer ──
// names(id) → a first name for gist text. Returns a report, or null if nothing needed doing.
export function compact(file, nRels, today, names, { force = false, weights } = {}) {
  const before = file.lineCount(nRels); if (!force && before <= HIGH_WATER) return null;
  let removed = 0; const made = [], highGists = [];
  const leastFirst=(a,b)=>((weights?.get(a)||0)-(weights?.get(b)||0)) || (a.lastT??a.t)-(b.lastT??b.t);
  const over = () => file.lineCount(nRels) > TARGET;
  // 1) the oldest low memories (a day old or more first), just enough of them, grouped by kind into gists
  for (let pass = 0; pass < 2 && over(); pass++) {
    const minAge = pass === 0 ? 1 : 0;
    const lows = file.mems.filter((m) => m.priority === 'low' && today - (m.lastDay ?? m.day) >= minAge).sort(leastFirst);
    const need = file.lineCount(nRels) - TARGET + 8; if (lows.length < 2) continue;
    const take = lows.slice(0, Math.min(lows.length, need + 6));
    const groups = new Map(); for (const m of take) { const g = groupOf(m); (groups.get(g) || groups.set(g, []).get(g)).push(m); }
    const misc = [];
    for (const [g, ms] of groups) {
      if (ms.length < 3) { misc.push(...ms); continue; }
      const gist = gistOf(g, ms, names, 'low'); file.gists.push(gist); made.push(gist);
      for (const m of ms) file.mems.splice(file.mems.indexOf(m), 1); removed += ms.length;
    }
    if (misc.length >= 2) { const gist = gistOf('misc', misc, names, 'low'); file.gists.push(gist); made.push(gist); for (const m of misc) file.mems.splice(file.mems.indexOf(m), 1); removed += misc.length; }
  }
  // 2) high memories survive ~3 days, then the oldest are gisted together in sixes
  for (let minAge = 3; over() && minAge >= 0; minAge--) {
    const highs = file.mems.filter((m) => m.priority === 'high' && today - (m.lastDay ?? m.day) >= minAge).sort(leastFirst);
    for (let i = 0; i < highs.length && over(); i += 6) {
      const ms = highs.slice(i, i + 6); const gist = gistOf('big', ms, names, 'high'); file.gists.push(gist); made.push(gist); highGists.push({ gist, from: ms.map((m) => m.text) });
      for (const m of ms) file.mems.splice(file.mems.indexOf(m), 1); removed += ms.length;
    }
  }
  // 3) too many gists: fold the oldest pair together (low first)
  for (let guard = 0; guard < 400 && (over() || file.gists.length > 60); guard++) {
    file.gists.sort((a, b) => a.t - b.t);
    let i = file.gists.findIndex((g, k) => g.priority === 'low' && file.gists[k + 1]?.priority === 'low');
    if (i < 0) i = file.gists.length >= 2 ? 0 : -1; if (i < 0) break;
    const a = file.gists[i], b = file.gists[i + 1]; file.gists.splice(i, 2, foldGists(a, b));
  }
  file.gists.sort((a, b) => a.t - b.t); file.compactions++; file.dirty = true;
  return { before, after: file.lineCount(nRels), removed, gists: made.length, highGists };
}
function groupOf(m) { return m.kind === 'chat' ? 'chat' : m.kind === 'work' || m.kind === 'routine' ? 'routine' : m.kind === 'shop' ? 'shop' : m.kind === 'seen' ? 'seen' : m.kind === 'uncanny' ? 'uncanny' : 'misc'; }
const range = (ms) => { const d0 = Math.min(...ms.map((m) => m.day)), d1 = Math.max(...ms.map((m) => m.lastDay ?? m.day)); return d0 === d1 ? `D${d0}` : `D${d0}-D${d1}`; };
const lead = (s, n = 70) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s\S*$/, '')}…` : s).replace(/\.$/, '');
function topAbout(ms, k = 4) { const c = new Map(); for (const m of ms) for (const a of m.about || []) c.set(a, (c.get(a) || 0) + (m.n || 1)); return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([a]) => a); }
function gistOf(group, ms, names, priority) {
  const n = ms.reduce((s, m) => s + (m.n || 1), 0), who = topAbout(ms), nm = who.map(names).filter(Boolean);
  const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || 'people');
  let text;
  if (group === 'chat') text = `Chatted ${n} times, mostly with ${list(nm.slice(0, 3))}.`;
  else if (group === 'routine') text = `${n} ordinary days of the usual: ${lead(ms[ms.length - 1].text, 60)}.`;
  else if (group === 'shop') text = `Shops let me down ${n} times (${list([...new Set(ms.map((m) => lead(m.text, 40)))].slice(0, 2))}).`;
  else if (group === 'seen') text = `Noticed ${n} small things about town${nm.length ? `, ${list(nm.slice(0, 2))} among them` : ''}.`;
  else if (group === 'uncanny') text = `${n} moments that didn't add up: ${lead(ms[ms.length - 1].text, 70)}.`;
  else if (group === 'big') text = `Big things: ${ms.map((m) => lead(m.text, 55)).join('; ')}.`;
  else {
    const NOUN = { chat: ['chat', 'chats'], routine: ['ordinary day', 'ordinary days'], work: ['shift', 'shifts'], shop: ['shop let-down', 'shop let-downs'], seen: ['sighting', 'sightings'], uncanny: ['odd moment', 'odd moments'], argument: ['row', 'rows'], kindness: ['kindness', 'kindnesses'], news: ['bit of news', 'bits of news'], event: ['thing seen', 'things seen'], health: ['health worry', 'health worries'], accident: ['near thing', 'near things'], rescue: ['rescue', 'rescues'], crime: ['crime', 'crimes'], talk: ['talk', 'talks'], gift: ['gift', 'gifts'] };
    const c = new Map(); for (const m of ms) c.set(m.kind, (c.get(m.kind) || 0) + 1);
    const parts = [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, x]) => `${x} ${(NOUN[k] || ['other thing', 'other things'])[x > 1 ? 1 : 0]}`);
    const top = ms.reduce((b, m) => (Math.abs(m.valence) > Math.abs(b.valence) ? m : b), ms[0]);
    text = `${n} smaller things (${parts.join(', ')}). Stuck with me: ${lead(top.text, 80)}.`;
  }
  const v = ms.reduce((s, m) => s + (m.valence || 0), 0) / ms.length;
  const g = { t: ms[0].t, day: ms[0].day, lastDay: Math.max(...ms.map((m) => m.lastDay ?? m.day)), text: clean(`${range(ms)}: ${text}`, 230), priority, kind: 'gist', about: who, valence: +v.toFixed(2), source: 'self', n };
  return g;
}
function foldGists(a, b) {
  const pr = a.priority === 'high' || b.priority === 'high' ? 'high' : 'low';
  const d0 = Math.min(a.day, b.day), d1 = Math.max(a.lastDay ?? a.day, b.lastDay ?? b.day);
  const strip = (t) => t.replace(/^D\d+(-D\d+)?: /, '');
  return { t: Math.min(a.t, b.t), day: d0, lastDay: d1, text: clean(`D${d0}-D${d1}: ${lead(strip(a.text), 100)}; ${lead(strip(b.text), 100)}.`, 230), priority: pr, kind: 'gist',
    about: [...new Set([...(a.about || []), ...(b.about || [])])].slice(0, 5), valence: +(((a.valence || 0) + (b.valence || 0)) / 2).toFixed(2), source: 'self', n: (a.n || 1) + (b.n || 1) };
}

// ── disk encoding ──
const fmtV = (v) => `${v >= 0 ? '+' : ''}${(+v || 0).toFixed(2)}`; // two decimals: code compares valences to 0.15 / 0.3, so a reload must not round them
export function encodeMem(m) {
  const f = [stamp(m.day, m.t), m.priority, `${m.kind} ${fmtV(m.valence)}`, m.text];
  if (m.about?.length) f.push(`about ${m.about.join(',')}`);
  if (m.source && m.source !== 'self') f.push(`from ${clean(m.source, 40)}`);
  if (m.heardFrom?.length) f.push(`via ${m.heardFrom.join('>')}`);
  if (m.sid) f.push(`sid ${m.sid}`);
  if ((m.n || 1) > 1) f.push(`x${m.n} last ${stamp(m.lastDay ?? m.day, m.lastT ?? m.t)}`);
  if (m.key) f.push(`key ${m.key}`);
  if (m.orig) f.push(`orig ${m.orig}`);
  if (m.drift) f.push(`drift ${m.drift}`);
  if (m.tell) f.push(`tell ${m.tell}`);
  return f.join(' | ');
}
export function encodeGist(g) { return `${g.priority} | ${fmtV(g.valence)} | ${g.text}${g.about?.length ? ` | about ${g.about.join(',')}` : ''}${(g.n || 1) > 1 ? ` | x${g.n}` : ''}`; }
export function decodeMem(line) {
  const f = String(line).split(' | '); const ts = unstamp(f[0]); if (!ts || f.length < 4) return null;
  const [kind, v] = f[2].split(' ');
  const m = { t: ts.t, day: ts.day, text: f[3], priority: f[1] === 'high' ? 'high' : 'low', kind: kind || 'other', about: [], valence: +v || 0, source: 'self' };
  const via = f.slice(4).find((x) => x.startsWith('via ')); if (via) m.hops = via.slice(4).split('>').length;
  for (const x of f.slice(4)) {
    const sp = x.indexOf(' '), k = x.slice(0, sp), val = x.slice(sp + 1);
    if (k === 'about') m.about = val.split(',').filter(Boolean); else if (k === 'from') m.source = val; else if (k === 'via') m.heardFrom = val.split('>');
    else if (k === 'sid') m.sid = val; else if (k === 'key') m.key = val; else if (k === 'tell') m.tell = val;
    else if (k === 'orig') m.orig = val; else if (k === 'drift') m.drift = val;
    else if (/^x\d+$/.test(k)) { m.n = +k.slice(1); const l = unstamp(val.replace(/^last /, '')); if (l) { m.lastDay = l.day; m.lastT = l.t; } }
  }
  return m;
}
export function decodeGist(line) {
  const f = String(line).split(' | '); if (f.length < 3) return null;
  const text = f[2], d = /^D(\d+)(?:-D(\d+))?:/.exec(text); const day = d ? +d[1] : 1;
  const g = { t: (day - 1) * 86400, day, lastDay: d?.[2] ? +d[2] : day, text, priority: f[0] === 'high' ? 'high' : 'low', kind: 'gist', about: [], valence: +f[1] || 0, source: 'self', n: 1 };
  for (const x of f.slice(3)) { if (x.startsWith('about ')) g.about = x.slice(6).split(','); else if (/^x\d+$/.test(x)) g.n = +x.slice(1); }
  return g;
}
const factStr = (v) => (v == null ? null : typeof v === 'string' ? clean(v, 220) : Array.isArray(v) ? clean(v.join(', '), 220)
  : typeof v === 'object' ? clean(Object.entries(v).map(([k, x]) => `${k}: ${typeof x === 'number' ? +x.toFixed(2) : x}`).join(', '), 220) : String(v));
// rels: {id: {label, closeness, name}} already sorted strongest first
export function toDisk(file, rels, nowStamp) {
  const persona = {}; for (const k of PERSONA_KEYS) if (file.persona[k] != null) persona[k] = factStr(file.persona[k]);
  const facts = {}; const keys = [...FACT_ORDER.filter((k) => k in file.facts), ...Object.keys(file.facts).filter((k) => !FACT_ORDER.includes(k) && k !== 'relationships').sort()];
  for (const k of keys) { const s = factStr(file.facts[k]); if (s != null) facts[k] = s; }
  const R = {}; for (const [id, r] of Object.entries(rels || {}).slice(0, MAX_RELS)) R[id] = `${r.label} ${(+r.closeness).toFixed(2)}${r.name ? ` · ${r.name}` : ''}`;
  facts.relationships = R;
  return { id: file.id, name: file.name, age: file.age, updated: nowStamp, persona, facts, gists: file.gists.map(encodeGist), memories: file.mems.map(encodeMem),
    ...encodeAccounts(file), meta: { v: 1, lines: 0, compactions: file.compactions, heard: [...file.heard].slice(-80).join(' '), approached: [...file.approached].join(' ') } };
}
export function fromDisk(obj, file) {
  if (!obj || typeof obj !== 'object') return file;
  decodeAccounts(file,obj);
  if (obj.persona) for (const [k, v] of Object.entries(obj.persona)) file.persona[k] = k === 'traits' ? String(v).split(', ').filter(Boolean) : v;
  for (const [k, v] of Object.entries(obj.facts || {})) if (k !== 'relationships') { file.facts[k] = v; file.factSrc[k] = 'file'; }
  file.mems = (obj.memories || []).map(decodeMem).filter(Boolean); file.gists = (obj.gists || []).map(decodeGist).filter(Boolean);
  file.heard = new Set(String(obj.meta?.heard || '').split(' ').filter(Boolean)); for (const m of file.mems) if (m.sid) file.heard.add(m.sid);
  file.approached = new Set(String(obj.meta?.approached || '').split(' ').filter(Boolean)); file.compactions = obj.meta?.compactions || 0;
  file.loadedRels = obj.facts?.relationships || null; file.dirty = false;
  return file;
}
export function parseRel(s) { const m = /^(.*) (-?[\d.]+)(?: · (.*))?$/.exec(String(s)); return m ? { label: m[1], closeness: +m[2], name: m[3] || null } : null; }
