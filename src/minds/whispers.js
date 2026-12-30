import { villageText } from '../core/village-name.js';
// Chinese whispers: when gossip passes from one person to the next, the retelling can drift a little.
// Bounded on purpose: at most ONE mutation per hop, at most MAX_DRIFT along a whole chain, never on safety
// facts (fires, 999, deaths, accidents, health, rescues), never on rumours/fixations (they have their own
// life cycle), and never anything that makes the player a criminal. The game keeps the truth: every filed
// copy carries `orig` (the first teller's version), `drift` ("time+sev" = what changed) and `hops`.
export const MAX_DRIFT = 3;
const KINDS = new Set(['argument', 'kindness', 'promise', 'event', 'news', 'gift', 'talk', 'favour', 'comp', 'witness', 'town', 'seen', 'shop', 'message']);
const SAFE = /\b(fire|fires|burn|burnt|smoke|999|ambulance|police|arrest|arrested|stole|stolen|theft|crime|criminal|dead|died|death|dying|drown|drowned|funeral|hospital|cancer|suicide|rescue|rescued|crash|crashed|knocked down|collapsed|attack|assault|weapon|thief|robbed|vandal)\b/i;
const NEARBY = [ // places people confuse: [display name, place id]
  [['The Stopped Clock', 'pub'], ['The Golden Haddock', 'chippy']],
  [['Kettle & Crumb', 'cafe'], ['Rise Bakery', 'bakery']],
  [["Patel's Corner Shop", 'cornershop'], ['Merrowby News', 'newsagent']],
  [['the pier', 'pier'], ['the promenade', 'promenade']],
  [['Clock Square', 'square'], ['the Town Hall', 'townhall']],
];
const LADDERS = [ // one step up each time, from mild to loud (never to crime or violence)
  ['was a bit late', 'kept them waiting', 'stood them up'],
  ['had words', 'had a proper row', 'had a blazing row', 'fell out for good'],
  ['was a bit short with', 'had a go at'],
];
const DETAIL = {
  argument: [', in front of everyone', ', apparently', ' and it got quite loud'], promise: [', apparently'], kindness: [', bless them', ', which was lovely of them'],
  _: [', so I heard', ', apparently'],
};
const has = (n, t) => n?.traits?.includes(t);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// how likely this teller is to embellish (0..~0.6). Careful people keep it straight.
export function embellish(n, hops = 0) {
  const p = n?.persona || {}; let x = 0.14 + 0.03 * Math.min(4, hops);
  if (has(n, 'gossip')) x += 0.22; if (has(n, 'nosy')) x += 0.1; if (has(n, 'chatty')) x += 0.1; if (has(n, 'funny')) x += 0.05;
  if (p.social === 'extrovert') x += 0.08; else if (p.social === 'introvert') x -= 0.05;
  if (p.temperament === 'hot-headed' || p.temperament === 'anxious') x += 0.08;
  if (has(n, 'careful') || has(n, 'sceptical') || p.outlook === 'logical') x *= 0.2;
  return Math.max(0.02, Math.min(0.6, x));
}

// ── the five mutations; each returns { tell, about? } or null if it doesn't apply ──
function time(s) {
  const mins = /(\d+) (minutes|mins)\b/.exec(s);
  if (mins) { const n = +mins[1]; return { tell: s.replace(mins[0], n < 30 ? 'half an hour' : n < 50 ? 'an hour' : 'over an hour') }; }
  if (/\bover an hour\b/.test(s)) return { tell: s.replace(/\bover an hour\b/, 'two hours') };
  if (/\ban hour\b/.test(s) && !/\btwo hours\b/.test(s)) return { tell: s.replace(/\ban hour\b/, 'over an hour') };
  if (/\bhalf an hour\b/.test(s)) return { tell: s.replace(/\bhalf an hour\b/, 'an hour') };
  if (/\ba few minutes\b/.test(s)) return { tell: s.replace(/\ba few minutes\b/, 'half an hour') };
  if (/\bstood \w+ up\b/.test(s) && !/waiting/.test(s) && s.length < 120) return { tell: `${s} and left them waiting half an hour` };
  return null;
}
function sev(s) {
  for (const L of LADDERS) for (let i = 0; i < L.length - 1; i++) { const m = new RegExp(`\\b${esc(L[i])}\\b`).exec(s); if (m) return { tell: s.replace(m[0], L[i + 1]) }; }
  const k = /\bkept (\w+) waiting\b/.exec(s); if (k) return { tell: s.replace(k[0], `stood ${k[1]} up`) };
  return null;
}
const PAT = (name) => (name === "Patel's Corner Shop" ? /Patel's( Corner Shop)?/i : new RegExp(esc(name), 'i'));
function place(s, about) {
  for (const grp of NEARBY) for (let i = 0; i < 2; i++) {
    const [name, id] = grp[i], [alt, altId] = grp[1 - i], re = PAT(villageText(name));
    if (re.test(s)) return { tell: s.replace(re, () => villageText(alt)), about: about.map((x) => (x === id ? altId : x)) };
  }
  return null;
}
function detail(s, kind, about, rnd) {
  if (s.length > 118 || /,\s*(apparently|so I heard|bless them)|in front of everyone|quite loud/.test(s)) return null;
  const list = about.includes('player') ? DETAIL._.slice(0, 1) : DETAIL[kind] || DETAIL._;
  return { tell: s.replace(/[.!]$/, '') + list[Math.floor(rnd() * list.length)] };
}
function names(s, about, M, teller, listener, rnd) {
  const sys = M.sys; if (!sys) return null;
  for (const id of about) {
    if (id === 'player' || id === teller.id || id === listener.id) continue;
    const n = M.npc(id); if (!n || !n.first || !new RegExp(`\\b${esc(n.first)}\\b`).test(s)) continue;
    const cands = sys.list.filter((o) => o !== n && o.sex === n.sex && o.id !== teller.id && o.id !== listener.id && !about.includes(o.id) && o.role !== 'story' && Math.abs(o.age - n.age) <= 8 && o.first !== n.first && !s.includes(o.first))
      .sort((a, b) => ((b.first[0] === n.first[0]) - (a.first[0] === n.first[0])) || ((b.workPlace === n.workPlace) - (a.workPlace === n.workPlace)) || rnd() - 0.5).slice(0, 4);
    if (!cands.length) continue; const o = cands[Math.floor(rnd() * cands.length)];
    return { tell: s.replace(new RegExp(`\\b${esc(n.first)}\\b`), o.first), about: about.map((a) => (a === id ? o.id : a)) };
  }
  return null;
}

// Decide what the listener hears. `mem` is the teller's memory (its tell is the version being passed on).
// Returns { tell, orig, drift, kind } where kind is the mutation made (or null).
export function whisper(M, teller, listener, mem, tell, rnd = () => M.rnd()) {
  const hops = mem.heardFrom?.length || 0, orig = mem.orig || tell, drift = mem.drift || '';
  const out = { tell, orig, drift, kind: null, about: mem.about };
  const steps = drift ? drift.split('+').filter((x) => x && !x.startsWith('fade')).length : 0;
  if (!KINDS.has(mem.kind) || SAFE.test(tell) || SAFE.test(orig) || steps >= MAX_DRIFT || !teller || rnd() > embellish(teller, hops)) return out;
  const order = ['time', 'sev', 'name', 'place', 'detail']; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const k of order) {
    const r = k === 'time' ? time(tell) : k === 'sev' ? sev(tell) : k === 'name' ? names(tell, mem.about, M, teller, listener, rnd) : k === 'place' ? place(tell, mem.about) : detail(tell, mem.kind, mem.about, rnd);
    if (!r || r.tell === tell || r.tell.length > 150 || SAFE.test(r.tell)) continue;
    out.tell = r.tell; out.kind = k; out.drift = drift ? `${drift}+${k}` : k; if (r.about) out.about = r.about; break;
  }
  return out;
}

// The hop chain of one story, truth first: [{id, name, hops, drift, text, orig}]
export function chainOf(M, sid) {
  const rows = [];
  for (const f of M.files.values()) { const m = f.mems.find((x) => x.sid === sid); if (m) rows.push({ id: f.id, name: f.name, hops: m.heardFrom?.length || 0, via: m.heardFrom || [], drift: m.drift || '', tell: m.tell || m.text, orig: m.orig || null, priority: m.priority }); }
  rows.sort((a, b) => a.hops - b.hops);
  return rows;
}
