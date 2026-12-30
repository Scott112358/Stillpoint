// Food shops, fully fitted: Rise Bakery (bakehouse with ovens at the back, bread racks, a glass display counter,
// a window table or two) and The Golden Haddock chippy (fryer range, hot cabinet, drinks fridge, a ledge and a
// table). Every piece is a furniture record (furniture.js), so it blocks, can be sat on and is what the pixel
// view draws. Staff spots: kind 'counter' (what npc/routine.js claimSpot gives workers), tag 'staff' / 'baker'.
// Coordinates are the place's local frame (shell(): x along the front, +z toward the door).
import { SURF } from './materials.js';
import { chimney } from './buildings.js';
import { shell, table, seat, stool, picnic, burnShelf } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const LOAVES = ['#d2a656', '#b0825a', '#e9c98f', '#8c6040', '#c98a2b'];
const CAKES = ['#f6c9c6', '#fff8e6', '#e9c98f', '#8c6040', '#f06aa0'];

// Rise Bakery (N-facing, 14 × 14: hw = hd = 7). The fire story (story/events/fire.js) drops Kit at local
// (1.5, −4.25) "at the back by the ovens", Ron at (−1, −0.75) behind the counter and Mr Lowe at (2.2, 2.05) in the
// shop: those three points are kept clear, and the counter has an open end (x 4.6..6.7) to carry them out through.
export function bakery(W, p, rng) {
  const s = shell(W, p, { floorCol: '#cfc6b6', floor: SURF.TILEFLOOR });
  const { F, hw, hd, H, spot } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  chimney(W, F, hw - 1.0, 0, H + 1.8, 1.6);
  for (let x = -hw + 1.5; x < hw - 1.5; x += 0.45) rng(); burnShelf(W, -hw + 1, -hd + 0.35, hw - 1, -hd + 0.8, 2.2, rng); // (old loaves + shelf)
  // bakehouse: deck ovens and a rack oven on the back wall, sink, prover, work table, flour, a tray trolley
  f('oven', -6.6, -6.7, -3.8, -5.6, { h: 1.8 }); f('oven', -3.5, -6.7, -0.7, -5.6, { h: 1.8 });
  f('oven', 3.4, -6.7, 5.3, -5.1, { h: 2.0, px: { rack: true } });
  f('counter', 5.6, -6.7, 6.7, -4.6, { h: 0.9, px: { col: '#c9cfd2', top: '#9aa3a8', deco: ['sink'] } });
  f('prover', -6.7, -4.8, -5.9, -3.0, { h: 1.9 });
  f('table', -4.6, -4.5, -1.3, -3.5, { h: 0.9, px: { col: '#8a6a4a', cloth: '#e8dcc0', deco: 'dough' } });
  f('sacks', 3.2, -4.4, 4.9, -3.6, { h: 0.6 });
  f('rack', -0.7, -4.5, 0.1, -3.6, { h: 1.7, px: { col: '#9aa3a8', items: LOAVES } });
  spot(-1.0, -5.05, Math.PI, 'counter', { tag: 'baker' }); spot(-2.9, -3.05, Math.PI, 'counter', { tag: 'baker' });
  // bread racks behind the counter (open in the middle to the bakehouse)
  f('rack', -6.7, -2.6, -2.8, -2.1, { h: 2.0, px: { col: '#8a6a4a', items: LOAVES } });
  f('rack', 3.4, -2.6, 6.7, -2.1, { h: 2.0, px: { col: '#8a6a4a', items: LOAVES } });
  // counters: a glass cake cabinet, the bread counter with the till; a cake fridge closes the west end
  f('counter', -5.4, 0.3, -0.4, 1.1, { h: 1.0, px: { col: '#f4f1ea', top: '#c9b38a', deco: ['cakes'] } });
  f('counter', -0.4, 0.3, 4.6, 1.1, { h: 1.0, px: { col: '#f4f1ea', top: '#c9b38a', deco: ['loaves', 'till'] } });
  f('chiller', -6.7, -0.2, -5.7, 1.4, { h: 1.5, px: { items: CAKES, top: '#c2593b' } });
  for (const x of [-3.5, -0.5, 2.6]) spot(x, -0.5, 0, 'counter', { tag: 'staff' });
  s.till(2.6, 1.9);
  spot(2.6, 1.9, Math.PI, 'stand', { tag: 'queue' }); spot(2.6, 3.1, Math.PI, 'stand', { tag: 'queue' }); spot(1.4, 4.2, Math.PI, 'stand', { tag: 'queue' });
  // the shop: two window tables, a drinks fridge, a bread table by the window, plants
  for (const x of [-4.6, -2.4]) { table(W, F, x, 4.4, 0.4, 0.75, '#f0ece4'); seat(W, F, spot, x, 3.7, 0, '#c2593b'); seat(W, F, spot, x, 5.1, Math.PI, '#c2593b'); }
  f('chiller', 6.0, 2.0, 6.7, 3.8, { h: 1.9 });
  f('counter', 3.6, 5.2, 5.8, 6.2, { h: 0.8, px: { col: '#8a6a4a', top: '#c9b38a', deco: ['loaves'] } });
  spot(4.7, 4.6, 0, 'stand', { tag: 'browse' }); spot(5.3, 2.9, Math.PI / 2, 'stand', { tag: 'browse' });
  plant(W, F, -6.2, 6.2, 1.2); plant(W, F, 6.3, 6.2, 1.0, '#2f6d4f');
}

// The Golden Haddock (S-facing, 12 × 9: hw 6, hd 4.5) on the promenade.
export function chippy(W, p, rng) {
  const s = shell(W, p, { floorCol: '#d9dfe2', floor: SURF.TILEFLOOR, g: 3.6, doorW: 1.6 });
  const { F, hw, hd, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  // behind the counter: potatoes, the fryer range, a bain-marie for peas and curry
  f('sacks', -5.7, -4.2, -4.6, -3.3, { h: 0.7, px: { band: '#2f6d4f' } });
  f('fryer', -4.4, -4.2, 2.6, -3.3, { h: 1.0 });
  f('counter', 2.8, -4.2, 5.7, -3.4, { h: 0.95, px: { col: '#c9cfd2', top: '#9aa3a8', deco: ['hob'] } });
  // the front counter with the hot cabinet and till (open at the east end for the staff)
  f('counter', -5.7, -2.1, 4.1, -1.4, { h: 1.05, px: { col: '#c9cfd2', top: '#9aa3a8', deco: ['glass', 'till'] } });
  for (const x of [-3.0, 0, 3.0]) spot(x, -2.75, 0, 'counter', { tag: 'staff' });
  spot(0, -0.6, Math.PI, 'stand', { tag: 'queue' }); spot(1.2, 0.4, Math.PI, 'stand', { tag: 'queue' }); spot(0.3, 1.4, Math.PI, 'stand', { tag: 'queue' }); till(0, -hd + 3.9);
  f('chiller', 4.9, -1.0, 5.7, 0.9, { h: 1.9 });
  // eat in: a ledge with stools along the window and a table for two
  f('desk', -hw + 0.4, hd - 1.3, -1.2, hd - 0.75, { h: 1.05, px: { col: '#8a6a4a', deco: false } });
  for (const x of [-hw + 1.2, -hw + 2.4, -hw + 3.6]) { stool(W, F, x, hd - 1.6, 0, '#1f5f8f'); spot(x, hd - 1.6, 0, 'seat', { seatH: 0.7, tag: 'stool' }); }
  table(W, F, -3.2, 0.9, 0.4, 0.75, '#e9e2d4'); seat(W, F, spot, -3.95, 0.9, Math.PI / 2, '#1f5f8f'); seat(W, F, spot, -2.45, 0.9, -Math.PI / 2, '#1f5f8f');
  table(W, F, 3.0, 2.0, 0.4, 0.75, '#e9e2d4'); seat(W, F, spot, 2.25, 2.0, Math.PI / 2, '#1f5f8f'); seat(W, F, spot, 3.75, 2.0, -Math.PI / 2, '#1f5f8f');
  // a picnic bench outside on the promenade
  picnic(W, F, hw - 2.4, hd + 2.0, '#6b4a32'); spot(hw - 2.4, hd + 1.25, Math.PI, 'seat', { seatH: 0.45, outdoor: true });
  void rng;
}
