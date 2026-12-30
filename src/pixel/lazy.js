// Deferred placement: static sprites are queued by 64 m cell and only created (painted, packed, added)
// when their cell first comes within `margin` metres of the view. Keeps boot cheap for the thousands
// of trees, hedge tiles and railing tiles most sessions never see. Once placed they stay.
export function makeLazy(CH = 64, margin = 48) {
  const cells = new Map();
  let pending = 0;
  const key = (i, j) => i * 65536 + j;
  return {
    put(x, z, fn) { const k = key(Math.floor(x / CH), Math.floor(z / CH)); let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(fn); pending++; },
    update(view) {
      if (!pending || !view) return;
      const hw = view.W / (2 * view.zoom * 16) + margin, hh = view.H / (2 * view.zoom * 16) + margin;
      const i0 = Math.floor((view.cam.x - hw) / CH), i1 = Math.floor((view.cam.x + hw) / CH), j0 = Math.floor((view.cam.z - hh) / CH), j1 = Math.floor((view.cam.z + hh + 30) / CH);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = key(i, j), c = cells.get(k); if (!c) continue;
        cells.delete(k); pending -= c.length;
        for (const fn of c) { try { fn(); } catch (e) { console.warn('[pixel] lazy place', e.message); } }
      }
    },
    get pending() { return pending; },
  };
}
