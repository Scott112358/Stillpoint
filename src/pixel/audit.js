// Debug audit: how far each building / landmark sprite reaches north of its own footprint, and whether that
// overhang lands on something people walk or drive on. `__game.debug.pixel.overhang(opts)`.
//   opts: { min: 0.05 (m, list only overhangs bigger than this), all: false (list every record), top: 60 }
//   returns { n, offenders, roads, paves, worst: [{ id, name, fam, w, d, h, over, road, pave, open, x, z }] }
// over  = metres the opaque sprite rises north of the footprint's north edge (anchor z − d)
// road / pave / open = 1 m cells in that overhang strip that the sprite's opaque pixels cover and whose ground is
//   road+tarmac / pave+cobble+plaza / any other open ground, and that no other building footprint covers.
// Reads painted canvases (getImageData), so it is slow (~1–2 s for the town). Never runs on its own.
const PPM = 16;
const ROAD = new Set(['road', 'tarmac']), PAVE = new Set(['pave', 'cobble', 'plaza', 'boardwalk']), SKIP = new Set(['void', 'water_shallow', 'water_deep', 'rail']);

function alphaRows(o) {
  const c = o.canvas; if (!c?.getContext) return null;
  const d = c.getContext('2d').getImageData(0, 0, o.w, o.h).data; return { d, w: o.w, h: o.h };
}
function firstRow(A) { for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) if (A.d[(y * A.w + x) * 4 + 3] > 127) return y; return A.h; }

export function auditOverhang(px, opts = {}) {
  const { statics, skin, ground } = px; const min = opts.min ?? 0.05;
  const recs = statics.recs.filter((r) => !r.b.layer || r.b.layer === 'sorted');
  const feet = recs.map((r) => r.b);
  const covered = (x, z, self) => feet.some((f) => f !== self && x > f.minX && x < f.maxX && z > f.minZ && z < f.maxZ);
  const out = [];
  for (const r of recs) {
    const b = r.b; let o;
    try { o = b.landmark || skin.building(b); } catch { continue; }
    const A = alphaRows(o); if (!A) continue;
    const top = firstRow(A), elevPx = Math.round((o.elev || 0) * 12);
    const anchorZ = r.z, footN = b.minZ;
    const spriteTopZ = anchorZ - (o.ay - elevPx - top) / PPM; // where the sprite's top row lands on the ground plane
    const over = +(footN - spriteTopZ).toFixed(2);
    if (b.noCut && !b.landmark?.roofRect) { if (opts.all) out.push({ id: b.id, name: b.landmark?.id, fam: 'landmark', over, road: 0, pave: 0, open: 0 }); continue; }
    let road = 0, pave = 0, open = 0;
    if (over > min) {
      for (let z = Math.floor(spriteTopZ); z < footN; z++) for (let x = Math.floor(b.minX); x < Math.ceil(b.maxX); x++) {
        const cz = z + 0.5, cx = x + 0.5; if (cz >= footN || cz < spriteTopZ) continue;
        // any opaque pixel of the sprite in this 1 m cell?
        const sx0 = Math.round((cx - 0.5 - r.x) * PPM + o.ax), sy0 = Math.round((cz - 0.5 - anchorZ) * PPM + o.ay - elevPx);
        let hit = false;
        for (let j = 0; j < PPM && !hit; j += 2) for (let i = 0; i < PPM && !hit; i += 2) { const sx = sx0 + i, sy = sy0 + j; if (sx >= 0 && sy >= 0 && sx < A.w && sy < A.h && A.d[(sy * A.w + sx) * 4 + 3] > 127) hit = true; }
        if (!hit || covered(cx, cz, b)) continue;
        const m = ground.matName(cx, cz); if (SKIP.has(m)) continue;
        if (ROAD.has(m)) road++; else if (PAVE.has(m)) pave++; else open++;
      }
    }
    if (over > min || opts.all) out.push({ id: b.id, name: b.name || b.landmark?.id || null, fam: o.style?.fam || b.kind, w: +b.w.toFixed(1), d: +b.d.toFixed(1), h: +(b.h || 0).toFixed(1), over, road, pave, open, x: +((b.minX + b.maxX) / 2).toFixed(1), z: +((b.minZ + b.maxZ) / 2).toFixed(1) });
  }
  out.sort((a, b) => b.road * 3 + b.pave * 2 + b.open - (a.road * 3 + a.pave * 2 + a.open) || b.over - a.over);
  const off = out.filter((q) => q.road + q.pave + q.open > 0);
  return {
    n: recs.length, overhanging: out.filter((q) => q.over > min).length, offenders: off.length,
    onRoad: off.filter((q) => q.road > 0).length, onPave: off.filter((q) => q.pave > 0).length,
    cells: { road: off.reduce((s, q) => s + q.road, 0), pave: off.reduce((s, q) => s + q.pave, 0), open: off.reduce((s, q) => s + q.open, 0) },
    maxOver: out.reduce((m, q) => Math.max(m, q.over), 0),
    worst: out.slice(0, opts.top ?? 60),
  };
}
