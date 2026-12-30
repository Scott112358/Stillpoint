// Shared building bits for the round-4 civic buildings (school, church): iron railings, gate piers,
// gravestones, pupil desks and pews. Only what the simulation needs: colliders and furniture records
// (the pixel view paints the buildings and their interiors). Coordinates are building-local (Frame F), front = +z.
import { addCollider } from './buildings.js';
import { furnish } from './furniture.js';

// Spearhead iron railings along local x (z fixed) or z (x fixed). gaps: [[a,b],...] left open.
export function railing(W, F, axis, c, u0, u1, h = 1.5, gaps = [], solid = true) {
  if (!solid) return;
  const runs = []; let s = u0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) { if (a > s) runs.push([s, a]); s = Math.max(s, b); }
  if (s < u1) runs.push([s, u1]);
  for (const [a, b] of runs) { const aa = axis === 'x' ? F.aabb(a, c - 0.15, b, c + 0.15) : F.aabb(c - 0.15, a, c + 0.15, b); aa.h = h; W.colliders.push(aa); }
}

// Stone gate pier.
export function pier(W, F, x, z, h = 2.0, w = 0.5) { addCollider(W, F, x - w / 2, z - w / 2, x + w / 2, z + w / 2, h); }

// Gravestone (s = size).
export function gravestone(W, F, x, z, s = 1) { const w = 0.55 * s, hh = 0.8 * s; addCollider(W, F, x - w / 2, z - 0.1, x + w / 2, z + 0.1, hh); }

// Pupil desk with its chair, facing local -z (the board). (x,z) = desk centre.
export function pupilDesk(W, F, x, z, col = '#7a5638') {
  furnish(W, F, 'desk', x - 0.5, z - 0.28, x + 0.5, z + 0.28, { h: 0.75, px: { col } }); furnish(W, F, 'chair', x - 0.3, z + 0.5, x + 0.3, z + 0.95, { rot: Math.PI, px: { col: '#5a4028' } });
}

// A pew (bench with a backrest) of length len centred on x, facing -z.
export function pew(W, F, x, z, len = 4.4, col = '#6b4a2e') {
  furnish(W, F, 'pew', x - len / 2, z - 0.3, x + len / 2, z + 0.32, { rot: Math.PI, h: 1.05, px: { col } }); // sits facing -z (the kneeler side)
}
