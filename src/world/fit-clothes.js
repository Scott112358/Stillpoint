// Driftwood Clothing (high-street fashion) and Quayside Outfitters (outdoor and workwear), shops round: window
// mannequins, clothes rails, folded-knit tables and wall shelving, a shoe wall, mirrors, fitting rooms with a bench for
// whoever is waiting, and a till counter. Every piece is a furniture record (furniture.js). Staff spots: kind
// 'counter', tag 'staff'. Local frame as shell() gives it (front = +z; both 14 × 14: hw = hd = 7, door ±0.9).
import { SURF } from './materials.js';
import { shell } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const KNITS = ['#f0e4c6', '#8fa58a', '#d29a3e', '#2f6f7a', '#e7a9b8', '#3f7f8c'];
const COATS = ['#9c1a2c', '#2b3a4f', '#c9a46a', '#3a3f4a', '#6e4a6a'];
const DENIM = ['#2c3c5a', '#1f2430', '#7f93b3', '#4d6890', '#25324a'];
const DRESSY = ['#f3ede2', '#c97a9a', '#3f7f8c', '#ffffff', '#88a9c7', '#e7a9b8'];
const SKIRTS = ['#2b3a4f', '#9c1a2c', '#5a4632', '#c9b28a', '#2f4a3a'];
const WAX = ['#2f4a3a', '#5a4632', '#2b3a4f', '#3a3f4a', '#e0b030'];
const FLEECE = ['#3f7f8c', '#c2593b', '#3a3d42', '#2b3a4f', '#f0e4c6'];
const KIT = ['#c2593b', '#2f6d4f', '#d2a656', '#6fa8dc', '#3a3d42', '#e0b030'];

// Driftwood Clothing (S-facing)
export function boutique(W, p) {
  const s = shell(W, p, { floorCol: '#c8a77c', floor: SURF.WOODFLOOR, g: 4.2, doorW: 1.8 });
  const { F, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  // the window: two mannequins either side of the door
  f('mannequin', -5.0, 5.7, -4.4, 6.3, { h: 1.8, px: { coat: '#9c1a2c', top: '#f0e4c6', legs: '#2c3c5a' } });
  f('mannequin', -3.4, 5.9, -2.8, 6.5, { h: 1.8, px: { top: '#c97a9a', legs: '#2b3a4f', skirt: true } });
  f('mannequin', 2.8, 5.9, 3.4, 6.5, { h: 1.8, px: { coat: '#c9a46a', top: '#ffffff', legs: '#1f2430' } });
  f('mannequin', 4.4, 5.7, 5.0, 6.3, { h: 1.8, px: { top: '#2f6f7a', legs: '#c9b28a' } });
  // walls: folded knits (west), shoes and a mirror (east), accessories behind the till
  f('shelf', -6.7, -4.2, -6.2, 3.6, { h: 2.1, px: { col: '#e8dcc4', items: KNITS, h: 2.1 } });
  f('shoewall', 6.2, -1.2, 6.7, 3.8, { h: 2.0, px: { items: ['#5a3d28', '#17120f', '#e9e6e0', '#c2593b', '#7b5538'] } });
  f('mirror', 6.2, -3.4, 6.7, -2.0, { h: 1.9 });
  f('shelf', 1.2, -6.7, 6.7, -6.2, { h: 2.0, px: { col: '#e8dcc4', items: ['#7b5538', '#3a2a20', '#f0e4c6', '#9c1a2c', '#2f6f7a'], h: 2.0 } });
  // rails: coats and jackets, shirts and blouses, denim, skirts; a table of jumpers down the middle
  f('crail', -4.6, -1.9, -2.6, -1.4, { h: 1.6, px: { items: COATS, long: true } });
  f('crail', -4.6, 0.4, -2.6, 0.9, { h: 1.55, px: { items: DRESSY } });
  f('crail', -4.6, 2.6, -2.6, 3.1, { h: 1.55, px: { items: SKIRTS } });
  f('crail', 2.6, 0.4, 4.6, 0.9, { h: 1.55, px: { items: DENIM } });
  f('crail', 2.6, 2.6, 4.6, 3.1, { h: 1.55, px: { items: ['#4d6890', '#25324a', '#9c1a2c', '#2b3a4f'] } });
  f('tablefold', -0.6, 0.4, 0.6, 1.6, { h: 0.85, px: { items: KNITS } });
  // the till, an accessories case, fitting rooms and a bench for whoever is waiting
  f('counter', 1.6, -4.5, 5.0, -3.7, { h: 1.0, px: { col: '#2f5d6a', top: '#f3ede2', deco: ['till'] } });
  f('display', -1.4, -4.5, 0.6, -3.7, { h: 1.0, px: { col: '#6b4530', items: ['#f0e4c6', '#9c1a2c', '#2f6f7a', '#d29a3e', '#7b5538'] } });
  spot(2.6, -5.3, 0, 'counter', { tag: 'staff' }); spot(4.2, -5.3, 0, 'counter', { tag: 'staff' });
  till(3.3, -2.9); spot(3.3, -2.9, Math.PI, 'stand', { tag: 'queue' }); spot(3.3, -1.9, Math.PI, 'stand', { tag: 'queue' });
  f('fitting', -6.7, -6.7, -5.0, -5.0, { h: 2.2, px: { col: '#2f5d6a', curtain: '#c9a46a' } });
  f('fitting', -5.0, -6.7, -3.3, -5.0, { h: 2.2, px: { col: '#2f5d6a', curtain: '#c9a46a' } });
  f('bench', -2.9, -6.6, -1.3, -6.2, { rot: 0, h: 0.47, px: { col: '#8c6040' } });
  plant(W, F, -6.1, 6.2, 1.2); plant(W, F, 6.1, 6.2, 1.0);
  for (const [x, z, r] of [[-3.6, -0.6, Math.PI], [-3.6, 1.7, Math.PI], [-5.4, 0.2, -Math.PI / 2], [3.6, 1.7, Math.PI], [0.0, -0.4, 0], [5.4, 1.2, Math.PI / 2], [-4.2, -4.4, Math.PI], [-1.6, 3.6, 0]]) spot(x, z, r, 'stand', { tag: 'browse' });
}

// Quayside Outfitters (E-facing; local frame as above)
export function outfitters(W, p) {
  const s = shell(W, p, { floorCol: '#8a6a4a', floor: SURF.WOODFLOOR, g: 4.2, doorW: 1.8 });
  const { F, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  f('mannequin', -4.8, 5.7, -4.2, 6.3, { h: 1.8, px: { coat: '#2f4a3a', top: '#2b3a4f', legs: '#3a3d42', hat: '#2b3a4f' } });
  f('mannequin', 4.2, 5.7, 4.8, 6.3, { h: 1.8, px: { coat: '#e0b030', top: '#f0e4c6', legs: '#5a4632' } });
  // walls: boots (local west), waxed jackets on a wall rail (local east), the back wall's rope, flasks and maps
  f('shoewall', -6.7, -4.4, -6.2, 2.6, { h: 2.0, px: { items: ['#7b5538', '#35261e', '#2f6f4a', '#17120f', '#5a3d28'], boots: true } });
  f('crail', 6.1, -4.4, 6.6, 1.6, { h: 1.7, px: { items: WAX, long: true } });
  f('shelf', -2.8, -6.7, 3.6, -6.2, { h: 2.1, px: { col: '#6b4530', items: KIT, h: 2.1 } });
  f('shelf', -6.7, 3.0, -6.2, 5.2, { h: 0.7, px: { col: '#6b4530', items: ['#2f6f4a', '#17120f', '#2b3a4f'], h: 0.7 } }); // wellies
  // floor: parkas and fleeces on rails, a table of fisherman's jumpers, work trousers
  f('crail', -3.2, -1.2, -1.2, -0.7, { h: 1.6, px: { items: ['#3a3f4a', '#2f4a3a', '#e0b030'], long: true } });
  f('crail', 1.2, -1.2, 3.2, -0.7, { h: 1.55, px: { items: FLEECE } });
  f('crail', 1.2, 1.4, 3.2, 1.9, { h: 1.55, px: { items: ['#3a3d42', '#5a4632', '#2f4a3a', '#3a3d42'] } });
  f('tablefold', -2.8, 1.4, -1.0, 2.4, { h: 0.85, px: { items: ['#2b3a4f', '#f0e4c6', '#3a3d42', '#2b3a4f'] } });
  // a bench by the boot wall for trying them on
  f('bench', -5.7, -2.2, -5.3, -0.4, { rot: Math.PI / 2, h: 0.47, px: { col: '#5a3b28' } });
  // the counter, a map board, the fitting room
  f('counter', -1.8, -4.6, 2.2, -3.8, { h: 1.0, px: { col: '#5a3b28', top: '#d8c9a6', deco: ['till'] } });
  spot(-0.6, -5.4, 0, 'counter', { tag: 'staff' }); spot(1.2, -5.4, 0, 'counter', { tag: 'staff' });
  till(0.2, -3.0); spot(0.2, -3.0, Math.PI, 'stand', { tag: 'queue' });
  f('noticeboard', -6.7, -6.7, -4.6, -6.4, { h: 1.8, px: { col: '#e9d9a0' } });
  f('fitting', 4.6, -6.7, 6.7, -4.9, { h: 2.2, px: { col: '#5a3b28', curtain: '#2f4a3a' } });
  f('crates', 3.0, -4.6, 4.2, -3.8, { h: 0.6 }); // socks and gloves by the till
  f('tablefold', 1.6, 3.8, 3.4, 4.6, { h: 0.85, px: { items: ['#2f4a3a', '#3a3d42', '#c2593b', '#e0b030'] } }); // gloves, hats, flasks
  f('display', 3.4, -2.6, 4.8, -2.0, { h: 1.0, px: { col: '#5a3b28', items: ['#c3cbd2', '#d2a656', '#2f6d4f', '#c2593b'] } }); // compasses, knives, head torches
  plant(W, F, 6.1, 6.2, 1.0);
  for (const [x, z, r] of [[-5.0, 0.6, -Math.PI / 2], [-2.2, -0.0, Math.PI], [2.2, 0.3, Math.PI], [5.2, -1.4, Math.PI / 2], [-1.9, 3.2, 0], [2.2, 3.0, 0], [-5.2, 4.0, -Math.PI / 2]]) spot(x, z, r, 'stand', { tag: 'browse' });
}
