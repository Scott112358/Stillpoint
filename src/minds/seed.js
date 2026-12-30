import { villageText } from '../core/village-name.js';
// Seeding memory files from what the npc module already knows: the fixed persona block, and the mutable
// facts (job, workplace, home, household, routine, hobbies, beliefs, health). LIVES may override any fact
// with minds.setFact(); a fact set by anyone but the seeder is never re-seeded.
// NB: nothing here may mention the library computers or writing books (LIBRARY gates that by discovery).
import { assignSpread, baseBelief, speech, confidence } from '../npc/persona.js';
import { fmtHour } from '../npc/schedule.js';

export function spreadPersonas(npcs, rng) {
  const ps = npcs.filter((n) => n.persona && !n.persona.social).map((n) => n.persona);
  if (ps.length) assignSpread(ps, rng);
}

export function personaBlock(n) {
  const p = n.persona || {};
  return {
    summary: `${n.name}, ${n.age}. ${cap(p.social || 'ambivert')}, ${p.temperament || 'easy-going'}, ${p.outlook || 'pragmatic'}.`,
    social: p.social, temperament: p.temperament, outlook: p.outlook, values: p.values,
    traits: [...(n.traits || [])], speech: speech(p), want: villageText(own(p.want, n.sex)), worry: own(p.worry, n.sex), secret: own(confidence(p), n.sex), backstory: p.backstory ? String(p.backstory).slice(0, 180) : null,
  };
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
// the shared want/worry/secret banks are written for one sex or the other: match the person
const own = (s, sex) => (typeof s !== 'string' ? s : sex === 'm' ? s.replace(/\bher\b/g, 'his').replace(/\bshe\b/g, 'he').replace(/\bherself\b/g, 'himself') : sex === 'f' ? s.replace(/\bhis\b/g, 'her').replace(/\bhe\b/g, 'she').replace(/\bhim\b/g, 'her').replace(/\bhimself\b/g, 'herself') : s);

const HOBBY = { sporty: 'the gym and running on the prom', bookish: 'reading', dreamy: 'walks in Mill Pond Park', nostalgic: 'old photos and the pier', romantic: 'sunsets off the pier',
  funny: 'the pub quiz', chatty: 'a natter at Kettle & Crumb', gossip: 'knowing everyone\'s business', restless: 'long walks', gentle: 'the allotment', careful: 'crosswords', frugal: 'car boot sales', generous: 'helping out at St Brendan\'s fete', cheerful: 'karaoke at The Stopped Clock' };
const KID_HOBBY = ['football in the park', 'drawing', 'collecting shells', 'video games', 'climbing things', 'the swings'];

export function seedFacts(n, sys) {
  const name = (id) => sys?.placeName?.(id) || id;
  const f = {};
  f.job = n.job || 'local';
  f.workplace = n.workPlace ? name(n.workPlace) : n.work && n.work[0] !== '@' ? name(n.work) : n.age < 13 ? villageText('Merrowby Academy (pupil)') : n.work === '@school' ? 'school' : n.age >= 66 ? 'retired' : 'none fixed';
  f.home = n.home ? name(n.home) : 'unknown';
  const mates = sys ? sys.list.filter((o) => o !== n && o.home && o.home === n.home) : [];
  f.household = mates.length ? `Lives with ${mates.map((o) => `${o.first} (${sys.social.label(n, o)}${o.age < 18 ? `, ${o.age}` : ''})`).join(', ')}` : 'Lives alone';
  f.routine = routineOf(n, name);
  const hob = (n.traits || []).map((t) => HOBBY[t]).filter(Boolean); if (n.age < 13) hob.push(KID_HOBBY[n.id.length % KID_HOBBY.length]);
  f.hobbies = hob.slice(0, 2).join('; ') || 'telly and a brew';
  f.beliefs = baseBelief(n.persona || {});
  f.health = n.age > 78 ? 'Frail but managing' : n.age > 66 ? 'Creaky knees, otherwise fine' : 'Fine';
  return f;
}
// One line: today's plan, compressed ("Work 06:00-14:00 at Rise Bakery; home; pub 19:00-22:30 at The Stopped Clock")
export function routineOf(n, name) {
  const plan = n.plan; if (!plan?.length) return n.role === 'story' ? 'Keeps their own hours' : 'Unsettled';
  const parts = []; for (const b of plan) { if (b.kind === 'sleep' || b.e - b.s < 0.75) continue; const w = b.place === n.home ? 'home' : name(b.place); parts.push(`${b.kind === 'home' ? 'home' : `${b.kind} ${fmtHour(b.s)}-${fmtHour(b.e)}`}${b.kind !== 'home' && w !== 'home' ? ` at ${w}` : ''}`); }
  const dedup = parts.filter((p, i) => p !== parts[i - 1]);
  return `Typical day: ${dedup.slice(0, 5).join('; ')}`;
}

// Story people who live in the town (Nell) arrive without a social circle: give them one from real townsfolk,
// so what happens to them can travel. Colleagues at their workplace, a neighbour or two, two friends of a similar age.
export function seedStoryCircle(n, sys, rng) {
  if (!n || n.rel.size > 2 || !sys) return 0;
  const towns = sys.list.filter((o) => o.role !== 'story' && o.age >= 16);
  let k = 0;
  const work = n.work && n.work[0] !== '@' ? n.work : null;
  for (const o of towns) if (work && o.workPlace === work) { sys.social.bond(n, o, 20 + rng() * 30, 'colleague'); k++; }
  const byAge = towns.filter((o) => Math.abs(o.age - n.age) < 9).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (let i = 0; i < 3 && byAge.length; i++) { const o = byAge.splice(Math.floor(rng() * byAge.length), 1)[0]; sys.social.bond(n, o, 40 + rng() * 25, 'friend'); k++; }
  const hp = sys.ctx.layout.place(n.home);
  if (hp) { const near = towns.map((o) => [o, sys.ctx.layout.place(o.home)]).filter(([, p]) => p && Math.hypot(p.x - hp.x, p.z - hp.z) < 70).slice(0, 2); for (const [o] of near) { sys.social.bond(n, o, 5 + rng() * 25, 'neighbour'); k++; } }
  n.friends = [...n.rel.entries()].filter(([, r]) => r.aff > 25).map(([id]) => sys.byId.get(id)).filter(Boolean);
  for (const f of n.friends) if (!f.friends.includes(n)) f.friends.push(n);
  return k;
}
