// tiles-decals.js: 16x16 transparent overlay decals (road markings, manholes, puddles, leaves ...).
// Binary alpha. Stamp them over a ground tile. Paint is a touch worn (a few missing pixels).
import { RAMP, rng } from './palette.js';
import { Img, h2 } from './tiles-img.js';

const WH = '#eceae2', WH2 = '#cfccc2', YE = '#e3b83a', YE2 = '#b98f26';
const mk = () => new Img(16, 16);
const worn = (im, s, p = 0.07) => { for (let i = 0; i < 256; i++) if (im.d[i] && h2(i & 15, i >> 4, s) < p) im.d[i] = 0; return im; };

function hdash(y, h, c, x0 = 3, x1 = 12, s = 1) { const im = mk(); im.rect(x0, y, x1 - x0 + 1, h, c); return worn(im, s, 0.05); }
function giveTri(dir) {
  const im = mk(); // outline triangle, apex pointing `dir`
  const pts = []; for (let i = 0; i < 12; i++) { const w = Math.round((11 - i) * 0.5); pts.push([i, w]); }
  for (const [i, w] of pts) for (const side of [-w, w]) { const a = 8 + side, b = 2 + i; dir === 'n' ? im.set(a, 14 - i, WH) : dir === 's' ? im.set(a, b, WH) : dir === 'e' ? im.set(14 - i, a, WH) : im.set(b, a, WH); }
  for (let k = -5; k <= 5; k++) { dir === 'n' ? im.set(8 + k, 3, WH) : dir === 's' ? im.set(8 + k, 13, WH) : dir === 'e' ? im.set(3, 8 + k, WH) : im.set(13, 8 + k, WH); }
  return worn(im, 4, 0.04);
}
function manhole() {
  const im = mk(); im.disc(8, 8, 6.2, (x, y, nx, ny, d) => (d > 0.86 ? '#1b1e24' : (x + y) % 3 === 0 ? '#4d535c' : '#2f343c'));
  im.ell(8, 8, 3.6, 3.6, (x, y, nx, ny, d) => (d > 0.9 ? '#555b65' : (Math.floor(x) + Math.floor(y)) & 1 ? '#3a4048' : '#2a2f36'));
  im.set(5, 5, '#6d7378'); im.set(6, 4, '#6d7378'); im.set(4, 6, '#6d7378');
  return im;
}
function grate() { const im = mk(); im.rect(3, 5, 10, 6, '#252a30'); for (let i = 0; i < 5; i++) im.vline(4 + i * 2, 5, 6, '#4d535c'); im.hline(3, 5, 10, '#6d7378'); im.hline(3, 10, 10, '#14181f'); return im; }
function puddle(v) {
  const im = mk(), r = rng(300 + v * 9), cx = 8 + r.int(-1, 1), cy = 8 + r.int(-1, 1), rx = 4.2 + v % 3 * 0.7, ry = 2.8 + (v >> 1) * 0.6;
  im.ell(cx, cy, rx + 0.5 + r() * 0.6, ry + 0.5, (x, y, nx, ny, d) => {
    if (h2(x, y, v) > 0.8 && d > 0.7) return 0;
    if (ny < -0.45 && nx < 0.2) return '#bcd7e0'; // sky glint, upper-left
    return d > 0.82 ? '#34506a' : ny < 0 ? '#5b87a4' : '#456b88';
  });
  im.set(cx - 1, cy - 1, '#e7f3f6'); if (v & 1) im.set(cx + 2, cy, '#8fb7c9');
  return im;
}
const LEAF = ['#c2593b', '#e07f57', '#d2a656', '#a8803a', '#86351f', '#e9a77b', '#9aa84a'];
function leaves(v) {
  const im = mk(), r = rng(500 + v * 5), n = 4 + (v % 3) * 2;
  for (let i = 0; i < n; i++) {
    const x = r.int(1, 14), y = r.int(1, 14), c = r.pick(LEAF), vert = r.chance(0.5);
    im.set(x, y, c); im.set(vert ? x : x + 1, vert ? y + 1 : y, c);
    if (r.chance(0.5)) im.set(x, y, LEAF[(LEAF.indexOf(c) + 5) % 7]); // lit tip
    if (r.chance(0.3)) im.set(x - 1, y - 1, '#6b4530'); // stalk
  }
  return im;
}
function zebra(vert, v) {
  const im = mk(); // stripes run along the traffic direction: vertical bars for a N-S road
  for (let i = 0; i < 16; i++) { if ((i >> 2) % 2 === 0 || false) continue; for (let j = 0; j < 16; j++) { vert ? im.set(i, j, WH) : im.set(j, i, WH); } }
  // use 2 bars per tile (4 on / 4 off / ...)
  return worn(im, 20 + v, 0.09);
}
function dyl(side) { // double yellow lines hugging an edge (N,S,E,W) of the tile
  const im = mk();
  const put = (a, b) => { for (let t = 0; t < 16; t++) { if (side === 'n') { im.set(t, a, YE); im.set(t, b, YE2); } else if (side === 's') { im.set(t, 15 - a, YE); im.set(t, 15 - b, YE2); } else if (side === 'w') { im.set(a, t, YE); im.set(b, t, YE2); } else { im.set(15 - a, t, YE); im.set(15 - b, t, YE2); } } };
  put(2, 4); return worn(im, 31, 0.04);
}
function zig(dir) { // yellow/white zig-zag approach marking
  const im = mk(); for (let t = 0; t < 16; t++) { const o = Math.abs(((t + 2) % 8) - 4) - 2; dir === 'h' ? im.set(t, 8 + o, WH) : im.set(8 + o, t, WH); dir === 'h' ? im.set(t, 9 + o, WH2) : im.set(9 + o, t, WH2); } return worn(im, 8, 0.05);
}
function busbox(part, vert) {
  const im = mk(); const C = YE;
  if (!vert) { im.hline(0, 3, 16, C); im.hline(0, 12, 16, C); if (part === 'l') { im.vline(1, 3, 10, C); } if (part === 'r') { im.vline(14, 3, 10, C); } if (part === 'm') { for (const x of [3, 4, 5, 8, 9, 10]) im.vline(x, 6, 4, YE2); } }
  else { im.vline(3, 0, 16, C); im.vline(12, 0, 16, C); if (part === 't') im.hline(3, 1, 10, C); if (part === 'b') im.hline(3, 14, 10, C); }
  return worn(im, 12, 0.05);
}
function bay(vert) { const im = mk(); vert ? im.vline(1, 0, 16, WH) : im.hline(0, 1, 16, WH); return worn(im, 6, 0.06); }
function stain(v) { const im = mk(), r = rng(700 + v); im.ell(8, 8, 5, 3.5, (x, y, nx, ny, d) => (d < 0.55 || ((x + y) & 1 && d < 0.95) ? r() > 0.85 ? '#1d2028' : '#1a1d25' : 0)); return im; }
function crackD(v) { const im = mk(); let x = 1, y = 5 + v * 3; for (let i = 0; i < 14; i++) { im.set(x, y, '#23262e'); x++; if (h2(i, v, 3) > 0.5) y += h2(i, v, 4) > 0.5 ? 1 : -1; } return im; }
function chalk() { // hopscotch grid
  const im = mk(); const c = '#f6f3ec'; for (let j = 0; j < 3; j++) im.rect(5, 1 + j * 5, 6, 1, c), im.rect(5, 1 + j * 5, 1, 5, c), im.rect(10, 1 + j * 5, 1, 5, c); im.hline(5, 15, 6, c); return worn(im, 2, 0.1);
}

export function decals() {
  const d = {};
  d.mark_dash_h = hdash(7, 2, WH); d.mark_dash_v = hdash(7, 2, WH).transpose(); d.mark_line_h = mk().rect(0, 7, 16, 2, WH); d.mark_line_v = mk().rect(7, 0, 2, 16, WH);
  worn(d.mark_line_h, 3, 0.04); worn(d.mark_line_v, 5, 0.04);
  d.mark_edge_n = mk().rect(0, 1, 16, 1, WH); d.mark_edge_s = mk().rect(0, 14, 16, 1, WH); d.mark_edge_w = mk().rect(1, 0, 1, 16, WH); d.mark_edge_e = mk().rect(14, 0, 1, 16, WH);
  d.stop_h = mk().rect(0, 6, 16, 3, WH); d.stop_v = mk().rect(6, 0, 3, 16, WH); worn(d.stop_h, 7, 0.05); worn(d.stop_v, 9, 0.05);
  for (const k of ['h', 'v']) d['giveway_line_' + k] = (() => { const im = mk(); for (const t of [2, 3]) for (let i = 0; i < 16; i++) if ((i >> 1) % 2 === 0) k === 'h' ? im.set(i, t + 5, WH) : im.set(t + 5, i, WH); return worn(im, 11, 0.04); })();
  for (const k of ['n', 's', 'e', 'w']) d['giveway_tri_' + k] = giveTri(k);
  d.zebra_h = zebra(false, 0); d.zebra_v = zebra(true, 1); d.zebra_h2 = zebra(false, 2); d.zebra_v2 = zebra(true, 3);
  for (const k of ['n', 's', 'e', 'w']) d['dyl_' + k] = dyl(k);
  d.zigzag_h = zig('h'); d.zigzag_v = zig('v');
  for (const k of ['l', 'm', 'r']) d['busbox_' + k] = busbox(k, false);
  for (const k of ['t', 'm', 'b']) d['busbox_v_' + k] = busbox(k, true);
  d.bay_line_h = bay(false); d.bay_line_v = bay(true);
  d.manhole = manhole(); d.manhole2 = manhole().flipH(); d.drain = grate();
  for (let i = 0; i < 4; i++) d['puddle' + i] = puddle(i);
  for (let i = 0; i < 6; i++) d['leaves' + i] = leaves(i);
  d.stain0 = stain(0); d.stain1 = stain(1); d.crack0 = crackD(0); d.crack1 = crackD(1); d.chalk = chalk();
  return d;
}
