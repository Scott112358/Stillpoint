// animals-ground.js: part lists for dogs and cats (stand, walk, run, sit, sleep) for the oblique rasteriser.
// Local frame like the vehicles: +z = the way it faces. spec = { size, coat, pale, dark, eye, variant }.
import { rr, box, ell } from './vehicles-raster.js';
import { shade } from './palette.js';

const P = (p, y0, y1, c, extra) => ({ p, y0, y1, c, top: 'hi', ...extra });
const INK = '#1c1a1f';

// quadruped leg set: gait phase t in [0,1). stride metres, lift metres
function legs(o, t, kind) {
  const out = [], run = kind === 'run', st = run ? o.stride * 1.5 : o.stride, lf = run ? o.lift * 1.6 : o.lift;
  const pairs = [[-1, 1, 0], [1, 1, 0.5], [-1, -1, 0.5], [1, -1, 0]];            // [side, front(1)/back(-1), phase offset]
  for (const [sx, fz, off] of pairs) {
    const ph = (t + off) * Math.PI * 2, moving = kind === 'walk' || kind === 'run';
    const dz = moving ? Math.sin(ph) * st : 0, up = moving ? Math.max(0, Math.cos(ph)) * lf : 0;
    out.push(P(box(sx * o.legX, fz * o.legZ + dz, o.legW, o.legW * 1.1), up, o.legH, o.coatDk));
    out.push(P(box(sx * o.legX, fz * o.legZ + dz + 0.01, o.legW * 1.05, o.legW * 1.2), up, up + 0.05 * o.s + 0.02, o.paw, { top: 'b' }));
  }
  return out;
}

export function dogParts(spec, pose, t) {
  const s = spec.size || 1, c = spec.coat, pale = spec.pale || shade(c, 0.45), dk = spec.dark || shade(c, -0.3);
  const o = { s, legX: 0.1 * s, legZ: 0.22 * s, legW: 0.085 * s, legH: 0.3 * s, stride: 0.075 * s, lift: 0.06 * s, coatDk: dk, paw: spec.variant === 2 ? '#f3ede2' : dk };
  const eyes = (z, y) => [-1, 1].map((sx) => P(box(sx * 0.055 * s, z, 0.035 * s, 0.03 * s), y, y + 0.04 * s, INK, { top: 'b' }));
  const earY = 0.64 * s, parts = [];
  const sitting = pose === 'sit', lying = pose === 'lie';
  if (sitting) {
    parts.push(P(box(-0.07 * s, -0.12 * s, 0.1 * s, 0.1 * s), 0, 0.12 * s, dk));
    parts.push(P(rr(0, -0.12 * s, 0.3 * s, 0.3 * s, 0.1 * s), 0.02, 0.32 * s, c));
    for (const sx of [-1, 1]) parts.push(P(box(sx * 0.09 * s, 0.14 * s, 0.07 * s, 0.07 * s), 0, 0.42 * s, dk), P(box(sx * 0.09 * s, 0.16 * s, 0.08 * s, 0.1 * s), 0, 0.05 * s, spec.variant === 2 ? '#f3ede2' : dk, { top: 'b' }));
    parts.push(P(rr(0, 0.02 * s, 0.26 * s, 0.4 * s, 0.1 * s), 0.2 * s, 0.56 * s, c, { tp: 0.9 }));
    parts.push(P(rr(0, 0.2 * s, 0.22 * s, 0.22 * s, 0.08 * s), 0.5 * s, 0.74 * s, c));
    parts.push(P(box(0, 0.33 * s, 0.1 * s, 0.12 * s), 0.52 * s, 0.62 * s, pale), P(box(0, 0.4 * s, 0.05 * s, 0.03 * s), 0.58 * s, 0.62 * s, INK, { top: 'b' }));
    parts.push(...eyes(0.27 * s, 0.62 * s));
    for (const sx of [-1, 1]) parts.push(P(box(sx * 0.1 * s, 0.17 * s, 0.06 * s, 0.1 * s), 0.64 * s, 0.82 * s, dk, { tp: 0.8 }));
    parts.push(P(box(0, -0.3 * s, 0.05 * s, 0.14 * s), 0.02, 0.07 * s, dk, { top: 'b' }));
    return parts;
  }
  if (lying) {
    parts.push(P(rr(0, -0.02 * s, 0.34 * s, 0.6 * s, 0.14 * s), 0, 0.2 * s, c));
    parts.push(P(rr(0.05 * s, -0.12 * s, 0.14 * s, 0.3 * s, 0.05 * s), 0.18 * s, 0.22 * s, dk, { top: 'b' }));
    parts.push(P(rr(0, 0.36 * s, 0.2 * s, 0.22 * s, 0.08 * s), 0.02 * s, 0.22 * s, c), P(box(0, 0.47 * s, 0.1 * s, 0.1 * s), 0.02, 0.12 * s, pale));
    parts.push(...eyes(0.4 * s, 0.17 * s));
    for (const sx of [-1, 1]) parts.push(P(box(sx * 0.12 * s, 0.34 * s, 0.07 * s, 0.1 * s), 0.12 * s, 0.26 * s, dk));
    parts.push(P(box(0.12 * s, -0.36 * s, 0.05 * s, 0.2 * s), 0.02, 0.07 * s, dk, { top: 'b' }));
    return parts;
  }
  const bob = pose === 'run' ? Math.abs(Math.sin(t * Math.PI * 2)) * 0.03 * s : 0;
  parts.push(...legs(o, t, pose));
  parts.push(P(rr(0, 0, 0.3 * s, 0.62 * s, 0.12 * s), 0.26 * s + bob, 0.5 * s + bob, c));
  if (spec.variant === 1) parts.push(P(rr(0, -0.02 * s, 0.21 * s, 0.34 * s, 0.08 * s), 0.5 * s + bob, 0.525 * s + bob, dk, { top: 'b' }));
  if (spec.variant === 2) parts.push(P(rr(0, 0.2 * s, 0.22 * s, 0.2 * s, 0.08 * s), 0.27 * s + bob, 0.49 * s + bob, '#f3ede2'));
  if (spec.variant === 3) for (const [x, z] of [[-0.06, 0.05], [0.07, -0.12], [-0.04, -0.2]]) parts.push(P(box(x * s, z * s, 0.07 * s, 0.07 * s), 0.5 * s + bob, 0.52 * s + bob, dk, { top: 'b' }));
  const beat=Math.sin(t*Math.PI*2);
  const dip=pose==='feed'?-.31+.08*beat:pose==='pet'?.07+.05*beat:pose==='sniff'?-.12:0;
  const hy = (0.42+dip)*s+bob, hz=(pose==='pet'?.4+.04*beat:.45)*s;
  parts.push(P(rr(0, hz, 0.2 * s, 0.22 * s, 0.08 * s), hy, hy + 0.24 * s, c));
  parts.push(P(box(0, hz + 0.12 * s, 0.1 * s, 0.12 * s), hy + 0.02 * s, hy + 0.12 * s, pale), P(box(0, hz + 0.19 * s, 0.05 * s, 0.03 * s), hy + 0.08 * s, hy + 0.12 * s, INK, { top: 'b' }));
  parts.push(...eyes(hz + 0.08 * s, hy + 0.14 * s));
  for (const sx of [-1, 1]) parts.push(P(box(sx * 0.1 * s, hz - 0.02 * s, 0.06 * s, 0.1 * s), hy + 0.2 * s, hy + 0.36 * s, dk, { tp: 0.8 }));
  if(pose==='pet'||pose==='feed'){
    for(let i=0;i<5;i++)parts.push(P(box(beat*i*.043*s,(-.28-i*.046)*s,.07*s,.08*s),(.38+i*.044)*s,(.46+i*.044)*s,pale));
  }else{
    const wag=pose==='idle'?beat:Math.sin(t*Math.PI*4);
    parts.push(P(box(wag*.04*s,-.37*s,.05*s,.2*s),.46*s+bob,.58*s+bob,dk,{top:'b'}));
  }
  void earY;
  return parts;
}

export function catParts(spec, pose, t) {
  const s = spec.size || 1, c = spec.coat, pale = spec.pale || shade(c, 0.4), dk = spec.dark || shade(c, -0.3);
  const o = { s, legX: 0.06 * s, legZ: 0.13 * s, legW: 0.06 * s, legH: 0.2 * s, stride: 0.05 * s, lift: 0.04 * s, coatDk: dk, paw: spec.variant === 'tux' ? '#f3ede2' : dk };
  const eyes = (z, y) => [-1, 1].map((sx) => P(box(sx * 0.04 * s, z, 0.03 * s, 0.025 * s), y, y + 0.03 * s, spec.eye || '#9ad04a', { top: 'b' }));
  const stripes = (y, z0, len) => { const r = []; if (spec.variant === 'tabby') for (let i = 0; i < 4; i++) r.push(P(box(0, z0 + i * (len / 4) * s, 0.2 * s, 0.025 * s), y, y + 0.012, dk, { top: 'b' })); return r; };
  const earsAt = (z, y) => [-1, 1].map((sx) => P(box(sx * 0.065 * s, z, 0.055 * s, 0.05 * s), y, y + 0.1 * s, dk, { tp: 0.5 }));
  if (pose === 'sleep') {                                              // curled up, head tucked
    const parts = [P(ell(0, 0, 0.17 * s, 0.2 * s, 18), 0, 0.15 * s, c, { tp: 0.85 })];
    parts.push(P(ell(0.05 * s, 0.1 * s, 0.08 * s, 0.08 * s, 10), 0.08 * s, 0.2 * s, c));
    parts.push(P(box(-0.07 * s, 0.14 * s, 0.05 * s, 0.05 * s), 0.18 * s, 0.26 * s, dk, { tp: 0.5 }), P(box(0.12 * s, 0.14 * s, 0.05 * s, 0.05 * s), 0.18 * s, 0.26 * s, dk, { tp: 0.5 }));
    for (let i = 0; i < 6; i++) { const a = 0.5 + i * 0.5; parts.push(P(box(Math.cos(a) * 0.16 * s, Math.sin(a) * 0.19 * s - 0.0, 0.06 * s, 0.06 * s), 0, 0.1 * s, dk, { top: 'b' })); }
    return parts;
  }
  if (pose === 'sit') {
    const parts = [P(rr(0, -0.1 * s, 0.2 * s, 0.24 * s, 0.09 * s), 0, 0.24 * s, c)];
    for (const sx of [-1, 1]) parts.push(P(box(sx * 0.06 * s, 0.1 * s, 0.05 * s, 0.05 * s), 0, 0.3 * s, dk), P(box(sx * 0.06 * s, 0.11 * s, 0.06 * s, 0.07 * s), 0, 0.04 * s, spec.variant === 'tux' ? '#f3ede2' : dk, { top: 'b' }));
    parts.push(P(rr(0, 0.02 * s, 0.18 * s, 0.26 * s, 0.07 * s), 0.12 * s, 0.36 * s, c, { tp: 0.9 }), ...stripes(0.36 * s, -0.04, 0.2));
    parts.push(P(rr(0, 0.1 * s, 0.17 * s, 0.16 * s, 0.06 * s), 0.34 * s, 0.52 * s, c));
    parts.push(P(box(0, 0.19 * s, 0.07 * s, 0.05 * s), 0.38 * s, 0.44 * s, pale), ...eyes(0.17 * s, 0.46 * s), ...earsAt(0.08 * s, 0.5 * s));
    parts.push(P(box(0, -0.26 * s, 0.05 * s, 0.22 * s), 0, 0.06 * s, dk, { top: 'b' }));
    return parts;
  }
  const bob = pose === 'run' ? Math.abs(Math.sin(t * Math.PI * 2)) * 0.03 * s : 0;
  const parts = [...legs(o, t, pose)];
  parts.push(P(rr(0, 0, 0.2 * s, 0.44 * s, 0.09 * s), 0.18 * s + bob, 0.36 * s + bob, c), ...stripes(0.36 * s + bob, -0.15, 0.3));
  if (spec.variant === 'tux') parts.push(P(rr(0, 0.15 * s, 0.14 * s, 0.14 * s, 0.05 * s), 0.19 * s + bob, 0.35 * s + bob, '#f3ede2'));
  const beat=Math.sin(t*Math.PI*2);
  const hy=(pose==='feed'?.065+.045*beat:pose==='pet'?.34+.05*beat:.28)*s+bob;
  parts.push(P(rr(0, 0.32 * s, 0.17 * s, 0.16 * s, 0.06 * s), hy, hy + 0.18 * s, c), P(box(0, 0.4 * s, 0.07 * s, 0.05 * s), hy + 0.04 * s, hy + 0.1 * s, pale), ...eyes(0.37 * s, hy + 0.12 * s), ...earsAt(0.28 * s, hy + 0.15 * s));
  if(pose==='pet'||pose==='feed'){
    for(let i=0;i<6;i++)parts.push(P(box(beat*i*i*.006*s,-.23*s,.058*s,.075*s),(.22+i*.058)*s,(.30+i*.058)*s,i===5?pale:dk,{top:'b'}));
    return parts;
  }
  const sw = beat * 0.03 * s;
  parts.push(P(box(sw, -0.3 * s, 0.045 * s, 0.22 * s), 0.3 * s + bob, 0.38 * s + bob, dk, { top: 'b' }), P(box(sw * 1.5, -0.42 * s, 0.045 * s, 0.1 * s), 0.34 * s + bob, 0.44 * s + bob, dk, { top: 'b' }));
  return parts;
}
