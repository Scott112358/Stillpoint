// How the town describes you. The story was written around "the stranger in the red coat"; the player can dress
// however they like (character creator, wardrobe), so nothing NPCs say or remember may assume a coat:
//  • live speech and prompts describe what you are wearing RIGHT NOW (outfit(), wearing(), fixCoat())
//  • memories never bake clothing in (neutral()): you are "the stranger" in what people remember, so a memory from
//    before you changed can't make someone think you're still in that coat.
// Getters are installed lazily: main.js sets the short phrase (player.appearanceText); npc init calls install(ctx)
// for the look itself (player.appearance) and the full description (player.appearanceDetail).
let getter = () => null;
let lookGetter = () => null;
let detailGetter = () => null;

export function setPlayerDescriber(fn) { getter = fn; }
export function install(ctx) {
  lookGetter = () => ctx.player?.appearance || null;
  detailGetter = () => ctx.player?.appearanceDetail || null;
}
// the player's look object ({coat, coatColor, top, ...}) or null when there is no player module
export function look() { try { return lookGetter() || null; } catch { return null; } }
export function hasCoat() { const l = look(); return !!l && l.coat && l.coat !== 'none'; }
// the signature look the story was written for: a long coat in a red
export function redCoat() { const l = look(); return hasCoat() && /red/.test(outfit()); }

// the most visible garment, e.g. "long deep red coat", "navy parka", "teal hoodie" (no article)
export function outfit() {
  let s = null; try { s = getter(); } catch {}
  return String(s || 'ordinary clothes').replace(/^an?\s+/i, '');
}
// everything someone could see: "no coat; a cream jumper, navy trousers and brown boots; a cream scarf; a satchel"
export function wearing() {
  let s = null; try { s = detailGetter(); } catch {}
  return s || (look() ? outfit() : 'ordinary clothes');
}

// Swap any "red coat" phrasing in a live line for what they are wearing now. Leaves other text alone.
export function fixCoat(text) {
  if (typeof text !== 'string' || !/red coat/i.test(text)) return text;
  const o = outfit(), short = o.replace(/^long /, '');
  return text
    .replace(/\b(a |the )?long deep[- ]red coat\b/gi, (m, art) => `${art || ''}${o}`)
    .replace(/\b(a |the )?long red coat\b/gi, (m, art) => `${art || ''}${o}`)
    .replace(/\b(a |the )?deep[- ]red coat\b/gi, (m, art) => `${art || ''}${o}`)
    .replace(/\bred coat\b/gi, short);
}
// Strip clothing from text that will be KEPT (memories, gossip): "the stranger in the red coat pulled Nell back" ->
// "the stranger pulled Nell back"; "Someone in a red coat was right there" -> "Someone was right there".
export function neutral(text) {
  if (typeof text !== 'string' || !/coat/i.test(text)) return text;
  return text
    .replace(/\b(stranger|one|someone|somebody|person|them|they)\s+in\s+(a|the|that)\s+(long\s+)?(deep[- ])?red\s+coat\b/gi, (m, who) => (/^one$/i.test(who) ? 'stranger' : who))
    .replace(/\b(somebody|someone)\s+in\s+a\s+(long\s+)?(deep[- ])?red\s+coat\b/gi, '$1')
    .replace(/\bthat\s+red\s+coat\b/gi, 'that stranger')
    .replace(/\bthe\s+red\s+coat\s+person\b/gi, 'the stranger')
    .replace(/\b(the|a)\s+(long\s+)?(deep[- ])?red\s+coat\b/gi, 'the stranger')
    .replace(/\bred coat\b/gi, 'stranger');
}
