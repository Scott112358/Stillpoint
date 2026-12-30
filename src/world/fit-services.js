// Services, fully fitted: Merrowby Savings Bank (seven teller windows, back office, advisers' desks, a queue
// rope, cash machines, leaflet racks, waiting benches), Harbour Vets (reception, waiting room, pet-food shelves,
// a consult room and a kennel / prep room behind partitions) and Ironworks Gym (treadmills, bikes, rowers, free
// weights, racks, mats, lockers, reception). Every piece is a furniture record (furniture.js). Staff spots are
// kind 'counter' (npc/routine.js claimSpot): tags teller / adviser / greeter, staff / vet / nurse, staff / trainer.
import { SURF } from './materials.js';
import { addCollider } from './buildings.js';
import { shell, counter, table, seat, burnShelf } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const PAPER = ['#f3ede2', '#6fa8dc', '#e85d4a', '#f2b632', '#7fbf5a'];
const PETFOOD = ['#e9c98f', '#7fbf5a', '#6fa8dc', '#c2593b', '#f2b632', '#b065c9'];
const R = Math.PI, RH = Math.PI / 2;

// Bank (S-facing, 30 × 24: hw 15, hd 12, door ±1.2)
export function bank(W, p, rng) {
  const s = shell(W, p, { floorCol: '#e8e4dc', floor: SURF.TILEFLOOR, g: 5.0, doorW: 2.4 });
  const { F, hw, hd, g, spot } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  for (let k = 0; k < 6; k++) { const x = -7.5 + k * 3; W.colliders.push({ ...F.aabb(x - 0.45, hd + 1.15, x + 0.45, hd + 2.05), h: g }); } // portico columns
  // seven teller windows (each its own counter with a glass screen, till and screen), tellers behind
  const T = [-11, -7.5, -4, -0.5, 3, 6.5, 10], E = [-13, ...T.slice(1).map((x, i) => (x + T[i]) / 2), 13];
  T.forEach((x, i) => {
    f('counter', E[i], -8, E[i + 1], -7.1, { h: 1.1, px: { col: '#5a3b28', top: '#3a2a1c', deco: ['screen', 'monitor', 'till'] } });
    spot(x, -8.8, 0, 'counter', { tag: 'teller' }); spot(x, -6.2, R, 'stand', { tag: 'customer' });
  });
  // back office: desks with computers and chairs, filing cabinets, the vault door
  for (const x of [-12, -6, 0, 5]) { f('desk', x - 0.7, -11.0, x + 0.7, -10.3, { px: { col: '#6b4530', deco: 'computer' } }); f('chair', x - 0.24, -9.99, x + 0.24, -9.51, { rot: R, px: { col: '#262a30' } }); }
  f('cabinet', -14.6, -11.6, -13.8, -10.0, { h: 1.4, px: { col: '#8a939d' } }); f('cabinet', 13.0, -11.6, 14.6, -11.0, { h: 1.4, px: { col: '#8a939d' } });
  f('vault', hw - 5.3, -hd + 0.3, hw - 2.7, -hd + 0.6, { h: 2.4 });
  // the banking hall: queue rope, leaflets, two cash machines, writing desks
  f('rope', -1.1, -4.6, -0.9, 0.2); f('rope', 0.9, -4.6, 1.1, 0.2);
  for (const z of [-3.6, -2.4, -1.2]) spot(0, z, R, 'stand', { tag: 'queue' });
  f('rack', -14.7, -4.2, -14.2, -2.0, { h: 1.5, px: { col: '#5a3b28', items: PAPER } }); f('rack', 14.2, -4.2, 14.7, -2.0, { h: 1.5, px: { col: '#5a3b28', items: PAPER } });
  f('atm', 14.1, 1.0, 14.7, 1.9); f('atm', 14.1, 2.4, 14.7, 3.3);
  spot(13.5, 1.45, RH, 'stand', { tag: 'atm' }); spot(13.5, 2.85, RH, 'stand', { tag: 'atm' });
  f('desk', -5.4, 0.6, -3.4, 1.3, { h: 1.1, px: { col: '#5a3b28', deco: false } }); f('desk', 3.4, 0.6, 5.4, 1.3, { h: 1.1, px: { col: '#5a3b28', deco: false } });
  spot(-4.4, 1.7, R, 'stand', { tag: 'browse' }); spot(4.4, 1.7, R, 'stand', { tag: 'browse' });
  // advisers' desks (staff stand on the wall side, customers sit opposite)
  for (const [x0, z, side] of [[-12.6, 3.0, -1], [-12.6, 7.0, -1], [11.0, 7.0, 1]]) {
    f('desk', x0, z - 0.45, x0 + 1.6, z + 0.45, { px: { col: '#6b4530', deco: 'computer' } });
    spot(side < 0 ? -13.4 : 13.4, z, side < 0 ? RH : -RH, 'counter', { tag: 'adviser' });
    const cx = side < 0 ? -10.4 : 10.4; for (const dz of [-0.4, 0.4]) seat(W, F, spot, cx, z + dz, side < 0 ? -RH : RH, '#7a2430', 'adviser');
  }
  // waiting benches either side of the aisle, facing the tellers
  for (const x of [-7.2, -5.2, 5.2, 7.2]) for (const z of [4.6, 8.0]) { f('bench', x - 0.8, z, x + 0.8, z + 0.5, { rot: R, h: 0.45, px: { col: '#7a2430' } }); spot(x, z + 0.25, R, 'seat', { seatH: 0.45 }); }
  // the greeter's podium by the door, plants
  f('desk', 2.6, 9.6, 3.8, 10.1, { h: 1.1, px: { col: '#5a3b28', deco: 'computer' } }); spot(3.2, 10.8, R, 'counter', { tag: 'greeter' });
  plant(W, F, -hw + 1, hd - 1.5, 1.3); plant(W, F, hw - 1, hd - 1.5, 1.3); plant(W, F, 14.2, 4.4, 1.2);
  void rng;
}

// Harbour Vets (E-facing, 14 × 14: hw = hd = 7, door ±0.8). Partitions: z = −2 (back rooms) and x = 0 (kennels | consult).
export function vet(W, p, rng) {
  const s = shell(W, p, { floorCol: '#c8d6cf', floor: SURF.TILEFLOOR, g: 3.9, doorW: 1.6 });
  const { F, g, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  burnShelf(W, -6.6, -1.0, -6.2, 1.6, 1.8, rng); // (the old shelf)
  for (const [a, b] of [[-6.7, -2.2], [-1.0, 1.6], [2.8, 6.7]]) addCollider(W, F, a, -2.1, b, -1.9, g); addCollider(W, F, -0.1, -6.7, 0.1, -2.1, g);
  // kennel / prep room
  f('kennel', -6.7, -6.7, -1.9, -5.8, { h: 1.7 }); f('kennel', -6.7, -5.6, -5.9, -2.6, { h: 1.7 });
  f('exam', -4.2, -4.5, -2.6, -3.6, { h: 0.9, px: { mat: '#3f7f8c' } });
  f('cabinet', -1.7, -6.7, -0.1, -6.2, { h: 1.4, px: { col: '#e8f1ec', top: '#c3cbd2' } });
  spot(-3.4, -5.1, 0, 'counter', { tag: 'nurse' });
  // consult room
  f('exam', 2.6, -4.7, 4.4, -3.8, { h: 0.9 });
  f('counter', 6.0, -6.7, 6.7, -4.4, { h: 0.9, px: { col: '#e8f1ec', top: '#c3cbd2', deco: ['sink'] } });
  f('cabinet', 0.2, -6.7, 2.0, -6.2, { h: 1.6, px: { col: '#e8f1ec', top: '#c3cbd2' } });
  f('desk', 3.4, -6.7, 5.4, -6.0, { px: { col: '#c9b38a', deco: 'computer' } }); f('chair', 4.16, -5.84, 4.64, -5.36, { rot: R, px: { col: '#3f7f8c' } });
  spot(3.5, -5.2, 0, 'counter', { tag: 'vet' }); spot(3.5, -3.1, R, 'stand', { tag: 'consult' }); seat(W, F, spot, 1.0, -3.2, RH, '#3f7f8c', 'consult');
  // reception (west side, facing the waiting room), files behind
  f('counter', -4.6, -1.0, -3.8, 2.6, { h: 1.05, px: { col: '#f4f1ea', top: '#2f6d4f', deco: ['till', 'monitor'] } });
  f('shelf', -6.7, -1.4, -6.2, 2.8, { h: 1.9, px: { col: '#e8f1ec', items: PAPER } });
  spot(-5.4, -0.2, RH, 'counter', { tag: 'staff' }); spot(-5.4, 1.6, RH, 'counter', { tag: 'staff' });
  till(-3.1, 0.8); spot(-3.1, 0.8, -RH, 'stand', { tag: 'queue' }); spot(-2.4, 2.0, -RH, 'stand', { tag: 'queue' });
  f('rack', -4.6, 3.4, -3.8, 4.0, { h: 1.4, px: { col: '#2f6d4f', items: PAPER } });
  f('scales', -2.9, 3.4, -2.0, 4.3);
  // retail: pet food along the east wall, an accessories island; waiting bench + chairs, water, carriers, plants
  f('shelf', 6.1, -1.6, 6.7, 4.6, { h: 1.9, px: { col: '#e8f1ec', items: PETFOOD } });
  f('rack', 2.8, 0.6, 3.6, 3.0, { h: 1.5, px: { col: '#2f6d4f', items: PETFOOD } });
  spot(4.6, 1.8, RH, 'stand', { tag: 'browse' }); spot(2.2, 1.8, RH, 'stand', { tag: 'browse' });
  f('bench', -0.8, -1.8, 1.4, -1.3, { rot: 0, h: 0.45, px: { col: '#3f7f8c' } });
  for (const x of [-0.43, 0.3, 1.03]) spot(x, -1.55, 0, 'seat', { seatH: 0.45, tag: 'waiting' });
  for (const x of [1.8, 2.7, 3.6, 4.5, 5.4]) seat(W, F, spot, x, 5.9, R, '#3f7f8c', 'waiting');
  f('cooler', 5.3, -1.8, 5.8, -1.3);
  f('crates', -2.9, 5.6, -2.0, 6.3, { h: 0.45, px: { col: '#c2593b' } });
  plant(W, F, -6.2, 6.2, 1.2, '#2f6d4f'); plant(W, F, 6.3, 6.2, 1.0);
}

// Ironworks Gym (W-facing, 24 × 22: hw 12, hd 11, door ±1.1)
export function gym(W, p, rng) {
  const s = shell(W, p, { floorCol: '#3a3d42', floor: SURF.CONCRETE, g: 4.5, doorW: 2.2 });
  const { F, hw, hd, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  const use = (x, z, r) => spot(x, z, r, 'stand', { tag: 'gym' });
  for (let z = -hd + 5.3; z < -hd + 8.8; z += 0.45) rng(); // (dumbbell colours)
  // cardio along the back wall: six treadmills, four bikes, two rowers
  for (let k = 0; k < 6; k++) { const x = -10.2 + k * 2.0; f('treadmill', x - 0.45, -10.6, x + 0.45, -8.6, { h: 1.3 }); use(x, -9.6, R); }
  for (const x of [2.4, 3.8, 5.2, 6.6]) { f('bike', x - 0.3, -10.6, x + 0.3, -9.4); use(x, -10.0, R); }
  for (const x of [8.6, 10.2]) { f('rower', x - 0.3, -10.6, x + 0.3, -8.4); use(x, -9.4, R); }
  // free weights: dumbbells, benches, two squat racks, a cable machine, kettlebells, mats
  f('weights', -11.7, -7.0, -10.9, -2.0, { h: 1.4 });
  for (const z of [-5.6, -3.0]) { f('bench', -9.65, z - 0.7, -9.15, z + 0.7, { rot: -RH, h: 0.45, seats: 1, px: { col: '#2b2e33' } }); use(-8.8, z, -RH); }
  for (const x of [-6.8, -4.4]) { f('squat', x - 0.8, -7.4, x + 0.8, -6.0); use(x, -5.5, R); }
  f('squat', 0.6, -6.6, 2.6, -5.4, { px: { cable: true } }); use(1.6, -4.9, R);
  f('bench', 4.35, -6.3, 4.85, -4.9, { rot: -RH, h: 0.45, seats: 1, px: { col: '#2b2e33' } }); use(5.2, -5.6, -RH);
  f('weights', -2.8, -4.0, -1.6, -3.5, { h: 0.8 });
  for (const x of [-6.25, -5.15, -4.05]) { f('mat', x - 0.35, -3.8, x + 0.35, -1.9, { px: { col: '#2a7f86' } }); use(x, -2.85, RH); }
  // a spin studio of eight bikes facing the instructor's, plyo boxes and a medicine-ball rack
  for (const x of [-9.6, -8.2, -6.8, -5.4]) for (const z of [0.0, 2.0]) { f('bike', x - 0.3, z - 0.6, x + 0.3, z + 0.6); use(x, z, 0); }
  f('bike', -3.6, 0.4, -3.0, 1.6, { px: { col: '#e3b23c' } }); spot(-3.3, 1.0, -RH, 'counter', { tag: 'trainer' });
  f('crates', -0.6, 3.0, 0.8, 3.6, { h: 0.6, px: { col: '#1d1d1f' } }); f('weights', -3.4, 7.4, -1.8, 8.0, { h: 0.9 });
  // stretching corner by the front: mats and a foam-roller rack; the trainer works the floor
  for (const x of [-9.4, -8.2, -7.0]) f('mat', x - 0.35, 4.2, x + 0.35, 6.2, { px: { col: '#7a2430' } });
  f('rack', -11.7, 4.0, -11.2, 6.0, { h: 1.0, px: { col: '#2b2e33', items: ['#2a7f86', '#e3b23c', '#7a2430'] } });
  use(-8.2, 5.2, RH); spot(-5.0, 5.0, -RH, 'counter', { tag: 'trainer' });
  // changing area: lockers and a bench
  f('lockers', 11.1, -6.6, 11.7, -1.0, { h: 1.9 });
  f('bench', 9.6, -6.0, 10.1, -1.6, { rot: RH, h: 0.45, px: { col: '#6b4a32' } });
  // reception by the door: desk, supplements behind, drinks fridge, water, a sofa and coffee table
  counter(W, F, hw - 4.6, hd - 7.2, hw - 1.4, hd - 6.4, 1.05, '#1d1d1f', '#e3b23c', { px: { deco: ['till', 'monitor'] } });
  f('shelf', 7.4, 1.6, 10.6, 2.1, { h: 1.9, px: { col: '#1d1d1f', items: ['#e3b23c', '#f3ede2', '#c2593b', '#2a7f86'] } });
  spot(8.2, 3.0, 0, 'counter', { tag: 'staff' }); spot(9.8, 3.0, 0, 'counter', { tag: 'staff' }); till(hw - 3.0, hd - 5.6);
  f('chiller', 11.1, 4.8, 11.7, 6.4, { h: 1.9 });
  f('cooler', 11.15, 0.2, 11.65, 0.7);
  f('sofa', 4.0, 9.7, 6.4, 10.5, { rot: R, px: { col: '#2b2e33' } }); table(W, F, 5.2, 8.3, 0.4, 0.45, '#1d1d1f');
  for (const x of [4.4, 5.2, 6.0]) spot(x, 10.1, R, 'seat', { seatH: 0.45, tag: 'sofa' });
  plant(W, F, hw - 1.0, hd - 1.2, 1.5, '#1d1d1f'); plant(W, F, -hw + 1.0, hd - 1.2, 1.5, '#1d1d1f');
}
