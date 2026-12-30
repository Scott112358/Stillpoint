// vehicles-sea.js: part lists for boats (motorboat, sailboat/yacht, dinghy, ferry, trawler, lifeboat).
import { hull, box, rr } from './vehicles-raster.js';

const GL = '#27323f', WIN = '#ffd58a';
const sail = (z0, h, len, c, x = 0) => {                        // a triangular sail as stepped slabs
  const P = []; const n = 6;
  for (let i = 0; i < n; i++) P.push({ p: box(x, z0 - (len * (1 - i / n)) / 2 + 0.0, 0.06, len * (1 - i / n)), y0: 0.9 + (h / n) * i, y1: 0.9 + (h / n) * (i + 1), c, top: 'b' });
  return P;
};

export function motorboat(c = '#ffffff') {
  const L = 6.2, W = 2.1;
  return { len: L, wid: W, h: 2.4, parts: () => [
    { p: hull(L, W), y0: 0, y1: 0.7, c, tp: 0.9, top: 'b' },
    { p: hull(L - 0.4, W - 0.3), y0: 0.7, y1: 0.8, c: '#e5dfd0', top: 'hi' },
    { p: rr(0, -0.3, 1.3, 1.9, 0.3, 2), y0: 0.8, y1: 1.5, c: '#f6f3ea', top: 'hi' },
    { p: rr(0, 0.45, 1.1, 0.35, 0.1, 1), y0: 0.8, y1: 1.45, c: GL, top: 'b' },
    { p: box(0, -0.3, 1.0, 1.4), y0: 1.5, y1: 1.58, c: '#e7e1d2', top: 'hi' },
    { p: box(0, -L / 2 - 0.05, 0.3, 0.5), y0: 0.3, y1: 0.9, c: '#2c3138', top: 'hi' },
    { p: box(0, L / 2 - 0.5, 0.1, 0.1), y0: 0.8, y1: 1.1, c: '#ff3b2e', glow: '#ff6a5a', top: 'hi' }] };
}
export function sailboat(hullC = '#f3ede0', sailC = '#f3ede0') {
  const L = 5.4, W = 1.7;
  return { len: L, wid: W, h: 7.6, parts: () => [
    { p: hull(L, W), y0: 0, y1: 0.6, c: hullC, tp: 0.9, top: 'b' },
    { p: hull(L - 0.3, W - 0.2), y0: 0.6, y1: 0.7, c: '#b0825a', top: 'hi' },
    { p: rr(0, -0.7, 0.9, 1.3, 0.2, 1), y0: 0.7, y1: 1.1, c: '#e7e1d2', top: 'hi' },
    { p: box(0, 0.5, 0.08, 0.08), y0: 0.7, y1: 7.0, c: '#cfd2d8', top: 'hi' },
    ...sail(0.0, 5.8, 3.3, sailC, 0), ...sail(1.5, 3.6, 1.8, '#e9c98f', 0.0)] };
}
export function dinghy(sailC = '#e9c98f') {
  const L = 3.0, W = 1.3;
  return { len: L, wid: W, h: 4.0, parts: () => [
    { p: hull(L, W), y0: 0, y1: 0.45, c: '#ffffff', tp: 0.9, top: 'b' },
    { p: hull(L - 0.2, W - 0.2), y0: 0.45, y1: 0.52, c: '#b0825a', top: 'hi' },
    { p: box(0, 0.2, 0.06, 0.06), y0: 0.5, y1: 3.8, c: '#cfd2d8', top: 'hi' },
    ...sail(-0.2, 3.0, 1.7, sailC, 0)] };
}
export function trawler() {
  const L = 8.6, W = 3.4;
  return { len: L, wid: W, h: 5.4, parts: () => [
    { p: hull(L, W, 0.4), y0: 0, y1: 1.3, c: '#2f5d7c', tp: 0.92, top: 'b' },
    { p: hull(L - 0.4, W - 0.4, 0.4), y0: 1.3, y1: 1.5, c: '#e5dfd0', top: 'hi' },
    { p: rr(0, 1.6, 2.6, 2.4, 0.4, 2), y0: 1.5, y1: 3.6, c: '#f4f1ea', top: 'hi' },
    { p: box(0, 2.85, 2.2, 0.1), y0: 2.4, y1: 3.3, c: GL, glow: WIN, top: 'b' },
    { p: box(0, 1.6, 0.08, 0.08), y0: 3.6, y1: 5.4, c: '#cfd2d8', top: 'hi' },
    { p: box(0, -3.4, 0.2, 0.2), y0: 1.5, y1: 4.5, c: '#3a3f46', top: 'hi' },
    ...[0, 1, 2, 3].map((i) => ({ p: box(-0.9 + i * 0.6, -2.4, 0.5, 0.5), y0: 1.5, y1: 1.95, c: '#d9c7a8', top: 'hi' })),
    { p: box(0, 3.4, 0.1, 0.1), y0: 3.6, y1: 3.9, c: '#fff0c2', glow: '#ffe9a8', top: 'hi' }] };
}
export function lifeboat() {
  const L = 7.5, W = 2.7;
  return { len: L, wid: W, h: 3.0, parts: () => [
    { p: hull(L, W, 0.36), y0: 0, y1: 0.8, c: '#1f3a8a', tp: 0.92, top: 'b' },
    { p: hull(L - 0.3, W - 0.3, 0.36), y0: 0.8, y1: 1.0, c: '#e4572e', top: 'hi' },
    { p: rr(0, -0.5, 1.7, 2.6, 0.4, 2), y0: 1.0, y1: 2.0, c: '#e4572e', top: 'hi' },
    { p: box(0, 0.78, 1.5, 0.1), y0: 1.4, y1: 1.9, c: GL, glow: WIN, top: 'b' },
    { p: box(0, -0.5, 1.2, 1.8), y0: 2.0, y1: 2.1, c: '#f4f1ea', top: 'hi' },
    { p: box(0, -0.5, 0.2, 0.2), y0: 2.1, y1: 2.8, c: '#2f5fe0', glow: '#2f5fe0', emit: true, top: 'hi' }] };
}
export function ferry() {
  const L = 38, W = 9.5;
  const P = [
    { p: hull(L, W, 0.3), y0: 0, y1: 3.0, c: '#1f3a4d', tp: 0.94, top: 'b' },
    { p: hull(L - 0.4, W + 0.1, 0.3), y0: 2.4, y1: 2.9, c: '#c2593b', top: 'b' },
    { p: rr(0, -1, 8.6, 27, 1.2, 2), y0: 3.0, y1: 5.4, c: '#f4f1ea', top: 'hi' },
    { p: rr(0, -1, 8.7, 26.6, 1.2, 2), y0: 3.6, y1: 4.5, c: GL, glow: WIN, top: 'b' },
    { p: rr(0, -3, 7.4, 20, 1.0, 2), y0: 5.4, y1: 7.4, c: '#f4f1ea', top: 'hi' },
    { p: rr(0, -3, 7.5, 19.6, 1.0, 2), y0: 5.8, y1: 6.6, c: GL, glow: WIN, top: 'b' },
    { p: rr(0, 2.5, 6.2, 8, 0.8, 2), y0: 7.4, y1: 9.2, c: '#f4f1ea', top: 'hi' },
    { p: rr(0, 6.4, 5.8, 0.4, 0.1, 1), y0: 7.8, y1: 8.8, c: GL, glow: WIN, top: 'b' },
    { p: rr(0, -9, 2.6, 2.6, 0.9, 2), y0: 7.4, y1: 10.6, c: '#c2593b', top: 'hi' },
    { p: rr(0, -9, 2.5, 2.5, 0.9, 2), y0: 10.6, y1: 11.0, c: '#14181f', top: 'hi' },
    { p: box(0, 0.5, 0.2, 0.2), y0: 9.2, y1: 14, c: '#cfd2d8', top: 'hi' },
  ];
  return { len: L, wid: W, h: 14, parts: () => P };
}
