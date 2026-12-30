// buildings-types.js — façade compositions per building family. Each takes the painting context
// B = { P, G, R, x0, x1, top, yE, yG, eaves, K, side } and a resolved style S (see buildings.js resolve()).
//
// terraceFront(B, S)  row of painted/brick terraced units with doors, bays, sashes, window boxes
// shopFront(B, S)     shopfront + upper floors (also pub, café, bakery, newsagent, chippy, vets, gym)
// hotelFront(B, S)    pastel stucco seafront hotel with stacked bays and a columned porch
// officeFront(B, S)   offices: lobby glazing + window grid (stone / brick / glass / modern)
// shedFront(B, S)     industrial shed: cladding, roller door, high strip windows
// rearWall(B, S)      back elevation (entrance faces north): back doors, small windows, pipes, bins
// sideWall(B, S)      side elevation (entrance faces east/west): side windows, ghost sign, front marker
// frontMarker(B, S)   for E/W fronts: awning strip seen from above + blade sign at the front corner
// roofSign(B, S)      for N fronts: name board standing just inside the north parapet + awning lip
// outriggerWall(B, S) rear outrigger in a back garden: brick end wall, small sashes, downpipe
import { RAMP, LIGHT } from './palette.js';
import { K, ramp, text, textW, fitText } from './buildings-kit.js';
import { wallFill, win, door, bay, cornice, quoins, pipe, stringCourse, flowerBox } from './buildings-facade.js';
import { shopfront, awning, signBoard, ghostSign } from './buildings-shop.js';
import { stationFront } from './station-front.js';

const lit = (B, S) => B.R() < (S.litFrac ?? 0.45);
const vy = (B, m) => (B.vy ? B.vy(m) : m * K); // footprint-fit heights (buildings-fit.js)
const yAt = (B, m) => Math.round(B.yG - vy(B, m));

export function terraceFront(B, S) {
  const { P } = B; const eav = B.yE, yG = B.yG; const st = S.storeys; const fh = (yG - eav) / st;
  for (const u of S.units) {
    const painted = u.mat === 'render'; const trim = painted ? '#f4f1ea' : '#e2d9c8';
    wallFill(B, u.a, u.b, eav, yG, u.mat, u.col);
    if (painted) { quoins(B, u.a, eav, yG - 2, '#f4f1ea'); quoins(B, u.b, eav, yG - 2, '#f4f1ea', true); }
    else { P.vline(u.a, eav, yG - eav, ramp(u.col)[0]); }
    const broad=u.b-u.a>=158;
    if(broad){
      const stone=ramp(painted?'#b39e88':u.col);
      P.rect(u.a,yG-5,u.b-u.a,5,stone[1]);
      P.hline(u.a,yG-6,u.b-u.a,stone[3]);
      P.hline(u.a,yG-7,u.b-u.a,stone[4]);
    }
    const dw = 14, dh = 27; const dl = u.door - dw / 2, dr = u.door + dw / 2;
    door(B, u.door, dw, dh, u.doorCol, { lit: lit(B, S), surround: trim, steps: 1 + (u.seed > 0.6 ? 1 : 0) });
    if(broad && Math.min(u.door-u.a,u.b-u.door)>19) {
      const x=u.door, y=yG-34;
      const stone=ramp(trim), roof=ramp(u.roofCol||'#56576a');
      for(const dx of [-13,10]){
        P.rect(x+dx,y,4,34,stone[2]);
        P.vline(x+dx,y,34,stone[4]);
        P.rect(x+dx-1,y,6,3,stone[3]);
        P.rect(x+dx-1,yG-4,6,4,stone[1]);
      }
      P.rect(x-16,y-1,33,2,stone[1]);
      P.hline(x-16,y-1,33,stone[4]);
      P.poly([[x-17,y-2],[x,y-8],[x+17,y-2]],roof[2]);
      P.hline(x-17,y-2,35,roof[0]);
    }
    // A broad home has several bays. Keep the same wall finish and one door.
    const gy0=yG-Math.round(fh*.9),gy1=yG-2;
    for(const [start,end] of [[u.a+5,dl-(broad?10:5)],[dr+(broad?10:5),u.b-5]]){
      const span=end-start;
      if(span<15)continue;
      const count=Math.max(1,Math.round(span/65));
      for(let j=0;j<count;j++){
        const width=span/count,cx=Math.round(start+width*(j+.5));
        const options={frame:trim,wall:u.col,lit:lit(B,S),seed:u.seed*99+j};
        if(width>31&&S.bays!==false&&(j===0||j===count-1))
          bay(B,cx,Math.min(44,Math.floor(width)-5),gy0,gy1,options);
        else win(B,cx,gy0+4,Math.min(20,Math.floor(width)-3),Math.round(fh*.55),
          {...options,lintel:painted?null:'#e2d9c8'});
      }
    }
    for (let s = 1; s < st; s++) {
      const yb = yG - Math.round(s * fh); const w = u.b - u.a; const n = Math.max(1,Math.round(w/48)); const wh = Math.round(fh * 0.56), wy = yb - Math.round(fh * 0.8);
      if (painted) stringCourse(B, u.a, u.b, yb, trim);
      for (let k = 0; k < n; k++) { const cx = Math.round(u.a + w*(k+.5)/n); win(B, cx, wy, 15, wh, { frame: trim, lintel: painted ? null : '#e2d9c8', box: s === 1 && u.seed > 0.42 && (!broad || (k+Math.floor(u.seed*6))%3===0), lit: lit(B, S), seed: u.seed * 17 + k + s }); }
    }
    if (painted) cornice(B, u.a, u.b, eav + 1, trim, 3);
  }
  P.hline(B.x0, eav, B.x1 - B.x0, '#2b2e33');
  for (let i = 1; i < S.units.length; i += 2) pipe(B, S.units[i].a, eav, yG);
}

export function shopFront(B, S) {
  const { P, x0, x1, yE, yG } = B; const Wm = (x1 - x0) / 16; const g = S.g ?? 4.2;
  wallFill(B, x0, x1, yE, yG, S.wall, S.col);
  if (S.wall === 'brick' || S.wall === 'stone') { quoins(B, x0, yE, yAt(B, g) - 2, S.quoin || '#e6dcc6'); quoins(B, x1, yE, yAt(B, g) - 2, S.quoin || '#e6dcc6', true); }
  const trim = S.trim || (S.wall === 'render' ? '#f4f1ea' : '#e2d9c8');
  const nUp = Math.max(0, Math.floor((S.eaves - g - 0.5) / 3.0));
  for (let f = 0; f < nUp; f++) {
    const base = g + f * 3.0 + 0.8, wy = yAt(B, base + 1.6); const n = Math.max(1, Math.round(Wm / 3.0));
    const wh = Math.max(9, Math.min(19, yAt(B, g + f * 3.0) - yAt(B, g + (f + 1) * 3.0) - 9)); // storeys compress in tall fitted fronts
    if (S.wall === 'render' && f > 0) stringCourse(B, x0, x1, yAt(B, g + f * 3.0), trim);
    for (let k = 0; k < n; k++) win(B, x0 + ((k + 0.5) * (x1 - x0)) / n, wy, 17, wh, { frame: trim, lintel: S.wall === 'brick' ? '#e2d9c8' : null, box: S.boxes && f === 0 && B.R() < 0.7, lit: lit(B, S), arch: S.arched, seed: k + f * 7 + S.seedN });
  }
  if (S.roof.kind === 'flat') cornice(B, x0, x1, yE + 1, S.cornice || trim, 4);
  else P.hline(x0, yE, x1 - x0, '#2b2e33');
  const sf = shopfront(B, x0 + 1, x1 - 1, g, { frame: S.frame, sign: S.sign, fg: S.fg, bg: S.bg, awning: S.awning, doorX: S.doorPx, goods: S.goods, lit: true, seed: S.seedN, gold: S.gold });
  if (S.extras) S.extras(B, S, sf);
  if (nUp > 0 && Wm > 7) pipe(B, x1 - 6, yE + 2, yAt(B, g) - 3);
  return sf;
}

export function hotelFront(B, S) {
  const { x0, x1, yE, yG } = B; const w = x1 - x0; const fl = Math.max(2, Math.round(S.eaves / 3.1)); const fh = (yG - yE) / fl;
  wallFill(B, x0, x1, yE, yG, 'render', S.col);
  const trim = '#fbfaf6'; const bx = x0 + w * 0.3, bw = Math.min(46, w * 0.38), dx = x0 + w * 0.74;
  for (let f = 0; f < fl; f++) {
    const yb = yG - Math.round(f * fh), yt = yb - Math.round(fh);
    if (f > 0) stringCourse(B, x0, x1, yb, trim);
    if (f < 2 && w > 100) bay(B, bx, bw, yt + 4, yb - 2, { frame: trim, wall: S.col, lit: lit(B, S), seed: f * 13 + S.seedN });
    else win(B, bx, yt + Math.round(fh * 0.25), 18, Math.round(fh * 0.55), { frame: trim, lit: lit(B, S), seed: f + S.seedN, shutters: S.shutters });
    if (f > 0) win(B, dx, yt + Math.round(fh * 0.25), 18, Math.round(fh * 0.55), { frame: trim, lit: lit(B, S), box: f === 1, seed: f * 3 + S.seedN, shutters: S.shutters });
  }
  // porch: two columns, flat canopy with the hotel name on its fascia
  const pw = 40, py = yG - Math.round(3.1 * K);
  door(B, dx, 16, 28, S.door || '#1f3a5f', { lit: true, surround: trim, steps: 2 });
  for (const cx of [dx - pw / 2 + 2, dx + pw / 2 - 4]) { const C = ramp('#f6f3ec'); B.P.rect(cx, py + 4, 3, yG - py - 4, C[3]); B.P.vline(cx + 2, py + 4, yG - py - 4, C[1]); }
  B.P.rect(dx - pw / 2, py - 2, pw, 7, '#f6f3ec'); B.P.hline(dx - pw / 2, py - 2, pw, '#ffffff'); B.P.hline(dx - pw / 2, py + 5, pw, '#a8987e');
  if (S.sign) { const lines = fitText(S.sign, 70).lines.length; signBoard(B, dx, py - 2 - lines * 6, 74, lines * 6 + 2, S.sign, { bg: '#f6f3ec', fg: '#24324a', border: false, shadow: false, lit: true, glowCol: '#ffe2a8' }); }
  cornice(B, x0, x1, yE + 1, trim, 5);
}

export function officeFront(B, S) {
  const { P, x0, x1, yE, yG } = B; const mat = S.wall; const fh = 3.4; const g = S.g ?? 4.2;
  wallFill(B, x0, x1, yE, yG, mat, S.col);
  const floors = Math.max(1, Math.floor((S.eaves - g) / fh)); const Wm = (x1 - x0) / 16;
  const n = mat === 'glass' ? 0 : Math.max(2, Math.round(Wm / (mat === 'modern' ? 2.2 : 2.8)));
  for (let f = 0; f < floors; f++) {
    const yb = yAt(B, g + f * fh), p = yb - yAt(B, g + (f + 1) * fh); if (mat !== 'glass') P.hline(x0, yb, x1 - x0, ramp(S.col)[1]); // p: storey pitch px (compressed when fitted)
    for (let k = 0; k < n; k++) { const cx = x0 + ((k + 0.5) * (x1 - x0)) / n; win(B, cx, yb - Math.round(p * 0.8), mat === 'modern' ? 24 : 16, Math.max(6, Math.round(p * 0.6)), { frame: mat === 'modern' ? '#3a3f44' : '#efe9dc', office: true, lit: lit(B, S), sill: mat !== 'modern', seed: k * 5 + f + S.seedN }); }
    if (mat === 'glass') for (let x = x0 + 1; x < x1 - 1; x += 12) if (B.R() < (S.litFrac ?? 0.4)) B.G.rect(x + 1, yb - p + 1, 11, p - 1, LIGHT.window);
  }
  // lobby: glazing band, canopy fascia with the name
  const ly = yAt(B, g - 0.4); P.rect(x0 + 6, ly, x1 - x0 - 12, yG - ly, '#3a3f44');
  for (let x = x0 + 8; x < x1 - 8; x += 14) { P.rect(x, ly + 2, 12, yG - ly - 2, RAMP.glass[1]); P.set(x + 1, ly + 3, RAMP.glass[3]); B.G.rect(x, ly + 2, 12, yG - ly - 2, LIGHT.window); }
  door(B, (x0 + x1) / 2, 20, yG - ly - 2, '#3a3f44', { glass: true, lit: true, fan: false });
  P.rect(x0 + 2, ly - 6, x1 - x0 - 4, 6, mat === 'glass' ? '#1d2328' : ramp(S.col)[3]); P.hline(x0 + 2, ly, x1 - x0 - 4, '#14181f');
  if (S.sign) signBoard(B, (x0 + x1) / 2, ly - 6, Math.min(x1 - x0 - 10, textW(S.sign.toUpperCase()) + 10), 6, S.sign, { bg: '#1d2328', fg: '#e9c98f', border: false, shadow: false, lit: true });
  if (mat === 'stone') cornice(B, x0, x1, yE + 1, '#efe9dc', 5);
  stationFront(B, S, ly);
}

export function shedFront(B, S) {
  const { P, x0, x1, yE, yG } = B; wallFill(B, x0, x1, yE, yG, 'clad', S.col);
  P.rect(x0, yE + 4, x1 - x0, 6, RAMP.glass[1]); for (let x = x0; x < x1; x += 10) P.vline(x, yE + 4, 6, ramp(S.col)[1]);
  const dw = Math.min(8 * 16, x1 - x0 - 30), dx = Math.round((x0 + x1) / 2 - dw / 2), dy = yAt(B, 5);
  P.rect(dx, dy, dw, yG - dy, '#c9a646'); for (let y = dy + 2; y < yG; y += 3) P.hline(dx, y, dw, '#a8803a'); P.hline(dx, dy, dw, '#3d434b');
  door(B, S.development ? S.doorPx : x1 - 20, S.development ? 26 : 12, 25, '#3d434b', { fan: false, surround: '#5d656f' });
  P.rect(x0 + 6, yAt(B, 4.2), 24, 8, '#e9c98f'); text(P, x0 + 8, yAt(B, 4.2) + 2, 'UNIT', '#3a2a22');
}

function bins(B, x, n) {
  const C = [['#2f5a3c', '#447f45'], ['#252a36', '#3a3f52'], ['#34486a', '#4d6890'], ['#7a5a26', '#a8803a']];
  for (let k = 0; k < n; k++) { const [d, l] = C[(((x + k) % C.length) + C.length) % C.length]; const bx = x + k * 11, by = B.yG - 12; B.P.rect(bx, by, 10, 14, d); B.P.rect(bx - 1, by - 1, 12, 3, l); B.P.hline(bx - 1, by - 1, 12, '#c3cbd2'); B.P.vline(bx, by + 2, 11, l); B.P.rect(bx + 1, by + 13, 2, 2, '#14181f'); B.P.rect(bx + 7, by + 13, 2, 2, '#14181f'); }
}

export function rearWall(B, S) {
  const { P, x0, x1, yE, yG } = B; const mat = S.wall === 'glass' ? 'modern' : S.wall;
  if (S.units) for (const u of S.units) wallFill(B, u.a, u.b, yE, yG, u.mat, u.col); else wallFill(B, x0, x1, yE, yG, mat === 'modern' ? 'render' : mat, S.col);
  const st = Math.max(1, Math.round(S.eaves / 3.2)); const fh = (yG - yE) / st; const Wm = (x1 - x0) / 16;
  const units = S.units || [{ a: x0, b: x1, seed: 0.5 }];
  for (const u of units) {
    const uw = u.b - u.a; const n = Math.max(1, Math.round(uw / 16 / 3.2));
    for (let s = 1; s < st; s++) for (let k = 0; k < n; k++) { const cx = u.a + ((k + 0.5) * uw) / n; win(B, cx, yG - Math.round((s + 1) * fh) + Math.round(fh * 0.3), 13, Math.round(fh * 0.42), { frame: '#e2d9c8', lit: lit(B, S), curtains: B.R() < 0.6, seed: k + s * 3 + (u.seed * 50 | 0) }); }
    const dx = u.door ?? u.a + Math.round(uw * (u.seed > 0.5 ? 0.25 : 0.7));
    door(B, dx, 12, 25, u.doorCol || '#3d434b', { fan: false, surround: '#cfc6b6', back: true });
    const sw = dx<(u.a+u.b)/2 ? 1 : -1;
    for (let k=0;k<n;k++){
      const x=Math.round(u.a+(k+.5)*uw/n);
      if(Math.abs(x-dx)<21)continue;
      win(B,x,yG-Math.round(fh*.72),14,Math.round(fh*.35),{frame:'#e2d9c8',curtains:false,lit:lit(B,S),seed:k+9});
    }
    pipe(B, u.b - 4, yE, yG);
    bins(B, sw > 0 ? dx - 12 - (S.kind === 'house' ? 22 : 33) : dx + 12, S.kind === 'house' ? 2 : 3);
  }
  if (S.kind !== 'house') { const ax = x0 + 8, ay = yG - Math.round(fh * 0.75); P.rect(ax, ay, 10, 10, RAMP.metal[2]); P.hline(ax, ay, 10, RAMP.metal[3]); P.rect(ax + 2, ay + 2, 6, 6, RAMP.metal[0]); P.set(ax + 4, ay + 4, RAMP.metal[3]); P.set(ax + 5, ay + 5, RAMP.metal[3]); void Wm; }
  P.hline(x0, yE, x1 - x0, '#2b2e33');
}

export function sideWall(B, S) {
  const { P, x0, x1, yE, yG } = B; const mat = S.wall === 'glass' ? 'glass' : S.wall;
  wallFill(B, x0, x1, yE, yG, mat, S.col);
  if (mat !== 'glass') {
    const st = Math.max(1, Math.round(S.eaves / 3.3)); const fh = (yG - yE) / st; const Dm = (x1 - x0) / 16;
    const n = Math.max(1, Math.round(Dm / 4.5)); const ghost = S.sign && S.commercial && (mat === 'brick' || mat === 'render') && st >= 2;
    for (let s = 0; s < st; s++) for (let k = 0; k < n; k++) {
      if (ghost && s === st - 1) continue;
      const cx = x0 + ((k + 0.5) * (x1 - x0)) / n; win(B, cx, yG - Math.round((s + 1) * fh) + Math.round(fh * 0.22), 15, Math.round(fh * 0.55), { frame: S.trim || '#efe8da', lintel: mat === 'brick' ? '#e2d9c8' : null, lit: lit(B, S), seed: k + s * 5 + S.seedN, lancet: S.lancet });
    }
    if (ghost) ghostSign(B, x0 + 6, x1 - 6, yE + 4, yE + Math.round(fh) - 2, S.sign, S.fg || '#f3ede2', S.col, S.bg || S.frame || '#2f3a40');
    if (S.roof.kind === 'flat') cornice(B, x0, x1, yE + 1, S.cornice || '#e8e0d0', 3);
  }
  P.hline(x0, yE, x1 - x0, '#2b2e33');
  frontMarker(B, S);
}

// Entrance on the east/west: an awning or canopy strip seen from above along that edge, and a blade sign.
export function frontMarker(B, S) {
  const { P } = B; const east = S.facing === 'e'; const g = S.g ?? 3.8;
  const yA = Math.round(B.top + vy(B, S.eaves) - vy(B, g)), yB = Math.round(B.yG - vy(B, g)) - 2;
  const ex = east ? B.x1 : B.x0;
  if (S.awning) {
    const A = ramp(S.awning), C = RAMP.cream; const aw = 20;
    for (let y = yA; y < yB; y++) for (let i = 0; i < aw; i++) {
      const x = east ? ex + i : ex - 1 - i; const stripe = Math.floor((y - yA) / 4) & 1; const edge = i >= aw - 2;
      P.set(x, y, edge ? (stripe ? C[1] : A[0]) : stripe ? (i < 6 ? C[4] : C[3]) : (i < 6 ? A[3] : A[2]));
    }
    // the awning's south end in profile
    for (let i = 0; i < aw; i++) { const x = east ? ex + i : ex - 1 - i; P.vline(x, yB, 2 + Math.round(i * 0.5), A[1]); }
  }
  if (S.portico) {
    // pediment roof of a portico centred on the front, seen from above (+ its south end in profile)
    const pw = 30, C = ramp('#ece5d6'), Sl = RAMP.slate; const px = east ? ex : ex - pw; const mid = (yA + yB) / 2, half = 6 * 16;
    const p0 = Math.round(mid - half), p1 = Math.round(mid + half);
    P.rect(px, p0, pw, p1 - p0, Sl[3]); for (let y = p0; y < p1; y += 4) P.hline(px, y, pw, Sl[2]); P.rect(east ? px + pw - 4 : px, p0, 4, p1 - p0, C[3]); P.hline(px, p0, pw, C[4]);
    P.rect(px, p1, pw, 6, C[2]); P.hline(px, p1, pw, C[3]); P.hline(px, p1 + 5, pw, C[0]);
    const gy = p1 + Math.round(vy(B, g));
    for (let k = 0; k < 2; k++) { const cx = px + (east ? pw - 7 : 3) + (k ? (east ? -16 : 16) : 0); P.rect(cx, p1 + 6, 4, gy - p1 - 6, C[3]); P.vline(cx + 3, p1 + 6, gy - p1 - 6, C[1]); }
    for (let s = 0; s < 3; s++) P.rect(px - 2 - s * 2, gy - 4 + s * 2, pw + 4 + s * 4, 2, RAMP.pave[3 - (s & 1)]);
  }
  if (S.sign && !S.noBlade) {
    const bw = Math.min(44, Math.max(24, textW(fitText(S.sign, 40).lines[0]) + 6)); const by = yAt(B, g + 0.9);
    const bx = east ? ex + 3 : ex - 3 - bw; P.hline(east ? ex : bx, by - 2, bw + 3, '#14181f');
    signBoard(B, bx + bw / 2, by, bw, 14, S.sign, { bg: S.bg || S.frame || '#1f3a5f', fg: S.fg || '#f3ede2', gold: S.gold, lit: true });
  }
}

// Rear outrigger (back extension of a terraced house, out in the garden): plain brick end wall, one small sash
// per storey, a downpipe. No door or chimney: its front is the house it belongs to.
export function outriggerWall(B, S) {
  const { P, x0, x1, yE, yG } = B; wallFill(B, x0, x1, yE, yG, S.wall, S.col);
  const st = Math.max(1, Math.min(3, Math.round(S.eaves / 2.8))), fh = (yG - yE) / st, cx = Math.round((x0 + x1) / 2) - 2;
  for (let s = 0; s < st; s++) win(B, cx, yG - Math.round((s + 1) * fh) + Math.round(fh * 0.28), Math.max(7, Math.min(13, x1 - x0 - 14)), Math.max(6, Math.round(fh * 0.45)), { frame: '#e2d9c8', lintel: '#e2d9c8', lit: lit(B, S), seed: s + S.seedN });
  pipe(B, x1 - 5, yE + 1, yG); P.hline(x0, yE, x1 - x0, '#2b2e33');
}

export function roofSign(B, S) {
  const { P } = B; const w = Math.min(B.x1 - B.x0 - 16, Math.max(60, textW(S.sign.toUpperCase()) + 14));
  const big = textW(S.sign.toUpperCase(), 2) + 12 <= B.x1 - B.x0 - 16; const w2 = big ? textW(S.sign.toUpperCase(), 2) + 14 : w; const hh2 = big ? 16 : 12;
  const cx = (B.x0 + B.x1) / 2, y = B.top + 7; // stands on the roof just inside the north parapet (nothing over the pavement)
  for (const lx of [cx - w2 / 2 + 6, cx + w2 / 2 - 8]) P.rect(lx, y + hh2 - 2, 2, 10, '#3a3f52');
  signBoard(B, cx, y, w2, hh2, S.sign, { bg: S.bg || S.frame || '#1f3a5f', fg: S.fg || '#f3ede2', gold: S.gold, lit: true, big });
  const F = ramp(S.bg || S.frame || '#1f3a5f'); P.rect(B.x0, B.top, B.x1 - B.x0, 3, F[2]); P.hline(B.x0, B.top, B.x1 - B.x0, F[3]);
  if (S.awning) { const A = ramp(S.awning); for (let x = B.x0 + 2; x < B.x1 - 2; x++) { const st = Math.floor((x - B.x0) / 4) & 1; for (let j = 1; j <= 4; j++) P.set(x, B.top + 2 + j, st ? RAMP.cream[j > 2 ? 3 : 4] : A[j > 2 ? 2 : 3]); } }
  void flowerBox; void awning; void bins;
}
