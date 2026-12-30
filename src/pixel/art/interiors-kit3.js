// interiors-kit3.js — furniture sprites for the shops round (supermarket, clothes shops, charity shops). Same contract
// as furn() in interiors-kit.js: (wM, dM, o) -> { P, G, w, h, ax, ay }, plan wM × dM metres seen from above plus the
// south face (o.h metres tall), anchor = south-edge centre. Merged into EXTRA by interiors-kit2.js. Procedural only.
//   crail (clothes rail; o.items garment colours, o.long coats), mannequin (o.coat/top/legs/hat, o.skirt), fitting
//   (cubicle, o.curtain), shoewall (o.items, o.boots), checkout (belt + till), trolleys, baskets, produce (o.items),
//   bric (bric-a-brac shelving), donbin (donation bags + box), mirror, tablefold (folded stacks; o.bric, o.sorting)
import { ramp } from './buildings-kit.js';
import { mk, slab, done, hh } from './interiors-kit.js';

const MIX = ['#9c1a2c', '#2b3a4f', '#c9a46a', '#8fa58a', '#f0e4c6', '#6e4a6a', '#3a3f4a', '#d29a3e', '#2f6f7a'];
const CHROME = '#c3cbd2', CHROME_D = '#7d868e';
const tall = (S) => S.d > S.w;
const pick = (pal, a, b) => pal[Math.floor(hh(a, b) * 97) % pal.length];
const shade = (c, k) => ramp(c)[k];

export const EXTRA3 = {
  // a chrome rail with garments on hangers (front view when it runs east-west; end-on when it runs north-south)
  crail(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.55, 4); const { P, w, d, h, ox, oy } = S; const pal = o.items || MIX;
    const glen = Math.round((o.long ? 1.1 : 0.75) * 12);
    if (!tall(S)) {
      const by = oy + Math.floor(d / 2); // the bar at full height sits on the plan's centre line
      for (const x of [ox, ox + w - 2]) { P.rect(x, by, 2, h, CHROME_D); P.vline(x, by, h, CHROME); P.rect(x - 1, by + h - 1, 4, 1, '#5d656f'); }
      for (let x = ox + 2, k = 0; x < ox + w - 4; x += 3, k++) { // garments, back to front
        const c = pal[k % pal.length], R = ramp(c), L = glen - (hh(x, 3) < 0.3 ? 2 : 0);
        P.set(x + 1, by - 2, CHROME_D); P.set(x + 1, by - 1, CHROME_D); // hanger hook
        P.rect(x, by + 1, 4, L, R[2]); P.vline(x, by + 1, L, R[3]); P.vline(x + 3, by + 1, L, R[1]); P.hline(x, by + 1, 4, R[3]);
        if (o.long && hh(x, 7) < 0.5) P.vline(x + 2, by + 3, L - 3, R[1]); // a coat's front opening
      }
      P.hline(ox, by, w, CHROME);
    } else {
      const cx = ox + Math.floor(w / 2);
      for (const y of [oy, oy + d - 2]) { P.rect(cx - 1, y, 2, h, CHROME_D); P.rect(cx - 2, y + h - 1, 4, 1, '#5d656f'); }
      for (let y = oy + 1, k = 0; y < oy + d - 2; y += 2, k++) { const c = pal[k % pal.length], R = ramp(c); P.rect(cx - Math.floor(w / 2) + 1, y, w - 2, 3, R[2]); P.hline(cx - Math.floor(w / 2) + 1, y, w - 2, R[3]); }
      const last = pal[(Math.floor((d - 3) / 2)) % pal.length]; P.rect(cx - Math.floor(w / 2) + 1, oy + d - 1, w - 2, glen, shade(last, 2)); P.vline(cx - Math.floor(w / 2) + 1, oy + d - 1, glen, shade(last, 3));
      P.vline(cx, oy, d, CHROME);
    }
    return done(S);
  },
  mannequin(wM, dM, o) {
    const S = mk(Math.max(0.5, wM), Math.max(0.5, dM), o.h ?? 1.8, 2); const { P, w, d, h, ox, oy } = S; const cx = ox + Math.floor(w / 2), base = oy + d + h - 1;
    const skin = '#e6e2da', top = o.top || '#f0e4c6', legs = o.legs || '#2b3a4f';
    P.rect(cx - 4, base - 1, 9, 2, '#3d434b'); P.hline(cx - 3, base - 1, 7, '#5d656f'); // base
    if (o.skirt) { P.rect(cx - 3, base - 10, 7, 5, shade(legs, 2)); P.vline(cx - 1, base - 5, 4, '#2a2a2e'); P.vline(cx + 1, base - 5, 4, '#2a2a2e'); }
    else { P.rect(cx - 2, base - 10, 2, 9, shade(legs, 2)); P.rect(cx + 1, base - 10, 2, 9, shade(legs, 1)); }
    P.rect(cx - 3, base - 18, 7, 8, shade(top, 2)); P.hline(cx - 3, base - 18, 7, shade(top, 3)); // torso
    P.rect(cx - 4, base - 17, 1, 6, shade(top, 1)); P.rect(cx + 4, base - 17, 1, 6, shade(top, 1)); // arms
    if (o.coat) { const C = ramp(o.coat); P.rect(cx - 4, base - 18, 2, 12, C[2]); P.rect(cx + 3, base - 18, 2, 12, C[1]); P.hline(cx - 4, base - 18, 9, C[3]); P.vline(cx - 2, base - 17, 9, C[3]); P.vline(cx + 2, base - 17, 9, C[1]); }
    P.rect(cx - 1, base - 20, 3, 2, skin); P.rect(cx - 2, base - 24, 5, 4, skin); P.hline(cx - 1, base - 24, 3, '#f6f3ee'); // neck, head
    if (o.hat) { P.rect(cx - 2, base - 26, 5, 2, shade(o.hat, 2)); P.hline(cx - 2, base - 24, 5, shade(o.hat, 1)); }
    return done(S);
  },
  // a curtained changing cubicle: panel walls, a rail, the curtain half drawn (dark inside, a mirror glint)
  fitting(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 2.2, 0); const { P, w, d, h, ox, oy } = S; const R = ramp(o.col || '#2f5d6a'), Cu = ramp(o.curtain || '#c9a46a'); const fy = oy + d;
    P.rect(ox, oy, w, d, '#3a3330'); P.rect(ox, oy, w, 2, R[3]); P.rect(ox, oy, 2, d, R[3]); P.rect(ox + w - 2, oy, 2, d, R[2]); // walls seen from above, dark floor inside
    P.set(ox + Math.floor(w / 2), oy + 3, '#bfe3ee'); P.set(ox + Math.floor(w / 2) + 1, oy + 3, '#e9f6fa'); // mirror on the back wall
    P.rect(ox, fy, 2, h, R[2]); P.rect(ox + w - 2, fy, 2, h, R[1]); P.hline(ox, fy, w, CHROME); // the opening
    P.rect(ox + 2, fy + 1, w - 4, h - 2, '#2a2420');
    const cw = Math.round((w - 4) * 0.62); // curtain drawn most of the way
    for (let x = ox + 2; x < ox + 2 + cw; x++) P.vline(x, fy + 1, h - 3, (x - ox) % 3 === 0 ? Cu[1] : (x - ox) % 3 === 1 ? Cu[3] : Cu[2]);
    P.hline(ox + 2, fy + h - 2, cw, Cu[0]);
    return done(S);
  },
  // shoes in pairs on sloped shelves (boots stand taller)
  shoewall(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 2.0, 2); slab(S, ramp(o.col || '#e8dcc4')); const { P, w, d, h, ox, oy } = S; const fy = oy + d; const pal = o.items || ['#5a3d28', '#17120f', '#e9e6e0'];
    const tallShoe = o.boots ? 4 : 2;
    for (let y = fy + 3; y < fy + h - 2; y += 6) { P.hline(ox + 1, y + 4, w - 2, '#8c6040'); for (let x = ox + 2; x < ox + w - 4; x += 5) { const c = pick(pal, x, y); P.rect(x, y + 4 - tallShoe, 2, tallShoe, c); P.rect(x + 2, y + 4 - tallShoe, 2, tallShoe, shade(c, 3)); P.set(x, y + 3, shade(c, 4)); } }
    if (tall(S)) for (let y = oy + 2; y < oy + d - 2; y += 3) { const c = pick(pal, y, 5); P.rect(ox + 1, y, w - 2, 2, c); P.set(ox + 1, y, shade(c, 4)); }
    return done(S);
  },
  // a checkout: belt (with shopping on it), scanner glass, bagging area and the till screen
  checkout(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.95, 6); slab(S, ramp(o.col || '#d8d8d2')); const { P, G, w, d, h, ox, oy } = S; const fy = oy + d;
    if (tall(S)) {
      P.rect(ox + 1, oy + 1, w - 4, Math.round(d * 0.6), '#2a2d33'); for (let y = oy + 2; y < oy + Math.round(d * 0.6); y += 3) P.hline(ox + 1, y, w - 4, '#3d434b');
      for (let y = oy + 3; y < oy + Math.round(d * 0.55); y += 5) if (hh(y, 9) < 0.7) P.rect(ox + 2, y, Math.max(2, w - 7), 2, pick(['#e85d4a', '#f2b632', '#7fbf5a', '#f3ede2', '#6fa8dc'], y, 2));
      const sy = oy + Math.round(d * 0.66); P.rect(ox + 1, sy, w - 3, 3, '#5d656f'); P.hline(ox + 2, sy + 1, w - 5, '#e85d4a'); G.hline(ox + 2, sy + 1, w - 5, '#ff7a6a'); // scanner
      P.rect(ox + w - 3, oy + Math.round(d * 0.5), 3, 5, '#262a30'); P.rect(ox + w - 3, oy + Math.round(d * 0.5) - 4, 2, 3, '#6fa8dc'); G.rect(ox + w - 3, oy + Math.round(d * 0.5) - 4, 2, 3, '#9fd8ff'); // till screen
      P.rect(ox + 1, oy + d - 5, w - 3, 4, '#c3cbd2'); // bagging
    } else {
      P.rect(ox + 1, oy + 1, Math.round(w * 0.6), d - 3, '#2a2d33'); P.rect(ox + Math.round(w * 0.66), oy + 1, 3, d - 2, '#5d656f'); G.vline(ox + Math.round(w * 0.66) + 1, oy + 1, d - 2, '#ff7a6a');
    }
    P.rect(ox + 2, fy + 2, w - 4, 1, '#9aa3a8');
    return done(S);
  },
  // a nest of trolleys (wire baskets, red handles) and the bay rail
  trolleys(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.0, 4); const { P, w, d, h, ox, oy } = S; const fy = oy + d;
    const n = Math.max(2, Math.floor(w / 6));
    for (let k = n - 1; k >= 0; k--) {
      const x = ox + k * Math.floor((w - 8) / Math.max(1, n - 1));
      P.rect(x, oy, 8, d, '#8a939d'); for (let i = x + 1; i < x + 8; i += 2) P.vline(i, oy + 1, d - 2, '#c3cbd2'); P.rect(x, oy - 2, 8, 2, '#c2302c'); // basket + handle
      P.rect(x, fy, 8, h - 3, '#8a939d'); for (let i = x + 1; i < x + 8; i += 2) P.vline(i, fy + 1, h - 5, '#c3cbd2');
      P.set(x + 1, fy + h - 2, '#262a30'); P.set(x + 6, fy + h - 2, '#262a30'); // wheels
    }
    P.hline(ox, fy + h - 1, w, '#5d656f');
    return done(S);
  },
  baskets(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.55, 2); const { P, w, d, h, ox, oy } = S; const fy = oy + d;
    P.rect(ox + 1, oy + 1, w - 2, d - 2, '#c2302c'); P.rect(ox + 2, oy + 2, w - 4, d - 4, '#8a2420'); P.hline(ox + 2, oy, w - 4, '#262a30');
    for (let y = fy; y < fy + h - 1; y += 2) { P.hline(ox + 1, y, w - 2, y % 4 ? '#c2302c' : '#e85d4a'); P.set(ox + 1, y + 1, '#8a2420'); }
    return done(S);
  },
  // angled crates of fruit and veg (o.items) on a green stand
  produce(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.9, 2); slab(S, ramp(o.col || '#2f5d46')); const { P, w, d, h, ox, oy } = S; const pal = o.items || ['#7fb04a', '#e85d4a', '#f2b632'];
    const cw = 8; let k = 0;
    for (let x = ox + 1; x + cw <= ox + w; x += cw, k++) {
      const c = pal[k % pal.length]; P.rect(x, oy + 1, cw - 1, d - 2, '#8c6040'); P.frect(x + 1, oy + 2, cw - 3, d - 4, (i, j) => (hh(i, j) < 0.8 ? ((i + j) % 3 ? c : shade(c, 4)) : shade(c, 1)));
      P.rect(x, oy + d, cw - 1, 3, '#b0825a'); P.hline(x, oy + d, cw - 1, '#d2a656'); // price board
    }
    P.rect(ox + 1, oy + d + 3, w - 2, h - 4, shade(o.col || '#2f5d46', 1));
    return done(S);
  },
  // shelving of mugs, jugs, vases, plates and board games
  bric(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.9, 4); slab(S, ramp(o.col || '#e8dcc4')); const { P, w, d, h, ox, oy } = S; const fy = oy + d; const pal = o.items || MIX;
    for (let y = fy + 2; y < fy + h - 2; y += 6) {
      P.hline(ox + 1, y + 5, w - 2, '#8c6040');
      for (let x = ox + 2; x < ox + w - 3;) { const n = hh(x, y), c = pick(pal, x, y); const t = n < 0.3 ? 'mug' : n < 0.55 ? 'vase' : n < 0.8 ? 'plate' : 'box';
        if (t === 'mug') { P.rect(x, y + 2, 2, 3, c); P.set(x + 2, y + 3, c); x += 4; } else if (t === 'vase') { P.rect(x, y + 1, 2, 4, c); P.set(x, y, shade(c, 4)); x += 3; } else if (t === 'plate') { P.rect(x, y + 1, 3, 4, '#f3ede2'); P.set(x + 1, y + 2, c); x += 4; } else { P.rect(x, y + 2, 4, 3, c); P.hline(x, y + 2, 4, shade(c, 4)); x += 5; } }
    }
    if (tall(S)) P.frect(ox + 1, oy + 1, w - 2, d - 2, (x, y) => (y % 4 === 0 ? '#8c6040' : hh(x, y) < 0.55 ? pick(pal, x, y >> 1) : null));
    return done(S);
  },
  // the donations corner: black bin bags, a striped laundry bag and a cardboard box
  donbin(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.2, 4); const { P, w, d, h, ox, oy } = S; const fy = oy + d;
    const bag = (x, y, bw, bh, c, hi) => { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const u = (i + 0.5) / bw * 2 - 1, v = (j + 0.5) / bh * 2 - 1; if (u * u + v * v <= 1) P.set(x + i, y + j, u + v < -0.7 ? hi : c); } P.set(x + (bw >> 1), y - 1, hi); };
    P.rect(ox + w - 9, fy - 2, 8, h - 2, '#b0825a'); P.hline(ox + w - 9, fy - 2, 8, '#d2a656'); P.rect(ox + w - 8, fy + 1, 6, 2, '#f3ede2'); // box with a label
    bag(ox, fy - 2, 9, Math.max(6, h - 4), '#26282c', '#5d656f');
    bag(ox + 5, fy + 1, 8, Math.max(6, h - 6), '#33363b', '#6f7780');
    bag(ox + 2, oy + 1, 8, Math.min(d, 7), '#3a5a8a', '#6f9ac8'); for (let x = ox + 3; x < ox + 9; x += 2) P.vline(x, oy + 2, Math.min(d, 7) - 2, '#e9e6e0'); // striped laundry bag
    return done(S);
  },
  mirror(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 1.9, 0); const { P, w, d, h, ox, oy } = S; const fy = oy + d; const F = o.col || '#c9a46a';
    if (tall(S)) { P.rect(ox, oy, w, d, F); P.rect(ox + 1, oy + 1, Math.max(1, w - 2), d - 2, '#a9d2dc'); P.rect(ox, fy, w, h, shade(F, 1)); return done(S); }
    P.rect(ox, fy, w, h, F); P.rect(ox + 1, fy + 1, w - 2, h - 2, '#a9d2dc'); for (let k = 0; k < w + h; k += 7) for (let t = 0; t < 3; t++) P.set(ox + 2 + k - t, fy + 2 + t, '#e9f6fa');
    P.rect(ox, oy, w, d, shade(F, 3));
    return done(S);
  },
  // a display table of folded stacks (or bric-a-brac, or a sorting heap at the back)
  tablefold(wM, dM, o) {
    const S = mk(wM, dM, o.h ?? 0.85, 4); const { P, w, d, h, ox, oy } = S; const fy = oy + d; const pal = o.items || MIX; const T = ramp(o.col || '#c9a46a');
    P.rect(ox, oy, w, d, T[3]); P.hline(ox, oy, w, T[4]); P.rect(ox, fy, w, 2, T[1]); for (const x of [ox + 1, ox + w - 3]) P.rect(x, fy + 2, 2, h - 2, T[1]);
    if (o.sorting) { P.frect(ox + 1, oy - 3, w - 2, d + 1, (x, y) => (hh(x, y) < 0.6 ? pick(pal, x >> 1, y >> 1) : null)); return done(S); }
    for (let x = ox + 2; x < ox + w - 5; x += 7) for (let y = oy + 1; y < oy + d - 3; y += 5) {
      const c = pick(pal, x, y);
      if (o.bric) { P.rect(x, y - 2, 3, 4, c); P.set(x, y - 2, shade(c, 4)); P.rect(x + 3, y + 1, 2, 2, '#f3ede2'); }
      else { for (let k = 0; k < 3; k++) { P.rect(x, y - k, 5, 3, shade(c, 2 + (k & 1))); P.hline(x, y - k, 5, shade(c, 3)); } }
    }
    return done(S);
  },
};
