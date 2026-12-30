import { signLetters } from './sign-letters.js';
// landmarks.js — non-building landmark art: pier deck (+ legs) and railings, the pier arch, the bandstand,
// railway platforms with canopies, sea wall and promenade railing strips, smoke puffs, lighthouse beam.
//
// Every function returns a "placed sprite" { canvas, glow?, w, h, ax, ay, wx, wz, layer } meaning: draw
// canvas at world-pixel (wx·PPM − ax, wz·PPM − ay). (wx, wz) is the sort anchor (ground point, y = 0).
//   layer: 'ground' = draw with the ground (before entities: decks, platform tops, sea wall)
//          'sorted' = sort with entities by wz (arch, bandstand)
//          'over'   = draw after entities (railings along a deck, canopies people walk under)
//
// paintPier(p?)          -> { deck, rails, arch }   p = world.pier shape { x0,x1,z0,z1,deckY,head{} } (defaults
//                           match src/world/outdoor.js). deck = planks + head fascia + cast-iron legs (ground),
//                           rails = side railings (over) + head railings (front rails baked in, over).
// paintBandstand(cx, cz) -> sorted sprite (octagonal stage 0.9 m, green columns, conical roof, gold finial)
// paintPlatform(pl, o)   -> { base (ground), canopy (over) }  pl = { x0,x1,z0,z1 }, o = { y: 0.95, edge: 'n'|'s',
//                           canopy: true } (one entry of world.rail.platforms; edge = side facing the track)
// paintSeaWall(lenM)     -> { canvas, w, h, ax: 0, ay: 0 }   tileable strip: coping at row 0, face below (lay it
//                           with its top-left at (x·PPM, SEA_Z·PPM)); ground layer
// paintRailing(lenM, col?) -> { canvas, w, h, ax: 0, ay }  front-facing iron railing (1.1 m), ay = base row
// paintSmoke()           -> { frames: [canvas ×6], w, h, ax, ay, fps }  one puff rising; spawn at a chimney top
// paintBeam()            -> { frames: [canvas ×8], w, h, ax, ay }  glow-only lighthouse sweep (add with bloom)
import { railStops } from '../../core/rail-line.js';
import { platformSign } from './platform-sign.js';
import { PPM, RAMP, LIGHT } from './palette.js';
import { K, Pix, ramp, text, textW } from './buildings-kit.js';
import { dome } from './buildings-parts.js';

// A world-aligned layer: plan box in metres, pads in px for things rising (top) or hanging below (bottom).
export function worldLayer(x0, z0, x1, z1, padTop = 0, padBot = 0, padX = 0) {
  const w = Math.ceil((x1 - x0) * PPM) + 2 * padX, h = Math.ceil((z1 - z0) * PPM) + padTop + padBot;
  const P = new Pix(w, h), G = new Pix(w, h);
  const X = (x) => Math.round((x - x0) * PPM) + padX, Y = (z, y = 0) => Math.round((z - z0) * PPM + padTop - y * K);
  const finish = (layer, wx = (x0 + x1) / 2, wz = z1) => ({ canvas: P.toCanvas(), glow: G.any() ? G.toCanvas() : null, w, h, ax: X(wx), ay: Y(wz), wx, wz, layer });
  return { P, G, X, Y, w, h, finish };
}

const PIER = { x0: -51, x1: -39, z0: 262, z1: 412, deckY: 1.6, ramp: 10, head: { x0: -66, x1: -24, z0: 412, z1: 446 } };

export function paintPier(p = PIER, lamps = true) {
  p = { ...PIER, ...p }; const H = p.head || PIER.head; const dy = p.deckY;
  const bx0 = Math.min(p.x0, H.x0), bx1 = Math.max(p.x1, H.x1);
  const L = worldLayer(bx0, p.z0, bx1, H.z1, 40, 30); const { P, X, Y } = L; const Wd = ramp('#b58a5e'), Dk = ramp('#5a4232');
  const yAt = (z) => (z < p.z0 + p.ramp ? 0.15 + (dy - 0.15) * ((z - p.z0) / p.ramp) : dy);
  const plank = (xa, xb, za, zb) => {
    for (let j = 0; j < (zb - za) * PPM; j++) {
      const z = za + j / PPM; const sy = Y(z, yAt(z)); const r = j % 4;
      for (let x = X(xa); x < X(xb); x++) {
        const joint = (x - X(xa) + Math.floor(j / 4) * 23) % 47 === 0; const n = ((x * 7 + Math.floor(j / 4) * 13) % 29);
        let c = r === 3 ? Wd[1] : joint ? Wd[1] : n === 0 && r === 1 ? Wd[1] : r === 0 ? Wd[3] : (Math.floor(j / 4) & 1 ? Wd[2] : Wd[2]);
        if (x - X(xa) < 2) c = x === X(xa) ? Wd[4] : Wd[3]; if (X(xb) - x <= 2) c = Dk[1];
        P.set(x, sy, c); P.set(x, sy + 1, c);
      }
    }
  };
  plank(p.x0, p.x1, p.z0, H.z0); plank(H.x0, H.x1, H.z0, H.z1);
  // head fascia + cast-iron legs with cross bracing down to the water
  const fy = Y(H.z1, dy), ly = Y(H.z1, -1.6); const Ir = ramp('#3d4a4a');
  P.rect(X(H.x0), fy, X(H.x1) - X(H.x0), 8, Dk[1]); P.hline(X(H.x0), fy, X(H.x1) - X(H.x0), Dk[3]); P.hline(X(H.x0), fy + 7, X(H.x1) - X(H.x0), Dk[0]);
  for (let x = X(H.x0) + 4; x < X(H.x1); x += 7 * PPM) {
    P.rect(x, fy + 8, 5, ly - fy - 8, Ir[2]); P.vline(x, fy + 8, ly - fy - 8, Ir[3]); P.vline(x + 4, fy + 8, ly - fy - 8, Ir[0]);
    if (x + 7 * PPM < X(H.x1)) for (let i = 0; i < 7 * PPM - 5; i++) { const t = i / (7 * PPM - 5); P.set(x + 5 + i, Math.round(fy + 10 + t * (ly - fy - 14)), Ir[1]); P.set(x + 5 + i, Math.round(ly - 4 - t * (ly - fy - 14)), Ir[1]); }
  }
  const deck = L.finish('ground', (p.x0 + p.x1) / 2, H.z1);
  // railings: side rails seen from above, the head's front rails seen face-on
  const R = worldLayer(bx0, p.z0, bx1, H.z1, 40, 30); const Rl = ramp('#e9e4d6');
  const side = (x, za, zb) => { for (let j = 0; j < (zb - za) * PPM; j++) { const z = za + j / PPM; const y = R.Y(z, yAt(z) + 1.1); R.P.rect(R.X(x) - 1, y, 2, 2, Rl[3]); R.P.set(R.X(x) + 1, y, Rl[1]); if (j % 48 === 0) { R.P.rect(R.X(x) - 2, y - 1, 4, 4, Rl[4]); } } };
  // Standalone art needs its own lamps. Live play uses physical posts.
  if (lamps)
  for (let z = p.z0 + 16; z < H.z0; z += 18) for (const x of [p.x0 + 0.4, p.x1 - 0.4]) { const lx = R.X(x), yb = R.Y(z, yAt(z)), yt = R.Y(z, yAt(z) + 4.2); R.P.rect(lx - 1, yt, 2, yb - yt, '#2a3a3a'); R.P.hline(lx - 4, yt + 2, 9, '#2a3a3a'); for (const dx of [-4, 4]) { R.P.rect(lx + dx - 1, yt - 2, 3, 4, '#f8e6bc'); R.P.set(lx + dx, yt - 3, '#2a3a3a'); R.G.rect(lx + dx - 2, yt - 3, 5, 6, LIGHT.sodium); } }
  side(p.x0 + 0.1, p.z0 + 0.5, H.z0); side(p.x1 - 0.15, p.z0 + 0.5, H.z0); side(H.x0 + 0.1, H.z0, H.z1); side(H.x1 - 0.15, H.z0, H.z1);
  const front = (xa, xb, z) => { const yt = R.Y(z, dy + 1.1), yb = R.Y(z, dy); R.P.hline(R.X(xa), yt, R.X(xb) - R.X(xa), Rl[4]); R.P.hline(R.X(xa), yt + 1, R.X(xb) - R.X(xa), Rl[1]); R.P.hline(R.X(xa), yb - 2, R.X(xb) - R.X(xa), Rl[2]); for (let x = R.X(xa); x < R.X(xb); x += 4) R.P.vline(x, yt, yb - yt, (x / 4) % 12 === 0 ? Rl[4] : Rl[2]); };
  front(H.x0, p.x0, H.z0 + 0.1); front(p.x1, H.x1, H.z0 + 0.1); front(H.x0, H.x1, H.z1 - 0.1);
  const rails = R.finish('over', (p.x0 + p.x1) / 2, H.z1);
  return { deck, rails, arch: paintPierArch((p.x0 + p.x1) / 2, p.z0 + 1.5) };
}

export function paintPierArch(cx = -45, cz = 263.5) {
  const L = worldLayer(cx - 7.2, cz - 1.2, cx + 7.2, cz + 0.8, Math.round(7.4 * K), 2); const { P, G, X, Y } = L; const C = ramp('#f2ede2'), T = ramp('#2a6f75');
  for (const s of [-1, 1]) {
    const x = X(cx + s * 6 - 0.5), yb = Y(cz + 0.5, 0), yt = Y(cz + 0.5, 6.2);
    P.rect(x, yt, 16, yb - yt, C[2]); P.vline(x, yt, yb - yt, C[4]); P.vline(x + 15, yt, yb - yt, C[0]); for (let y = yb - 8; y > yt; y -= 10) P.hline(x, y, 16, C[1]);
    P.rect(x, Y(cz - 0.5, 6.2), 16, yt - Y(cz - 0.5, 6.2), C[3]); P.rect(x - 3, Y(cz - 0.7, 6.5), 22, 6, C[3]); P.hline(x - 3, Y(cz - 0.7, 6.5) + 5, 22, C[1]);
    dome(P, x + 8, Y(cz, 6.6), 9, 10, T, (t) => Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)) * 0.9 + 0.1);
  }
  const sx0 = X(cx - 6), sx1 = X(cx + 6), sy = Y(cz + 0.2, 6.0), sh = Math.round(1.0 * K);
  P.rect(sx0, sy, sx1 - sx0, sh, T[2]); P.hline(sx0, sy, sx1 - sx0, T[3]); P.hline(sx0, sy + sh - 1, sx1 - sx0, T[0]);
  const pier=signLetters('MERROWBY PIER',sx1-sx0-6,15);
  if(pier){
    P.rect(sx0,sy+sh-1,sx1-sx0,17-sh,T[2]);
    P.hline(sx0,sy+16,sx1-sx0,T[0]);
  }
  for(const layer of [P,G]){
    const shadow=layer===P?T[0]:null;
    if(pier)pier(layer,(sx0+sx1)/2,sy+1,'#f6e7b8',shadow);
    else text(layer, Math.round((sx0 + sx1) / 2 - textW('MERROWBY PIER') / 2), sy + 3, 'MERROWBY PIER', '#f6e7b8', {shadow});
  }
  for (let k = 0; k < 11; k++) { const bx = X(cx - 5.5 + k * 1.1), by = sy - 3; P.rect(bx, by, 2, 2, '#f8e6bc'); G.rect(bx - 1, by - 1, 4, 4, LIGHT.windowHot); }
  return L.finish('sorted', cx, cz + 0.5);
}

export function paintBandstand(cx = -24, cz = -18) {
  const r0 = 4.6, rr = 5.4; const L = worldLayer(cx - 6, cz - 6, cx + 6, cz + 6, Math.round(7 * K), 4); const { P, X, Y } = L;
  const Cr = ramp('#efe9da'), Gn = ramp('#2f5d46'), Rf = ramp('#3f6f56');
  const oct = (r, y) => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [X(cx + Math.cos(a) * r), Y(cz + Math.sin(a) * r, y)]; });
  // stage: side band then top
  for (let y = 0; y < 0.9; y += 1 / K) P.poly(oct(r0, y), (x, yy) => (x < X(cx) - 30 ? Cr[3] : x > X(cx) + 30 ? Cr[1] : Cr[2]));
  for (let x = X(cx - r0); x < X(cx + r0); x += 6) for (let y = Y(cz, 0); y < Y(cz + r0, 0); y++) if (P.get(x, y)) P.set(x, y, Cr[1]);
  P.poly(oct(r0, 0.9), (x, y) => ((x + y) % 7 === 0 ? RAMP.wood[2] : RAMP.wood[3]));
  // columns (south half visible under the roof)
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const x = X(cx + Math.cos(a) * 4.1), yb = Y(cz + Math.sin(a) * 4.1, 0.9), yt = Y(cz + Math.sin(a) * 4.1, 4.3); P.rect(x - 1, yt, 3, yb - yt, Gn[2]); P.vline(x - 1, yt, yb - yt, Gn[3]); }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (Math.sin(a) <= 0.1) continue; const x = X(cx + Math.cos(a) * 4.1), y = Y(cz + Math.sin(a) * 4.1, 0.9); P.rect(x - 3, y - 2, 7, 2, '#e9e4d6'); }
  // frieze ring + conical roof (true plan circles) + finial
  for (let y = 4.3; y < 4.65; y += 1 / K) P.poly(oct(rr, y), Cr[3]);
  const top = Y(cz, 5.6); const base = Y(cz, 4.65);
  for (let s = 0; s <= 30; s++) { const t = s / 30, r = rr * (1 - t); if (r < 0.1) break; const yc = base + (top - base) * t; const pts = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [X(cx + Math.cos(a) * r), yc + Math.sin(a) * r * PPM]; }); P.poly(pts, (x, y) => { const u = (x - X(cx)) / (rr * PPM), v = (y - yc) / (rr * PPM); const l = -u * 0.8 - v * 0.6; const rib = Math.round(Math.atan2(v, u) * 8 / Math.PI) % 2 === 0 && Math.abs(Math.atan2(v, u) * 8 / Math.PI - Math.round(Math.atan2(v, u) * 8 / Math.PI)) < 0.06; return rib ? Rf[1] : l > 0.35 ? Rf[4] : l > 0 ? Rf[3] : l > -0.4 ? Rf[2] : Rf[1]; }); }
  P.rect(X(cx) - 1, top - 10, 3, 10, RAMP.gold[2]); P.rect(X(cx) - 2, top - 13, 5, 4, RAMP.gold[3]); P.set(X(cx) - 1, top - 13, RAMP.gold[4]);
  return L.finish('sorted', cx, cz + r0);
}

export function paintPlatform(pl, o = {}) {
  const y = o.y ?? 0.95; const L = worldLayer(pl.x0, pl.z0, pl.x1, pl.z1, 14, 2); const { P, X, Y } = L; const Pv = RAMP.pave, Br = ramp('#8a4a36');
  const yt = Y(pl.z0, y), yb = Y(pl.z1, y), yg = Y(pl.z1, 0);
  P.frect(X(pl.x0), yt, X(pl.x1) - X(pl.x0), yb - yt, (x, yy) => ((yy - yt) % 12 === 0 || (x - X(pl.x0) + ((yy - yt) / 12 | 0) * 6) % 24 === 0 ? Pv[1] : Pv[2]));
  const edgeN = o.edge === 'n'; const ey = edgeN ? yt : yb - 12;
  P.rect(X(pl.x0), ey + (edgeN ? 4 : 0), X(pl.x1) - X(pl.x0), 8, '#e6c34a'); P.rect(X(pl.x0), edgeN ? yt : yb - 3, X(pl.x1) - X(pl.x0), 3, Pv[3]);
  P.frect(X(pl.x0), yb, X(pl.x1) - X(pl.x0), yg - yb, (x, yy) => ((yg - yy) % 4 === 0 ? Br[1] : (x + ((yg - yy) / 4 | 0) * 4) % 8 === 0 ? Br[1] : Br[2]));
  P.hline(X(pl.x0), yb, X(pl.x1) - X(pl.x0), Pv[3]); P.hline(X(pl.x0), yb + 1, X(pl.x1) - X(pl.x0), Pv[0]);
  const base = L.finish('ground', (pl.x0 + pl.x1) / 2, pl.z1);
  if (o.canopy === false) return { base };
  const C = worldLayer(pl.x0, pl.z0 - 0.4, pl.x1, pl.z1 + 0.4, Math.round(4.6 * K), 2); const zc = (pl.z0 + pl.z1) / 2; const Rf = ramp('#5a6066'), Gn = ramp('#2f4a3a');
  const cx0 = pl.x0 + 6, cx1 = pl.x1 - 4;
  for (let x = pl.x0 + 8; x < pl.x1 - 6; x += 9) { const xx = C.X(x), y0 = C.Y(zc, y + 3.6), y1 = C.Y(zc, y); C.P.rect(xx - 1, y0, 3, y1 - y0, Gn[2]); C.P.vline(xx - 1, y0, y1 - y0, Gn[3]); }
  C.P.frect(C.X(cx0), C.Y(pl.z0 - 0.3, y + 3.6), C.X(cx1) - C.X(cx0), C.Y(zc, y + 4.2) - C.Y(pl.z0 - 0.3, y + 3.6), (x) => ((x - C.X(cx0)) % 8 === 0 ? Rf[2] : Rf[4]));
  C.P.frect(C.X(cx0), C.Y(zc, y + 4.2), C.X(cx1) - C.X(cx0), C.Y(pl.z1 + 0.3, y + 3.6) - C.Y(zc, y + 4.2), (x) => ((x - C.X(cx0)) % 8 === 0 ? Rf[1] : Rf[3]));
  C.P.hline(C.X(cx0), C.Y(zc, y + 4.2), C.X(cx1) - C.X(cx0), Rf[4]);
  const vy = C.Y(pl.z1 + 0.3, y + 3.6); C.P.rect(C.X(cx0), vy, C.X(cx1) - C.X(cx0), 4, '#7a2430'); for (let x = C.X(cx0); x < C.X(cx1); x += 3) C.P.set(x, vy + 4, '#7a2430');
  const station=signLetters('MERROWBY',154,15);
  for (let x = pl.x0 + 14; x < pl.x1 - 10; x += 30) {
    const bx=C.X(x),by=vy+6,w=station?160:40;
    C.P.rect(bx-w/2,by,w,station?17:8,'#7a2430');
    for(const layer of [C.P,C.G]){
      if(station)station(layer,bx,by+1,'#ffffff');
      else text(layer,bx-Math.round(textW('MERROWBY')/2),by+2,'MERROWBY','#ffffff');
    }
  }
  // A break in the south canopy leaves the tram doors, platform sign and
  // people boarding at Central visible. Keep the actual iron posts in place.
  const centre = railStops[1].x;
  if (edgeN && centre > pl.x0 && centre < pl.x1) {
    const a = C.X(centre-10), b = C.X(centre+10);
    for (const p of [C.P,C.G]) p.rect(a,0,b-a,C.h,0);
    const posts=[];
    for (let x=pl.x0+8; x<pl.x1-6; x+=9) if (Math.abs(x-centre)<10) posts.push(C.X(x));
    if(posts.length===2)platformSign(C.P,railStops[1],posts[0],posts[1],C.Y(zc,y+3.6),C.Y(zc,y));
  }
  return { base, canopy: C.finish('over', (pl.x0 + pl.x1) / 2, pl.z1 + 0.4) };
}

export function paintSeaWall(lenM) {
  const w = Math.round(lenM * PPM), h = 30; const P = new Pix(w, h); const S = ramp('#9a9286'), Cp = ramp('#c9c1b0');
  P.rect(0, 0, w, 4, Cp[3]); P.hline(0, 0, w, Cp[4]); P.hline(0, 3, w, Cp[1]);
  P.frect(0, 4, w, h - 4, (x, y) => { const r = (y - 4) / 6 | 0; if ((y - 4) % 6 === 5) return S[1]; if ((x + r * 9) % 18 === 0) return S[1]; return ((x * 13 + r * 7) % 31 === 0) ? S[3] : y > h - 8 ? S[1] : S[2]; });
  for (let x = 0; x < w; x++) if ((x * 7) % 11 < 3) P.set(x, h - 1, RAMP.sage[1]);
  return { canvas: P.toCanvas(), w, h, ax: 0, ay: 0, layer: 'ground' };
}

export function paintRailing(lenM, col = '#2a6f75') {
  const w = Math.round(lenM * PPM), h = Math.round(1.25 * K) + 2; const P = new Pix(w, h); const R = ramp(col); const yt = 1, yb = h - 1;
  P.hline(0, yt, w, R[3]); P.hline(0, yt + 1, w, R[1]); P.hline(0, yb - 3, w, R[2]);
  for (let x = 0; x < w; x += 3) P.vline(x, yt, yb - yt, (x % 48) === 0 ? R[3] : R[2]);
  for (let x = 0; x < w; x += 48) { P.rect(x - 1, yt - 1, 3, yb - yt + 1, R[2]); P.set(x, yt - 1, RAMP.gold[3]); }
  return { canvas: P.toCanvas(), w, h, ax: 0, ay: yb, layer: 'sorted' };
}

export function paintSmoke() {
  const w = 14, h = 22, frames = []; const C = ['#d9d4c8', '#c2bdb3', '#a8a49d'];
  for (let f = 0; f < 6; f++) {
    const P = new Pix(w, h); const t = f / 5; const r = 1.6 + t * 3.6, cy = h - 3 - t * 14, cx = 7 + Math.sin(t * 3) * 1.5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - cx, (y - cy) * 1.1); if (d > r) continue; if (t > 0.5 && (x + y + f) % (t > 0.8 ? 2 : 3) === 0) continue; P.set(x, y, d < r * 0.45 && x < cx ? C[0] : d < r * 0.8 ? C[1] : C[2]); }
    frames.push(P.toCanvas());
  }
  return { frames, w, h, ax: 7, ay: h - 1, fps: 4 };
}

export function paintBeam() {
  const w = 120, h = 64, frames = []; const cx = 60, cy = 32;
  for (let f = 0; f < 8; f++) {
    const P = new Pix(w, h); const a = (f / 8) * Math.PI * 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = (y - cy) * 1.8; const d = Math.hypot(dx, dy); if (d < 2 || d > 60) continue; let da = Math.atan2(dy, dx) - a; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) < 0.16 - d * 0.0012) P.set(x, y, d < 25 ? LIGHT.windowHot : LIGHT.window); }
    P.rect(cx - 2, cy - 2, 5, 5, LIGHT.windowHot); frames.push(P.toCanvas());
  }
  return { frames, w, h, ax: 60, ay: 32 };
}
