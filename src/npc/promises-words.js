import { villageName } from '../core/village-name.js';
// Arrangements: the offline words for a place nobody can find. "Where's that? Never heard of it. Send me the map
// code?" Places that don't exist in Merrowby (place.unknown 'nowhere'), real places this person has never noticed
// ('npc'), and a friend's house they don't know (place.of = that person).
const pick = (key, a) => { let h = 2166136261; for (const c of String(key)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return a[h % a.length]; };
const has = (n, ...t) => t.some((x) => n.traits?.includes(x));
const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : s);

export function unknownLine(npc, place, key) {
  const name = place?.name || 'there', bare = name.replace(/^(the|that|this) /, '');
  if (place?.of) return pick(key, [`I don't actually know where ${place.of.first} lives. Send me the map code?`, `Which house is ${place.of.first}'s? Send me the map code and I'll find it.`]);
  if (place?.unknown === 'nowhere') {
    if (has(npc, 'grumpy', 'blunt')) return `There's no ${bare} in ${villageName()}. Send me the map code if you want me to find you.`;
    return pick(key, [`Where's ${name}? Never heard of it. Send me the map code?`, `${cap(name)}? There's no ${bare} in ${villageName()}, love. Send me the map code and I'll find you.`, `Not sure where you mean. There's no ${bare} round here. Send us the map code?`]);
  }
  return pick(key, [`Where's ${name}? Don't think I know it. Send me the map code?`, `${cap(name)}? You'll have to send me the map code, I've no idea where that is.`, `I don't know ${name}, sorry. Send me the map code?`]);
}
