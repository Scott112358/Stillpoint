// Appearance: body proportions, skin, hair, clothes and accessories, from age/sex/job.
// Output is a plain "look" object the rig turns into coloured parts.

const SKIN = ['#f6d7c3', '#efc7aa', '#e8b896', '#d9a27c', '#c68a63', '#a96d49', '#8a5536', '#6b3f27', '#4e2c1c', '#f3cfb2'];
const HAIR_NAT = ['#1d1612', '#2e211a', '#4a3324', '#6a4a30', '#8a5a34', '#a8632e', '#c98c4a', '#d8b56e', '#e6cf96', '#3a2a1f'];
const HAIR_OLD = ['#d9d6cf', '#c4c0b8', '#e8e5df', '#a9a49b', '#8f8a82'];
const HAIR_FUN = ['#3fa7a2', '#d06a9b', '#7d62c9', '#e05a4a'];
// Muted seaside palette for everyday clothes
const CLOTH = ['#b5543c', '#d29a3e', '#8fa58a', '#3d4f6b', '#2f6f7a', '#e7dcc6', '#6e4a6a', '#6d7343', '#a84f2a', '#4d6a9b', '#3a3d42', '#b98e64', '#2e5a43', '#7a2e36', '#a6869e', '#88a9c7', '#c9b28a', '#5b6f7f', '#d8cbb0', '#9b3d3d'];
const BRIGHT = ['#e85d4a', '#f2b632', '#3fa7d6', '#6cc070', '#b065c9', '#ff8f6b', '#2fb5a3', '#f06aa0'];
const DENIM = ['#3b4f73', '#2c3c5a', '#4d6890', '#25324a', '#5e7397'];
const DARK = ['#2a2d33', '#33302c', '#3a3f4a', '#26303d', '#3d3530', '#4a4a4f'];
const SHOES = ['#2a2420', '#3a2a20', '#1f1f22', '#5a3d28', '#e9e6e0', '#6b4b33', '#8a2f2a'];
const IRIS = ['#5b3a24', '#3d2a1c', '#6a4a2a', '#4b6f8f', '#5f7f5a', '#7a5a34', '#2e2420', '#6d8aa8'];
const TRAINER = ['#e9e6e0', '#3a3d42', '#3fa7d6', '#e85d4a', '#2a2d33', '#6cc070'];

export function makeLook(rng, { age, sex, outfit, jobKey }, overrides = {}) {
  const P = (a) => rng.pick(a);
  // round 3 additions draw from a fork so the original choices (and everything after them) stay the same
  const r2 = rng.fork ? rng.fork(31) : Math.random; const P2 = (a) => a[Math.floor(r2() * a.length) % a.length];
  const kid = age < 13, teen = age >= 13 && age < 20, old = age >= 66;
  // ── body ───────────────────────────────────────────────
  let H;
  if (kid) H = 0.95 + (age - 5) * 0.06 + rng.range(-0.05, 0.05);
  else if (teen) H = (sex === 'f' ? 1.5 : 1.55) + (age - 13) * 0.03 + rng.range(-0.05, 0.06);
  else H = (sex === 'f' ? 1.63 : 1.76) + rng.range(-0.09, 0.1) - (old ? 0.04 : 0);
  const buildRoll = rng();
  const build = kid ? { w: rng.range(0.95, 1.08), d: rng.range(0.95, 1.1) }
    : buildRoll < 0.25 ? { w: rng.range(0.86, 0.94), d: rng.range(0.85, 0.95) }        // slight
    : buildRoll < 0.7 ? { w: rng.range(0.96, 1.06), d: rng.range(0.96, 1.08) }         // average
    : buildRoll < 0.88 ? { w: rng.range(1.08, 1.18), d: rng.range(1.05, 1.15) }        // stocky
    : { w: rng.range(1.12, 1.25), d: rng.range(1.25, 1.45) };                         // big belly
  if (sex === 'f' && !kid) build.w *= 0.94;
  const stoop = old ? rng.range(0.08, 0.32) : 0;
  const look = {
    H, build, stoop, sex, age, kid, teen, old,
    skin: P(SKIN),
    hair: null, hairColor: null, beard: null, hat: null, hatColor: null,
    top: P(CLOTH), legs: P(DENIM), shoes: P(SHOES), sleeves: 'long',
    skirt: null, coat: null, vest: null, apron: null, tie: null, scarf: null, glasses: null,
    bag: null, bagColor: P(CLOTH), cane: old && rng.chance(0.35), umbrella: rng.chance(kid ? 0.25 : 0.6) ? P([...BRIGHT, '#22324a', '#2a2a2a', '#7a2e36']) : null,
    habit: null, // default hand prop: 'phone' | 'cup' | 'book' | null
    outfit: outfit || null, eyeColor: IRIS[Math.floor(r2() * IRIS.length)], shoeKind: 'shoe',
  };
  // ── hair ───────────────────────────────────────────────
  const hc = old ? P(HAIR_OLD) : (teen && rng.chance(0.15) ? P(HAIR_FUN) : P(HAIR_NAT));
  look.hairColor = hc;
  if (sex === 'f') look.hair = P(kid ? ['pony', 'bob', 'long', 'bun', 'curly'] : old ? ['short', 'curly', 'bob', 'short', 'bun'] : ['long', 'bob', 'pony', 'bun', 'curly', 'short', 'long', 'afro']);
  else {
    look.hair = P(kid ? ['short', 'crop', 'curly', 'spiky'] : old ? ['balding', 'balding', 'crop', 'short', null] : ['short', 'crop', 'crop', 'curly', 'spiky', 'balding', null, 'short', 'afro']);
    if (!kid && !teen && rng.chance(old ? 0.35 : 0.22)) look.beard = rng.chance(0.6) ? 'beard' : 'tache';
  }
  if (look.hair === 'afro' && rng.chance(0.5)) look.hair = 'curly';
  if (look.hair === 'long' && r2() < 0.45) look.hair = 'wavy';
  else if (look.hair === 'short' && !old && r2() < 0.55) look.hair = r2() < 0.5 ? 'quiff' : 'side';
  else if (look.hair === 'bob' && sex === 'f' && r2() < 0.25) look.hair = 'side';
  if (!kid && rng.chance(old ? 0.55 : 0.18)) look.glasses = P(['#2a2420', '#5a3d28', '#8a8f96', '#7a2e36']);
  // ── everyday clothes (autumn by the sea) ──────────────
  const coatRoll = rng();
  if (!kid && coatRoll < (old ? 0.75 : 0.45)) look.coat = { len: rng.range(0.35, 0.62), color: P([...CLOTH, '#c9a46a', '#5a4632', '#2f3a33']) };
  if (rng.chance(0.25)) look.scarf = P([...CLOTH, ...BRIGHT]);
  if (sex === 'f' && !kid && rng.chance(0.3)) { look.skirt = { len: rng.range(0.3, 0.5), color: P(CLOTH) }; look.legs = P(['#3a2a2a', '#2a2d33', '#4a3a3a', look.skin]); }
  if (old) { look.top = P(['#b98e64', '#8fa58a', '#6e4a6a', '#3d4f6b', '#c9b28a', '#7a2e36']); look.legs = P(['#5a5650', '#3d3a36', '#6b5f50', '#2a2d33']); }
  if (old && sex === 'm' && rng.chance(0.55)) { look.hat = 'flatcap'; look.hatColor = P(['#5a4a3a', '#6b6255', '#3d3a36', '#7a6a50']); }
  if (old && sex === 'f' && rng.chance(0.18)) { look.hat = 'beanie'; look.hatColor = P(CLOTH); }
  if (!old && rng.chance(0.12)) { look.hat = rng.chance(0.5) ? 'bobble' : 'beanie'; look.hatColor = P([...CLOTH, ...BRIGHT]); }
  if (kid) { look.top = P(BRIGHT); look.legs = P([...DENIM, '#2a2d33', ...BRIGHT]); look.bag = rng.chance(0.7) ? 'backpack' : null; look.bagColor = P(BRIGHT); }
  if (teen) { look.top = P([...DARK, ...BRIGHT, '#e7dcc6']); look.habit = rng.chance(0.7) ? 'phone' : null; look.bag = rng.chance(0.5) ? 'backpack' : null; }
  if (!kid && !teen && rng.chance(0.35)) look.bag = sex === 'f' ? 'shoulder' : (rng.chance(0.4) ? 'shoulder' : 'backpack');
  if (!kid && !teen && !old && rng.chance(0.25)) look.habit = rng.chance(0.55) ? 'phone' : 'cup';
  if (old && rng.chance(0.2)) look.habit = 'book';
  // ── work outfits ──────────────────────────────────────
  switch (outfit) {
    case 'suit': { const c = P(['#2a3140', '#33363d', '#4a4f57', '#2b3a4f', '#3d3a36']); look.top = c; look.legs = c; look.tie = P(['#7a2e36', '#2f6f7a', '#b5543c', '#3d4f6b', '#6e4a6a']); look.shoes = P(['#1f1f22', '#3a2a20']); look.coat = rng.chance(0.4) ? { len: 0.55, color: P(['#3a3f4a', '#5a4632', '#2a2d33', '#8a7a62']) } : null; look.bag = rng.chance(0.5) ? 'shoulder' : look.bag; if (sex === 'f') { look.tie = null; if (rng.chance(0.5)) { look.skirt = { len: 0.4, color: c }; look.legs = '#2a2a2e'; } } break; }
    case 'smart': look.top = P(['#e7dcc6', '#88a9c7', '#a6869e', '#8fa58a']); look.legs = P(DARK); break;
    case 'apron': look.apron = P(['#2e5a43', '#5a3d28', '#e7dcc6', '#3d4f6b']); look.top = P(['#e7dcc6', '#2a2d33', '#88a9c7', '#b5543c']); look.coat = null; look.sleeves = rng.chance(0.5) ? 'short' : 'long'; break;
    case 'baker': look.apron = '#f1ece2'; look.top = '#f1ece2'; look.legs = P(['#2a2d33', '#5b6f7f']); look.hat = 'bakers'; look.hatColor = '#f6f2ea'; look.coat = null; look.sleeves = 'short'; break;
    case 'bar': look.top = P(['#22252b', '#3a2a20', '#2e5a43']); look.apron = rng.chance(0.6) ? '#2a2420' : null; look.coat = null; look.sleeves = rng.chance(0.4) ? 'short' : 'long'; break;
    case 'cardigan': look.top = P(['#8fa58a', '#b98e64', '#6e4a6a', '#c9b28a', '#2f6f7a']); look.glasses = look.glasses || (rng.chance(0.5) ? '#2a2420' : null); break;
    case 'police': look.top = '#1d2028'; look.legs = '#1d2028'; look.shoes = '#141414'; look.vest = { color: '#d7f03a', band: '#c9ced4' }; look.coat = null; look.skirt = null; look.scarf = null; look.hat = sex === 'm' ? (rng.chance(0.6) ? 'custodian' : 'peaked') : 'bowler'; look.hatColor = '#16181e'; look.bag = null; look.habit = null; if (look.hair === 'long') look.hair = 'bun'; break;
    case 'scrubs': look.top = P(['#4f8fb0', '#3e7f86', '#5b78b5', '#2f5f8a']); look.legs = look.top; look.sleeves = 'short'; look.coat = rng.chance(0.4) ? { len: 0.5, color: '#2b3a4f' } : null; look.skirt = null; look.shoes = P(['#e9e6e0', '#1f1f22', '#88a9c7']); if (look.hair === 'long') look.hair = 'pony'; break;
    case 'vetscrubs': look.top = '#4f7f5a'; look.legs = '#4f7f5a'; look.sleeves = 'short'; look.coat = null; look.skirt = null; break;
    case 'doctor': look.top = P(['#88a9c7', '#e7dcc6', '#a6869e']); look.legs = P(DARK); look.coat = { len: 0.62, color: '#f2f0ec' }; look.tie = sex === 'm' && rng.chance(0.4) ? '#3d4f6b' : null; look.skirt = null; break;
    case 'rail': look.top = '#2b3550'; look.legs = '#2b3550'; look.vest = { color: '#ff8a1f', band: '#c9ced4' }; look.hat = rng.chance(0.4) ? 'peaked' : look.hat; look.hatColor = '#20283c'; look.coat = null; look.skirt = null; break;
    case 'builder': look.top = P(['#6d7343', '#3a3d42', '#5a4632', '#3d4f6b']); look.legs = P(['#3a3d42', '#5a5040']); look.vest = { color: '#ff8a1f', band: '#d6dade' }; look.hat = 'hard'; look.hatColor = P(['#f2c230', '#f2f0ec', '#f2c230']); look.coat = null; look.skirt = null; look.shoes = '#5a3d28'; look.habit = rng.chance(0.4) ? 'cup' : null; break;
    case 'hivis': look.top = '#2b3550'; look.legs = '#2b3550'; look.vest = { color: '#d7f03a', band: '#c9ced4' }; look.coat = null; look.skirt = null; break;
    case 'postie': look.top = '#c8352c'; look.legs = '#1f2a44'; look.vest = rng.chance(0.4) ? { color: '#d7f03a', band: '#c9ced4' } : null; look.bag = 'postbag'; look.bagColor = '#c8352c'; look.coat = null; look.skirt = null; look.legsKind = 'shorts'; break;
    case 'fisher': look.coat = { len: 0.6, color: '#f0c020' }; look.top = '#f0c020'; look.legs = '#f0c020'; look.hat = 'beanie'; look.hatColor = P(['#2a2d33', '#7a2e36', '#2b3a4f']); look.shoes = '#2e4a33'; look.skirt = null; break;
    case 'sport': look.top = P(BRIGHT); look.legs = '#22252b'; look.shoes = '#e9e6e0'; look.coat = null; look.legsKind = 'shorts'; look.skirt = null; break;
    case 'uniform': look.top = kid ? P(['#2b3a6b', '#7a2e36', '#2e5a43']) : P(['#22253a', '#2b3a6b']); look.legs = P(['#4a4f57', '#3a3d42']); if (sex === 'f' && rng.chance(0.5)) { look.skirt = { len: 0.32, color: look.legs }; look.legs = '#2a2a2e'; } look.coat = null; look.tie = kid ? null : P(['#b5543c', '#2f6f7a']); break;
    default: break;
  }
  if (look.legsKind === 'shorts') look.shortsLegs = look.legs;
  if (outfit === 'sport' || ((kid || teen) && r2() < 0.75) || (!old && !outfit && r2() < 0.25)) { look.shoeKind = 'trainer'; if (outfit !== 'sport') look.shoes = P2(TRAINER); }
  else if (['builder', 'fisher', 'police', 'rail', 'hivis', 'postie'].includes(outfit) || r2() < (old ? 0.25 : 0.18)) look.shoeKind = 'boot';
  // Overrides from story specs win.
  return Object.assign(look, overrides);
}

// Colour as "a person would describe it", for prompts ("a navy coat").
export function describeLook(look) {
  const name = (hex) => {
    const c = parseInt(hex.slice(1), 16); const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const l = (mx + mn) / 510;
    if (mx - mn < 24) return l < 0.25 ? 'black' : l < 0.55 ? 'grey' : 'white';
    let h = 0; if (mx === r) h = ((g - b) / (mx - mn)) % 6; else if (mx === g) h = (b - r) / (mx - mn) + 2; else h = (r - g) / (mx - mn) + 4; h *= 60; if (h < 0) h += 360;
    const base = h < 18 ? 'red' : h < 40 ? (l < 0.45 ? 'brown' : 'orange') : h < 65 ? (l < 0.4 ? 'olive' : 'yellow') : h < 160 ? 'green' : h < 200 ? 'teal' : h < 250 ? (l < 0.3 ? 'navy' : 'blue') : h < 290 ? 'purple' : h < 340 ? 'plum' : 'red';
    return base;
  };
  const bits = [];
  if (look.vest) bits.push('a hi-vis vest');
  if (look.coat) bits.push(`a ${name(look.coat.color)} coat`); else bits.push(`a ${name(look.top)} top`);
  if (look.scarf) bits.push(`a ${name(look.scarf)} scarf`);
  if (look.hat) bits.push(`a ${look.hat === 'flatcap' ? 'flat cap' : look.hat === 'custodian' ? 'police helmet' : look.hat === 'hard' ? 'hard hat' : look.hat === 'bobble' ? 'bobble hat' : look.hat}`);
  if (look.glasses) bits.push('glasses');
  if (look.cane) bits.push('a walking stick');
  return bits.join(', ');
}
