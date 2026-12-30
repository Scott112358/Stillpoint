// Where things are. Home spots come from the house frame (world.home.house.F, local metres, see world/houseplan.js
// and the pixel interior in art/interiors-home.js); street furniture from the world's collider footprints (the same
// rule pixel/statics.js uses to draw them); seaside spots from world.pier and the landmark layout.
// If another module later exposes furniture data (ctx.furniture), prefer it here.
export function findSpots(ctx) {
  const W = ctx.world || {}, L = ctx.layout, H = W.home?.house;
  const G1 = 2.8;
  const homeP = (x, y, z) => {
    if (H?.F?.p) { const q = H.F.p(x, y, z); return { x: q[0], y: q[1], z: q[2] }; }
    const h = L.place('home'); return h ? { x: h.x + x, y: y + L.KERB_H, z: h.z + z } : null;
  };
  const cols = W.colliders || [];
  const foot = (w, h, d) => cols.filter((c) => Math.abs(c.maxX - c.minX - w) < 0.02 && Math.abs(c.h - h) < 0.05 && (d == null || Math.abs(c.maxZ - c.minZ - d) < 0.02))
    .map((c) => ({ x: (c.minX + c.maxX) / 2, z: (c.minZ + c.maxZ) / 2 }));
  const dedupe = (list) => list.filter((a, i) => !list.slice(0, i).some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 2));
  const pier = W.pier || { x0: -51, x1: -39, z0: L.SEA_Z, z1: L.SEA_Z + 184, deckY: 1.6, head: { x0: -66, x1: -24, z0: L.SEA_Z + 150, z1: L.SEA_Z + 184 } };
  const pub = W.interiors?.pub?.bounds, church = W.interiors?.church?.bounds;
  const piano = W.interiors?.pub?.furniture?.find(f => f.kind === 'piano');
  const darts = pub && { x: pub.maxX - 2.5, z: pub.minZ + 0.3 };
  const board = (id, name, x, z) => {
    const d = W.interiors?.[id]?.door, c = W.interiors?.[id]?.center;
    if (!d || !c) return {x,z,name};
    // Stay on the pavement to one side of the entrance, across layout variants.
    const west = Math.abs(d.x-c.x) > Math.abs(d.z-c.z);
    return { name, x:d.x + (west ? Math.sign(d.x-c.x)*1.4 : 3.8),
      z:d.z + (west ? 3.8 : Math.sign(d.z-c.z)*1.4) };
  };
  return {
    homeP, G1,
    home: {
      hob: homeP(0.35, 0.93, -4.45), kettle: homeP(0.95, 0.93, -4.55), cookAt: homeP(1.0, 0, -3.65), teaAt: homeP(0.3, 0, -3.65), sink: homeP(-2.45, 0.93, -4.45), sinkAt: homeP(-2.1, 0, -3.65),
      bath: homeP(-2.3, G1 + 0.55, -4.35), showerHead: homeP(-2.8, G1 + 2.15, -4.62), bathAt: homeP(-2.15, G1, -4.3),
      basin: homeP(1.35, G1 + 0.85, -4.55), basinAt: homeP(1.35, G1, -3.75), toilet: homeP(0.2, G1, -4.3), toiletAt: homeP(0.2, G1, -3.7),
      bed: homeP(-2.65, G1 + 0.5, 2.25), bedSide: homeP(-0.7, G1, 2.2),
    },
    phoneBoxes: dedupe(foot(1.1, 2.8)),
    postBoxes: dedupe(foot(0.64, 1.7)),
    pier,
    pierFish: { x0: pier.head.x0 + 2, x1: pier.head.x1 - 2, z: pier.head.z1 - 0.75, y: pier.deckY },
    claw: { x: pier.head.x1 - 9, z: pier.head.z0 + 3.2, y: pier.deckY },
    ices: { x: -62, z: L.SEA_Z - 8 + 2.4 },
    telescopes: [{ x: -30, z: L.SEA_Z - 0.9 }, { x: 118, z: L.SEA_Z - 0.9 }],
    seaRail: { z: L.SEA_Z - 0.4, x0: L.PROMENADE.x0 + 4, x1: L.PROMENADE.x1 - 4 },
    pond: ctx.life?.birds?.pond || W.pond || { x: -55, z: 15, rx: 13, rz: 9 },
    busk: [{ x: -24, z: -12.5, name: 'the bandstand' }, { x: 53, z: 9, name: 'Clock Square' }, { x: -36, z: L.SEA_Z - 4.5, name: 'the pier gates' }],
    boards: [board('church',"St Brendan's",97.6,84.6),board('library','the library',97.6,-84.4),board('townhall','Clock Square',12,9.5)],
    pub: pub && piano ? {
      piano: { x:piano.x, z:piano.z }, keys: { x:piano.x, z:piano.maxZ + 0.55 },
      darts, line: { x:darts.x, z:darts.z + 2.37 }, throwAt: { x:darts.x, z:darts.z + 2.6 },
      boardAt: { x:darts.x, z:darts.z + 0.7 }
    } : null,
    church: church ? { candles: { x: church.minX + 5.8, z: church.minZ + 2.8 }, rope: { x: church.minX + 1.6, z: church.minZ + 7.7 } } : null, // both in the west porch (the chancel has the organ)
  };
}
