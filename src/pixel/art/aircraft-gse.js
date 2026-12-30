// aircraft-gse.js: apron ground equipment beside a parked airliner, in the vehicles-raster.js box style.
// paintGSE(kind) -> { canvas, glow, w, h, ax, ay } one heading only (they never move):
//   'stairs'  passenger stair truck, heading north (stairs rise to the north end), ~6.2 × 2.3 m
//   'tug'     baggage tractor, heading west, 2.6 × 1.4 m
//   'cart'    covered baggage cart, heading west, 2.5 × 1.4 m
//   'cone'    safety cone, 0.45 m
// (ax, ay) = ground centre. Pure and deterministic.
import { renderSheet, rr, box } from './vehicles-raster.js';
import { makeCanvas } from './palette.js';

const TYRE = '#1d1f24', YEL = '#e2b23a', HAZ = '#2a2d33', GREY = '#8e949c', WHITE = '#eceae2';
const wheels = (L, W, zs) => zs.flatMap((z) => [-1, 1].map((s) => ({ p: box(s * (W / 2 - 0.12), z, 0.22, 0.5), y0: 0, y1: 0.42, c: TYRE, wheel: true, top: 'b' })));

const MODELS = {
  stairs: () => {
    const L = 6.2, W = 2.3, P = [...wheels(L, W, [-2.1, 1.9]),
      { p: rr(0, -2.2, W, 1.8, 0.25, 2), y0: 0.35, y1: 1.5, c: WHITE, top: 'hi' },                     // cab
      { p: box(0, -2.95, 1.9, 0.08), y0: 0.95, y1: 1.4, c: '#2d4a5e', top: 'b' },                       // windscreen
      { p: rr(0, 0.6, W - 0.2, 4.6, 0.1, 1), y0: 0.35, y1: 0.75, c: HAZ, top: 'b' }];                   // chassis
    for (let i = 0; i < 9; i++) P.push({ p: box(0, -0.9 + i * 0.42, 1.2, 0.42), y0: 0.75, y1: 0.95 + i * 0.19, c: i % 2 ? GREY : '#a7adb5', top: 'hi' });
    for (const s of [-1, 1]) P.push({ p: box(s * 0.66, 0.9, 0.08, 3.9), y0: 1.3, y1: 3.0, c: YEL, tp: 0.6, top: 'hi' });   // handrails
    P.push({ p: box(0, 3.15, 1.4, 0.8), y0: 2.45, y1: 2.6, c: GREY, top: 'hi' });                         // top platform
    return { len: L, wid: W, h: 3.1, parts: () => P };
  },
  tug: () => ({ len: 2.6, wid: 1.4, h: 1.5, parts: () => [...wheels(2.6, 1.4, [-0.8, 0.8]),
    { p: rr(0, 0.25, 1.4, 2.1, 0.2, 2), y0: 0.3, y1: 0.95, c: YEL, top: 'hi' },
    { p: box(0, 1.28, 1.3, 0.12), y0: 0.35, y1: 0.6, c: HAZ, top: 'b' },
    { p: rr(0, -0.75, 1.0, 0.7, 0.15, 2), y0: 0.95, y1: 1.15, c: HAZ, top: 'hi' },                       // seat
    { p: box(0, -1.2, 0.3, 0.2), y0: 0.4, y1: 0.6, c: HAZ, top: 'b' },
    { p: box(-0.35, 0.95, 0.12, 0.12), y0: 0.95, y1: 1.45, c: '#ff8a1e', glow: '#ff9a3a', emit: true, top: 'hi' }] }), // beacon
  cart: () => ({ len: 2.5, wid: 1.4, h: 1.7, parts: () => [...wheels(2.5, 1.4, [-0.85, 0.85]),
    { p: rr(0, 0, 1.4, 2.2, 0.1, 1), y0: 0.35, y1: 0.55, c: HAZ, top: 'b' },
    { p: rr(0, 0, 1.36, 2.1, 0.15, 2), y0: 0.55, y1: 1.55, c: '#4d6890', top: 'b' },
    { p: rr(0, 0, 1.3, 2.0, 0.25, 2), y0: 1.55, y1: 1.68, c: '#7591b8', tp: 0.9, top: 'hi' },
    { p: box(0, 1.3, 0.12, 0.6), y0: 0.4, y1: 0.5, c: HAZ, top: 'b' }] }),
  cone: () => ({ len: 0.45, wid: 0.45, h: 0.6, parts: () => [
    { p: box(0, 0, 0.45, 0.45), y0: 0, y1: 0.06, c: '#c84a1c', top: 'hi' },
    { p: rr(0, 0, 0.3, 0.3, 0.14, 2), y0: 0.06, y1: 0.55, c: '#f07a2a', tp: 0.3, top: 'hi' },
    { p: rr(0, 0, 0.2, 0.2, 0.09, 2), y0: 0.25, y1: 0.36, c: '#f4f1e8', tp: 0.75, top: 'hi' }] }),
};
const HEAD = { stairs: 0, tug: 3, cart: 3, cone: 0 };   // in quarter turns: 0 north, 3 west

export function paintGSE(kind) {
  const s = renderSheet(MODELS[kind](), { dirs: 4, cols: 4 }), f = s.frames[HEAD[kind]];
  // copy the one frame out
  const cut = (src) => { const { c, g } = makeCanvas(f.w, f.h); g.drawImage(src, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); return c; };
  return { canvas: cut(s.canvas), glow: cut(s.glow), w: f.w, h: f.h, ax: s.ax, ay: s.ay };
}
