// fire.js — pixel-art fire, smoke, sparks, hose water, soot and smoky haze for a burning building.
// Pure painters (no THREE, no ctx, no Math.random): the same arguments always give the same pixels.
// Binary alpha. Every flame / window / haze / ember sheet carries a pixel-aligned `glow` mask (emissive at night).
// Loops are hand-tuned periodic shapes, so frame N-1 flows back into frame 0.
//
// Exports (all return { canvas, glow?, w, h, ax, ay, frames:[{x,y,w,h,ax,ay}] } strips, frames left to right)
//   FLAME_KINDS                       { lick, tongue, blaze, crown, seat }: sizes of the flame loops
//   paintFlame(kind, variant)         8-frame flame loop; anchor = base centre (bottom row)
//   paintWindowFire(w, h, variant)    4-frame burning room seen through a w×h window pane; anchor = top-left
//   paintWindowBurnt(w, h, variant)  charred room behind a broken pane (aftermath); anchor = top-left
//   paintPuffs()                      smoke puff sizes PUFF_R × 2 lumps; light neutral greys, tinted at runtime
//                                     (dark smoke ≈ 0x5c554f, steam 0xffffff); anchor = centre. frame = size*2 + lump
//   paintEmbers()                     4 frames: spark, streak, cooling, dying; anchor = centre
//   paintDrops()                      3 frames of hose water: drop, streak, fleck (+ glow); anchor = centre
//   paintScorch(w, variant)           soot fan above a window w px wide; anchor = bottom centre (lintel)
//   paintHaze(w, level)               2-frame smoky orange haze band w×16 px (level 0..3 = density); anchor = top-left
//   paintChar(w, h, variant)          charred patch with glowing embers (2 frames); anchor = centre
import { rng } from './palette.js';
import { Pix, cint } from './buildings-kit.js';

const TAU = Math.PI * 2;
// fire ramp, dark → hot (hue-shifted: the outline leans violet-red, the core warm cream)
const F = ['#5e1610', '#9a2a16', '#d4501a', '#f2862a', '#ffbf45', '#fff0b0'].map(cint);
const FG = [0, '#b83818', '#ff6a26', '#ff9a38', '#ffcf5e', '#fff3c8'].map((c) => (c ? cint(c) : 0));
export const FLAME_KINDS = {
  lick: { w: 12, h: 20, n: 2, sway: 1.1, R: 0.3 },
  tongue: { w: 16, h: 28, n: 3, sway: 1.5, R: 0.27 },
  blaze: { w: 26, h: 42, n: 5, sway: 2.1, R: 0.2 },
  crown: { w: 36, h: 52, n: 6, sway: 2.6, R: 0.18 },
  seat: { w: 14, h: 17, n: 3, sway: 0.9, R: 0.28 },
};
export const FLAME_FRAMES = 8;
const bay4 = (x, y) => [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(x & 3) + (y & 3) * 4] / 16;

function strip(list, glowList) {
  const W = list.reduce((s, p) => s + p.w, 0), H = Math.max(...list.map((p) => p.h));
  const C = new Pix(W, H), G = glowList ? new Pix(W, H) : null, frames = []; let x = 0;
  list.forEach((p, i) => {
    C.blit(p, x, 0); if (G && glowList[i]) G.blit(glowList[i], x, 0);
    frames.push({ x, y: 0, w: p.w, h: p.h, ax: p.ax ?? 0, ay: p.ay ?? 0 }); x += p.w;
  });
  return { canvas: C.toCanvas(), glow: G ? G.toCanvas() : null, w: W, h: H, ax: frames[0].ax, ay: frames[0].ay, frames };
}
// 1-px selective outline: empty pixels next to fire on the sides and top take the darkest fire shade
function rim(P, dark) {
  const { w, h, d } = P, idx = [];
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (d[i]) continue;
    if ((x > 0 && d[i - 1]) || (x < w - 1 && d[i + 1]) || (y < h - 1 && d[i + w])) idx.push(i);
  }
  for (const i of idx) d[i] = dark;
}

// ── flames ──────────────────────────────────────────────────────────────────
// A flame is a few tongues (teardrops that sway, stretch and shrink on a loop) over a burning bed, plus licks that
// break off the tips and rise. Heat (0..1) picks the band: outline, red, orange, amber, yellow, cream core.
export function paintFlame(kind = 'tongue', variant = 0) {
  const K = FLAME_KINDS[kind] || FLAME_KINDS.tongue, { w, h, n } = K;
  const R = rng(9137 + variant * 131 + w * 7 + h), T = [];
  for (let i = 0; i < n; i++) {
    const mid = 1 - Math.abs(i - (n - 1) / 2) / Math.max(1, (n - 1) / 2); // 1 in the middle, 0 at the ends
    T.push({ bx: w / 2 + (i - (n - 1) / 2) * (w * 0.7 / Math.max(1, n)) + (R() - 0.5) * 1.5, H: h * (0.5 + 0.42 * mid + R() * 0.12), r: w * K.R * (0.8 + 0.4 * mid) * (0.85 + R() * 0.3),
      ph: R(), ph2: R(), sp: 1 + (i % 2), sw: K.sway * (0.7 + R() * 0.6) * (i % 2 ? -1 : 1) });
  }
  const frames = [], glows = [];
  for (let f = 0; f < FLAME_FRAMES; f++) {
    const t = f / FLAME_FRAMES, P = new Pix(w, h), G = new Pix(w, h);
    const heat = new Float32Array(w * h);
    for (const q of T) {
      const Hq = Math.min(h - 1, q.H * (0.84 + 0.16 * Math.sin(TAU * (t + q.ph)))), lean = Math.sin(TAU * (t * q.sp + q.ph2));
      for (let yy = 0; yy <= Hq; yy++) {
        const u = yy / Hq, py = h - 1 - yy;
        const c = q.bx + (Math.sin(u * 3.4 + TAU * (t * q.sp + q.ph)) * q.sw + lean * 0.6) * Math.pow(u, 1.15);
        const hw = q.r * (1 - Math.pow(u, 1.5)) * (0.72 + 0.28 * Math.min(1, u * 4)) + 0.4;
        for (let x = Math.max(0, Math.floor(c - hw)); x <= Math.min(w - 1, Math.ceil(c + hw)); x++) {
          const dx = Math.abs(x + 0.5 - c) / hw; if (dx > 1) continue;
          const v = (1 - u) * 0.92 * Math.pow(1 - dx, 0.6) + 0.1; const k = py * w + x; if (v > heat[k]) heat[k] = v;
        }
      }
      // a lick breaking off the tip and rising, shrinking as it goes
      const lp = (t * q.sp + q.ph) % 1, ly = Hq + 2 + lp * h * 0.28, lr = 1.6 * (1 - lp) + 0.3, lx = q.bx + q.sw * 1.2 * Math.sin(TAU * (t + q.ph2));
      if (ly < h - 1) for (let y = Math.floor(ly - lr); y <= Math.ceil(ly + lr); y++) for (let x = Math.floor(lx - lr); x <= Math.ceil(lx + lr); x++) {
        if (x < 0 || x >= w || y < 0 || y >= h) continue; const d = Math.hypot(x + 0.5 - lx, y + 0.5 - ly) / lr; if (d > 1) continue;
        const k = (h - 1 - y) * w + x; heat[k] = Math.max(heat[k], 0.2 + 0.2 * (1 - lp));
      }
    }
    // the burning bed: the bottom two rows glow across the base
    for (let x = 1; x < w - 1; x++) { const e = Math.abs(x + 0.5 - w / 2) / (w / 2); const b = 0.85 * (1 - e * e) + 0.08 * Math.sin(x * 1.7 + TAU * t); for (let j = 0; j < 2; j++) { const k = (h - 1 - j) * w + x; if (b > 0.15) heat[k] = Math.max(heat[k], b - j * 0.15); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = heat[y * w + x]; if (v <= 0.06) continue;
      const hv = v + (bay4(x, y) - 0.5) * 0.09; // ordered dither on the band edges
      const band = hv > 0.74 ? 5 : hv > 0.55 ? 4 : hv > 0.37 ? 3 : hv > 0.2 ? 2 : 1;
      P.d[y * w + x] = F[band]; G.d[y * w + x] = FG[band];
    }
    rim(P, F[0]);
    P.ax = Math.round(w / 2); P.ay = h - 1; frames.push(P); glows.push(G);
  }
  return strip(frames, glows);
}

// ── a burning room behind a window pane ─────────────────────────────────────
export function paintWindowFire(w, h, variant = 0) {
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  const R = rng(4421 + w * 31 + h * 7 + variant * 3), ph = R(), frames = [], glows = [];
  const smokeC = [cint('#2e2422'), cint('#45332e')];
  for (let f = 0; f < 4; f++) {
    const t = f / 4, P = new Pix(w, h), G = new Pix(w, h);
    for (let x = 0; x < w; x++) {
      // smoke rolls along the ceiling: its lower edge waves; the fire's tips lick up into it
      const sm = Math.round(h * 0.28 + Math.sin(x * 0.9 + TAU * (t + ph)) * 1.2 + Math.sin(x * 0.37 - TAU * t) * 0.8);
      const tip = Math.round(h * (0.45 + 0.18 * Math.sin(x * 1.3 + TAU * (t * 2 + ph))));
      for (let y = 0; y < h; y++) {
        const k = y * w + x, b = bay4(x + f, y);
        if (y < sm) { P.d[k] = smokeC[(x + y + f) & 1 ? 0 : 1]; continue; }
        const d = (y - tip) / Math.max(1, h - tip); // 0 at the tips, 1 at the sill
        const band = y < tip ? (b < 0.5 ? 2 : 1) : d + b * 0.2 > 0.7 ? 5 : d + b * 0.2 > 0.38 ? 4 : 3;
        P.d[k] = F[band]; G.d[k] = FG[band];
      }
    }
    frames.push(P); glows.push(G);
  }
  return strip(frames, glows);
}

// ── a burnt-out room after the fire: charred dark, a glint of broken glass, the odd ember (glow) ──
export function paintWindowBurnt(w, h, variant = 0) {
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  const R = rng(6011 + w * 17 + h * 5 + variant), P = new Pix(w, h), G = new Pix(w, h);
  const A = cint('#171312'), B = cint('#2a2220'), C = cint('#3d3330'), gl = cint('#8fa6b2'), em = cint('#ff6a26');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = Math.sin(x * 1.7 + y * 0.9 + variant) + Math.sin(x * 0.6 - y * 1.4); P.d[y * w + x] = n > 0.9 ? C : n > -0.4 ? B : A; }
  for (let i = 0; i < Math.max(1, (w * h) / 40); i++) { const x = Math.floor(R() * w), y = Math.floor(R() * h * 0.6); P.set(x, y, gl); if (x + 1 < w && R() > 0.5) P.set(x + 1, y + 1, gl); }
  if (w * h > 30) { const x = Math.floor(R() * w), y = h - 1 - Math.floor(R() * 2); P.set(x, y, em); G.set(x, y, em); }
  P.ax = 0; P.ay = 0; return strip([P], [G]);
}

// ── smoke puffs ─────────────────────────────────────────────────────────────
export const PUFF_R = [2, 3, 4, 6, 8, 10, 13, 16];
export function paintPuffs() {
  const C = ['#f5f2ec', '#dcd7cf', '#bcb6ad', '#99938a'].map(cint), list = [];
  PUFF_R.forEach((r, si) => {
    for (let v = 0; v < 2; v++) {
      const R = rng(771 + si * 17 + v * 5), s = Math.ceil(r * 2.4) + 2, P = new Pix(s, s), c = s / 2;
      const lobes = [[c, c, r], [c - r * (0.45 + R() * 0.2), c + r * 0.25, r * (0.6 + R() * 0.15)], [c + r * (0.4 + R() * 0.2), c + r * (0.15 - v * 0.3), r * (0.55 + R() * 0.2)]];
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        let best = -1, lx = 0, ly = 0;
        for (const [ox, oy, rr] of lobes) { const dd = 1 - Math.hypot(x + 0.5 - ox, y + 0.5 - oy) / rr; if (dd > best) { best = dd; lx = (x + 0.5 - ox) / rr; ly = (y + 0.5 - oy) / rr; } }
        if (best <= 0) continue;
        if (best < 0.14 && r > 2 && ((x + y) & 1)) continue; // soft, broken rim
        const lit = -lx * 0.6 - ly * 0.8; // light from the upper left
        P.d[y * s + x] = C[lit > 0.35 ? 0 : lit > -0.1 ? 1 : lit > -0.5 ? 2 : 3];
      }
      P.ax = Math.floor(s / 2); P.ay = Math.floor(s / 2); list.push(P);
    }
  });
  return strip(list, null);
}

// ── sparks ──────────────────────────────────────────────────────────────────
export function paintEmbers() {
  const mk = (w, h, px, col) => { const P = new Pix(w, h), G = new Pix(w, h); for (const [x, y, c] of px) { P.set(x, y, col[c]); G.set(x, y, col[c]); } P.ax = Math.floor(w / 2); P.ay = Math.floor(h / 2); G.ax = P.ax; return [P, G]; };
  const c = [cint('#fff3c8'), cint('#ffc94a'), cint('#ff7a2a'), cint('#c23a1a')];
  const fr = [mk(2, 2, [[0, 0, 0], [1, 0, 1], [0, 1, 1]], c), mk(1, 3, [[0, 0, 0], [0, 1, 1], [0, 2, 2]], c), mk(1, 1, [[0, 0, 2]], c), mk(1, 1, [[0, 0, 3]], c)];
  return strip(fr.map((x) => x[0]), fr.map((x) => x[1]));
}

// ── hose water ──────────────────────────────────────────────────────────────
export function paintDrops() {
  const a = cint('#f2fbff'), b = cint('#a8d8ee'), c = cint('#6fb0d4');
  const d0 = new Pix(2, 2); d0.set(0, 0, a); d0.set(1, 0, b); d0.set(0, 1, b); d0.set(1, 1, c); d0.ax = 1; d0.ay = 1;
  const d1 = new Pix(1, 3); d1.set(0, 0, a); d1.set(0, 1, b); d1.set(0, 2, c); d1.ax = 0; d1.ay = 1;
  const d2 = new Pix(1, 1); d2.set(0, 0, a); d2.ax = 0; d2.ay = 0;
  return strip([d0, d1, d2], [d0, d1, d2]); // glow: the jet catches the firelight (and the lamps) after dark
}

// ── aftermath: soot above a window, charred roof patch ──────────────────────
export function paintScorch(w, variant = 0) {
  w = Math.max(4, Math.round(w)); const W = w + 8, H = Math.round(9 + w * 0.5), R = rng(331 + w * 13 + variant * 7);
  const P = new Pix(W, H), A = cint('#231d1b'), B = cint('#3b312d'), C = cint('#544640'), cx = W / 2, ph = R() * 6;
  for (let y = 0; y < H; y++) {
    const u = 1 - y / (H - 1); // 0 at the lintel (bottom), 1 at the top: soot climbs the wall and spreads
    const hw = (w / 2) * (1 + u * 0.45) + Math.sin(u * 7 + ph) * 1.1 + 0.5;
    for (let x = 0; x < W; x++) {
      const dx = Math.abs(x + 0.5 - cx - Math.sin(u * 4 + ph) * u * 1.5) / hw; if (dx > 1) continue;
      const streak = 0.12 * Math.sin(x * 1.9 + ph); // vertical streaks
      const dens = (1 - u) * 1.05 + 0.08 - dx * dx * 0.55 + streak; const b = bay4(x, y);
      if (dens < b * 0.85 + 0.05) continue;
      P.d[y * W + x] = dens > 0.85 ? A : dens > 0.5 ? B : ((x * 3 + y) % 4 === 0 ? C : B);
    }
  }
  P.ax = Math.floor(W / 2); P.ay = H - 1;
  return strip([P], null);
}
export function paintChar(w, h, variant = 0) {
  w = Math.round(w); h = Math.round(h); const R = rng(9901 + variant * 11 + w), list = [], glows = [];
  const A = cint('#1f1a19'), B = cint('#33292a'), C = cint('#4b3b35'), E = [cint('#ff6a26'), cint('#ffb04a')];
  const pts = []; for (let i = 0; i < Math.round(w * h / 18); i++) pts.push([R() * w, R() * h, R()]);
  for (let f = 0; f < 2; f++) {
    const P = new Pix(w, h), G = new Pix(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2)) + Math.sin(x * 0.7 + y * 1.3 + variant) * 0.12; if (d > 1) continue;
      if (d > 0.82 && bay4(x, y) > 0.5) continue;
      P.d[y * w + x] = d < 0.45 ? A : d < 0.75 ? B : C;
    }
    for (const [x, y, s] of pts) { if ((s * 10 + f) % 2 < 1 || P.get(x, y) === 0) continue; P.set(x, y, E[s > 0.6 ? 1 : 0]); G.set(x, y, E[s > 0.6 ? 1 : 0]); }
    P.ax = Math.floor(w / 2); P.ay = Math.floor(h / 2); list.push(P); glows.push(G);
  }
  return strip(list, glows);
}

// Cold hearth. Ragged charcoal, pale ash flakes and splintered timber.
// No glow mask: a repaired room must never inherit light from a burnt floor.
export function paintAsh(variant = 0) {
  const w = 48, h = 32, P = new Pix(w, h), R = rng(1961 + variant * 43);
  const colours = ['#211d20','#352d2e','#514341','#6c5e57','#978778','#c2afa0'].map(cint);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x-24)/23, (y-16)/15)
      + .11*Math.sin(.48*x + variant + y*.32) + .09*Math.cos(.75*y - x*.2);
    if (d + .42*bay4(x,y) > 1 || R() < .04) continue;
    const shade = d < .39 ? 0 : d < .65 ? 1 : 2;
    P.set(x,y,colours[R() < .06 ? 4 : shade + (R() < .33 ? 1 : 0)]);
  }
  for (let i = 0; i < 14; i++) {
    const x = 6 + Math.floor(R()*32), y = 6 + Math.floor(R()*20);
    const length = 2 + Math.floor(R()*7), sign = R() < .5 ? -1 : 1;
    for (let j = 0; j < length; j++) {
      const z = y + sign*Math.floor(j/2);
      P.set(x+j,z,colours[j === 0 ? 5 : 3]);
      P.set(x+j,z+1,colours[0]);
    }
  }
  P.ax = w/2; P.ay = h/2;
  return strip([P], null);
}

// ── smoky orange haze for a cut-open burning room ──────────────────────────
export function paintHaze(w, level = 1) {
  w = Math.max(4, Math.round(w)); const H = 16, D = [0.16, 0.26, 0.38, 0.5][Math.max(0, Math.min(3, level))];
  const cols = [cint('#c0683a'), cint('#8c5240'), cint('#5c4240')], gcol = [cint('#a8461c'), cint('#6a2c14'), 0], list = [], glows = [];
  for (let f = 0; f < 2; f++) {
    const P = new Pix(w, H), G = new Pix(w, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
      // drifting blobs of smoke (two octaves), thin between them
      const n = 0.5 + 0.32 * Math.sin(x * 0.13 + y * 0.29 + f * 1.9) * Math.cos(x * 0.05 - f) + 0.18 * Math.sin(x * 0.41 - y * 0.37 - f * 2.7);
      if (bay4(x + f * 2, y + f) >= D * Math.min(1.7, Math.max(0.15, (n - 0.3) * 2.6))) continue;
      const c = n > 0.66 ? 0 : n > 0.4 ? 1 : 2; P.d[y * w + x] = cols[c]; if (gcol[c]) G.d[y * w + x] = gcol[c];
    }
    list.push(P); glows.push(G);
  }
  return strip(list, glows);
}
