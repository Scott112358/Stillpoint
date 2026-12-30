import { villageText } from '../core/village-name.js';
// Clothing catalogue: garment templates, item ids, prices, and the mapping between a garment and how it looks on the
// player (player/appearance.js fields) and on an NPC (npc/look.js fields). Pure data and helpers, no ctx.
//
// Item ids: `cl.<template>.<hex6>`, e.g. `cl.woolcoat.9c1a2c` (the player's signature long deep red coat).
// Every garment is GOODS[id] = { cat: 'clothing', sub, tmpl, tier, wear, cost, name, icon, desc } and, so the player's
// bag can wear it, ITEMS[id] = { id, name, icon, desc, wear } (player/needs.js). `sub` is the slot the ECONOMY
// builder's charts group by: top | coat | legs | shoes | accessory | bag. ensureGarment(id) registers any id on demand
// (a donated coat in a colour no shop stocks).

// tier: basic (Tidemark Supermarket), fashion (Driftwood Clothing), outfit (Quayside Outfitters). base = new price (£).
// style = the player's appearance option for that slot. len = NPC coat length. who: 'f' | 'm' | undefined (anyone).
// life = how long it lasts (1 = average): wear-out multiplier. cols = the colourways shops stock.
export const TEMPLATES = {
  // Tidemark basics
  tee:        { sub: 'top', style: 'shirt', tier: 'basic', base: 4, name: 'T-shirt', icon: '👕', life: 0.7, cols: ['#f3ede2', '#2b3a4f', '#3a3d42', '#b5543c'], desc: 'Cotton, two for £7 if you can find a second one in your size.' },
  sweat:      { sub: 'top', style: 'jumper', tier: 'basic', base: 9, name: 'Sweatshirt', icon: '👕', life: 0.8, cols: ['#5b6f7f', '#2e5a43', '#d8cbb0'], desc: 'Grey marl, or a colour the label calls "forest". Bobbles by March.' },
  hoodie:     { sub: 'top', style: 'hoodie', tier: 'basic', base: 12, name: 'Hoodie', icon: '🧥', life: 0.8, cols: ['#3a3d42', '#2b3a4f', '#9b3d3d'], desc: 'Kangaroo pocket, drawstrings that will be lost in the first wash.' },
  joggers:    { sub: 'legs', style: 'trousers', tier: 'basic', base: 8, name: 'Joggers', icon: '👖', life: 0.7, cols: ['#3a3d42', '#2b3a4f'], desc: 'Elasticated. For the school run and nothing more ambitious.' },
  basicjeans: { sub: 'legs', style: 'jeans', tier: 'basic', base: 12, name: 'Jeans', icon: '👖', life: 0.8, cols: ['#3b4f73', '#25324a'], desc: 'Regular fit, regular denim, regular price.' },
  raincoat:   { sub: 'coat', style: 'short', tier: 'basic', base: 18, name: 'Rain jacket', icon: '🧥', life: 0.8, len: 0.4, cols: ['#2f6f7a', '#e0b030', '#3a3f4a'], desc: 'Packs into its own pocket. Will not pack back into it.' },
  plimsolls:  { sub: 'shoes', style: 'trainers', tier: 'basic', base: 10, name: 'Canvas trainers', icon: '👟', life: 0.6, cols: ['#e9e6e0', '#2b3a4f'], desc: 'White for exactly one day.' },
  wellies:    { sub: 'shoes', style: 'wellies', tier: 'basic', base: 12, name: 'Wellies', icon: '🥾', life: 1.0, cols: ['#2f6f4a', '#2b3a4f'], desc: 'For the beach at low tide and the back garden at any tide.' },
  bobble:     { sub: 'accessory', style: 'beanie', tier: 'basic', base: 4, name: 'Beanie', icon: '🧢', life: 0.9, cols: ['#9c1a2c', '#2b3a4f', '#d29a3e'], desc: 'Acrylic. Warm enough, itchy enough.' },
  // Driftwood Clothing (high-street fashion)
  woolcoat:   { sub: 'coat', style: 'long', tier: 'fashion', base: 65, name: 'Wool coat', icon: '🧥', life: 1.4, len: 0.6, cols: ['#9c1a2c', '#2b3a4f', '#c9a46a', '#3a3f4a', '#6e4a6a'], desc: 'Long, warm, well cut. The kind of coat people remember.' },
  denimjkt:   { sub: 'coat', style: 'short', tier: 'fashion', base: 40, name: 'Denim jacket', icon: '🧥', life: 1.3, len: 0.36, cols: ['#4d6890', '#25324a'], desc: 'Faded at the seams on purpose. Looks better in a year.' },
  knit:       { sub: 'top', style: 'jumper', tier: 'fashion', base: 30, name: 'Knitted jumper', icon: '🧶', life: 1.1, cols: ['#f0e4c6', '#8fa58a', '#d29a3e', '#2f6f7a'], desc: 'Chunky cable knit. Smells faintly of the shop.' },
  shirt:      { sub: 'top', style: 'shirt', tier: 'fashion', base: 25, name: 'Shirt', icon: '👔', life: 1.0, cols: ['#ffffff', '#88a9c7', '#e7a9b8'], desc: 'Crisp cotton, one button too many at the collar.' },
  blouse:     { sub: 'top', style: 'blouse', tier: 'fashion', base: 22, name: 'Blouse', icon: '👚', life: 1.0, who: 'f', cols: ['#f3ede2', '#c97a9a', '#3f7f8c'], desc: 'Soft, floaty, a small print of something that might be swallows.' },
  slimjeans:  { sub: 'legs', style: 'jeans', tier: 'fashion', base: 35, name: 'Slim jeans', icon: '👖', life: 1.1, cols: ['#2c3c5a', '#1f2430', '#7f93b3'], desc: 'Dark indigo. Sit down carefully the first week.' },
  chinos:     { sub: 'legs', style: 'trousers', tier: 'fashion', base: 30, name: 'Chinos', icon: '👖', life: 1.1, cols: ['#c9b28a', '#2b3a4f', '#2f4a3a'], desc: 'Smart enough for the bank, casual enough for the pub after.' },
  skirt:      { sub: 'legs', style: 'skirt', tier: 'fashion', base: 28, name: 'Skirt', icon: '👗', life: 1.1, who: 'f', cols: ['#2b3a4f', '#9c1a2c', '#5a4632'], desc: 'Knee length, a swishy hem. Tights not included.' },
  brogues:    { sub: 'shoes', style: 'shoes', tier: 'fashion', base: 45, name: 'Leather shoes', icon: '👞', life: 1.3, cols: ['#5a3d28', '#17120f'], desc: 'Polished. They will pinch until they don\'t.' },
  sneakers:   { sub: 'shoes', style: 'trainers', tier: 'fashion', base: 50, name: 'Trainers', icon: '👟', life: 1.0, cols: ['#e9e6e0', '#17120f', '#c2593b'], desc: 'The ones everyone under thirty has. Now you do too.' },
  woolscarf:  { sub: 'accessory', style: 'scarf', tier: 'fashion', base: 15, name: 'Scarf', icon: '🧣', life: 1.3, cols: ['#f0e4c6', '#9c1a2c', '#2f6f7a', '#d29a3e'], desc: 'Lambswool. Long enough to wrap twice against the sea wind.' },
  satchel:    { sub: 'bag', style: 'satchel', tier: 'fashion', base: 38, name: 'Leather satchel', icon: '👜', life: 1.5, cols: ['#7b5538', '#3a2a20'], desc: 'Two buckles, room for a paperback and most of a life.' },
  // Quayside Outfitters (outdoor and workwear)
  waxed:      { sub: 'coat', style: 'short', tier: 'outfit', base: 120, name: 'Waxed jacket', icon: '🧥', life: 2.0, len: 0.46, cols: ['#2f4a3a', '#5a4632', '#2b3a4f'], desc: 'Waxed cotton, cord collar. Rewax every autumn and it will outlive you.' },
  parka:      { sub: 'coat', style: 'parka', tier: 'outfit', base: 95, name: 'Parka', icon: '🧥', life: 1.7, len: 0.52, cols: ['#3a3f4a', '#2f4a3a', '#e0b030'], desc: 'Fishtail hem, fur-trimmed hood. Built for the prom in January.' },
  gansey:     { sub: 'top', style: 'jumper', tier: 'outfit', base: 60, name: "Fisherman's jumper", icon: '🧶', life: 2.0, cols: ['#2b3a4f', '#f0e4c6', '#3a3d42'], desc: 'Oiled wool, a tight knit. Each village had its own pattern, once.' },
  fleece:     { sub: 'top', style: 'hoodie', tier: 'outfit', base: 35, name: 'Fleece', icon: '🧥', life: 1.4, cols: ['#3f7f8c', '#c2593b', '#3a3d42'], get desc() { return villageText('Zip neck, warm as toast, picks up every dog hair in Merrowby.'); } },
  worktrous:  { sub: 'legs', style: 'trousers', tier: 'outfit', base: 38, name: 'Work trousers', icon: '👖', life: 1.8, cols: ['#3a3d42', '#5a4632', '#2f4a3a'], desc: 'Reinforced knees, a pocket for everything, a hammer loop for optimists.' },
  boots:      { sub: 'shoes', style: 'boots', tier: 'outfit', base: 85, name: 'Walking boots', icon: '🥾', life: 2.0, cols: ['#7b5538', '#35261e'], desc: 'Leather, waterproof, half a size up for thick socks.' },
  welliesx:   { sub: 'shoes', style: 'wellies', tier: 'outfit', base: 35, name: 'Wellington boots', icon: '🥾', life: 1.8, cols: ['#2f6f4a', '#17120f'], desc: 'Proper rubber. Smell like a garage, keep out the whole North Sea.' },
  woolhat:    { sub: 'accessory', style: 'beanie', tier: 'outfit', base: 14, name: 'Wool hat', icon: '🧢', life: 1.6, cols: ['#2b3a4f', '#9c1a2c', '#2f4a3a'], desc: 'Ribbed, turned-up brim. Every fisherman on the quay has one.' },
  canvasbag:  { sub: 'bag', style: 'satchel', tier: 'outfit', base: 45, name: 'Canvas bag', icon: '👜', life: 1.8, cols: ['#6b6255', '#2f4a3a'], desc: 'Waxed canvas, leather straps. Holds a flask, a map and a sandwich.' },
  // not sold new: things people already have (still yours, still donatable)
  specs:      { sub: 'accessory', style: 'glasses', tier: 'own', base: 0, name: 'Glasses', icon: '👓', life: 3, cols: [], nosale: true, desc: 'Your own prescription. Nobody else will want them.' },
};
export const TIER_SHOP = { basic: 'supermarket', fashion: 'boutique', outfit: 'outfitters' };
const COST = { basic: 0.42, fashion: 0.4, outfit: 0.5, own: 0.5 };
// what a slot + style is when nobody remembers the label (derived from a look)
export const DEFAULT_TMPL = {
  coat: { long: 'woolcoat', short: 'raincoat', parka: 'parka' },
  top: { jumper: 'knit', shirt: 'shirt', hoodie: 'hoodie', blouse: 'blouse' },
  legs: { trousers: 'chinos', jeans: 'basicjeans', skirt: 'skirt' },
  shoes: { boots: 'boots', trainers: 'sneakers', shoes: 'brogues', wellies: 'wellies' },
  accessory: { scarf: 'woolscarf', beanie: 'bobble', glasses: 'specs' },
  bag: { satchel: 'satchel' },
};
export const SLOTS = ['coat', 'top', 'legs', 'shoes', 'accessory', 'bag'];

const hex6 = (c) => String(c || '#888888').replace('#', '').toLowerCase().slice(0, 6).padEnd(6, '0');
export const garmentId = (tmpl, color) => `cl.${tmpl}.${hex6(color)}`;
export const isGarment = (id) => typeof id === 'string' && id.startsWith('cl.');
export function parseGarment(id) {
  if (!isGarment(id)) return null; const [, tmpl, hx] = id.split('.'); const T = TEMPLATES[tmpl]; if (!T || !/^[0-9a-f]{6}$/.test(hx || '')) return null;
  return { id, tmpl, T, color: `#${hx}` };
}

// "deep red", "navy", "cream": a colour as people say it (same rules as player/appearance.js colourName)
export function colourName(hex) {
  const c = parseInt(String(hex).slice(1), 16), r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510;
  if (mx - mn < 24) return l < 0.22 ? 'black' : l < 0.45 ? 'dark grey' : l < 0.75 ? 'grey' : l < 0.92 ? 'cream' : 'white';
  let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h = (h * 60 + 360) % 360;
  if (l > 0.78 && mx - mn < 64) return h < 70 || h >= 330 ? 'cream' : h < 200 ? 'pale green' : 'pale blue';
  if (h >= 20 && h < 50 && l > 0.5 && mx - mn < 110) return 'camel'; // (clothes words: camel, plum)
  if (h >= 285 && h < 345 && l < 0.42) return 'plum';
  return h < 15 || h >= 345 ? (l < 0.3 ? 'deep red' : 'red') : h < 40 ? (l < 0.45 ? 'brown' : 'orange') : h < 65 ? (l < 0.45 ? 'olive' : 'yellow') : h < 160 ? 'green' : h < 200 ? 'teal' : h < 250 ? (l < 0.3 ? 'navy' : 'blue') : h < 290 ? 'purple' : 'pink';
}
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// full description of one garment id (null if the id is not a garment)
export function garment(id) {
  const g = parseGarment(id); if (!g) return null; const T = g.T;
  const col = colourName(g.color);
  return { id, tmpl: g.tmpl, sub: T.sub, style: T.style, tier: T.tier, color: g.color, colour: col, name: T.nosale ? T.name : `${cap1(col)} ${T.name.toLowerCase().replace(/^fisherman's/, "fisherman's")}`,
    icon: T.icon, desc: T.desc, base: T.base, life: T.life || 1, len: T.len, who: T.who || null, nosale: !!T.nosale };
}
// the second-hand price a charity shop puts on it: £1 to £8, to the nearest 50p
export function secondHand(id) { const g = garment(id); if (!g) return 2; return Math.max(1, Math.min(8, Math.round((g.base * 0.11 + 0.9) * 2) / 2)); }

// Register a garment in GOODS (econ) and ITEMS (the player's bag). Idempotent. Returns the GOODS entry.
export function ensureGarment(GOODS, ITEMS, id) {
  if (GOODS[id]) { if (ITEMS && !ITEMS[id]) { const G = GOODS[id]; ITEMS[id] = { id, name: G.name, icon: G.icon, desc: G.desc, wear: G.wear }; } return GOODS[id]; }
  const g = garment(id); if (!g) return null;
  const wear = { sub: g.sub, style: g.style, color: g.color, tmpl: g.tmpl, len: g.len || null };
  GOODS[id] = { cat: 'clothing', sub: g.sub, tmpl: g.tmpl, tier: g.tier, wear, cost: COST[g.tier] ?? 0.45, name: g.name, icon: g.icon, desc: g.desc };
  if (ITEMS && !ITEMS[id]) ITEMS[id] = { id, name: g.name, icon: g.icon, desc: g.desc, wear };
  return GOODS[id];
}
// A shop's clothing lines: [[id, price, cap], ...] for every template of a tier in each of its colours.
export function stockLines(tier, cap = 3, mult = 1) {
  const out = [];
  for (const [k, T] of Object.entries(TEMPLATES)) if (T.tier === tier && !T.nosale) for (const c of T.cols) out.push([garmentId(k, c), Math.round(T.base * mult * 100) / 100, cap]);
  return out;
}

// ── looks ─────────────────────────────────────────────
// Player appearance (player/appearance.js sanitizeLook shape) -> the garment it wears in a slot (null = none).
export function playerSlotId(look, sub, known) {
  if (!look) return null;
  const f = { coat: ['coat', 'coatColor'], top: ['top', 'topColor'], legs: ['legs', 'legsColor'], shoes: ['shoes', 'shoesColor'], accessory: ['accessory', 'accessoryColor'], bag: ['bag', null] }[sub];
  const style = look[f[0]]; if (!style || style === 'none') return null;
  const color = f[1] ? look[f[1]] : '#7b5538';
  const k = known && parseGarment(known);
  if (k && k.T.sub === sub && k.T.style === style && (sub === 'bag' || k.color === String(color).toLowerCase())) return known; // the label you bought it under
  const tmpl = DEFAULT_TMPL[sub]?.[style]; return tmpl ? garmentId(tmpl, color) : null;
}
// The appearance fields that wearing this garment sets.
export function playerFields(id) {
  const g = garment(id); if (!g) return null;
  switch (g.sub) {
    case 'coat': return { coat: g.style, coatColor: g.color };
    case 'top': return { top: g.style, topColor: g.color };
    case 'legs': return { legs: g.style, legsColor: g.color };
    case 'shoes': return { shoes: g.style, shoesColor: g.color };
    case 'accessory': return { accessory: g.style, accessoryColor: g.color };
    case 'bag': return { bag: 'satchel' };
  }
  return null;
}
// what taking a slot off leaves (only these can be taken off; tops, legs and shoes are swapped)
export const PLAYER_OFF = { coat: { coat: 'none' }, accessory: { accessory: 'none' }, bag: { bag: 'none' } };

// NPC look (npc/look.js makeLook shape) -> the garment it wears in a slot (null = none)
export function npcSlotId(look, sub) {
  if (!look) return null;
  switch (sub) {
    case 'coat': return look.coat ? garmentId(look.coat.len >= 0.55 ? 'woolcoat' : look.coat.len >= 0.48 ? 'parka' : 'raincoat', look.coat.color) : null;
    case 'top': return look.top ? garmentId(look.kid || look.teen ? 'sweat' : 'knit', look.top) : null;
    case 'legs': return look.skirt ? garmentId('skirt', look.skirt.color) : look.legs && look.legs !== look.skin ? garmentId(/^#(3b4f73|2c3c5a|4d6890|25324a|5e7397)$/i.test(look.legs) ? 'basicjeans' : 'chinos', look.legs) : null;
    case 'shoes': return look.shoes ? garmentId(look.shoeKind === 'boot' ? 'boots' : look.shoeKind === 'trainer' ? 'sneakers' : 'brogues', look.shoes) : null;
    case 'accessory': return look.scarf ? garmentId('woolscarf', look.scarf) : look.hat === 'beanie' || look.hat === 'bobble' ? garmentId('bobble', look.hatColor) : null;
    case 'bag': return look.bag === 'shoulder' ? garmentId('satchel', look.bagColor) : null;
  }
  return null;
}
// Put a garment on an NPC look (mutates it). Returns false if this outfit can't show that slot.
const UNIFORM = new Set(['police', 'scrubs', 'vetscrubs', 'doctor', 'rail', 'hivis', 'builder', 'postie', 'fisher', 'baker', 'uniform']);
const NO_COAT = new Set(['apron', 'bar', 'sport']);
export function canShow(look, sub) {
  const o = look?.outfit; if (UNIFORM.has(o)) return sub === 'accessory' && o !== 'police' || sub === 'bag' && o !== 'police';
  if (NO_COAT.has(o) && sub === 'coat') return false;
  if (o === 'suit' && (sub === 'top' || sub === 'legs')) return false;
  return true;
}
export function dressNpc(look, id) {
  const g = garment(id); if (!g || !look || !canShow(look, g.sub)) return false;
  switch (g.sub) {
    case 'coat': look.coatStyle=g.style;look.coat = { len: g.len || 0.45, color: g.color }; break;
    case 'top': look.top = g.color; look.topStyle=g.style;look.pattern='plain'; break;
    case 'legs':
      look.legStyle=g.style;
      if (g.style === 'skirt') { const tights = look.skirt ? look.legs : '#2a2a2e'; look.skirt = { len: 0.4, color: g.color }; look.legs = tights; }
      else { look.skirt = null; look.legs = g.color; if (look.legsKind === 'shorts') look.shortsLegs = g.color; }
      break;
    case 'shoes': look.footStyle=g.style;look.shoes = g.color; look.shoeKind = g.style === 'boots' || g.style === 'wellies' ? 'boot' : g.style === 'trainers' ? 'trainer' : 'shoe'; break;
    case 'accessory':
      if (g.style === 'scarf') look.scarf = g.color;
      else if (g.style === 'beanie') { look.hat = 'beanie'; look.hatColor = g.color; }
      else if (g.style === 'glasses') look.glasses = g.color;
      break;
    case 'bag': look.bag = 'shoulder'; look.bagColor = g.color; break;
  }
  return true;
}
