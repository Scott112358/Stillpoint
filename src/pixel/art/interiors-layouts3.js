// interiors-layouts3.js — layouts for the shops round's places (src/world/fit-supermarket.js, fit-clothes*.js). Their
// furniture comes only from the world's records (interiors-furn.js), so these paint floors, rugs and the back-wall
// boards. Merged over LAYOUTS in interiors-layouts.js.

function arcade(I) {
  I.style.inner='#fff1d7';I.style.dado='#385851';
  I.floor('wood','#ba895a');
  I.rug(-2.3,.2,2.3,5.6,'#305851','#d1a863');
  I.wall('board',0,4.5,{title:'Market Arcade',lines:['Merrowby'],bg:'#305851',accent:'#e4bf6b',h:1.5,lift:3});
  I.wall('picture',-3.6,1.45,{col:'#ac433c'});
  I.wall('picture',3.6,1.45,{col:'#4798a1'});
  return {doorW:2.4};
}
export const LAYOUTS3 = {
  arcade1:arcade,arcade2:arcade,
  supermarket(I) {
    const { hw, hd } = I; I.style.inner = '#f2f2ec'; I.style.dado = '#2f6d4f';
    I.floor('tile', '#dcdcd4'); I.floor('lino', '#cfd6d2', [-hw, 2.6, hw, hd]); I.floor('check', '#d9d2c4', [8, -hd, hw, -5]);
    I.wall('board', -13.4, 3.4, { title: 'Dairy', lines: ['Milk 1.10'], bg: '#2a7f86', h: 0.9, lift: 22 });
    I.wall('board', -8.8, 3.4, { title: 'Butcher', lines: ['Local lamb'], bg: '#a8323a', h: 0.9, lift: 22 });
    I.wall('board', -4.2, 3.4, { title: 'Ready meals', lines: ['3 for 6.00'], bg: '#2f6d4f', h: 0.9, lift: 22 });
    I.wall('board', 0.4, 3.4, { title: 'Drinks', lines: ['Meal deal 3.50'], bg: '#1f3a5f', h: 0.9, lift: 22 });
    I.wall('board', 12.0, 5.0, { title: 'In-store bakery', lines: ['Baked from 6am'], bg: '#c2593b', accent: '#fff3dc', h: 0.9, lift: 22 });
    return { doorW: 3.0 };
  },
  boutique(I) {
    const { hw, hd } = I; I.style.inner = '#f6efe4'; I.style.dado = '#2f5d6a';
    I.floor('wood', '#c8a77c'); I.rug(-1.6, 3.6, 1.6, hd - 0.6, '#2f5d6a', '#e8dcc4'); I.rug(-6.6, -4.9, -3.4, -3.4, '#c9a46a', '#f6efe4');
    I.wall('board', -3.0, 2.6, { title: 'New in', lines: ['Autumn wool'], bg: '#2f5d6a', accent: '#f3ede2', h: 0.9, lift: 18 });
    I.wall('picture', 3.6, 1.4, { col: '#c97a9a' }); void hw;
    return {};
  },
  outfitters(I) {
    I.style.inner = '#efe6d4'; I.style.dado = '#2f4a3a';
    I.floor('darkwood', '#7a5a3e'); I.rug(-1.6, 3.0, 1.6, I.hd - 0.6, '#2f4a3a', '#d8c9a6');
    return {};
  },
  hospiceshop(I) {
    const { hd } = I; I.style.inner = '#f2ead8'; I.style.dado = '#6e4a6a';
    I.floor('wood', '#9c8a74'); I.rug(-1.2, hd - 2.6, 1.2, hd - 0.4, '#6e4a6a', '#efe3cc');
    I.wall('board', -3.4, 3.0, { title: 'Hospice Shop', lines: ['Every penny helps'], bg: '#6e4a6a', accent: '#f3ede2', h: 1.0, lift: 18 });
    I.wall('board', 3.2, 2.4, { title: 'Donations', lines: ['At the counter'], bg: '#2f5d46', h: 0.9, lift: 18 });
    return { doorW: 1.6 };
  },
  lifeboatshop(I) {
    const { hd } = I; I.style.inner = '#eef0ee'; I.style.dado = '#1f3a5f';
    I.floor('wood', '#8f8a80'); I.rug(-1.2, hd - 2.6, 1.2, hd - 0.4, '#1f3a5f', '#f2c230');
    I.wall('board', -3.2, 3.2, { title: 'Lifeboat Shop', lines: ['Volunteers save lives'], bg: '#1f3a5f', accent: '#f2c230', h: 1.0, lift: 18 });
    I.wall('board', 3.2, 2.4, { title: 'Bags welcome', lines: ['Ask at the till'], bg: '#c2593b', h: 0.9, lift: 18 });
    return { doorW: 1.6 };
  },
};
