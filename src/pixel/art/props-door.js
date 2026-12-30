// props-door.js: the entrance kit. Diegetic art that marks where a building is entered when its door is on a
// wall the oblique view cannot show (north, east, west), plus the night light spill and the proximity hint.
// Pure painters (no THREE, no ctx, no Math.random): the same input always gives the same pixels.
//
// Everything is painted in a canonical frame, wall along the bottom row and "outward" (away from the building,
// onto the pavement) pointing up the image, then turned to the door's facing:
//   'n' outward = up the screen, 'e' = right, 'w' = left, 's' = down. The anchor (ax, ay) is always the centre of
//   the doorway on the wall line (the footprint edge), so the engine places a sprite at the logic door's wall point.
//
// paintPorch({ facing, kind, seed, col, under }) -> sprite (ground-layer art: lies flat on the pavement)
//   kind: 'shop' | 'cafe' | 'pub' | 'civic' | 'church' | 'home'. col: canopy colour (the building's awning / frame).
//   under: px the doorway is already covered by the building's own art (an E/W awning strip or portico): no
//   canopy is drawn and the step + mat start that far out. A stone step, a coir mat (a gravel path apron and a
//   lychgate for the church) and a canopy seen from above: striped scalloped awning (shop, café), slate pentice
//   with a lantern (pub), glass-and-iron canopy (civic). glow: lamps beside / under the canopy.
// paintSpill({ facing, w, cover }) -> sprite (ground layer). Warm doorway light falling out across the pavement in three
//   Bayer-dithered bands, the same pixels in `glow`. The engine fades it in with the night (alpha = glow factor).
// paintDoorHint({ facing, w, h }) -> sheet, 4 frames (pulse). A soft cream outline round the doorway: on the
//   ground round the step for n/e/w, upright round the painted door (w × h px) for s. Anchor = wall point.
// paintHintArrow(dir) -> sheet, 4 frames: a small cream chevron bobbing 0,1,2,1 px toward its tip; dir 'down' | 'up' |
//   'left' | 'right'. Anchor = its tip (the engine sets it just beyond the step / mat). glow: the same pixels.
import { RAMP, LIGHT, rng } from './palette.js';
import { Img, sprite, sheet, shadeHex, bayer } from './tiles-img.js';
import { ramp } from './props-kit.js';

const memo = new Map(); const mm = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };

// canonical (wall at the bottom, outward up) -> facing. Returns { img, ax, ay } with the anchor on the wall line.
function turn(im, ax, facing) {
  const W = im.w, H = im.h; // canonical anchor: (ax, H) = the wall line below the last row
  if (facing === 'n') return { img: im, ax, ay: H };
  if (facing === 's') { const o = new Img(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o.d[(H - 1 - y) * W + x] = im.d[y * W + x]; return { img: o, ax, ay: 0 }; }
  const o = new Img(H, W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = im.d[y * W + x]; if (!p) continue;
    if (facing === 'e') o.d[x * H + (H - 1 - y)] = p; // outward (up) -> right; along-wall x -> down
    else o.d[x * H + y] = p;                        // 'w': outward -> left
  }
  return { img: o, ax: facing === 'e' ? 0 : H, ay: ax };
}

// stone step (u: along the wall, v: rows out from the wall) and a coir mat beyond it, painted at rows y0..
function stepAndMat(im, cx, yWall, sw, sd, mw, md, R, path) {
  const S = RAMP.stone;
  for (let v = 0; v < sd; v++) for (let u = 0; u < sw; u++) {
    const x = cx - (sw >> 1) + u, y = yWall - 1 - v; const edge = v === sd - 1, side = u === 0 || u === sw - 1;
    let c = S[4]; if (edge) c = S[2]; else if (side) c = S[3]; else if (v > 1 && Math.abs(u - sw / 2) < sw * 0.22 && bayer(x, y) < 0.35) c = S[3]; // worn middle
    im.set(x, y, c);
  }
  im.hline(cx - (sw >> 1), yWall - sd, sw, S[1]); // shadowed lip where the step meets the pavement
  if (path) { // church: gravel apron instead of a mat
    for (let v = 0; v < md; v++) for (let u = 0; u < mw; u++) { const x = cx - (mw >> 1) + u, y = yWall - sd - 1 - v; const n = (x * 7 + y * 13 + (x * y) % 5) % 9; im.set(x, y, n < 2 ? '#b8ad98' : n < 6 ? '#cfc4ae' : '#e2d8c2'); }
    return;
  }
  const C = ['#7a5434', '#96683f', '#b08458', '#c49866'];
  for (let v = 0; v < md; v++) for (let u = 0; u < mw; u++) {
    const x = cx - (mw >> 1) + u, y = yWall - sd - 1 - v; const border = v === 0 || v === md - 1 || u === 0 || u === mw - 1, inner = v === 1 || v === md - 2 || u === 1 || u === mw - 2;
    im.set(x, y, border ? C[0] : inner ? C[1] : (u + (v >> 1)) % 3 === 0 ? C[2] : C[3]);
  }
  void R;
}

export function paintPorch(o = {}) {
  const facing = o.facing || 'n', kind = o.kind || 'shop', col = o.col || '#2a7f86', under = Math.max(0, o.under | 0), seed = o.seed | 0;
  return mm(`porch:${facing}:${kind}:${col}:${under}:${seed}`, () => {
    const R = rng(seed + 7), W = 52, cx = W >> 1, H = under + 26, base = new Img(W, H), im = new Img(W, H), gl = new Img(W, H), yW = H; // yW: the wall line (just below the image); base: flat (no outline), im: the canopy
    const church = kind === 'church';
    const sd = under ? 4 : kind === 'civic' || church ? 12 : 10, sw = kind === 'civic' ? 40 : church ? 22 : 32;
    stepAndMat(base, cx, yW - under, sw, sd, church ? 16 : kind === 'civic' ? 28 : 22, church ? 12 : 10, R, church);
    if (!under) {
      const cw = kind === 'home' ? 28 : kind === 'pub' ? 40 : kind === 'church' ? 34 : 44, half = cw >> 1, x0 = cx - half;
      if (kind === 'shop' || kind === 'cafe') {
        // striped awning seen from above: stripes run outward, a scalloped valance on the outer edge
        const A = ramp(col), C = RAMP.cream, dp = kind === 'cafe' ? 12 : 11;
        for (let v = 0; v < dp; v++) for (let u = 0; u < cw; u++) {
          const x = x0 + u, y = yW - 1 - v, st = Math.floor(u / 4) & 1, fold = v < 2;
          im.set(x, y, st ? (fold ? C[2] : u < 3 ? C[4] : C[3]) : fold ? A[1] : u < 3 ? A[3] : A[2]);
        }
        for (let u = 0; u < cw; u++) { const x = x0 + u, st = Math.floor(u / 4) & 1, k = u % 4; const drop = k === 0 || k === 3 ? 1 : 2; for (let j = 0; j < drop; j++) im.set(x, yW - 1 - dp - j, st ? C[1] : A[0]); }
        im.hline(x0, yW - 1, cw, A[0]); // shadow line where it meets the eave
        // brass lamps either side of the door, just outside the awning (night glow)
        for (const s of [-1, 1]) { const lx = cx + s * (half + 2); im.set(lx, yW - 2, '#3a2f2a'); im.set(lx, yW - 3, '#e9c98f'); gl.set(lx, yW - 3, LIGHT.window); im.set(lx, yW - 4, '#3a2f2a'); }
      } else if (kind === 'pub' || kind === 'church' || kind === 'home') {
        // painted timber hood in the building's colour, gold-lined (pub, home) / slate lychgate roof with a ridge
        // (church); lead flashing at the wall. Timber, not slate: a slate hood vanished against slate roofs.
        const church = kind === 'church', Sl = church ? RAMP.slate : ramp(col), dp = kind === 'home' ? 8 : church ? 16 : 11;
        for (let v = 0; v < dp; v++) for (let u = 0; u < cw; u++) {
          const x = x0 + u, y = yW - 1 - v; let c;
          if (church) { c = (v & 1) ? Sl[2] : Sl[3]; if (((u + (v >> 1) * 2) % 6) === 0) c = Sl[1]; if (Math.abs(u - half) < 1) c = Sl[4]; else if (u > half) c = (v & 1) ? Sl[1] : Sl[2]; }
          else c = v % 3 === 2 ? Sl[1] : v < 3 ? Sl[3] : Sl[2]; // boards parallel to the wall, lit near the wall
          if (u === 0) c = Sl[4]; if (u === cw - 1) c = Sl[0];
          im.set(x, y, c);
        }
        im.hline(x0, yW - 1, cw, RAMP.metal[3]); im.hline(x0, yW - dp, cw, church ? Sl[4] : RAMP.gold[3]); im.hline(x0, yW - dp - 1, cw, church ? Sl[0] : RAMP.gold[1]);
        if (kind === 'church') { // oak bargeboards along both gable ends, a lead ridge, and the gate posts beyond the eave
          const Wd = RAMP.wood; for (let v = 0; v < dp; v++) { im.set(x0, yW - 1 - v, Wd[4]); im.set(x0 + 1, yW - 1 - v, Wd[3]); im.set(x0 + cw - 2, yW - 1 - v, Wd[2]); im.set(x0 + cw - 1, yW - 1 - v, Wd[1]); }
          im.vline(cx, yW - dp, dp, RAMP.metal[4]);
          for (const s of [-1, 1]) im.rect(cx + s * (half - 3) - 1, yW - dp - 3, 3, 3, Wd[2]); // gate posts
        }
        if (kind === 'pub' || kind === 'home') { // lantern hanging at the hood's outer edge
          const ly = yW - dp - 3; im.rect(cx - 2, ly - 1, 5, 4, '#1d1d1f'); im.rect(cx - 1, ly, 3, 2, '#ffd58a'); im.set(cx, ly - 2, '#1d1d1f');
          gl.rect(cx - 1, ly, 3, 2, LIGHT.windowHot);
        }
      } else { // civic: glass-and-iron canopy with two downlights
        const M = RAMP.metal, G = RAMP.glass, dp = 12;
        for (let v = 0; v < dp; v++) for (let u = 0; u < cw; u++) {
          const x = x0 + u, y = yW - 1 - v; const frame = u === 0 || u === cw - 1 || v === dp - 1 || u % 11 === 0;
          im.set(x, y, frame ? M[1] : (u + v) % 7 === 0 ? G[4] : v < 3 ? G[2] : G[3]);
        }
        im.hline(x0, yW - 1, cw, M[0]);
        for (const s of [-1, 1]) { const lx = cx + s * 9; im.set(lx, yW - 6, '#fff0c2'); gl.set(lx, yW - 6, LIGHT.windowHot); }
      }
    }
    base.blit(im.outline(-0.45), 0, 0); // only the canopy gets the selective outline: the step and mat lie flat
    const t = turn(base, cx, facing), tg = turn(gl, cx, facing);
    // the outline grows the image by nothing (outline() keeps the size), so the anchors line up
    return sprite(t.img, t.ax, t.ay, { glow: tg.img.toCanvas() });
  });
}

export function paintSpill(o = {}) {
  const facing = o.facing || 'n', w = Math.max(14, o.w | 0 || 26);
  const cover = o.cover || 0;
  return mm(`spill:${facing}:${w}:${cover}`, () => {
    const L = 40, W = w + 34, cx = W >> 1, im = new Img(W, L), gl = new Img(W, L);
    const bands = [['#f2cf8e', LIGHT.windowHot, 0.8], ['#e8b874', LIGHT.window, 0.5], ['#d89c5c', '#d8964a', 0.26]];
    for (let v = cover; v < L; v++) {
      const half = w / 2 + v * 0.42, b = v < 12 ? 0 : v < 25 ? 1 : 2;
      for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
        const edge = Math.abs(x + 0.5 - cx) / half; const dens = bands[b][2] * (edge > 0.82 ? 0.55 : 1);
        if (bayer(x, v) >= dens) continue;
        im.set(x, L - 1 - v, bands[b][0]); gl.set(x, L - 1 - v, bands[b][1]);
      }
    }
    const t = turn(im, cx, facing), tg = turn(gl, cx, facing);
    return sprite(t.img, t.ax, t.ay, { glow: tg.img.toCanvas() });
  });
}

const HINT = ['#fff8e6', '#f4ead2', '#e9c98f', '#f4ead2']; // pulse: bright, soft, gold, soft
export function paintDoorHint(o = {}) {
  const facing = o.facing || 'n', w = Math.max(10, o.w | 0 || 16), h = Math.max(12, o.h | 0 || 28);
  return mm(`hint:${facing}:${w}:${h}`, () => {
    const frames = [], glows = []; let ax = 0, ay = 0;
    for (let f = 0; f < 4; f++) {
      let im;
      if (facing === 's') { // upright: a door-shaped frame (rounded head) hugging the painted door
        const W = w + 8, H = h + 7; im = new Img(W, H + 2); const x0 = 1, x1 = W - 2, y0 = 1, y1 = H; // y1 = the ground line
        for (let y = y0 + 3; y <= y1; y++) { im.set(x0, y, HINT[f]); im.set(x1, y, HINT[f]); }
        for (let x = x0 + 3; x <= x1 - 3; x++) im.set(x, y0, HINT[f]);
        im.set(x0 + 1, y0 + 2, HINT[f]); im.set(x0 + 2, y0 + 1, HINT[f]); im.set(x1 - 1, y0 + 2, HINT[f]); im.set(x1 - 2, y0 + 1, HINT[f]);
        if (f === 0 || f === 2) for (const [x, y] of [[x0, y1 + 1], [x1, y1 + 1]]) im.set(x, y, HINT[f]); // corner ticks on the ground
        ax = W >> 1; ay = y1 + 1;
      } else { // flat: rounded rectangle round the step and mat, on the ground
        const W = 40, H = 26, c = new Img(W, H); const x0 = 1, x1 = W - 2, y0 = 1, y1 = H - 1;
        for (let x = x0 + 2; x <= x1 - 2; x++) { if (f !== 1 || (x & 1)) c.set(x, y0, HINT[f]); }
        for (let y = y0 + 2; y <= y1; y++) { if (f !== 1 || (y & 1)) { c.set(x0, y, HINT[f]); c.set(x1, y, HINT[f]); } }
        c.set(x0 + 1, y0 + 1, HINT[f]); c.set(x1 - 1, y0 + 1, HINT[f]);
        const t = turn(c, W >> 1, facing); im = t.img; ax = t.ax; ay = t.ay;
      }
      frames.push(im.outline(-0.7)); glows.push(null);
    }
    return sheet(frames, ax, ay, glows);
  });
}

// rotate a down-pointing image so it points left / right (the tip stays the anchor)
function point(im, dir) {
  if (dir === 'down') return im; const W = im.w, H = im.h;
  if (dir === 'up') { const o = new Img(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o.d[(H - 1 - y) * W + x] = im.d[y * W + x]; return o; }
  const o = new Img(H, W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = im.d[y * W + x]; if (!p) continue; if (dir === 'left') o.d[x * H + (H - 1 - y)] = p; else o.d[(W - 1 - x) * H + y] = p; }
  return o;
}
export function paintHintArrow(dir = 'down') {
  return mm('hintArrow:' + dir, () => {
    const s = paintHintArrowDown(), W = 13, H = 12; if (dir === 'down') return s;
    const imgs = s.imgs.map((im) => point(im, dir)), gls = s.gls.map((im) => point(im, dir));
    return dir === 'up' ? { ...sheet(imgs, W >> 1, 0, gls), imgs: undefined, gls: undefined } : { ...sheet(imgs, dir === 'left' ? 0 : H - 1, W >> 1, gls), imgs: undefined, gls: undefined };
  });
}
function paintHintArrowDown() {
  return mm('hintArrow', () => {
    const frames = [], glows = [], W = 13, H = 12;
    for (const off of [0, 1, 2, 1]) {
      const im = new Img(W, H), gl = new Img(W, H);
      // a fat chevron: 3 px arms meeting at the tip (row 8 + off), cream with a gold underside
      for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) {
        const y = 2 + off + r + k, xl = 2 + r, xr = W - 3 - r; const c = k === 2 ? RAMP.gold[2] : k === 1 ? RAMP.cream[4] : '#ffffff';
        im.set(xl, y, c); im.set(xr, y, c); gl.set(xl, y, LIGHT.windowHot); gl.set(xr, y, LIGHT.windowHot);
      }
      im.set(W >> 1, 2 + off + 4, RAMP.cream[4]); im.set(W >> 1, 2 + off + 5, RAMP.gold[2]); im.set(W >> 1, 2 + off + 6, RAMP.gold[2]);
      frames.push(im.outline(-0.75)); glows.push(gl);
    }
    return { ...sheet(frames, W >> 1, H - 1, glows), imgs: frames, gls: glows };
  });
}
void shadeHex;
