// animals.js: paintAnimal(kind, opts) -> sprite sheet for every creature in Merrowby.
//
// paintAnimal(kind, opts) -> { canvas, w, h, fw, fh, ax, ay, dirs:16, frames, anims, fps, flipX:false }
//   kind  'dog' | 'cat' | 'gull' | 'pigeon' | 'duck'
//   opts  dog:  { color:0xRRGGBB|'#hex', size:0.6..1.12 (pets.js size), variant:0 plain|1 saddle|2 pale chest+socks|3 spotted }
//         cat:  { color, size (Mr Miggles = 1.15), variant:'plain'|'tabby'|'tux', eye:'#hex' }
//         duck: { hen:bool }   (drake = green head, hen = brown mottled)
//         gull / pigeon: {}
//   Sheet: 16 columns = headings, column i faces angle i*22.5 degrees (0 = north/up, clockwise: 4 = east, 8 = south,
//   12 = west). Rows are frames. anims[name][dirIdx] = [frame indices]; dirIdx = animalDir(angleRad).
//   anims & fps by kind:
//     dog / cat : idle(1) walk(4) run(4) sit(1) lie(1: dog lying, cat curled asleep) ; cat: sleep == lie; dog: sniff(1)
//     gull      : idle(1) walk(4) peck(2) look(1) fly(4 wing-flap) perch(1 folded, on railings)
//     pigeon    : idle(1) walk(4) peck(2) look(1) fly(4) startle(1)
//     duck      : idle(1) walk(4) swim(1) dabble(2: head down) fly(4)
//   (ax, ay) = ground point under the animal; flyers are drawn at ground level: the engine lifts them by altitude and
//   adds the shadow. Painted with the same oblique rasteriser as the vehicles, so sun and projection match.
import { renderFrame } from './vehicles-raster.js';
import { Px, packSheet } from './people-px.js';
import { rr, box, ell } from './vehicles-raster.js';
import { PPM, VSCALE } from './palette.js';
import { dogParts, catParts } from './animals-ground.js';

const INK = '#1c1a1f';
const hexOf = (c, d) => (c == null ? d : typeof c === 'number' ? '#' + (c & 0xffffff).toString(16).padStart(6, '0') : c);
const P = (p, y0, y1, c, extra) => ({ p, y0, y1, c, top: 'hi', ...extra });
const TAU = Math.PI * 2;
export const animalDir = (a) => Math.round((((a % TAU) + TAU) % TAU) / TAU * 16) % 16;

function legs2(t, moving, y1, c, w, step, z0 = 0, x = 0.045) {
  return [-1, 1].map((sx, i) => { const ph = (t + i * 0.5) * TAU, dz = moving ? Math.sin(ph) * step : 0, up = moving ? Math.max(0, Math.cos(ph)) * 0.05 : 0; return P(box(sx * x, z0 + dz, w, w * 1.3), up, y1, c, { top: 'b' }); });
}
function wingSpan(t) { return [1, 0.72, 0.3, 0.72][Math.floor(t * 4) % 4]; }
function flyWings(c, tip, len, chord, span, lift) {            // swept wing pair with dark tips; flapping shortens span and lifts
  const out = [];
  for (const s of [-1, 1]) {
    const w = len * span, y = 0.3 + lift;
    out.push(P([[s * 0.05, 0.1], [s * w * 0.62, -0.02], [s * w * 0.62, -chord], [s * 0.05, -chord * 0.9]], y, y + 0.025, c));
    out.push(P([[s * w * 0.62, -0.02], [s * w, -0.1], [s * w, -chord - 0.04], [s * w * 0.62, -chord]], y, y + 0.025, tip, { top: 'b' }));
  }
  return out;
}

function gullParts(pose, t) {
  const W = '#f4f2ee', G = '#9aa3ad', TIP = '#2a2d33', Y = '#f2b632', O = '#e07f57';
  if (pose === 'fly') {
    const span = wingSpan(t), lift = (span - 0.7) * 0.18;
    return [P(ell(0, 0, 0.08, 0.26, 12), 0.26 + lift, 0.38 + lift, W), P(ell(0, 0.24, 0.055, 0.08, 8), 0.3 + lift, 0.4 + lift, W), P(box(0, 0.33, 0.03, 0.07), 0.33 + lift, 0.36 + lift, Y, { top: 'b' }), ...flyWings(G, TIP, 0.62, 0.2, span, lift), P(box(0, -0.28, 0.1, 0.12), 0.28 + lift, 0.3 + lift, W)];
  }
  const peck = pose === 'peck' ? (Math.floor(t * 2) % 2 ? 1 : 0.4) : 0, look = pose === 'look' ? 1 : 0, perch = pose === 'perch';
  const bob = pose === 'walk' ? (Math.floor(t * 4) % 2) * 0.015 : 0;
  const hy = 0.28 - peck * 0.1, hz = 0.2 + peck * 0.1;
  return [...(perch ? [] : legs2(t, pose === 'walk', 0.2, O, 0.025, 0.04)), P(ell(0, 0, 0.1, 0.22, 12), 0.18 + bob, 0.34 + bob, W),
    P(ell(0, -0.03, 0.09, 0.17, 10), 0.3 + bob, 0.36 + bob, G), P(box(0, -0.2, 0.07, 0.1), 0.2 + bob, 0.3 + bob, TIP, { tp: 0.8 }),
    P(ell(look * 0.02, hz, 0.06, 0.07, 8), hy, hy + 0.14, W), P(box(look * 0.02, hz + 0.09, 0.03, 0.07), hy + 0.04 - peck * 0.02, hy + 0.08 - peck * 0.02, Y, { top: 'b' }),
    P(box(0.03 * 0 + 0.035 + look * 0.02, hz + 0.02, 0.02, 0.02), hy + 0.09, hy + 0.12, INK, { top: 'b' }), P(box(-0.035 + look * 0.02, hz + 0.02, 0.02, 0.02), hy + 0.09, hy + 0.12, INK, { top: 'b' })];
}
function pigeonParts(pose, t) {
  const B = '#8e96a3', D = '#5d656f', NECK = '#5a8f86', PUR = '#8a5a9b';
  if (pose === 'fly' || pose === 'startle') {
    const span = pose === 'startle' ? 1 : wingSpan(t), lift = (span - 0.7) * 0.15;
    return [P(ell(0, 0, 0.06, 0.17, 10), 0.24 + lift, 0.34 + lift, B), P(ell(0, 0.16, 0.04, 0.05, 8), 0.28 + lift, 0.36 + lift, NECK), ...flyWings(B, D, 0.42, 0.15, span, lift), P(box(0, -0.2, 0.08, 0.1), 0.25 + lift, 0.27 + lift, D)];
  }
  const peck = pose === 'peck' ? (Math.floor(t * 2) % 2 ? 1 : 0.3) : 0, look = pose === 'look' ? 1 : 0, bob = pose === 'walk' ? (Math.floor(t * 4) % 2) * 0.012 : 0;
  const hy = 0.2 - peck * 0.08, hz = 0.14 + peck * 0.08;
  return [...legs2(t, pose === 'walk', 0.12, '#d6798a', 0.02, 0.03, 0, 0.035), P(ell(0, 0, 0.075, 0.16, 12), 0.1 + bob, 0.24 + bob, B),
    P(ell(0, -0.02, 0.07, 0.11, 10), 0.2 + bob, 0.25 + bob, D, { top: 'b' }), P(box(0, -0.15, 0.06, 0.08), 0.12 + bob, 0.2 + bob, '#f3f0ea', { tp: 0.8 }),
    P(ell(look * 0.015, 0.1, 0.05, 0.06, 8), 0.2 + bob - peck * 0.05, 0.28 + bob - peck * 0.05, NECK, { top: 'b' }), P(ell(look * 0.015, hz, 0.04, 0.045, 8), hy, hy + 0.09, B),
    P(box(look * 0.015, hz + 0.05, 0.02, 0.04), hy + 0.03, hy + 0.06, '#e7dcc6', { top: 'b' }), P(box(0.02 + look * 0.015, hz + 0.02, 0.015, 0.015), hy + 0.06, hy + 0.08, '#e85d4a', { top: 'b' }), P(box(-0.02 + look * 0.015, hz + 0.02, 0.015, 0.015), hy + 0.06, hy + 0.08, '#e85d4a', { top: 'b' }), P(box(0.05, 0.02, 0.02, 0.1), 0.2, 0.24, PUR, { top: 'b' })];
}
function duckParts(hen, pose, t) {
  const head = hen ? '#9b7653' : '#2f7a52', breast = hen ? '#a8825c' : '#7a4a3a', flank = hen ? '#8b6a46' : '#b8b5ae', tail = hen ? '#6b4f33' : '#2b2d32';
  if (pose === 'fly') { const span = wingSpan(t), lift = (span - 0.7) * 0.15; return [P(ell(0, 0, 0.07, 0.2, 10), 0.24 + lift, 0.36 + lift, flank), P(ell(0, 0.2, 0.045, 0.06, 8), 0.3 + lift, 0.38 + lift, head), P(box(0, 0.27, 0.04, 0.06), 0.32 + lift, 0.34 + lift, '#e6b43a', { top: 'b' }), ...flyWings(flank, tail, 0.5, 0.17, span, lift)]; }
  const swim = pose === 'swim' || pose === 'dabble', dab = pose === 'dabble' ? (Math.floor(t * 2) % 2 ? 1 : 0.2) : 0, y0 = swim ? 0.0 : 0.1, bob = pose === 'walk' ? (Math.floor(t * 4) % 2) * 0.012 : 0;
  const hy = y0 + 0.2 - dab * 0.12, hz = 0.22 + dab * 0.1;
  return [...(swim ? [] : legs2(t, pose === 'walk', 0.12, '#e08a3a', 0.025, 0.04, 0, 0.04)), P(ell(0, 0, 0.1, 0.22, 12), y0 + bob, y0 + 0.15 + bob, flank),
    P(ell(0, 0.1, 0.085, 0.13, 10), y0 + 0.02 + bob, y0 + 0.16 + bob, breast), P(ell(0, -0.2, 0.05, 0.08, 8), y0 + 0.06 + bob, y0 + 0.17 + bob, tail, { top: 'b' }),
    P(ell(0, 0.0, 0.065, 0.14, 10), y0 + 0.14 + bob, y0 + 0.19 + bob, hen ? '#7a5a3a' : '#aaa7a0', { top: 'b' }),
    P(ell(0, hz - 0.02, 0.05, 0.05, 8), y0 + 0.12 + bob, y0 + 0.2 + bob, head), ...(hen ? [] : [P(ell(0, 0.17, 0.065, 0.02, 8), y0 + 0.13, y0 + 0.16, '#f2f2ee', { top: 'b' })]),
    P(ell(0, hz, 0.055, 0.06, 8), hy, hy + 0.12, head), P(box(0, hz + 0.08, 0.05, 0.08), hy + 0.03, hy + 0.06, '#e6b43a', { top: 'b' }),
    P(box(0.03, hz + 0.02, 0.015, 0.015), hy + 0.08, hy + 0.11, INK, { top: 'b' }), P(box(-0.03, hz + 0.02, 0.015, 0.015), hy + 0.08, hy + 0.11, INK, { top: 'b' })];
}

const SPEC = {
  dog: { dims: { len: 1.0, wid: 0.6, h: 0.9 }, anims: { idle: [1], walk: [4], run: [4], sit: [1], lie: [1], sniff: [1] }, fps: { idle: 3, walk: 8, run: 12, sit: 1, lie: 1, sniff: 1 } },
  cat: { dims: { len: 0.9, wid: 0.5, h: 0.7 }, anims: { idle: [1], walk: [4], run: [4], sit: [1], lie: [1] }, fps: { idle: 2, walk: 8, run: 12, sit: 1, lie: 1 } },
  gull: { dims: { len: 0.7, wid: 1.4, h: 0.5 }, anims: { idle: [1], walk: [4], peck: [2], look: [1], fly: [4], perch: [1] }, fps: { idle: 1, walk: 8, peck: 4, look: 1, fly: 8, perch: 1 } },
  pigeon: { dims: { len: 0.5, wid: 1.0, h: 0.4 }, anims: { idle: [1], walk: [4], peck: [2], look: [1], fly: [4], startle: [1] }, fps: { idle: 1, walk: 10, peck: 6, look: 1, fly: 10, startle: 1 } },
  duck: { dims: { len: 0.6, wid: 1.0, h: 0.4 }, anims: { idle: [1], walk: [4], swim: [1], dabble: [2], fly: [4] }, fps: { idle: 1, walk: 8, swim: 1, dabble: 3, fly: 8 } },
};
const cache = new Map();
export function animalKinds() { return Object.keys(SPEC); }
export function clearAnimalCache() { cache.clear(); }

export function paintAnimal(kind, opts = {}) {
  const key = kind + JSON.stringify(opts); let s = cache.get(key); if (s) return s;
  const sp = SPEC[kind]; if (!sp) throw new Error('unknown animal ' + kind);
  const size = opts.size || 1, bk = kind === 'gull' || kind === 'pigeon' || kind === 'duck' ? 1.5 : 1;   // birds drawn 1.5x true size so they read
  const spec = { size, coat: hexOf(opts.color, kind === 'cat' ? '#8b8f96' : '#d8a85c'), variant: opts.variant ?? (kind === 'cat' ? 'plain' : 0), eye: opts.eye };
  const builder = (pose, t) => kind === 'dog' ? dogParts(spec, pose, t) : kind === 'cat' ? catParts(spec, pose === 'lie' ? 'sleep' : pose, t) : kind === 'gull' ? gullParts(pose, t) : kind === 'pigeon' ? pigeonParts(pose, t) : duckParts(!!opts.hen, pose, t);
  const d = sp.dims, sc = Math.max(1, size) * bk, R = Math.hypot((d.len * sc) / 2, (d.wid * sc) / 2) * PPM + 3, H = Math.ceil(d.h * sc * PPM * VSCALE) + 3;
  const fw = Math.ceil(R * 2), fh = Math.ceil(R * 2 + H), ax = Math.ceil(fw / 2), ay = Math.ceil(R + H);
  const rows = [], anims = {};
  // Only a pet the player actually touches needs these extra drawings.
  const sequence=opts.contact ? {feed:[4],pet:[4]} : sp.anims;
  for (const [name, [n]] of Object.entries(sequence)) {
    anims[name] = Array.from({ length: 16 }, () => []);
    for (let i = 0; i < n; i++) {
      const parts = builder(name, n === 1 ? 0 : i / n).map((p) => (bk === 1 ? p : { ...p, p: p.p.map(([x, z]) => [x * bk, z * bk]), y0: p.y0 * bk, y1: p.y1 * bk }));
      const row = [], glow = [];
      for (let dd = 0; dd < 16; dd++) { const f = renderFrame(parts, (dd / 16) * TAU, fw, fh, ax, ay); row.push(f.px); anims[name][dd].push(rows.length * 16 + dd); void glow; }
      rows.push(row);
    }
  }
  const sheet = packSheet(rows.flat(), fw, fh, 16);
  s = { canvas: sheet.px.toCanvas(), w: sheet.px.w, h: sheet.px.h, fw, fh, ax, ay, frames: sheet.frames, anims, fps: sp.fps, dirs: 16, flipX: false, kind };
  // The atlas owns the packed sprites. Retain only recent source canvases.
  if (cache.size >= 1) cache.delete(cache.keys().next().value);
  cache.set(key, s); return s;
}
export { Px, rr };
