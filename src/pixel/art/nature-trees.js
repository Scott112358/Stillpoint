// nature-trees.js: tree painters. Layered clustered canopies, upper-left light, hue-shifted ramps.
// paintTree(kind, size, autumn, seed) -> sprite { canvas (3 sway frames side by side), w, h, ax, ay, frames:[{x,y,w,h}x3], kind, size }
//   kind: oak | sycamore | lime | pine | palm | blossom     size: 's'|'m'|'l'     autumn: 0..1 (share of autumn-tinted clumps)
//   (w,h,ax,ay) describe ONE frame; (ax,ay) is the trunk base (ground anchor). Frames: 0 lean left, 1 upright, 2 lean right;
//   ping-pong 1,2,1,0 for a gentle sway. Binary alpha, coloured outline, no cast shadow.
import { rng } from './palette.js';
import { Img, vnoise, bayer, sheet, shadeP, pack } from './tiles-img.js';

const RAMPS = {
  oak: ['#1c3a30', '#2b5a3c', '#427e44', '#68a64d', '#9ccc63'],
  sycamore: ['#24402f', '#3a6a3f', '#5d9548', '#8bbf58', '#c0e07a'],
  lime: ['#2a4a30', '#41703d', '#639a47', '#8cc25a', '#b9dc78'],
  blossom: ['#7a3250', '#b05577', '#d98aa6', '#f0b6c8', '#fde4ec'],
  pine: ['#17302d', '#244a3a', '#35653f', '#4d8449', '#76a85a'],
  palm: ['#2a4a26', '#436c30', '#628f3c', '#8ab54a', '#b9d870'],
};
const AUTUMN = {
  oak: ['#4a2018', '#7d3420', '#b85a2c', '#d9892f', '#f0c050'],
  sycamore: ['#5a3a18', '#8c5a22', '#c08a30', '#dcb048', '#f2d878'],
  lime: ['#6a4a18', '#9c7424', '#cfa43a', '#e8cc5c', '#f8ec96'],
  blossom: ['#6e3a2a', '#a8582c', '#d98a3a', '#ecb85a', '#f8dc90'],
  pine: null, palm: null,
};
const BARK = ['#2f2219', '#4a362a', '#6b5440', '#8c7358'];
const SIZE = { s: 0.72, m: 1, l: 1.3 };
const LX = -0.5, LY = -0.66, LZ = 0.56;

function shadeCluster(img, cx, cy, rx, ry, ramp, seed, lift = 0) {
  img.ell(cx, cy, rx, ry, (x, y, nx, ny, d) => {
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    let I = (nx * LX + ny * LY + nz * LZ) * 0.5 + 0.5; // 0..1
    I += (vnoise(x, y, seed, 2.6) - 0.5) * 0.42 + (vnoise(x * 1.7, y * 1.7, seed + 9, 1.4) - 0.5) * 0.14 + lift;
    if (d > 0.8 && nx + ny > 0.15) I -= 0.3; // shaded rim bottom-right: separates layered clumps
    if (d > 0.85 && nx + ny < -0.4) I += 0.12; // sunlit rim top-left
    const v = I * 4.4 + (bayer(x, y) - 0.5) * 0.7;
    return ramp[Math.max(0, Math.min(4, Math.floor(v)))];
  });
}

function trunk(img, cx, baseY, topY, wBase, wTop, seed, lean = 0) {
  for (let y = baseY; y >= topY; y--) {
    const t = (baseY - y) / Math.max(1, baseY - topY), w = Math.max(2, Math.round(wBase + (wTop - wBase) * t)), x0 = Math.round(cx - w / 2 + lean * t);
    const flare = y > baseY - 3 ? 2 : y > baseY - 5 ? 1 : 0;
    for (let i = -flare; i < w + flare; i++) {
      const u = (i + flare) / (w + 2 * flare);
      let c = u < 0.25 ? BARK[3] : u < 0.55 ? BARK[2] : u < 0.85 ? BARK[1] : BARK[0];
      if (vnoise(i * 2, y, seed, 3) > 0.62 && u > 0.2) c = BARK[Math.max(0, BARK.indexOf(c) - 1)];
      img.set(x0 + i, y, c);
    }
  }
}

function clustersFor(kind, R, rnd) {
  const out = []; const add = (cx, cy, r, ry = r) => out.push({ cx, cy, rx: r, ry });
  if (kind === 'lime') {
    const n = 6; for (let i = 0; i < n; i++) { const t = i / (n - 1); add(Math.sin(i * 2.1) * R * 0.14, -R * 1.2 + t * R * 2.4, R * (0.55 - Math.abs(t - 0.45) * 0.28) + rnd() * 2, R * 0.5); }
    for (let i = 0; i < 5; i++) { const t = rnd(); add((rnd() - 0.5) * R * 0.9, -R * 1.1 + t * R * 2.2, R * 0.34 + rnd() * 2, R * 0.32); }
  } else if (kind === 'blossom') {
    add(0, 0, R * 0.72, R * 0.62); const n = 7; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd() * 0.7; add(Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.46, R * (0.34 + rnd() * 0.1), R * 0.3); }
    add(-R * 0.1, -R * 0.45, R * 0.4, R * 0.32);
  } else {
    const sat = kind === 'sycamore' ? 8 : 7, ry = kind === 'sycamore' ? 0.92 : 0.84;
    add(0, 0, R * 0.78, R * 0.78 * ry);
    for (let i = 0; i < sat; i++) { const a = (i / sat) * 6.283 + rnd() * 0.6; const d = R * (0.58 + rnd() * 0.12); add(Math.cos(a) * d, Math.sin(a) * d * ry, R * (kind === 'sycamore' ? 0.42 : 0.46) + rnd() * R * 0.1, R * 0.42 * (0.9 + ry * 0.2)); }
    add(-R * 0.08, -R * 0.55 * ry, R * 0.5, R * 0.42);
    if (kind === 'oak') { add(R * 0.3, -R * 0.35 * ry, R * 0.36, R * 0.3); add(-R * 0.4, R * 0.15 * ry, R * 0.34, R * 0.3); }
  }
  return out.sort((a, b) => a.cy - b.cy);
}

function broadleaf(kind, size, autumn, seed) {
  const s = SIZE[size], rnd = rng(seed * 131 + kind.length * 17 + (size === 'l' ? 5 : 0));
  const R = (kind === 'lime' ? 25 : kind === 'blossom' ? 27 : kind === 'sycamore' ? 36 : 33) * s;
  const halfW = Math.ceil(R * (kind === 'lime' ? 0.95 : 1.45)) + 3, canopyUp = R * (kind === 'lime' ? 1.5 : 1.15), trunkH = (kind === 'lime' ? 16 : kind === 'blossom' ? 18 : 22) * s;
  const cyAbove = trunkH + (kind === 'lime' ? R * 1.3 : R * 0.7) + 6;
  const W = halfW * 2, H = Math.ceil(cyAbove + canopyUp + 6), ax = halfW, ay = H - 4;
  const img = new Img(W, H), cy0 = ay - cyAbove;
  trunk(img, ax, ay, cy0 + R * 0.4, (kind === 'lime' ? 4 : 6.5) * Math.max(0.8, s), (kind === 'lime' ? 3 : 4.5) * Math.max(0.8, s), seed, (rnd() - 0.5) * 2);
  const frost = ['#354650', '#526467', '#718182', '#a6b9b4', '#deebe3'];
  const base = autumn < 0 ? frost : RAMPS[kind], aut = AUTUMN[kind];
  const cl = clustersFor(kind, R, rnd);
  const mixAut = (i) => (aut && autumn > 0 && ((i * 0.6180339 + rnd() * 0.3) % 1) < autumn ? aut : base);
  cl.forEach((c, i) => {
    const ramp = mixAut(i), lift = -0.06 + 0.1 * (1 - (c.cy + R * 1.4) / (R * 2.8));
    shadeCluster(img, ax + c.cx, cy0 + c.cy, c.rx, c.ry, ramp, seed + i, lift);
    // leaf dabs: bright specks upper-left, dark notches lower-right
    for (let k = 0; k < 3; k++) { const a = rnd() * 6.283, d = rnd() * 0.5; const px = ax + c.cx + Math.cos(a) * c.rx * d - c.rx * 0.2, py = cy0 + c.cy + Math.sin(a) * c.ry * d - c.ry * 0.25; img.set(px, py, ramp[4]); img.set(px + 1, py, ramp[3]); img.set(px, py + 1, ramp[3]); }
  });
  // ground contact darkening at the trunk foot
  for (let i = -4; i <= 4; i++) { const p = img.get(ax + i, ay); if (p) img.setP(ax + i, ay, shadeP(p, -0.2)); }
  return { img: img.outline(-0.58), ax, ay };
}

function pine(size, seed) {
  const s = SIZE[size], rnd = rng(seed * 71 + 5), ramp = RAMPS.pine;
  const W = Math.ceil(58 * s) + 6, tiers = 5, tierH = Math.round(17 * s), H = Math.round(tiers * tierH * 0.78 + 20 * s + 14), ax = W >> 1, ay = H - 4;
  const img = new Img(W, H);
  trunk(img, ax, ay, ay - 14 * s, 5 * s + 1, 4 * s, seed);
  for (let t = tiers - 1; t >= 0; t--) { // bottom tier first? draw top to bottom so lower tiers overlap
  }
  for (let t = 0; t < tiers; t++) {
    const top = Math.round(4 + t * tierH * 0.78), maxHW = Math.round((7 + t * 5.4) * s), hgt = Math.round(tierH + t * 1.5 * s);
    for (let j = 0; j < hgt; j++) {
      const f = (j + 1) / hgt, hw = Math.max(1, Math.round(maxHW * f + (j % 5 === 4 ? 1.4 : 0) * (1 + s) * f + (rnd() - 0.5) * 1.2));
      for (let i = -hw; i <= hw; i++) {
        const u = i / hw; let I = 0.5 - u * 0.55 - (1 - f) * 0.1 + (vnoise(ax + i, top + j, seed + t, 2.2) - 0.5) * 0.5 + (j % 5 === 0 ? -0.18 : 0) + (1 - f) * 0.2;
        if (Math.abs(i) >= hw - 1 && u > 0) I -= 0.25;
        img.set(ax + i, top + j, ramp[Math.max(0, Math.min(4, Math.floor(I * 4.3 + (bayer(ax + i, top + j) - 0.5) * 0.6)))]);
      }
    }
  }
  img.set(ax, 2, ramp[3]); img.set(ax, 3, ramp[2]);
  return { img: img.outline(-0.6), ax, ay };
}

function palm(size, seed) {
  const s = SIZE[size], rnd = rng(seed * 53 + 9), P = RAMPS.palm;
  const W = Math.ceil(104 * s), th = Math.round(50 * s), H = th + Math.round(44 * s) + 8, ax = W >> 1, ay = H - 4, img = new Img(W, H);
  const lean = Math.round((rnd() - 0.5) * 6), topX = ax + lean, topY = ay - th;
  for (let y = ay; y >= topY; y--) { // shaggy trunk with leaf-scar rings
    const t = (ay - y) / th, w = Math.round(5.5 * s - t * 1.5 * s + (y > ay - 3 ? 1 : 0)), x0 = Math.round(ax - w / 2 + lean * t * t);
    for (let i = 0; i < w; i++) { const u = i / w; const ring = (y % 4 === 0); let c = u < 0.3 ? '#b4a284' : u < 0.7 ? '#8e7d62' : '#6a5a46'; if (ring) c = u < 0.5 ? '#8e7d62' : '#54463a'; if (vnoise(i, y, seed, 2) > 0.7) c = '#6a5a46'; img.set(x0 + i, y, c); }
  }
  const frond = (ang, len, droop, ramp) => {
    let px = topX, py = topY;
    for (let i = 0; i <= len; i++) {
      const t = i / len, x = topX + Math.cos(ang) * len * t, y = topY + Math.sin(ang) * len * t * 0.5 + droop * t * t * len * 0.7;
      const wd = Math.max(0, Math.round((1 - Math.abs(t - 0.35) * 1.15) * 2.6 * s));
      for (let k = -wd; k <= wd; k++) { const yy = Math.round(y) + k; const c = k < 0 ? ramp[3] : k === 0 ? ramp[2] : ramp[1]; img.set(Math.round(x), yy, k === -wd && wd > 1 ? ramp[4] : c); }
      px = x; py = y;
    }
  };
  for (let i = 0; i < 5; i++) frond(Math.PI * (0.9 + rnd() * 0.15) + (rnd() - 0.5) * 0.3 + i * 0.01, 14 * s, 1.1, ['#5a4a2a', '#8a7440', '#a88c50', '#c2a868', '#d8c488']); // dead hanging fronds, tan
  const n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd() * 0.3; const down = Math.sin(a) > 0.3; frond(a, (36 + rnd() * 10) * s, down ? 0.5 : 0.8 + Math.sin(a) * 0.3, P); }
  frond(-Math.PI / 2 - 0.2, 14 * s, 0.1, P); frond(-Math.PI / 2 + 0.25, 14 * s, 0.15, P);
  return { img: img.outline(-0.6), ax, ay };
}

function shear(src, ax, ay, k) {
  if (!k) return src;
  const o = new Img(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    const t = y < ay - 6 ? Math.pow((ay - 6 - y) / (ay - 6), 1.5) : 0, dx = Math.round(k * 1.7 * t * (src.w / 60));
    for (let x = 0; x < src.w; x++) { const p = src.d[y * src.w + x]; if (p) o.setP(x + dx, y, p); }
  }
  return o;
}

const cache = new Map();
export function paintTree(kind = 'oak', size = 'm', autumn = 0, seed = 1) {
  const key = kind + size + autumn + seed; if (cache.has(key)) return cache.get(key);
  const t = kind === 'pine' ? pine(size, seed) : kind === 'palm' ? palm(size, seed) : broadleaf(kind, size, autumn, seed);
  const sp = sheet([shear(t.img, t.ax, t.ay, -1), t.img, shear(t.img, t.ax, t.ay, 1)], t.ax, t.ay);
  sp.kind = kind; sp.size = size; sp.autumn = autumn;
  // The atlas owns the packed sprites. Retain only recent source canvases.
  if (cache.size >= 8) cache.delete(cache.keys().next().value);
  cache.set(key, sp); return sp;
}
export const TREE_KINDS = ['oak', 'sycamore', 'lime', 'pine', 'palm', 'blossom'];
export { pack };
export { shadeCluster, RAMPS };
