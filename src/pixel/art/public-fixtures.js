// Small workplace objects, using the standard pixel furniture footprint and depth anchor.
import { ramp, text } from './buildings-kit.js';
import { mk, slab, done } from './interiors-kit.js';

const ink = '#24323e', steel = '#91a2ab', ivory = '#fbf0d9', red = '#b44334', gold = '#f4c85a';
export const publicFixtures = {
  grille(wm, dm, o) {
    const s = mk(wm, dm, 2.2), { P, w, d, ox: x, oy: y, h } = s;
    if (w < d) {
      P.rect(x, y, w, d + h, ink);
      P.vline(x + 1, y + 1, d + h - 2, steel);
    } else {
      const gate=o?.gateX&&x+Math.round(w/2+16*o.gateX);
      for (let u = 0; u < w; u += 5) {
        if(gate&&Math.abs(u+x-gate)<12)continue;
        P.vline(x + u, y, d + h, ink); P.vline(x + u + 1, y, d + h, steel);
      }
      for (const v of [y, y + 12, y + d + h - 2]) {
        const spans=gate?[[x,gate-12-x],[gate+12,x+w-gate-12]]:[[x,w]];
        for(const [a,len] of spans){
          P.rect(a, v, len, 2, ink); P.hline(a, v, len, steel);
        }
      }
      if(gate){
        for(const u of [gate-14,gate+12]){
          P.rect(u,y,3,d+h,ink);P.vline(u+1,y+1,d+h-2,steel);
        }
        P.rect(gate-13,y,27,3,ink);P.hline(gate-12,y,25,gold);
        return done(s);
      }
      // Show the locked gate leaf and jambs, even in a continuous row of cells.
      const cx = x + Math.floor(w / 2);
      for (const dx of [-10, 9]) {
        P.rect(cx + dx, y, 3, d + h, ink); P.vline(cx + dx + 1, y + 1, d + h - 2, steel);
      }
      P.rect(cx + 4, y + 10, 5, 6, gold);
      P.vline(cx + 6, y + 12, 3, ink);
    }
    return done(s);
  },
  workstation(wm, dm, o) {
    const s = mk(wm, dm, 0.74, 7), { P, G, w, d, h, ox: x, oy: y } = s;
    const wood = ramp(o.col || '#ae7e57');
    P.rect(x, y, w, d, wood[3]); P.hline(x, y, w, wood[4]);
    P.rect(x, y + d, w, 2, wood[1]);
    for (const dx of [1, w - 3]) P.rect(x + dx, y + d + 2, 2, h - 2, ink);
    const u = x + Math.floor(w / 2) - 5, v = o.sideways ? y + 6 : y;
    P.rect(u, v - 6, 10, 8, ink); P.rect(u + 1, v - 5, 8, 5, '#7eadd6');
    G.rect(u + 1, v - 5, 8, 5, '#6fbdcc'); P.hline(u + 2, v - 4, 5, ivory);
    P.rect(u + 4, v + 1, 2, 3, ink); P.hline(u + 2, v + 3, 6, ink);
    P.rect(u, v + 6, 10, 4, '#5d6265');
    for (let i = 1; i < 10; i += 2) P.vline(u + i, v + 7, 2, steel);
    const tx = x + 2, ty = o.sideways ? y + d - 10 : y + 2;
    P.rect(tx, ty, 6, 8, ivory); P.hline(tx + 1, ty + 2, 4, steel);
    return done(s);
  },
  copier(wm, dm) {
    const s = mk(wm, dm, 1.05, 4), { P, w, d, ox: x, oy: y } = s;
    slab(s, ramp(steel));
    P.rect(x + 1, y - 3, w - 2, d, '#dfe7df'); P.hline(x + 2, y + d, w - 4, ink);
    P.rect(x + 2, y + d, 6, 3, ivory); P.rect(x + w - 5, y + d - 3, 3, 2, '#42ac94');
    P.hline(x + 2, y + d + 6, w - 4, ink); P.hline(x + 5, y + d + 7, 6, '#c2cdd1');
    return done(s);
  },
  monitorCart(wm, dm) {
    const s = mk(wm, dm, 0.8, 8), { P, G, w, d, ox: x, oy: y } = s;
    slab(s, ramp('#a8c6c5'));
    P.rect(x, y - 8, w, 10, ink);
    for (let i = 1; i < w - 1; i++) {
      const py = y - 3 + (i === 4 ? -3 : i === 5 ? 2 : i === 7 ? -1 : 0);
      P.set(x + i, py, '#82efbe'); G.set(x + i, py, '#35dfb2');
    }
    P.rect(x + 2, y + 4, 4, 4, ivory); P.set(x + 8, y + 4, red);
    P.hline(x + 1, y + d + 4, w - 2, steel);
    return done(s);
  },
  departures(wm, dm) {
    const s = mk(wm, dm, 2.25), { P, G, w, h, d, ox: x, oy: y } = s;
    const fy = y + d;
    P.rect(x, y, w, d, steel); P.hline(x, y, w, ivory);
    P.rect(x, fy, w, h - 4, ink);
    for (const dx of [3, w - 6]) P.rect(x + dx, fy + h - 4, 3, 4, steel);
    text(P, x + 4, fy + 2, 'WOODLAND TRAM', gold);
    for (let i = 0; i < 2; i++) {
      const yy = fy + 10 + 6 * i;
      text(P, x + 4, yy, i ? 'WEST LANE' : 'SEAWARD PINES', ivory);
      for (let k = 76; k < w - 5; k += 4) {
        P.rect(x + k, yy + 1, 2, 2, gold); G.rect(x + k, yy + 1, 2, 2, '#ec9535');
      }
    }
    return done(s);
  },
  ticket(wm, dm) {
    const s = mk(wm, dm, 1.8), { P, G, w, d, ox: x, oy: y } = s;
    slab(s, ramp('#234d70')); const yy = y + d;
    P.rect(x, yy, w, 4, gold); P.rect(x + 3, yy + 5, w - 6, 9, ink);
    P.rect(x + 4, yy + 6, w - 8, 6, '#9fd4ee'); G.rect(x + 4, yy + 6, w - 8, 6, '#7bcff4');
    P.rect(x + 4, yy + 17, w - 8, 3, ink); P.rect(x + 5, yy + 18, 6, 4, ivory);
    return done(s);
  },
  kitRack(wm, dm) {
    const s = mk(wm, dm, 2.1), { P, w, d, h, ox: x, oy: y } = s;
    slab(s, ramp('#513d36'));
    for (let dx = 2; dx < w - 11; dx += 13) {
      const u = x + dx, v = y + d + 1;
      P.rect(u, v, 12, h - 3, ink); P.rect(u + 3, v + 1, 6, 4, gold);
      P.rect(u + 1, v + 4, 10, 2, gold); P.rect(u + 2, v + 7, 8, 12, red);
      P.rect(u + 1, v + 8, 10, 7, red);
      for (const dy of [10, 16]) P.rect(u + 2, v + dy, 8, 2, gold);
      P.vline(u + 6, v + 7, 12, '#6d2c27');
      for (const a of [2, 7]) P.rect(u + a, v + 20, 3, 4, '#887263');
    }
    return done(s);
  },
  hose(wm, dm) {
    const s = mk(wm, dm, 0.8, 7), { P, w, d, ox: x, oy: y } = s;
    slab(s, ramp(steel));
    for (const cx of [x + 7, x + w - 7]) for (let v = -6; v <= 6; v++) for (let u = -6; u <= 6; u++) {
      const r = Math.round(Math.hypot(u, v));
      if (r <= 6) P.set(cx + u, y + 2 + v, r < 2 ? ink : r % 2 ? gold : '#bd6535');
    }
    P.rect(x + 4, y + d + 2, 9, 3, ink); P.rect(x + 9, y + d + 2, 3, 3, ivory);
    return done(s);
  },
  parcel(wm, dm) {
    const s = mk(wm, dm, 0.75), { P, w, d, ox: x, oy: y } = s;
    slab(s, ramp('#ae703d')); P.rect(x + 8, y, 3, d + 7, '#e4b470');
    P.rect(x + w - 9, y + 3, 7, 6, ivory); P.hline(x + w - 8, y + 5, 5, ink);
    return done(s);
  },
};
