// Placeholder painters (phase 1): simple, tidy shapes that follow the painter contract exactly
// ({ canvas, w, h, ax, ay, glow?, frames?, anims? }) so real art from src/pixel/art/ can replace them 1:1.
import { PPM, VSCALE, RAMP, LIGHT, rng, hashStr, makeCanvas, shade } from './art/palette.js';

const K = PPM * VSCALE; // px per vertical metre
const px = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, Math.max(1, w | 0), Math.max(1, h | 0)); };
const ROOFS = { house: RAMP.terracotta, home: RAMP.terracotta, shop: RAMP.slate, pub: RAMP.slate, cafe: RAMP.terracotta, office: RAMP.metal, civic: RAMP.slate, police: RAMP.navy, hospital: RAMP.stone, station: RAMP.slate, industrial: RAMP.metal, school: RAMP.brick, church: RAMP.slate, fire: RAMP.slate, bank: RAMP.stone, landmark: RAMP.slate };
const WALLS = { house: [RAMP.brick[3], RAMP.cream[3], RAMP.sage[3], RAMP.teal[3], RAMP.rose[3]], shop: [RAMP.cream[3], RAMP.teal[2], RAMP.sage[2], RAMP.rose[3]], office: [RAMP.stone[3], RAMP.cream[2]], industrial: [RAMP.metal[3], RAMP.stone[2]], civic: [RAMP.stone[4], RAMP.cream[3]] };

// Building: roof (footprint seen from above) on top, south façade below. Anchor = south edge centre.
// o: { w, d, h (metres), kind, seed, name? } → { canvas, glow, w, h, ax, ay }
export function paintBuilding(o) {
  const W = Math.max(8, Math.round(o.w * PPM)), D = Math.max(8, Math.round(o.d * PPM)), H = Math.max(6, Math.round(o.h * K));
  const r = rng(o.seed || hashStr(o.kind || 'b'));
  const { c, g } = makeCanvas(W, D + H); const gl = makeCanvas(W, D + H);
  const roof = ROOFS[o.kind] || RAMP.slate, walls = WALLS[o.kind] || WALLS[o.kind === 'home' ? 'house' : 'shop'] || WALLS.shop;
  const wall = r.pick(walls);
  // roof: courses + ridge + 1px light top-left, dark bottom-right
  px(g, 0, 0, W, D, roof[2]);
  for (let y = 3; y < D; y += 4) px(g, 0, y, W, 1, roof[1]);
  if (D > 24) { px(g, 0, (D >> 1) - 1, W, 2, roof[3]); }
  px(g, 0, 0, W, 1, roof[4]); px(g, 0, 0, 1, D, roof[3]); px(g, W - 1, 0, 1, D, roof[0]); px(g, 0, D - 1, W, 1, roof[0]);
  // chimneys on houses
  if (o.kind === 'house' || o.kind === 'home') for (let x = 10; x < W - 8; x += 64) { px(g, x, (D >> 1) - 6, 6, 8, RAMP.brick[2]); px(g, x, (D >> 1) - 6, 6, 1, RAMP.brick[4]); px(g, x + 1, (D >> 1) - 7, 2, 1, RAMP.ink[1]); }
  // façade
  px(g, 0, D, W, H, wall); px(g, 0, D, W, 2, shade(wall, -0.35)); px(g, 0, D + H - 2, W, 2, shade(wall, -0.45));
  const floors = Math.max(1, Math.round(o.h / 3.2)), fh = (H - 4) / floors;
  const ww = 6, step = o.kind === 'industrial' ? 20 : 12;
  for (let f = 0; f < floors; f++) {
    const y = D + 3 + f * fh + fh * 0.25, h = Math.max(3, fh * 0.45);
    for (let x = 5; x + ww < W - 4; x += step) {
      if (f === floors - 1 && Math.abs(x + ww / 2 - W / 2) < 8 && o.door !== false) continue;
      px(g, x, y, ww, h, RAMP.glass[1]); px(g, x, y, ww, 1, RAMP.glass[3]); px(g, x, y + h, ww, 1, shade(wall, 0.3));
      if (r.chance(0.55)) px(gl.g, x + 1, y + 1, ww - 2, h - 1, r.chance(0.3) ? LIGHT.windowHot : LIGHT.window);
    }
  }
  // door (south)
  if (o.door !== false) { const dw = o.kind === 'house' ? 6 : 8, dh = Math.min(H - 3, 26); px(g, (W >> 1) - (dw >> 1), D + H - dh - 1, dw, dh, RAMP.wood[1]); px(g, (W >> 1) - (dw >> 1), D + H - dh - 1, dw, 1, RAMP.wood[3]); }
  // shopfront awning / sign band for named places
  if (o.kind === 'shop' || o.kind === 'pub' || o.kind === 'cafe') { const ay = D + H - Math.min(H - 4, 30); for (let x = 0; x < W; x += 4) px(g, x, ay, 4, 3, ((x >> 2) & 1) ? RAMP.cream[4] : r.pick([RAMP.rust[2], RAMP.teal[2], RAMP.sage[1], RAMP.navy[3]])); }
  return { canvas: c, glow: gl.c, w: W, h: D + H, ax: W >> 1, ay: D + H };
}

// The cutaway: low wall rim around the footprint (floor left clear so the ground's floor tiles show).
export function paintRim(o) {
  const W = Math.max(8, Math.round(o.w * PPM)), D = Math.max(8, Math.round(o.d * PPM)), H = 6;
  const { c, g } = makeCanvas(W, D + H);
  const wall = RAMP.cream[2], top = RAMP.cream[4], dark = RAMP.stone[1];
  px(g, 0, 0, W, 3, top); px(g, 0, 0, 3, D + H - 3, top); px(g, W - 3, 0, 3, D + H - 3, top); // north + side wall tops
  px(g, 0, 3, W, 2, dark); // north wall inner face
  px(g, 0, D, W, H, wall); px(g, 0, D, W, 2, top); px(g, 0, D + H - 1, W, 1, shade(wall, -0.4));
  if (W > 24) px(g, (W >> 1) - 5, D, 10, H, RAMP.wood[2]); // doorway
  return { canvas: c, w: W, h: D + H, ax: W >> 1, ay: D + H };
}

// Person sheet: 4 directions (down/up/right; left = mirror), idle + 4-frame walk + sit. 12×22 frames.
// look: { skin, top, coat?, legs, hair, hairColor, shoes, kid, H } (npc look objects work as-is)
export function paintPerson(look = {}, seed = 1) {
  const FW = 12, FH = 22, cols = 5, rows = 4;
  const { c, g } = makeCanvas(FW * cols, FH * rows);
  const col = (v, d) => (typeof v === 'string' ? v : typeof v === 'number' ? '#' + (v & 0xffffff).toString(16).padStart(6, '0') : v?.color || d);
  const skin = col(look.skin, '#e0b090'), top = col(look.coat || look.top, '#5d7a99'), legs = col(look.legs, '#3a3f52'), hair = col(look.hairColor, '#3a2a1f'), shoes = col(look.shoes, '#22252b');
  const kid = !!look.kid, s = kid ? 2 : 0;
  const frames = [];
  const draw = (fx, fy, dir, phase, sit) => {
    const ox = fx * FW, oy = fy * FH; frames.push({ x: ox, y: oy, w: FW, h: FH, ax: 6, ay: 21 });
    const L = (x, y, w, h, cc) => px(g, ox + x, oy + y + s, w, h, cc);
    const bob = phase % 2 ? 1 : 0;
    if (sit) { L(3, 14, 6, 3, legs); L(2, 17, 3, 2, shoes); L(7, 17, 3, 2, shoes); }
    else {
      const a = [0, 2, 0, -2][phase] | 0;
      L(4, 15 - bob, 2, 5 + (a > 0 ? -1 : 0), legs); L(6, 15 - bob, 2, 5 + (a < 0 ? -1 : 0), legs);
      L(4, 20 - (a > 0 ? 1 : 0) - bob, 2, 1, shoes); L(6, 20 - (a < 0 ? 1 : 0) - bob, 2, 1, shoes);
    }
    const by = sit ? 9 : 8 - bob;
    L(3, by, 6, 7 - (kid ? 1 : 0), top); L(3, by, 6, 1, shade(top, 0.25)); L(8, by + 1, 1, 6, shade(top, -0.3));
    if (dir !== 'up') { L(2, by + 1, 1, 5, top); L(9, by + 1, 1, 5, top); L(2, by + 6, 1, 1, skin); L(9, by + 6, 1, 1, skin); }
    const hy = by - 6;
    L(4, hy, 5, 6, skin);
    L(4, hy, 5, 2, hair); L(3, hy + 1, 1, 3, hair);
    if (dir === 'up') L(4, hy, 5, 5, hair);
    else if (dir === 'down') { L(5, hy + 3, 1, 1, RAMP.ink[0]); L(7, hy + 3, 1, 1, RAMP.ink[0]); }
    else { L(8, hy + 3, 1, 1, RAMP.ink[0]); L(4, hy, 2, 4, hair); }
  };
  const dirs = ['down', 'up', 'right'];
  const anims = { idle: {}, walk: { fps: 8 }, run: { fps: 12 }, sit: {} };
  dirs.forEach((d, row) => {
    draw(0, row, d, 0, false); for (let p = 0; p < 4; p++) draw(p + 1, row, d, p, false);
    anims.idle[d] = [row * 5]; anims.walk[d] = [row * 5 + 1, row * 5 + 2, row * 5 + 3, row * 5 + 4]; anims.run[d] = anims.walk[d];
  });
  draw(0, 3, 'down', 0, true); anims.sit.down = [15]; anims.sit.up = [15]; anims.sit.right = [15];
  void seed;
  return { canvas: c, w: FW * cols, h: FH * rows, ax: 6, ay: 21, frames, anims };
}

// Vehicle: box seen from above-south. dirs e (w = mirror), s, n. o: { len, wid, h, color, kind }.
export function paintVehicle(o) {
  const L = Math.round(o.len * PPM), Wd = Math.round(o.wid * PPM), H = Math.round((o.h || 1.5) * K);
  const body = o.color || '#c2593b', roof = shade(body, 0.2), dark = shade(body, -0.4), glass = RAMP.glass[1];
  const fE = { w: L, h: Wd + H }, fS = { w: Wd, h: L + H };
  const { c, g } = makeCanvas(fE.w + fS.w * 2 + 4, Math.max(fE.h, fS.h));
  const gl = makeCanvas(fE.w + fS.w * 2 + 4, Math.max(fE.h, fS.h));
  // east-facing: roof band on top, side face below
  const bus = o.kind === 'bus' || o.kind === 'train';
  px(g, 0, 0, L, Wd, roof); px(g, 0, Wd, L, H, body); px(g, 0, Wd + H - 2, L, 2, dark);
  if (!bus) { px(g, Math.round(L * 0.3), 1, Math.round(L * 0.4), Wd - 2, shade(body, 0.35)); px(g, Math.round(L * 0.68), 1, 3, Wd - 2, glass); }
  for (let x = 3; x < L - 4; x += bus ? 6 : Math.max(6, L - 8)) px(g, x, Wd + 2, bus ? 4 : Math.min(L - 8, 14), Math.max(2, H * 0.35), glass);
  if (!bus) px(g, Math.round(L * 0.3), Wd + 2, Math.round(L * 0.45), Math.max(2, H * 0.35), glass);
  px(g, 3, Wd + H - 3, 4, 3, RAMP.ink[1]); px(g, L - 7, Wd + H - 3, 4, 3, RAMP.ink[1]);
  px(gl.g, L - 2, Wd + H - 6, 2, 2, LIGHT.windowHot);
  // south-facing (front toward the viewer) at x0 = L + 2; north-facing (rear) at x1
  const x0 = L + 2, x1 = L + 2 + Wd + 2;
  for (const [x, front] of [[x0, true], [x1, false]]) {
    px(g, x, 0, Wd, L, roof); px(g, x + 1, front ? L - Math.round(L * 0.35) : 2, Wd - 2, 3, glass);
    px(g, x, L, Wd, H, body); px(g, x + 2, L + 1, Wd - 4, Math.max(2, H * 0.4), front ? glass : shade(body, -0.2)); px(g, x, L + H - 2, Wd, 2, dark);
    px(front ? gl.g : g, x + 1, L + H - 4, 2, 2, front ? LIGHT.windowHot : RAMP.rust[2]); px(front ? gl.g : g, x + Wd - 3, L + H - 4, 2, 2, front ? LIGHT.windowHot : RAMP.rust[2]);
  }
  const frames = [{ x: 0, y: 0, w: fE.w, h: fE.h, ax: L >> 1, ay: H + (Wd >> 1) }, { x: x0, y: 0, w: fS.w, h: fS.h, ax: Wd >> 1, ay: H + (L >> 1) }, { x: x1, y: 0, w: fS.w, h: fS.h, ax: Wd >> 1, ay: H + (L >> 1) }];
  return { canvas: c, glow: gl.c, w: c.width, h: c.height, ax: L >> 1, ay: H + (Wd >> 1), frames, anims: { drive: { e: [0], s: [1], n: [2] } } };
}

// Tree: trunk + layered round canopy. kind 0 broadleaf, 1 conifer, 2 street, 3 birch, 4 palm. s = scale.
export function paintTree(kind = 0, s = 1, seed = 1) {
  const r = rng(seed), F = RAMP.foliage;
  const R = Math.round((kind === 2 ? 26 : kind === 1 ? 22 : 34) * s), trunkH = Math.round((kind === 4 ? 40 : 18) * s);
  const W = R * 2 + 2, H = R * 2 + trunkH;
  const { c, g } = makeCanvas(W, H);
  px(g, R - 1, H - trunkH - 2, 4, trunkH + 2, RAMP.wood[1]); px(g, R - 1, H - trunkH - 2, 1, trunkH + 2, RAMP.wood[2]);
  const cy = H - trunkH - R + 4;
  const blob = (x, y, rr, col) => { g.fillStyle = col; for (let j = -rr; j <= rr; j++) { const w = Math.round(Math.sqrt(rr * rr - j * j)); g.fillRect(x - w, y + j, w * 2, 1); } };
  if (kind === 1) { for (let i = 0; i < 5; i++) { const y = cy - R + 6 + i * (R / 2.6); const w = 4 + i * (R / 5); g.fillStyle = i % 2 ? F[1] : F[2]; g.fillRect(R + 1 - w, y, w * 2, R / 2.6 + 2); } }
  else {
    blob(R + 1, cy + 2, R - 1, F[1]); blob(R - 1, cy, R - 3, F[2]);
    for (let i = 0; i < 6; i++) blob(R + 1 + Math.round((r() - 0.5) * R), cy + Math.round((r() - 0.6) * R * 0.8), Math.round(R * 0.32), r.chance(0.5) ? F[3] : F[2]);
    blob(R - Math.round(R * 0.3), cy - Math.round(R * 0.35), Math.round(R * 0.25), F[4]);
  }
  return { canvas: c, w: W, h: H, ax: R + 1, ay: H - 1 };
}

// Small street props. kind: lamp, bench, postbox, phonebox, bin, bollard, shelter, beacon
export function paintProp(kind, o = {}) {
  const S = {
    lamp: () => { const h = Math.round((o.h || 5) * K); const { c, g } = makeCanvas(7, h + 4); const gl = makeCanvas(7, h + 4); px(g, 3, 4, 1, h, RAMP.metal[1]); px(g, 2, h + 2, 3, 2, RAMP.metal[0]); px(g, 1, 1, 5, 3, RAMP.metal[2]); px(gl.g, 1, 2, 5, 2, LIGHT.sodium); px(g, 2, 2, 3, 1, RAMP.gold[3]); return { canvas: c, glow: gl.c, w: 7, h: h + 4, ax: 3, ay: h + 3 }; },
    bench: () => { const { c, g } = makeCanvas(29, 12); px(g, 0, 2, 29, 3, RAMP.wood[3]); px(g, 0, 5, 29, 4, RAMP.wood[2]); px(g, 0, 8, 29, 1, RAMP.wood[1]); px(g, 2, 9, 2, 3, RAMP.metal[1]); px(g, 25, 9, 2, 3, RAMP.metal[1]); return { canvas: c, w: 29, h: 12, ax: 14, ay: 10 }; },
    postbox: () => { const { c, g } = makeCanvas(9, 21); px(g, 0, 2, 9, 19, RAMP.rust[2]); px(g, 1, 0, 7, 3, RAMP.rust[3]); px(g, 2, 7, 5, 1, RAMP.ink[0]); px(g, 8, 3, 1, 18, RAMP.rust[1]); return { canvas: c, w: 9, h: 21, ax: 4, ay: 20 }; },
    phonebox: () => { const { c, g } = makeCanvas(17, 44); px(g, 0, 0, 17, 44, RAMP.rust[2]); px(g, 3, 8, 11, 26, RAMP.glass[2]); px(g, 0, 0, 17, 3, RAMP.rust[3]); px(g, 16, 0, 1, 44, RAMP.rust[1]); return { canvas: c, w: 17, h: 44, ax: 8, ay: 43 }; },
    bin: () => { const { c, g } = makeCanvas(9, 15); px(g, 0, 0, 9, 15, RAMP.ink[1]); px(g, 0, 2, 9, 1, RAMP.gold[2]); px(g, 1, 0, 7, 1, RAMP.ink[2]); return { canvas: c, w: 9, h: 15, ax: 4, ay: 14 }; },
    bollard: () => { const { c, g } = makeCanvas(4, 12); px(g, 0, 0, 4, 12, RAMP.ink[1]); px(g, 0, 2, 4, 1, RAMP.paper[2]); return { canvas: c, w: 4, h: 12, ax: 2, ay: 11 }; },
    beacon: () => { const { c, g } = makeCanvas(4, 30); const gl = makeCanvas(4, 30); for (let y = 6; y < 30; y += 4) px(g, 1, y, 2, 2, y % 8 ? RAMP.ink[0] : RAMP.paper[3]); px(g, 0, 0, 4, 5, RAMP.gold[2]); px(gl.g, 0, 0, 4, 5, LIGHT.sodium); return { canvas: c, glow: gl.c, w: 4, h: 30, ax: 2, ay: 29 }; },
  };
  return (S[kind] || S.bin)();
}

// Animals / birds: tiny 2-frame sheets. kind gull|pigeon|duck|cat|dog
export function paintAnimal(kind, tint) {
  const col = typeof tint === 'number' ? '#' + (tint & 0xffffff).toString(16).padStart(6, '0') : tint;
  const C = { gull: ['#f4f2ec', '#9aa3ad'], pigeon: ['#8d939b', '#5d656f'], duck: ['#8c6040', '#2e5c40'], cat: [col || '#b7b2aa', shade(col || '#b7b2aa', -0.35)], dog: [col || '#d8a85c', shade(col || '#d8a85c', -0.35)] }[kind] || ['#999', '#666'];
  const big = kind === 'dog' ? 1.4 : kind === 'cat' ? 1.1 : 1;
  const w = Math.round(10 * big), h = Math.round(8 * big);
  const { c, g } = makeCanvas(w * 3, h);
  for (let f = 0; f < 3; f++) {
    const o = f * w;
    if (kind === 'cat' || kind === 'dog') { px(g, o + 1, h - 5, w - 3, 3, C[0]); px(g, o + w - 4, h - 7, 3, 3, C[0]); px(g, o + 1, h - 2, 1, 2, C[1]); px(g, o + w - 4, h - 2, 1, 2, C[1]); px(g, o, h - 6 - (f === 1 ? 1 : 0), 1, 2, C[1]); }
    else if (f < 2) { px(g, o + 3, h - 4, 5, 3, C[0]); px(g, o + 7, h - 5, 2, 2, C[0]); px(g, o + 9, h - 4, 1, 1, RAMP.gold[2]); px(g, o + 2, h - 4 - (f ? 2 : 0), 3, 1, C[1]); px(g, o + 4, h - 1, 1, 1, RAMP.gold[1]); }
    else { px(g, o + 4, h - 4, 3, 2, C[0]); px(g, o, h - 6, 4, 1, C[1]); px(g, o + 7, h - 6, 3, 1, C[1]); }
  }
  return { canvas: c, w: w * 3, h, ax: w >> 1, ay: h - 1, frames: [0, 1, 2].map((f) => ({ x: f * w, y: 0, w, h, ax: w >> 1, ay: h - 1 })), anims: { idle: { right: [0] }, walk: { right: [0, 1], fps: 6 }, fly: { right: [2, 1], fps: 8 } } };
}

// Focus ring (gold ellipse outline) and a generic marker. r in metres.
export function paintRing(r) {
  const R = Math.max(5, Math.round(r * PPM)), Ry = Math.max(3, Math.round(R * 0.6));
  const { c, g } = makeCanvas(R * 2 + 3, Ry * 2 + 3);
  g.fillStyle = '#f2c25c';
  for (let a = 0; a < 360; a += 1) { const t = a * Math.PI / 180; g.fillRect(Math.round(R + 1 + Math.cos(t) * R), Math.round(Ry + 1 + Math.sin(t) * Ry), 1, 1); }
  return { canvas: c, w: c.width, h: c.height, ax: R + 1, ay: Ry + 1 };
}
