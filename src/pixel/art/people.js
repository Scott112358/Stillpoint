// people.js: paintPerson(look, opts) and paintPlayer(appearance), the chibi top-down people painter.
//
// paintPerson(look, opts?) -> sheet
//   look = an npc/look.js "makeLook" object (plain data; this module never imports it).
//   opts = { umbrella?: bool }  open umbrella held overhead (rain); cached separately.
//          { lite?: bool }      paint only idle/walk/sit (run, carry, talk, lie columns stay blank): ~2.5x faster for the crowd;
//                               repaint without lite when an NPC needs run/carry/talk/lie.
//   Returns { canvas, w, h, fw:32, fh:42, ax:16, ay:39, frames, anims, fps, flipX:false, lieOffset }
//     (ax, ay) = anchor at the feet centre, sits on the ground point; the last shoe row is ay-1.
//     frames[i] = {x,y,w,h}; every direction is painted explicitly (no flipX needed).
//     Sheet layout: 4 rows = directions down, up, left, right; 22 columns:
//       0-1 idle (breathing)   2-5 walk   6-9 run   10 sit   11-14 carry (box held up, walking)
//       15-16 talk (gesture + open mouth)   17 lie head-left   18 lie head-right
//       19-20 wave, 21 shelter with folded arms
//     anims[name][dir] = frame index array. dir in down|up|left|right.
//     fps[name] = suggested frames/sec.  Sit: the hips sit ~3 px below standing hip height, feet at ay-1.
// paintPlayer(appearance) -> same sheet from src/player/appearance.js format (sanitised look).
// Sheets are cached by look key; clearPeopleCache() drops them.
import { Px, outline, packSheet, mirrorH } from './people-px.js';
import { dims, drawFigure } from './people-body.js';
import { drawHead } from './people-head.js';
import { ramp, C } from './people-px.js';

export const FW = 32, FH = 42, AX = 16, AY = 39, COLS = 22;
const DIRS = ['down', 'up', 'left', 'right'];
const FPS = { idle: 2, walk: 8, run: 12, sit: 1, carry: 8, talk: 4, lie: 1, wave: 6, shelter: 1 };

const WALK_F = [{ legs: { a: 0, b: 2 }, bob: 0, arms: { l: 1, r: -1 } }, { legs: { a: 0, b: 0 }, bob: 1, arms: { l: 0, r: 0 } }, { legs: { a: 2, b: 0 }, bob: 0, arms: { l: -1, r: 1 } }, { legs: { a: 0, b: 0 }, bob: 1, arms: { l: 0, r: 0 } }];
const WALK_S = [{ legs: { ax: 3, a: 0, bx: -3, b: 1 }, bob: 0, arms: { n: -3, f: 3 } }, { legs: { ax: 0, a: 1, bx: 0, b: 0 }, bob: 1, arms: { n: 0, f: 0 } }, { legs: { ax: -3, a: 1, bx: 3, b: 0 }, bob: 0, arms: { n: 3, f: -3 } }, { legs: { ax: 0, a: 0, bx: 0, b: 1 }, bob: 1, arms: { n: 0, f: 0 } }];
const RUN_F = [{ legs: { a: 0, b: 3 }, bob: 1, arms: { l: 2, r: -2 } }, { legs: { a: 1, b: 1 }, bob: 2, arms: { l: 0, r: 0 } }, { legs: { a: 3, b: 0 }, bob: 1, arms: { l: -2, r: 2 } }, { legs: { a: 1, b: 1 }, bob: 2, arms: { l: 0, r: 0 } }];
const RUN_S = [{ legs: { ax: 4, a: 0, bx: -4, b: 3 }, bob: 1, arms: { n: -4, f: 4 }, lean: 1 }, { legs: { ax: 0, a: 2, bx: 0, b: 2 }, bob: 2, arms: { n: 0, f: 0 }, lean: 1 }, { legs: { ax: -4, a: 3, bx: 4, b: 0 }, bob: 1, arms: { n: 4, f: -4 }, lean: 1 }, { legs: { ax: 0, a: 2, bx: 0, b: 2 }, bob: 2, arms: { n: 0, f: 0 }, lean: 1 }];

function norm(l) {
  const b = l.build || {};
  return {
    H: l.H || 1.7, build: { w: b.w || 1, d: b.d || 1 }, stoop: l.stoop || 0, sex: l.sex || 'm', kid: !!l.kid || (l.age != null && l.age < 13),
    skin: l.skin || '#e8b896', hair: l.hair || null, hairColor: l.hairColor || '#4a3324', beard: l.beard || null, glasses: l.glasses || null,
    hat: l.hat || null, hatColor: l.hatColor || null, top: l.top || '#8fa58a', legs: l.legs || '#3b4f73', shoes: l.shoes || '#2a2420',
    sleeves: l.sleeves || 'long', skirt: l.skirt || null, coat: l.coat || null, vest: l.vest || null, apron: l.apron || null, tie: l.tie || null,
    scarf: l.scarf || null, bag: l.bag || null, bagColor: l.bagColor || '#8a5a34', cane: !!l.cane, umbrella: l.umbrella || null,
    eyeColor: l.eyeColor || '#3d2a1c', shoeKind: l.shoeKind || 'shoe', legsKind: l.legsKind || null, shortsLegs: l.shortsLegs || null,
  };
}
const keyOf = (L, o) => JSON.stringify([L, !!(o && o.umbrella), !!(o && o.lite)]);
const cache = new Map();
export function clearPeopleCache() { cache.clear(); }

function frameList(L, D, umbrella, lite) {
  const out = []; // index = dirRow * COLS + col, built column-major per dir
  for (const view of DIRS) {
    const side = view === 'left' || view === 'right';
    const blank = () => new Px(FW, FH);
    const mk = (pose, skip) => {
      if (skip) return blank();
      const px = new Px(FW, FH);
      drawFigure(px, L, D, view, { cx: AX, gy: AY - 1, ...pose, umbrella });
      return outline(px);
    };
    const walk = side ? WALK_S : WALK_F, run = side ? RUN_S : RUN_F;
    const f = [];
    f.push(mk({ bob: 0, mode: 'stand' }), mk({ bob: -1, mode: 'stand' }));
    for (const w of walk) f.push(mk({ ...w }));
    for (const w of run) f.push(mk({ ...w }, lite));
    f.push(mk({ mode: 'sit', sitDrop: 3 }));
    for (const w of walk) f.push(mk({ ...w, arms: undefined, box: true }, lite));
    f.push(mk(side ? { talk: true, arms: { n: 4, f: 0 }, mode: 'stand' } : { talk: true, talkArm: 1 }, lite));
    f.push(mk(side ? { arms: { n: 5, f: 1 }, mode: 'stand', bob: 0 } : { talkArm: 2, bob: 0 }, lite));
    f.push(lite ? blank() : lie(L, D, false), lite ? blank() : lie(L, D, true));
    f.push(mk({ mode: 'stand', wave: 1 }, lite), mk({ mode: 'stand', wave: 2 }, lite), mk({ mode: 'stand', shelter: true, bob: 1 }, lite));
    out.push(...f);
  }
  return out;
}

function lie(L, D, right) {
  const px = new Px(FW, FH), gy = AY - 1, t = Math.max(5, D.bw - 1), hx0 = right ? FW - 3 - D.hw : 3;
  const sk = ramp(L.skin), tr = ramp(L.coat ? L.coat.color : L.top), lg = ramp(L.legs), sh = ramp(L.shoes);
  const dir = right ? -1 : 1, torsoStart = right ? hx0 - 1 : hx0 + D.hw - 1;
  const rowFill = (from, len, c, c2) => { for (let i = 0; i < len; i++) for (let j = 0; j < t; j++) px.set(torsoStart + dir * (from + i), gy - j, j === t - 1 ? c.hi : j === 0 ? c.sh : (c2 && i % 2 ? c2.b : c.b)); };
  rowFill(0, D.TL, tr);
  rowFill(D.TL, D.LL - 2, lg);
  const legEnd = torsoStart + dir * (D.TL + D.LL - 2);
  for (let i = 0; i < 2; i++) for (let j = 0; j < t - 1; j++) px.set(legEnd + dir * i, gy - j - 1, j === 0 ? sh.sh : sh.b);
  for (let i = 0; i < D.TL + D.LL - 3; i++) px.set(torsoStart + dir * (D.TL + i + 0), gy - (t >> 1), lg.sh);
  const arm = ramp(L.coat ? L.coat.color : L.top);
  for (let i = 0; i < D.TL - 1; i++) px.set(torsoStart + dir * (i + 1), gy - t, arm.sh);
  px.set(torsoStart + dir * (D.TL - 1), gy - t, sk.b);
  drawHead(px, { cx: hx0 + (D.hw >> 1), ty: gy - D.hh + 1, hw: D.hw, hh: D.hh, view: 'down', L, blink: true, drop: 2 });
  void C;
  return outline(px);
}

export function paintPerson(look, opts) {
  const L = norm(look), k = keyOf(L, opts);
  let s = cache.get(k); if (s) return s;
  const D = dims(L); L.kid = L.kid || false;
  const list = frameList(L, D, !!(opts && opts.umbrella), !!(opts && opts.lite));
  // list is dir-major with COLS entries per dir
  const { px, frames } = packSheet(list, FW, FH, COLS);
  const idx = (col) => Object.fromEntries(DIRS.map((d, i) => [d, [i * COLS + col]]));
  const rng = (a, n) => Object.fromEntries(DIRS.map((d, i) => [d, Array.from({ length: n }, (_, j) => i * COLS + a + j)]));
  const anims = { idle: rng(0, 2), walk: rng(2, 4), run: rng(6, 4), sit: idx(10), carry: rng(11, 4), talk: rng(15, 2),
    wave: rng(19, 2), shelter: idx(21), lie: { down: [17], up: [17], left: [17], right: [18] } };
  DIRS.forEach((d, i) => { anims.lie[d] = [i * COLS + (d === 'right' ? 18 : 17)]; });
  s = { canvas: px.toCanvas(), w: px.w, h: px.h, fw: FW, fh: FH, ax: AX, ay: AY, frames, anims, fps: FPS, flipX: false, dims: { height: D.T, headH: D.hh } };
  // The atlas owns the packed sprites. Retain only recent source canvases.
  if (cache.size >= 8) cache.delete(cache.keys().next().value);
  cache.set(k, s);
  return s;
}

// ── player ──
const HAIR_MAP = { swept: 'quiff', buzz: 'buzz', bald: null, pixie: 'pixie', braid: 'braid', short: 'short', long: 'long' };
export function playerToLook(a) {
  const fem = a.body === 'female', hasCoat = a.coat && a.coat !== 'none';
  const coatLen = { long: 0.6, short: 0.3, parka: 0.5 }[a.coat] || 0;
  const L = {
    H: fem ? 1.64 : 1.76, build: { w: fem ? 0.94 : 1, d: 1 }, sex: fem ? 'f' : 'm', skin: a.skin, hair: a.hair in HAIR_MAP ? HAIR_MAP[a.hair] : a.hair, hairColor: a.hairColor,
    top: a.topColor, legs: a.legs === 'skirt' ? a.tightsColor : a.legsColor, shoes: a.shoesColor, sleeves: 'long',
    skirt: a.legs === 'skirt' ? { len: 0.38, color: a.legsColor } : null, coat: hasCoat ? { len: coatLen, color: a.coatColor } : null,
    shoeKind: a.shoes === 'trainers' ? 'trainer' : a.shoes === 'boots' || a.shoes === 'wellies' ? 'boot' : 'shoe',
    scarf: a.accessory === 'scarf' ? a.accessoryColor : null, hat: a.accessory === 'beanie' ? 'beanie' : null, hatColor: a.accessoryColor,
    beard: a.beard && a.beard!=='none' ? a.beard : null, glasses: a.accessory === 'glasses' ? a.accessoryColor : null, bag: a.bag === 'satchel' ? 'shoulder' : null, bagColor: '#8a5a34', eyeColor: a.eyeColor || '#3d2a1c',
  };
  if (a.hair === 'bald') L.hair = null;
  return L;
}
export function paintPlayer(appearance, opts) { return paintPerson(playerToLook(appearance), opts); }
export { norm as normLook }; // activity poses (people-acts.js) paint from the same normalised look
export { mirrorH };
