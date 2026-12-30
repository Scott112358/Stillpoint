// Building helpers shared by the builders: palettes, colliders, chimney tops (gull perches)
// and the shopfront fascia rect. The pixel view paints the buildings themselves.

export const PAL = {
  brick: ['#8a4a36', '#7b3f2e', '#9a5a3f', '#a8794f', '#6e3a2c', '#b08a5e'],
  stucco: ['#efe6d2', '#f0d9cf', '#d9e4d2', '#bfd8d6', '#f3e4b0', '#f4f1ea', '#ddd4e6', '#c9dbe8', '#f2c9a8', '#e8eedd'],
  door: ['#b3322a', '#1f3a5f', '#2f5d46', '#e3b23c', '#2a7f86', '#1d1d1f', '#6b2d5c', '#4f8fbf', '#c2593b', '#8fa58a'],
  roof: ['#4a5058', '#565b63', '#3f444b', '#a0573c', '#8e4a35', '#5f5a55'],
  shop: ['#1f3a5f', '#2f5d46', '#7a2430', '#1d1d1f', '#c2593b', '#2a7f86', '#5b3a6b', '#e3b23c', '#3f7f8c', '#8f2f2f'],
  awning: ['#2f6d4f', '#b3322a', '#1f3a5f', '#c98a2b', '#2a7f86', '#6b2d5c'],
};

// Chimney stack at local (x, z), base yb, height h: its cap is a gull perch (W.chimTops).
export function chimney(W, F, x, z, yb, h) { const p = F.p(x, yb + h + 0.14, z); W.chimTops.push({ x: p[0], y: p[1], z: p[2], yaw: F.rot + Math.PI / 2 }); }

// Shopfront across [xa,xb] on the wall plane z: returns the fascia rect (A-boards sit off it).
export function shopfront(W, F, xa, xb, z) { return { x: (xa + xb) / 2, y: 3.2, z: z + 0.31, w: xb - xa }; }

export function addCollider(W, F, lx0, lz0, lx1, lz1, h) { const a = F.aabb(lx0, lz0, lx1, lz1); a.h = h; W.colliders.push(a); return a; }
