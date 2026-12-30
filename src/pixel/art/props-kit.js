// props-kit.js: shared helpers for prop painters (oblique boxes, cylinders, ramps).
// Projection reminders: ground x/z = 16 px per metre, height = 12 px per metre (PPM*VSCALE).
// A prop sprite's anchor (ax, ay) is the centre of its ground footprint unless its doc says otherwise.
import { Img, shadeHex } from './tiles-img.js';

export const M = 16, HM = 12; // px per metre on the ground / per metre of height
// 5-step hue-shifted ramp (dark -> light) from one base colour
export const ramp = (hex) => [shadeHex(hex, -0.55), shadeHex(hex, -0.3), hex, shadeHex(hex, 0.25), shadeHex(hex, 0.5)];

// Oblique box. Footprint x0..x1 (exclusive x1), ground rows gy0 (north) .. gy1 (south, exclusive), height hpx.
// rp = ramp. Top face lit, south face mid/dark, 1 px highlight on the top/left edges and shade at the right/bottom.
export function box(im, x0, gy0, x1, gy1, hpx, rp, opt = {}) {
  const w = x1 - x0, d = gy1 - gy0;
  for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
    let c = rp[3]; if (y === 0 || x === 0) c = rp[4]; else if (x === w - 1 || y === d - 1) c = rp[2];
    im.set(x0 + x, gy0 - hpx + y, c);
  }
  for (let y = 0; y < hpx; y++) for (let x = 0; x < w; x++) {
    let c = y < 1 ? rp[2] : y > hpx - 2 ? rp[0] : rp[1]; if (x === 0) c = rp[2]; else if (x === w - 1) c = rp[0];
    im.set(x0 + x, gy1 - hpx + y, c);
  }
  if (opt.noFront) return;
}
// Vertical cylinder: centre cx, ground centre gy, radius r px (x), height hpx; shaded left-lit with a top ellipse.
export function cyl(im, cx, gy, r, hpx, rp, topRp = rp) {
  const ry = Math.max(1, Math.round(r * 0.55));
  for (let y = 0; y < hpx; y++) for (let x = -r; x <= r; x++) {
    if (Math.abs(x + 0.5) > r) continue; const u = (x + 0.5 + r) / (2 * r); im.set(cx + x, gy - hpx + y + 0, u < 0.25 ? rp[3] : u < 0.5 ? rp[2] : u < 0.8 ? rp[1] : rp[0]);
  }
  im.ell(cx, gy - hpx, r + 0.5, ry + 0.2, (x, y, nx, ny) => (nx + ny < -0.3 ? topRp[4] : topRp[3]));
}
export function px(im, list, c) { for (const [x, y] of list) im.set(x, y, c); }
// Draw rows of a small string-art: rows of chars mapped through a palette. ' ' or '.' = transparent.
export function art(im, x0, y0, rows, pal) { rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch !== ' ' && ch !== '.' && pal[ch]) im.set(x0 + i, y0 + j, pal[ch]); } }); }
export { Img };
