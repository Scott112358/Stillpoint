// people-acts.js: the player's activity poses (showering, cooking, phoning, throwing, sipping, strumming...)
// and the sleeper under a duvet. Pure painters on the same chibi body as people.js (people-body.js).
//
// paintPlayerActs(appearance) -> sheet
//   appearance = src/player/appearance.js look (sanitised). Same frame size and anchor as paintPlayer:
//   { canvas, w, h, fw:32, fh:42, ax:16, ay:39, frames, anims, fps }
//   anims[name] = { down:[...], up:[...] } (only 'down' = facing the camera and 'up' = back to the camera are painted;
//   an anim missing a view falls back to the other in the engine's pickFrame). Names:
//     reach  (2)  forearms forward: cooking, piano, claw machine, telescope       down + up
//     armsUp (2)  both hands above the head, scrubbing: shower                    down + up
//     pull   (2)  hands together overhead, then hauled down: bell rope           down + up
//     phone  (2)  receiver at the left ear (frame 2 talks)                        down
//     throw  (2)  wind-up, release: bread, stones, darts                          down + up
//     sip    (2)  mug to the mouth, then lowered                                  down
//     lick   (2)  ice-cream cone to the mouth, then lowered                       down
//     strum  (2)  ukulele across the chest, strumming hand alternates            down
//     hold   (1)  both hands together in front (rod, binoculars)                  down + up
//     hands  (2)  hands at the face (washing, mirror)                             down
// paintSleeper(appearance, blanket) -> { canvas, w:20, h:30, ax:10, ay:15 }
//   Top-down: head on a pillow at the TOP (north), duvet over the body below it. Anchor = centre.
// Sheets are cached by look; clearActsCache() drops them.
import { Px, outline, packSheet, ramp, C } from './people-px.js';
import { dims, drawFigure } from './people-body.js';
import { drawHead } from './people-head.js';
import { playerToLook, normLook } from './people.js';

export const FW = 32, FH = 42, AX = 16, AY = 39;
const cache = new Map();
export function clearActsCache() { cache.clear(); }
const FPS = { reach: 3, armsUp: 4, pull: 1.6, phone: 1.5, throw: 2, sip: 0.8, lick: 1.2, strum: 5, hold: 1, hands: 3 };
const HIDE = { l: 99, r: 99 };

// 2-px limb along a polyline of [x,y] points; the last two pixels are the hand.
function limb(px, pts, sl, sk, hand = sk.b) {
  const cells = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) cells.push([Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n)]);
  }
  cells.forEach(([x, y], i) => {
    const isHand = i >= cells.length - 2;
    px.set(x, y, isHand ? hand : sl.b); px.set(x + 1, y, isHand ? sk.sh : sl.sh);
  });
  const [hx, hy] = cells[cells.length - 1]; px.set(hx, hy, sk.hi);
  return [hx, hy];
}

function frames(L, D) {
  const sk = ramp(L.skin), sl = ramp(L.coat ? L.coat.color : L.top), ink = C('#1d1d1f'), wood = ramp('#b0825a');
  const cx = AX, gy = AY - 1, ty = gy - D.T + 1, T0 = ty + D.hh, half = D.bw >> 1, lx = cx - half - 1, rx = cx + half + D.belly;
  const SL = [lx, T0 + 1], SR = [rx, T0 + 1];
  const base = (view, extra = {}) => { const px = new Px(FW, FH); drawFigure(px, L, D, view, { cx, gy, mode: 'stand', arms: HIDE, ...extra }); return px; };
  const fin = (px) => outline(px);
  const out = {};
  const put = (name, view, px) => { (out[name] = out[name] || {}); (out[name][view] = out[name][view] || []).push(fin(px)); };
  // ── facing the camera ──
  for (const k of [0, 1]) { const p = base('down'); limb(p, [SL, [lx - 2, T0 + 4], [cx - 3 + k, T0 + 6 - k]], sl, sk); limb(p, [SR, [rx + 1, T0 + 4], [cx + 2 - k, T0 + 6]], sl, sk); put('reach', 'down', p); }
  for (const k of [0, 1]) { const p = base('down', { bob: k }); limb(p, [SL, [lx - 3, T0 - 2], [cx - 4 + k, ty - 1 + k]], sl, sk); limb(p, [SR, [rx + 2, T0 - 2], [cx + 3 - k, ty - k]], sl, sk); put('armsUp', 'down', p); }
  { const p = base('down'); limb(p, [SL, [lx - 2, T0 - 3], [cx - 1, ty - 3]], sl, sk); limb(p, [SR, [rx + 1, T0 - 3], [cx, ty - 3]], sl, sk); put('pull', 'down', p);
    const q = base('down', { bob: 1 }); limb(q, [SL, [lx - 2, T0 + 1], [cx - 1, ty + 2]], sl, sk); limb(q, [SR, [rx + 1, T0 + 1], [cx, ty + 2]], sl, sk); put('pull', 'down', q); }
  for (const k of [0, 1]) {
    const p = base('down', { talk: !!k }); limb(p, [SR, [rx, T0 + 4], [rx - 1, T0 + D.TL - 2]], sl, sk);
    const [hx, hy] = limb(p, [SL, [lx - 3, T0 + 3], [lx - 2, ty + 5]], sl, sk);
    for (let j = -2; j <= 3; j++) p.set(hx - 1, hy + j, ink); p.set(hx, hy - 2, ink); p.set(hx, hy + 3, ink); put('phone', 'down', p);
  }
  { const p = base('down'); limb(p, [SL, [lx, T0 + 4], [lx + 1, T0 + D.TL - 2]], sl, sk); limb(p, [SR, [rx + 3, T0 - 1], [rx + 1, ty + 1]], sl, sk); put('throw', 'down', p);
    const q = base('down'); limb(q, [SL, [lx, T0 + 4], [lx + 1, T0 + D.TL - 2]], sl, sk); limb(q, [SR, [rx + 2, T0 + 3], [rx - 1, T0 + 8]], sl, sk); put('throw', 'down', q); }
  for (const [name, item] of [['sip', 'mug'], ['lick', 'cone']]) for (const k of [0, 1]) {
    const p = base('down'); limb(p, [SL, [lx, T0 + 4], [lx + 1, T0 + D.TL - 2]], sl, sk);
    const [hx, hy] = k ? limb(p, [SR, [rx + 2, T0 + 4], [cx + 3, T0 + 5]], sl, sk) : limb(p, [SR, [rx + 3, T0 + 3], [cx + 2, ty + D.hh - 2]], sl, sk);
    if (item === 'mug') { const m = ramp('#e9e2d0'); p.rect(hx - 2, hy - 3, 3, 3, m.b); p.set(hx - 2, hy - 3, m.hi); p.set(hx - 3, hy - 2, m.sh); p.set(hx - 1, hy - 3, C('#7a4a2a')); }
    else { const w = ramp('#d9a35c'), s = ramp('#f6e7d0'); p.set(hx - 1, hy - 1, w.b); p.set(hx - 2, hy - 2, w.b); p.set(hx - 1, hy - 2, w.sh); p.set(hx - 2, hy - 3, w.hi); p.rect(hx - 3, hy - 6, 3, 3, s.b); p.set(hx - 3, hy - 6, s.hi); p.set(hx - 1, hy - 4, s.sh); p.set(hx - 2, hy - 7, C('#7a4a2a')); }
    put(name, 'down', p);
  }
  for (const k of [0, 1]) {
    const p = base('down'); const by = T0 + 5;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) if (!((i === 0 || i === 5) && (j === 0 || j === 4))) p.set(cx - 5 + i, by + j, j === 0 ? wood.hi : j === 4 || i === 5 ? wood.sh : wood.b);
    p.set(cx - 2, by + 2, C('#3a2216')); for (let i = 0; i < 7; i++) p.set(cx + 1 + i, by - i * 0.6 | 0, wood.sh2 || wood.sh);
    limb(p, [SR, [rx + 2, T0 + 2], [cx + 6, T0 + 1]], sl, sk); limb(p, [SL, [lx - 1, T0 + 4], [cx - 2, by + 1 + k * 2]], sl, sk); put('strum', 'down', p);
  }
  { const p = base('down'); limb(p, [SL, [lx - 1, T0 + 4], [cx - 1, T0 + 5]], sl, sk); limb(p, [SR, [rx + 1, T0 + 4], [cx + 1, T0 + 5]], sl, sk); put('hold', 'down', p); }
  for (const k of [0, 1]) { const p = base('down'); limb(p, [SL, [lx - 2, T0 + 3], [cx - 4 + k, ty + D.hh - 3]], sl, sk); limb(p, [SR, [rx + 1, T0 + 3], [cx + 3 - k, ty + D.hh - 3]], sl, sk); put('hands', 'down', p); }
  // ── back to the camera ──
  for (const k of [0, 1]) { const p = base('up'); limb(p, [SL, [lx - 1, T0 + 3 + k], [lx + 1, T0 + 5]], sl, sk); limb(p, [SR, [rx + 1, T0 + 3 + (1 - k)], [rx - 1, T0 + 5]], sl, sk); put('reach', 'up', p); }
  for (const k of [0, 1]) { const p = base('up', { bob: k }); limb(p, [SL, [lx - 3, T0 - 2], [cx - 4 + k, ty - 1 + k]], sl, sk); limb(p, [SR, [rx + 2, T0 - 2], [cx + 3 - k, ty - k]], sl, sk); put('armsUp', 'up', p); }
  { const p = base('up'); limb(p, [SL, [lx - 2, T0 - 3], [cx - 1, ty - 3]], sl, sk); limb(p, [SR, [rx + 1, T0 - 3], [cx, ty - 3]], sl, sk); put('pull', 'up', p);
    const q = base('up', { bob: 1 }); limb(q, [SL, [lx - 2, T0 + 1], [cx - 1, ty + 1]], sl, sk); limb(q, [SR, [rx + 1, T0 + 1], [cx, ty + 1]], sl, sk); put('pull', 'up', q); }
  { const p = base('up'); limb(p, [SL, [lx, T0 + 4], [lx + 1, T0 + D.TL - 2]], sl, sk); limb(p, [SR, [rx + 3, T0 - 1], [rx + 2, ty + 2]], sl, sk); put('throw', 'up', p);
    const q = base('up'); limb(q, [SL, [lx, T0 + 4], [lx + 1, T0 + D.TL - 2]], sl, sk); limb(q, [SR, [rx + 1, T0 - 2], [rx - 1, ty - 3]], sl, sk); put('throw', 'up', q); }
  { const p = base('up'); limb(p, [SL, [lx - 1, T0 + 3], [lx + 1, T0 + 5]], sl, sk); limb(p, [SR, [rx + 1, T0 + 3], [rx - 1, T0 + 5]], sl, sk); put('hold', 'up', p); }
  return out;
}

export function paintPlayerActs(appearance) {
  const L = normLook(playerToLook(appearance || {})), key = JSON.stringify(L);
  let s = cache.get(key); if (s) return s;
  const D = dims(L), F = frames(L, D), list = [], anims = {};
  for (const name in F) { anims[name] = { fps: FPS[name] || 2 }; for (const view in F[name]) anims[name][view] = F[name][view].map((px) => (list.push(px), list.length - 1)); }
  const { px, frames: fr } = packSheet(list, FW, FH, 10);
  s = { canvas: px.toCanvas(), w: px.w, h: px.h, fw: FW, fh: FH, ax: AX, ay: AY, frames: fr, anims, fps: FPS };
  cache.set(key, s); return s;
}

// Asleep: seen from above, head on a pillow at the TOP (north), eyes shut, duvet pulled up, body ridge and feet.
export function paintSleeper(appearance, blanket = '#3f7f8c') {
  const L = normLook(playerToLook(appearance || {})), key = 'sleep' + blanket + JSON.stringify(L);
  let s = cache.get(key); if (s) return s;
  const W = 20, H = 30, px = new Px(W, H), pil = ramp('#f3ede2'), bl = ramp(blanket), sh = ramp('#f6f1e6'), D = dims(L), sk = ramp(L.skin);
  for (let y = 0; y < 9; y++) for (let x = 2; x < 18; x++) if (!((x === 2 || x === 17) && (y === 0 || y === 8))) px.set(x, y, y === 0 ? pil.hi : y === 8 || x === 17 ? pil.sh : pil.b);
  drawHead(px, { cx: 10, ty: 1, hw: D.hw, hh: D.hh, view: 'down', L, blink: true, drop: 2 });
  for (let y = 10; y < 30; y++) for (let x = 0; x < 20; x++) {
    if ((x === 0 || x === 19) && y === 29) continue;
    let c = bl.b; if (x === 0) c = bl.hi; else if (x === 19 || y === 29) c = bl.sh;
    if (y < 13) c = y === 10 ? sh.hi : y === 12 ? sh.sh : sh.b;                      // turned-down sheet
    else if ((x === 9 || x === 10) && y > 14 && y < 26) c = x === 9 ? bl.hi : bl.sh;   // the body under it
    else if ((x === 6 || x === 13) && y > 24 && y < 28) c = bl.hi;                     // feet
    else if ((x * 3 + y) % 11 === 0 && y > 13) c = bl.sh;                              // a woven fleck
    px.set(x, y, c);
  }
  for (const x of [5, 14]) { px.set(x, 11, sk.b); px.set(x + 1, 11, sk.sh); }          // hands on the turn-down
  outline(px);
  s = { canvas: px.toCanvas(), w: W, h: H, ax: 10, ay: 15 };
  cache.set(key, s); return s;
}
