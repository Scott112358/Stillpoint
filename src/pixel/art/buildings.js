import { villageName } from '../../core/village-name.js';
// buildings.js — procedural pixel-art buildings for the 2.5D view (PPM 16, VSCALE 0.75, light upper-left).
//
// paintBuilding(spec) -> sprite
//   spec: { id, type, w, d, h (metres; w along x, d along z), facing: 's'|'n'|'e'|'w' (side the entrance
//           faces), name?, seed?, storeys?, x?, z? (world centre, only used to place the door from
//           entrance), entrance? {x, z} (world), doors? [x metres from the west edge] (terrace rows),
//           style? { wall: 'brick'|'render'|'stone'|'glass'|'clad', col, roof, roofMat, awning, frame, ... } }
//   type: any layout type ('home','residence','cafe','shop','pub','bank','office','civic','police',
//         'hospital','station','school','church','fire','newsagent','takeaway', ...) plus block-fill
//         families 'terrace' | 'shop' | 'seashop' | 'hotel' | 'office' | 'industrial'. Named layout ids
//         (pub, cafe, townhall, ...) get their hand-designed look whatever the type says.
//   returns {
//     canvas, w, h,             sprite (binary alpha)
//     ax, ay,                   anchor px = south-edge centre of the footprint at ground level (y = 0). With
//                               spec.elev (m, e.g. 1.6 on the pier deck) the art sits elev·K px above it
//     glow: canvas|null,        night emissive mask, pixel-aligned (lit windows, signs, lamps)
//     roofRect: {x,y,w,h},      the roof plan in sprite px (foreshortened: see buildings-fit.js); its north edge
//                               is the footprint's north edge (+ the rise of a N–S gable / barrel end)
//     foot: {w, d},             footprint metres (use this, not roofRect, for world extents)
//     fit: {F, roof, sz, su}    façade px, roof plan px, plan scale, upper-storey height scale
//     topY,                     first opaque row (the sprite's north reach; ay − topY ≈ d·PPM when it fits)
//     facadeY,                  first row of the south façade (rows above are roof, chimneys, towers)
//     door: {x,y}|null,         visible front door (sprite px, on the ground line) when facing 's'
//     doors: [{x,y,w,h,back}],  every door drawn on the south façade (back: a rear door of a north-facing unit)
//     style: {fam,wall,col,awning,frame,portico,facing}  (entrances.js matches its canopy to the building)
//     chimneys: [{x,y}],        chimney-pot tops (emit landmarks.paintSmoke() puffs here)
//     anims: [{name, x, y, frames:[canvas], fps}],  idle animations to overlay (pub sign, flags)
//     clock: {x, y, r}|null,    where to draw landmarks.paintClock() (centre, radius px)
//     layers(): { roof, walls } canvases split at facadeY (lazy; for cutaways)
//   }
//   Sprite placement: draw at (x·PPM − ax, (z + d/2)·PPM − ay) where (x, z) is the footprint centre.
//
// specFromPlace(place) -> spec       maps a core/layout PLACES / RESIDENCES / world extraPlaces entry
// paintAllBuildings(specs) -> [sprite]   paints a list with caching (identical specs share one sprite)
// paintBuildingsAsync(specs, { sliceMs, onProgress }) -> Promise<[sprite]>   same, time-sliced across ticks
// Whole town (townSpecs, 321 buildings, ~35 Mpx): ~1.0 s in Node on a busy machine; landmarks ~0.35 s.
// Paint lazily by visibility or with paintBuildingsAsync if the load screen needs headroom.
// clearBuildingCache()
import { PPM, RAMP, rng, hashStr, shade } from './palette.js';
import { K, Pix, ramp } from './buildings-kit.js';
import { paintRoof } from './buildings-roof.js';
import { paintRange, paintSaw, roofColour } from './buildings-roofmix.js';
import { terraceFront, shopFront, hotelFront, officeFront, shedFront, rearWall, sideWall, roofSign, outriggerWall } from './buildings-types.js';
import { CIVIC, PRESETS } from './buildings-civic.js';
import { fitFrame } from './buildings-fit.js';
const firstRow = (P) => { const i = P.d.findIndex((v) => v !== 0); return i < 0 ? P.h : Math.floor(i / P.w); };
function cropTop(P, c) { if (!c) return P; const Q = new Pix(P.w, P.h - c); Q.d.set(P.d.subarray(c * P.w)); return Q; }
function reachCols(P, fitTop) { // per 16 px column, how many px the opaque art rises above fitTop (towers, spires)
  const n = Math.ceil(P.w / 16), out = new Array(n).fill(0);
  for (let y = 0; y < fitTop; y++) for (let x = 0; x < P.w; x++) if (P.d[y * P.w + x]) { const k = x >> 4; if (!out[k]) out[k] = fitTop - y; }
  return out;
}

const PAL = {
  brick: ['#8a4a36', '#7b3f2e', '#9a5a3f', '#a8794f', '#6e3a2c', '#b08a5e'],
  stucco: ['#efe6d2', '#f0d9cf', '#d9e4d2', '#bfd8d6', '#f3e4b0', '#f4f1ea', '#ddd4e6', '#c9dbe8', '#f2c9a8', '#e8eedd'],
  door: ['#b3322a', '#1f3a5f', '#2f5d46', '#e3b23c', '#2a7f86', '#1d1d1f', '#6b2d5c', '#4f8fbf', '#c2593b', '#8fa58a'],
  shop: ['#1f3a5f', '#2f5d46', '#7a2430', '#1d1d1f', '#c2593b', '#2a7f86', '#5b3a6b', '#e3b23c', '#3f7f8c', '#8f2f2f'],
  awning: ['#2f6d4f', '#b3322a', '#1f3a5f', '#c98a2b', '#2a7f86', '#6b2d5c'],
};
const PITCHED = { gable: 1, gableNS: 1, hip: 1, pyramid: 1, barrel: 1, range: 1 };

import { terracePlots } from '../../core/terrace.js';

// Terraced units across the footprint. doors: metres from the west edge (optional).
function terraceUnits(spec, R, Wpx, x0) {
  const units = [];
  const entrance=spec.entrance&&spec.x!=null?spec.entrance.x-(spec.x-spec.w/2):null;
  const doors=spec.doors?.length?spec.doors:entrance>.5&&entrance<spec.w-.5?[entrance]:[];
  for (const {left:a,right:b,door:dm} of terracePlots(0,spec.w,doors)) {
    const painted = R() < (spec.style?.painted ?? 0.62);
    units.push({ a: Math.round(x0 + a * PPM), b: Math.round(x0 + b * PPM), door: Math.round(x0 + dm * PPM), mat: painted ? 'render' : 'brick', col: painted ? R.pick(PAL.stucco) : R.pick(PAL.brick), doorCol: R.pick(PAL.door), seed: R() });
  }
  void Wpx; return units;
}

// Generic shop roof: mostly British front range + outrigger, some plain gables / hips, a few rich flat roofs.
// tone (0/1, alternated along a row by townSpecs) steers darker-cool vs lighter-warm so neighbours differ.
function shopRoof(R, spec, facing, tone) {
  const q = R(); const mat = R.chance(tone ? 0.45 : 0.1) ? 'tile' : 'slate'; const col = roofColour(R, mat, tone);
  const ch = [{ fx: R.chance(0.5) ? 0.05 : 0.95, fz: 0.5, pots: 2 + R.int(0, 2), col: R.pick(['#8a4a36', '#9a5a3f', '#b08a5e', '#d8cfbe']) }];
  if (q < 0.15) return { kind: 'flat', mat: R.chance(0.35) ? 'gravel' : 'felt', felt: roofColour(R, 'felt', tone), vents: 1 + R.int(0, 2), skylights: R.int(1, 2), ac: R.chance(0.4) ? 1 : 0, terrace: R.chance(0.45), seed: R.int(1, 9999), chimneys: [{ ...ch[0], fz: 0.2 }] };
  if (q < 0.8 && spec.d >= 8) return { kind: 'range', front: facing, frac: 0.5 + R() * 0.12, mat, col, riseM: Math.min(2.8, spec.d * 0.56 * 0.42), chimneys: ch, dormers: R.chance(0.2) ? 1 : 0 };
  return { kind: R.chance(0.6) ? 'gable' : 'hip', mat, col, riseM: Math.min(3.2, spec.d * 0.28), chimneys: ch };
}

function resolve(spec) {
  const id = spec.id || '', type = spec.type || 'shop'; const seed = (spec.seed ?? hashStr(id || type + spec.w + spec.d)) >>> 0;
  const R = rng(seed); const facing = String(spec.facing || 's')[0].toLowerCase(); const tone = spec.tone ?? ((seed >>> 3) & 1);
  const S = { id, type, facing, development: spec.development, seed, seedN: seed % 997, name: spec.name, sign: spec.sign ?? spec.name ?? null, litFrac: 0.45 };
  const pre = PRESETS[id] || (['pavilion', 'terminal', 'hangar', 'ctower', 'harbour', 'beachhut', 'shelter', 'kiosk', 'lighthouse'].includes(type) ? PRESETS[type] : null);
  let fam = pre ? null : type;
  if (pre) Object.assign(S, pre(spec, R));
  else if (['home', 'residence', 'terrace', 'house'].includes(type)) fam = 'terrace';
  else if (['office', 'bank'].includes(type)) fam = 'office';
  else if (['industrial', 'shed', 'warehouse'].includes(type)) fam = 'shed';
  else if (type === 'hotel') fam = 'hotel';
  if (fam === 'terrace') Object.assign(S, { fam: 'terrace', kind: 'house', storeys: spec.storeys ?? Math.max(2, Math.round((spec.h - 2.6) / 3.2)), roof: (() => { const mat = R.chance(tone ? 0.3 : 0.12) ? 'tile' : 'slate'; return { kind: 'range', front: facing, frac: 0.6, mat, col: roofColour(R, mat, tone), riseM: Math.min(2.6, spec.d * 0.6 * 0.42) }; })(), wall: 'brick', col: R.pick(PAL.brick) });
  else if (fam === 'office') { const wall = spec.style?.wall || R.pick(['stone', 'brick', 'modern', 'glass']); Object.assign(S, { fam: 'office', wall, col: wall === 'glass' ? R.pick(['#9fb3bf', '#8ca0aa', '#b8c2c4']) : wall === 'stone' ? R.pick(['#d9cfbd', '#cfc3ad', '#e2dacb']) : wall === 'modern' ? R.pick(['#d8d4cc', '#c4c8c8', '#e6e0d4']) : R.pick(PAL.brick), sign: S.sign, roof: { kind: 'flat', mat: R.chance(0.5) ? 'gravel' : 'felt', felt: roofColour(R, 'felt', tone), ac: 1 + R.int(0, 2), vents: 2, tank: R.chance(0.7), terrace: R.chance(0.22), seed: R.int(1, 9999) }, litFrac: 0.35 }); if (wall === 'modern') S.wall = 'render'; }
  else if (fam === 'shed') Object.assign(S, { fam: 'shed', wall: 'clad', col: R.pick(['#7f8c8a', '#8a7f72', '#6f7f8f', '#9a8f7a']), roof: (() => { const q = R(); const col = R.pick(['#6f8a7a', '#8a5a48', '#5f7590', '#8d9396', '#7a8a6a']); return q < 0.5 ? { kind: 'saw', col } : q < 0.78 ? { kind: 'barrel', mat: 'lead', metal: true, riseM: 2.4 } : { kind: 'flat', mat: 'lead', col, sparse: true, lightRows: 3, vents: 2 }; })(), litFrac: 0.15 });
  else if (type === 'outrigger') { const mat = R.chance(tone ? 0.3 : 0.12) ? 'tile' : 'slate'; Object.assign(S, { fam: 'outrigger', facing: 's', sign: null, wall: 'brick', col: R.pick(PAL.brick), roof: { kind: 'gableNS', mat, col: roofColour(R, mat, tone), riseM: Math.min(1.6, spec.w * 0.35) }, litFrac: 0.35 }); }
  else if (fam === 'hotel') Object.assign(S, { fam: 'hotel', wall: 'render', col: R.pick(PAL.stucco), roof: (() => { const q = R(), mat = R.chance(0.25) ? 'tile' : 'slate', col = roofColour(R, mat, tone), ch = [{ fx: 0.08, fz: 0.5, pots: 3, col: '#8a4a36' }, { fx: 0.92, fz: 0.5, pots: 3, col: '#8a4a36' }]; return q < 0.45 ? { kind: 'hip', mat, col, riseM: Math.min(3.4, spec.d * 0.24), dormers: Math.max(1, Math.round(spec.w / 5)), chimneys: ch } : q < 0.75 ? { kind: 'range', front: facing, frac: 0.62, mat, col, riseM: Math.min(3, spec.d * 0.62 * 0.42), dormers: Math.max(1, Math.round(spec.w / 5)), chimneys: ch } : { kind: 'flat', mat: 'felt', felt: roofColour(R, 'felt', 1), terrace: true, vents: 2, seed: R.int(1, 9999), chimneys: [ch[0]] }; })(), shutters: R.chance(0.3) ? R.pick(['#3f8f94', '#4d6890', '#6b7f66']) : null, litFrac: 0.55 });
  else if (!S.fam) { // generic shop unit (block fill) / seaside shop / unknown commercial type
    const sea = type === 'seashop'; const painted = R.chance(sea ? 0.8 : 0.45);
    Object.assign(S, { fam: 'shop', wall: painted ? 'render' : 'brick', col: painted ? R.pick(PAL.stucco) : R.pick(PAL.brick), frame: R.pick(PAL.shop), awning: R.chance(sea ? 0.75 : 0.5) ? R.pick(PAL.awning) : null, goods: R.pick(['shop', 'shop', 'books', 'news']), boxes: R.chance(0.5), g: 3.9, commercial: true,
      roof: shopRoof(R, spec, facing, tone) });
    S.bg = S.frame;
  }
  if (S.fam !== 'shop' && S.fam !== 'civic' && S.commercial == null) S.commercial = false;
  const st = spec.style || {};
  for (const k of ['wall', 'col', 'frame', 'awning', 'bg', 'fg', 'goods', 'trim', 'door']) if (st[k] !== undefined) S[k] = st[k];
  if (st.roof) S.roof = { ...S.roof, kind: st.roof }; if (st.roofMat) S.roof = { ...S.roof, mat: st.roofMat };
  if (S.roof.kind === 'range' && !S.roof.front) S.roof = { ...S.roof, front: facing };
  if ((facing === 'e' || facing === 'w') && (S.roof.kind === 'gable' || S.roof.kind === 'range')) S.roof = { ...S.roof, kind: 'gableNS', riseM: Math.min(3, spec.w * 0.3) };
  const pitched = !!PITCHED[S.roof.kind];
  S.riseM = pitched ? (S.roof.riseM ?? Math.min(3, Math.min(spec.w, spec.d) * 0.22)) : 0;
  S.eaves = spec.eaves ?? S.eaves ?? Math.max(3, pitched && S.roof.kind !== 'barrel' ? spec.h - S.riseM : spec.h);
  if (spec.storeys && S.fam === 'terrace') S.storeys = spec.storeys;
  return { S, R };
}

const TILEISH = (hex) => parseInt(hex.slice(1, 3), 16) > parseInt(hex.slice(5, 7), 16) + 30;
const CACHE = new Map();
export function clearBuildingCache() { CACHE.clear(); }

export function paintBuilding(spec) {
  const key = JSON.stringify([villageName(), spec.id, spec.type, spec.w, spec.d, spec.h, spec.facing, spec.seed, spec.name, spec.sign, spec.storeys, spec.doors, spec.style, spec.tone, spec.entrance && spec.x != null ? [spec.entrance.x - spec.x, spec.entrance.z - spec.z] : 0]);
  const hit = CACHE.get(key); if (hit) return hit;
  const { S, R } = resolve(spec);
  const Wpx = Math.max(8, Math.round(spec.w * PPM)), Dpx = Math.max(8, Math.round(spec.d * PPM));
  // footprint fit (buildings-fit.js): façade + foreshortened roof fill exactly the footprint's Dpx rows
  // S.tower (lighthouse, control tower): a slender tower keeps the plain oblique projection and rises above its footprint
  const fr = S.tower ? { F: Math.round(S.eaves * K), vy: (m) => m * K, su: 1 } : fitFrame(Dpx, S.eaves, S.g ?? (S.fam === 'office' ? 4.2 : S.fam === 'shop' ? 3.9 : 0)); const eavesPx = fr.F, room = S.tower ? Dpx : Dpx - eavesPx;
  const rk = S.roof.kind, northRise = rk === 'gableNS' || rk === 'barrel';
  let risePx = Math.round(fr.vy(S.eaves + S.riseM) - fr.vy(S.eaves));
  if (northRise) risePx = Math.min(risePx, Math.round(room * 0.3)); else if (PITCHED[rk]) risePx = Math.min(risePx, Math.round(room * 0.42));
  const north = Math.min(Math.max(northRise ? risePx : 0, S.northPx || 0), Math.round(room * 0.3)), roofPx = Math.max(4, room - north); // northPx: a preset's own roof feature rising at the north edge
  const side = S.facing === 'e' || S.facing === 'w';
  const padL = side && S.facing === 'w' ? 52 : 12, padR = side && S.facing === 'e' ? 52 : 12;
  const chim = (S.roof.chimneys || []).length ? 34 : 6;
  // generous top room for composite painters (cropped to the first opaque row after painting); fitTop = the footprint's north edge
  const padTop = Math.max(12, S.extraTop || 0) + (S.fam === 'civic' || S.tower ? Math.round(S.eaves * K) : 0); void chim;
  const span = S.tower ? Dpx + eavesPx : Dpx, W = Wpx + padL + padR, H = padTop + span + (S.padB ?? 8);
  const P = new Pix(W, H), G = new Pix(W, H);
  const B = { P, G, R, x0: padL, x1: padL + Wpx, top: padTop + north, yE: padTop + north + roofPx, yG: padTop + span, eaves: S.eaves, Wpx, Dpx, sz: roofPx / Dpx, vy: fr.vy, su: fr.su, fitTop: S.tower ? undefined : padTop, shadow: shade(S.col || '#8a4a36', -0.55), out: { anims: [], chimneys: [], clock: null, door: null } };
  if (S.entrance !== false && spec.entrance && spec.x != null && S.facing === 's') S.doorPx = Math.round(B.x0 + (spec.entrance.x - (spec.x - spec.w / 2)) * PPM);
  if (S.fam === 'terrace' && !S.units) {
    // preset units: the unit holding the world entrance gets its door there (so the Enter prompt meets a drawn door)
    const dE = spec.entrance && spec.x != null && S.facing === 's' ? spec.entrance.x - (spec.x - spec.w / 2) : null;
    S.units = S.unitsM ? S.unitsM.map(([a, b, col, mat, doorCol, dm]) => ({ a: Math.round(B.x0 + a * PPM), b: Math.round(B.x0 + b * PPM), col, mat, doorCol, door: Math.round(B.x0 + (dE != null && dE > a && dE < b ? Math.min(b - 0.9, Math.max(a + 0.9, dE)) : dm) * PPM), seed: R() })) : terraceUnits(spec, R, Wpx, B.x0);
    if (S.roof.kind === 'range') { const mt = S.roof.mat, alt = [S.roof.col, roofColour(R, mt, 1), S.roof.col, roofColour(R, mt, 0)]; S.units.forEach((u, k) => { u.roofCol = R.chance(0.28) ? roofColour(R, R.chance(0.4) ? 'tile' : 'slate', k & 1) : alt[k % 4]; }); S.roof = { ...S.roof, units: S.units.map((u) => ({ a: u.a, b: u.b, col: u.roofCol, mat: TILEISH(u.roofCol) ? 'tile' : 'slate' })) }; }
    if (!S.roof.chimneys) S.roof = { ...S.roof, chimneys: S.units.map((u, i) => ({ fx: i ? (u.a - B.x0) / Wpx : .065, fz: 0.5, pots: 2 + (i % 2), col: u.mat === 'brick' ? u.col : '#8a4a36' })) };
  }
  const roofFn = S.roof.kind === 'range' ? paintRange : S.roof.kind === 'saw' ? paintSaw : paintRoof;
  const roofInfo = S.fam === 'civic' ? { ridgeY: B.top, chimneys: [] } : roofFn(B, { ...S.roof, rise: risePx, seed: S.seed, wall: S.col, over: S.roof.over ?? (S.roof.kind === 'flat' ? 0 : 3) });
  B.ridgeY = roofInfo.ridgeY;
  const fam = S.fam;
  if (fam === 'civic' && CIVIC[S.painter]) CIVIC[S.painter](B, S, spec);
  else if (fam === 'outrigger') outriggerWall(B, S);
  else if (S.facing === 'n') { rearWall(B, S); if (S.sign && S.commercial) roofSign(B, S); }
  else if (side) sideWall(B, S);
  else if (fam === 'terrace') terraceFront(B, S);
  else if (fam === 'hotel') hotelFront(B, S);
  else if (fam === 'office') officeFront(B, S);
  else if (fam === 'shed') shedFront(B, S);
  else B.out.door = shopFront(B, S)?.door || null;
  if (S.after) S.after(B, S, spec);
  // selective outline: a darker, cooler shade of whatever it borders
  const oc = new Map(); P.outline((v) => { let c = oc.get(v); if (c === undefined) { const hex = '#' + [v & 255, (v >> 8) & 255, (v >> 16) & 255].map((n) => n.toString(16).padStart(2, '0')).join(''); c = shade(hex, -0.62); oc.set(v, c); } return parseInt('ff' + c.slice(5, 7) + c.slice(3, 5) + c.slice(1, 3), 16) >>> 0; });
  // crop the unused top rows (every y below shifts up by c)
  const c = Math.max(0, Math.min(firstRow(P), firstRow(G), B.fitTop ?? H) - 1), Hc = H - c, Pc = cropTop(P, c), Gc = cropTop(G, c), yE = B.yE - c;
  const up = (p) => (p ? { ...p, y: p.y - c } : p), clocks = (B.out.clock ? [B.out.clock] : B.out.clocks || []).map(up);
  const res = {
    canvas: Pc.toCanvas(), w: W, h: Hc, ax: Math.round(padL + Wpx / 2), ay: B.yG - c + Math.round((spec.elev || 0) * K), elev: spec.elev || 0, beacon: up(B.out.beacon) || null, glow: Gc.any() ? Gc.toCanvas() : null,
    roofRect: { x: padL, y: B.top - c, w: Wpx, h: roofPx }, foot: { w: spec.w, d: spec.d }, fit: { F: eavesPx, roof: roofPx, sz: +(roofPx / Dpx).toFixed(3), su: +fr.su.toFixed(3), tower: !!S.tower }, topY: firstRow(Pc), facadeY: yE, door: up(B.out.door), chimneys: [...roofInfo.chimneys, ...B.out.chimneys].map(up),
    anims: B.out.anims.map((a) => ({ ...a, y: a.y - c, frames: a.frames.map((f) => (f.toCanvas ? f.toCanvas() : f)) })), clock: clocks[0] || null, clocks, id: spec.id, style: { fam, wall: S.wall, col: S.col, awning: S.awning || null, frame: S.bg || S.frame || null, portico: !!S.portico, facing: S.facing },
    curtains: (B.out.curtains || []).map(up),
    glazing: (B.out.glazing || []).map(up),
    // A single household may span several painted houses and their downpipes.
    joins: fam !== 'terrace' ? null : S.facing === 'n' ? S.units.flatMap(u => [u.b - 4, u.b])
      : S.facing === 's' ? S.units.slice(1).map(u => u.a) : null,
    doors: (B.out.doors || []).map(up), // every drawn door {x, y (ground line), w, h, back} (entrances.js audit + hint sizing)
    reach: reachCols(Pc, B.yG - Dpx - c), // per 16 px column: px the art rises above the footprint's north edge (towers)
    layers() { const r = new Pix(W, Hc), w2 = new Pix(W, Hc); r.d.set(Pc.d.subarray(0, yE * W)); w2.d.set(Pc.d.subarray(yE * W), yE * W); return { roof: r.toCanvas(), walls: w2.toCanvas() }; },
  };
  // The atlas owns the packed sprites. Retain only recent source canvases.
  if (CACHE.size >= 4) CACHE.delete(CACHE.keys().next().value);
  CACHE.set(key, res); return res;
}

export function paintAllBuildings(specs) { return specs.map((s) => paintBuilding(s)); }
// Time-sliced variant for load screens: paints ~sliceMs per tick, yields with setTimeout(0), calls
// onProgress(done, total) and resolves to the sprites in spec order.
export function paintBuildingsAsync(specs, { sliceMs = 12, onProgress } = {}) {
  const out = new Array(specs.length); let i = 0;
  return new Promise((resolve) => { const step = () => { const t0 = performance.now(); while (i < specs.length && performance.now() - t0 < sliceMs) { out[i] = paintBuilding(specs[i]); i++; } onProgress?.(i, specs.length); if (i < specs.length) setTimeout(step, 0); else resolve(out); }; step(); });
}

// core/layout place (PLACES, RESIDENCES, world.extraPlaces) -> spec
export function specFromPlace(p) {
  const f = p.facing || 0, sn = Math.sin(f), cs = Math.cos(f);
  const side = p.side ? p.side.toLowerCase() : Math.abs(cs) >= Math.abs(sn) ? (cs > 0 ? 's' : 'n') : sn > 0 ? 'e' : 'w';
  return { id: p.id, type: p.type, name: p.name, x: p.x, z: p.z, w: p.w, d: p.d, h: p.h || 9, facing: side, entrance: p.entrance, seed: hashStr(p.id || `${p.x},${p.z}`) };
}

export { RAMP, ramp };
