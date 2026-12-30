// Round-4 library fit-out (kept out of places.js): public computers, a cork noticeboard and category
// plaques on the shelf rows. Writes W.interiors.library.anchors (world positions) for the library module.
import { counter, chair } from './places.js'; // both record furniture (furniture.js)
import { SHELF_PLAQUES } from '../library/categories.js';

export function fitLibrary(W, s) {
  const { F, hw, hd, spot } = s; const K = W.L.KERB_H;
  const wp = (x, z) => { const q = F.p(x, 0, z); return { x: q[0], y: K, z: q[2] }; };
  const anchors = { computers: [], shelves: [], notice: null, counter: wp(hw - 2.6, hd - 7.4) };
  // four public computers along the back wall (right of the shelving)
  const z0 = -hd + 0.34;
  for (const x of [3.6, 6.6, 9.6, 12.6]) {
    counter(W, F, x - 1.0, z0, x + 1.0, z0 + 0.8, 0.75, '#8a6a4a', '#a98a62', { kind: 'desk', px: { deco: 'computer' } });
    chair(W, F, x, z0 + 1.55, Math.PI, '#3f5a3a');
    spot(x, z0 + 1.5, Math.PI, 'seat', { seatH: 0.45, tag: 'computer' });
    anchors.computers.push({ ...wp(x, z0 + 1.5), n: anchors.computers.length });
  }
  // cork noticeboard between the shelves and the computers
  anchors.notice = wp(0, -hd + 1.6);
  // category plaques on the shelf rows (two per row, facing the south aisle)
  let k = 0;
  for (let z = -hd + 1; z < hd - 5; z += 2.6) for (const x of [-10.6, -5.4]) {
    const c = SHELF_PLAQUES[k++]; if (!c) continue;
    anchors.shelves.push({ ...wp(x, z + 1.3), cat: c.id, name: c.name });
  }
  W.interiors.library.anchors = anchors;
}
