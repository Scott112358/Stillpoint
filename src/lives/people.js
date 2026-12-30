import { villageText } from '../core/village-name.js';
// Who people are, beyond their job: households and kin, character read from MINDS (social, outlook,
// temperament), chronotype, washing habits, hobbies, chronic conditions, fitness, career, whether they
// drive. Also family lookups and the facts LIVES keeps current in each memory file.
import { HOBBIES, CHRONIC, TITLES, clamp01 } from './data.js';
import { JOBS } from '../npc/jobs.js';
import { fmtHour } from '../npc/schedule.js';

const has = (n, t) => n.traits?.includes(t);

export function buildLife(S, npc, rng) {
  const p = S.ctx.minds?.file?.(npc.id)?.persona || npc.persona || {};
  const social = p.social || npc.persona?.social || (has(npc, 'shy') ? 'introvert' : has(npc, 'chatty') ? 'extrovert' : 'ambivert');
  const outlook = p.outlook || npc.persona?.outlook || 'pragmatic';
  const extro = social === 'extrovert' ? 0.8 + rng() * 0.2 : social === 'introvert' ? rng() * 0.25 : 0.35 + rng() * 0.3;
  const old = npc.age >= 66, kid = npc.age < 13;
  // chronotype: -1 lark … +1 owl (the old and the very young are early birds)
  const chrono = kid ? -0.3 : old ? -0.6 + rng() * 0.6 : (rng() * 2 - 1) * (has(npc, 'restless') ? 1 : 0.8);
  // chronic conditions (more with age)
  const conditions = [];
  for (const c of CHRONIC) if (npc.age >= c.age && rng() < c.p * (1 + Math.max(0, npc.age - c.age) / 40)) conditions.push(c.key);
  let fitness = clamp01(0.75 - Math.max(0, npc.age - 35) * 0.009 + (has(npc, 'sporty') ? 0.2 : 0) + (rng() - 0.5) * 0.3 - conditions.length * 0.06);
  if (kid) fitness = clamp01(0.7 + rng() * 0.25);
  const L = {
    id: npc.id, hh: npc.home, social, outlook, temperament: p.temperament || npc.persona?.temperament || 'easy-going', extro,
    chrono, fitness, conditions,
    wash: kid ? 'bath' : rng() < 0.6 ? 'shower' : rng() < 0.5 ? 'bath' : 'shower-am', reader: has(npc, 'bookish') ? 0.9 : old ? 0.55 : kid ? 0.6 : 0.3 + rng() * 0.3,
    health: 0.92, ill: null, immune: {}, happy: 0.55 + rng() * 0.25, dayMood: 'ok', hobbies: [], drives: false,
    career: null, today: {}, acts: [], act: null, status: null, attendance: 1, carerTurns: 0, starving: 0, history: [], timeline: [], hospital: null,
    lastT: S.now(), shift: null, wentWithout: 0,
  };
  L.health = clamp01(baseHealth(npc, L) - rng() * 0.05);
  // career: a title and seniority from age and years in post
  const t = TITLES[npc.jobKey];
  if (t) { const sen = clamp01((npc.age - (JOBS[npc.jobKey]?.ages?.[0] || 20)) / 25 + (rng() - 0.5) * 0.3); L.career = { level: Math.min(t.length - 1, Math.floor(sen * t.length * 0.9)), seniority: sen, title: null, since: S.day() }; L.career.title = t[L.career.level]; }
  // hobbies: 1-3, weighted by traits, devotion and age; at least one done outside the house for most adults
  const pool = Object.entries(HOBBIES).filter(([, h]) => !h.learned && (!h.age || (npc.age >= h.age[0] && npc.age <= h.age[1])));
  const score = ([k, h]) => 0.4 + Object.entries(h.w || {}).reduce((s, [tr, w]) => s + (has(npc, tr) ? w : 0), 0) + (k === 'gym' && npc.jobKey === 'trainer' ? 3 : 0) + (k === 'football' && kid ? 1.5 : 0) + (h.home ? -0.1 : 0) + rng() * 0.6;
  const ranked = pool.map((e) => [e[0], score(e)]).sort((a, b) => b[1] - a[1]);
  const n = kid ? 1 + (rng() < 0.4 ? 1 : 0) : 1 + (rng() < 0.6 ? 1 : 0) + (rng() < 0.25 ? 1 : 0);
  for (const [k] of ranked) { if (L.hobbies.length >= n) break; if (k === 'telly' && L.hobbies.length) continue; L.hobbies.push(k); }
  if (L.hobbies.includes('gym') || L.hobbies.includes('running')) L.fitness = clamp01(L.fitness + 0.12);
  return L;
}

// Health someone settles at with no illness: age, fitness and chronic conditions.
export function baseHealth(npc, L) {
  const load = L.conditions.reduce((s, k) => s + (CHRONIC.find((c) => c.key === k)?.load || 0), 0);
  return clamp01(0.97 - Math.max(0, npc.age - 55) * 0.007 - load + (L.fitness - 0.5) * 0.08);
}

// ── families ──────────────────────────────────────────────
export function kinList(S, npc) {
  const k = npc.kin; if (!k) return [];
  const out = [];
  const push = (id, rel) => { const o = S.byId.get(id); if (o) out.push({ id, rel, name: o.name, first: o.first, age: o.age, home: o.home }); };
  if (k.partner) push(k.partner, 'partner');
  for (const id of k.children) push(id, 'child');
  for (const id of k.parents) push(id, 'parent');
  for (const id of k.grandparents) push(id, 'grandparent');
  for (const id of k.grandchildren) push(id, 'grandchild');
  for (const id of k.siblings) push(id, 'sibling');
  for (const id of k.flatmates) push(id, 'flatmate');
  return out;
}
export function householdOf(S, npcOrId) {
  const npc = typeof npcOrId === 'string' ? S.byId.get(npcOrId) : npcOrId; if (!npc?.home) return null;
  const members = (S.homes.get(npc.home) || []).map((n) => n.id);
  const place = S.ctx.layout.place?.(npc.home);
  const ms = members.map((id) => S.byId.get(id));
  return { id: npc.home, name: place?.name || npc.home, members, adults: ms.filter((m) => m.age >= 18).length, kids: ms.filter((m) => m.age < 18).length };
}
// Children who can't be left alone (under 12) in this person's care: their own and, for grandparents, grandchildren at home.
export function dependants(S, npc) {
  const k = npc.kin; if (!k) return [];
  return k.children.map((id) => S.byId.get(id)).filter((c) => c && c.age < 16 && c.home === npc.home).map((c) => c.id);
}

// ── facts for MINDS ────────────────────────────────────────
export function pushFacts(S, npc, keys) {
  const M = S.minds(); if (!M?.setFact) return;
  const L = npc.life, name = (id) => S.placeName(id);
  const all = !keys; const want = new Set(keys || []);
  const set = (k, v) => { if (all || want.has(k)) { try { M.setFact(npc.id, k, v); } catch {} } };
  const job = JOBS[npc.jobKey];
  set('job', L.career?.title && job?.place ? `${npc.job} (${L.career.title})` : npc.job);
  set('workplace', job?.place && job.place[0] !== '@' ? name(job.place) : npc.jobKey === 'busdriver' || npc.jobKey === 'busdriverLate' ? villageText('the 7 bus (Merrowby Circular)') : job?.place === '@site' ? 'the roadworks on Kiln Road' : job?.rounds ? villageText('the streets of Merrowby') : npc.age >= 66 ? 'retired' : 'none');
  set('home', name(npc.home));
  const kin = kinList(S, npc); const hh = householdOf(S, npc);
  const mates = (hh?.members || []).filter((id) => id !== npc.id).map((id) => { const o = S.byId.get(id); const r = kin.find((x) => x.id === id)?.rel; return `${o.first}${r ? ` (${r}${o.age < 18 ? `, ${o.age}` : ''})` : ''}`; });
  set('household', mates.length ? `Lives at ${name(npc.home)} with ${mates.join(', ')}` : `Lives alone at ${name(npc.home)}`);
  const away = kin.filter((x) => x.home !== npc.home).map((x) => `${x.rel} ${x.first} at ${name(x.home)}`);
  if (all || want.has('family')) set('family', away.length ? `Family nearby: ${away.join('; ')}` : 'No family elsewhere in town');
  set('routine', routineLine(S, npc));
  set('hobbies', L.hobbies.map((h) => HOBBIES[h]?.label).filter(Boolean).join(', ') || 'telly and a brew');
  set('health', healthLine(npc));
}
export function routineLine(S, npc) {
  const L = npc.life, job = JOBS[npc.jobKey];
  const wake = npc.plan?.find((b) => b.kind !== 'sleep')?.s, bed = [...(npc.plan || [])].reverse().find((b) => b.kind !== 'sleep')?.e;
  const parts = [];
  if (wake != null) parts.push(`up about ${fmtHour(wake)}${L.chrono < -0.4 ? ' (an early bird)' : L.chrono > 0.5 ? ' (a night owl)' : ''}`);
  if (job?.shift) parts.push(`${npc.age < 17 ? 'school' : 'work'} ${fmtHour(job.shift[0])}-${fmtHour(job.shift[1])}${job.days === 'rota' ? ' on a rota' : job.days === 'wk' ? ' weekdays' : ''}`);
  if (bed != null) parts.push(`${L.wash === 'bath' ? 'a bath' : 'a shower'} and bed about ${fmtHour(bed)}${L.reader > 0.5 ? ', reads in bed' : ''}`);
  return parts.join('; ');
}
export function healthLine(npc) {
  const L = npc.life; const c = L.conditions.length ? `has ${L.conditions.join(', ')}` : '';
  const ill = L.hospital ? `in St Agnes (${L.hospital.reason})` : L.ill ? `poorly with ${L.ill.label}` : L.health > 0.85 ? 'fit and well' : L.health > 0.65 ? 'well enough' : 'not great';
  const fit = L.fitness > 0.75 ? 'very fit' : L.fitness < 0.35 ? 'not very fit' : '';
  return [ill, fit, c].filter(Boolean).join('; ');
}
