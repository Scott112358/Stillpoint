// vehicles-big.js: part lists for the double-decker bus, fire engine and commuter train segments.
import { SPEC } from '../../life/vehspec.js';
import { rr, box } from './vehicles-raster.js';
import { GLASS, TYRE, trim } from './vehicles-cars.js';

const WIN_LIT = '#ffd58a';

// pillars between window bays along both flanks
const pillars = (len, wid, y0, y1, z0, step, count, c, w = 0.12) => {
  const P = []; for (const sx of [-1, 1]) for (let i = 0; i < count; i++) P.push({ p: box(sx * (wid / 2 + 0.012), z0 - i * step, 0.04, w), y0, y1, c, top: 'b' });
  return P;
};

export function bus() {
  const W = 2.5, L = 10.6, red = '#c4312b';
  const o = { len: L, wid: W, zf: 3.4, zr: -3.0, hx: 0.85, hw: 0.4, hy: 0.62, hh: 0.2, tx: 0.95, tw: 0.2, ty: 1.0, th: 0.3 };
  return { len: L, wid: W, h: 4.4, phases: 1, parts: () => [...trim(o),
    { p: rr(0, 0, W, L, 0.4, 3), y0: 0.3, y1: 1.0, c: red, top: 'b' },
    { p: rr(0, 0, W + 0.02, L - 0.1, 0.4, 3), y0: 1.0, y1: 1.9, c: GLASS, glow: WIN_LIT, top: 'b' },
    ...pillars(L, W, 1.0, 1.9, 4.2, 1.4, 7, red),
    { p: rr(0, 0, W + 0.03, L - 0.06, 0.4, 3), y0: 1.9, y1: 2.3, c: '#efe3c8', top: 'b' },
    { p: rr(0, -0.1, W - 0.02, L - 0.3, 0.45, 3), y0: 2.3, y1: 2.75, c: red, top: 'b' },
    { p: rr(0, -0.1, W, L - 0.3, 0.45, 3), y0: 2.75, y1: 3.65, c: GLASS, glow: WIN_LIT, top: 'b' },
    ...pillars(L, W, 2.75, 3.65, 4.1, 1.32, 8, red),
    { p: rr(0, -0.1, W - 0.04, L - 0.34, 0.5, 3), y0: 3.65, y1: 4.35, c: red, tp: 0.93, top: 'hi' },
    { p: box(0, 4.85, 1.7, 0.1), y0: 3.0, y1: 3.45, c: '#ffcf6a', glow: '#ffb85c', top: 'b' },                      // destination blind
    { p: box(0, -L / 2 + 0.05, 0.5, 0.06), y0: 0.5, y1: 0.62, c: '#f2d21b', top: 'hi' },
    ...[-1, 1].flatMap((sx) => [
      { p: box(sx * 0.85, L / 2 - 0.04, 0.4, 0.1), y0: 0.62, y1: 0.82, c: '#fff0c2', glow: '#ffe9a8', emit: true, top: 'hi' },
      { p: box(sx * 0.95, -L / 2 + 0.04, 0.2, 0.1), y0: 1.0, y1: 1.3, c: '#d6342c', glow: '#ff3b2e', emit: true, top: 'hi' }]),
    { p: box(0, 0, 0.8, 0.8), y0: 4.35, y1: 4.5, c: '#9aa3ad', top: 'hi' }] };
}

export function fire() {
  const { len: L, wid: W, zf, zr } = SPEC.fire;
  const red = '#c4161c', front = L / 2;
  // The trim and headlight beams use the traffic footprint. Anchor the cab to that same nose.
  const cab = (width, rear, inset, radius) => rr(0, (front - inset + rear) / 2, width, front - inset - rear, radius, 3);
  const o = { len: L, wid: W, zf, zr, hx: 0.8, hw: 0.34, hy: 0.7, hh: 0.18, tx: 0.9, tw: 0.18, ty: 0.9, th: 0.3 };
  const ph = (n) => n ? { c: '#8fc0ff', g: '#9fc8ff' } : { c: '#2f5fe0', g: '#2f5fe0' };
  return { len: L, wid: W, h: 3.4, phases: 2, parts: (p) => [...trim(o),
    { p: cab(W, 0.3, 0, 0.3), y0: 0.3, y1: 1.6, c: red, top: 'hi' },
    { p: cab(W - 0.1, 0.9, 0.15, 0.3), y0: 1.6, y1: 2.2, c: GLASS, tp: 0.9, top: 'hi' },
    { p: cab(W - 0.2, 0.8, 0.5, 0.28), y0: 2.2, y1: 2.32, c: red, top: 'hi' },
    { p: rr(0, -1.45, W, 4.7, 0.3, 2), y0: 0.4, y1: 2.5, c: red, top: 'hi' },
    ...[-1, 1].flatMap((sx) => [0, 1, 2].map((i) => ({ p: box(sx * (W / 2 + 0.012), -2.6 + i * 1.3, 0.04, 1.1), y0: 0.7, y1: 2.1, c: '#b9bec6', top: 'b' }))),
    ...[-1, 1].map((sx) => ({ p: box(sx * (W / 2 + 0.02), 0, 0.03, 4.4), y0: 1.1, y1: 1.25, c: '#f2d21b', top: 'b' })),
    ...[-1, 1].map((sx) => ({ p: box(sx * 0.42, -1.4, 0.16, 4.2), y0: 2.5, y1: 2.72, c: '#b9bec6', top: 'hi' })),
    { p: box(0, -1.4, 1.4, 0.12), y0: 2.5, y1: 2.64, c: '#8e949c', top: 'b' }, { p: box(0, -0.8, 1.4, 0.12), y0: 2.5, y1: 2.64, c: '#8e949c', top: 'b' }, { p: box(0, -2.4, 1.4, 0.12), y0: 2.5, y1: 2.64, c: '#8e949c', top: 'b' },
    { p: box(-0.5, 2.45, 0.5, 0.22), y0: 2.32, y1: 2.5, c: ph(p).c, glow: ph(p).g, emit: true, top: 'hi' },
    { p: box(0.5, 2.45, 0.5, 0.22), y0: 2.32, y1: 2.5, c: ph(1 - p).c, glow: ph(1 - p).g, emit: true, top: 'hi' },
    { p: box(0, -L / 2 + 0.02, W - 0.3, 0.05), y0: 0.5, y1: 1.1, c: '#f2d21b', top: 'b' },
    ...[-1, 1].flatMap((sx) => [
      { p: box(sx * 0.8, L / 2 - 0.02, 0.34, 0.1), y0: 0.7, y1: 0.9, c: '#fff0c2', glow: '#ffe9a8', emit: true, top: 'hi' },
      { p: box(sx * 0.9, -L / 2 + 0.02, 0.2, 0.1), y0: 0.9, y1: 1.2, c: '#d6342c', glow: '#ff3b2e', emit: true, top: 'hi' }])] };
}

import { tramLength, tramWidth } from '../../core/rail-line.js';

// train: segments tile along x (the line runs east-west). 'head' has a cab at +z; 'mid' is a plain carriage.
export function trainSeg(kind) {
  const tram = kind === 'tram', L = tram ? tramLength : 19.2, W = tram ? tramWidth : 2.78;
  const axle = tram ? 3.6 : 6.4;
  const P = [
    { p: rr(0, 0, W - 0.4, L - 1.2, 0.2), y0: 0.4, y1: 0.9, c: '#2c2f35', top: 'b' },
    ...[-axle, axle].flatMap((z) => [-1, 1].map((sx) => ({ p: box(sx * 0.9, z, 0.3, 1.9), y0: 0.2, y1: 0.8, c: TYRE, wheel: true, top: 'b' }))),
    { p: rr(0, 0, W, L, 0.3, 3), y0: 0.8, y1: 1.7, c: '#2f6f7a', top: 'b' },
    { p: rr(0, 0, W + 0.02, L - 0.05, 0.3, 3), y0: 1.7, y1: 1.82, c: '#e9c98f', top: 'b' },
    { p: rr(0, 0, W - 0.06, L - 0.15, 0.4, 3), y0: 1.82, y1: 3.3, c: '#f0e7d3', tp: 0.94, top: 'hi' },
    { p: rr(0, 0, W - 0.9, L - 1.0, 0.2, 2), y0: 3.3, y1: 3.5, c: '#c9c4b6', top: 'hi' },
  ];
  for (const sx of [-1, 1]) for (let i = 0; i < (tram ? 5 : 8); i++) P.push({ p: box(sx * (W / 2 - 0.04), -L / 2 + 2.3 + i * 1.95, 0.04, 1.45), y0: 2.0, y1: 2.9, c: '#27323f', glow: WIN_LIT, top: 'b' });
  for (const sx of [-1, 1]) for (const dz of [-3.9, 3.9]) P.push({ p: box(sx * (W / 2 - 0.02), dz, 0.04, 1.1), y0: 0.95, y1: 2.9, c: '#d7cdb6', top: 'b' });
  if (tram) {
    P.push({ p: box(0, -L/2+.05, 2, .1), y0:1.9, y1:3.1, c:'#1c2c3c', top:'b' });
    for (const z of [-2,2]) P.push({ p: rr(0,z,1.4,2.4,.2), y0:3.5, y1:3.65, c:'#678584', top:'hi' });
  }
  if (kind === 'head' || tram) {
    P.push({ p: box(0, L / 2 - 0.05, 2.0, 0.1), y0: 1.9, y1: 3.1, c: '#1c2c3c', glow: '#2a3c50', top: 'b' });
    for (const sx of [-1, 1]) { P.push({ p: box(sx * 0.9, L / 2 - 0.02, 0.3, 0.1), y0: 0.9, y1: 1.15, c: '#fff0c2', glow: '#ffe9a8', emit: true, top: 'hi' }); P.push({ p: box(sx * 0.9, -L / 2 + 0.02, 0.2, 0.1), y0: 0.9, y1: 1.15, c: '#d6342c', glow: '#ff3b2e', emit: true, top: 'hi' }); }
  } else for (const sx of [-1, 1]) P.push({ p: box(sx * 0.9, -L / 2 + 0.02, 0.2, 0.1), y0: 0.9, y1: 1.15, c: '#d6342c', glow: '#ff3b2e', top: 'hi' });
  return { len: L, wid: W, h: 3.6, parts: () => P, sq: true };
}
// (the airliner lives in aircraft.js: a column-voxel hero painter)
