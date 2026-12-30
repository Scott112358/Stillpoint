// interiors-kit2.js — more furniture sprites for the interiors (the kinds busy shops, the vets, the gym, the
// bank and the town hall need). Same contract as furn() in interiors-kit.js: (wM, dM, o) -> { P, G, w, h, ax, ay },
// plan wM × dM metres seen from above plus the south face (o.h metres tall), anchor = south-edge centre.
// furn(kind) dispatches here first (EXTRA). Procedural only.
//   oven (o.rack: one tall rack-oven door), prover, fryer, sacks, chiller (glass-front fridge; o.items),
//   freezer (chest), magrack, spinner, kennel, exam, atm, rope, lockers, mat, bike, rower, squat (o.cable),
//   cooler, display (glass case), noticeboard, statue, arcade (o.juke: jukebox), barrels
import { ramp } from './buildings-kit.js';
import { publicFixtures } from './public-fixtures.js';
import { railwayFixtures } from './station-rooms.js';
import { mk, slab, done, hh, GOODS } from './interiors-kit.js';
import { EXTRA3 } from './interiors-kit3.js'; // shops round: rails, mannequins, fitting rooms, checkouts... (merged below)

const STEEL = '#aeb6bc';
const DRINKS = ['#e85d4a', '#7fbf5a', '#6fa8dc', '#f2b632', '#f3ede2', '#b065c9', '#2f6d4f'];
const COVERS = ['#e85d4a', '#f2b632', '#6fa8dc', '#f06aa0', '#7fbf5a', '#f3ede2', '#b065c9', '#2a7f86', '#14181f'];
const tall = (S) => S.d > S.w; // a unit against a side wall: its long side runs north-south (seen end-on)
const pick = (pal, a, b) => pal[Math.floor(hh(a, b) * 97) % pal.length];

export const EXTRA = {
  oven(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.8, 2); slab(S, ramp(o.col || STEEL)); const { P, G, w, d, h, ox, oy } = S; const fy = oy + d;
    P.rect(ox + 1, oy + 1, w - 2, 2, '#5d656f'); for (let x = ox + 3; x < ox + w - 3; x += 4) P.set(x, oy + d - 2, '#5d656f'); // vents
    const n = o.rack ? 1 : Math.max(1, Math.round(w / 20)), rows = o.rack ? 1 : Math.max(1, Math.floor((h - 4) / 7));
    const dw = Math.floor((w - 4) / n), dh = Math.floor((h - 4) / rows);
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
      const x = ox + 2 + k * dw, y = fy + 2 + r * dh;
      P.rect(x, y, dw - 2, dh - 1, '#3d434b'); const gw = Math.max(1, dw - 6), gh = Math.max(1, Math.min(dh - 4, o.rack ? dh - 6 : 3));
      P.rect(x + 2, y + 1, gw, gh, '#ff9a4a'); P.hline(x + 2, y + 1, gw, '#ffd07a'); G.rect(x + 2, y + 1, gw, gh, '#ffb060');
      P.hline(x + 1, y + dh - 2, dw - 4, '#d8dde0'); // handle
    }
    return done(S);
  },
  prover(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.9, 2); slab(S, ramp(STEEL)); const { P, w, d, h, ox, oy } = S; const fy = oy + d;
    P.rect(ox + 2, fy + 2, w - 4, h - 4, '#4b545c');
    for (let y = fy + 4; y < fy + h - 3; y += 3) { P.hline(ox + 2, y, w - 4, '#8a939d'); for (let x = ox + 3; x < ox + w - 3; x += 3) P.set(x, y - 1, '#f0e0c0'); }
    if (tall(S)) for (let y = oy + 2; y < oy + d - 2; y += 3) P.hline(ox + 2, y, w - 4, '#8a939d');
    return done(S);
  },
  fryer(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.0, 6); slab(S, ramp(o.col || '#c9cfd2')); const { P, G, w, d, h, ox, oy } = S; const fy = oy + d;
    const n = Math.max(1, Math.floor((w - 4) / 18)), pw = Math.floor((w - 4) / n);
    for (let k = 0; k < n; k++) {
      const x = ox + 2 + k * pw; P.rect(x, oy + 1, pw - 3, d - 2, '#5d656f'); P.rect(x + 1, oy + 2, pw - 5, d - 4, '#c98a2b');
      for (let i = x + 2; i < x + pw - 5; i += 3) P.set(i, oy + 3 + (i % 2), '#f2c84a');
      G.rect(x + 1, oy + 2, pw - 5, d - 4, '#f0a040');
      P.rect(x + 2, oy - 4, 5, 4, '#8a939d'); P.hline(x + 3, oy - 5, 3, '#3d434b'); // a basket hung up to drain
      P.rect(x + 3, fy + 3, pw - 7, h - 6, '#b5bcc1'); P.set(x + 4, fy + 4, '#262a30'); P.set(x + 7, fy + 4, '#c2593b');
    }
    return done(S);
  },
  sacks(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.6, 3); const { P, w, d, h, ox, oy } = S;
    for (let x = ox; x < ox + w - 4; x += 6) for (let y = oy; y < oy + d - 2; y += Math.max(4, d)) {
      const c = hh(x, y) < 0.5 ? '#e6d8b8' : '#d9c79c'; P.rect(x, y + 1, 6, d - 1, c); P.rect(x, y + d, 6, h - 1, '#c9b48a');
      P.hline(x + 1, y + 1, 4, '#fff8e6'); P.rect(x + 2, y - 1, 2, 2, '#b0985e'); P.hline(x, y + d + 2, 6, o.band || '#7a2430');
    }
    return done(S);
  },
  chiller(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.9, 2); slab(S, ramp(o.col || '#e8e8e4')); const { P, G, w, d, h, ox, oy } = S; const fy = oy + d; const pal = o.items || DRINKS;
    P.rect(ox + 1, fy, w - 2, 2, o.top || '#2a7f86');
    P.rect(ox + 2, fy + 3, w - 4, h - 5, '#2d4a5e'); G.rect(ox + 2, fy + 3, w - 4, h - 5, '#3a6a8a');
    for (let y = fy + 7; y < fy + h - 2; y += 4) { P.hline(ox + 2, y, w - 4, '#c3cbd2'); for (let x = ox + 3; x < ox + w - 3; x += 2) if (hh(x, y) > 0.15) P.vline(x, y - 3, 3, pick(pal, x, y)); }
    if (tall(S)) P.frect(ox + 1, oy + 1, w - 2, d - 2, (x, y) => (y % 3 === 0 ? '#c3cbd2' : hh(x, y) < 0.7 ? pick(pal, x, y) : '#2d4a5e'));
    return done(S);
  },
  freezer(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.9, 0); slab(S, ramp(o.col || '#f3ede2')); const { P, w, d, ox, oy } = S; const pal = o.items || ['#f3ede2', '#f06aa0', '#8c6040', '#f2b632', '#6fa8dc'];
    P.rect(ox + 2, oy + 2, w - 4, d - 4, '#bfe3ee'); P.frect(ox + 3, oy + 3, w - 6, d - 6, (x, y) => (hh(x, y) < 0.55 ? pick(pal, x >> 1, y >> 1) : null));
    P.vline(ox + Math.floor(w / 2), oy + 2, d - 4, '#e9f6fa'); P.hline(ox + 2, oy + 2, w - 4, '#e9f6fa');
    return done(S);
  },
  magrack(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.6, 2); slab(S, ramp(o.col || '#6b4a32')); const { P, w, d, h, ox, oy } = S; const fy = oy + d; const pal = o.items || COVERS;
    for (let y = fy + 2; y < fy + h - 3; y += 6) { P.hline(ox + 1, y + 5, w - 2, '#4a2f22'); for (let x = ox + 2; x < ox + w - 5; x += 5) { P.rect(x, y, 4, 5, pick(pal, x, y)); P.hline(x, y + 1, 4, '#fffaf0'); } }
    P.frect(ox + 1, oy + 1, w - 2, d - 2, (x, y) => { const u = tall(S) ? y : x, v = tall(S) ? x : y; return u % 5 === 4 ? '#4a2f22' : (v + u) % 7 === 0 ? '#fffaf0' : pick(pal, (u / 5) | 0, (v / 4) | 0); });
    return done(S);
  },
  spinner(wM, dM, o) {
    const S = mk(Math.min(wM, 0.7), Math.min(dM, 0.7), o.h ?? 1.7, 3); const { P, w, d, h, ox, oy } = S; const pal = o.items || ['#f3ede2', '#f06aa0', '#6fa8dc', '#f2b632', '#e46a8a', '#7fbf5a'];
    const cx = ox + Math.floor(w / 2); P.vline(cx, oy - 3, d + h + 2, '#5d656f'); P.rect(cx - 3, oy + d + h - 2, 7, 2, '#3d434b');
    for (let y = oy - 2; y < oy + d + h - 4; y += 4) for (let x = ox; x < ox + w; x += 3) if (x !== cx) P.rect(x, y, 2, 3, pick(pal, x, y));
    P.rect(cx - 3, oy - 4, 7, 2, '#c2593b');
    return done(S);
  },
  kennel(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.7, 2); slab(S, ramp(o.col || '#c3cbd2')); const { P, w, d, h, ox, oy } = S; const fy = oy + d;
    const pets = ['#c98a2b', '#5d656f', '#f3ede2', '#8c6040', '#262a30', '#e9a77b'];
    const cage = (x, y, cw, ch, seed) => {
      P.rect(x, y, cw, ch, '#3d434b'); P.rect(x + 1, y + ch - 2, cw - 2, 1, '#6b7f66');
      if (hh(x, seed) < 0.7) { const c = pets[Math.floor(hh(seed, x) * 6)]; const bw = Math.min(cw - 3, 6); P.rect(x + 1 + ((cw - bw) >> 1), y + ch - 5, bw, 3, c); P.rect(x + ((cw - bw) >> 1) + bw - 1, y + ch - 7, 3, 3, c); }
      for (let i = x + 1; i < x + cw; i += 2) P.vline(i, y, ch - 1, '#c3cbd2');
    };
    const cw = 12, rows = Math.max(1, Math.floor((h - 2) / 9)), ch = Math.floor((h - 2) / rows);
    for (let r = 0; r < rows; r++) for (let x = ox + 1; x + cw <= ox + w; x += cw + 1) cage(x, fy + 1 + r * ch, cw, ch - 1, r * 31 + x);
    if (tall(S)) for (let y = oy + 2; y + 8 <= oy + d - 1; y += 9) { P.rect(ox + 1, y, w - 2, 8, '#8a939d'); for (let x = ox + 2; x < ox + w - 1; x += 2) P.vline(x, y, 8, '#d8dde0'); }
    return done(S);
  },
  exam(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.9, 0); const { P, w, d, h, ox, oy } = S;
    P.rect(ox + Math.floor(w / 2) - 2, oy + d, 4, h, '#8a939d'); P.rect(ox + Math.floor(w / 2) - 5, oy + d + h - 2, 10, 2, '#5d656f');
    P.rect(ox, oy, w, d, '#c3cbd2'); P.hline(ox, oy, w, '#e9ecef'); P.rect(ox, oy + d, w, 2, '#8a939d');
    P.rect(ox + 2, oy + 2, w - 4, d - 4, o.mat || '#5d8aa8'); P.hline(ox + 2, oy + 2, w - 4, '#7fa8c4');
    return done(S);
  },
  atm(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.8, 0); slab(S, ramp(o.col || '#3d434b')); const { P, G, w, d, h, ox, oy } = S; const fy = oy + d;
    P.rect(ox + 1, fy + 1, w - 2, 3, '#2f6d4f'); G.rect(ox + 1, fy + 1, w - 2, 3, '#7fe0a0');
    P.rect(ox + 2, fy + 6, w - 4, 5, '#6fa8dc'); G.rect(ox + 2, fy + 6, w - 4, 5, '#9fd8ff');
    for (let y = fy + 13; y < fy + 18 && y < fy + h - 2; y += 2) for (let x = ox + 3; x < ox + w - 3; x += 2) P.set(x, y, '#c3cbd2');
    P.hline(ox + 3, fy + h - 4, w - 6, '#14181f');
    return done(S);
  },
  rope(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.95, 0); const { P, w, d, h, ox, oy } = S; const post = '#c9a646', rope = o.col || '#a8323a';
    if (tall(S)) { const x = ox + Math.floor(w / 2); const ys = []; for (let y = oy; y <= oy + d; y += 16) ys.push(Math.min(y, oy + d - 1)); if (ys[ys.length - 1] < oy + d - 4) ys.push(oy + d - 1);
      P.vline(x, oy + 1, d - 1, rope); for (const y of ys) { P.vline(x, y, h, post); P.rect(x - 1, y + h - 1, 3, 1, '#5d656f'); P.set(x, y - 1, '#f2d27a'); } }
    else { const y = oy + Math.floor(d / 2); const xs = []; for (let x = ox; x <= ox + w; x += 16) xs.push(Math.min(x, ox + w - 1)); if (xs[xs.length - 1] < ox + w - 4) xs.push(ox + w - 1);
      for (let i = 0; i + 1 < xs.length; i++) for (let x = xs[i]; x <= xs[i + 1]; x++) { const t = (x - xs[i]) / Math.max(1, xs[i + 1] - xs[i]); P.set(x, y + Math.round(Math.sin(t * Math.PI) * 2), rope); }
      for (const x of xs) { P.vline(x, y, h, post); P.rect(x - 1, y + h - 1, 3, 1, '#5d656f'); P.set(x, y - 1, '#f2d27a'); } }
    return done(S);
  },
  lockers(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.9, 0); const R = ramp(o.col || '#5d7a8c'); slab(S, R); const { P, w, d, h, ox, oy } = S; const fy = oy + d;
    for (let x = ox + 5; x < ox + w - 1; x += 6) P.vline(x, fy + 1, h - 2, R[0]);
    for (let x = ox + 1; x < ox + w - 3; x += 6) { P.hline(x + 1, fy + 3, 3, R[1]); P.hline(x + 1, fy + 5, 3, R[1]); P.set(x + 3, fy + Math.floor(h / 2), '#d8dde0'); }
    if (tall(S)) for (let y = oy + 5; y < oy + d - 1; y += 6) P.hline(ox + 1, y, w - 2, R[1]);
    return done(S);
  },
  mat(wM, dM, o) {
    const S = mk(wM, dM, 0.04, 0); const R = ramp(o.col || '#2a7f86'); const { P, w, d, ox, oy } = S;
    P.rect(ox, oy, w, d, R[2]); P.hline(ox, oy, w, R[3]); P.vline(ox, oy, d, R[3]); P.rect(ox + 1, oy + 1, w - 2, d - 2, R[2]);
    for (let y = oy + 3; y < oy + d - 2; y += 4) P.hline(ox + 1, y, w - 2, R[1]);
    return done(S);
  },
  bike(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.1, 6); const { P, G, w, d, h, ox, oy } = S; const cx = ox + Math.floor(w / 2);
    P.rect(ox + 1, oy + d + h - 2, w - 2, 2, '#262a30'); // feet
    P.rect(cx - 1, oy + 2, 3, d + h - 4, '#3d434b'); // frame
    P.rect(cx - 3, oy + d - 4, 7, 6, '#5d656f'); P.rect(cx - 2, oy + d - 3, 5, 4, '#8a939d'); // flywheel
    P.rect(cx - 2, oy + 1, 5, 3, '#1d1d1f'); // saddle
    P.hline(cx - 4, oy + d - 7, 9, '#262a30'); P.rect(cx - 2, oy - 5, 5, 3, '#1d1d1f'); P.rect(cx - 1, oy - 4, 3, 1, '#7fd0ff'); G.rect(cx - 1, oy - 4, 3, 1, '#7fd0ff');
    return done(S);
  },
  rower(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.5, 0); const { P, w, d, h, ox, oy } = S; const cx = ox + Math.floor(w / 2);
    P.rect(cx - 1, oy + 4, 3, d - 4, '#8a939d'); P.hline(cx - 1, oy + 4, 3, '#c3cbd2');
    P.rect(cx - 3, oy, 7, 6, '#262a30'); P.rect(cx - 2, oy + 1, 5, 4, '#2a7f86'); // flywheel cage
    P.rect(cx - 2, oy + Math.floor(d * 0.6), 5, 3, '#1d1d1f'); // seat
    P.rect(cx - 3, oy + 7, 2, 2, '#3d434b'); P.rect(cx + 2, oy + 7, 2, 2, '#3d434b'); // foot plates
    P.rect(cx - 1, oy + d, 3, h, '#5d656f');
    return done(S);
  },
  squat(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 2.2, 0); const { P, w, d, h, ox, oy } = S; const F = '#3d434b', HL = '#5d656f';
    for (const x of [ox, ox + w - 2]) for (const y of [oy, oy + d - 1]) { P.rect(x, y, 2, h, F); P.vline(x, y, h, HL); }
    P.hline(ox, oy, w, F); P.hline(ox, oy + d - 1, w, F);
    if (o.cable) { P.rect(ox + 2, oy + d + 2, w - 4, 6, '#262a30'); for (let y = oy + d + 3; y < oy + d + 8; y += 2) P.hline(ox + 4, y, w - 8, '#8a939d'); P.vline(ox + Math.floor(w / 2), oy + 1, d + 2, '#c3cbd2'); }
    else { const y = oy + Math.floor(h * 0.45); P.hline(ox - 2, y, w + 4, '#c3cbd2'); for (const x of [ox - 2, ox + w - 1]) P.rect(x, y - 3, 3, 7, hh(x, y) < 0.5 ? '#c2593b' : '#262a30'); P.rect(ox + 3, oy + Math.floor(d / 2), w - 6, 3, '#1d1d1f'); }
    return done(S);
  },
  cooler(wM, dM, o) {
    const S = mk(0.45, 0.45, o.h ?? 1.0, 8); slab(S, ramp('#f3ede2')); const { P, w, d, ox, oy } = S;
    P.rect(ox + 2, oy - 7, w - 4, 8, '#9fd3e0'); P.hline(ox + 2, oy - 7, w - 4, '#d6eef2'); P.vline(ox + 3, oy - 6, 6, '#d6eef2');
    P.set(ox + 2, oy + d + 3, '#3f6fb5'); P.set(ox + w - 3, oy + d + 3, '#c2593b');
    return done(S);
  },
  display(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.0, 5); slab(S, ramp(o.col || '#6b4530')); const { P, G, w, d, ox, oy } = S; const pal = o.items || ['#d2a656', '#c3cbd2', '#7a2430', '#f3ede2', '#2f5d46'];
    P.rect(ox, oy - 4, w, d + 4, '#a9d2dc'); P.rect(ox + 1, oy - 3, w - 2, d + 2, '#8fbccb');
    for (let x = ox + 3; x < ox + w - 4; x += 6) { const c = pick(pal, x, w); P.rect(x, oy + 1, 4, Math.max(2, d - 4), c); P.set(x + 1, oy + 1, '#fffaf0'); }
    for (let k = 0; k < w + d; k += 9) for (let t = 0; t < 4; t++) P.set(ox + k + t, oy - 3 + t, '#e9f6fa');
    G.rect(ox + 1, oy - 3, w - 2, 1, '#fff0c2');
    return done(S);
  },
  noticeboard(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.8, 0); const { P, w, d, h, ox, oy } = S; const fy = oy + d; const bh = Math.round(h * 0.62);
    for (const x of [ox + 1, ox + w - 3]) P.rect(x, fy, 2, h, '#4a2f22');
    P.rect(ox, oy, w, d, '#6b4530'); P.rect(ox, fy, w, bh, '#6b4530'); P.rect(ox + 1, fy + 1, w - 2, bh - 2, o.col || '#b58a5a');
    for (let x = ox + 2; x < ox + w - 5; x += 5) for (let y = fy + 2; y < fy + bh - 5; y += 5) if (hh(x, y) < 0.75) { P.rect(x, y, 4, 4, pick(['#f3ede2', '#f2e27a', '#f6c9c6', '#bfe6dc', '#fffaf0'], x, y)); P.set(x + 1, y, '#c2593b'); }
    return done(S);
  },
  statue(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.0, 24); slab(S, ramp(o.col || '#d6cbb0')); const { P, w, d, ox, oy } = S; const B = ramp(o.metal || '#5d7a6a');
    const cx = ox + Math.floor(w / 2), cy = oy + Math.floor(d / 2);
    P.rect(cx - 3, cy - 14, 6, 14, B[2]); P.vline(cx - 3, cy - 14, 14, B[3]); P.rect(cx - 2, cy - 19, 4, 5, B[2]); P.hline(cx - 2, cy - 19, 4, B[3]);
    P.rect(cx + 3, cy - 13, 2, 7, B[1]); P.rect(cx - 5, cy - 13, 2, 6, B[3]); P.rect(cx - 3, cy - 1, 6, 2, B[0]);
    return done(S);
  },
  arcade(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.8, 0); slab(S, ramp(o.col || '#7a2430')); const { P, G, w, d, h, ox, oy } = S; const fy = oy + d;
    if (o.juke) { P.rect(ox + 1, fy + 1, w - 2, 6, '#f2b632'); G.rect(ox + 1, fy + 1, w - 2, 6, '#ffd58a'); for (let x = ox + 2; x < ox + w - 2; x += 2) P.vline(x, fy + 9, h - 12, x % 4 ? '#c2593b' : '#f06aa0'); G.rect(ox + 2, fy + 9, w - 4, 2, '#ff9ac0'); return done(S); }
    P.rect(ox + 1, fy + 1, w - 2, 3, '#f2b632'); G.rect(ox + 1, fy + 1, w - 2, 3, '#ffe08a');
    const rw = Math.max(2, Math.floor((w - 4) / 3)); for (let k = 0; k < 3; k++) { P.rect(ox + 2 + k * rw, fy + 6, rw - 1, 5, '#fffaf0'); P.rect(ox + 3 + k * rw, fy + 7, Math.max(1, rw - 3), 3, GOODS[(k * 3 + 1) % GOODS.length]); }
    G.rect(ox + 2, fy + 6, w - 4, 5, '#fff0c2'); P.rect(ox + 2, fy + 13, w - 4, 2, '#3d434b');
    return done(S);
  },
  barrels(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.9, 0); const { P, w, d, h, ox, oy } = S;
    for (let x = ox; x + 7 <= ox + w + 1; x += 8) { P.rect(x, oy + 1, 7, d - 1, '#8c6040'); P.rect(x + 1, oy + 2, 5, d - 3, '#6b4530'); P.rect(x, oy + d, 7, h, '#7a5236'); P.hline(x, oy + d + 2, 7, '#5d656f'); P.hline(x, oy + d + h - 3, 7, '#5d656f'); }
    return done(S);
  },
};
Object.assign(EXTRA, EXTRA3, publicFixtures, railwayFixtures);
