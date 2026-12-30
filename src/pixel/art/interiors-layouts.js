// interiors-layouts.js — furnished layouts per place, in the place's local frame (x along the front,
// +z toward the front door, origin at the footprint centre), using the same numbers as
// src/world/places.js, places2.js and civic4*.js so counters, tills, tables and seats sit where NPC spots are.
// Each layout is (I, opts) -> info { chair, doorW, solid, shop, gaps } ; I is the painter API from interiors.js.
import { fitFarmShop } from '../../core/farm-shop.js';
import { LAYOUTS2 } from './interiors-layouts2.js';
import { publicRoom } from '../../core/public-rooms.js';
import { LAYOUTS3 } from './interiors-layouts3.js'; // shops round: supermarket, clothes shops, charity shops

const tablesWithChairs = (I, list, o) => {
  for (const [x, z] of list) {
    if (z > I.hd - (o.margin ?? 2)) continue;
    I.at('table', x, z, o.tw ?? 0.9, o.td ?? 0.9, { round: o.round, cloth: o.cloth, col: o.leg || '#6b4530', deco: o.deco });
    if (o.side) { I.seat(x - 0.8, z, Math.PI / 2, { col: o.chair }); I.seat(x + 0.8, z, -Math.PI / 2, { col: o.chair }); }
    else { I.seat(x, z - 0.75, 0, { col: o.chair }); I.seat(x, z + 0.75, Math.PI, { col: o.chair }); }
  }
};

export const LAYOUTS = {
  farmshop:fitFarmShop,
  cafe(I) {
    const { hw, hd } = I; I.style.inner = '#f2e6cf'; I.style.dado = '#2a7f86';
    I.floor('wood', '#b08a5e');
    I.box('counter', -hw + 1.5, -hd + 2.2, hw - 6, -hd + 3.0, { col: '#e9e2d4', top: '#7a5a3a', deco: ['espresso', 'cakes', 'till'] });
    I.box('shelf', -hw + 1, -hd + 0.35, hw - 7, -hd + 0.8, { col: '#7a5a3a', h: 1.9, items: ['#f3ede2', '#2a7f86', '#e9c98f', '#c2593b'] });
    I.wall('board', -hw + 4.2, 3.4, { title: 'Kettle & Crumb', lines: ['Pot of tea  2.20', 'Flat white 3.10', 'Sandwiches 4.50', 'Sponge     3.40'], h: 1.8 });
    I.wall('picture', 0, 1.2, { col: '#e9c98f' }); I.wall('picture', 3.5, 0.9, { col: '#3f7f8c' }); I.wall('window', hw - 3, 2.4, {});
    I.rug(-6, -1.2, 6, 5.0, '#c96b7c', '#f4ead2');
    tablesWithChairs(I, [[-4, 0.5], [0, 0.5], [4.5, 0.5], [-4, 3.5], [0.5, 3.6], [5, -3], [5, 3.6]], { round: true, cloth: '#f0ece4', chair: '#2a7f86', deco: 'tea' });
    I.at('plant', hw - 1.0, -hd + 1.0, 0.6, 0.6); I.at('plant', -hw + 1.0, hd - 2.2, 0.6, 0.6);
    return { chair: '#2a7f86' };
  },
  pub(I) {
    const { hw, hd } = I; I.style.inner = '#7a2f2a'; I.style.dado = '#4a2a1c';
    I.floor('darkwood', '#6b4a32'); I.rug(-hw + 1.5, -hd + 5.2, hw - 4.5, hd - 2, '#7a2430', '#d2a656');
    I.box('shelf', -hw + 1.5, -hd + 0.3, hw - 3, -hd + 0.75, { col: '#3a2216', h: 2.6, items: ['#e8a040', '#6fbf7a', '#c84a3a', '#f0d080', '#8a5ad0'], glow: null });
    I.box('counter', -hw + 2, -hd + 3.0, hw - 4, -hd + 3.9, { col: '#4a2a1c', top: '#2a1a12', h: 1.1, deco: ['pumps', 'till'] });
    for (let x = -hw + 2.5; x < hw - 4.5; x += 1.8) I.at('stool', x, -hd + 4.6, 0.5, 0.5, { col: '#3a2216' });
    I.box('fire', hw - 2.2, -hd + 0.3, hw - 0.4, -hd + 1.0);
    I.wall('board', -hw + 5, 2.4, { title: 'From the kitchen', lines: ['Bitter    4.20', 'Steak pie 8.50', "Ploughman's", 'Cheese & pickle'], h: 1.6 });
    I.wall('picture', 1.5, 1.0, { col: '#d2a656' }); I.wall('clock', 4, 0.3, {});
    tablesWithChairs(I, [[-hw + 2.5, 1], [-hw + 6, 1.5], [-2, 3.5], [2.5, 2.5], [hw - 3, 2], [hw - 3.5, 5.5], [-hw + 3, 5.5], [3.4, 6.5]], { side: true, margin: 2.5, chair: '#8c6040', leg: '#b0825a', deco: 'pint' });
    return { chair: '#8c6040' };
  },
  library(I) {
    const { hw, hd } = I; I.style.inner = '#e9dcc0'; I.style.dado = '#6b4a32';
    I.floor('wood', '#8a6a4a'); I.floor('carpet', '#3f5a3a', [0.2, -5.5, 7.8, 5.5]);
    for (let z = -hd + 1; z < hd - 5; z += 2.6) I.box('books', -hw + 1, z, -2.5, z + 0.5, { col: '#6b4a32', h: 2.2, seed: z * 10 | 0 });
    for (const z of [-4, 0, 4]) { if (z > hd - 3) continue; I.box('table', 1, z - 0.6, 7, z + 0.6, { col: '#7a5a3a', deco: 'lamp' }); for (const x of [2, 4, 6]) { I.seat(x, z - 1.0, 0, { col: '#3f5a3a' }); I.seat(x, z + 1.0, Math.PI, { col: '#3f5a3a' }); } }
    I.box('counter', hw - 4, hd - 6, hw - 1.2, hd - 5.2, { col: '#6b4a32', top: '#3a2a1c', deco: ['till'] });
    I.at('plant', hw - 1, -hd + 1, 0.6, 0.6);
    return { chair: '#3f5a3a', shop: false };
  },
  school(I) {
    const { hw, hd } = I; I.style.inner = '#eadfc6'; I.style.dado = '#2c5a43';
    const ZB = -hd, ZF = 0; I.floor('wood', '#a0784e', [-hw, ZB, hw, ZF]); I.floor('wood', '#b08a5e', [-3.6, ZF, 3.6, 2.4]);
    for (const cx of [-12, 12]) {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const x = cx - 4.5 + c * 3, z = ZB + 5 + r * 2.6; I.at('desk', x, z, 1.2, 0.6, { col: '#6b4a2e' }); I.seat(x, z + 0.6, Math.PI, { col: '#6b4a2e' }); }
      I.at('desk', cx, ZB + 2.2, 1.8, 0.8, { col: '#5a3b28' });
    }
    I.part(-6.4, ZB, -6.2, ZF, [[-6.4, -4, -6.2, -2]]); I.part(6.2, ZB, 6.4, ZF, [[6.2, -4, 6.4, -2]]);
    I.box('piano', -3.6, ZB + 3.4, -1.6, ZB + 4.2); I.box('desk', -4.2, ZB + 0.3, 4.2, ZB + 2.4, { col: '#7a5a3a', h: 0.12, deco: false });
    for (let k = 0; k < 3; k++) I.box('bench', -3, ZF - 3.2 - k * 3, 3, ZF - 2.8 - k * 3, { col: '#6b4a2e' });
    I.wall('blackboard', -12, 4.6, { text: 'The tides', h: 1.7 }); I.wall('blackboard', 12, 4.6, { text: 'Long division', h: 1.7 });
    return { chair: '#6b4a2e', shop: false, solid: [] };
  },
  church(I) {
    const { hd } = I; I.style.inner = '#e0d5b9';
    const NZ0 = -8, NZ1 = 3.8, CZ0 = -hd, NX = 6.2, CX = 3.9, TX = 3.6, TZ1 = 11;
    I.floor('flags', '#bfb49a', [-NX, NZ0, NX, NZ1]); I.floor('flags', '#c9bfa6', [-CX, CZ0, CX, NZ0]); I.floor('flags', '#b3a98f', [-TX, NZ1, TX, TZ1]);
    I.rug(-0.7, CZ0 + 0.6, 0.7, NZ1 - 0.2, '#7a2430', '#c9a646');
    for (let z = NZ0 + 1.5; z < NZ1 - 0.8; z += 1.25) { I.box('pew', -5.4, z - 0.25, -1.0, z + 0.25, { col: '#6b4a2e', rot: Math.PI }); I.box('pew', 1.0, z - 0.25, 5.4, z + 0.25, { col: '#6b4a2e' }); }
    I.box('altar', -1.2, CZ0 + 0.7, 1.2, CZ0 + 1.7); I.box('organ', -CX + 0.4, CZ0 + 3, -CX + 1.4, CZ0 + 6); I.at('font', 4.3, NZ1 - 0.9, 0.9, 0.9);
    I.at('lamp', -5.6, 3.0, 0.35, 0.35); I.at('lamp', 5.6, 3.0, 0.35, 0.35);
    return { shop: false, doorW: 2.6 };
  },
  shop(I) {
    const { hw, hd } = I; I.floor('wood', '#a07850');
    const n = Math.max(1, Math.floor((2 * hw - 3) / 3)); for (let k = 0; k < n; k++) { const x = -hw + 2 + k * 3; I.box('shelf', x - 0.35, -hd + 1.5, x + 0.35, hd - 4, { col: '#8a6a4a', h: 1.8, seed: k }); }
    I.box('counter', hw - 3.5, hd - 3.4, hw - 1, hd - 2.6, { col: '#5a3b28', top: '#c9b38a', deco: ['till'] });
    I.box('shelf', -hw + 0.5, -hd + 0.3, hw - 0.5, -hd + 0.8, { col: '#8a6a4a', h: 2.0 });
    return {};
  },
};
// the places fitted out in the interiors round (bakery, corner shop, newsagent, chippy, bank, market, gym, vets,
// town hall): floors, décor and partitions only, their furniture is the world's records
Object.assign(LAYOUTS, LAYOUTS2, LAYOUTS3);
LAYOUTS.civic = (I, o) => LAYOUTS.library(I, o);
LAYOUTS.takeaway = LAYOUTS.chippy;
for (const id of ['hospital', 'station', 'office', 'police', 'firestation', 'ward', 'physio', 'mess', 'parcels', 'signals', 'stores']) {
  LAYOUTS[id] = I => publicRoom(id, I);
}
LAYOUTS.fire = LAYOUTS.firestation;
