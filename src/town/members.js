// Who is in "Merrowby Community" (adults with phones who'd join: about half, steered by personality and age) and
// how each of them types: a voice per member (the retired type in full sentences and sign off, the young lower-case
// it, gossips pile on the exclamation marks, the grumpy don't bother with punctuation).
import { hash } from './util.js';

const JOINERS = ['chatty', 'nosy', 'gossip', 'kind', 'generous', 'cheerful', 'proud', 'funny', 'nostalgic'];
const SHY = ['shy', 'dreamy', 'bookish', 'careful'];

export function pickMembers(U) {
  const out = [];
  for (const n of U.list()) {
    if ((n.age ?? 30) < 18 || !U.phone(n.id)) continue;
    let p = 0.42 + (U.social(n) - 0.5) * 0.35;
    for (const t of U.traits(n)) { if (JOINERS.includes(t)) p += 0.12; if (SHY.includes(t)) p -= 0.08; }
    if (n.age > 30 && n.age < 75) p += 0.08; if (n.age >= 80) p -= 0.15;
    if (['shopkeeper', 'landlord', 'cafeowner', 'vicar', 'librarian', 'retired', 'clerk'].includes(n.jobKey)) p += 0.2;
    if ((hash(`member:${n.id}`) % 1000) / 1000 < p) out.push(n.id);
  }
  return out;
}

// Typing style, stable per person.
export function styleOf(U, id) {
  const n = U.npc(id); if (!n) return 'plain';
  const ts = U.traits(n), h = hash(`style:${id}`) % 100, age = n.age ?? 40;
  if (age >= 66 && h < 70) return 'formal';
  if (ts.includes('grumpy') || ts.includes('blunt') || U.temper(n) === 'cynical') return 'curt';
  if (age < 30 && h < 75) return 'young';
  if (ts.includes('gossip') || ts.includes('chatty') || ts.includes('cheerful')) return 'gush';
  if (ts.includes('funny')) return 'wag';
  return 'plain';
}
const EMO = { young: ['😂', '🙌', '👀', '💀', '🔥', '😭'], gush: ['😊', '❤️', '👏', '🙏', '☀️'], wag: ['😉', '😂'] };
export function voice(U, id, text, seed = 0) {
  if (!text || id === 'player' || id === 'council') return text;
  const st = styleOf(U, id), r = ((hash(`${id}:${text}:${seed}`) % 1000) / 1000);
  const n = U.npc(id); const first = n?.first || n?.name?.split(' ')[0] || '';
  let t = String(text).trim();
  if (st === 'formal') { if (!/[.!?]$/.test(t)) t += '.'; if (r < 0.35) t += ` Regards, ${first}.`; else if (r < 0.5) t += ` ${first} x`; return t; }
  if (st === 'young') { t = t.replace(/\.$/, ''); if (r < 0.7) t = t[0].toLowerCase() + t.slice(1); if (r < 0.5) t += ` ${EMO.young[Math.floor(r * 12) % EMO.young.length]}`; return t.replace(/\byou\b/gi, r < 0.3 ? 'u' : 'you'); }
  if (st === 'curt') return t.replace(/!+/g, '.').replace(/\s*[😊❤️👏🙏☀️]/gu, '');
  if (st === 'gush') { t = t.replace(/\.$/, '!'); if (r < 0.4) t += '!'; if (r < 0.55) t += ` ${EMO.gush[Math.floor(r * 10) % EMO.gush.length]}`; else if (r < 0.7) t += ' xx'; return t; }
  if (st === 'wag' && r < 0.4) return `${t} ${EMO.wag[Math.floor(r * 10) % 2]}`;
  return t;
}

// How suited someone is to a role in a project (higher is better). Roles emerge from personality, job and history.
export function roleScore(U, n, role, tpl, rng) {
  const ts = U.traits(n), tm = U.temper(n), age = n.age ?? 40, soc = U.social(n);
  const has = (...k) => k.filter((x) => ts.includes(x)).length;
  let s = rng() * 0.6;
  if (role === 'organiser') {
    s += has('proud', 'chatty', 'kind', 'generous', 'stubborn') * 0.5 + soc * 0.8 + (tm === 'good-natured' || tm === 'self-centred' ? 0.4 : 0) - has('shy', 'anxious', 'dreamy') * 0.6;
    if (age < 25 || age > 82) s -= 0.8;
    if (tpl?.organiserJobs?.includes(n.jobKey)) s += 1.4;
    if (tpl?.organiserTraits && has(...tpl.organiserTraits)) s += 0.6;
    if (tpl?.dogs && n.dogOwner) s += 1.2;
  } else if (role === 'treasurer') {
    s += has('careful', 'frugal', 'sceptical') * 0.6 + (['banker', 'clerk', 'office', 'registrar', 'shopkeeper'].includes(n.jobKey) ? 1.2 : 0) + (age > 35 ? 0.3 : 0) - has('dreamy', 'impatient') * 0.5;
  } else if (role === 'promiser') { // says yes to everything; delivers a fraction
    s += has('chatty', 'restless', 'proud', 'dreamy', 'funny', 'impatient') * 0.55 + soc * 0.5 - has('careful') * 0.8;
  } else if (role === 'quiet') { // volunteers keenly, then goes quiet
    s += has('shy', 'anxious', 'dreamy', 'bookish') * 0.5 + (1 - soc) * 0.6 + (tm === 'anxious' ? 0.4 : 0);
  } else if (role === 'grumbler') {
    s += has('grumpy', 'blunt', 'sceptical', 'stubborn') * 0.6 + (tm === 'cynical' || tm === 'hot-headed' ? 0.6 : 0) + (age > 55 ? 0.2 : 0);
  } else if (role === 'posters') {
    s += has('restless', 'sporty', 'cheerful') * 0.4 + (age < 50 ? 0.3 : 0);
  } else { // helper
    s += has('kind', 'generous', 'cheerful', 'gentle') * 0.5 + soc * 0.3;
  }
  return s;
}
