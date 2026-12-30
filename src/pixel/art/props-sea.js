// props-sea.js: seaside and market props (beach huts, boats, lobster pots, buoys, deckchairs, ice-cream cart and kiosk,
// market stall, bunting and festoons, planters). Same sprite conventions as props-street.js.
import { rng, LIGHT } from './palette.js';
import { Img, sprite, sheet, shadeHex, h2, vnoise } from './tiles-img.js';
import { box, cyl, ramp } from './props-kit.js';

const memo = new Map(); const mm = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
export const HUT_COLOURS = ['#e0503a', '#f0c040', '#3f7f8c', '#8fa58a', '#f4f1ea', '#5b8fd0', '#e88a5a', '#d070b0'];

// ---- beach hut: 3.2 m wide gable-front hut on a low plinth. colour = hex (world uses HUT_COLOURS[k % 8]); sprite ~58x96
export function paintBeachHut(colour = '#e0503a', trim = '#f4f1ea') {
  return mm('hut' + colour + trim, () => {
    const W = 60, D = 34, WALL = 30, PEAK = 42, x0 = 4, x1 = x0 + 52, cx = 30, gb0 = PEAK + 4, gb = gb0 + D, H = gb + 6;
    const im = new Img(W, H), C = ramp(colour), T = ramp(trim);
    im.rect(x0 - 1, gb - 1, 54, 4, '#8a6a4c'); im.hline(x0 - 1, gb - 1, 54, '#b08a60'); im.hline(x0 - 1, gb + 2, 54, '#4a3626'); // plinth
    // roof planes (ridge runs north-south): paint boards in the hut colour
    for (let x = x0 - 2; x < x1 + 2; x++) {
      const lit = x < cx, u = Math.min(1, Math.abs(x - cx) / (cx - x0 + 2)), lift = Math.round(PEAK - (PEAK - WALL - 2) * u);
      for (let g = gb0; g <= gb; g++) { const bd = (g - gb0) % 5 === 4; let c = lit ? (bd ? C[2] : C[3]) : (bd ? C[0] : C[1]); if (x === x0 - 2 || x === x1 + 1) c = lit ? C[4] : C[0]; if (g === gb) c = lit ? C[4] : C[2]; im.set(x, g - lift, c); }
    }
    for (let g = gb0; g <= gb; g++) im.set(cx, g - PEAK, T[4]);
    // gable triangle on the front wall
    for (let k = 0; k < PEAK - WALL; k++) { const hw = Math.round(26 * (1 - k / (PEAK - WALL))); for (let x = -hw; x <= hw; x++) im.set(cx + x, gb - WALL - 1 - k, (k % 3 === 2) ? T[2] : T[3]); }
    for (let t = 0; t < 26; t++) { const y = gb - WALL - 1 - Math.round(t * (PEAK - WALL) / 26); im.set(cx - 26 + t, y, T[4]); im.set(cx + 26 - t, y, T[1]); }
    // front wall boards
    for (let y = 0; y < WALL; y++) for (let x = x0; x < x1; x++) { let c = y % 4 === 3 ? C[1] : y % 4 === 0 ? C[3] : C[2]; if (x === x0) c = C[4]; else if (x >= x1 - 2) c = C[1]; im.set(x, gb - WALL + y, c); }
    im.hline(x0 - 1, gb - WALL, 54, T[4]); im.hline(x0 - 1, gb - WALL - 1, 54, T[2]);
    // door, brass knob, little windows
    const dx = cx - 8; im.rect(dx, gb - 27, 16, 27, T[3]); im.rect(dx + 1, gb - 26, 14, 26, T[2]); for (let y = 0; y < 24; y += 4) im.hline(dx + 1, gb - 26 + y, 14, T[1]); im.vline(dx + 7, gb - 26, 26, T[0]); im.rect(dx + 10, gb - 14, 2, 2, '#d2a656'); im.set(dx + 10, gb - 14, '#f8e6bc');
    im.rect(dx + 3, gb - 23, 4, 4, '#8fbccb'); im.set(dx + 3, gb - 23, '#d6eef2'); im.rect(dx + 9, gb - 23, 4, 4, '#8fbccb');
    for (const sx of [x0 + 5, x1 - 7]) for (let y = 3; y < WALL - 3; y++) im.set(sx, gb - WALL + y, T[3]);
    return sprite(im.outline(-0.55), cx, gb - D / 2 | 0, { sortDy: D / 2 });
  });
}

// ---- boats on the shingle. kind: row (3.5 m clinker dinghy) | fishing (6 m with wheelhouse). facing e|w. colour hex.
export function paintBoat(kind = 'row', colour = '#2f6f8f', facing = 'e') {
  return mm(`boat${kind}${colour}${facing}`, () => {
    const L = kind === 'row' ? 56 : 96, B = kind === 'row' ? 22 : 30, RIM = kind === 'row' ? 7 : 10, W = L + 6, gy0 = RIM + 14, gy1 = gy0 + B, Hh = gy1 + 4;
    const im = new Img(W, Hh), C = ramp(colour), cr = ramp('#f1ebde'), wd = ramp('#8c6040');
    const half = (x) => { const t = (x - 3) / L, e = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI); return Math.pow(e, 0.55) * B / 2; };
    const cy = (gy0 + gy1) / 2;
    // hull side below the gunwale (south side): crescent of clinker planks
    for (let x = 3; x < 3 + L; x++) { const h = half(x), yb = Math.round(cy + h), sheer = 0 + (Math.abs(x - (3 + L / 2)) / (L / 2)) * 3; for (let k = 0; k < RIM; k++) { const y = yb - RIM + k + 1 - Math.round(sheer * 0.0); const c = k < 1 ? C[4] : k === RIM - 1 ? C[0] : (k % 3 === 0 ? C[3] : C[2]); im.set(x, y + Math.round(sheer * 0.7), c); } }
    // top (gunwale ring + interior)
    for (let x = 3; x < 3 + L; x++) { const h = half(x), top = Math.round(cy - h) - RIM, bot = Math.round(cy + h) - RIM; for (let y = top; y <= bot; y++) { const edge = y - top < 2 || bot - y < 2; im.set(x, y, edge ? cr[3] : (y - top < 4 ? wd[0] : wd[1])); } }
    // thwarts and floorboards
    for (let i = 1; i < (kind === 'row' ? 4 : 6); i++) { const x = 3 + Math.round(L * i / (kind === 'row' ? 4 : 6)), h = half(x); im.rect(x, Math.round(cy - h) - RIM + 2, 3, Math.max(1, Math.round(2 * h) - 3), wd[3]); im.vline(x, Math.round(cy - h) - RIM + 2, Math.max(1, Math.round(2 * h) - 3), wd[4]); }
    if (kind === 'fishing') { box(im, 3 + Math.round(L * 0.58), gy0 + 2, 3 + Math.round(L * 0.58) + 24, gy1 - 2, 20, ramp('#f1ebde')); const px = 3 + Math.round(L * 0.58); im.rect(px + 3, gy1 - 2 - 20 + 4, 7, 6, '#2d4a5e'); im.rect(px + 13, gy1 - 2 - 20 + 4, 7, 6, '#2d4a5e'); im.rect(px - 1, gy0 + 2 - 20 - 3, 26, 3, ramp('#c2593b')[2]); }
    im.line(3, Math.round(cy) - RIM + 1, 3, Math.round(cy) - RIM - 1, cr[4]);
    const o = im.outline(-0.55); return sprite(facing === 'e' ? o : o.flipH(), W >> 1, Math.round(cy), { sortDy: B / 2 });
  });
}

export function paintLobsterPot(variant = 0) {
  return mm('pot' + variant, () => {
    const im = new Img(18, 16), ax = 9;
    im.ell(ax, 9, 7.5, 5.5, (x, y, nx, ny, d) => { if (y > 11) return 0; const mesh = ((Math.floor(x) + Math.floor(y)) % 3 === 0); const c = nx + ny < -0.3 ? '#9fb0a0' : nx + ny > 0.4 ? '#4a5a52' : '#6f8478'; return mesh ? c : shadeHex(c, -0.35); });
    im.rect(ax - 8, 11, 17, 2, '#6b4530'); im.hline(ax - 8, 11, 17, '#b0825a'); im.hline(ax - 8, 13, 17, '#3a2418');
    im.hline(ax - 3, 5, 7, '#14181f'); im.set(ax, 3, '#c8202a'); im.line(ax, 4, ax + 1, 7, '#d6c9a0');
    if (variant) { im.rect(ax - 8, 0, 0, 0, '#000'); }
    return sprite(im.outline(-0.5), ax, 12);
  });
}
export function paintBuoy(colour = '#c8202a') {
  return mm('buoy' + colour, () => {
    const im = new Img(10, 12), ax = 5;
    im.disc(ax, 6, 4.5, (x, y, nx, ny) => (y < 6 && y > 4 ? '#f4f1ea' : nx + ny < -0.3 ? shadeHex(colour, 0.3) : nx + ny > 0.4 ? shadeHex(colour, -0.4) : colour)); im.set(ax - 1, 3, '#fff');
    im.set(ax, 1, '#6b4530'); im.set(ax, 0, '#d6c9a0');
    return sprite(im.outline(-0.5), ax, 10);
  });
}
// ---- striped deckchair, 4 colourways, facing south (back toward north)
export function paintDeckchair(i = 0) {
  return mm('deck' + i, () => {
    const cols = [['#c8202a', '#f4f1ea'], ['#2a7f86', '#f4f1ea'], ['#e3b23c', '#f4f1ea'], ['#d9446b', '#f1d9a8']][i % 4], im = new Img(14, 24), wd = ramp('#b0825a');
    for (let y = 0; y < 9; y++) for (let x = 2; x < 12; x++) im.set(x, 2 + y, (x >> 1) % 2 ? cols[0] : cols[1]); // backrest
    for (let y = 0; y < 8; y++) for (let x = 2; x < 12; x++) { const c = (x >> 1) % 2 ? cols[0] : cols[1]; im.set(x, 11 + y, y > 6 ? shadeHex(c, -0.3) : c); } // seat
    im.vline(1, 2, 17, wd[3]); im.vline(12, 2, 17, wd[1]); im.hline(2, 2, 10, wd[3]); im.vline(2, 19, 3, wd[1]); im.vline(11, 19, 3, wd[1]); im.hline(1, 21, 12, wd[0]);
    for (let x = 3; x < 11; x += 2) im.set(x, 12, '#fff');
    return sprite(im.outline(-0.5), 7, 19);
  });
}

// ---- ice-cream cart (2.2 m) with striped umbrella; kiosk (4 m pink hut, 'Ices' sign, glow strip)
export function paintIceCreamCart(colour = '#f4c6d4') {
  return mm('icecart' + colour, () => {
    const W = 56, H = 64, im = new Img(W, H), gl = new Img(W, H), C = ramp(colour), cr = ramp('#f6f3ec');
    // wheels, body, counter
    for (const cx of [10, 38]) { im.ell(cx, 51, 5, 5, (x, y, nx, ny, d) => (d > 0.6 ? '#1b1b1b' : '#8a939d')); }
    box(im, 6, 36, 42, 52, 14, C); im.rect(6, 40, 36, 3, cr[3]); for (let x = 7; x < 41; x += 4) im.rect(x, 40, 2, 3, '#e46a8a');
    im.rect(8, 38, 32, 1, '#fff'); box(im, 4, 36, 44, 40, 20, cr); im.hline(4, 16, 40, '#e46a8a');
    // handle bar
    im.hline(42, 40, 10, '#6d7378'); im.vline(51, 36, 6, '#6d7378');
    // umbrella
    im.vline(24, 8, 28, '#c3cbd2'); const cx = 24, cy = 10;
    im.ell(cx, cy, 22, 9, (x, y, nx, ny, d) => { const k = Math.floor(((Math.atan2(ny, nx) + Math.PI) / 6.283) * 10); const c = k % 2 ? '#f6f3ec' : '#d9446b'; return nx + ny > 0.5 ? shadeHex(c, -0.25) : c; });
    im.set(cx, 3, '#c9a646'); im.set(cx, 2, '#e9c98f');
    // ice-cream glyph on counter
    im.rect(21, 5 + 28, 6, 0, '#000');
    return sprite(im.outline(-0.5), 24, 50, { sortDy: 3, glow: gl.toCanvas() });
  });
}
export function paintIceKiosk() {
  return mm('kiosk', () => {
    const W = 76, D = 36, H = 36 + 22 + 14, im = new Img(W, H), gl = new Img(W, H), C = ramp('#f4c6d4'), x0 = 6, gy0 = 38, gy1 = gy0 + D;
    box(im, x0, gy0, x0 + 64, gy1, 31, C);
    // roof: striped pyramid seen from above (pink/cream), lifted 31px
    for (let y = 0; y < D + 8; y++) for (let x = 0; x < 70; x++) { const u = Math.abs(x - 35) / 35, v = Math.abs(y - (D + 8) / 2) / ((D + 8) / 2); if (Math.max(u, v) > 1) continue; const c = (Math.floor(x / 7)) % 2 ? '#f6f3ec' : '#e46a8a'; const lit = x < 35 ? 1 : 0; im.set(x0 - 3 + x, gy0 - 31 - 7 + y, (x === 0 || y === 0) ? '#fff' : lit ? c : shadeHex(c, -0.2)); }
    im.rect(x0 + 8, gy1 - 31 + 5, 48, 14, '#2d4a5e'); im.rect(x0 + 9, gy1 - 31 + 6, 46, 12, '#8fbccb'); gl.rect(x0 + 9, gy1 - 31 + 6, 46, 12, '#ffe2b0'); for (let x = 0; x < 46; x += 9) im.vline(x0 + 9 + x, gy1 - 31 + 6, 12, '#f6f3ec');
    im.rect(x0 + 8, gy1 - 31 + 20, 48, 4, '#f6f3ec'); im.rect(x0 + 8, gy1 - 31 + 24, 48, 2, '#8d8a86');
    im.rect(x0 + 18, gy1 - 31 - 6, 28, 8, '#f6f3ec'); for (let i = 0; i < 4; i++) im.rect(x0 + 21 + i * 6, gy1 - 31 - 4, 4, 4, i % 2 ? '#d0457a' : '#8f2e58'); // 'Ices' sign
    im.rect(x0 + 24, gy1 - 31 + 4, 0, 0, '#000');
    return sprite(im.outline(-0.5), x0 + 32, gy1 - D / 2 | 0, { glow: gl.toCanvas(), sortDy: D / 2 });
  });
}
// ---- market stall (3 m): striped awning, trestle counter, produce crates. colour pair
export function paintMarketStall(colour = '#c8202a', variant = 0) {
  return mm('stall' + colour + variant, () => {
    const W = 56, H = 70, im = new Img(W, H), gy0 = 36, gy1 = 56, x0 = 4, wd = ramp('#8c6040');
    for (const x of [x0 + 1, x0 + 45]) for (let y = 0; y < 30; y++) { im.set(x, gy1 - 1 - y, wd[2]); im.set(x + 1, gy1 - 1 - y, wd[0]); }
    // counter with crates
    box(im, x0 + 2, gy0 + 6, x0 + 46, gy1 - 1, 10, wd);
    const prod = [['#c8202a', '#e85d4a', '#f2b632'], ['#69a64c', '#9ccc63', '#e8d29a'], ['#e07f57', '#f2ab83', '#c2593b'], ['#b065c9', '#e79aa3', '#69a64c']][variant % 4];
    for (let i = 0; i < 5; i++) { const cx = x0 + 5 + i * 8; im.rect(cx, gy1 - 17, 7, 5, ramp('#b0825a')[3]); for (let k = 0; k < 6; k++) im.set(cx + k, gy1 - 18 - (k % 2), prod[(i + k) % 3]); }
    // awning: front valance with scallops + sloped top
    for (let y = 0; y < 18; y++) for (let x = 0; x < 54; x++) { const c = (x >> 3) % 2 ? '#f6f3ec' : colour; im.set(x0 - 2 + x, gy0 - 30 + y, y < 2 ? '#ffffff' : (x + y) % 11 === 0 ? shadeHex(c, -0.12) : c); }
    for (let x = 0; x < 54; x++) { const c = (x >> 3) % 2 ? '#f6f3ec' : colour; const sc = 3 - Math.abs((x % 8) - 4) * 0.75; for (let k = 0; k < sc; k++) im.set(x0 - 2 + x, gy0 - 12 + k, shadeHex(c, -0.18)); }
    return sprite(im.outline(-0.5), x0 + 24, gy1 - 6, { sortDy: 6 });
  });
}

// ---- bunting / festoon strings. paintString(len px, orient 'h'|'v', kind 'bunting'|'festoon', seed) -> 3 sway frames (flags flutter; festoon has glow bulbs)
// 'h': a catenary along screen x with the lowest point sagging `sag` px (ends at the top corners). 'v': along screen y (a span across a N-S street) with flags drawn to the side.
export function paintString(len = 96, orient = 'h', kind = 'bunting', seed = 1) {
  return mm(`str${len}${orient}${kind}${seed}`, () => {
    const FLAG = ['#c8202a', '#f4f1ea', '#1f3a5f', '#e3b23c', '#2a7f86', '#d9446b', '#f4f1ea', '#5b8fd0'], BULB = ['#ffd27a', '#ff8a6a', '#8adfff', '#b6ff8a', '#ffe8b0'];
    const sag = Math.max(4, Math.round(len * 0.08)), W = orient === 'h' ? len + 2 : 14, H = orient === 'h' ? sag + 14 : len + 2, frames = [], gls = [];
    for (let f = 0; f < 3; f++) {
      const im = new Img(W, H), gl = new Img(W, H), sw = f - 1;
      const P = (t) => orient === 'h' ? [1 + t * len, 1 + sag * 4 * t * (1 - t)] : [3 + sag * 0.35 * 4 * t * (1 - t) * 0, 1 + t * len];
      const n = Math.floor(len / (kind === 'bunting' ? 7 : 6));
      for (let i = 0; i <= len; i++) { const [x, y] = P(i / len); im.set(x, y, '#3a3a3a'); }
      for (let k = 1; k < n; k++) {
        const [x, y] = P(k / n);
        if (kind === 'bunting') { const c = FLAG[(k + seed) % FLAG.length]; const dx = sw * (k % 2 ? 1 : -1) * (orient === 'h' ? 1 : 0);
          if (orient === 'h') for (let j = 0; j < 5; j++) { const hw = 3 - Math.floor(j * 0.65); for (let i = -hw; i <= hw; i++) im.set(Math.round(x) + i + (j > 2 ? dx : 0), Math.round(y) + 1 + j, j === 0 ? shadeHex(c, 0.2) : i < 0 ? c : shadeHex(c, -0.2)); }
          else for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - j; i++) im.set(Math.round(x) + 1 + i + sw * (j > 1 ? 1 : 0), Math.round(y) + j, i === 0 ? shadeHex(c, 0.2) : c); }
        else { const c = BULB[(k + seed) % BULB.length]; const bx = Math.round(x) + (orient === 'v' ? 1 : 0), by = Math.round(y) + (orient === 'h' ? 2 : 0); im.set(bx, by, '#fff'); im.set(bx, by + 1, c); gl.set(bx, by, c); gl.set(bx, by + 1, c); gl.set(bx + 1, by, c); }
      }
      frames.push(im); gls.push(gl);
    }
    const sp = sheet(frames, orient === 'h' ? 1 : 3, 1, kind === 'festoon' ? gls : null); sp.endA = { x: orient === 'h' ? 1 : 3, y: 1 }; sp.endB = { x: orient === 'h' ? len + 1 : 3, y: orient === 'h' ? 1 : len + 1 }; return sp;
  });
}

// ---- planters. box (1.8 m square stone planter for the prom palms; palm sprite is raised ~7 px), tub (round flower tub), trough
export function paintPlanterBox() {
  return mm('pbox', () => {
    const S = 29, im = new Img(S + 4, 7 + S + 4), C = ramp('#bfb4a0'); box(im, 2, 7 + 2, 2 + S, 7 + 2 + S, 7, C);
    for (let y = 9; y < 9 + S - 1; y++) for (let x = 5; x < S - 1; x++) if (h2(x, y, 3) > 0.15) im.set(x + 0, y, h2(x, y, 4) > 0.7 ? '#6b4530' : '#4a2f22');
    return sprite(im.outline(-0.45), (S + 4) >> 1, 7 + 2 + S / 2 | 0, { sortDy: S / 2, topDy: -7 });
  });
}
export function paintTub(colour = '#e85d4a', seed = 1) {
  return mm('tub' + colour + seed, () => {
    const im = new Img(20, 22), ax = 10, wd = ramp('#8c6040'), r = rng(seed);
    cyl(im, ax, 19, 7, 8, wd, ramp('#4a2f22'));
    im.disc(ax, 10, 6.5, (x, y, nx, ny) => (nx + ny < -0.2 ? '#69a64c' : '#447f45'));
    for (let i = 0; i < 8; i++) { const x = ax + r.int(-5, 5), y = 7 + r.int(-3, 3); im.set(x, y, r.chance(0.6) ? colour : '#fff2d6'); im.set(x + 1, y, shadeHex(colour, 0.25)); }
    return sprite(im.outline(-0.5), ax, 17);
  });
}
export { LIGHT, vnoise };
