// interiors-home.js — home interiors. 'home' is Flat 3, Alma Terrace, laid out from src/world/houseplan.js
// (HS) and housefurn.js so the bed, sofa, TV, kitchen, table and bowl sit on the world's homeSpots;
// opts.floor 0 = ground floor (living room, hall + stairs, kitchen), 1 = upstairs (bedroom, landing, bathroom).
// The neighbours either side are drawn as solid roof so only Flat 3 opens up. Other homes ('nell_home',
// 'residence', 'terrace', 'house') get a Smallville-style one-floor plan: living room, kitchen, bedroom, bathroom.

import { HS, homePartitions } from '../../world/houseplan.js';
import { PPM } from './palette.js';

// One continuous runner on both floors, with a shaded riser and a brass
// nosing on each tread. Only the near end of the flight is open downstairs.
export function paintStairs(P, I, up) {
  const [x0,z0,x1,z1] = I.TR(HS.HX+.08,HS.SZ1,HS.X1-HS.T,HS.SZ0).map(v=>Math.round(v*PPM));
  const count=12, width=x1-x0;
  for (let i=0;i<count;i++) {
    const y=z0+Math.round(i*(z1-z0)/count), h=z0+Math.round((i+1)*(z1-z0)/count)-y;
    const shade=up ? i : count-1-i;
    P.rect(x0,y,width,h,'#57312b');
    P.rect(x0,y,width,h-2,shade>8?'#986440':'#ca9457');
    P.rect(x0+4,y,width-8,h-1,shade>8?'#722935':'#a7423b');
    for (const x of [x0+4,x1-5]) P.vline(x,y,h-1,'#ecb967');
    P.hline(x0+1,y+h-2,width-2,shade>8?'#9d6744':'#ffd589');
  }
  const centre=Math.floor((x0+x1)/2), y=up?z0+10:z1-11;
  for(let j=0;j<4;j++)for(const side of [-1,1])
    P.vline(centre+side*j,y+(up?-j:j),2,'#fff5d5');
}

function flat3(I, opts) {
  const { X0, X1, ZF, ZB, HX, SZ1, LZ, BZ, LX, T, DX0, DX1 } = HS; const xi0 = X0 + T, xi1 = X1 - T, zb = ZB + T;
  const up = (opts.floor || 0) === 1; I.style.inner = up ? '#d9c3c9' : '#e7d3ad'; I.style.rim = '#e6dccb';
  const solid = [[HS.NX0, -7, X0, ZF], [X1, -7, HS.NX1, ZF]];
  I.floor('carpet', '#5b9a4c', [X0, -7, X1, ZB]); // back garden
  I.part(X0, ZB, X1, ZB + T);
  for (const {rect,gap} of homePartitions(up)) I.part(...rect,gap?[gap]:[],{frame:true});
  if (!up) {
    I.floor('lino', '#efe4c4', [X0, ZB, X1, LZ]); I.floor('wood', '#a07850', [X0, LZ, HX, ZF]); I.floor('check', '#eadfc8', [HX, SZ1, X1, ZF]);
    I.part(HX, SZ1-.08, xi1, SZ1+.02);
    I.rug(-2.3, 2.9, 0.35, 5.4, '#7a2430', '#c98a4a'); I.rug(2.2, 5.95, 3.0, 6.6, '#8a6a4a', '#d2a656');
    I.box('fire', xi0, 3.0, -2.3, 4.6); I.box('tv', xi0, 4.85, -2.75, 6.45);
    I.box('sofa', 0.55, 3.0, 1.8, 5.2, { col: '#b5583a', cush: '#c96a48', dir: 'left', cushion: '#e9c98f' });
    I.at('armchair', -1.55, 5.95, 0.9, 0.9, { col: '#2f6d6a', rot: 2.25 }); I.box('table', -1.15, 3.8, -0.15, 4.4, { col: '#7a5236', h: 0.44, deco: 'tea' });
    I.at('lamp', -2.75, 2.0, 0.35, 0.35); I.box('books', 0.45, LZ + 0.06, 1.75, LZ + 0.4, { col: '#6b4a32', h: 2.0 }); I.at('plant', 1.25, 6.35, 0.5, 0.5);
    I.box('counter', xi0, zb, 1.35, zb + 0.6, { col: '#e9e2d0', top: '#8a6a4a', h: 0.93, deco: ['sink', 'hob', 'kettle'] });
    I.box('fridge', xi0, -4.1, -2.6, -3.45, { col: '#ece6d6', h: 1.8 }); I.box('counter', xi0, -3.4, -2.65, -2.0, { col: '#e9e2d0', top: '#8a6a4a', h: 0.93 });
    I.box('wardrobe', 2.6, -2.6, xi1, -1.0, { col: '#d8c9a6', h: 2.1 });
    I.box('table', -0.15, -2.1, 0.95, -1.3, { col: '#c9a06a', deco: 'tea' }); I.seat(0.4, -2.65, 0, { col: '#2f6d6a' }); I.seat(0.4, -0.75, Math.PI, { col: '#2f6d6a' });
    I.rug(1.7, -4.6, 2.45, -4.15, '#3f7f8c', '#9fd3e0');
  } else {
    I.floor('carpet', '#b9a48a', [X0, BZ, X1, ZF]); I.floor('check', '#cfe6df', [X0, ZB, X1, BZ]);
    I.floor('wood','#a07850',[LX,BZ,xi1,SZ1]); I.rug(0.9, BZ + 0.3, xi1 - 0.1, SZ1 - 0.2, '#7a2430', '#d2a656');
    I.box('bed', xi0, 1.4, -1.15, 3.0, { blanket: '#3f7f8c' });
    for (const z of [1.05, 3.35]) I.box('cabinet', xi0, z - 0.22, -2.75, z + 0.22, { col: '#7a5236', h: 0.55 });
    I.box('wardrobe', 2.6, 4.3, xi1, 6.3, { col: '#7a5a3a', h: 2.15 }); I.box('cabinet', -2.5, BZ + 0.06, -1.2, BZ + 0.5, { col: '#8a6a4a', h: 0.85 });
    I.rug(-1.1, 1.5, 0.3, 2.9, '#c2593b', '#e9c98f'); I.at('plant', -2.9, 6.35, 0.5, 0.5);
    I.box('bath', -3.2, -4.72, -1.45, -3.97); I.at('toilet', 0.2, -4.3, 0.45, 0.6); I.box('basin', 1.1, zb, 1.6, zb + 0.42); I.rug(-2.9, -3.85, -1.9, -3.35, '#8fa58a', '#d6e3cf');
  }
  const [x,z] = I.T((DX0+DX1)/2,ZF);
  return { solid, shop:false, door:{x,z}, doorW:DX1-DX0, backWall:false, stairs:true, closedFront:up };
}

// Smallville-style one-floor home filling the footprint: living (front left), bathroom (front right),
// kitchen (back left), bedroom (back right).
function cottage(I) {
  const { hw, hd } = I; I.style.inner = '#efe3cc'; I.style.rim = '#e6dccb';
  const mx = -hw * 0.1, mz = -hd * 0.15;
  I.floor('wood', '#a07850', [-hw, mz, mx, hd]); I.floor('check', '#cfe6df', [mx, mz + 1.5, hw, hd]); I.floor('lino', '#efe4c4', [-hw, -hd, mx, mz]); I.floor('carpet', '#c9a6b0', [mx, -hd, hw, mz + 1.5]);
  I.part(-hw, mz - 0.1, mx, mz + 0.1, [[mx - 2, mz - 0.1, mx - 1, mz + 0.1]]); I.part(mx - 0.1, -hd, mx + 0.1, hd, [[mx - 0.1, mz - 1.4, mx + 0.1, mz - 0.4], [mx - 0.1, hd - 2.4, mx + 0.1, hd - 1.4]]); I.part(mx, mz + 1.4, hw, mz + 1.6, [[hw - 2, mz + 1.4, hw - 1, mz + 1.6]]);
  // living room
  I.rug(-hw + 1, mz + 1.5, mx - 1, hd - 1.2, '#7a2430', '#c98a4a'); I.box('sofa', -hw + 1.2, hd - 2.2, -hw + 3.6, hd - 1.3, { col: '#b5583a', dir: 'up' });
  I.box('tv', -hw + 1.4, mz + 0.3, -hw + 3.0, mz + 0.8); I.box('table', -hw + 1.8, mz + 2.4, -hw + 3.2, mz + 3.1, { col: '#7a5236', h: 0.44, deco: 'tea' }); I.at('plant', mx - 0.7, hd - 0.8, 0.5, 0.5); I.box('books', mx - 1.6, mz + 0.2, mx - 0.3, mz + 0.55, { col: '#6b4a32' });
  // kitchen
  I.box('counter', -hw + 0.3, -hd + 0.3, mx - 0.5, -hd + 0.9, { col: '#e9e2d0', top: '#8a6a4a', h: 0.93, deco: ['sink', 'hob', 'kettle'] }); I.box('fridge', mx - 1.3, -hd + 0.3, mx - 0.4, -hd + 0.95, { col: '#ece6d6', h: 1.8 });
  const tx = (-hw + mx) / 2, tz = (-hd + mz) / 2 + 0.4; I.box('table', tx - 0.6, tz - 0.4, tx + 0.6, tz + 0.4, { col: '#c9a06a' }); I.seat(tx, tz - 0.75, 0, { col: '#2f6d6a' }); I.seat(tx, tz + 0.75, Math.PI, { col: '#2f6d6a' });
  // bedroom
  I.box('bed', mx + 0.6, -hd + 0.4, mx + 2.4, -hd + 2.6, { blanket: '#8fa58a' }); I.box('wardrobe', hw - 1.6, -hd + 0.3, hw - 0.3, -hd + 0.9, { col: '#7a5a3a', h: 2.1 }); I.box('cabinet', mx + 2.6, -hd + 0.3, mx + 3.1, -hd + 0.8, { col: '#7a5236', h: 0.55 }); I.rug(mx + 2.6, -hd + 1.4, hw - 0.6, mz, '#c2593b', '#e9c98f');
  // bathroom
  I.box('bath', hw - 2.1, hd - 1.0, hw - 0.3, hd - 0.3); I.at('toilet', mx + 0.7, mz + 2.3, 0.45, 0.6); I.box('basin', mx + 1.4, mz + 1.7, mx + 1.9, mz + 2.1);
  I.wall('window', -hw / 2, 1.6, {}); I.wall('window', hw / 2, 1.6, {}); I.wall('picture', 0, 0.8, { col: '#8fa58a' });
  return { shop: false, doorW: 1.0 };
}

export const HOME_LAYOUTS = { home: flat3, nell_home: cottage, residence: cottage, terrace: cottage, house: cottage };
