// The Covered Market, fully fitted: three rows of trade stalls (fish, veg, fruit, cheese, butcher, flowers, bread,
// books, bric-a-brac...) each with crates behind, a tea stall at the back with bistro tables, picnic benches down
// the centre aisle under lamps, a flower and a cake stall by the door, benches, plants and a noticeboard.
// Every piece is a furniture record (furniture.js). One staff spot per stall (kind 'counter', tag 'stallholder').
import { SURF } from './materials.js';
import { shell, counter, table, seat, picnic } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const R = Math.PI, RH = Math.PI / 2;
const TRADES = {
  fish: { awning: '#1f3a5f', items: ['#c3cbd2', '#e9ecef', '#8fbccb', '#e9a77b', '#5d656f'] },
  veg: { awning: '#2f6d4f', items: ['#7fbf5a', '#c2593b', '#e9c98f', '#4f8a3a', '#f2b632'] },
  fruit: { awning: '#c98a2b', items: ['#e85d4a', '#f2b632', '#7fbf5a', '#b065c9', '#f06aa0'] },
  cheese: { awning: '#d2a656', items: ['#f2d27a', '#fff8e6', '#e9c98f', '#c98a2b'] },
  butcher: { awning: '#b3322a', items: ['#c2593b', '#e9a77b', '#f6c9c6', '#7a2430'] },
  bread: { awning: '#8c6040', items: ['#d2a656', '#b0825a', '#e9c98f', '#8c6040'] },
  flowers: { awning: '#6b2d5c', items: ['#f06aa0', '#f2b632', '#e85d4a', '#b065c9', '#7fbf5a', '#fffaf0'] },
  books: { awning: '#2a7f86', items: ['#9b4558', '#2f6f7a', '#d2a656', '#4d6890', '#e6d8b8'] },
  junk: { awning: '#5d656f', items: ['#c9a646', '#8c6040', '#6fa8dc', '#c3cbd2', '#7a2430'] },
  deli: { awning: '#2f5d46', items: ['#7a2430', '#f2d27a', '#7fbf5a', '#e9c98f'] },
  sweets: { awning: '#f06aa0', items: ['#e46a8a', '#f0d040', '#7fb04a', '#6fa8dc', '#fffaf0'] },
  tea: { awning: '#2a7f86', items: ['#f3ede2', '#fffaf0', '#c2593b', '#8c6040'] },
  cakes: { awning: '#c96b7c', items: ['#f6c9c6', '#fff8e6', '#e9c98f', '#8c6040'] },
};

// Permanent shop shells. The purchaser brings their counter display with them.
export function arcade(W,p){
  const {F,spot}=shell(W,p,{floorCol:'#b28b60',doorW:2.4});
  counter(W,F,-1.8,-2.1,1.8,-.9,.95,'#745037','#88775c',
    {kind:'stall',px:{awning:'#867567',items:['#867567'],trade:'vacant'}});
  spot(0,-2.8,0,'counter',{tag:'stallholder'});
  spot(0,-.1,Math.PI,'stand',{tag:'customer'});
  for(const x of [-5.2,5.2]){
    furnish(W,F,'shelf',x-.3,-5.5,x+.3,2,{h:1.9,px:{col:'#794d36',h:1.9}});
    plant(W,F,x,5.5,1.4,'#2f6d4f');
  }
}

// Covered Market (S-facing, 40 × 28: hw 20, hd 14, door ±2.5)
export function market(W, p, rng) {
  const s = shell(W, p, { floorCol: '#8f8b86', floor: SURF.SETTS, g: 6.0, doorW: 5.0 });
  const { F, spot } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  const cols = ['#b3322a', '#2f6d4f', '#1f3a5f', '#c98a2b', '#6b2d5c', '#2a7f86'];
  const stall = (x, z, trade, till) => {
    const t = TRADES[trade];
    counter(W, F, x - 1.8, z - 0.6, x + 1.8, z + 0.6, 0.95, '#7a5a3a', rng.pick(cols), { kind: 'stall', px: { awning: t.awning, items: t.items, trade } });
    for (let q = 0; q < 7; q++) rng(); // (produce colours and the awning: keep the random sequence)
    spot(x, z - 1.3, 0, 'counter', { tag: 'stallholder', trade }); spot(x, z + 1.4, R, 'stand', { tag: 'customer', trade });
    if (till) s.till(x, z + 1.4);
  };
  // three rows of four stalls, a tea stall in the middle of the back row; crates behind each
  const rows = [[-10, ['fish', 'veg', 'fruit', 'cheese']], [-2, ['butcher', 'bread', 'deli', 'books']], [5, ['junk', 'sweets', 'veg', 'fish']]];
  rows.forEach(([z, trades], r) => [-15.5, -6.5, 6.5, 15.5].forEach((x, k) => {
    stall(x, z, trades[k], r === 1 && k === 1);
    f('crates', x + 1.0, z - 1.95, x + 1.8, z - 1.35, { h: 0.5 }); if (k === 0 || k === 3) f('crates', x - 1.8, z - 1.95, x - 1.0, z - 1.35, { h: 0.7 });
  }));
  // produce boxes, barrels and sacks on the floor between the stalls
  for (const z of [-10, -2, 5]) for (const x of [-11.0, 11.0]) { f('crates', x - 0.7, z - 0.4, x + 0.7, z + 0.4, { h: 0.5 }); if (z !== 5) f(z < -5 ? 'barrels' : 'sacks', x - 0.5, z - 1.5, x + 0.5, z - 0.9, { h: 0.8 }); }
  stall(0, -10, 'tea'); f('cooler', 1.1, -11.95, 1.6, -11.45);
  // café corner by the tea stall, picnic benches down the centre aisle, lamps
  for (const x of [-3.0, 3.0]) { table(W, F, x, -7.4, 0.4, 0.75, '#f0ece4'); seat(W, F, spot, x - 0.75, -7.4, RH, '#2a7f86'); seat(W, F, spot, x + 0.75, -7.4, -RH, '#2a7f86'); }
  for (const z of [-5.0, -1.0, 2.6]) {
    picnic(W, F, 0, z, '#6b4a32');
    for (const dx of [-0.5, 0.5]) { spot(dx, z - 0.72, 0, 'seat', { seatH: 0.45, table: true }); spot(dx, z + 0.72, R, 'seat', { seatH: 0.45, table: true }); }
  }
  for (const [x, z] of [[-3.0, -3.0], [3.0, -3.0], [-3.0, 4.6], [3.0, 4.6]]) f('lamp', x - 0.18, z - 0.18, x + 0.18, z + 0.18, { h: 1.6 });
  // by the door: a flower stall and a cake stall, benches against the front wall, plants, a noticeboard
  stall(-11.2, 10.4, 'flowers'); stall(11.2, 10.4, 'cakes');
  f('bench', -18.5, 13.0, -15.5, 13.5, { rot: R, h: 0.47, px: { col: '#6b4a32' } }); f('bench', 15.5, 13.0, 18.5, 13.5, { rot: R, h: 0.47, px: { col: '#6b4a32' } });
  for (const x of [-17.0, 17.0]) spot(x, 13.25, R, 'seat', { seatH: 0.45 });
  plant(W, F, -3.4, 12.9, 1.4, '#2f6d4f'); plant(W, F, 3.4, 12.9, 1.4, '#2f6d4f');
  f('noticeboard', 5.0, 13.1, 6.8, 13.4, { h: 1.8 });
  for (const x of [-6.0, 6.0]) { picnic(W, F, x, 10.4, '#6b4a32'); for (const dx of [-0.5, 0.5]) { spot(x + dx, 9.68, 0, 'seat', { seatH: 0.45, table: true }); spot(x + dx, 11.12, R, 'seat', { seatH: 0.45, table: true }); } }
  // spare crates and sacks along the side walls
  f('crates', -19.7, -6.0, -19.0, -3.5, { h: 0.9 }); f('sacks', 19.0, -6.0, 19.7, -3.5, { h: 0.7 });
}
