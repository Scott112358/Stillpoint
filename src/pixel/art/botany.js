// Integer brushwork shared by the bottle painting and the giant plants on the streets.
import { makeCanvas, rng } from './palette.js';

export function brushes(g, seed) {
  const r = rng(seed);
  const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const dot = (x, y, col, n = 1) => rect(x, y, n, n, col);
  function oval(x, y, w, h, col) {
    for (let a = -Math.floor(h); a <= h; a++) {
      const d = Math.round(w * Math.sqrt(1 - a * a / (h * h)));
      rect(x - d, y + a, d * 2 + 1, 1, col);
    }
  }
  function line(x, y, X, Y, col, n = 1) {
    const d = Math.ceil(Math.max(Math.abs(X - x), Math.abs(Y - y))) || 1;
    for (let i = 0; i <= d; i++) dot(x + (X - x) * i / d, y + (Y - y) * i / d, col, n);
  }
  function spark(x, y, k, c) {
    rect(x - k, y, k * 2 + 1, 1, c); rect(x, y - k, 1, k * 2 + 1, c);
    if (k > 2) rect(x - 1, y - 1, 3, 3, c);
  }
  // Blade grows along a bent midrib. Alternating stripes and serrations follow the lateral veins.
  function leaf(x, y, dx, dy, w, bend, pal, scale = 1) {
    const len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
    const steps = Math.ceil(len * 1.6);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, arc = Math.sin(t * Math.PI);
      const cx = x + dx * t + nx * arc * bend, cy = y + dy * t + ny * arc * bend;
      const rad = Math.pow(arc, 0.79) * w * (1 - 0.2 * t);
      for (let j = -Math.round(rad); j <= rad; j++) {
        const u = Math.abs(j) / (rad || 1), vein = (t * 8 - u * 0.55 + 1) % 1;
        let shade = (j < 0 ? 2 : 1) + (t > 0.53 ? 1 : 0) + (vein < 0.18 ? 1 : 0);
        if (u > 0.88) shade = j < 0 ? 4 : 0;
        if (Math.abs(j) < scale * 0.8) shade = 4;
        dot(cx + nx * j, cy + ny * j, pal[shade], scale + 1);
      }
    }
  }
  function moss(x, y, w, h, pal, k = 1) {
    oval(x, y, w, h, pal[0]);
    for (let i = 0; i < w * 2 / k; i++) {
      const dx = r() * 1.8 - 0.9, dy = (r() * 1.7 - 0.9) * Math.sqrt(1 - dx * dx);
      const a = x + dx * w, b = y + dy * h, d = r.int(2, 5) * k;
      const shade = dy + dx * 0.5;
      const c = shade < -0.35 ? 3 : shade < 0.28 ? 2 : 1;
      oval(a, b, d, d * 0.77, pal[c - 1]); oval(a - k, b - k, d * 0.8, d * 0.6, pal[c]);
      for (let m = 0; m < 5; m++) dot(a + r.int(-d, d), b - d + r.int(-k, k * 2), pal[r() > 0.4 ? c + 1 : c - 1], k);
    }
  }
  function fern(x, y, dx, dy, size, pal, k = 1) {
    let a = x, b = y;
    for (let i = 1; i <= 18; i++) {
      const t = i / 18, X = x + dx * t ** 1.4, Y = y + dy * (t + Math.sin(t * Math.PI) * 0.24);
      line(a, b, X, Y, pal[3], k);
      const w = Math.sin(t * Math.PI) ** 0.62 * size;
      for (const side of [-1, 1]) {
        const u = X + dx * 0.1 + side * w * (1 - t * 0.5), v = Y + dy * 0.06 + side * w * dx / Math.abs(dy) * t;
        line(X, Y, u, v, pal[1], k + 1); line(X, Y - k, u, v - k, pal[side > 0 ? 4 : 3], k);
      }
      a = X; b = Y;
    }
  }
  function flowers(x, y, height, dx, col, k = 1) {
    for (let i = 0; i <= height; i++) {
      const t = i / height, a = x + dx * t ** 2;
      dot(a, y - i, '#48633d', k + 1);
      if (t < 0.34 || i % (k * 3)) continue;
      const w = k * (3.6 - t * 2), d = ((i / (3 * k)) % 2 ? 1 : -1) * w;
      oval(a + d, y - i, w, w * 1.2, col[0]); oval(a + d - k, y - i - k, w * 0.8, w, col[1]);
      dot(a + d - k, y - i - k, col[2], k);
    }
  }
  return { r, rect, dot, line, oval, spark, leaf, moss, fern, flowers };
}

export const ivy = ['#112d2c','#154640','#2c7160','#69a568','#c2d876'];
export const lime = ['#203e30','#40642e','#739132','#aabe43','#f2ed8f'];
export const sage = ['#11333b','#185258','#33827a','#60aaa0','#b6dfae'];
export const bells = ['#772f53','#d9697d','#ffe4a6'];
export const lilac = ['#483969','#9a76b1','#f6d7fc'];

// Street sprites, anchored at the base. Only the foot of the plant occupies walking space.
export function paintBottlePlant(kind, seed) {
  const tall = kind === 'canopy', w = tall ? 340 : 154, h = tall ? 352 : 126, x = w / 2, y = h - 12;
  const { c, g } = makeCanvas(w, h);
  const { r, rect, oval, fern, flowers, moss, leaf, dot, spark } = brushes(g, seed + 528);
  if (kind === 'daisies') {
    for (let i = 0; i < 5; i++) {
      const a = x + r.int(-30, 30), b = y + r.int(-6, 5);
      moss(a, b, r.int(8, 16), r.int(4, 9), i % 2 ? lime : ivy);
      for (let j = 0; j < 3; j++) {
        const fx = a + r.int(-9, 9), fy = b - r.int(5, 13);
        rect(fx, fy, 1, b - fy, '#588335'); spark(fx, fy, 2, '#fffcd6'); dot(fx, fy, '#ffbd3a', 2);
      }
    }
    return { canvas: c, w, h, ax: x, ay: y };
  }
  if (tall) {
    for (let i = 0; i < 7; i++) {
      const dx = (i - 3) * 44 + r.int(-8, 8), dy = -r.int(230, 316) + Math.abs(dx) * 0.77;
      leaf(x, y, dx, dy, r.int(23, 46), r.int(-24, 24), i % 3 === 0 ? sage : ivy, 2);
      const a = x + dx * 0.79, b = y + dy * 0.79;
      if (i % 2) { oval(a, b, 7, 9, '#315d54'); oval(a - 1, b, 6, 8, '#8ed8b8'); dot(a - 4, b - 5, '#fffbd4', 4); spark(a - 4, b - 5, 5, '#ffffde'); }
    }
    fern(x, y, 128, -183, 22, lime, 3); fern(x, y, -125, -154, 20, sage, 3);
  } else if (kind === 'fern') {
    for (let i = -2; i <= 2; i++) fern(x, y, i * 27, -r.int(75, 96) + Math.abs(i) * 16, 10, i % 2 ? ivy : lime, 2);
  }
  moss(x, y - 5, tall ? 85 : 58, 15, ivy, 2);
  for (let i = 0; i < 7; i++) {
    const a = x + r.int(-47,47);
    leaf(a, y, r.int(-24, 24), -r.int(25, 54), 10, 5, i % 2 ? lime : sage);
    if (kind !== 'fern') flowers(a, y - 10, r.int(42, 90), r.int(-17, 17), seed % 2 ? bells : lilac, 2);
  }
  moss(x, y - 1, 42, 7, lime);
  return { canvas: c, w, h, ax: x, ay: y };
}
