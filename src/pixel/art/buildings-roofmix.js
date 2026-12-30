// buildings-roofmix.js — composite roofs seen from above, the way British towns read from the air.
//
// paintRange(B, o) -> { ridgeY, chimneys }
//   Front range + rear outriggers. The front range (ridge parallel to the street) covers o.frac of the depth
//   on the entrance side (o.front 's' | 'n'); the rear strip holds outriggers (narrow gableNS back wings),
//   flat back extensions and open yards. With a south front the rear pieces sit lower (o.drop metres) so
//   the neighbour behind shows through the yards. o.units ([{a, b} px, col?, mat?]) re-roofs each terrace
//   house in its own slate / tile (party lines and value steps between neighbours) and pairs outriggers
//   across party walls. o: { front, frac, mat, col, rise (px), seed, wall, chimneys [{fx, pots, col}],
//   units?, rear? [{a, b (m from the west edge), kind 'out'|'flat'|'yard', drop (m), mat, col}], dormers }
//   B as for paintRoof, plus yG, Dpx, Wpx, eaves (paintBuilding's context).
// paintSaw(B, o) -> { ridgeY, chimneys }   north-light saw-tooth shed roof: o.col (sheet colour), seed
// rearPlan(R, Wm, front, units?) -> rear pieces (see paintRange) for a footprint Wm metres wide
// roofColour(R, mat, tone) -> hex     slate / tile / felt colour; tone 0 = darker, cooler; 1 = lighter, warmer
// SLATES, TILES, FELTS                  the variant lists
import { rng } from './palette.js';
import { K } from './buildings-kit.js';
import { paintRoof, chimney } from './buildings-roof.js';

export const SLATES = [['#4a5466', '#4f5a6e', '#56606a', '#5e5566', '#525a5f'], ['#6b7280', '#686175', '#5f6b62', '#66707e', '#717a84']];
export const TILES = [['#94462f', '#9c4a35', '#7d5446', '#8a4f3c'], ['#b8613f', '#c06a45', '#c97a4f', '#b3704f', '#cf8456']];
export const FELTS = [['#a8977e', '#9f927e', '#a39889'], ['#b5a68c', '#c2b49b', '#c9bca3', '#bfae8f']];
export function roofColour(R, mat, tone = 1) {
  const L = mat === 'tile' ? TILES : mat === 'felt' || mat === 'gravel' ? FELTS : SLATES; return R.pick(L[tone ? 1 : 0]);
}
// footprint-fit projection (buildings-fit.js): plan foreshortened by B.sz, heights through B.vy
const vy = (B, m) => (B.vy ? B.vy(m) : m * K);
const Y = (B, zm, em) => Math.round(B.yG - (B.Dpx / 16 - zm) * 16 * (B.sz ?? 1) - vy(B, em));
const sub = (B, a, b, z0, z1, em) => ({ ...B, x0: Math.round(B.x0 + a * 16), x1: Math.round(B.x0 + b * 16), top: Y(B, z0, em), yE: Y(B, z1, em) });

export function rearPlan(R, Wm, front, units) {
  const out = []; const low = front !== 'n'; const gap = () => (low ? (R() < 0.75 ? 'yard' : 'flat') : 'flat');
  if (units && units.length) {
    units.forEach(([a, b], k) => {
      const m = (a + b) / 2; const right = !(k & 1); if (R() < 0.12) { out.push({ a, b, kind: gap() }); return; }
      out.push({ a: right ? m : a, b: right ? b : m, kind: 'out', drop: low ? 1.2 + R() * 1.2 : 0 });
      out.push({ a: right ? a : m, b: right ? m : b, kind: gap() });
    });
    return out;
  }
  // a single shop: one outrigger against a party wall, the rest a flat back extension or a yard
  const ow = Math.min(Wm - 1.5, Math.max(2.6, Wm * (0.45 + R() * 0.2))); const left = R() < 0.5;
  if (Wm < 4.5) return [{ a: 0, b: Wm, kind: 'out', drop: low ? 1 + R() * 1.5 : 0 }];
  out.push({ a: left ? 0 : Wm - ow, b: left ? ow : Wm, kind: 'out', drop: low ? 1 + R() * 1.5 : 0 });
  out.push({ a: left ? ow : 0, b: left ? Wm : Wm - ow, kind: R() < 0.55 ? 'flat' : gap() });
  return out;
}

export function paintRange(B, o) {
  const R = rng((o.seed || 1) * 7 + 3); const Wm = B.Wpx / 16, Dm = B.Dpx / 16, E = B.eaves; const front = o.front === 'n' ? 'n' : 's';
  const fd = Dm * (o.frac ?? 0.56); const [fz0, fz1] = front === 'n' ? [0, fd] : [Dm - fd, Dm]; const [rz0, rz1] = front === 'n' ? [fd, Dm] : [0, Dm - fd];
  const units = o.units || null; const unitsM = units && units.map((u) => [(u.a - B.x0) / 16, (u.b - B.x0) / 16]);
  const rear = (o.rear || rearPlan(R, Wm, front, unitsM)).slice().sort((p, q) => (q.drop || 0) - (p.drop || 0) || (p.kind === 'out') - (q.kind === 'out'));
  const out = []; let ridgeY = B.top;
  const paintRear = () => {
    for (const p of rear) {
      if (p.kind === 'yard' || p.b - p.a < 0.6) continue;
      const lowE = Math.max(2.6, E - (p.kind === 'flat' && front !== 'n' ? Math.max(p.drop || 0, E - 3.4) : p.drop || 0));
      const z0 = front === 'n' || p.kind !== 'out' ? rz0 : rz0 + (rz1 - rz0) * (p.short ?? 0.3); // outriggers stop short of the back wall: a yard behind
      const Bs = sub(B, p.a, p.b, z0, rz1, lowE);
      if (p.kind === 'out') {
        const rise = Math.round(vy(B, lowE + Math.min(2.2, (p.b - p.a) * 0.42)) - vy(B, lowE)); const mat = p.mat || o.mat;
        paintRoof(Bs, { kind: 'gableNS', mat, col: p.col || o.col, rise, over: 1, seed: (o.seed || 0) + p.a * 7, wall: o.wall });
      } else paintRoof(Bs, { kind: 'flat', mat: 'felt', felt: roofColour(R, 'felt', R() < 0.6 ? 1 : 0), seed: (o.seed || 0) + p.a * 13, vents: R() < 0.5 ? 1 : 0, skylights: p.b - p.a > 2.4 && R() < 0.6 ? 1 : 0, sparse: true, parapet: '#d8cfbe' });
    }
  };
  const paintFront = () => {
    const Bm = sub(B, 0, Wm, fz0, fz1, E); const rise = Math.round(Math.min(o.rise ?? 1e9, vy(B, E + Math.min(2.8, fd * 0.42)) - vy(B, E), (Bm.yE - Bm.top) * 0.45));
    const own = units && units.every((u) => u.col); // every house re-roofed: skip the shared roof (half the fill)
    if (!own) ridgeY = paintRoof(Bm, { kind: o.mainKind || 'gable', mat: o.mat, col: o.col, rise, over: 3, seed: o.seed, wall: o.wall, dormers: o.dormers }).ridgeY;
    if (units) units.forEach((u, k) => { if (!u.col) return; const e0 = own && k === 0 ? 3 : 0, e1 = own && k === units.length - 1 ? 3 : 0; ridgeY = paintRoof({ ...Bm, x0: u.a - e0, x1: u.b + e1 }, { kind: 'gable', mat: u.mat || o.mat, col: u.col, rise, over: 0, dormers: (u.b-u.a)>=330?3:(u.b-u.a)>=190?2:0, seed: (o.seed || 0) + u.a }).ridgeY; });
    for (const c of o.chimneys || []) chimney(B, B.x0 + c.fx * B.Wpx, ridgeY + 3, c, out);
  };
  if (front === 'n') { paintFront(); paintRear(); } else { paintRear(); paintFront(); }
  return { ridgeY, chimneys: out };
}

export function paintSaw(B, o) {
  const Wm = B.Wpx / 16, Dm = B.Dpx / 16, E = B.eaves; const n = Math.max(2, Math.round(Dm / 6)); const rise = Math.round(Math.min(vy(B, E + 1.6) - vy(B, E), (B.yE - B.top) / n * 0.45)); let ridgeY = B.top;
  const GL = ['#2d4a5e', '#3e6577', '#56848f', '#7fa9ad'];
  for (let k = 0; k < n; k++) {
    const Bs = sub(B, 0, Wm, (k * Dm) / n, ((k + 1) * Dm) / n, E); const info = paintRoof(Bs, { kind: 'gable', mat: 'lead', col: o.col, rise, over: 2, seed: (o.seed || 0) + k });
    if (k === 0) ridgeY = info.ridgeY;
    // the north slope of each tooth is glazed (north light): patent glazing bars over a sky reflection
    const y0 = Bs.top + 1, y1 = info.ridgeY - 1;
    for (let y = y0; y < y1; y++) for (let x = Bs.x0 - 1; x < Bs.x1 + 1; x++) { const t = (y - y0) / Math.max(1, y1 - y0); B.P.set(x, y, (x - Bs.x0) % 8 === 0 ? '#3a3f44' : GL[t < 0.3 ? 3 : t < 0.6 ? 2 : (x + y) % 11 < 2 ? 2 : 1]); }
  }
  return { ridgeY, chimneys: [] };
}
