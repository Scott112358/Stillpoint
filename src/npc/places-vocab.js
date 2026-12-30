import { villageText } from '../core/village-name.js';
// Arrangements, part 0: the town's places as people say them, and who knows where they are.
//  • findPlace(ctx, id)     → a layout place, or one of the world-only shops (Tidemark, Driftwood, the chippy…)
//  • matchPlace(ctx, text, handWords) → { id } | { address } | { street } named in the words, most specific first:
//                             full names ("Harbour Lifeboat Shop"), brand names ("Tidemark"), the hand-written
//                             aliases (pub, cuppa, the front…), then single shop words ("supermarket", "chippy")
//  • personHome(ctx, text)  → "Jess's house": { npc, home }
//  • namedPhrase(text)      → the words after "meet me at…" when nothing matched ("the cinema"), or null
//  • knows(ctx, npc, place) → does this person know where it is? Locals know every public place; kids, and a few
//                             people who never pay attention, don't know the obscure ones; homes: their own, family
//                             and friends' (and the nosy know everyone's)
//  • placeIdsFor(ctx, npc)  → the compact list of place ids for the AI prompt (only the ones they know)
const hsh = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const has = (n, ...t) => t.some((x) => n?.traits?.includes(x));
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const extraPlaces = (ctx) => ctx.world?.W?.extraPlaces || [];
export function findPlace(ctx, id) { return ctx.layout?.place?.(id) || extraPlaces(ctx).find((p) => p.id === id) || null; }
let cache = null, cacheN = -1;
export function allPlaces(ctx) {
  const ex = extraPlaces(ctx); if (cache && cacheN === ex.length) return cache;
  cacheN = ex.length; cache = [...(ctx.layout?.ALL_PLACES || []), ...ex.filter((p) => !(ctx.layout?.ALL_PLACES || []).some((q) => q.id === p.id))];
  return cache;
}

// brand and building names (specific: checked before the hand-written words, so "Harbour Lifeboat Shop" isn't the marina)
const BRANDS = [
  ['supermarket', /\btidemark\b/], ['boutique', /\bdriftwood\b/], ['outfitters', /\bquayside( outfitters)?\b/],
  ['hospiceshop', /\bhospice shop\b/], ['lifeboatshop', /\blifeboat shop\b/], ['chippy', /\b(golden haddock|chip shop|fish (and|&|n'?) chips)\b/],
  ['newsagent', /\b(merrowby news|newsagents?|paper shop)\b/], ['office', /\bcalder( (&|and) finch|'?s)\b/],
  ['police', /\b(police station|cop shop)\b/], ['firestation', /\bfire station\b/], ['vet', /\bharbour vets\b/],
  ['square', /\b(in town|town centre|the centre of town)\b/],
];
// plain shop words (checked after the hand-written aliases: "pint and chips" is the pub)
const WORDS = [
  ['supermarket', /\b(supermarket|big shop)\b/], ['boutique', /\b(boutique|clothes shop)\b/], ['outfitters', /\boutfitters?\b/],
  ['hospiceshop', /\bhospice\b/], ['lifeboatshop', /\blifeboat\b/], ['chippy', /\b(chippy|chips)\b/], ['airport', /\b(airport|terminal)\b/],
  ['police', /\bpolice\b/],
];
function fullNames(ctx) {
  return allPlaces(ctx).filter((p) => p.name && p.id !== 'home').map((p) => {
    const display = villageText(p.name);
    const alias = display === p.name ? '' : rx(display.toLowerCase()) + '\\b|';
    const n = p.name.toLowerCase().replace(/^the /, '').replace(/,.*$/, '');
    return [p.id, new RegExp(`${alias}\\b${rx(n).replace(/'/g, "'?").replace(/ & /g, ' (&|and|n) ')}\\b`)];
  });
}
// the entry whose words come first in the text, skipping any the player ruled out ("the park, not the pub")
const NEG = /\b(not|instead of|rather than|isn'?t|nor|except|forget|without)\s+(?:(?:at|in|to|going to|the|a)\s+)*$/;
function firstHit(entries, t, ok = () => true) {
  let best = null, bi = Infinity;
  for (const [id, re] of entries) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); let m;
    while ((m = g.exec(t)) && m.index < bi) { if (!NEG.test(t.slice(0, m.index)) && ok(id)) { best = id; bi = m.index; break; } if (m[0] === '') g.lastIndex++; }
  }
  return best;
}
export function matchPlace(ctx, text, handWords = []) {
  const t = ` ${String(text || '').toLowerCase()} `, L = ctx.layout;
  const streets = L?.STREET_NAMES || [];
  for (const s of streets) { // an address: "14 Rope Walk"
    const m = new RegExp(`\\b(\\d{1,3})\\s+${rx(s.toLowerCase())}\\b`).exec(t); if (!m) continue;
    const r = (L.RESIDENCES || []).find((q) => q.name.toLowerCase() === `${m[1]} ${s.toLowerCase()}`);
    return r ? { id: r.id, address: true } : { street: s };
  }
  const pick = (entries, ok) => { const id = firstHit(entries, t, ok); return id ? { id } : null; };
  const r = pick(fullNames(ctx)) || pick(BRANDS, (id) => findPlace(ctx, id)) || pick(handWords) || pick(WORDS, (id) => findPlace(ctx, id)); if (r) return r;
  for (const s of streets) if (new RegExp(`\\b${rx(s.toLowerCase())}\\b`).test(t)) return { street: s };
  return null;
}
// "14 Rope Walk at 7" → "Rope Walk at 7" (so the house number isn't read as 2pm)
export function stripAddresses(ctx, text) {
  let t = String(text || ''); for (const s of ctx.layout?.STREET_NAMES || []) t = t.replace(new RegExp(`\\b\\d{1,3}\\s+(${rx(s)})\\b`, 'gi'), '$1');
  return t;
}
// the middle of a street: the house door nearest the middle of its run
export function streetSpot(ctx, street) {
  const rs = (ctx.layout?.RESIDENCES || []).filter((r) => r.name.endsWith(` ${street}`)); if (!rs.length) return null;
  const cx = rs.reduce((a, r) => a + r.entrance.x, 0) / rs.length, cz = rs.reduce((a, r) => a + r.entrance.z, 0) / rs.length;
  const r = rs.reduce((b, q) => (Math.hypot(q.entrance.x - cx, q.entrance.z - cz) < Math.hypot(b.entrance.x - cx, b.entrance.z - cz) ? q : b));
  return { id: `street:${street}`, name: street, street, kind: 'street', venue: false, outdoor: true, x: r.entrance.x + Math.sin(r.facing) * 1.5, z: r.entrance.z + Math.cos(r.facing) * 1.5 };
}
// "Jess's house", "round at Mavis's", "Gareth's place"
export function personHome(ctx, text) {
  const t = String(text || '').toLowerCase();
  const m = /\b(?:at|to|round|by|outside)\s+(?:at\s+)?([a-z]+)'?s\b(?:\s+(house|place|flat|home|gaff))?/.exec(t) || /\b([a-z]+)'s (house|place|flat|home|gaff)\b/.exec(t);
  if (!m || ['mine', 'yours', 'ours', 'theirs', 'his', 'hers', 'patel', 'brendan', 'agnes', 'calder'].includes(m[1])) return null;
  const list = (ctx.npcs?.list || []).filter((n) => n.first?.toLowerCase() === m[1] && n.home);
  return list.length ? { npc: list[0], all: list, home: list[0].home } : null;
}
// "meet me at the cinema": a place-like phrase that nothing matched
const STOP = /^(half|quarter|noon|midday|midnight|lunch|lunchtime|dinner|tea|teatime|breakfast|night|tonight|tomorrow|today|the weekend|weekend|some ?point|once|all|least|last|first|mine|yours|home|my|your|his|her|their|our|it|this|that|same|usual|bit|minute|moment|sec|second|hour|while|town|work|school|street|road|pavement|corner|shops?|front|car park|bus stop|station|\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|eleven\b|twelve\b|a\b|an\b|about|around|after|before|soon|now|later|then|there|here)/;
export function namedPhrase(text) {
  const t = String(text || '').toLowerCase().replace(/[!?,;:]+/g, ' . ');
  const m = /\b(?:meet(?: me| up| you)?|see (?:me|you)|come|pop|head|get|walk|join me)(?: (?:down|over|up|along|round))?(?: (?:to|at|by|outside|in|near|on))(?: (?:to|at|by))? (the |that |this )?([a-z' &]+?)(?= at\b| for\b| in\b| on\b| tonight| tomorrow| later| now| around| about| after| before| by\b| \.|$)/.exec(t);
  if (!m) return null;
  let w = m[2].trim().split(/\s+/).slice(0, 4).join(' ');
  if (!w || STOP.test(w) || w.length < 3) return null;
  return `${m[1] ? 'the ' : ''}${w}`;
}

// ── who knows what ──
const OBSCURE = new Set(['office', 'outfitters', 'boutique', 'hospiceshop', 'lifeboatshop', 'vet', 'gym', 'newsagent', 'nell_home']);
const KIDS = new Set(['park', 'pier', 'promenade', 'school', 'square', 'cornershop', 'chippy', 'cafe', 'bakery', 'library', 'church', 'station', 'hospital', 'supermarket', 'marina', 'market', 'airport', 'townhall', 'police', 'firestation']);
// a few adults (about one in six) never notice the little shops; teens half of them
export const lowKnow = (npc) => !!npc && !has(npc, 'nosy', 'gossip') && ((npc.age ?? 30) < 18 ? hsh(npc.id + 'k') % 2 === 0 : hsh(npc.id + 'k') % 100 < 17);
const closeTo = (ctx, npc, other) => {
  if (!other) return false; if (other === npc) return true; if (other.home && other.home === npc.home) return true;
  const P = ctx.phones?.people; try { if (P?.family?.(npc.id)?.includes(other) || P?.friends?.(npc.id)?.includes(other)) return true; } catch {}
  const r = npc.rel?.get?.(other.id); return !!(r && ((r.aff ?? 0) > 15 || r.kind === 'family' || r.kind === 'partner' || (r.kind === 'neighbour' && r.aff > 0)));
};
export function knows(ctx, npc, place) {
  if (!npc || !place) return true;
  if (['theirs', 'mine', 'here', 'spot', 'street'].includes(place.kind) || place.address || place.code) return true;
  const id = place.id;
  if (id === npc.home || id === npc.workPlace || id === npc.work) return true;
  if (place.of) return closeTo(ctx, npc, ctx.npcs?.get?.(place.of.id) || (ctx.npcs?.list || []).find((o) => o.id === place.of.id)) || (has(npc, 'nosy', 'gossip') && (npc.relationshipWithPlayer ?? 0) > -50);
  const p = findPlace(ctx, id);
  if (p && (p.type === 'residence' || p.type === 'home')) return true; // a house: they can find a front door
  if ((npc.age ?? 30) < 13) return KIDS.has(id);
  if (OBSCURE.has(id)) return !lowKnow(npc) && !(id === 'office' && (npc.age ?? 30) < 18);
  return true;
}
const SHORT = { pub: 'The Stopped Clock', cafe: 'Kettle & Crumb', square: 'Clock Square', supermarket: 'Tidemark' };
export function placeIdsFor(ctx, npc) {
  const ids = allPlaces(ctx).filter((p) => p.id !== 'home' && p.id !== 'nell_home' && knows(ctx, npc, { id: p.id, kind: 'building' }));
  return `${ids.map((p) => `${p.id} (${SHORT[p.id] || p.name})`).join(', ')}, here (where the stranger is right now), their_home (the stranger's flat, Flat 3 Alma Terrace), my_home (your own home), or a map code they sent you like ///gull.anchor.toffee`;
}
