// Tidemark Supermarket (shops round): automatic doors, trolley bay and baskets, fruit and veg, seven aisle gondolas,
// a wall of chillers, chest freezers, an in-store bakery, a "Basics" clothing corner (rails, folded tees, a shoe wall),
// three checkouts and a kiosk. Every piece is a furniture record (furniture.js). Staff spots: kind 'counter', tag
// 'staff' (one per checkout, one at the kiosk). Local frame as shell() gives it (front = +z, 32 × 18: hw 16, hd 9).
import { SURF } from './materials.js';
import { shell } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const TINS = ['#e85d4a', '#f2b632', '#6fa8dc', '#7fbf5a', '#f3ede2', '#c2593b', '#2f6d4f'];
const CEREAL = ['#f2b632', '#e85d4a', '#f3ede2', '#6fa8dc', '#d2a656', '#b065c9'];
const HOUSE = ['#6fa8dc', '#f3ede2', '#7fbf5a', '#f06aa0', '#2a7f86', '#b065c9'];
const SNACK = ['#e85d4a', '#f2b632', '#7fbf5a', '#b065c9', '#e46a8a', '#6fa8dc'];
const DRINK = ['#e85d4a', '#7fbf5a', '#6fa8dc', '#f2b632', '#14181f', '#b065c9', '#f3ede2'];
const WINE = ['#7a2430', '#2f5d46', '#e9d9a0', '#5b3a6b', '#3a2a22'];
const DAIRY = ['#f3ede2', '#6fa8dc', '#fffaf0', '#2f6d4f', '#f2b632'];
const MEAT = ['#c2593b', '#e9a77b', '#f3ede2', '#a8323a', '#e85d4a'];
const READY = ['#f2b632', '#e85d4a', '#7fbf5a', '#f3ede2', '#6fa8dc'];
const BREAD = ['#d2a656', '#b0825a', '#e9c98f', '#8c6040'];
const VEG = ['#7fb04a', '#e85d4a', '#f2b632', '#f08a3a', '#6b8f3a', '#b065c9', '#e9d9a0'];
const TEES = ['#f3ede2', '#2b3a4f', '#3a3d42', '#b5543c', '#5b6f7f', '#2e5a43', '#9b3d3d'];

export function supermarket(W, p) {
  const s = shell(W, p, { floorCol: '#dcdcd4', floor: SURF.TILEFLOOR, g: 4.4, doorW: 3.0 });
  const { F, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  // back wall: chillers (dairy, meat, ready meals, drinks), then the in-store bakery
  [[DAIRY, '#2a7f86'], [MEAT, '#a8323a'], [READY, '#2f6d4f'], [DRINK, '#1f3a5f']].forEach(([items, top], i) => f('chiller', -15.6 + i * 4.6, -8.7, -11.2 + i * 4.6, -7.9, { h: 2.0, px: { items, top } }));
  f('shelf', 3.2, -8.7, 7.6, -8.2, { h: 2.0, px: { col: '#c9cfd2', items: WINE, h: 2.0 } });
  f('oven', 12.6, -8.7, 15.6, -7.8, { h: 1.9 });
  f('shelf', 8.4, -8.7, 12.2, -8.2, { h: 1.8, px: { col: '#8c6040', items: BREAD, h: 1.8 } });
  f('display', 9.0, -6.5, 13.2, -5.7, { h: 1.0, px: { col: '#8c6040', items: BREAD } });
  // chest freezers in front of the chillers
  for (const x of [-14.6, -10.6, -6.6]) f('freezer', x, -6.7, x + 3.0, -5.8, { h: 0.9 });
  // seven double-sided aisle gondolas
  const AISLE = [TINS, CEREAL, SNACK, HOUSE, DRINK, TINS, CEREAL];
  [-13.5, -10.5, -7.5, -4.5, -1.5, 1.5, 4.5].forEach((x, i) => f('shelf', x - 0.45, -4.6, x + 0.45, 1.4, { h: 1.7, pad: 0.05, px: { col: '#d8d8d2', items: AISLE[i], h: 1.7 } }));
  f('shelf', -15.7, -6.0, -15.2, 1.6, { h: 2.0, px: { col: '#d8d8d2', items: DRINK, h: 2.0 } }); // west wall: drinks
  // Basics clothing corner (east): rails, a table of folded tees, a shoe wall, a mirror
  f('crail', 7.2, -4.2, 9.2, -3.7, { h: 1.55, px: { items: TEES } });
  f('crail', 7.2, -1.6, 9.2, -1.1, { h: 1.55, px: { items: ['#3b4f73', '#25324a', '#3a3d42', '#2b3a4f'] } });
  f('crail', 10.6, -4.2, 12.6, -3.7, { h: 1.55, px: { items: ['#2f6f7a', '#e0b030', '#3a3f4a', '#9b3d3d', '#2b3a4f'] } });
  f('tablefold', 10.6, -1.8, 12.4, -0.8, { h: 0.85, px: { items: TEES } });
  f('shoewall', 15.2, -4.6, 15.7, 0.2, { h: 1.9, px: { items: ['#e9e6e0', '#2b3a4f', '#2f6f4a', '#17120f'] } });
  f('mirror', 15.2, 0.6, 15.7, 1.6, { h: 1.9 });
  // fruit and veg by the door, the trolley bay and baskets
  f('produce', -14.8, 3.2, -11.6, 4.4, { h: 0.9, px: { items: VEG } });
  f('produce', -10.6, 3.2, -7.4, 4.4, { h: 0.9, px: { items: VEG } });
  f('crates', -15.6, 6.4, -13.6, 7.6, { h: 0.7 });
  f('produce', -6.4, 5.6, -4.0, 6.6, { h: 0.9, px: { items: ['#e46a8a', '#f2b632', '#f06aa0', '#7fbf5a'] } }); // flowers
  f('trolleys', -4.4, 7.6, -2.2, 8.6, { h: 1.0 });
  f('baskets', 2.0, 7.7, 2.8, 8.5, { h: 0.6 });
  f('noticeboard', -10.0, 8.4, -8.4, 8.7, { h: 1.8 });
  // three checkouts (belts run front to back), the cashier sits on the east side of each
  // (the cashier stands at the till end, just south of the belt, so the pixel view sorts them in front of it)
  for (const lx of [4.6, 7.8, 11.0]) { f('checkout', lx - 0.4, 3.4, lx + 0.4, 5.7, { h: 0.95 }); spot(lx + 0.95, 6.0, -Math.PI / 2, 'counter', { tag: 'staff' }); spot(lx - 1.15, 2.6, 0, 'stand', { tag: 'queue' }); }
  till(3.45, 5.0); spot(3.45, 5.0, Math.PI / 2, 'stand', { tag: 'queue' });
  // the kiosk (cigarettes, lottery, customer service) along the east wall
  f('counter', 13.3, 3.4, 14.1, 7.4, { h: 1.0, px: { col: '#1f5f8f', top: '#d8d8d2', deco: ['till', 'lottery'] } });
  f('shelf', 15.2, 3.0, 15.7, 7.8, { h: 2.0, px: { col: '#1f5f8f', items: ['#f3ede2', '#c2593b', '#14181f', '#d2a656', '#6fa8dc'], h: 2.0 } });
  spot(14.75, 5.4, -Math.PI / 2, 'counter', { tag: 'staff' });
  plant(W, F, -15.2, 8.4, 1.1); plant(W, F, 15.3, 8.4, 1.1);
  // shoppers browse the aisles, the chillers, the veg, the rails
  for (const [x, z, r] of [[-12.0, -2.0, Math.PI / 2], [-9.0, -0.5, -Math.PI / 2], [-6.0, -2.6, Math.PI / 2], [-3.0, -1.0, -Math.PI / 2], [0.0, -3.0, Math.PI / 2], [3.0, -0.2, -Math.PI / 2],
    [-13.4, -7.2, Math.PI], [-8.8, -7.2, Math.PI], [-4.2, -7.2, Math.PI], [0.6, -7.2, Math.PI], [11.0, -7.2, Math.PI], [-13.2, 5.0, Math.PI], [-9.0, 2.6, 0], [8.2, -2.6, Math.PI], [11.6, -2.6, Math.PI], [14.4, -2.0, Math.PI / 2]]) spot(x, z, r, 'stand', { tag: 'browse' });
}
