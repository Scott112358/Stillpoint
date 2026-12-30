// landmarks-clock.js — clock faces with real hands (Town Hall tower, station clock).
//
// paintClock(hour, minute, r = 27) -> { canvas, w, h, ax, ay, glow }
//   A complete face (gilt ring, Roman-style ticks, hands) of radius r px. ax/ay = face centre, so the
//   engine draws it at building.clock.{x,y} (sprite px) minus (ax, ay). Cheap (~60×60 px): call it once per
//   game minute, or cache all 720 positions. Hands use hour % 12 and minute; fractional minutes are fine.
//   glow = the face at night (lit opal glass), hands left dark.
// paintClockInto(P, cx, cy, r, hour, minute)  same, painted straight into a Pix (used for the default face
//   baked into the Town Hall sprite at 10:10).
import { RAMP, LIGHT } from './palette.js';
import { Pix, cint } from './buildings-kit.js';

export function paintClockInto(P, cx, cy, r, hour, minute, G = null) {
  const gold = RAMP.gold, face = '#f8f0dc', faceS = '#e6d8b8';
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.hypot(x + 0.5, y + 0.5);
    if (d > r) continue;
    let c = face;
    if (d > r - 3) c = x + y < 0 ? gold[3] : gold[1];
    else if (d > r - 4) c = gold[0];
    else if (x + y > r * 0.6 && d > r * 0.55) c = faceS;
    P.set(cx + x, cy + y, c);
    if (G && d <= r - 4) G.set(cx + x, cy + y, d < r * 0.5 ? LIGHT.windowHot : LIGHT.window);
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2; const big = k % 3 === 0; const r0 = r - 5, r1 = r - (big ? 9 : 7);
    for (let t = r1; t <= r0; t++) P.set(Math.round(cx + Math.sin(a) * t), Math.round(cy - Math.cos(a) * t), '#14181f');
    if (big) P.set(Math.round(cx + Math.sin(a) * r1) + 1, Math.round(cy - Math.cos(a) * r1), '#14181f');
  }
  const hand = (ang, len, w) => {
    for (let t = -2; t <= len; t += 0.5) { const x = cx + Math.sin(ang) * t, y = cy - Math.cos(ang) * t; P.set(Math.round(x), Math.round(y), '#14181f'); if (w > 1) P.set(Math.round(x + Math.cos(ang) * 0.8), Math.round(y + Math.sin(ang) * 0.8), '#14181f'); if (G) G.set(Math.round(x), Math.round(y), 0); }
  };
  const m = ((minute % 60) + 60) % 60, h = ((hour % 12) + 12) % 12 + m / 60;
  hand((h / 12) * Math.PI * 2, r * 0.5, 2); hand((m / 60) * Math.PI * 2, r * 0.78, 1);
  P.rect(cx - 1, cy - 1, 3, 3, gold[2]); P.set(cx, cy, gold[4]);
  void cint;
}

export function paintClock(hour, minute, r = 27) {
  const s = 2 * r + 3; const P = new Pix(s, s), G = new Pix(s, s); const c = r + 1;
  paintClockInto(P, c, c, r, hour, minute, G);
  return { canvas: P.toCanvas(), w: s, h: s, ax: c, ay: c, glow: G.toCanvas() };
}
