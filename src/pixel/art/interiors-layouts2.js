// interiors-layouts2.js — layouts for the places fitted out in the interiors round (src/world/fit-*.js and
// townhall.js). Their furniture comes only from the world's records (interiors-furn.js), so these layouts paint
// just floors, rugs, wall décor and room partitions. Partitions copy the numbers in src/world/fit-services.js (the
// vets) and src/world/townhall.js (keep them in sync). Merged over LAYOUTS in interiors-layouts.js.

export const LAYOUTS2 = {
  bakery(I) {
    const { hw, hd } = I; I.style.inner = '#f8f0de'; I.style.dado = '#c2593b';
    I.floor('check', '#cfc6b6'); I.floor('tile', '#d9d2c4', [-hw, -hd, hw, -2.1]); I.rug(-1.4, 1.6, 1.4, 4.6, '#c2593b', '#f3e4b0');
    return {};
  },
  cornershop(I) {
    const { hw, hd } = I; I.style.inner = '#eef0ee'; I.style.dado = '#1f3a5f';
    I.floor('tile', '#d8d8d2'); I.floor('lino', '#c9cfd2', [-hw, 2.4, hw, hd]);
    return {};
  },
  newsagent(I) {
    const { hw } = I; I.style.inner = '#f2ead8'; I.style.dado = '#7a2430';
    I.floor('wood', '#9a7a5a');
    I.wall('board', hw - 2.6, 2.2, { title: 'Today', lines: ['Papers 1.80', 'Choc   1.10'], bg: '#7a2430', h: 1.0, lift: 14 });
    I.wall('board', -3.2, 3.0, { title: 'Cards & gifts', lines: ['Birthdays', 'Get well'], bg: '#2f6f7a', h: 1.0, lift: 14 });
    return {};
  },
  chippy(I) {
    const { hw } = I; I.style.inner = '#eef4f6'; I.style.dado = '#2a6f9f';
    I.floor('check', '#d9dfe2');
    I.wall('board', -1.6, 6.0, { title: 'Frying tonight', lines: ['Cod & chips 8.90', 'Haddock     9.20', 'Chips 3.20  Peas 1.50'], bg: '#1f5f8f', accent: '#f6e3a0', h: 1.5 });
    I.wall('board', hw - 2.2, 2.6, { title: 'Specials', lines: ['Fishcake 2.40', 'Curry  1.60'], bg: '#7a2430', accent: '#f6e3a0', h: 1.5 });
    return { chair: '#1f5f8f' };
  },
  bank(I) {
    const { hw, hd } = I; I.style.inner = '#ece4d2'; I.style.dado = '#5a3b28';
    I.floor('check', '#e8e4dc'); I.floor('carpet', '#7a6a5a', [-hw, -hd, hw, -8]); I.rug(-3, -6.6, 3, hd - 0.6, '#7a2430', '#d2a656');
    I.wall('clock', 0, 0.3, {}); I.wall('picture', -6, 1.4, { col: '#d2a656' }); I.wall('picture', 7, 1.4, { col: '#2f5d46' });
    return { shop: false, doorW: 2.4 };
  },
  market(I) {
    const { hw } = I; I.style.inner = '#d9cdb5';
    I.floor('setts', '#8f8b86'); I.floor('flags', '#a8a29a', [-4.7, -12, 4.7, 7]);
    I.wall('board', 0, 6, { title: 'Covered Market', lines: ['Open 7.30 - 5', 'Mon - Sat'], bg: '#2f5d46', accent: '#f0d9a4', h: 1.4 });
    I.wall('clock', -hw + 6, 0.3, {}); I.wall('clock', hw - 6, 0.3, {});
    return { doorW: 5, shop: false };
  },
  gym(I) {
    const { hw, hd } = I; I.style.inner = '#e4e2dc'; I.style.dado = '#1d1d1f';
    I.floor('concrete', '#3a3d42'); I.floor('carpet', '#2a2c30', [-hw + 0.3, -hd + 0.3, hw - 0.3, -1.4]); I.floor('lino', '#4a3d42', [-hw + 0.3, 3.6, -3.6, 7.0]);
    I.floor('wood', '#8a6a4a', [6.8, 0.4, hw - 0.3, hd - 0.3]);
    return { doorW: 2.2, shop: false };
  },
  vet(I) {
    const { hw, hd } = I; I.style.inner = '#e8f1ec'; I.style.dado = '#2f6d4f';
    I.floor('tile', '#c8d6cf'); I.floor('lino', '#bcd2e0', [0, -hd, hw, -2]); I.floor('lino', '#d8d0c0', [-hw, -hd, 0, -2]);
    I.part(-hw, -2.1, hw, -1.9, [[-2.2, -2.1, -1.0, -1.9], [1.6, -2.1, 2.8, -1.9]], { frame: true }); I.part(-0.1, -hd, 0.1, -2.1);
    return { chair: '#3f7f8c', doorW: 1.6 };
  },
  // Town Hall (W-facing, 34 × 30): see src/world/townhall.js for the rooms
  townhall(I) {
    const { hw, hd } = I; I.style.inner = '#e6dcc6'; I.style.rim = '#d9cdb0'; I.style.dado = '#5a3b28';
    I.floor('flags', '#cfc4aa');                                                     // foyer + hall
    I.floor('carpet', '#5d6e7e', [-hw, -4, -7, hd]);                                // offices
    I.floor('carpet', '#7a2430', [-hw, -hd, -8, -4]);                               // mayor's parlour
    I.floor('darkwood', '#6b4a32', [-8, -hd, hw, -4]); I.rug(-2.2, -11.2, 9.2, -6.0, '#2f5d46', '#c9a646'); // chamber
    I.floor('wood', '#a07850', [7, 4, hw, hd]); I.rug(8.6, 8.4, 12.6, 9.8, '#c96b7c', '#f4ead2');               // register office
    I.floor('tile', '#dfe6e8', [7, -4, hw, 4]);                                      // toilets
    I.rug(-1.3, 2.6, 1.3, hd - 0.4, '#7a2430', '#c9a646');                           // red carpet to the tower door
    const fr = { frame: true };
    I.part(-7.1, -4, -6.9, hd - 0.4, [[-7.1, 9.0, -6.9, 10.6]], fr);
    I.part(-hw, -4.1, hw, -3.9, [[-12.6, -4.1, -11.2, -3.9], [-5.6, -4.1, -3.6, -3.9], [3.6, -4.1, 5.6, -3.9]], fr);
    I.part(-8.1, -hd, -7.9, -4.1);
    I.part(6.9, -3.9, 7.1, hd - 0.4, [[6.9, -2.8, 7.1, -1.6], [6.9, 1.6, 7.1, 2.8], [6.9, 9.0, 7.1, 10.6]], fr);
    I.part(7.1, -0.08, hw, 0.08); I.part(7.1, 3.9, hw, 4.1);
    I.part(13.8, -1.95, hw, -1.85); I.part(13.8, 1.85, hw, 1.95);
    return { shop: false, doorW: 3.4, gaps: [[12.0, -hd, 15.2, -hd + 0.4]] };
  },
};
