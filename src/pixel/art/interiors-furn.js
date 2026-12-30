// interiors-furn.js — paints an interior's furniture from the world's furniture records (src/world/furniture.js),
// so the pixel view draws exactly what blocks you and where you can sit. The place's layout in
// interiors-layouts.js still runs, but its furniture calls only become *hints*: a hint of the same family that
// overlaps a record lends it its pixel kind and look (colours, deco, items, awning...). A hint with no record
// behind it is not drawn (nothing in the world is there); a record with no hint is drawn from its own px data.
//
// furnitureItems(recs, hints, x0, z0, w, d) -> { items, unmatched }
//   recs:  world records { kind, minX, maxX, minZ, maxZ, rotY, px }   (metres, world space)
//   hints: [{ kind, r: [x0, z0, x1, z1] (footprint metres from the NW corner), o }]
//   x0, z0: the footprint's NW corner in world metres; w, d: its size.
//   items: same shape interiors.js pushes ({ canvas, glow, w, h, ax, ay, x, z, kind }).
// Pure: no THREE, no ctx.
import { furn } from './interiors-kit.js';

const FAM = { counter: 'top', cabinet: 'top', stall: 'top', desk: 'top', table: 'top', dais: 'top', shelf: 'store', books: 'store', rack: 'store', fridge: 'store', wardrobe: 'store', chair: 'seat', stool: 'seat', armchair: 'seat', bench: 'long', pew: 'long', sofa: 'long' };
const fam = (k) => FAM[k] || k;
// record kinds the kit has no painter for
const PIXEL = { dais: 'desk', column: 'cabinet', core: 'cabinet', rail: 'bench', pulpit: 'cabinet' };
const dirOf = (dx, dz) => (Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left');

export function furnitureItems(recs, hints, x0, z0, w, d, room) {
  const items = [], used = new Set();
  for (const f of recs) {
    if (f.px?.prop) continue; // drawn by a street prop (cafe_table)
    const r = [f.minX - x0, f.minZ - z0, f.maxX - x0, f.maxZ - z0];
    if (r[2] < 0 || r[3] < 0 || r[0] > w || r[1] > d) continue;
    const area = Math.max(0.01, (r[2] - r[0]) * (r[3] - r[1])), cx = (r[0] + r[2]) / 2, cz = (r[1] + r[3]) / 2;
    let best = null, bs = 0.3;
    hints.forEach((h, i) => {
      if (fam(h.kind) !== fam(f.kind)) return;
      let s;
      if (fam(f.kind) === 'seat') { const hx = (h.r[0] + h.r[2]) / 2, hz = (h.r[1] + h.r[3]) / 2; s = 1 - Math.hypot(hx - cx, hz - cz) / 0.6; }
      else { const ox = Math.min(r[2], h.r[2]) - Math.max(r[0], h.r[0]), oz = Math.min(r[3], h.r[3]) - Math.max(r[1], h.r[1]); if (ox <= 0 || oz <= 0) return; s = (ox * oz) / Math.min(area, (h.r[2] - h.r[0]) * (h.r[3] - h.r[1])); }
      if (s > bs) { bs = s; best = i; }
    });
    const h = best != null ? hints[best] : null; if (h) used.add(best);
    const kind = h ? h.kind : PIXEL[f.kind] || f.kind;
    const o = { ...(f.px || {}), ...(h ? h.o : {}), room, setting:Math.round(cx*5 + cz*3) };
    if (f.rotY != null && (fam(f.kind) === 'seat' || fam(f.kind) === 'long')) o.dir = dirOf(Math.sin(f.rotY), Math.cos(f.rotY));
    if (f.kind === 'dais') { o.h = 0.12; o.deco = false; }
    if (o.h == null && f.h) o.h = Math.min(f.h, 2.6);
    const seat = kind === 'chair' || kind === 'stool';
    const wM = seat ? 0.5 : r[2] - r[0], dM = seat ? 0.5 : r[3] - r[1];
    let s;
    try { s = furn(kind, wM, dM, o); } catch { continue; }
    items.push({ canvas: s.P.toCanvas(), glow: s.G ? s.G.toCanvas() : null, w: s.w, h: s.h, ax: s.ax, ay: s.ay, x: cx, z: seat ? cz + 0.25 : r[3], dz: seat ? 0.5 : r[3] - r[1], kind, furn: f.id });
  }
  const unmatched = hints.filter((h, i) => !used.has(i)).map((h) => h.kind);
  return { items, unmatched };
}
