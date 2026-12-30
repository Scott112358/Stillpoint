// buildings-civic3.js — composite painters: Merrowby Central station, Covered Market, Merrowby Academy,
// St Brendan's Church, Merrowby Fire Station. Same contract as buildings-civic2.js: (B, S, spec).
import { RAMP, LIGHT } from './palette.js';
import { K, ramp, text, textW } from './buildings-kit.js';
import { win, door, cornice, stringCourse, quoins, pipe, wallFill } from './buildings-facade.js';
import { signBoard, awning } from './buildings-shop.js';
import { roofSign } from './buildings-types.js';
import { section, Yw, Xw, dome, column, flagFrames } from './buildings-parts.js';
import { paintClockInto } from './landmarks-clock.js';
import { civicGrounds } from './civic-grounds.js';

const Dm = (B) => B.Dpx / 16, Wm = (B) => B.Wpx / 16;
const lit = (B, f = 0.45) => B.R() < f;

function station(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B), hw = W / 2; const brick = S.col;
  const wingRoof = (ch) => ({ kind: 'gable', mat: 'slate', rise: Math.round(4 * K), chimneys: ch, seed: 3 });
  const L = section(B, { x0m: 0, x1m: hw - 9, z0: 0, z1: D, eaves: 9, roof: wingRoof([{ fx: 0.18, fz: 0.5, pots: 2, col: brick }, { fx: 0.82, fz: 0.5, pots: 2, col: brick }]), wall: 'brick', col: brick });
  const R = section(B, { x0m: hw + 9, x1m: W, z0: 0, z1: D, eaves: 9, roof: wingRoof([{ fx: 0.18, fz: 0.5, pots: 2, col: brick }, { fx: 0.82, fz: 0.5, pots: 2, col: brick }]), wall: 'brick', col: brick });
  const C = section(B, { x0m: hw - 9, x1m: hw + 9, z0: 0, z1: D, eaves: 16, roof: { kind: 'hip', mat: 'slate', rise: Math.round(4.5 * K), seed: 8 }, wall: 'stone', col: '#d9ccb0' });
  for (const Bs of [L, R]) {
    quoins(B, Bs.x0, Bs.yE, Bs.yG - 2, '#e6dcc6'); quoins(B, Bs.x1, Bs.yE, Bs.yG - 2, '#e6dcc6', true);
    const n = 4; for (let k = 0; k < n; k++) { const cx = Bs.x0 + ((k + 0.5) * (Bs.x1 - Bs.x0)) / n; win(B, cx, Bs.yE + 14, 18, 26, { arch: true, lintel: '#e6dcc6', lit: lit(B, 0.5), seed: k }); win(B, cx, Bs.yG - 50, 18, 30, { arch: true, lintel: '#e6dcc6', lit: lit(B, 0.7), curtains: false, seed: k + 9 }); }
    cornice(B, Bs.x0, Bs.x1, Bs.yE + 1, '#efe7d6', 3);
  }
  signBoard(B, (L.x0 + L.x1) / 2 + 30, L.yG - 76, 42, 12, '⇄ RAIL', { bg: '#7a2430', fg: '#ffffff', border: false, lit: true });
  // centre block: great arched window, clock, name board
  const cx = Math.round((C.x0 + C.x1) / 2); quoins(B, C.x0, C.yE, C.yG - 2, '#efe7d6'); quoins(B, C.x1, C.yE, C.yG - 2, '#efe7d6', true);
  win(B, cx, C.yE + 40, 70, 56, { arch: true, frame: '#e6dcc6', lintel: '#efe7d6', lit: true, curtains: false, office: true });
  cornice(B, C.x0, C.x1, C.yE + 1, '#efe7d6', 6);
  paintClockInto(P, cx, C.yE + 22, 12, 9, 50); B.out.clocks = [{ x: cx, y: C.yE + 22, r: 12 }];
  signBoard(B, cx, C.yG - Math.round(10.6 * K), 230, 16, S.sign, { bg: '#7a2430', fg: '#ffffff', big: true, border: false, lit: true });
  for (const x of [-6, 0, 6]) door(B, cx + x * 16, 26, 38, '#7a2430', { glass: true, lit: true, surround: '#efe7d6', fan: true });
  // glass canopy across the front on green iron posts, red valance
  const c0 = cx - 13 * 16, c1 = cx + 13 * 16, cy = Math.round(C.yG - 4.6 * K), dep = 30;
  for (let y = cy; y < cy + dep; y++) for (let x = c0; x < c1; x++) { const rib = (x - c0) % 16 === 0 || (y - cy) % 10 === 0; P.set(x, y, rib ? '#2f4a3a' : (x - y) % 19 < 2 ? RAMP.glass[4] : RAMP.glass[3]); }
  P.hline(c0, cy, c1 - c0, '#3b5a48'); P.rect(c0, cy + dep, c1 - c0, 6, '#7a2430'); for (let x = c0; x < c1; x += 4) P.set(x + 1, cy + dep + 6, '#7a2430'); P.hline(c0, cy + dep, c1 - c0, '#a8404a');
  for (let x = c0 + 4; x < c1; x += 64) { P.rect(x, cy + dep + 6, 3, C.yG + dep - cy - dep - 6 + 2, '#2f4a3a'); P.vline(x, cy + dep + 6, C.yG - cy - 4, '#3b5a48'); }
  for (let x = c0 + 30; x < c1 - 20; x += 64) { P.rect(x, cy + dep + 7, 6, 8, '#14181f'); P.rect(x + 1, cy + dep + 8, 4, 6, LIGHT.window); G.rect(x, cy + dep + 7, 6, 8, LIGHT.sodium); }
  const ft = Math.max(C.top, (B.fitTop ?? -1e3) + 21); // flag + pole stay over the footprint
  B.out.anims.push({ name: 'flag', x: cx - 1, y: ft - 20, frames: flagFrames('#7a2430', '#ffffff'), fps: 6 });
  P.rect(cx, ft - 8, 1, Math.max(4, (C.ridgeY ?? C.top) - ft + 8), '#3a3f52');
}

function market(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B);
  const Bs = section(B, { x0m: 0, x1m: W, z0: 0, z1: D, eaves: 12, roof: { kind: 'barrel', mat: 'glass', iron: '#2f5d46', rise: Math.round(6 * K), wall: S.col }, wall: 'brick', col: S.col });
  const cx = Math.round((Bs.x0 + Bs.x1) / 2), g = 6;
  quoins(B, Bs.x0, Bs.yE, Bs.yG - 2, '#e6dcc6'); quoins(B, Bs.x1, Bs.yE, Bs.yG - 2, '#e6dcc6', true);
  // great arched entrance with open iron gates and the stalls inside
  const aw = 5.4 * 16, a0 = Math.round(cx - aw / 2), ah = Math.round(g * K); const yT = Bs.yG - ah;
  for (let x = a0; x < a0 + aw; x++) { const t = (x + 0.5 - a0) / aw * 2 - 1; const top = Math.round(yT + 10 - Math.sqrt(Math.max(0, 1 - t * t)) * 16); for (let y = top; y < Bs.yG; y++) P.set(x, y, y < top + 3 ? RAMP.ink[1] : y > Bs.yG - 8 ? RAMP.cobble[1] : RAMP.ink[2]); P.set(x, top - 1, '#e6dcc6'); P.set(x, top - 2, '#e6dcc6'); }
  const cols = ['#b3322a', '#2f6d4f', '#c98a2b', '#2a7f86'];
  for (let k = 0; k < 4; k++) { const sx = a0 + 6 + k * 19; awning(B, sx, sx + 15, Bs.yG - 30, cols[k], 7); P.rect(sx, Bs.yG - 16, 15, 8, '#7a5a3a'); for (let i = 1; i < 14; i += 2) P.set(sx + i, Bs.yG - 17, ['#e85d4a', '#f2b632', '#7fbf5a'][(i + k) % 3]); G.rect(sx, Bs.yG - 24, 15, 6, LIGHT.window); }
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) P.vline(s < 0 ? a0 - 2 - k * 2 : a0 + aw + 1 + k * 2, yT + 6, ah - 6, '#2f5d46');
  signBoard(B, cx, yT - 16, 120, 12, S.sign, { bg: '#2f5d46', fg: '#f0d9a4', lit: true });
  signBoard(B, cx - 132, Bs.yG - 42, 121, 14, 'THE KEEPSAKE EXCHANGE', { bg: '#5e3140', fg: '#ffdf9c', lit: true });
  signBoard(B, cx - 132, Bs.yG - 28, 121, 10, 'ANTIQUES  *  REPAIRS', { bg: '#eed19d', fg: '#472535' });
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const wx = cx + s * (aw / 2 + 40 + k * 70); if (wx < Bs.x0 + 20 || wx > Bs.x1 - 20) continue; win(B, wx, Bs.yE + 26, 24, 64, { arch: true, frame: '#2f5d46', lintel: '#e6dcc6', lit: true, curtains: false, office: true }); }
  cornice(B, Bs.x0, Bs.x1, Bs.yE + 1, '#e6dcc6', 4);
}

// The academy faces east. Its tiled porch projects 2.4m beyond the long
// slate roof, with a pair of doors opening onto the playground path.
function schoolPorch(B,x) {
  const {P,G}=B,y=B.yG-Math.round(B.Dpx/2),edge=x+38;
  wallFill(B,x,edge,y-57,y+58,'brick','#914b38');
  P.rect(x-1,y-57,4,115,'#4d3633');
  for(const top of [y-57,y+20]){
    P.rect(x,top,38,4,'#382e32');
    P.rect(x,top,38,2,'#debd8a');
    P.rect(x,top+34,38,4,'#4e3531');
    P.hline(x,top+34,38,'#c18b63');
    for(const u of [x+6,x+22]){
      P.rect(u,top+9,12,21,'#492d27');
      P.rect(u+1,top+10,10,19,'#ead8b4');
      for(const j of [11,17,23])for(const i of [2,7]){
        P.rect(u+i,top+j,4,5,'#537181');
        P.hline(u+i,top+j,4,'#91b5be');
        G.rect(u+i,top+j,4,5,'#ffc876');
      }
      P.rect(u-1,top+29,14,2,'#e1bf91');
    }
  }
  P.rect(x,y-19,38,39,'#3a2c30');
  for(const l of [x+3,x+17]){
    P.rect(l,y-16,13,33,'#315747');
    P.rect(l+2,y-14,9,13,'#163734');
    for(let j=0;j<3;j++)P.rect(l+3,y-13+4*j,7,3,'#87aea6');
    P.rect(l+2,y+3,9,11,'#233f39');
    P.rect(l+3,y+4,8,10,'#356152');
    P.hline(l,y+15,13,'#ba8c48');
  }
  P.rect(x+1,y-20,31,3,'#e4ceac');
  P.hline(x+1,y-17,31,'#875840');
  for(const j of [12,19])P.rect(x+j,y,2,5,'#f5ce76');
  for(let i=0;i<3;i++)P.rect(x+31+i*3,y-19,2,39,i===0?'#af9677':'#e5ca9c');
}
function school(B, S, spec) {
  if (spec?.structure) civicGrounds(spec,spec,B.P,B.G,null,B.yG-B.Dpx,B.x0);
  const { P } = B; const W = Wm(B), D = Dm(B); const east = S.facing === 'e';
  const bw = Math.min(15, W * 0.5); const xa = east ? 0 : W - bw, xb = xa + bw;
  const Bs = section(B, { x0m: xa, x1m: xb, z0: 0, z1: D, eaves: 5.2, roof: { kind: 'gableNS', mat: 'slate', rise: Math.round(4.6 * K), seed: 2, chimneys: [{ fx: 0.5, fz: 0.12, pots: 3, col: '#8c3e2c' }, { fx: 0.5, fz: 0.88, pots: 3, col: '#8c3e2c' }] }, wall: 'brick', col: S.col });
  quoins(B, Bs.x0, Bs.yE, Bs.yG - 2, '#d6cbb0'); quoins(B, Bs.x1, Bs.yE, Bs.yG - 2, '#d6cbb0', true);
  for (const f of [0.28, 0.72]) win(B, Bs.x0 + (Bs.x1 - Bs.x0) * f, Bs.yE + 10, 26, 36, { frame: '#f1e7d0', lintel: '#d6cbb0', arch: true, lit: lit(B, 0.6), office: true, curtains: false });
  stringCourse(B, Bs.x0, Bs.x1, Bs.yE + 1, '#d6cbb0');
  if(east)schoolPorch(B,Bs.x1);
  signBoard(B, (Bs.x0 + Bs.x1) / 2, Bs.yE - 26, 46, 8, 'BOARD SCHOOL', { bg: '#e0d5b9', fg: '#6b4a32', border: false, shadow: false });
  text(P, Math.round((Bs.x0 + Bs.x1) / 2 - textW('1887') / 2), Bs.yE - 16, '1887', '#6b4a32');
  // bell-cote on the ridge near the front (south) end: stone posts, bell, pointed cap
  const bx = Math.round((Bs.x0 + Bs.x1) / 2), by = Yw(B, D * 0.8, 5.2 + 4.6); const st = ramp('#d6cbb0');
  P.rect(bx - 9, by - 30, 18, 30, RAMP.ink[1]); P.rect(bx - 9, by - 30, 3, 30, st[3]); P.rect(bx + 6, by - 30, 3, 30, st[1]); P.rect(bx - 10, by - 2, 20, 4, st[2]);
  dome(P, bx, by - 14, 5, 7, RAMP.gold); P.poly([[bx - 12, by - 29], [bx, by - 46], [bx + 12, by - 29]], RAMP.slate[3]); P.poly([[bx, by - 46], [bx + 12, by - 29], [bx, by - 29]], RAMP.slate[2]); P.vline(bx, by - 52, 6, '#2a2d31');
  // playground railings along the south edge of the yard (the yard itself is ground: terrain draws it)
  const r0 = east ? Xw(B, xb) : Xw(B, 0), r1 = east ? Xw(B, W) : Xw(B, xa), ry = B.yG - Math.round(1.1 * K);
  P.hline(r0, ry, r1 - r0, '#1d2124'); P.hline(r0, ry + 9, r1 - r0, '#1d2124'); for (let x = r0; x < r1; x += 3) P.vline(x, ry - 1, 13, '#2a2f36');
  const gx = Math.round((r0 + r1) / 2); P.rect(gx - 20, ry - 1, 40, 14, 0); for (let x = gx - 20; x < gx + 20; x += 4) P.vline(x, ry, 13, '#2a2f36');
  signBoard(B, gx, ry - 12, 74, 9, 'MERROWBY ACADEMY', { bg: '#1d2124', fg: '#e3c27c', border: false, shadow: false });
  P.vline(gx - 20, ry - 12, 25, '#1d2124'); P.vline(gx + 19, ry - 12, 25, '#1d2124');
}

function church(B, S, spec) {
  if (spec?.structure) civicGrounds(spec,spec,B.P,B.G,null,B.yG-B.Dpx,B.x0);
  const { P, G } = B; const W = Wm(B), D = Dm(B); const west = S.facing !== 'e';
  const fx = (x) => (west ? x : W - x); const span = (a, b) => [Math.min(fx(a), fx(b)), Math.max(fx(a), fx(b))];
  const zc = D / 2; const stoneC = S.col;
  const [tx0, tx1] = span(6, 13.2), [nx0, nx1] = span(13.2, 25), [cx0, cx1] = span(25, 34);
  // The open graveyard isn't part of the church's roof. Fit the tall
  // belfry separately, keeping each wall on its actual footprint.
  const plan={...B,sz:1}, tower={...B,yG:B.yG-Math.round((zc-3.6)*16*(1-B.sz))};
  const chan = section(plan, { x0m: cx0, x1m: cx1, z0: zc - 3.9, z1: zc + 3.9, eaves: 5.0, roof: { kind: 'gable', mat: 'slate', rise: Math.round(3 * K), seed: 1 }, wall: 'stone', col: stoneC });
  const tw = section(tower, { x0m: tx0, x1m: tx1, z0: zc - 3.6, z1: zc + 3.6, eaves: 11.6, roof: { kind: 'pyramid', mat: 'slate', rise: Math.round(7 * K), over: 0, seed: 2 }, wall: 'stone', col: '#d6cbb0' });
  const nave = section(plan, { x0m: nx0, x1m: nx1, z0: zc - 6.2, z1: zc + 6.2, eaves: 6.4, roof: { kind: 'gable', mat: 'slate', rise: Math.round(4.5 * K), seed: 3 }, wall: 'stone', col: stoneC });
  const glass = ['#ffb85c', '#ff7aa8', '#9fb8ff', '#ffd58a'];
  const lancet = (Bs, cx, w, h) => { const y = Bs.yG - Math.round(1.5 * K) - h; win(B, cx, y, w, h, { frame: '#e0d5b9', lancet: true, arch: true, sill: true, curtains: false }); for (let j = 2; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const c = glass[(i + Math.floor(j / 3)) % 4]; G.set(Math.round(cx - w / 2) + i, y + j, c); } };
  for (let k = 0; k < 4; k++) { const cx = nave.x0 + ((k + 0.5) * (nave.x1 - nave.x0)) / 4; lancet(nave, cx, 10, 34); }
  for (let k = 1; k < 4; k++) { const bx = Math.round(nave.x0 + (k * (nave.x1 - nave.x0)) / 4) - 3; const st = ramp('#bfb49a'); P.rect(bx, nave.yE + 10, 6, nave.yG - nave.yE - 10, st[2]); P.vline(bx, nave.yE + 10, nave.yG - nave.yE - 10, st[3]); P.vline(bx + 5, nave.yE + 10, nave.yG - nave.yE - 10, st[1]); P.poly([[bx, nave.yE + 10], [bx + 6, nave.yE + 4], [bx + 6, nave.yE + 10]], st[3]); }
  lancet(chan, (chan.x0 + chan.x1) / 2, 12, 30);
  // tower: belfry louvres, clock-less stage, battlements, weathervane
  const tcx = Math.round((tw.x0 + tw.x1) / 2);
  P.rect(tcx - 8, tw.yE + 26, 16, 22, RAMP.ink[1]); for (let y = tw.yE + 30; y < tw.yE + 46; y += 4) P.hline(tcx - 7, y, 14, '#4a3a2c'); P.poly([[tcx - 8, tw.yE + 26], [tcx, tw.yE + 18], [tcx + 8, tw.yE + 26]], RAMP.ink[1]);
  lancet(tw, tcx, 10, 40);
  for (let x = tw.x0; x < tw.x1; x += 8) P.rect(x, tw.yE - 5, 5, 5, ramp('#d6cbb0')[3]);
  stringCourse(B, tw.x0, tw.x1, tw.yE + 1, '#e8dfc6'); stringCourse(B, tw.x0, tw.x1, tw.yG - Math.round(9 * K), '#e8dfc6');
  const ty = tw.ridgeY ?? tw.top; P.vline(tcx, ty - 16, 16, '#2a2d31'); P.hline(tcx - 5, ty - 12, 11, '#2a2d31'); P.rect(tcx - 1, ty - 18, 3, 3, RAMP.gold[3]); P.poly([[tcx, ty - 16], [tcx + 7, ty - 15], [tcx, ty - 13]], RAMP.gold[2]);
  signBoard(B, (nave.x0 + nave.x1) / 2, nave.yG - 14, 64, 9, S.sign, { bg: '#2f5d46', fg: '#f3ede2', border: true, shadow: false });
  // West porch directly on the approach from the lychgate.
  const x = tw.x0, y = B.yG - Math.round(B.Dpx/2);
  for(let i=-14;i<=14;i++){
    const top=y-25+Math.round(i*i/18);
    P.vline(x+13+i,top,20+y-top,'#645846');
    if(Math.abs(i)<14)P.vline(x+13+i,top+1,17+y-top,'#e8d4aa');
    if(Math.abs(i)>10)continue;
    P.vline(x+13+i,top+5,14+y-top,'#372634');
    if(i&&Math.abs(i)<10)P.vline(x+13+i,top+7,10+y-top,i%3?'#855638':'#5c3729');
  }
  for(const k of [-9,11])P.hline(x+4,y+k,19,'#30272c');
  P.rect(x+11,y-25,5,6,'#f1e4bc');
  for(const k of [9,15])P.rect(x+k,y+1,3,3,'#f7c657');
  for(const k of [16,19])P.rect(x-2,y+k,31,2,'#b8a38a');
  P.rect(x-6,y-14,7,11,'#4a3530');
  P.rect(x-5,y-12,5,6,'#ffc557');
  P.rect(x-4,y-11,3,4,'#fffac9');
  G.rect(x-5,y-12,5,6,'#ffd168');
}

function fire(B, S) {
  const { P, G } = B; const W = Wm(B), D = Dm(B); const north = S.facing === 'n';
  const zb0 = north ? 7 : 0, zb1 = north ? D : D - 7;
  const Bs = section(B, { x0m: 0, x1m: W, z0: zb0, z1: zb1, eaves: 8.8, roof: { kind: 'flat', mat: 'felt', ac: 1, vents: 3, parapet: '#ddd3bf', seed: 6 }, wall: 'brick', col: S.col });
  quoins(B, Bs.x0, Bs.yE, Bs.yG - 2, '#ddd3bf'); quoins(B, Bs.x1, Bs.yE, Bs.yG - 2, '#ddd3bf', true);
  if (north) {
    for (let k = 0; k < 5; k++) { const cx = Bs.x0 + ((k + 0.5) * (Bs.x1 - Bs.x0)) / 5; win(B, cx, Bs.yE + 14, 16, 22, { lintel: '#ddd3bf', lit: lit(B, 0.6), seed: k }); if (k !== 2) win(B, cx, Bs.yG - 42, 16, 22, { lintel: '#ddd3bf', lit: lit(B, 0.6), curtains: false, seed: k + 5 }); }
    door(B, (Bs.x0 + Bs.x1) / 2, 14, 27, '#b8171d', { fan: false, surround: '#ddd3bf' }); pipe(B, Bs.x1 - 70, Bs.yE, Bs.yG);
    // hose-drying rail and a ladder rack against the back wall
    P.rect(Bs.x1 - 60, Bs.yG - 30, 40, 2, RAMP.metal[2]); for (let k = 0; k < 5; k++) P.rect(Bs.x1 - 58 + k * 8, Bs.yG - 28, 3, 20, '#c3cbd2');
  } else {
    for (const [k, x] of [-9.2, -3.4, 2.4].entries()) { const dx = Xw(B, W / 2 + x + 2.2) ; const dw = 4.4 * 16; P.rect(dx - dw / 2, Bs.yG - Math.round(5.2 * K), dw, Math.round(5.2 * K), '#b8171d'); for (let y = Bs.yG - Math.round(5.2 * K) + 6; y < Bs.yG; y += 9) P.hline(dx - dw / 2 + 2, y, dw - 4, '#8f1216'); P.rect(dx - dw / 2 + 4, Bs.yG - Math.round(4.6 * K), dw - 8, 10, RAMP.glass[1]); G.rect(dx - dw / 2 + 4, Bs.yG - Math.round(4.6 * K), dw - 8, 10, LIGHT.window); void k; }
  }
  cornice(B, Bs.x0, Bs.x1, Bs.yE + 1, '#ddd3bf', 4);
  // drill tower (rear corner), only its part above the main roof is visible
  const [t0, t1] = north ? [0.4, 5.2] : [W - 5.2, W - 0.4]; const tz1 = north ? D - 0.4 : 5.2; const TH = 18.5;
  const x0 = Xw(B, t0), x1 = Xw(B, t1); const yb = Yw(B, tz1, 8.8), yt = Yw(B, tz1, TH); const R = ramp('#6e3a2c');
  const Bt = { ...B, yG: Yw(B, tz1, 0) }; wallFill(Bt, x0, x1, yt, yb, 'brick', '#6e3a2c');
  for (let f = 0; f < 3; f++) { const y0 = Yw(B, tz1, 8.8 + 0.9 + f * 3.1 + 2.0); P.rect(Math.round((x0 + x1) / 2 - 14), y0, 28, 24, RAMP.ink[1]); P.hline(Math.round((x0 + x1) / 2 - 14), y0 + 23, 28, '#ddd3bf'); }
  const tt = Yw(B, tz1 - 4.8, TH); P.rect(x0 - 2, tt, x1 - x0 + 4, yt - tt + 4, '#ddd3bf'); P.rect(x0, tt + 2, x1 - x0, yt - tt - 2, '#4d4f53'); P.hline(x0 - 2, tt, x1 - x0 + 4, '#efe8da');
  for (let x = x0; x <= x1; x += 12) P.vline(x, tt - 12, 12, '#c9ccd1'); P.hline(x0, tt - 12, x1 - x0, '#c9ccd1');
  void R;
  if (north) roofSign({ ...B, x0: Bs.x0, x1: Bs.x1, top: Bs.top }, { ...S, bg: '#b8171d', fg: '#ffffff', awning: null });
  else signBoard(B, (Bs.x0 + Bs.x1) / 2, Bs.yE + 8, 170, 11, S.sign, { bg: '#b8171d', fg: '#ffffff', lit: true });
  void column; void awning;
}

export const CIVIC3 = { station, market, school, church, fire };
