// nature-small.js: bushes, hedges, flowerbeds, grass, reeds, rocks, rock pools, seaweed, driftwood.
// Every painter returns sprite objects { canvas, w, h, ax, ay, frames? } anchored at the ground contact point
// (bottom-centre) unless stated. Sway frames: 0 left, 1 upright, 2 right (ping-pong 1,2,1,0).
import { RAMP, rng } from './palette.js';
import { Img, vnoise, pnoise, bayer, sheet, sprite, shadeP, h2 } from './tiles-img.js';
import { shadeCluster, RAMPS } from './nature-trees.js';

const FO = RAMP.foliage, ST = RAMP.stone, FL = RAMP.flower;
const cache = new Map(); const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

// ---- bushes ----  kind: round | flowering | berry | low | tall | topiary ; size s|m|l
export function paintBush(kind = 'round', size = 'm', seed = 1) {
  return memo(`bush${kind}${size}${seed}`, () => {
    const s = { s: 0.7, m: 1, l: 1.35 }[size], rnd = rng(seed * 17 + kind.length), R = 12 * s;
    const W = Math.ceil(R * 3.2) + 4, H = Math.ceil(R * (kind === 'tall' ? 3.4 : 2.4)) + 6, ax = W >> 1, ay = H - 3, img = new Img(W, H);
    const ramp = kind === 'berry' ? ['#1f3d34', '#2e5c40', '#447f45', '#5f9a48', '#8ac058'] : kind === 'flowering' ? ['#22402f', '#33593c', '#4a7d44', '#6ba350', '#93c460'] : FO;
    const cl = [];
    if (kind === 'topiary') { img.rect(ax - 1, ay - 8, 3, 8, '#5a4636'); cl.push([0, -R * 1.5, R * 0.95, R * 0.95]); }
    else if (kind === 'tall') for (let i = 0; i < 4; i++) cl.push([(rnd() - 0.5) * R * 0.5, -R * (0.5 + i * 0.7), R * (0.8 - i * 0.1), R * 0.7]);
    else if (kind === 'low') for (let i = 0; i < 4; i++) cl.push([(i - 1.5) * R * 0.75, -R * 0.35 - (i % 2) * 2, R * 0.65, R * 0.5]);
    else { cl.push([0, -R * 0.75, R * 0.95, R * 0.8]); cl.push([-R * 0.8, -R * 0.4, R * 0.6, R * 0.5]); cl.push([R * 0.8, -R * 0.4, R * 0.6, R * 0.5]); cl.push([-R * 0.1, -R * 1.2, R * 0.6, R * 0.5]); }
    cl.sort((a, b) => a[1] - b[1]).forEach(([cx, cy, rx, ry], i) => shadeCluster(img, ax + cx, ay + cy, rx, ry, ramp, seed + i, 0.02));
    const dots = kind === 'flowering' ? [FL[2], FL[4], FL[0]] : kind === 'berry' ? [FL[0], '#c8202a'] : null;
    if (dots) { const pc = rnd.pick(dots); for (let i = 0; i < 14 * s; i++) { const x = ax + Math.round((rnd() - 0.5) * R * 2.2), y = ay - Math.round(R * (0.3 + rnd() * 1.2)); if (img.get(x, y)) { img.set(x, y, rnd() < 0.6 ? pc : rnd.pick(dots)); if (kind === 'flowering') img.set(x + 1, y, FL[4]); } } }
    const o = img.outline(-0.58), p = o.get(ax, ay); void p;
    return sheet([shearSmall(o, ax, ay, -1), o, shearSmall(o, ax, ay, 1)], ax, ay);
  });
}
function shearSmall(src, ax, ay, k) {
  const o = new Img(src.w, src.h);
  for (let y = 0; y < src.h; y++) { const t = Math.pow(Math.max(0, (ay - y) / ay), 1.3), dx = Math.round(k * 0.9 * t * 1.3); for (let x = 0; x < src.w; x++) { const p = src.d[y * src.w + x]; if (p) o.setP(x + dx, y, p); } }
  return o;
}

// ---- hedges: tileable pieces. set = paintHedges(style 0|1). frames[mask], mask: N=1 E=2 S=4 W=8 = which sides connect to more hedge.
// Each frame is 16 px wide, (16+HH) tall; the 16x16 ground tile occupies the bottom 16 rows; anchor = south edge of the tile (ax 8, ay 28).
const HH = 12;
const wob = (t, ph) => Math.round(0.9 * Math.sin((t / 16) * 6.283 * 2 + ph) + 0.5 * Math.sin((t / 16) * 6.283 * 3 + ph * 2));
export function paintHedges(style = 0) {
  return memo('hedges' + style, () => {
    const frames = [];
    for (let mask = 0; mask < 16; mask++) {
      const im = new Img(16, 16 + HH);
      const xl = (gy) => 2 + Math.max(0, wob(gy, 1)), xr = (gy) => 14 - Math.max(0, wob(gy, 2.4)), yt = (x) => 2 + Math.max(0, wob(x, 0.5)), yb = (x) => 14 - Math.max(0, wob(x, 3.1));
      const fp = (x, gy) => {
        if (x < 0 || x > 15) return false;
        const L = xl(Math.max(0, Math.min(15, gy))), Rr = xr(Math.max(0, Math.min(15, gy))), T = yt(x), B = yb(x);
        const inX = x >= L && x < Rr, inY = gy >= T && gy < B;
        if (inX && inY) return true;
        if ((mask & 1) && inX && gy < T) return true; if ((mask & 4) && inX && gy >= B) return true;
        if ((mask & 8) && inY && x < L) return true; if ((mask & 2) && inY && x >= Rr) return true;
        return false;
      };
      const ramp = style ? ['#22402f', '#33593c', '#4a7d44', '#6ba350', '#93c460'] : FO;
      // south-facing wall
      for (let x = 0; x < 16; x++) for (let gy = 0; gy < 16; gy++) if (fp(x, gy) && !fp(x, gy + 1)) for (let k = 1; k <= HH; k++) {
        const y = gy + k, tt = k / HH; let I = 0.5 - tt * 0.2 + (pnoise(x, y, 7 + style, 3) - 0.5) * 0.6 + (h2(x, y, 3) - 0.5) * 0.2;
        if (k === HH) I -= 0.2; if (k < 3) I += 0.05; im.set(x, y, ramp[Math.max(0, Math.min(3, Math.floor(I * 4 + (bayer(x, y) - 0.5) * 0.6)))]);
      }
      // top
      for (let x = 0; x < 16; x++) for (let gy = 0; gy < 16; gy++) if (fp(x, gy)) {
        let I = 0.78 + (pnoise(x, gy, 3 + style, 4) - 0.5) * 0.7 + (pnoise(x, gy, 9, 2) - 0.5) * 0.3;
        if (!fp(x, gy - 1) || !fp(x - 1, gy)) I += 0.15; if (!fp(x, gy + 1)) I -= 0.3; else if (!fp(x + 1, gy)) I -= 0.18;
        im.set(x, gy, ramp[Math.max(0, Math.min(4, Math.floor(I * 4.6 + (bayer(x, gy) - 0.5) * 0.7)))]);
      }
      if (style) for (let i = 0; i < 9; i++) { const x = Math.floor(h2(i, mask, 4) * 16), y = Math.floor(h2(i, mask, 5) * 26); if (im.get(x, y)) im.set(x, y, i % 3 ? FL[4] : FL[2]); }
      frames.push(im);
    }
    const sp = sheet(frames, 8, 16 + HH); sp.hedgeHeight = HH; return sp;
  });
}

// ---- tall grass, reeds ----
export function paintTallGrass(seed = 1) {
  return memo('tgrass' + seed, () => {
    const mk = (k) => { const rnd = rng(seed * 9 + 3), im = new Img(16, 16); for (let i = 0; i < 9; i++) { const x = 2 + Math.floor(i * 1.4), len = 6 + Math.floor(rnd() * 6), lean = (rnd() - 0.5) * 3; for (let j = 0; j < len; j++) { const t = j / len, xx = Math.round(x + (lean + k * 1.3) * t * t * 2); im.set(xx, 14 - j, j > len - 3 ? RAMP.grass[4] : j > len / 2 ? RAMP.grass[3] : RAMP.grass[2]); } } return im.outline(-0.5); };
    return sheet([mk(-1), mk(0), mk(1)], 8, 14);
  });
}
export function paintReeds(seed = 1) {
  return memo('reeds' + seed, () => {
    const mk = (k) => { const rnd = rng(seed * 5 + 1), im = new Img(22, 34); for (let i = 0; i < 8; i++) { const x = 3 + i * 2 + Math.floor(rnd() * 2), len = 18 + Math.floor(rnd() * 12), lean = (rnd() - 0.5) * 4; for (let j = 0; j < len; j++) { const t = j / len, xx = Math.round(x + (lean + k * 1.6) * t * t * 2), c = j % 7 === 3 ? '#9aa84a' : i % 3 ? '#7a9a48' : '#a8b45a'; im.set(xx, 32 - j, c); if (j === len - 1) { im.set(xx, 32 - j, '#6b4a30'); im.set(xx, 32 - j + 1, '#8a6a44'); im.set(xx, 32 - j + 2, '#6b4a30'); im.set(xx, 32 - j - 1, '#8a6a44'); } } } return im.outline(-0.55); };
    return sheet([mk(-1), mk(0), mk(1)], 11, 32);
  });
}

// ---- rocks (s,m,l), rock pool, seaweed, driftwood ----
export function paintRock(size = 'm', seed = 1, mossy = false) {
  return memo(`rock${size}${seed}${mossy}`, () => {
    const s = { s: 5, m: 9, l: 15 }[size], W = s * 2 + 8, H = Math.ceil(s * 1.5) + 7, ax = W >> 1, ay = H - 3, img = new Img(W, H);
    const ph = h2(seed, s, 1) * 6.28;
    img.ell(ax, ay - s * 0.55, s, s * 0.7, (x, y, nx, ny, d) => {
      const e = 1 + 0.18 * Math.sin(Math.atan2(ny, nx) * 3 + ph); if (d > e * 0.98) return 0;
      let I = 0.5 - nx * 0.4 - ny * 0.5 + (vnoise(x, y, seed, 2.5) - 0.5) * 0.5; if (d > 0.82 && nx + ny > 0) I -= 0.2;
      if (mossy && ny < -0.15 && vnoise(x, y, seed + 4, 3) > 0.45) return RAMP.foliage[1 + (I > 0.55 ? 1 : 0) + (I > 0.75 ? 1 : 0)];
      return ST[Math.max(0, Math.min(4, Math.floor(I * 4.4 + (bayer(x, y) - 0.5) * 0.5)))];
    });
    if (s > 8) img.line(ax - 2, ay - s * 0.8, ax + 1, ay - s * 0.3, ST[0]);
    return sprite(img.outline(-0.55), ax, ay);
  });
}
export function paintRockPool(seed = 1) {
  return memo('pool' + seed, () => {
    const W = 56, H = 36, img = new Img(W, H), cx = 28, cy = 18, ph = h2(seed, 3, 2) * 6;
    img.ell(cx, cy, 25, 15, (x, y, nx, ny, d) => { const e = 1 + 0.16 * Math.sin(Math.atan2(ny, nx) * 4 + ph); if (d > e) return 0; if (d > 0.72 * e) { const I = 0.5 - nx * 0.3 - ny * 0.4 + (vnoise(x, y, seed, 2.2) - 0.5) * 0.7; return ST[Math.max(0, Math.min(4, Math.floor(I * 4.4)))]; } return d > 0.66 * e ? '#2a3a3c' : (vnoise(x, y, 8, 3) > 0.6 ? RAMP.water[3] : ny < -0.2 && nx < 0 ? RAMP.water[4] : RAMP.water[2]); });
    for (const [x, y, c] of [[22, 12, '#e85d4a'], [23, 12, '#f2ab83'], [34, 20, '#c96b7c'], [30, 22, '#3f6a3a'], [31, 23, '#4a7a40'], [20, 18, '#9ccc63'], [36, 14, '#bfe6dc'], [25, 14, '#e7f3f6'], [40, 18, '#fff2d6']]) img.set(x, y, c);
    img.set(27, 19, '#d4614a'); img.set(28, 19, '#d4614a'); img.set(26, 20, '#8f3a2a'); img.set(29, 20, '#8f3a2a'); // tiny crab
    return sprite(img.outline(-0.55), cx, cy, { ground: true });
  });
}
export function paintSeaweed(seed = 1) {
  return memo('weed' + seed, () => {
    const mk = (k) => { const rnd = rng(seed + 40), im = new Img(24, 14); for (let i = 0; i < 6; i++) { const x = 3 + i * 3 + Math.floor(rnd() * 2), len = 5 + Math.floor(rnd() * 6); for (let j = 0; j < len; j++) { const xx = Math.round(x + Math.sin(j * 0.9 + i + k) * 1.4 * (j / len) * 1.5), c = j < 2 ? '#2e3a22' : (i + j) % 4 === 0 ? '#8a7a3a' : j > len - 3 ? '#a8a04a' : '#4a5a2a'; im.set(xx, 12 - j, c); } } return im.outline(-0.5); };
    return sheet([mk(0), mk(1.6)], 12, 12);
  });
}
export function paintDriftwood(variant = 0) {
  return memo('drift' + variant, () => {
    const W = variant ? 26 : 38, H = 12, im = new Img(W, H), ax = W >> 1, ay = H - 3;
    const C = ['#6e6258', '#948779', '#b9ad9a', '#d9cfbd'];
    for (let x = 1; x < W - 1; x++) { const th = 3 + Math.round(Math.sin(x * 0.4 + variant) * 0.7), y0 = ay - th - Math.round(Math.sin(x * 0.15 + variant * 2) * 1.5); for (let j = 0; j < th; j++) im.set(x, y0 + j, j === 0 ? C[3] : j === th - 1 ? C[0] : (x + j) % 5 === 0 ? C[1] : C[2]); }
    im.set(W - 2, ay - 4, C[0]); im.set(W - 3, ay - 4, C[1]); im.vline(6, ay - 8, 4, C[1]); im.vline(7, ay - 8, 4, C[3]); if (!variant) { im.vline(24, ay - 7, 3, C[1]); im.set(25, ay - 7, C[3]); }
    return sprite(im.outline(-0.5), ax, ay);
  });
}

// ---- round flowerbed (ground-level sprite, anchor = centre). diameter in px (a 3 m bed = 48) ----
export function paintFlowerbedRound(d = 48, seed = 1) {
  return memo(`fbed${d}${seed}`, () => {
    const r = d / 2, W = d + 4, img = new Img(W, W), c = W / 2, rnd = rng(seed * 33 + d);
    const cols = [[FL[0], FL[2], FL[4]], [FL[1], '#f08a40', FL[0]], [FL[3], FL[5], FL[4]], [FL[2], FL[0], '#f6c9c6']][seed % 4];
    img.disc(c, c, r, (x, y, nx, ny, dd) => (dd > 0.92 ? (nx + ny < 0 ? '#d9d4c8' : '#8d8a86') : dd > 0.84 ? '#c2bdb3' : RAMP.wood[1]));
    for (let k = 0; k < d * 0.7; k++) {
      const a = rnd() * 6.283, rr = Math.sqrt(rnd()) * (r - 5), x = Math.round(c + Math.cos(a) * rr), y = Math.round(c + Math.sin(a) * rr);
      img.disc(x, y, 2.6, (xx, yy, nx, ny) => (nx + ny < -0.3 ? FO[3] : nx + ny > 0.5 ? FO[1] : FO[2]));
      const bc = rnd.pick(cols); img.set(x, y - 1, bc); img.set(x - 1, y - 1, bc); img.set(x, y, FL[4]); if (rnd() < 0.7) { const c2 = rnd.pick(cols); img.set(x + 1, y + 1, c2); img.set(x + 2, y, c2); }
    }
    return sprite(img.outline(-0.4), c, c, { ground: true });
  });
}
export { RAMPS, shadeP };
