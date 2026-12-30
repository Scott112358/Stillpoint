// Patel's Corner Shop and Merrowby News, fully fitted: aisle gondolas, wall chillers, freezers, a till counter
// with a tobacco / lottery gantry, newspaper stands, magazine racks, card spinners, sweets. Every piece is a
// furniture record (furniture.js). Staff spots: kind 'counter', tag 'staff'. Local frame as shell() gives it.
import { SURF } from './materials.js';
import { shell, burnShelf } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const TINS = ['#e85d4a', '#f2b632', '#6fa8dc', '#7fbf5a', '#f3ede2', '#c2593b', '#2f6d4f'];
const DAIRY = ['#f3ede2', '#6fa8dc', '#fffaf0', '#2f6d4f', '#f2b632'];
const DRINKS = ['#e85d4a', '#7fbf5a', '#6fa8dc', '#f2b632', '#14181f', '#b065c9'];
const WINE = ['#7a2430', '#2f5d46', '#e9d9a0', '#5b3a6b', '#3a2a22'];
const SMOKES = ['#f3ede2', '#c2593b', '#14181f', '#d2a656', '#6fa8dc', '#e85d4a'];
const SWEETS = ['#e46a8a', '#e9c98f', '#7fb04a', '#f0d040', '#c2593b', '#b065c9'];
const CARDS = ['#f3ede2', '#f06aa0', '#6fa8dc', '#f2b632', '#e46a8a', '#7fbf5a', '#fffaf0'];
const PAPERS = ['#f3ede2', '#e2d9c8', '#fffaf0', '#14181f', '#c2593b'];

// Patel's (N-facing, 14 × 14: hw = hd = 7, door ±0.9 on the front)
export function corner(W, p, rng) {
  const s = shell(W, p, { floorCol: '#d8d8d2', floor: SURF.TILEFLOOR });
  const { F, hw, hd, spot } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  for (const x of [-4, -1, 2]) burnShelf(W, x - 0.35, -hd + 1.5, x + 0.35, hd - 4.5, 1.8, rng); // (the old aisle shelves)
  // back wall: dairy and drinks chillers, a chest freezer, stock, the tall fridge
  f('chiller', -6.7, -6.7, -3.9, -5.9, { h: 2.0, px: { items: DAIRY } });
  f('chiller', -3.9, -6.7, -1.1, -5.9, { h: 2.0, px: { items: DRINKS } });
  f('freezer', 0.9, -6.7, 3.5, -5.8, { h: 0.9 });
  f('crates', 3.7, -6.7, 5.0, -6.0, { h: 0.9 });
  f('fridge', hw - 1.7, -hd + 0.3, hw - 0.3, -hd + 0.95, { h: 2.0, px: { col: '#d8d8d2' } });
  // three double-sided aisle gondolas and wall shelving down both sides
  [-4.2, -1.2, 1.8].forEach((x, i) => f('shelf', x - 0.45, -4.6, x + 0.45, 1.8, { h: 1.6, pad: 0.1, px: { col: '#d8d8d2', items: [TINS, SWEETS, DRINKS][i], h: 1.6 } }));
  f('shelf', -6.7, -4.6, -6.2, 3.8, { h: 2.0, px: { col: '#d8d8d2', items: TINS } });
  f('shelf', 6.2, -4.6, 6.7, 1.2, { h: 2.0, px: { col: '#d8d8d2', items: WINE } });
  // the till by the window, with the cigarette / lottery gantry behind; the shopkeeper faces into the shop
  f('counter', 2.6, 3.4, 5.8, 4.2, { h: 1.0, px: { col: '#1f3a5f', top: '#d8d8d2', deco: ['till', 'lottery'] } });
  f('shelf', 6.2, 3.0, 6.7, 6.4, { h: 2.0, px: { col: '#1f3a5f', items: SMOKES } });
  spot(3.6, 5.0, Math.PI, 'counter', { tag: 'staff' }); spot(5.0, 5.0, Math.PI, 'counter', { tag: 'staff' });
  s.till(4.3, 2.6); spot(4.3, 2.6, 0, 'stand', { tag: 'queue' }); spot(4.0, 1.4, 0, 'stand', { tag: 'queue' });
  // by the door: papers, an ice-cream freezer, fruit and veg, a card spinner, a cash machine
  f('counter', -6.2, 5.6, -4.4, 6.5, { h: 0.75, px: { col: '#5a3b28', deco: ['papers'] } });
  f('freezer', -3.4, 5.6, -2.0, 6.5, { h: 0.9 });
  f('crates', 1.2, 5.6, 2.4, 6.5, { h: 0.6 });
  f('spinner', -3.05, 2.95, -2.35, 3.65, { h: 1.7, px: { items: CARDS } });
  f('atm', -6.7, 4.2, -6.2, 5.0, { h: 1.8 });
  for (const [x, z, r] of [[-2.7, -1.4, Math.PI / 2], [0.3, -1.4, Math.PI / 2], [3.9, -1.4, Math.PI / 2], [-5.4, -1.4, -Math.PI / 2], [-2.4, -5.2, Math.PI], [2.2, -5.2, Math.PI], [-5.3, 4.6, 0]]) spot(x, z, r, 'stand', { tag: 'browse' });
}

// Merrowby News (S-facing, 12 × 13: hw 6, hd 6.5, door ±0.8)
export function news(W, p, rng) {
  const s = shell(W, p, { floorCol: '#9a7a5a', floor: SURF.WOODFLOOR, g: 3.8, doorW: 1.6 });
  const { F, hw, hd, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  burnShelf(W, -hw + 0.4, -hd + 1.0, -hw + 0.9, hd - 2.5, 1.9, rng); for (let y = 0.9; y < 2.1; y += 0.4) for (let x = 1.0; x < hw - 0.6; x += 0.32) rng(); // (old rack + jars)
  // magazines: the wall rack, a double-sided island, cards and stationery along the back
  f('magrack', -5.7, -5.0, -5.0, 3.6, { h: 1.7 });
  f('magrack', -2.7, -3.6, -1.7, 0.8, { h: 1.4 });
  f('rack', -5.7, -6.2, -0.4, -5.6, { h: 1.8, px: { col: '#6b4a32', items: CARDS } });
  // sweet jars behind the counter, the counter (open at the east end), a stool, pick 'n' mix in front
  f('shelf', 0.8, -6.2, 5.7, -5.6, { h: 2.2, px: { col: '#6b4a32', items: SWEETS } });
  f('counter', 0.8, -3.9, 4.8, -3.1, { h: 1.0, px: { col: '#7a2430', top: '#d8c9a6', deco: ['till', 'sweets', 'lottery'] } });
  f('stool', 1.5, -5.0, 1.9, -4.6, { rot: 0, seatH: 0.7, px: { col: '#3a2216' } });
  f('counter', 2.0, -1.2, 4.0, -0.5, { h: 0.95, px: { col: '#f3ede2', top: '#d8c9a6', deco: ['sweets'] } });
  spot(3.0, -4.6, 0, 'counter', { tag: 'staff' }); spot(4.2, -4.6, 0, 'counter', { tag: 'staff' });
  till(3.0, -2.3); spot(3.0, -2.3, Math.PI, 'stand', { tag: 'queue' });
  // drinks, a card spinner, the papers by the door, deliveries, a plant
  f('chiller', 5.0, -1.4, 5.7, 1.6, { h: 1.9 });
  f('spinner', 0.0, 2.4, 0.7, 3.1, { h: 1.7, px: { items: CARDS } });
  f('counter', -4.2, hd - 2.6, -2.4, hd - 1.8, { h: 0.75, px: { col: '#5a3b28', deco: ['papers'] } });
  f('rack', 2.2, 5.5, 4.2, 6.1, { h: 1.2, px: { col: '#5a3b28', items: PAPERS } });
  f('crates', 4.6, 3.4, 5.6, 4.4, { h: 0.6 });
  f('freezer', 3.8, 2.0, 5.6, 2.8, { h: 0.9 }); // ice creams
  plant(W, F, -5.3, 5.8, 1.1);
  for (const [x, z, r] of [[-3.6, -1.0, -Math.PI / 2], [-1.2, -1.4, -Math.PI / 2], [0.35, 1.9, 0], [-3.3, 3.0, 0], [4.3, 0.2, Math.PI / 2]]) spot(x, z, r, 'stand', { tag: 'browse' });
}
