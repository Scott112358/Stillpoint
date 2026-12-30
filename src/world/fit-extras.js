// Extra fittings for the places that were already well furnished (places.js builds the core): more staff
// spots behind the café counter, the bar and the library desk, and the things those rooms were missing
// (a café sofa corner and window bar, the pub's piano, games shelf, fruit machine, jukebox and window settle,
// the library's children's corner, reading chairs, returns trolley and copier). Called with shell()'s result.
import { table, stool, seat } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const R = Math.PI, RH = Math.PI / 2;
const CAKES = ['#f6c9c6', '#fff8e6', '#e9c98f', '#8c6040', '#f06aa0'];
const PAPERS = ['#f3ede2', '#e2d9c8', '#fffaf0', '#14181f', '#c2593b'];

// Kettle & Crumb (N-facing, 18 × 16: hw 9, hd 8)
export function cafeExtras(W, s) {
  const { F, hd, spot } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  spot(-0.5, -hd + 1.4, 0, 'counter', { tag: 'staff' }); spot(1.6, -hd + 1.4, 0, 'counter', { tag: 'staff' });
  f('chiller', 3.2, -6.1, 4.6, -5.0, { h: 1.3, px: { items: CAKES, top: '#2a7f86' } }); // cake fridge at the end of the counter
  // sofa corner on the east wall
  f('sofa', 8.1, -1.6, 8.7, 0.8, { rot: -RH, px: { col: '#2a7f86' } }); f('table', 6.4, -1.0, 7.1, 0.3, { h: 0.45, px: { col: '#6b4530' } });
  for (const z of [-1.2, -0.4, 0.4]) spot(8.4, z, -RH, 'seat', { seatH: 0.45, tag: 'sofa' });
  // window bar with stools (the shop window is the front)
  f('desk', 2.0, 7.1, 6.6, 7.6, { h: 1.05, px: { col: '#7a5a3a', deco: false } });
  for (const x of [2.6, 3.8, 5.0, 6.2]) { stool(W, F, x, 6.6, 0, '#2a7f86'); spot(x, 6.6, 0, 'seat', { seatH: 0.7, tag: 'stool' }); }
  // milk and sugar station, a newspaper rack, a plant
  f('counter', -8.7, -2.8, -8.1, -1.4, { h: 0.95, px: { col: '#e9e2d4', top: '#7a5a3a', deco: ['kettle'] } });
  f('rack', -8.7, 1.4, -8.2, 2.6, { h: 1.2, px: { col: '#7a5a3a', items: PAPERS } });
  plant(W, F, 8.2, 6.9, 1.0, '#2a7f86');
}

// The Stopped Clock (E-facing, 20 × 22: hw 11, hd 10)
export function pubExtras(W, s) {
  const { F, hw, hd, spot } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  spot(3, -hd + 2.0, 0, 'counter', { tag: 'barstaff' }); spot(-6, -hd + 2.0, 0, 'counter', { tag: 'barstaff' });
  // In the east-facing frame +x points north. The activity paints this upright.
  f('piano', hw - 1.1, -4.5, hw - 0.5, -2.5, { h: 1.25, px: { prop: true } });
  f('books', -hw + 0.3, -4.6, -hw + 0.75, -2.6, { h: 1.8, px: { col: '#3a2216' } }); // board games and paperbacks
  f('arcade', hw - 1.0, 3.4, hw - 0.3, 4.2, { h: 1.8 }); // fruit machine
  f('arcade', hw - 1.0, -1.6, hw - 0.3, -0.8, { h: 1.6, px: { col: '#2f5d46', juke: true } }); // jukebox
  // a settle and a table in the front window
  f('bench', -4.2, hd - 1.0, -1.4, hd - 0.5, { rot: R, h: 0.5, px: { col: '#4a2a1c' } }); table(W, F, -2.8, hd - 1.8, 0.45, 0.75, '#b0825a', { px: { deco: 'pint' } });
  for (const x of [-3.5, -2.1]) spot(x, hd - 0.75, R, 'seat', { seatH: 0.45, table: true });
  plant(W, F, -hw + 0.8, hd - 0.9, 1.1); plant(W, F, hw - 0.8, hd - 0.9, 1.1);
}

// Merrowby Library (W-facing, 30 × 26: hw 15, hd 13)
export function libraryExtras(W, s) {
  const { F, spot } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  spot(11.5, 6.2, R, 'counter', { tag: 'librarian' }); spot(13.3, 6.2, R, 'counter', { tag: 'librarian' }); spot(9.45, 9.7, R, 'counter', { tag: 'librarian' });
  f('rack', 9.0, 8.4, 9.9, 9.2, { h: 1.1, px: { col: '#6b4a32', items: ['#9b4558', '#2f6f7a', '#d2a656', '#4d6890'] } }); // returns trolley
  f('cabinet', 13.9, 9.0, 14.7, 10.2, { h: 1.1, px: { col: '#d8d8d2', top: '#8a939d' } }); // photocopier
  // children's corner: low picture-book boxes, beanbags, a little table
  f('books', 3.0, 12.1, 7.0, 12.6, { h: 1.0, px: { col: '#e3b23c' } });
  f('armchair', 3.6, 10.0, 4.4, 10.8, { rot: R, px: { col: '#e3b23c' } }); f('armchair', 5.2, 10.0, 6.0, 10.8, { rot: R, px: { col: '#c2593b' } });
  spot(4.0, 10.4, R, 'seat', { seatH: 0.4, tag: 'beanbag' }); spot(5.6, 10.4, R, 'seat', { seatH: 0.4, tag: 'beanbag' });
  table(W, F, 7.4, 10.4, 0.4, 0.5, '#7fbf5a'); seat(W, F, spot, 8.15, 10.4, -RH, '#e3b23c', 'kids');
  // newspaper corner: two reading chairs, a low table, the papers
  f('armchair', -8.0, 9.6, -7.2, 10.4, { rot: RH, px: { col: '#3f5a3a' } }); f('armchair', -5.0, 9.6, -4.2, 10.4, { rot: -RH, px: { col: '#3f5a3a' } });
  f('table', -6.4, 9.7, -5.8, 10.3, { h: 0.45, px: { col: '#6b4a32', deco: 'papers' } });
  spot(-7.6, 10.0, RH, 'seat', { seatH: 0.45, tag: 'reading' }); spot(-4.6, 10.0, -RH, 'seat', { seatH: 0.45, tag: 'reading' });
  f('rack', -10.5, 11.9, -8.5, 12.6, { h: 1.3, px: { col: '#6b4a32', items: PAPERS } });
  plant(W, F, 1.6, 12.2, 1.2, '#2f6d4f');
}
