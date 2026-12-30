// vehicles-cars.js: part lists for the road vehicles (dimensions in src/life/vehspec.js) (hatch, estate, van, taxi, police, ambulance).
// Each builder returns a model { len, wid, h, phases, parts(phase) } for vehicles-raster.js. Dimensions are metres, copied
// from vehspec.js so the sprites match the traffic footprint. Local frame: +z forward, +x the vehicle's left.
import { rr, box } from './vehicles-raster.js';

export const GLASS = '#2d4a5e', GLASS_HI = '#4e7a8e', TYRE = '#1d1f24', DARKC = '#2a2d33', CHROME = '#c3cbd2';
const HEAD = '#fff0c2', TAIL = '#d6342c', AMBER = '#f2a032', PLATE_F = '#f3f0e6', PLATE_R = '#f2d21b';

// wheels (dark, slightly outside the body so they peek out), lamps, plates and bumpers shared by every car
export function trim(o) {
  const P = [];
  for (const sx of [-1, 1]) for (const z of [o.zf, o.zr]) P.push({ p: box(sx * (o.wid / 2 - 0.02), z, 0.26, 0.74), y0: 0, y1: 0.66, c: TYRE, wheel: true, top: 'b' });
  P.push({ p: rr(0, o.len / 2 - 0.08, o.wid - 0.04, 0.2, 0.08), y0: 0.26, y1: 0.5, c: DARKC, top: 'b' });
  P.push({ p: rr(0, -o.len / 2 + 0.08, o.wid - 0.04, 0.2, 0.08), y0: 0.26, y1: 0.5, c: DARKC, top: 'b' });
  return P;
}
export function lamps(o) {
  const P = [];
  for (const sx of [-1, 1]) {
    P.push({ p: box(sx * o.hx, o.len / 2 - 0.02, o.hw, 0.1), y0: o.hy, y1: o.hy + o.hh, c: HEAD, glow: '#ffe9a8', emit: true, top: 'hi' });
    P.push({ p: box(sx * o.tx, -o.len / 2 + 0.02, o.tw, 0.1), y0: o.ty, y1: o.ty + o.th, c: TAIL, glow: '#ff3b2e', emit: true, top: 'hi' });
  }
  P.push({ p: box(0, o.len / 2 + 0.0, 0.5, 0.06), y0: 0.32, y1: 0.45, c: PLATE_F, top: 'hi' });
  P.push({ p: box(0, -o.len / 2 + 0.0, 0.5, 0.06), y0: 0.34, y1: 0.46, c: PLATE_R, top: 'hi' });
  P.push({ p: box(0, o.len / 2 - 0.1, 0.62, 0.12), y0: o.hy - 0.02, y1: o.hy + 0.1, c: '#16181e', top: 'b' });   // grille
  return P;
}
const stripe = (o, cols, y0, y1, step = 0.4, sides = [-1, 1]) => {
  const P = []; let i = 0;
  for (const sx of sides) for (let z = -o.len / 2 + 0.5; z < o.len / 2 - 0.5; z += step, i++) P.push({ p: box(sx * (o.wid / 2 + 0.005), z + step / 2, 0.03, step), y0, y1, c: cols[i % cols.length], top: 'b' });
  return P;
};

export function hatch(paint) {
  const o = { len: 3.8, wid: 1.68, zf: 1.2, zr: -1.15, hx: 0.56, hw: 0.28, hy: 0.55, hh: 0.14, tx: 0.63, tw: 0.24, ty: 0.58, th: 0.16 };
  return { len: o.len, wid: o.wid, h: 1.42, parts: () => [...trim(o),
    { p: rr(0, 0, 1.68, 3.8, 0.4, 3), y0: 0.26, y1: 0.88, c: paint, top: 'hi' },
    { p: rr(0, -0.3, 1.5, 2.1, 0.3, 3), y0: 0.88, y1: 1.34, c: GLASS, tp: 0.86, top: 'hi' },
    { p: rr(0, -0.34, 1.3, 1.5, 0.26, 3), y0: 1.34, y1: 1.43, c: paint, top: 'hi' },
    ...lamps(o)] };
}
export function estate(paint, police = false) {
  const o = { len: 4.4, wid: 1.72, zf: 1.35, zr: -1.35, hx: 0.58, hw: 0.3, hy: 0.58, hh: 0.14, tx: 0.66, tw: 0.2, ty: 0.62, th: 0.22 };
  const c = police ? '#f3f4f6' : paint;
  const P = [...trim(o),
    { p: rr(0, 0, 1.72, 4.4, 0.4, 3), y0: 0.26, y1: 0.9, c, top: 'hi' },
    { p: rr(0, -0.45, 1.56, 2.95, 0.3, 3), y0: 0.9, y1: 1.46, c: GLASS, tp: 0.88, top: 'hi' },
    { p: rr(0, -0.5, 1.4, 2.5, 0.26, 3), y0: 1.46, y1: 1.55, c, top: 'hi' }];
  if (!police) for (const sx of [-1, 1]) P.push({ p: box(sx * 0.62, -0.5, 0.05, 2.2), y0: 1.55, y1: 1.62, c: CHROME, top: 'hi' });
  P.push(...lamps(o));
  return { len: o.len, wid: o.wid, h: 1.66, parts: (ph) => police ? [...P, ...stripe(o, ['#f2d21b', '#2e5fd0'], 0.5, 0.78, 0.5),
    { p: box(0, -0.3, 1.2, 0.32), y0: 1.55, y1: 1.67, c: '#2a2d33', top: 'b' },
    { p: box(-0.34, -0.3, 0.5, 0.28), y0: 1.64, y1: 1.76, c: ph ? '#8fc0ff' : '#2f5fe0', glow: ph ? '#9fc8ff' : '#2f5fe0', emit: true, top: 'hi' },
    { p: box(0.34, -0.3, 0.5, 0.28), y0: 1.64, y1: 1.76, c: ph ? '#2f5fe0' : '#8fc0ff', glow: ph ? '#2f5fe0' : '#9fc8ff', emit: true, top: 'hi' }] : P, phases: police ? 2 : 1 };
}
export function van(paint) {
  const o = { len: 4.5, wid: 1.82, zf: 1.45, zr: -1.0, hx: 0.62, hw: 0.28, hy: 0.62, hh: 0.16, tx: 0.8, tw: 0.12, ty: 0.7, th: 0.4 };
  return { len: o.len, wid: o.wid, h: 2.1, parts: () => [...trim(o),
    { p: rr(0, 0.55, 1.8, 3.2, 0.36, 3), y0: 0.26, y1: 1.05, c: paint, top: 'hi' },
    { p: rr(0, -0.5, 1.84, 3.2, 0.3, 3), y0: 1.05, y1: 2.0, c: paint, top: 'hi' },
    { p: rr(0, 1.35, 1.76, 1.3, 0.3, 3), y0: 1.05, y1: 1.52, c: GLASS, tp: 0.9, top: 'hi' },
    { p: rr(0, 1.1, 1.7, 0.9, 0.24, 3), y0: 1.52, y1: 1.6, c: paint, top: 'hi' },
    ...lamps(o)] };
}
export function taxi(paint = '#1c1e23') {
  const o = { len: 4.5, wid: 1.78, zf: 1.35, zr: -1.3, hx: 0.6, hw: 0.2, hy: 0.62, hh: 0.2, tx: 0.7, tw: 0.16, ty: 0.65, th: 0.22 };
  return { len: o.len, wid: o.wid, h: 1.95, parts: () => [...trim(o),
    { p: rr(0, -0.05, 1.78, 4.45, 0.46, 3), y0: 0.26, y1: 0.95, c: paint, top: 'hi' },
    { p: rr(0, -0.42, 1.62, 2.75, 0.3, 3), y0: 0.95, y1: 1.78, c: GLASS, tp: 0.9, top: 'hi' },
    { p: rr(0, -0.45, 1.5, 2.5, 0.28, 3), y0: 1.78, y1: 1.88, c: paint, top: 'hi' },
    { p: box(0, 0.55, 0.52, 0.2), y0: 1.88, y1: 2.04, c: '#f1c85a', glow: '#ffd070', emit: true, top: 'hi' },
    ...lamps(o)] };
}
export function ambulance() {
  const o = { len: 4.7, wid: 1.92, zf: 1.5, zr: -1.2, hx: 0.66, hw: 0.28, hy: 0.7, hh: 0.16, tx: 0.82, tw: 0.12, ty: 0.8, th: 0.4 };
  return { len: o.len, wid: o.wid, h: 2.4, phases: 2, parts: (ph) => [...trim(o),
    { p: rr(0, -0.35, 1.92, 3.5, 0.36, 3), y0: 0.28, y1: 2.15, c: '#f4f4f1', top: 'hi' },
    { p: rr(0, 1.6, 1.86, 1.3, 0.34, 3), y0: 0.28, y1: 1.25, c: '#f4f4f1', top: 'hi' },
    { p: rr(0, 1.3, 1.8, 1.0, 0.28, 3), y0: 1.25, y1: 1.78, c: GLASS, tp: 0.9, top: 'hi' },
    { p: rr(0, 1.15, 1.72, 0.8, 0.22, 3), y0: 1.78, y1: 1.86, c: '#f4f4f1', top: 'hi' },
    ...stripe(o, ['#f2d21b', '#2f8a52'], 0.55, 0.95, 0.5),
    { p: box(0, 0.35, 0.4, 0.5), y0: 1.12, y1: 1.15, c: '#2f8a52', top: 'b' },
    { p: box(-0.36, 0.62, 0.5, 0.24), y0: 2.15, y1: 2.3, c: ph ? '#8fc0ff' : '#2f5fe0', glow: ph ? '#9fc8ff' : '#2f5fe0', emit: true, top: 'hi' },
    { p: box(0.36, 0.62, 0.5, 0.24), y0: 2.15, y1: 2.3, c: ph ? '#2f5fe0' : '#8fc0ff', glow: ph ? '#2f5fe0' : '#9fc8ff', emit: true, top: 'hi' },
    ...lamps(o)] };
}
