// aircraft-raster.js: a tiny column-voxel renderer for hero vehicles (the airliner). Pure, deterministic.
//
// A model is a list of parts. Each part is a union of vertical spans over its footprint, so curved bodies (a
// fuselage tube, nacelles, an airfoil, a swept fin) render exactly in the oblique view at any heading, and every
// visible pixel knows the model point it came from. Colour is then chosen per pixel (deferred shading): the part's
// `shade(q)` gets the model point and a lighting helper, so the sun stays fixed at the upper left whatever the
// heading, and every colour comes from a stepped ramp (no gradients). Then occlusion lines (where a nearer surface
// overlaps a farther one) and the 1 px selective silhouette outline, as in the other sprites.
//
// Model space (metres): +x = starboard (right wing), +z = forward (nose), y up, origin = ground centre.
// part = { bb:[x0,x1,z0,z1,yTop], sym? (bb is the starboard half; mirrored to port too), span(x,z,out) -> bool (writes out[0]=y0, out[1]=y1), shade(q) -> packed colour, glow?(q) -> packed|0 }
//   q = { x, z, y, dTop (px below the column top; 0 = top face), a (heading), tone(nx,ny,nz) -> 0..4, hw (half
//         line width in metres for a 1 px line along model x or z at this heading), dither (checker 0|1) }
// lights = [{ k, x, y, z }] point lights: each frame records their pixel offset from the anchor and visibility.
// heading a: 0 = north (screen up), pi/2 = east, clockwise (same as vehicles-raster.js).
import { PPM, VSCALE } from './palette.js';
import { Px, darken } from './people-px.js';

const VS = PPM * VSCALE;                                                       // 12 px per metre of height
const L = (() => { const v = [-0.5, 0.8, -0.3], n = Math.hypot(...v); return v.map((c) => c / n); })(); // to the sun: up, north-west
const TH = [0.92, 0.55, -0.4, -0.75];                                          // n·L thresholds → tones 4,3,2,1 (else 0)
const KX = -(PPM / VS) * L[0] / L[1], KZ = -(PPM / VS) * L[2] / L[1];        // sun-map slide per px of height
const S2 = new Float64Array(2);                                                // span(x, z, out) writes [y0, y1] into out
const G = { n: 0, h0: null, h1: null, x: null, z: null };                      // reusable column grid
const B = { n: 0, sn: 0 };                                                           // reusable frame buffers

export function renderFrame(parts, lights, a) {
  const ca = Math.cos(a), sa = Math.sin(a);
  // model → world offset (metres; x east, z south): x·(cos a, sin a) + z·(sin a, −cos a)
  const W = (x, z) => [x * ca + z * sa, x * sa - z * ca];
  // a part's boxes: its bb, plus the mirrored bb for `sym` parts (bb then covers the starboard side only)
  const boxes = (p) => (p.sym ? [p.bb, [-p.bb[1], -p.bb[0], p.bb[2], p.bb[3], p.bb[4]]] : [p.bb]);
  let sx0 = 1e9, sx1 = -1e9, sy0 = 1e9, sy1 = -1e9;
  for (const p of parts) for (const b of boxes(p)) for (const x of [b[0], b[1]]) for (const z of [b[2], b[3]]) {
    const w = W(x, z); sx0 = Math.min(sx0, w[0] * PPM); sx1 = Math.max(sx1, w[0] * PPM);
    sy0 = Math.min(sy0, w[1] * PPM - b[4] * VS); sy1 = Math.max(sy1, w[1] * PPM);
  }
  const ax = Math.ceil(-sx0) + 2, ay = Math.ceil(-sy0) + 2, fw = ax + Math.ceil(sx1) + 3, fh = ay + Math.ceil(sy1) + 3;
  const N = fw * fh;
  if (B.n < N) { B.n = N; B.depth = new Int16Array(N); B.pid = new Int8Array(N); B.dtop = new Int16Array(N); B.mx = new Float32Array(N); B.mz = new Float32Array(N); B.gy = new Float32Array(N); }
  const depth = B.depth, pid = B.pid, dtop = B.dtop, MX = B.mx, MZ = B.mz, GY = B.gy;
  depth.fill(-1, 0, N); pid.fill(-1, 0, N);
  // sun map: every voxel slid along the sun ray onto the ground; keeps the highest (and its part) per texel
  const SW = fw + 100, SH = fh + 64, SN = SW * SH;
  if (B.sn < SN) { B.sn = SN; B.sm = new Int16Array(SN); B.sp = new Int8Array(SN); }
  const SM = B.sm, SP = B.sp; SM.fill(-1, 0, SN);
  const splat = (gx, gy, h, pi) => { const k = Math.round(gy + h * KZ) * SW + Math.round(gx + h * KX); if (h > SM[k]) { SM[k] = h; SP[k] = pi; } };
  parts.forEach((p, pi) => boxes(p).forEach((b) => {
    let gx0 = 1e9, gx1 = -1e9, gy0 = 1e9, gy1 = -1e9;
    for (const x of [b[0], b[1]]) for (const z of [b[2], b[3]]) { const w = W(x, z); gx0 = Math.min(gx0, w[0]); gx1 = Math.max(gx1, w[0]); gy0 = Math.min(gy0, w[1]); gy1 = Math.max(gy1, w[1]); }
    const X0 = Math.max(0, Math.floor(ax + gx0 * PPM) - 1), X1 = Math.min(fw - 1, Math.ceil(ax + gx1 * PPM) + 1);
    const Y0 = Math.max(0, Math.floor(ay + gy0 * PPM) - 1), Y1 = Math.min(fh - 1, Math.ceil(ay + gy1 * PPM) + 1);
    const gw = X1 - X0 + 1, gn = gw * (Y1 - Y0 + 2);
    if (G.n < gn) { G.n = gn; G.h0 = new Int16Array(gn); G.h1 = new Int16Array(gn); G.x = new Float32Array(gn); G.z = new Float32Array(gn); }
    const H0 = G.h0, H1 = G.h1, CX = G.x, CZ = G.z;
    H0.fill(-1, 0, gn);
    // pass 1: the span of every column over the box (model coords of each ground pixel centre)
    for (let gy = Y0, c = 0; gy <= Y1; gy++) for (let gx = X0; gx <= X1; gx++, c++) {
      const wx = (gx + 0.5 - ax) / PPM, wz = (gy + 0.5 - ay) / PPM;
      const x = wx * ca + wz * sa, z = wx * sa - wz * ca;                      // world → model
      if (x < b[0] || x > b[1] || z < b[2] || z > b[3] || !p.span(x, z, S2)) continue;
      const h0 = Math.max(0, Math.round(S2[0] * VS)); H0[c] = h0; H1[c] = Math.max(h0, Math.round(S2[1] * VS)); CX[c] = x; CZ[c] = z;
    }
    // pass 2: write voxels, skipping any the next column south (same part) covers on screen
    for (let gy = Y0, c = 0; gy <= Y1; gy++) for (let gx = X0; gx <= X1; gx++, c++) {
      const h0 = H0[c]; if (h0 < 0) continue;
      const h1 = H1[c], s = c + gw, s0 = gy < Y1 ? H0[s] : -1, s1 = s0 >= 0 ? H1[s] : -2;
      if (p.castTop) splat(gx, gy, h1, pi); else for (let h = h0; h <= h1; h++) splat(gx, gy, h, pi);
      for (let h = h1; h >= h0; h--) {
        if (h + 1 >= s0 && h + 1 <= s1) continue;
        const sy = gy - h; if (sy < 0) continue;
        const i = sy * fw + gx; if (h < depth[i]) continue;
        depth[i] = h; pid[i] = pi; dtop[i] = h1 - h; MX[i] = CX[c]; MZ[i] = CZ[c]; GY[i] = gy;
      }
    }
  }));
  // ── shade ──
  let shd = 0;                                                                  // 1 while shading a pixel in a cast shadow
  const tone = (nx, ny, nz) => {
    const wx = nx * ca + nz * sa, wz = nx * sa - nz * ca, m = Math.sqrt(wx * wx + ny * ny + wz * wz) || 1;
    const v = (wx * L[0] + ny * L[1] + wz * L[2]) / m;
    return (v > TH[0] ? 4 : v > TH[1] ? 3 : v > TH[2] ? 2 : v > TH[3] ? 1 : 0) - shd;
  };
  // fractional tone (for checker dithering at band edges): returns tone + 0.5 near a threshold
  tone.dith = (nx, ny, nz, px, py) => {
    const wx = nx * ca + nz * sa, wz = nx * sa - nz * ca, m = Math.sqrt(wx * wx + ny * ny + wz * wz) || 1;
    const v = (wx * L[0] + ny * L[1] + wz * L[2]) / m;
    for (let k = 0; k < 4; k++) if (Math.abs(v - TH[k]) < 0.035) return (((px + py) & 1) ? 4 - k : 3 - k) - shd;
    return (v > TH[0] ? 4 : v > TH[1] ? 3 : v > TH[2] ? 2 : v > TH[3] ? 1 : 0) - shd;
  };
  const hwX = 0.5 / PPM * Math.max(Math.abs(ca), Math.abs(sa));             // 1 px line, any heading
  const px = new Px(fw, fh), glow = new Px(fw, fh), q = { x: 0, z: 0, y: 0, dTop: 0, a, tone, hw: hwX, sx: 0, sy: 0 };
  for (let sy = 0; sy < fh; sy++) for (let sx = 0; sx < fw; sx++) {
    const i = sy * fw + sx, k = pid[i]; if (k < 0) continue;
    const h = depth[i], sk = Math.round(GY[i] + h * KZ) * SW + Math.round(sx + h * KX);
    shd = SM[sk] > h + 3 && SP[sk] !== k ? 1 : 0; q.shadow = shd;
    q.x = MX[i]; q.z = MZ[i]; q.y = h / VS; q.dTop = dtop[i]; q.sx = sx; q.sy = sy;
    const p = parts[k]; px.d[i] = p.shade(q);
    if (p.glow) { const g = p.glow(q); if (g) glow.d[i] = g; }
  }
  // ── occlusion lines: a pixel just beside a clearly nearer surface takes that surface's dark edge ──
  const D = (i) => GY[i] / PPM * 0.6 + depth[i] / VS * 0.8;                 // distance toward the viewer (metres)
  const out = px.d.slice();
  for (let sy = 1; sy < fh - 1; sy++) for (let sx = 1; sx < fw - 1; sx++) {
    const i = sy * fw + sx; if (pid[i] < 0) continue;
    const di = D(i) + 0.55;
    for (let n = 0; n < 4; n++) {
      const j = n === 0 ? i - fw : n === 1 ? i + fw : n === 2 ? i - 1 : i + 1;
      if (pid[j] < 0 || D(j) < di) continue;
      out[i] = darken(px.d[j], 0.55); glow.d[i] = 0; break;
    }
  }
  px.d.set(out);
  outlineSel(px, 0.6);
  // ── point lights ──
  const L2 = lights.map((l) => {
    const w = W(l.x, l.z), dx = Math.round(w[0] * PPM), gy = Math.round(w[1] * PPM), hh = Math.round(l.y * VS), dy = gy - hh;
    const i = (ay + dy) * fw + (ax + dx), vis = i >= 0 && i < N && depth[i] <= hh + 3;
    return { k: l.k, dx, dy, vis };
  });
  return { px, glow, fw, fh, ax, ay, lights: L2 };
}

// silhouette outline (as people-px `outline`): each empty pixel touching the sprite takes a darkened neighbour
function outlineSel(px, k) {
  const { w, h, d } = px, o = d.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (d[i]) continue;
    const c = d[i + w] || d[i + 1] || d[i - 1] || d[i - w];
    if (c) o[i] = darken(c, k);
  }
  d.set(o);
}

// Crop to the opaque box (glow follows), keeping the anchor.
function crop(f) {
  const { px, glow } = f; let x0 = px.w, y0 = px.h, x1 = -1, y1 = -1;
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) if (px.d[y * px.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, P = new Px(w, h), G = new Px(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { P.d[y * w + x] = px.d[(y + y0) * px.w + x + x0]; G.d[y * w + x] = glow.d[(y + y0) * px.w + x + x0]; }
  return { px: P, glow: G, ax: f.ax - x0, ay: f.ay - y0, lights: f.lights };
}

// One heading as a standalone sprite: { canvas, glow, w, h, ax, ay, lights }.
export function renderSprite(model, a) {
  const f = crop(renderFrame(model.parts, model.lights || [], a));
  return { canvas: f.px.toCanvas(), glow: f.glow.toCanvas(), w: f.px.w, h: f.px.h, ax: f.ax, ay: f.ay, lights: f.lights };
}

// Render `dirs` headings, crop each frame to its pixels and shelf-pack them (frames carry their own anchors).
// -> { canvas, glow, w, h, fw, fh, ax, ay, frames:[{x,y,w,h,ax,ay}], dirs, phases:1, lights:[[{k,dx,dy,vis}]] }
export function renderSheet(model, dirs) {
  const fr = [];
  for (let d = 0; d < dirs; d++) fr.push(crop(renderFrame(model.parts, model.lights || [], (d / dirs) * Math.PI * 2)));
  const MAXW = 2040; let x = 0, y = 0, rowH = 0, sw = 0; const frames = [];
  for (const f of fr) {
    if (x + f.px.w > MAXW) { x = 0; y += rowH + 1; rowH = 0; }
    frames.push({ x, y, w: f.px.w, h: f.px.h, ax: f.ax, ay: f.ay });
    x += f.px.w + 1; rowH = Math.max(rowH, f.px.h); sw = Math.max(sw, x);
  }
  const SH = y + rowH, sheet = new Px(sw, SH), gs = new Px(sw, SH);
  fr.forEach((f, i) => { sheet.blit(f.px, frames[i].x, frames[i].y); gs.blit(f.glow, frames[i].x, frames[i].y); });
  const fw = Math.max(...frames.map((f) => f.w)), fh = Math.max(...frames.map((f) => f.h));
  return { canvas: sheet.toCanvas(), glow: gs.toCanvas(), w: sw, h: SH, fw, fh, ax: frames[0].ax, ay: frames[0].ay, frames, dirs, phases: 1,
    lights: fr.map((f) => f.lights), len: model.len, wid: model.wid, flipX: false };
}
