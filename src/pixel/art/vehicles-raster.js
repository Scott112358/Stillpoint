// vehicles-raster.js: a tiny oblique-projection rasteriser that turns box/prism part lists into pixel sprites.
// It is how every vehicle, boat and plane is painted, so all of them share one hand, one light and one projection.
//
// Projection matches NOTES-pixel.md: screen = (wx*PPM, wz*PPM - y*PPM*VSCALE); sun from the upper left.
// Model space (metres): +z forward, +x = the vehicle's left, y up, origin = ground centre.
// A part is { p:[[x,z]...] convex footprint, y0, y1, c:'#hex', tp?:taper(0..1), top?:'hi'|'b'|'sh', wheel?:true,
//             glow?:'#hex' (night mask only), emit?:true (glow colour also used in the daylight sprite) }.
// heading a: 0 = north (screen up), pi/2 = east, clockwise. The sheet is { dirs, phases, frames[phase*dirs+dir] }.
import { PPM, VSCALE } from './palette.js';
import { Px, C, ramp, outline, packSheet } from './people-px.js';

const VS = PPM * VSCALE;
export const rr = (cx, cz, w, l, r = 0.2, n = 2) => {          // rounded-rect footprint, counter-clockwise-ish, convex
  const pts = [], hw = w / 2, hl = l / 2;
  r = Math.min(r, hw, hl);
  const corner = (ox, oz, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * (i / n); pts.push([cx + ox + Math.cos(a) * r, cz + oz + Math.sin(a) * r]); } };
  corner(hw - r, hl - r, 0); corner(-hw + r, hl - r, Math.PI / 2); corner(-hw + r, -hl + r, Math.PI); corner(hw - r, -hl + r, Math.PI * 1.5);
  return pts;
};
export const ell = (cx, cz, rx, rz, n = 20) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });
export const box = (cx, cz, w, l) => [[cx + w / 2, cz + l / 2], [cx - w / 2, cz + l / 2], [cx - w / 2, cz - l / 2], [cx + w / 2, cz - l / 2]];
export const hull = (L, W, bow = 0.34) => [[0, L / 2], [W * 0.3, L * (0.5 - bow * 0.5)], [W / 2, L * 0.12], [W / 2, -L * 0.34], [W * 0.38, -L / 2], [-W * 0.38, -L / 2], [-W / 2, -L * 0.34], [-W / 2, L * 0.12], [-W * 0.3, L * (0.5 - bow * 0.5)]];

// local -> world offset for heading a
function xf(a) { const s = Math.sin(a), c = Math.cos(a); return (x, z) => [z * s - x * c, -z * c - x * s]; }

function inConvex(poly, px, py) {                                // poly in screen space, either winding
  let pos = 0, neg = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], cr = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    if (cr > 0) pos++; else if (cr < 0) neg++;
    if (pos && neg) return false;
  }
  return true;
}

// Render one frame. parts = array of part specs. opts.gx/gy = ground anchor in the frame.
export function renderFrame(parts, a, fw, fh, ax, ay) {
  const px = new Px(fw, fh), glow = new Px(fw, fh), ids = new Int32Array(fw * fh), info = [null];
  const T = xf(a);
  const wcent = (pt) => { let sx = 0, sz = 0; for (const q of pt.p) { sx += q[0]; sz += q[1]; } const w = T(sx / pt.p.length, sz / pt.p.length); return w[1]; };
  const order = [], pre = [];
  for (const pt of parts) (pt.wheel && wcent(pt) < 0 ? pre : order).push(pt);
  const list = pre.concat(order);
  for (const pt of list) {
    const rp = ramp(pt.c), n = pt.p.length, tp = pt.tp == null ? 1 : pt.tp;
    let cx0 = 0, cz0 = 0; for (const q of pt.p) { cx0 += q[0]; cz0 += q[1]; } cx0 /= n; cz0 /= n;
    const bot = pt.p.map(([x, z]) => { const w = T(x, z); return [w[0], w[1]]; });
    const topLocal = pt.p.map(([x, z]) => [cx0 + (x - cx0) * tp, cz0 + (z - cz0) * tp]);
    const top = topLocal.map(([x, z]) => { const w = T(x, z); return [w[0], w[1]]; });
    const S = (w, y) => [ax + w[0] * PPM, ay + w[1] * PPM - y * VS];
    // signed area to know the winding in world space
    let ar = 0; for (let i = 0; i < n; i++) { const p0 = bot[i], p1 = bot[(i + 1) % n]; ar += p0[0] * p1[1] - p1[0] * p0[1]; }
    const sgn = ar > 0 ? 1 : -1, slope = (1 - tp) * 2.2;
    const fill = (poly, tone, kind) => {
      const id = info.length; info.push({ rp, kind, hex: pt.c });
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of poly) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const col = tone, gl = pt.glow ? C(pt.glow) : 0;
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(fh - 1, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(fw - 1, Math.ceil(x1)); x++) {
        if (!inConvex(poly, x + 0.5, y + 0.5)) continue;
        px.d[y * fw + x] = pt.emit && gl ? gl : col; ids[y * fw + x] = id; glow.d[y * fw + x] = gl;
        if (!gl) glow.d[y * fw + x] = 0;
      }
    };
    // side faces first (they sit below the top face on screen), nearest edges last handled by list order
    const sides = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, b0 = bot[i], b1 = bot[j], t0 = top[i], t1 = top[j];
      const ex = b1[0] - b0[0], ez = b1[1] - b0[1], len = Math.hypot(ex, ez) || 1;
      const nx = (ez / len) * sgn, nz = (-ex / len) * sgn;      // outward horizontal normal
      const ny = slope;
      if (ny + 0.75 * nz <= 0.02) continue;                    // faces away from the camera
      const d = -0.4 * nx - 0.45 * nz + 0.5 * ny * 0.4;
      sides.push({ poly: [S(b0, pt.y0), S(b1, pt.y0), S(t1, pt.y1), S(t0, pt.y1)], d, nz });
    }
    sides.sort((p, q) => p.nz - q.nz);
    for (const s of sides) fill(s.poly, s.d > 0.05 ? rp.b : s.d > -0.5 ? rp.sh : rp.sh2, 'side');
    const topC = pt.top === 'b' ? rp.b : pt.top === 'sh' ? rp.sh : rp.hi;
    fill(top.map((w) => S(w, pt.y1)), topC, 'top');
  }
  // rim light along the north edge of every top face, and ambient shade beneath overhangs
  const out = px.d.slice();
  for (let y = 1; y < fh; y++) for (let x = 0; x < fw; x++) {
    const id = ids[y * fw + x]; if (!id) continue; const inf = info[id];
    if (inf.kind === 'top' && ids[(y - 1) * fw + x] !== id && !(glow.d[y * fw + x])) out[y * fw + x] = inf.rp.hi2;
  }
  px.d.set(out);
  outline(px, 0.6);
  return { px, glow };
}

// frame size and ground anchor shared by every heading of a model
export function sheetGeom(model) {
  const Rm = Math.hypot(model.len / 2, model.wid / 2) * PPM + 3, Hpx = Math.ceil(model.h * VS) + 3;
  const fw = Math.ceil(model.sq ? Rm * 2 : Rm * 2), fh = Math.ceil(Rm * 2 + Hpx);
  return { fw, fh, ax: Math.ceil(fw / 2), ay: Math.ceil(Rm + Hpx) };
}
// Build a whole sheet. model = { parts:(phase)=>[...], len, wid, h, phases? }
export function renderSheet(model, { dirs = 16, cols = 4 } = {}) {
  const phases = model.phases || 1;
  const { fw, fh, ax, ay } = sheetGeom(model);
  const list = [], gl = [];
  for (let ph = 0; ph < phases; ph++) {
    const parts = model.parts(ph);
    for (let d = 0; d < dirs; d++) { const f = renderFrame(parts, (d / dirs) * Math.PI * 2 + (model.angles ? 0 : 0), fw, fh, ax, ay); list.push(f.px); gl.push(f.glow); }
  }
  const sp = packSheet(list, fw, fh, cols), sg = packSheet(gl, fw, fh, cols);
  return { canvas: sp.px.toCanvas(), glow: sg.px.toCanvas(), w: sp.px.w, h: sp.px.h, fw, fh, ax, ay, frames: sp.frames, dirs, phases,
    len: model.len, wid: model.wid, flipX: false };
}
// One heading of a sheet (perf: the engine paints vehicle headings as they are first shown, ~1/16 of a sheet):
// frames = the phases at heading d, pixel-identical to frames phase*dirs + d of renderSheet(model, { dirs }).
export function renderHeading(model, d, dirs, partsCache = []) {
  const phases = model.phases || 1, { fw, fh, ax, ay } = sheetGeom(model), list = [], gl = [];
  for (let ph = 0; ph < phases; ph++) { const parts = partsCache[ph] || (partsCache[ph] = model.parts(ph)); const f = renderFrame(parts, (d / dirs) * Math.PI * 2 + (model.angles ? 0 : 0), fw, fh, ax, ay); list.push(f.px); gl.push(f.glow); }
  const sp = packSheet(list, fw, fh, phases), sg = packSheet(gl, fw, fh, phases);
  return { canvas: sp.px.toCanvas(), glow: sg.px.toCanvas(), w: sp.px.w, h: sp.px.h, fw, fh, ax, ay, frames: sp.frames, dirs, phases, dir: d,
    len: model.len, wid: model.wid, flipX: false };
}
// frame index for a heading (radians, 0 = north, clockwise) and flash phase
export function vehicleFrame(sheet, angle, phase = 0) {
  const TAU = Math.PI * 2, a = ((angle % TAU) + TAU) % TAU;
  return (phase % sheet.phases) * sheet.dirs + (Math.round((a / TAU) * sheet.dirs) % sheet.dirs);
}
export function headingOf(dx, dz) { return Math.atan2(dx, -dz); }
