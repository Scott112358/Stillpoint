// Player appearance: the look shape, option lists, palettes, randomiser and the player hook.
//   look = { body, skin, hair, hairColor, top, topColor, coat, coatColor, legs, legsColor, tightsColor,
//            shoes, shoesColor, accessory, accessoryColor, bag, name }
// Colours are '#rrggbb' strings; everything else is an id from OPTIONS below.
// The default is the signature red coat (the story leans on it visually).
import { describeChanges } from '../wellbeing/appearance.js';
import { playerLaundry } from '../econ/laundry.js';
import { SLOTS, garment, playerSlotId, playerFields, PLAYER_OFF } from '../econ/clothes.js'; // pure garment data (shops round)

export const DEFAULT_LOOK = Object.freeze({
  body: 'male', skin: '#e3b594', hair: 'short', hairColor: '#2a1d17',
  face:'oval', eyeColor:'#69432b', brows:'natural', detail:'none', beard:'none', pattern:'plain',
  top: 'jumper', topColor: '#f0e4c6', coat: 'long', coatColor: '#9c1a2c',
  legs: 'trousers', legsColor: '#252a3a', tightsColor: '#2a2a33',
  shoes: 'boots', shoesColor: '#35261e', accessory: 'scarf', accessoryColor: '#f0e4c6', bag: 'satchel', name: 'You',
});

const o = (id, label) => ({ id, label });
export const OPTIONS = {
  body: [o('male', 'Male'), o('female', 'Female')],
  hair: {
    male: [o('short', 'Short'), o('crop', 'Crop'), o('swept', 'Swept'), o('curly', 'Curly'), o('spiky', 'Spiky'), o('long', 'Long'), o('afro', 'Afro'), o('buzz', 'Buzzcut'), o('bald', 'Bald')],
    female: [o('bob', 'Bob'), o('long', 'Long'), o('pony', 'Ponytail'), o('bun', 'Bun'), o('curly', 'Curly'), o('pixie', 'Pixie'), o('braid', 'Braid'), o('afro', 'Afro'), o('short', 'Short')],
  },
  face:[o('oval','Oval'),o('round','Round'),o('square','Square')],
  brows:[o('natural','Natural'),o('straight','Straight'),o('arched','Arched'),o('bold','Bold'),o('fine','Fine')],
  detail:[o('none','Clear'),o('freckles','Freckles'),o('mole','Beauty spot'),o('lines','Smile lines')],
  beard:[o('none','None'),o('stubble','Stubble'),o('tache','Moustache'),o('beard','Full beard')],
  pattern:[o('plain','Plain'),o('stripe','Breton stripe'),o('check','Check'),o('sprig','Sprigs')],
  coat: [o('long', 'Long coat'), o('short', 'Short jacket'), o('parka', 'Parka'), o('none', 'No coat')],
  top: [o('jumper', 'Jumper'), o('shirt', 'Shirt'), o('hoodie', 'Hoodie'), o('blouse', 'Blouse')],
  legs: [o('trousers', 'Trousers'), o('jeans', 'Jeans'), o('skirt', 'Skirt & tights')],
  shoes: [o('boots', 'Boots'), o('trainers', 'Trainers'), o('shoes', 'Shoes'), o('wellies', 'Wellies')],
  accessory: [o('scarf', 'Scarf'), o('beanie', 'Beanie'), o('glasses', 'Glasses'), o('none', 'None')],
  bag: [o('satchel', 'Satchel'), o('none', 'No bag')],
};

// Keep old hairstyle IDs valid. Both builds can use the entire collection.
const cuts=[...new Map([...OPTIONS.hair.male,...OPTIONS.hair.female,o('wavy','Waves'),o('side','Side part'),o('balding','Receding')].map(o=>[o.id,o])).values()];
OPTIONS.hair.male=OPTIONS.hair.female=cuts;
export const PALETTE = {
  eyes:['#34231e','#69432b','#9e733a','#638463','#367478','#5386b1','#8296ac','#9182ab'],
  skin: ['#f6d7c3', '#efc7aa', '#e3b594', '#d09a72', '#b57a53', '#8d5a3a', '#6b4029', '#47281a'],
  hair: ['#17120f', '#2a1d17', '#4a3324', '#7a4e2c', '#a8632e', '#c98c4a', '#e0c07a', '#b5b0a8', '#e6e2da', '#8c2f26', '#2f6f7a', '#a24a86'],
  coat: ['#9c1a2c', '#2b3a4f', '#5a4632', '#2f4a3a', '#c9a46a', '#3a3f4a', '#d9d2c3', '#b5543c', '#6e4a6a', '#2f6f7a', '#e0b030', '#c97a9a'],
  top: ['#f0e4c6', '#ffffff', '#2b3a4f', '#9c1a2c', '#8fa58a', '#3f7f8c', '#d29a3e', '#6e4a6a', '#3a3d42', '#88a9c7', '#b5543c', '#e7a9b8'],
  trousers: ['#252a3a', '#3a3d42', '#5a4632', '#6b6255', '#2f4a3a', '#7a6a50', '#1a1c20', '#8a2f2a'],
  jeans: ['#3b4f73', '#2c3c5a', '#4d6890', '#25324a', '#5e7397', '#7f93b3', '#1f2430', '#d9d5cc'],
  skirt: ['#2b3a4f', '#9c1a2c', '#3a3d42', '#6e4a6a', '#5a4632', '#2f6f7a', '#b5543c', '#d9d2c3'],
  tights: ['#2a2a33', '#17120f', '#5a4632', '#6e4a6a', '#9c1a2c', '#3b4f73', '#e3b594', '#d9d2c3'],
  shoes: ['#35261e', '#17120f', '#7b5538', '#e9e6e0', '#8a2f2a', '#2b3a4f', '#c9a46a', '#2f6f4a'],
  accessory: ['#f0e4c6', '#9c1a2c', '#2b3a4f', '#2f6f7a', '#d29a3e', '#3a3d42', '#6e4a6a', '#8fa58a'],
};
export const legsPalette = (legs) => (legs === 'skirt' ? PALETTE.skirt : legs === 'jeans' ? PALETTE.jeans : PALETTE.trousers);

// Starting colours when the user switches the item type (so jeans don't stay black, skirts don't stay denim).
export const LEGS_DEFAULT = { trousers: '#252a3a', jeans: '#3b4f73', skirt: '#2b3a4f' };

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v, d) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
const pickId = (list, v, d) => (list.some((x) => x.id === v) ? v : d);

// Fill gaps, validate every field, make hairstyle match the body. Never throws.
export function sanitizeLook(l) {
  const src = l && typeof l === 'object' ? l : {};
  const D = DEFAULT_LOOK;
  const body = pickId(OPTIONS.body, src.body, D.body);
  const hairList = OPTIONS.hair[body];
  const legs = pickId(OPTIONS.legs, src.legs, D.legs);
  const name = typeof src.name === 'string' ? src.name.replace(/[<>&"]/g, '').trim().slice(0, 18) : '';
  return {
    body, skin: hex(src.skin, D.skin),eyeColor:hex(src.eyeColor,D.eyeColor),
    ...Object.fromEntries(['face','brows','detail','beard','pattern'].map(k=>[k,pickId(OPTIONS[k],src[k],D[k])])),
    hair: pickId(hairList, src.hair, body === 'male' ? 'short' : 'bob'), hairColor: hex(src.hairColor, D.hairColor),
    top: pickId(OPTIONS.top, src.top, D.top), topColor: hex(src.topColor, D.topColor),
    coat: pickId(OPTIONS.coat, src.coat, D.coat), coatColor: hex(src.coatColor, D.coatColor),
    legs, legsColor: hex(src.legsColor, LEGS_DEFAULT[legs]), tightsColor: hex(src.tightsColor, D.tightsColor),
    shoes: pickId(OPTIONS.shoes, src.shoes, D.shoes), shoesColor: hex(src.shoesColor, D.shoesColor),
    accessory: pickId(OPTIONS.accessory, src.accessory, D.accessory), accessoryColor: hex(src.accessoryColor, D.accessoryColor),
    bag: pickId(OPTIONS.bag, src.bag, D.bag), name: name || 'You',
  };
}

// A random but tasteful outfit. `rnd` is a () => 0..1 (Math.random by default).
export function randomLook(rnd = Math.random, body) {
  const P = (a) => a[Math.floor(rnd() * a.length) % a.length];
  const b = body || (rnd() < 0.5 ? 'male' : 'female');
  const legs = P(b === 'female' ? ['trousers', 'jeans', 'skirt', 'skirt'] : ['trousers', 'jeans', 'jeans']);
  return sanitizeLook({
    face:P(OPTIONS.face).id,eyeColor:P(PALETTE.eyes),brows:P(OPTIONS.brows).id,detail:P(OPTIONS.detail).id,
    beard:b==='male' && rnd()<.38?P(OPTIONS.beard).id:'none',pattern:P(OPTIONS.pattern).id,
    body: b, skin: P(PALETTE.skin), hair: P(OPTIONS.hair[b]).id, hairColor: P(PALETTE.hair),
    top: P(OPTIONS.top).id, topColor: P(PALETTE.top), coat: P(OPTIONS.coat).id, coatColor: P(PALETTE.coat),
    legs, legsColor: P(legsPalette(legs)), tightsColor: P(PALETTE.tights),
    shoes: P(OPTIONS.shoes).id, shoesColor: P(PALETTE.shoes), accessory: P(OPTIONS.accessory).id, accessoryColor: P(PALETTE.accessory),
    bag: rnd() < 0.5 ? 'satchel' : 'none',
  });
}

// Colour as a person would say it ("red", "navy", "teal") from a hex string.
export function colourName(hex) {
  const c = parseInt(String(hex).slice(1), 16), r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510;
  if (mx - mn < 24) return l < 0.22 ? 'black' : l < 0.45 ? 'dark grey' : l < 0.75 ? 'grey' : l < 0.92 ? 'cream' : 'white';
  let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h = (h * 60 + 360) % 360;
  if (l > 0.78 && mx - mn < 64) return h < 70 || h >= 330 ? 'cream' : h < 200 ? 'pale green' : 'pale blue'; // washed-out pastels read as cream, not yellow
  return h < 15 || h >= 345 ? (l < 0.3 ? 'deep red' : 'red') : h < 40 ? (l < 0.45 ? 'brown' : 'orange') : h < 65 ? (l < 0.45 ? 'olive' : 'yellow') : h < 160 ? 'green' : h < 200 ? 'teal' : h < 250 ? (l < 0.3 ? 'navy' : 'blue') : h < 290 ? 'purple' : 'pink';
}
// "a long deep red coat", "a navy parka", "a teal hoodie": what other characters would say they see.
export function describeLook(look) {
  const l = sanitizeLook(look);
  if (l.coat !== 'none') return `a ${l.coat === 'long' ? 'long ' : ''}${colourName(l.coatColor)} ${l.coat === 'short' ? 'jacket' : l.coat === 'parka' ? 'parka' : 'coat'}`;
  const t = { jumper: 'jumper', shirt: 'shirt', hoodie: 'hoodie', blouse: 'blouse' }[l.top];
  return `a ${colourName(l.topColor)} ${t}`;
}

// Everything another person could see, for NPC prompts: "no coat; a cream jumper, navy jeans and brown boots; a teal
// scarf; a satchel" or "a long deep red coat over a cream jumper; dark grey trousers and brown boots; a cream scarf".
export function describeLookDetail(look) {
  const l = sanitizeLook(look), c = colourName;
  const top = `${c(l.topColor)} ${{ jumper: 'jumper', shirt: 'shirt', hoodie: 'hoodie', blouse: 'blouse' }[l.top]}`;
  const legs = l.legs === 'skirt' ? `a ${c(l.legsColor)} skirt with ${c(l.tightsColor)} tights` : `${c(l.legsColor)} ${l.legs}`;
  const shoes = `${c(l.shoesColor)} ${{ boots: 'boots', trainers: 'trainers', shoes: 'shoes', wellies: 'wellies' }[l.shoes]}`;
  const outer = l.coat === 'none' ? `no coat; a ${top}` : `${describeLook(l)} over a ${top}`;
  const acc = l.accessory === 'none' ? null : l.accessory === 'glasses' ? 'glasses' : `a ${c(l.accessoryColor)} ${l.accessory}`;
  return [outer, `${legs} and ${shoes}`, acc, l.bag === 'satchel' ? 'a satchel' : null].filter(Boolean).join('; ');
}

// Hooks the look onto the player: player.appearance, player.setAppearance(look); persists via serialize/load.
// Shops round: what you wear are real garments (econ/clothes.js ids). player.wornItems() lists them, wearItem(id) puts
// on one from your bag (what it replaces goes into the bag), takeOff(slot) bags your coat, scarf/hat or satchel.
export function installAppearance(player, rigChar, ctx) {
  player.appearance = rigChar.look;
  player.wornIds = {}; // slot -> the garment id you bought it as (so a waxed jacket stays a waxed jacket)
  player.setAppearance = (look) => {
    const l = rigChar.setLook(sanitizeLook(look));
    player.appearance = l;
    ctx.bus?.emit('player:appearance', { look: l });
    return l;
  };
  Object.defineProperty(player, 'appearanceText', { get: () => describeLook(player.appearance), configurable: true });
  Object.defineProperty(player, 'appearanceDetail', { get: () => [describeLookDetail(player.appearance),describeChanges(player.physical)].filter(Boolean).join(', '), configurable: true }); // NPC prompts (core/describe.js wearing())
  const itemFor = (id) => { const g = ctx.econ?.garment?.(id) || garment(id); return g ? { id, name: g.name, icon: g.icon, desc: g.desc, wear: { sub: g.sub, style: g.style, color: g.color, tmpl: g.tmpl } } : null; };
  player.wornItems = () => SLOTS.map((sub) => { const id = playerSlotId(player.appearance, sub, player.wornIds[sub]); const it = id && itemFor(id); return it ? { ...it, sub, canOff: !!PLAYER_OFF[sub] } : null; }).filter(Boolean);
  const laundry=player.laundry=playerLaundry(player,ctx);
  player.wearItem = (invId,fromHome=false) => {
    const inv = player.inventory, it = fromHome ? itemFor(invId) : inv?.get?.(invId); const fields = playerFields(invId);
    if (!it || !fields) return { ok: false, msg: 'That is not something you can wear.' };
    const sub = it.wear?.sub || garment(invId)?.sub; const old = playerSlotId(player.appearance, sub, player.wornIds[sub]);
    if (old === invId) return { ok: false, msg: "You're already wearing that." };
    if(fromHome?!laundry.take(invId):!inv.remove(invId,1))return {ok:false,msg:'That is not available here.'};
    const {wash,pattern}=laundry.swap(sub,old,invId);
    if(sub==='top')fields.pattern=pattern;
    if (old && old !== invId && !wash) { const o = itemFor(old); if (o) inv.add(o); }
    player.setAppearance({ ...player.appearance, ...fields }); player.wornIds[sub] = invId;
    ctx.bus?.emit('player:wear', { id: invId, sub, replaced: old || null });
    const msg='You put on the '+it.name.toLowerCase()+'.'+(wash ? (laundry.atHome()?' The old one is in the wash.':' You’ll wash the old one when you get home.') : old?' The old one goes in your bag.':'');
    ctx.ui?.toast?.(msg, { kind: 'good', icon: it.icon || '👕', secs: 3 });
    return { ok: true,msg };
  };
  player.takeOff = (sub) => {
    const off = PLAYER_OFF[sub]; if (!off) return { ok: false, msg: sub === 'shoes' ? 'You would rather not go barefoot. Change into another pair instead.' : 'Change into something else instead.' };
    const id = playerSlotId(player.appearance, sub, player.wornIds[sub]); if (!id) return { ok: false, msg: 'You are not wearing one.' };
    const {wash}=laundry.swap(sub,id,null);
    const o = itemFor(id); if (o&&!wash) player.inventory?.add?.(o);
    player.setAppearance({ ...player.appearance, ...off }); delete player.wornIds[sub];
    ctx.bus?.emit('player:wear', { id: null, sub, removed: id });
    return { ok: true, id, wash };
  };
  const ser = player.serialize, ld = player.load;
  player.serialize = () => ({ ...(ser ? ser() : {}), look: player.appearance, worn: player.wornIds,laundry:laundry.serialize() });
  player.load = (s) => { if (s?.look) player.setAppearance(s.look); player.wornIds = { ...s?.worn }; if (ld) ld(s); laundry.load(s?.laundry); };
}
