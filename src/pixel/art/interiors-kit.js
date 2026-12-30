import { signLetters } from './sign-letters.js';
// interiors-kit.js — floors, wall faces and furniture sprites for Smallville-style cutaway interiors.
//
// floorFill(P, x, y, w, h, kind, col)   kind: 'wood'|'darkwood'|'tile'|'check'|'carpet'|'setts'|'concrete'|
//                                       'flags'|'lino'; pattern in the plan (16 px = 1 m)
// rug(P, x, y, w, h, col, edge)         patterned rug with a border
// furn(kind, wM, dM, o) -> { P, G, w, h, ax, ay }   one piece of furniture as a 3/4 sprite: plan wM × dM metres
//   seen from above (top face) plus its south face (o.h metres tall). Anchor = south-edge centre on the floor.
//   kinds: counter, shelf, books, table, chair, stool, sofa, armchair, bed, bath, toilet, basin, fridge, cooker,
//   tv, plant, fire, piano, pew, desk, teacher, altar, font, organ, treadmill, weights, bench, rack, stall,
//   wardrobe, lamp, crates, papers, scales, clinic, vault, cabinet, computer; interiors-kit2.js adds oven, prover,
//   fryer, sacks, chiller, freezer, magrack, spinner, kennel, exam, atm, rope, lockers, mat, bike, rower, squat, cooler,
//   display, noticeboard, statue, arcade, barrels. Counter deco: espresso till cakes loaves glass pumps fryer stall papers
//   screen sink hob kettle monitor sweets lottery; table deco: tea pint lamp books dough papers
//   o: { col, top, h, dir: 'down'|'up'|'left'|'right' (which way a seat faces), deco, items, seed, label }
import { RAMP, LIGHT, rng } from './palette.js';
import { K, Pix, ramp, rampU, text, textW, cint } from './buildings-kit.js';
import { tableware } from './tableware.js';
import { EXTRA } from './interiors-kit2.js'; // more kinds (ovens, fryers, kennels, ATMs, lockers...): see interiors-kit2.js

export const hh = (a, b) => { let h = (a * 2654435761 + b * 340573321) | 0; h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const BOOKS = ['#9b4558', '#2f6f7a', '#d2a656', '#4d6890', '#6b7f66', '#c2593b', '#e6d8b8', '#5b3a6b'];
export const GOODS = ['#e85d4a', '#f2b632', '#6fa8dc', '#7fbf5a', '#f3ede2', '#b065c9', '#f06aa0', '#e9a77b'];

export function floorFill(P, x, y, w, h, kind, col) {
  const R = rampU(col);
  const f = {
    wood: (i, j) => { const r = Math.floor(j / 5), v = j % 5; if (v === 4) return R[1]; const u = (i + r * 19) % 37; if (u === 0) return R[1]; return hh(Math.floor((i + r * 19) / 37), r) < 0.3 ? R[3] : R[2]; },
    darkwood: (i, j) => { const r = Math.floor(j / 4), v = j % 4; if (v === 3) return R[0]; return (i + r * 13) % 29 === 0 ? R[0] : hh(Math.floor((i + r * 13) / 29), r) < 0.3 ? R[1] : R[2]; },
    tile: (i, j) => (i % 12 === 0 || j % 12 === 0 ? R[1] : (i + j) % 23 === 0 ? R[4] : R[3]),
    check: (i, j) => ((Math.floor(i / 8) + Math.floor(j / 8)) & 1 ? R[1] : R[3]),
    carpet: (i, j) => (hh(i, j) < 0.06 ? R[1] : hh(j, i) < 0.04 ? R[3] : R[2]),
    setts: (i, j) => { const r = Math.floor(j / 6); const u = (i + (r & 1) * 4) % 8; return j % 6 === 5 || u === 0 ? R[1] : hh(Math.floor((i + (r & 1) * 4) / 8), r) < 0.2 ? R[3] : R[2]; },
    concrete: (i, j) => (i % 48 === 0 || j % 48 === 0 ? R[1] : hh(i, j) < 0.03 ? R[3] : R[2]),
    flags: (i, j) => { const r = Math.floor(j / 14); const u = (i + (r & 1) * 10) % 20; return j % 14 === 0 || u === 0 ? R[1] : hh(Math.floor((i + (r & 1) * 10) / 20), r) < 0.3 ? R[3] : R[2]; },
    lino: (i, j) => ((Math.floor(i / 6) + Math.floor(j / 6)) & 1 ? R[2] : R[3]),
  }[kind] || ((i, j) => R[2]);
  P.frect(x, y, w, h, (X, Y) => f(X - x, Y - y));
}

export function rug(P, x, y, w, h, col, edge = '#e9c98f') {
  const R = ramp(col), E = ramp(edge); x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  P.rect(x, y, w, h, E[2]); P.rect(x + 2, y + 2, w - 4, h - 4, R[2]);
  P.frect(x + 4, y + 4, w - 8, h - 8, (i, j) => { const u = (i - x) % 8, v = (j - y) % 8; return (u === v || u === 7 - v) ? R[3] : R[2]; });
  P.rect(x + 2, y + 2, w - 4, 1, R[1]);
  for (let i = x; i < x + w; i += 2) { P.set(i, y - 1, E[3]); P.set(i, y + h, E[3]); }
}

// ── furniture ────────────────────────────────────────────────────────────────
export function mk(wM, dM, hM, top = 0) { const w = Math.max(3, Math.round(wM * 16)), d = Math.max(2, Math.round(dM * 16)), h = Math.max(1, Math.round(hM * K)); const P = new Pix(w + 2, d + h + top + 2), G = new Pix(w + 2, d + h + top + 2); return { P, G, w, d, h, ox: 1, oy: 1 + top, W: w + 2, H: d + h + top + 2 }; }
export function slab(S, R, o = {}) { const { P, w, d, h, ox, oy } = S; P.rect(ox, oy, w, d, R[3]); P.hline(ox, oy, w, R[4]); P.vline(ox, oy, d, R[4]); P.vline(ox + w - 1, oy, d, R[2]); P.rect(ox, oy + d, w, h, R[o.face ?? 2]); P.vline(ox + w - 1, oy + d, h, R[1]); P.hline(ox, oy + d, w, R[1]); if (h > 3) P.hline(ox, oy + d + h - 1, w, R[0]); }
export function done(S) { S.P.outline((v) => { const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255; return (0xff000000 | (Math.round(b * 0.45 + 18) << 16) | (Math.round(g * 0.42 + 12) << 8) | Math.round(r * 0.42 + 14)) >>> 0; }); return { P: S.P, G: S.G.any() ? S.G : null, w: S.W, h: S.H, ax: Math.round(S.W / 2), ay: S.H - 1 }; }

// Warm oak trim, brass rails and individual cakes, all within the existing
// display case. The under-shelf lamps share the counter's old glow sheet.
function displayCase(S,loaves){
  const {P,G,w,d,ox,oy,h}=S;
  const x0=ox+Math.round(w*.25),x1=ox+Math.round(w*.75),len=x1-x0;
  const y=oy+d-1;
  P.rect(x0,oy-4,len,d+4,'#705340');
  P.rect(x0+1,oy-3,len-2,d+1,'#548080');
  P.hline(x0+1,oy-3,len-2,'#fbf5d6');
  P.hline(x0+2,oy-2,len-4,'#ffdb94');
  for(let x=x0+4,i=0;x+8<x1;x+=11,i++){
    P.rect(x-1,y-6,10,5,'#dec398');P.hline(x-1,y-2,10,'#f7eed5');
    const top=loaves?'#f3bf68':['#fff5de','#f28a87','#8b4732'][i%3];
    P.rect(x,y-7,8,4,'#71402b');P.hline(x,y-6,8,'#e6a555');
    P.hline(x+1,y-5,6,loaves?'#c78439':'#fff2d2');
    P.rect(x+1,y-8,6,2,top);
    for(let j=1;j<7;j+=3)P.rect(x+j,y-9,2,2,loaves?'#fff0b1':'#bb3931');
    if(i%2)P.hline(x,y-1,4,'#f9eee0');
  }
  for(let x=x0+2;x<x1-5;x+=20){
    P.vline(x,oy-3,d+2,'#edd498');P.vline(x+1,oy-2,d+1,'#936440');
    P.hline(x+2,oy,4,'#c7ede0');
  }
  P.hline(x0,y,len,'#d5a151');
  P.hline(ox+1,y+2,w-2,'#986a45');
  P.hline(ox+1,y+h-1,w-2,'#895737');
  G.rect(x0+1,oy-3,len-2,2,LIGHT.windowHot);
  G.rect(x0+2,oy-1,len-4,d,'#4a2b13');
  if(!loaves&&x0-ox>31){
    for(let i=0;i<2;i++){
      const x=ox+17+i*7;
      P.hline(x,y-2,7,'#704731');P.rect(x+1,y-6,4,4,'#fdf3dd');
      P.hline(x+1,y-5,4,'#297478');P.vline(x+5,y-5,2,'#fdf3dd');
    }
  }
}

export function furn(kind, wM, dM, o = {}) {
  if (EXTRA[kind]) return EXTRA[kind](wM, dM, o);
  const col = o.col || '#8c6040'; const R = ramp(col); const T = ramp(o.top || col); const r = rng(o.seed || 7);
  let S;
  switch (kind) {
    case 'counter': case 'cabinet': {
      S = mk(wM, dM, o.h ?? 1.05, 8); slab(S, R); const { P, G, w, d, ox, oy } = S;
      P.rect(ox, oy, w, d, T[3]); P.hline(ox, oy, w, T[4]); P.hline(ox, oy + d - 1, w, T[1]);
      for (let x = ox + 6; x < ox + w - 2; x += 10) P.vline(x, oy + d + 2, S.h - 4, R[1]);
      const deco = o.deco || [];
      for (const dc of [].concat(deco)) {
        if (dc === 'espresso') { const x = ox + 4, y = oy + 1; P.rect(x, y - 6, 12, 9, '#c3cbd2'); P.hline(x, y - 6, 12, '#e9ecef'); P.rect(x + 2, y - 3, 3, 3, '#262a30'); P.rect(x + 7, y - 3, 3, 3, '#262a30'); P.set(x + 3, y + 1, '#6b4530'); G.rect(x + 1, y - 5, 2, 1, '#ff7a3a'); }
        if (dc === 'till') { const x = ox + w - 14, y = oy + 1; P.rect(x, y - 5, 10, 7, '#3d434b'); P.rect(x + 1, y - 4, 8, 3, '#7fbf5a'); P.hline(x, y + 1, 10, '#262a30'); G.rect(x + 1, y - 4, 8, 3, '#9fe08a'); }
        if ((dc==='cakes'||dc==='loaves')&&w>=56&&d>=8)displayCase(S,dc==='loaves');
        else if (dc === 'cakes' || dc === 'loaves' || dc === 'glass') { const x0 = ox + Math.round(w * 0.25), x1 = ox + Math.round(w * 0.75); P.rect(x0, oy - 4, x1 - x0, d + 4, '#d6eef2'); P.rect(x0 + 1, oy - 3, x1 - x0 - 2, d + 2, '#8fbccb'); for (let x = x0 + 2; x < x1 - 2; x += 4) { P.rect(x, oy + 1, 3, 2, dc === 'loaves' ? '#d2a656' : ['#f6c9c6', '#e9c98f', '#8c6040', '#fff8e6'][(x >> 2) & 3]); } G.rect(x0 + 1, oy - 3, x1 - x0 - 2, 2, LIGHT.windowHot); }
        if (dc === 'pumps') for (let x = ox + 6; x < ox + w - 4; x += 14) { P.rect(x, oy - 7, 2, 8, '#d2a656'); P.rect(x - 1, oy - 9, 4, 3, ['#7a2430', '#1f3a5f', '#2f5d46'][(x >> 4) % 3]); }
        if (dc === 'fryer') { for (let x = ox + 4; x < ox + w - 10; x += 24) { P.rect(x, oy + 1, 20, d - 2, '#8a939d'); P.rect(x + 2, oy + 2, 16, d - 4, '#d2a656'); G.rect(x + 2, oy + 2, 16, d - 4, '#f0b050'); } }
        if (dc === 'stall') { for (let x = ox + 2; x < ox + w - 2; x += 5) { const c = GOODS[Math.floor(r() * GOODS.length)]; P.rect(x, oy + 2, 4, d - 4, c); P.set(x + 1, oy + 2, '#fff8e6'); } }
        if (dc === 'papers') for (let k = 0; k < 4; k++) { P.rect(ox + 3 + k * 6, oy + 2, 5, d - 4, k & 1 ? '#f3ede2' : '#e2d9c8'); P.hline(ox + 4 + k * 6, oy + 4, 3, '#14181f'); }
        if (dc === 'screen') { P.rect(ox + 2, oy - 12, w - 4, 10, '#8fbccb'); P.hline(ox + 2, oy - 12, w - 4, '#d6eef2'); for (let x = ox + 20; x < ox + w; x += 56) P.vline(x, oy - 12, 10, '#5d656f'); }
        if (dc === 'sink') { P.rect(ox + 6, oy + 2, 14, d - 4, '#c3cbd2'); P.rect(ox + 8, oy + 3, 10, d - 6, '#8a939d'); P.set(ox + 13, oy + 1, '#5d656f'); }
        if (dc === 'hob') { const x = ox + w - 24; P.rect(x, oy + 1, 16, d - 2, '#262a30'); for (const [a, b] of [[3, 3], [10, 3], [3, d - 6], [10, d - 6]]) { P.rect(x + a, oy + b, 3, 3, '#5d656f'); } }
        if (dc === 'monitor') { const x = ox + Math.round(w / 2) - 5, y = oy + 1; P.rect(x, y - 7, 10, 7, '#262a30'); P.rect(x + 1, y - 6, 8, 5, '#6fa8dc'); P.rect(x + 4, y, 2, 2, '#3d434b'); G.rect(x + 1, y - 6, 8, 5, '#9fd8ff'); }
        if (dc === 'sweets') for (let x = ox + 3; x < ox + w - 4; x += 5) { P.rect(x, oy - 3, 4, 5, '#d6eef2'); P.rect(x, oy - 1, 4, 3, GOODS[(x >> 2) % GOODS.length]); P.hline(x, oy - 4, 4, '#c2593b'); }
        if (dc === 'lottery') { const x = ox + 3, y = oy + 1; P.rect(x, y - 6, 7, 7, '#e85d4a'); P.rect(x + 1, y - 5, 5, 3, '#f2b632'); }
        if (dc === 'kettle') { P.rect(ox + w - 10, oy - 3, 6, 5, '#c2593b'); P.set(ox + w - 4, oy - 2, '#c2593b'); }
      }
      break;
    }
    case 'shelf': case 'books': case 'wardrobe': case 'fridge': case 'rack': {
      S = mk(wM, dM, o.h ?? 2.0, 4); slab(S, R); const { P, G, w, d, h, ox, oy } = S; const fy = oy + d;
      if (kind === 'wardrobe' || kind === 'fridge') { P.vline(ox + Math.floor(w / 2), fy + 2, h - 3, R[1]); P.set(ox + Math.floor(w / 2) - 2, fy + Math.floor(h / 2), '#d2a656'); P.set(ox + Math.floor(w / 2) + 1, fy + Math.floor(h / 2), '#d2a656'); if (kind === 'fridge') P.rect(ox + 2, fy + 3, 2, 6, '#c3cbd2'); break; }
      const pal = kind === 'books' ? BOOKS : o.items || GOODS;
      for (let y = fy + 2; y < fy + h - 2; y += 6) { P.hline(ox + 1, y + 5, w - 2, R[0]); for (let x = ox + 2; x < ox + w - 2; x++) { const n = hh(x, y + (o.seed || 1)); if (n < 0.15) continue; const c = pal[Math.floor(n * 97) % pal.length]; const t = kind === 'books' ? 4 + (n > 0.6 ? 1 : 0) : 3; P.vline(x, y + 5 - t, t, c); } }
      if (kind === 'books' || kind === 'shelf' || kind === 'rack') { const vert = d > w; P.frect(ox + 1, oy + 1, w - 2, d - 2, (x, y) => { const u = vert ? y : x, v = vert ? x - ox : y - oy; const mid = vert ? Math.floor(w / 2) : Math.floor(d / 2); if (v === mid) return R[0]; const n = hh(u >> 1, v + (o.seed || 1)); return n < 0.12 ? R[1] : pal[Math.floor(n * 89) % pal.length]; }); }
      if (o.glow) G.rect(ox + 1, fy + 1, w - 2, h - 2, o.glow);
      break;
    }
    case 'table': {
      S = mk(wM, dM, o.h ?? 0.75, 2); const { P, G, w, d, h, ox, oy } = S; const C = ramp(o.cloth || col);
      if (o.round) { for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const u = (i + 0.5) / w * 2 - 1, v = (j + 0.5) / d * 2 - 1; if (u * u + v * v <= 1) P.set(ox + i, oy + j, u + v < -0.6 ? C[4] : C[3]); } P.rect(ox + Math.floor(w / 2) - 1, oy + d - 1, 3, h, R[1]); P.rect(ox + Math.floor(w / 2) - 3, oy + d + h - 2, 7, 2, R[0]); }
      else { P.rect(ox, oy, w, d, C[3]); P.hline(ox, oy, w, C[4]); P.rect(ox, oy + d, w, 2, C[1]); for (const x of [ox + 1, ox + w - 3]) P.rect(x, oy + d + 2, 2, h - 2, R[1]); }
      if (o.room) tableware(S,o.room,o.setting);
      if (o.deco === 'tea' && !['cafe','home','nell_home'].includes(o.room)) { P.rect(ox + 3, oy + 2, 3, 3, '#f3ede2'); P.rect(ox + w - 7, oy + d - 6, 3, 3, '#f3ede2'); P.set(ox + 4, oy + 3, '#8c6040'); }
      if (o.deco === 'pint' && o.room !== 'pub') { P.rect(ox + 3, oy + 2, 2, 3, '#d2a656'); P.set(ox + 3, oy + 2, '#fff8e6'); P.rect(ox + w - 6, oy + d - 5, 2, 3, '#3a2a22'); }
      if (o.deco === 'lamp') { P.rect(ox + w / 2 - 1, oy + 1, 3, 3, '#7fbf5a'); G.rect(ox + w / 2 - 1, oy + 1, 3, 3, '#d8f0a8'); }
      if (o.deco === 'books') { P.rect(ox + 4, oy + 2, 6, 4, '#9b4558'); P.rect(ox + w - 12, oy + 3, 5, 4, '#2f6f7a'); }
      if (o.deco === 'dough') { P.frect(ox + 2, oy + 1, w - 4, d - 2, (x, y) => (hh(x, y) < 0.25 ? '#fff8e6' : null)); for (let x = ox + 4; x < ox + w - 5; x += 7) { P.rect(x, oy + 2 + ((x >> 3) & 1), 4, 3, '#f3e4c4'); P.hline(x + 1, oy + 2 + ((x >> 3) & 1), 2, '#fffaf0'); } }
      if (o.deco === 'papers') { P.rect(ox + 3, oy + 2, 7, 5, '#f3ede2'); P.rect(ox + w - 11, oy + 2, 7, 5, '#e2d9c8'); P.hline(ox + 4, oy + 4, 5, '#4d6890'); }
      void G; break;
    }
    case 'chair': case 'stool': {
      const stool = kind === 'stool'; S = mk(0.5, 0.5, stool ? 0.7 : 0.45, stool ? 0 : 10); const { P, w, d, h, ox, oy } = S; const dir = o.dir || 'down';
      if (stool) { P.rect(ox, oy, w, d, R[3]); P.hline(ox, oy, w, R[4]); P.rect(ox + 3, oy + d, 2, h, '#8a939d'); P.hline(ox + 1, oy + d + h - 3, w - 2, '#8a939d'); break; }
      P.rect(ox, oy, w, d, R[3]); P.hline(ox, oy, w, R[4]); P.rect(ox, oy + d, w, 2, R[1]); P.rect(ox + 1, oy + d + 2, 1, h - 2, R[0]); P.rect(ox + w - 2, oy + d + 2, 1, h - 2, R[0]);
      if (dir === 'down') { P.rect(ox, oy - 9, w, 9, R[2]); P.hline(ox, oy - 9, w, R[3]); P.rect(ox + 2, oy - 7, w - 4, 4, R[1]); }
      else if (dir === 'up') { P.rect(ox, oy + d - 3, w, 3, R[1]); P.rect(ox, oy + d - 12, w, 9, R[2]); P.hline(ox, oy + d - 12, w, R[3]); }
      else { const x = dir === 'left' ? ox + w - 2 : ox; P.rect(x, oy - 9, 2, d + 9, R[1]); P.vline(x, oy - 9, d + 9, R[2]); }
      break;
    }
    case 'sofa': case 'armchair': {
      S = mk(wM, dM, 0.45, 10); const { P, w, d, h, ox, oy } = S; const dir = o.dir || 'down'; slab(S, R);
      const cush = ramp(o.cush || col);
      if (dir === 'down') { P.rect(ox, oy - 8, w, 10, R[2]); P.hline(ox, oy - 8, w, R[3]); P.rect(ox, oy, 4, d, R[2]); P.rect(ox + w - 4, oy, 4, d, R[1]); P.rect(ox + 4, oy + 2, w - 8, d - 2, cush[3]); for (let x = ox + 4 + Math.floor((w - 8) / 2); x < ox + w - 4; x += 99) P.vline(x, oy + 2, d - 2, cush[1]); }
      else if (dir === 'up') { P.rect(ox, oy + d - 6, w, 6, R[1]); P.rect(ox + 3, oy + 1, w - 6, d - 7, cush[3]); }
      else { const bx = dir === 'left' ? ox + w - 6 : ox; P.rect(bx, oy - 8, 6, d + 8, R[2]); P.hline(bx, oy - 8, 6, R[3]); P.rect(dir === 'left' ? ox + 1 : ox + 7, oy + 4, w - 8, d - 8, cush[3]); P.rect(ox, oy, w, 4, R[2]); P.rect(ox, oy + d - 4, w, 4, R[1]); }
      if (o.cushion) P.rect(ox + 6, oy + 3, 5, 4, o.cushion);
      break;
    }
    case 'bed': case 'clinic': {
      S = mk(wM, dM, 0.55, 6); const { P, w, d, ox, oy } = S; slab(S, ramp(kind === 'clinic' ? '#c3cbd2' : '#6b4530'));
      const B = ramp(o.blanket || (kind === 'clinic' ? '#bfe6dc' : '#3f8f94')); const pw = Math.round(d * 0.24);
      P.rect(ox, oy - 6, w, 7, kind === 'clinic' ? '#8a939d' : '#6b4530'); P.hline(ox, oy - 6, w, kind === 'clinic' ? '#c3cbd2' : '#8c6040');
      P.rect(ox + 1, oy + 1, w - 2, d - 2, '#fffaf0');
      const n = w > 22 ? 2 : 1; for (let k = 0; k < n; k++) { const px = ox + 2 + k * Math.floor((w - 4) / n); P.rect(px, oy + 2, Math.floor((w - 4) / n) - 2, pw - 1, '#f3ede2'); P.hline(px, oy + pw, Math.floor((w - 4) / n) - 2, '#c9bfae'); }
      P.rect(ox, oy + pw + 2, w, d - pw - 2, B[2]); P.hline(ox, oy + pw + 2, w, B[3]); P.rect(ox, oy + pw + 2, w, 2, '#fffaf0'); for (let y = oy + pw + 6; y < oy + d; y += 5) P.hline(ox + 1, y, w - 2, B[1]);
      break;
    }
    case 'bath': { S = mk(wM, dM, 0.55); slab(S, ramp('#f4f4f0')); const { P, w, d, ox, oy } = S; P.rect(ox + 2, oy + 2, w - 4, d - 4, '#9fd3e0'); P.hline(ox + 2, oy + 2, w - 4, '#c3cbd2'); P.set(ox + 3, oy + Math.floor(d / 2), '#c3cbd2'); break; }
    case 'toilet': { S = mk(0.45, 0.6, 0.42, 8); const { P, w, d, ox, oy } = S; P.rect(ox, oy - 8, w, 9, '#f4f4f0'); P.hline(ox, oy - 8, w, '#ffffff'); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const u = (i + 0.5) / w * 2 - 1, v = (j + 0.5) / d * 2 - 1; if (u * u + v * v <= 1) P.set(ox + i, oy + j, u * u + v * v < 0.35 ? '#9fd3e0' : '#f4f4f0'); } P.rect(ox + 2, oy + d, w - 4, S.h, '#e2e2dc'); break; }
    case 'basin': { S = mk(0.6, 0.45, 0.85, 12); const { P, w, d, ox, oy } = S; P.rect(ox + 1, oy - 12, w - 2, 10, '#cad6d9'); P.hline(ox + 1, oy - 12, w - 2, '#e9f2f2'); P.rect(ox, oy, w, d, '#f4f4f0'); P.rect(ox + 2, oy + 1, w - 4, d - 3, '#9fd3e0'); P.rect(ox + w / 2 - 1, oy + d, 3, S.h, '#e2e2dc'); break; }
    case 'cooker': { S = mk(wM, dM, 0.9, 4); slab(S, ramp('#e8e2d4')); const { P, G, w, d, ox, oy } = S; P.rect(ox + 1, oy + 1, w - 2, d - 2, '#262a30'); for (const [a, b] of [[3, 2], [w - 7, 2], [3, d - 6], [w - 7, d - 6]]) P.rect(ox + a, oy + b, 4, 4, '#5d656f'); P.rect(ox + 2, oy + d + 3, w - 4, S.h - 6, '#3d434b'); G.rect(ox + 3, oy + 2, 2, 2, '#ff6a3a'); break; }
    case 'tv': {
      // The set on Alma Terrace faces east across a long, narrow unit.
      const side=dM>wM;
      S = mk(wM, dM, 0.55, side?0:14); slab(S, ramp('#6b4530'));
      const { P, G, w, d, ox, oy } = S;
      if (side) {
        P.rect(ox,oy+2,w,d-4,'#14181f');
        P.rect(ox+2,oy+4,w-3,d-8,'#315367');
        P.vline(ox+2,oy+5,d-10,'#77a4ae');
        P.hline(ox+4,oy+5,2,'#b9d3de');
        G.rect(ox+2,oy+4,w-3,d-8,'#6c9fb9');
        G.vline(ox+2,oy+5,d-10,'#a6deec');
        G.rect(ox+3,oy+Math.floor(d/2),w-4,4,'#f2cda5');
        G.rect(ox+3,oy+d-8,w-4,2,'#fff2d4');
        P.set(ox+w-2,oy+d-4,'#e37a50');
      } else {
        P.rect(ox + 3, oy - 14, w - 6, 12, '#14181f'); P.rect(ox + 4, oy - 13, w - 8, 10, '#2d4a5e');
        G.rect(ox + 4, oy - 13, w - 8, 10, '#9fd8ff'); P.rect(ox + w / 2 - 2, oy - 2, 4, 2, '#14181f');
      }
      break;
    }
    case 'plant': { S = mk(0.45, 0.45, 0.35, 12); const { P, w, d, ox, oy } = S; P.rect(ox + 1, oy + 2, w - 2, d + S.h - 2, '#b8613f'); P.hline(ox + 1, oy + 2, w - 2, '#d47f55'); const F = RAMP.foliage; for (let k = 0; k < 26; k++) { const a = r() * Math.PI * 2, rr = r() * 6; P.set(Math.round(ox + w / 2 + Math.cos(a) * rr), Math.round(oy - 2 + Math.sin(a) * rr * 0.9 - r() * 6), F[2 + Math.floor(r() * 3)]); } break; }
    case 'fire': { S = mk(wM, dM, 1.2, 4); slab(S, ramp('#e8dcc4')); const { P, G, w, d, h, ox, oy } = S; const fx = ox + 4, fw = w - 8, fy = oy + d + 3; P.rect(fx, fy, fw, h - 4, '#1d1a18'); P.rect(fx + 2, fy + h - 9, fw - 4, 4, '#ff8a3a'); P.rect(fx + 4, fy + h - 11, fw - 8, 2, '#ffc46a'); G.rect(fx + 1, fy + h - 12, fw - 2, 8, '#ff9a4a'); P.rect(ox - 1, oy - 1, w + 2, 3, '#5a3b28'); break; }
    case 'piano': { S = mk(wM, dM, 1.2, 2); slab(S, ramp('#2a2020')); const { P, w, d, ox, oy } = S; P.rect(ox + 1, oy + d - 4, w - 2, 3, '#f3ede2'); for (let x = ox + 2; x < ox + w - 1; x += 3) P.set(x, oy + d - 4, '#14181f'); break; }
    case 'pew': case 'bench': { S = mk(wM, dM, 0.45, kind === 'pew' ? 9 : 0); const { P, w, d, h, ox, oy } = S; const W = ramp(col); P.rect(ox, oy, w, d, W[3]); P.hline(ox, oy, w, W[4]); P.rect(ox, oy + d, w, 2, W[1]); for (const x of [ox, ox + w - 2]) P.rect(x, oy + d, 2, h, W[0]); if (kind === 'pew') { P.rect(ox, oy - 9, w, 9, W[2]); P.hline(ox, oy - 9, w, W[3]); } break; }
    case 'desk': { S = mk(wM, dM, 0.72, 2); const { P, w, d, h, ox, oy } = S; const W = ramp(col); P.rect(ox, oy, w, d, W[3]); P.hline(ox, oy, w, W[4]); P.rect(ox, oy + d, w, 3, W[1]); for (const x of [ox + 1, ox + w - 3]) P.rect(x, oy + d + 3, 2, h - 3, '#3d434b'); if (o.deco === 'computer') { P.rect(ox + w / 2 - 5, oy - 6, 10, 7, '#262a30'); P.rect(ox + w / 2 - 4, oy - 5, 8, 5, '#6fa8dc'); S.G.rect(ox + w / 2 - 4, oy - 5, 8, 5, '#9fd8ff'); } else if (o.deco !== false) { P.rect(ox + 3, oy + 2, 6, 4, '#f3ede2'); P.hline(ox + 4, oy + 3, 4, '#4d6890'); } break; }
    case 'treadmill': { S = mk(wM, dM, 0.3, 14); slab(S, ramp('#3a3d42')); const { P, G, w, d, ox, oy } = S; P.rect(ox + 2, oy + 3, w - 4, d - 4, '#1d1d1f'); for (let y = oy + 4; y < oy + d - 1; y += 3) P.hline(ox + 2, y, w - 4, '#2b2e33'); P.rect(ox, oy - 14, w, 4, '#1d1d1f'); P.rect(ox + 3, oy - 13, w - 6, 2, '#7fd0ff'); G.rect(ox + 3, oy - 13, w - 6, 2, '#7fd0ff'); P.vline(ox, oy - 12, 14, '#1d1d1f'); P.vline(ox + w - 1, oy - 12, 14, '#1d1d1f'); break; }
    case 'weights': { S = mk(wM, dM, 1.4, 2); slab(S, ramp('#1d1d1f')); const { P, w, d, h, ox, oy } = S; for (let y = oy + d + 3; y < oy + d + h - 3; y += 5) for (let x = ox + 2; x < ox + w - 3; x += 6) P.rect(x, y, 4, 3, ['#c2593b', '#2a7f86', '#e3b23c', '#5a5d62'][(x + y) % 4]); break; }
    case 'stall': { S = mk(wM, dM, 0.95, 20); slab(S, R); const { P, w, d, ox, oy } = S; const gp = o.items || GOODS; for (let x = ox + 2; x < ox + w - 2; x += 5) { P.rect(x, oy + 2, 4, d - 4, gp[Math.floor(r() * gp.length)]); P.set(x + 1, oy + 2, '#fff8e6'); } const A = ramp(o.awning || '#b3322a'); for (let x = ox - 1; x < ox + w + 1; x++) for (let y = oy - 20; y < oy - 10; y++) P.set(x, y, Math.floor((x - ox + 1) / 4) & 1 ? (y < oy - 16 ? '#fff8e6' : '#f4ead2') : (y < oy - 16 ? A[3] : A[2])); P.vline(ox, oy - 10, 10, '#4a2f22'); P.vline(ox + w - 1, oy - 10, 10, '#4a2f22'); break; }
    case 'altar': { S = mk(wM, dM, 1.0, 10); slab(S, ramp('#bfb49a')); const { P, G, w, d, ox, oy } = S; P.rect(ox - 1, oy, w + 2, 3, '#f1ece0'); P.rect(ox + w / 2, oy - 9, 1, 9, '#c9a646'); P.hline(ox + w / 2 - 3, oy - 6, 7, '#c9a646'); for (const x of [ox + 3, ox + w - 4]) { P.rect(x, oy - 6, 1, 6, '#f3ede2'); P.set(x, oy - 7, '#ffcf7a'); G.rect(x - 1, oy - 8, 3, 3, '#ffcf7a'); } break; }
    case 'font': { S = mk(wM, dM, 0.9, 2); const { P, w, d, ox, oy } = S; P.rect(ox + 3, oy + d - 2, w - 6, S.h + 2, '#bfb49a'); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const u = (i + 0.5) / w * 2 - 1, v = (j + 0.5) / d * 2 - 1; if (u * u + v * v <= 1) P.set(ox + i, oy + j, u * u + v * v < 0.4 ? '#9fd3e0' : '#d6cbb0'); } break; }
    case 'organ': { S = mk(wM, dM, 2.6, 4); slab(S, ramp('#5a3b28')); const { P, w, d, h, ox, oy } = S; for (let x = ox + 2; x < ox + w - 2; x += 3) { const ph = Math.round(h * (0.5 + 0.45 * Math.sin(((x - ox) / w) * Math.PI))); P.rect(x, oy + d + h - ph, 2, ph - 6, '#d2a656'); P.set(x, oy + d + h - ph, '#f8e6bc'); } break; }
    case 'lamp': { S = mk(0.35, 0.35, 1.5, 0); const { P, G, w, d, h, ox, oy } = S; P.vline(ox + Math.floor(w / 2), oy + 4, d + h - 6, '#c9a646'); P.rect(ox + 1, oy + d + h - 2, w - 2, 2, '#3a2a1c'); P.rect(ox, oy, w, 5, '#ffd9a0'); G.rect(ox - 1, oy - 1, w + 2, 7, '#ffd9a0'); break; }
    case 'crates': { S = mk(wM, dM, 0.6); slab(S, ramp('#8c6040')); const { P, w, d, ox, oy } = S; for (let x = ox + 1; x < ox + w - 2; x += 6) { P.rect(x, oy + 1, 5, d - 2, GOODS[(x >> 1) % GOODS.length]); P.set(x + 1, oy + 1, '#fff8e6'); } break; }
    case 'scales': { S = mk(0.8, 0.8, 0.1); slab(S, ramp('#9aa3a8')); S.P.rect(S.ox + 3, S.oy + 3, S.w - 6, 3, '#262a30'); S.P.rect(S.ox + 4, S.oy + 4, 4, 1, '#7fbf5a'); break; }
    case 'vault': { S = mk(wM, dM, 2.4, 0); slab(S, ramp('#6e6a65')); const { P, w, d, h, ox, oy } = S; const cx = ox + w / 2, cy = oy + d + h / 2; for (let a = 0; a < 60; a++) { const t = (a / 60) * Math.PI * 2; for (let rr = 0; rr < 11; rr++) P.set(Math.round(cx + Math.cos(t) * rr), Math.round(cy + Math.sin(t) * rr), rr > 9 ? '#c3cbd2' : rr > 3 ? '#8f9396' : '#5d656f'); } for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2 + 0.4; P.rect(Math.round(cx + Math.cos(t) * 6), Math.round(cy + Math.sin(t) * 6), 2, 2, '#d2a656'); } break; }
    default: { S = mk(wM, dM, o.h ?? 0.8); slab(S, R); }
  }
  return done(S);
}

// Wall pieces painted onto the north wall's inner face (px coordinates in the walls Pix).
export function wallDecor(P, G, kind, x, y, w, h, o = {}) {
  if (kind === 'window') { P.rect(x, y, w, h, '#f3ede2'); P.rect(x + 2, y + 2, w - 4, h - 4, '#8fbccb'); P.rect(x + 2, y + 2, w - 4, 3, '#d6eef2'); P.vline(x + Math.floor(w / 2), y + 2, h - 4, '#f3ede2'); P.hline(x + 2, y + Math.floor(h / 2), w - 4, '#f3ede2'); if (G) G.rect(x + 2, y + 2, w - 4, h - 4, '#9fb8ff'); }
  else if (kind === 'picture') { const C = ramp(o.col || '#e9c98f'); P.rect(x, y, w, h, '#8c6040'); P.rect(x + 1, y + 1, w - 2, h - 2, C[3]); P.rect(x + 2, y + Math.floor(h / 2), w - 4, Math.floor(h / 2) - 2, C[1]); P.set(x + w - 4, y + 3, '#fff8e6'); }
  else if (kind === 'board') { const bg = o.bg || '#2a3330'; P.rect(x, y, w, h, o.frame || '#8c6040'); P.rect(x + 1, y + 1, w - 2, h - 2, bg); let ty = y + 3; if (o.title) { const sign=signLetters(o.title,w-6); if(sign)sign(P,x+w/2,ty,o.accent||'#f0d9a4');else text(P, Math.round(x + w / 2 - textW(o.title.toUpperCase()) / 2), ty, o.title.toUpperCase(), o.accent || '#f0d9a4'); ty += 7; } for (const line of o.lines || []) { if (ty > y + h - 6) break; const s = line.split('|')[0].toUpperCase(); const sign=signLetters(s,w-6); if(sign){sign(P,x+w/2,ty,'#f3ede2'); ty+=6; continue;} let t = s; while (textW(t) > w - 6 && t.length > 1) t = t.slice(0, -1); text(P, x + 3, ty, t, '#f3ede2'); ty += 6; } }
  else if (kind === 'clock') { for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 18) P.set(x + i, y + j, i * i + j * j > 12 ? '#3a2a1c' : '#f3ede2'); P.vline(x, y - 3, 3, '#14181f'); P.hline(x, y, 3, '#14181f'); }
  else if (kind === 'blackboard') { P.rect(x, y, w, h, '#7a5a3a'); P.rect(x + 1, y + 1, w - 2, h - 2, '#24332d'); text(P, x + 4, y + 3, (o.text || 'A B C').toUpperCase(), '#e6e2da'); P.hline(x + 4, y + h - 5, Math.min(w - 8, 30), '#c9c1b0'); }
  void cint;
}
