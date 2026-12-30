// Small shared interior decor. Only floor-standing pot plants matter to the simulation (they block
// like furniture); menu boards, pendants and pictures are painted by the pixel interiors.
import { furnish } from './furniture.js';

export function plant(W, F, x, z, s = 1, pot = '#c2593b', y = 0) {
  if (y < 0.3) furnish(W, F, 'plant', x - 0.2 * s, z - 0.2 * s, x + 0.2 * s, z + 0.2 * s, { h: 0.8 * s, px: { col: pot } }); // a floor-standing pot blocks
}
