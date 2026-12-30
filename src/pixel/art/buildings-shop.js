import { signLetters } from './sign-letters.js';
// buildings-shop.js — shopfronts, awnings and signage (sprite px coordinates, context B as in façade).
//
// shopfront(B, x0, x1, g, o)   ground-floor shopfront g metres tall: pilasters + consoles, fascia board
//                              with the name in pixel letters, display windows with goods, stall riser,
//                              recessed glass door at o.doorX, optional striped awning. Glow: windows + sign.
//   o: { frame, sign, fg, bg, awning (hex|null), doorX (px), goods: 'shop'|'cafe'|'pub'|'bakery'|'books'|
//        'chippy'|'news'|'plain', lit, seed, gold (gilded letters) }
// awning(B, x0, x1, y, col, depth)  striped canvas awning with scalloped valance
// signBoard(B, cx, y, w, h, s, o)   framed board with fitted text; returns the rect
// hangingSign(o) -> { frames: [Pix...], w, h }  swinging pub sign (3 frames) with an emblem
// ghostSign(B, x0, x1, y0, y1, s, col)       big faded painted letters on a side wall
import { RAMP, LIGHT } from './palette.js';
import { K, ramp, cint, text, textW, fitText, Pix, lerpC } from './buildings-kit.js';
import { win } from './buildings-facade.js';

const hh = (a, b) => { let h = (a * 2654435761 + b * 1597334677) | 0; h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const GOODS = { shop: ['#e85d4a', '#f2b632', '#6fa8dc', '#7fbf5a', '#f3ede2', '#b065c9'], books: ['#9b4558', '#2f6f7a', '#d2a656', '#4d6890', '#6b7f66', '#c2593b'], bakery: ['#d2a656', '#b0825a', '#e9c98f', '#8c6040'], news: ['#e85d4a', '#f2b632', '#f3ede2', '#6fa8dc', '#f06aa0'] };

export function signBoard(B, cx, y, w, h, s, o = {}) {
  const { P, G } = B; const x = Math.round(cx - w / 2); const bg = ramp(o.bg || '#1f3a5f');
  P.rect(x, y, w, h, bg[2]);
  if (o.border !== false) { const fr = ramp(o.frame || o.bg || '#1f3a5f'); P.hline(x, y, w, o.gold ? RAMP.gold[3] : fr[4]); P.hline(x, y + h - 1, w, o.gold ? RAMP.gold[1] : fr[0]); P.vline(x, y, h, o.gold ? RAMP.gold[3] : fr[3]); P.vline(x + w - 1, y, h, fr[0]); }
  const sign=signLetters(s,w-4,Math.max(5,h-2),o.big&&h>=13);
  if(sign){
    sign(P,cx,y+1,o.fg||'#f3ede2',o.shadow===false?null:bg[0]);
    if(o.lit&&G)sign(G,cx,y+1,o.glowCol||LIGHT.windowHot);
    return {x,y,w,h};
  }
  const ft = fitText(s, w - 4, o.big && h >= 13); const lh = 5 * ft.scale + 1; const total = ft.lines.length * lh - 1;
  let ty = Math.round(y + (h - total) / 2);
  for (const line of ft.lines) {
    const tw = textW(line, ft.scale); const tx = Math.round(cx - tw / 2);
    text(P, tx, ty, line, o.fg || '#f3ede2', { scale: ft.scale, shadow: o.shadow === false ? null : bg[0] });
    if (o.lit && G) text(G, tx, ty, line, o.glowCol || LIGHT.windowHot, { scale: ft.scale });
    ty += lh;
  }
  return { x, y, w, h };
}

export function awning(B, x0, x1, y, col, depth = 14) {
  const { P } = B; const A = ramp(col); const C = RAMP.cream; const w = x1 - x0;
  P.rect(x0 - 1, y, w + 2, 2, A[0]); P.hline(x0 - 1, y, w + 2, A[1]);
  for (let j = 2; j < depth; j++) {
    const val = j >= depth - 4; const lit = j < 5;
    for (let i = -1; i < w + 1; i++) {
      const stripe = Math.floor((i + 1) / 4) & 1;
      let c = stripe ? (lit ? C[4] : val ? C[2] : C[3]) : (lit ? A[3] : val ? A[1] : A[2]);
      if (j === depth - 1 && ((i + 1) % 4 === 1 || (i + 1) % 4 === 2)) continue; // scallop
      if (j === depth - 2 && (i + 1) % 4 === 0) c = stripe ? C[1] : A[0];
      P.set(x0 + i, y + j, c);
    }
  }
  P.hline(x0 - 1, y + depth - 4, w + 2, A[0]);
}

function display(B, x, y, w, h, kind, seed, lit) {
  const { P, G } = B; const Gl = RAMP.glass;
  P.frect(x, y, w, h, (i, j) => { const d = (i - x) - (j - y); return (d + 60) % 29 < 2 ? Gl[2] : j - y < 2 ? Gl[0] : Gl[1]; });
  if (lit && G) B.glowGlass = { x, y, w, h };
  const pal = GOODS[kind] || GOODS.shop;
  if (kind === 'cafe' || kind === 'pub') {
    // table + two heads and a pendant lamp behind the glass
    for (let tx = x + 4; tx < x + w - 8; tx += 14) {
      const by = y + h - 4; P.rect(tx, by - 3, 8, 1, '#f3ede2'); P.vline(tx + 4, by - 2, 3, '#6b4530');
      if (hh(tx, seed) > 0.4) { P.rect(tx - 2, by - 8, 3, 3, '#e9a77b'); P.rect(tx - 2, by - 5, 3, 4, CURT(hh(tx, 3))); }
      if (hh(tx, seed + 1) > 0.5) { P.rect(tx + 8, by - 8, 3, 3, '#b0825a'); P.rect(tx + 8, by - 5, 3, 4, CURT(hh(tx, 5))); }
      P.vline(tx + 4, y, 3, '#14181f'); P.rect(tx + 3, y + 3, 3, 2, '#d2a656'); if (G) G.rect(tx + 3, y + 3, 3, 2, LIGHT.windowHot);
    }
    return;
  }
  if (kind === 'chippy') { P.rect(x + 2, y + h - 7, w - 4, 5, '#c3cbd2'); P.hline(x + 2, y + h - 7, w - 4, '#e9ecef'); for (let i = x + 4; i < x + w - 4; i += 5) P.rect(i, y + h - 6, 3, 2, '#e9c98f'); if (G) G.rect(x + 2, y + h - 7, w - 4, 2, LIGHT.windowHot); return; }
  if (kind === 'plain') return;
  // shelves of goods
  for (let sy = y + 3; sy < y + h - 2; sy += 5) {
    P.hline(x + 1, sy + 3, w - 2, '#8c6040');
    for (let i = x + 2; i < x + w - 2; i++) { const n = hh(i, sy * 7 + seed); if (n < 0.25) continue; const c = pal[Math.floor(n * pal.length) % pal.length]; P.set(i, sy + 2, c); if (n > 0.55) P.set(i, sy + 1, c); }
  }
}
const CURT = (n) => ['#c96b7c', '#3f8f94', '#d2a656', '#6b7f66', '#4d6890'][Math.floor(n * 5)];

export function shopfront(B, x0, x1, g, o = {}) {
  const { P } = B; const Fr = ramp(o.frame || '#1f3a5f'); const yT = Math.round(B.yG - g * K), yG = B.yG; const w = x1 - x0;
  const fasciaH = Math.max(11, Math.round(0.95 * K)); const yF = yT, yW = yT + fasciaH; const riser = 6;
  // pilasters with consoles
  for (const px of [x0, x1 - 4]) { P.rect(px, yT, 4, yG - yT, Fr[2]); P.vline(px, yT, yG - yT, Fr[3]); P.vline(px + 3, yT, yG - yT, Fr[1]); P.rect(px - 1, yF - 2, 6, 4, Fr[3]); P.hline(px - 1, yF - 2, 6, Fr[4]); P.rect(px, yG - 4, 4, 4, Fr[1]); }
  // fascia + cornice lip
  P.rect(x0, yF - 3, w, 3, Fr[3]); P.hline(x0, yF - 3, w, Fr[4]); P.hline(x0, yF - 1, w, Fr[1]);
  const sb = signBoard(B, (x0 + x1) / 2, yF, w - 8, fasciaH, o.sign || '', { bg: o.bg || o.frame || '#1f3a5f', fg: o.fg || '#f3ede2', gold: o.gold, lit: o.lit, border: true });
  // windows + door
  const dw = 16, dx = Math.round(o.doorX ?? (x0 + x1) / 2), dl = dx - dw / 2, dr = dx + dw / 2;
  const yWin = yW + 1, hWin = yG - riser - yWin;
  for (const [a, b] of [[x0 + 4, dl - 1], [dr + 1, x1 - 4]]) {
    if (b - a < 4) continue;
    if (B.out) (B.out.glazing ||= []).push({ x:a+1, y:yWin, w:b-a-2, h:hWin-1, display:true });
    P.rect(a, yWin - 1, b - a, hWin + 1, Fr[2]);
    display(B, a + 1, yWin, b - a - 2, hWin - 1, o.goods || 'shop', o.seed || 1, o.lit);
    if (B.glowGlass && B.G) { const r = B.glowGlass, g1 = cint(RAMP.glass[1]), g0 = cint(RAMP.glass[0]), g2 = cint(RAMP.glass[2]), wv = cint(LIGHT.window), hv = cint(LIGHT.windowHot); for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) { const v = B.P.get(i, j); if (v === g1 || v === g0) B.G.set(i, j, j < r.y + r.h * 0.4 ? hv : wv); else if (v === g2) B.G.set(i, j, hv); } B.glowGlass = null; }
    const n = Math.max(1, Math.round((b - a) / 28)); for (let k = 1; k < n; k++) P.vline(Math.round(a + (k * (b - a)) / n), yWin, hWin, Fr[2]);
    P.hline(a + 1, yWin + Math.round(hWin * 0.28), b - a - 2, Fr[3]);
    // stall riser panel
    P.rect(a, yG - riser, b - a, riser, Fr[1]); P.rect(a + 2, yG - riser + 2, b - a - 4, riser - 3, Fr[2]); P.hline(a, yG - riser, b - a, Fr[3]);
  }
  // recessed door with glass, transom, step
  P.rect(dl - 1, yWin - 1, dw + 2, yG - yWin + 1, Fr[1]);
  P.rect(dl + 1, yWin + 1, dw - 2, 4, RAMP.glass[1]); if (o.lit && B.G) B.G.rect(dl + 1, yWin + 1, dw - 2, 4, LIGHT.window);
  const dy = yWin + 6; P.rect(dl + 1, dy, dw - 2, yG - dy, Fr[2]); P.rect(dl + 3, dy + 2, dw - 6, Math.round((yG - dy) * 0.6), RAMP.glass[1]); P.set(dl + 4, dy + 3, RAMP.glass[3]);
  if (o.lit && B.G) B.G.rect(dl + 3, dy + 2, dw - 6, Math.round((yG - dy) * 0.6), LIGHT.window);
  P.set(dr - 4, dy + Math.round((yG - dy) * 0.55), '#e9c98f');
  P.rect(dl - 1, yG, dw + 2, 2, RAMP.pave[2]); P.hline(dl - 1, yG, dw + 2, RAMP.pave[3]);
  if (o.awning) awning(B, x0 + 2, x1 - 2, yW, o.awning, Math.min(16, Math.round(hWin * 0.55)));
  (B.out.doors ||= []).push({ x: dx, y: yG, w: dw, h: yG - yWin + 1 });
  return { sign: sb, door: { x: dx, y: yG } };
}

// Painted letters on a brick side wall (faded: paint colour blended toward the wall).
export function ghostSign(B, x0, x1, y0, y1, s, col = '#f3ede2', wall = '#9a5a3f', band = '#2f3a40') {
  const ft = fitText(s, x1 - x0 - 8, true); const sc = ft.scale; const lh = 5 * sc + 2;
  const c = lerpC(col, wall, 0.12), bandC = lerpC(band, wall, 0.22);
  const total = ft.lines.length * lh + 4; let y = Math.round((y0 + y1) / 2 - total / 2);
  B.P.rect(x0 + 2, y - 3, x1 - x0 - 4, total + 2, bandC);
  const sign=signLetters(s,x1-x0-8,total-4,true);
  if(sign){sign(B.P,(x0+x1)/2,y-1,c);return;}
  for (const line of ft.lines) { const tw = textW(line, sc); text(B.P, Math.round((x0 + x1) / 2 - tw / 2), y, line, c, { scale: sc }); y += lh; }
}

// Swinging hanging sign: 3 frames (left, centre, right). emblem: 'clock'|'fish'|'cup'|'loaf'|'anchor'
export function hangingSign(o = {}) {
  const w = 22, h = 30; const frames = [];
  for (let f = 0; f < 3; f++) {
    const P = new Pix(w, h); const B = { P }; const sk = f - 1; const bg = ramp(o.bg || '#1f4a33');
    P.hline(0, 0, w, '#14181f'); P.set(2, 1, '#14181f'); P.set(w - 3, 1, '#14181f');
    const bx = 3 + sk, by = 3, bw = 16, bh = 22;
    P.vline(bx + 2, 1, 2, '#3a3f52'); P.vline(bx + bw - 3, 1, 2, '#3a3f52');
    P.rect(bx, by, bw, bh, RAMP.gold[2]); P.rect(bx + 1, by + 1, bw - 2, bh - 2, bg[2]); P.vline(bx, by, bh, RAMP.gold[3]); P.hline(bx, by + bh - 1, bw, RAMP.gold[1]);
    emblem(B, bx + 8, by + 9, o.emblem || 'clock');
    if (o.label) text(P, bx + 2, by + bh - 7, o.label.slice(0, 3).toUpperCase(), RAMP.gold[3]);
    frames.push(P);
  }
  return { frames, w, h };
}
function emblem(B, cx, cy, kind) {
  const { P } = B;
  if (kind === 'clock') {
    for (let a = 0; a < 24; a++) { const t = (a / 24) * Math.PI * 2; P.set(Math.round(cx + Math.cos(t) * 5), Math.round(cy + Math.sin(t) * 5), RAMP.gold[3]); }
    P.rect(cx - 4, cy - 3, 9, 7, '#f3ede2'); P.rect(cx - 3, cy - 4, 7, 9, '#f3ede2');
    P.vline(cx, cy - 3, 4, '#14181f'); P.hline(cx, cy, 3, '#14181f'); P.set(cx, cy, '#c2593b');
  } else if (kind === 'fish') { P.rect(cx - 5, cy - 1, 8, 3, '#d2a656'); P.poly([[cx + 3, cy + 0.5], [cx + 6, cy - 3], [cx + 6, cy + 4]], '#d2a656'); P.set(cx - 3, cy - 1, '#14181f'); }
  else if (kind === 'cup') { P.rect(cx - 4, cy - 2, 7, 6, '#f3ede2'); P.vline(cx + 3, cy - 1, 3, '#f3ede2'); P.set(cx + 4, cy, '#f3ede2'); P.hline(cx - 5, cy + 4, 9, '#e2d9c8'); P.set(cx - 2, cy - 4, '#e2d9c8'); P.set(cx, cy - 5, '#e2d9c8'); }
  else if (kind === 'loaf') { P.rect(cx - 5, cy - 2, 10, 5, '#d2a656'); P.hline(cx - 4, cy - 3, 8, '#e9c98f'); for (let x = cx - 3; x < cx + 4; x += 3) P.set(x, cy - 1, '#8c6040'); }
  else { P.vline(cx, cy - 5, 10, '#f3ede2'); P.hline(cx - 3, cy - 3, 7, '#f3ede2'); P.hline(cx - 4, cy + 4, 9, '#f3ede2'); P.set(cx - 4, cy + 3, '#f3ede2'); P.set(cx + 4, cy + 3, '#f3ede2'); }
}

// Shop window used by houses-turned-shops etc.
export function smallWindow(B, cx, y, w, h, o) { win(B, cx, y, w, h, o); }
export { cint };
