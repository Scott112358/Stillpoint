import { villageText } from '../core/village-name.js';
// Arrangements, part 1: reading what the player is asking for. Pure parsing, no side effects.
//  • requestOf(text)   → what kind of thing they want: meet / go_home / wait_here / tell / cancel / accept / refuse
//  • whenOf(text, now) → an absolute game time ("7", "7pm", "half 6", "quarter to 8", "19:30", "in an hour",
//                        "tomorrow at noon", "now"), or null
//  • placeOf(ctx, npc, text, playerPos) → a real place: a layout place, "here" (the player's spot), the player's flat,
//                        the person's own home
//  • placeById(...)    → the same from an AI place id ("pub", "here", "their_home", "my_home")
//  • gridPlace(ctx, code) → a map code ///gull.anchor.toffee as a place (named after a building if it's inside one)
//  • hourWords(h)      → "half six", "seven", "quarter past eight": how people say times out loud
// The full vocabulary (every layout place and world-only shop, streets, addresses, "Jess's house") is places-vocab.js.
import { findPlace, matchPlace, streetSpot, personHome, allPlaces } from './places-vocab.js';
import { find as findCode, decode as decodeCode } from '../core/gridcode.js';
const DAY = 86400;
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const num = (s) => (NUM[s] ?? +s);
const NUMW = '(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';

// place words → layout ids. Order matters: "clock square" before "the clock" (the pub).
const PLACE_WORDS = [
  ['square', /\b(clock square|the square|clock tower)\b/],
  ['townhall', /\btown hall\b/],
  ['pub', /\b(stopped clock|the clock|pub|pints?|drinks?|beers?|the local|bevvy|bevvies)\b/],
  ['cafe', /\b(kettle|crumb|caf[eé]|coffee|cuppa|brew)\b/],
  ['bakery', /\b(bakery|rise bakery)\b/],
  ['cornershop', /\b(corner ?shop|patel'?s?)\b/],
  ['park', /\b(park|mill pond|the pond)\b/],
  ['pier', /\bpier\b/],
  ['promenade', /\b(prom|promenade|sea ?front|beach|the front)\b/],
  ['marina', /\b(marina|harbour)\b/],
  ['library', /\blibrary\b/], ['market', /\b(covered )?market\b/], ['church', /\b(church|st brendan'?s?)\b/],
  ['station', /\b(train station|the station|merrowby central)\b/], ['gym', /\b(gym|ironworks)\b/], ['bank', /\bbank\b/],
  ['hospital', /\b(hospital|st agnes)\b/], ['school', /\b(school gates?|the school|academy)\b/], ['vet', /\bvets?\b/],
];
export const VENUES = new Set(['pub', 'cafe', 'bakery']); // somewhere you sit down together
export const OUTDOORS = new Set(['park', 'pier', 'promenade', 'marina', 'square', 'here']);

const CANT_MEET = /\b(can'?t|cannot|won'?t|wouldn'?t|unable to|not able to|not going to|don'?t want to|no longer able to|couldn'?t) (possibly )?(meet|make|come|do|see|go)\b/;
const NOT_MEET = /\b(nice|pleased|good|lovely|great) to meet|\bmet (you|before)|\bwe('ve)? met\b|\bmeet(ing)? (your|my) (mum|dad|wife|husband|family)\b/i;
const MEET = [
  /\b(meet(ing)?|meet up|meet me|catch up|hang out|join me|see you at|see me at)\b/i,
  /\b(?:(?:come|pop|head|walk) (?:round|over|down|up|along|here|with me)|get (?:round|over|down|along|here)|(?:come|pop|head|walk|get)(?: (?:down|over|up|along))? to (?!work\b|school\b|bed\b|know\b|grips\b|be\b|see\b|do\b|have\b|go\b|sleep\b|mine\b|the (?:point|end|bottom)\b)|(?:come|pop|head|walk|get) and (?:see|meet|find))/i,
  /\b(fancy|want to|wanna|shall we|let'?s|how about|up for|are you free)\b.*\b(pint|drink|coffee|cuppa|brew|walk|chips|bite|lunch|dinner|meet(ing)?|catch up)\b/i,
  /\b(can|could|will|would) you\b.*\b(come|meet|be at|pop)\b/i,
  /\bcome (now|quick|here|over|round)\b/i,
];

// what the player is asking for (null = nothing practical)
export function requestOf(text, { names = [], offer = false, open = false } = {}) {
  const t = ` ${String(text || '').toLowerCase()} `;
  if (open && /\b(can'?t (make it|come|do (it|tonight|that)|meet|see you)|cannot (make it|meet)|won'?t (make it|be able to meet)|cancel|call (?:it|that|this) off|call off (?:our|the) (?:meeting|plans?|date)|not coming|rain ?check|won'?t make it|have to bail)\b/.test(t)) return { do: 'cancel' };
  if (offer && /^\s*(yes|yeah|yep|yup|ok|okay|sure|deal|go on|fine|perfect|great|lovely|sounds good|see you (then|there)|that works|done|alright|aye|cool|brilliant|works for me|i'?ll be there)\b/.test(t)) return { do: 'accept' };
  if (offer && /^\s*(no|nah|nope|can'?t|cannot|not really)\b/.test(t)) return { do: 'refuse' };
  const ASK = String.raw`(?:^\s*|[.,!?;]\s*|\b(?:please|can you|could you|will you|would you|just|and|then|go and|i want you to|i need you to|you should|you could|you can)\s+)`;
  const tell = new RegExp(String.raw`${ASK}(?:tell|text|message|ring|call) (\w+)(?: that| to)?\s+(.*)$`).exec(t) || new RegExp(String.raw`${ASK}let (\w+) know(?: that)?\s+(.*)$`).exec(t);
  if (tell && names.includes(tell[1]) && tell[1] !== 'me') return { do: 'tell', who: tell[1], msg: tell[2].trim().replace(/[?.!]+$/, '') };
  if (/(?:^\s*|[.,!?;]\s*|\b(?:you should|you'd better|you must|go on|just|please|why don'?t you|you need to|can you|could you|will you)\s+)(go|get|head) (on )?home\b(?! (safe|safely|ok|okay|alright|in one|without|before|after|by|when))/.test(t) && !/\bi'?m (going|heading|off) home|\bi (should|must|need to|have to) go home|\bgoing home\b.*\bme\b/.test(t)) return { do: 'go_home' };
  if (/\b(wait (here|for me|there|a (sec|minute|mo))|stay (here|put)|hang on here|don'?t (move|go anywhere))\b/.test(t)) return { do: 'wait_here', minutes: minutesOf(t) };
  if (CANT_MEET.test(t)) return null;                              // "sorry I can't meet tonight": not a request
  if (!NOT_MEET.test(t) && MEET.some((re) => re.test(t))) return { do: 'meet' };
  return null;
}
function minutesOf(t) { const m = /\bfor (\d+|ten|twenty|thirty|half an hour|an hour) ?(min|minutes|mins|hour)?/.exec(t); if (!m) return 20; if (/half an hour/.test(m[1])) return 30; if (/an hour/.test(m[1])) return 60; const n = { ten: 10, twenty: 20, thirty: 30 }[m[1]] ?? +m[1]; return Math.max(5, Math.min(90, /hour/.test(m[2] || '') ? n * 60 : n)); }

// "tomorrow", "friday", "next week", "later", "this weekend": words whenOf can't turn into a clock time (the NPC asks "when?")
export const VAGUE_WHEN = /\b(later|soon|sometime|some ?time|some ?day|one day|in a (bit|while)|next week|this week|this weekend|the weekend|at the weekend|weekend|at some point|when you'?re free|whenever|next month|next time|another time|after (the )?(kids|shift))\b/;
const WD = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const WD_RX = /\b(?:(next)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(?:on|this|next)\s+(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\b/;
const WD3 = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

// when: an absolute game time (worldSeconds) → { at } | { at, now:true } | { at, rel:true } | { dayOnly:true, dayAt } (a day with no
// hour: ask "what time?") | null. o.dayAt = the start of a day already agreed ("friday" earlier, now "7pm?"); the result carries dayAt
export function whenOf(text, nowWS, o = {}) {
  let t = ` ${String(text || '').toLowerCase().replace(/\b([ap])\.m\.?/g, '$1m').replace(/\bflat \d+\b|\b\d+\s*(metres|meters|quid|pounds|pence|mph|miles?|km|people|of us)\b|\b\d+[mp]\b/g, ' ')} `;
  t = t.replace(new RegExp(`\\b(?:till|until|til|before)\\s+(?:half |quarter (?:to|past) )?${NUMW}(?:[:.]\\d\\d)?\\s*(?:am|pm)?(?![a-z])`, 'g'), ' '); // "working till 6": a limit, not the time
  const dayStart = nowWS - (nowWS % DAY), nowH = (nowWS % DAY) / 3600, todayWd = Math.floor(nowWS / DAY) % 7;
  let m = /\bin (an|a|one|half an|a couple of|couple of|\d+(?:\.\d+)?|ten|twenty|fifteen|thirty|forty|forty five|five) ?(hours?|hrs?|minutes?|mins?)\b/.exec(t);
  if (m) { const w = m[1]; let n = /half/.test(w) ? 0.5 : /couple/.test(w) ? 2 : /^(an|a|one)$/.test(w) ? 1 : ({ ten: 10, twenty: 20, fifteen: 15, thirty: 30, forty: 40, 'forty five': 45, five: 5 }[w] ?? +w); if (/^h/.test(m[2])) n *= 60; if (/half/.test(w)) n = 30; return { at: nowWS + n * 60, rel: true }; }
  // which day: tomorrow, a weekday, or the one agreed already
  let dayAt = o.dayAt ?? null, named = dayAt != null, wd = false;
  if (/\btomorrow|tmrw|tmw\b/.test(t)) { dayAt = dayStart + DAY; named = true; }
  else if (!named && (m = WD_RX.exec(t))) {
    const wi = m[2] ? WD.indexOf(m[2]) : WD3.indexOf(m[3].slice(0, 3));
    let d = (wi - todayWd + 7) % 7; if (d === 0 && m[1]) d = 7;
    dayAt = dayStart + d * DAY; named = true; wd = true;
  }
  const evening = /\b(tonight|this evening|evening|after work|later on|later tonight|after (dinner|tea|supper))\b/.test(t);
  let h = null, ampm = null;
  if (/\b(noon|midday|lunch ?time)\b/.test(t)) h = 12;
  else if (/\bmidnight\b/.test(t)) h = 24;
  if (h == null && (m = new RegExp(`\\bhalf (?:past )?${NUMW}\\b`).exec(t))) h = num(m[1]) + 0.5;
  if (h == null && (m = new RegExp(`\\bquarter past ${NUMW}\\b`).exec(t))) h = num(m[1]) + 0.25;
  if (h == null && (m = new RegExp(`\\bquarter to ${NUMW}\\b`).exec(t))) h = num(m[1]) - 0.25;
  if (h == null && (m = /\b(\d{1,2})[:.]([0-5]\d)\s*(am|pm)?(?![a-z])/.exec(t))) { h = +m[1] + +m[2] / 60; ampm = m[3]?.[0] || null; }
  if (h == null && (m = new RegExp(`\\b${NUMW}\\s*(am|pm|o'?clock|ish)(?![a-z])`).exec(t))) { h = num(m[1]); ampm = /^[ap]/.test(m[2]) ? m[2][0] : null; }
  if (h == null && (m = new RegExp(`\\b(?:at|for|by|around|about|say|make it)\\s+${NUMW}\\b(?!\\s*(min|hour|people|of|quid|pound|year|st|nd|rd|th))`).exec(t))) h = num(m[1]);
  if (h == null && (m = new RegExp(`\\b(?:from|after)\\s+${NUMW}\\b(?!\\s*(min|hour|people|of|quid|pound|year))`).exec(t))) h = num(m[1]);
  if (h == null && (m = /^\s*(\d{1,2})(?:\s*(then|ok|okay|\?|!|\.))?\s*$/.exec(t))) h = +m[1];
  if (h != null && (h > 24 || h < 0)) h = null;
  let tod = false;
  if (h == null) {
    if (evening) h = 19.5; else if (/\bafter lunch\b|\bafternoon\b/.test(t)) h = 14; else if (/\bafter school\b/.test(t)) h = 16; else if (/\bafter breakfast\b|\bmorning\b/.test(t)) h = 10;
    if (h != null) tod = true;
  }
  if (h == null) {
    if (/\b(right now|now|straight away|asap|immediately|this minute|right away|come quick(ly)?)\b/.test(t) && !/\bnot (right )?now\b/.test(t)) return { at: nowWS, now: true };
    return named ? { dayOnly: true, dayAt } : null;
  }
  if (h >= 24) h = 23.98;
  if (ampm === 'p' && h < 12) h += 12; else if (ampm === 'a' && h >= 12) h -= 12;
  else if (!ampm && !tod && h < 12.99) {
    if (h < 1) h += 12;                                          // "quarter to one" is 12:45
    else if (evening && h === 12) h = 23.98;                     // "tonight at 12"
    else if (evening && h < 12) h += 12;
    else if (o.period && h >= 5 && h < 12) { if (o.period==='pm') h += 12; } // "do 7 instead" after a 6pm booking
    else if (o.pm && h >= 5 && h < 10) h += 12;                  // o.pm: a pint at "8" is 8pm
    else if (h < 7) h += 12;                                     // nobody means 6am
    else if (h < 12 && !named && h <= nowH) h += 12;             // 9 at 14:00 means 21:00
  }
  let at = (named ? dayAt : dayStart) + h * 3600;
  if (!named && at < nowWS - 900) at += DAY;                      // already gone today: the next one
  else if (wd && at < nowWS - 900) at += 7 * DAY;                // this Friday's hour has gone: next Friday
  return named ? { at, dayAt } : { at };
}

// "half six", "seven", "quarter past eight", "twenty to nine"
const WORDS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
export function hourWords(h) {
  h = ((h % 24) + 24) % 24; let m = Math.round((h % 1) * 60 / 5) * 5, H = Math.floor(h); if (m === 60) { m = 0; H++; }
  const w = (x) => WORDS[x % 12]; if (H === 12 && m === 0) return 'twelve'; if (H === 0 && m === 0) return 'midnight';
  if (m === 0) return w(H); if (m === 30) return `half ${w(H)}`; if (m === 15) return `quarter past ${w(H)}`; if (m === 45) return `quarter to ${w(H + 1)}`;
  return m < 30 ? `${m} past ${w(H)}` : `${60 - m} to ${w(H + 1)}`;
}
// "tonight at half six", "tomorrow at twelve", "now"
export function whenWords(at, nowWS) {
  if (at - nowWS < 300) return 'now';
  const d = Math.floor(at / DAY) - Math.floor(nowWS / DAY), h = (at % DAY) / 3600;
  const w = hourWords(h); const day = d >= 2 ? 'in a couple of days' : d === 1 ? 'tomorrow' : h >= 17 ? 'tonight' : h < 12 ? 'this morning' : 'this afternoon';
  return d === 0 && at - nowWS < 3600 ? `at ${w}` : `${day} at ${w}`;
}
export const clock = (at) => { const m = Math.round((at % DAY) / 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// ── places ───────────────────────────────────────────────────────────────────
const outward = (p) => (p.facing != null ? { x: Math.sin(p.facing), z: Math.cos(p.facing) } : { x: 0, z: 1 });
// the spot to wait at: just outside a door (a step to one side so nobody blocks it), or the middle of an outdoor place
function spotFor(p, side = 1) {
  if (p.entrance) { const o = outward(p); return { x: p.entrance.x + o.x * 0.9 - o.z * 1.3 * side, z: p.entrance.z + o.z * 0.9 + o.x * 1.3 * side }; }
  return { x: p.center.x, z: p.center.z };
}
export function placeFromLayout(ctx, id, kind) {
  const p = findPlace(ctx, id); if (!p) return null;
  return { id, name: villageText(p.name), kind: kind || (p.type === 'residence' || p.type === 'home' ? 'home' : p.entrance ? 'building' : 'outdoor'), venue: VENUES.has(id), outdoor: !p.entrance, ...spotFor(p) };
}
// a map code as a place: inside a building's footprint → that building (its door); in the sea → { sea: true }; else the spot
export function gridPlace(ctx, code) {
  const d = typeof code === 'string' ? decodeCode(code) : code; if (!d) return null;
  const inside = (p) => p.w && p.d && Math.abs(d.x - p.x) < p.w / 2 && Math.abs(d.z - p.z) < p.d / 2;
  const b = allPlaces(ctx).find((p) => p.entrance && inside(p)) || (ctx.layout?.RESIDENCES || []).find(inside);
  if (b) { const pl = placeFromLayout(ctx, b.id); if (pl) return { ...pl, code: d.code }; }
  const pier = ctx.world?.pier, onPier = pier && d.x >= pier.x0 - 1 && d.x <= pier.x1 + 1 && d.z <= pier.z1 + 1;
  if (d.z > (ctx.layout?.SEA_Z ?? 262) + 1.5 && !onPier) return { id: 'grid', sea: true, code: d.code, name: `the sea (${d.code})`, kind: 'spot', outdoor: true, x: d.x, z: d.z };
  let x = d.x, z = d.z; try { const q = ctx.world?.collide?.(x, z, 0.5); if (q && Number.isFinite(q.x)) { x = q.x; z = q.z; } } catch {}
  const near = ctx.layout ? herePlace(ctx, { x, z }).name : '';
  return { id: 'grid', name: `the spot you sent (${d.code})`, kind: 'spot', venue: false, outdoor: true, x, z, code: d.code, near };
}
// "here": the player's spot, named after the nearest place
export function herePlace(ctx, pos) {
  const L = ctx.layout; let best = null, bd = 45;
  for (const p of [...(L.ALL_PLACES || []), ...(L.RESIDENCES || [])]) { const q = p.entrance || p.center; if (!q) continue; const d = Math.hypot(q.x - pos.x, q.z - pos.z); if (d < bd) { bd = d; best = p; } }
  if (!best) { let bd2 = 160; for (const p of L.RESIDENCES || []) { const d = Math.hypot(p.entrance.x - pos.x, p.entrance.z - pos.z); if (d < bd2) { bd2 = d; best = p; } } } // at least the street
  const name = best ? (best.type === 'park' || best.type === 'square' || best.type === 'pier' || best.type === 'promenade' || best.type === 'marina' ? `in ${villageText(best.name)}` : best.type === 'residence' ? `on ${best.name.replace(/^\d+\s+/, '')}` : `outside ${villageText(best.name)}`) : 'in the middle of town';
  return { id: 'here', name, kind: 'here', venue: false, outdoor: true, x: pos.x, z: pos.z, near: best?.id || null };
}
export function placeById(ctx, npc, id, playerPos) {
  const raw = String(id || '').trim(); id = raw.toLowerCase().replace(/^the /, '');
  if (!id) return null;
  const code = findCode(raw) || (/^\/{0,3}[a-z]+\.[a-z]+\.[a-z]+$/.test(id) ? decodeCode(id) : null); if (code) return gridPlace(ctx, code);
  if (id === 'here' && playerPos) return herePlace(ctx, playerPos);
  if (/^(their_home|player_home|stranger_home|home_player|your_flat|player)$/.test(id)) return placeFromLayout(ctx, 'home', 'theirs');
  if (/^(my_home|npc_home|mine)$/.test(id)) return npc?.home ? { ...placeFromLayout(ctx, npc.home, 'mine'), mine: true } : null;
  if (id === 'home') return placeFromLayout(ctx, 'home', 'theirs');
  if (id.startsWith('street:')) return streetSpot(ctx, raw.slice(7));
  if (findPlace(ctx, id)) return placeFromLayout(ctx, id);
  const hit = PLACE_WORDS.find(([k, re]) => k === id || re.test(` ${id} `));
  if (hit) return placeFromLayout(ctx, hit[0]);
  const m = matchPlace(ctx, id, PLACE_WORDS); return m ? fromMatch(ctx, m) : null;
}
const fromMatch = (ctx, m) => (m.street ? streetSpot(ctx, m.street) : m.address ? { ...placeFromLayout(ctx, m.id), address: true } : placeFromLayout(ctx, m.id));
// a place named (or implied) in the player's words
export function placeOf(ctx, npc, text, playerPos) {
  const t = ` ${String(text || '').toLowerCase()} `;
  const code = findCode(text); if (code) return gridPlace(ctx, code);       // a map code beats every word in it
  if (/\b(my (flat|place|house|home|gaff)|round (to )?mine|to mine\b|at mine\b|flat 3|alma terrace)\b/.test(t)) return placeFromLayout(ctx, 'home', 'theirs');
  if (/\b(your (place|house|flat|home|gaff)|at yours|round yours|to yours)\b/.test(t)) return placeById(ctx, npc, 'my_home', playerPos);
  const ph = personHome(ctx, t);
  if (ph) {
    const who = ph.all.find((o) => o === npc) || ph.npc;
    if (who === npc) return placeById(ctx, npc, 'my_home', playerPos);
    const pl = placeFromLayout(ctx, who.home); if (pl) return { ...pl, name: `${who.first}'s (${pl.name})`, kind: 'home', of: { id: who.id, first: who.first } }; // (plain data: plans are saved)
  }
  const m = matchPlace(ctx, t, PLACE_WORDS); if (m) return fromMatch(ctx, m);
  if (/\b(here|where i am|this spot|right here|come here|over here)\b/.test(t) && playerPos) return herePlace(ctx, playerPos);
  if (/\bcome (round|over)\b/.test(t)) return placeFromLayout(ctx, 'home', 'theirs');
  return null;
}
// the old fixed list (the prompt now uses places-vocab placeIdsFor: every place this person knows)
export const PLACE_IDS = 'pub (The Stopped Clock), cafe (Kettle & Crumb), bakery, cornershop, park, pier, promenade, square (Clock Square), marina, library, market, church, station, gym, here (where the stranger is right now), their_home (the stranger\'s flat, Flat 3 Alma Terrace), my_home (your own home)';
