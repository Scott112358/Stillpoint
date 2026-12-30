// Interior sheets share the projection and anchor conventions of paintInterior.
// A low front lip and narrow wall caps leave the whole floor readable at a glance.
import { dwellingPlan } from '../../core/home-spots.js';
import { PPM } from './palette.js';
import { Pix, ramp, text, textW } from './buildings-kit.js';
import { floorFill, rug, wallDecor } from './interiors-kit.js';
import { dwellingPiece } from './dwelling-furniture.js';
import { shadeP } from './tiles-img.js';

const rim = '#443136', ivory = '#ffefd0', ochre = '#dcaa5b', H = 28;
const px = m => Math.round(m * PPM);
const palettes = [
  ['#8f4147', '#396763', '#946340', '#ede1bf', '#bba58a'],
  ['#275979', '#c17143', '#986a4d', '#dcd9bb', '#adbfbc'],
  ['#6f5173', '#487d72', '#90614c', '#dfc5b9', '#b9a0aa'],
  ['#2b7577', '#956337', '#ba8753', '#f1deba', '#a7c2b4'],
  ['#a95435', '#515f78', '#885237', '#ebd0b8', '#c8b2a0'],
  ['#627239', '#80505a', '#ae734a', '#d8d9bd', '#bbbe97'],
  ['#34505c', '#c38132', '#a77354', '#e5d5b3', '#98aeb6'],
  ['#be6551', '#386650', '#905641', '#ead0bc', '#c3a79c'],
];
function colours(seed) {
  const [accent, trim, wood, plaster, carpet] = palettes[(seed ^ seed >>> 11) & 7];
  return { accent, trim, wood, plaster, carpet };
}

function rect(b) {
  const x = px(b.x - b.w / 2), y = px(b.z - b.d / 2);
  return [x, y, px(b.x + b.w / 2) - x, px(b.z + b.d / 2) - y];
}
function picture(P, x, y, pal, n) {
  P.rect(x, y, 17, 13, rim); P.rect(x + 1, y + 1, 15, 11, ochre);
  P.rect(x + 2, y + 2, 13, 9, ivory);
  P.rect(x + 3, y + 3, 11, 7, n & 1 ? '#86b6be' : '#d38e69');
  P.rect(x + 4, y + 4, 2, 2, ivory);
  for (let i = 0; i < 11; i++) {
    const h = 1 + Math.round(Math.sin(i * 0.6 + n) + 1);
    P.vline(x + 3 + i, y + 10 - h, h, i < 6 ? pal.trim : '#476e68');
  }
  P.rect(x + 9, y + 7, 3, 3, ivory); P.hline(x + 8, y + 6, 5, pal.accent); P.set(x + 10, y + 9, rim);
}

function sash(P, G, x, y, pal, variant) {
  const C = ramp(pal.accent);
  P.rect(x, y, 25, 19, rim); P.rect(x + 1, y + 1, 23, 17, ivory);
  P.rect(x + 2, y + 2, 21, 15, '#81b1c0'); P.rect(x + 3, y + 3, 19, 7, '#c2dce0');
  P.vline(x + 12, y + 1, 17, ivory); P.hline(x + 1, y + 9, 23, ivory);
  G.rect(x + 5, y + 3, 15, 13, '#30271b');
  P.hline(x - 2, y, 29, '#795640');
  for (const side of [-1, 1]) {
    for (let j = 1; j < 17; j++) {
      const cw = j < 9 ? 6 - (j >> 1) : 2 + ((j - 9) >> 1);
      for (let i = 0; i < cw; i++) P.set(x + 12 + (12 - i) * side, y + j, j === 10 ? ochre : C[i % 3 + 1]);
    }
  }
  P.rect(x - 1, y + 18, 27, 2, ivory); P.hline(x - 1, y + 20, 27, pal.wood);
  const a = x + (variant ? 7 : 17);
  P.rect(a - 2, y + 15, 5, 4, '#aa593f'); P.hline(a - 3, y + 15, 7, ochre);
  P.vline(a, y + 9, 6, '#345946'); P.hline(a - 3, y + 11, 4, '#579650');
  P.hline(a + 1, y + 13, 3, '#447549'); P.rect(a - 1, y + 8, 3, 3, '#da7951'); P.set(a, y + 9, ivory);
}

function northWall(P, G, u, plan, pal, windows) {
  const x0 = px(u.x0), x1 = px(u.x1), z = px(u.z0), W = x1 - x0;
  function aperture(x,variant){
    sash(P,G,x-12,z+5,pal,variant);
    windows.push({x:x/PPM,z:u.z0,w:15/PPM,unit:u});
  }
  const plaster = ramp(pal.plaster), trim = ramp(pal.trim);
  P.rect(x0, z, W, H, plaster[2]); P.rect(x0, z + 19, W, 9, trim[1]);
  for (let x = x0 + 4; x < x1; x += 5) {
    P.vline(x, z + 20, 7, trim[2]);
    for (let j = 0; j < 2; j++) {
      P.set(x, z + 6 + j * 8, plaster[1]); P.set(x + 1, z + 7 + j * 8, plaster[3]);
    }
  }
  P.hline(x0, z + 19, W, trim[3]); P.hline(x0, z + H - 2, W, pal.wood); P.hline(x0, z + H - 1, W, rim);
  P.rect(x0, z, W, 3, '#d2bf9d'); P.hline(x0, z, W, rim); P.hline(x0, z + 3, W, rim);
  if(u.loft){
    // The pitched end wall has a clear central landing. Keep the window
    // above the pillows and the picture clear of the shower and wardrobe.
    const at=x=>plan.mirror?x1-x:x0+x;
    aperture(at(26),true);
    wallDecor(P,G,'clock',at(96),z+12,10,10,{});
    picture(P,at(149)-8,z+6,pal,plan.seed);
    for(const x of [x0+85,x1-85]){
      P.rect(x-2,z+3,4,H-3,rim);P.rect(x-1,z+4,2,H-4,pal.wood);
      P.set(x,z+6,ochre);
    }
    return;
  }
  const door = px(plan.spots[0].x);
  const n = Math.max(2, Math.floor(W / 40));
  for (let i = 0; i < n; i++) {
    const x = x0 + Math.round((i + 0.5) * W / n);
    if (plan.north && Math.abs(door - x) < 25) continue;
    const v = (plan.seed + i) % 5;
    if (v === 0) wallDecor(P, G, 'clock', x, z + 12, 10, 10, {});
    else if (v === 1 || v === 3) picture(P, x - 8, z + 6, pal, i);
    else aperture(x,v===2);
  }
  if (plan.north) {
    P.rect(door - 9, z + 4, 18, H - 4, rim); P.rect(door - 7, z + 5, 14, H - 5, trim[2]);
    P.rect(door - 5, z + 7, 10, 6, '#deb989'); G.rect(door - 5, z + 7, 10, 6, '#62471c');
    P.vline(door, z + 7, 6, trim[1]); P.rect(door - 5, z + 15, 10, 10, trim[1]);
    P.rect(door - 4, z + 16, 8, 8, trim[2]); P.rect(door + 4, z + 18, 2, 2, ochre);
  }
}

function surfaces(F, P, G, FR, u, plan, pal, windows) {
  const x0 = px(u.x0), x1 = px(u.x1), z0 = px(u.z0), z1 = px(u.z1), W = x1 - x0;
  const paintFloor = (r, k, col) => floorFill(F, ...r, k, col);
  paintFloor([x0, z0, W, z1 - z0], plan.seed % 4 ? 'wood' : 'darkwood', pal.wood);
  for (const f of plan.floors) {
    if (f.kind === 'kitchen') paintFloor(rect(f), plan.seed % 3 ? 'lino' : 'check', '#dfcba2');
    else paintFloor(rect(f), f.kind, f.kind === 'tile' ? '#abd0cb' : pal.carpet);
  }
  for (const r of plan.rugs) {
    const [x, y, w, h] = rect(r);
    const accent = ['study','bath','bedside','runner'].includes(r.kind) ? pal.trim : pal.accent;
    rug(F, x, y, w, h, accent, plan.seed & 4 ? '#e3bc79' : '#f4ddba');
    if (r.kind === 'mat') {
      const num = (u.name || '').match(/\d+B?/)?.[0];
      if (num && textW(num) < w - 3) text(F, x + Math.round((w - textW(num)) / 2), y + 2, num, ivory);
    }
  }
  if(u.attic||u.extended){
    const x=px(plan.hall)-7;
    for(let i=0;i<8;i++){
      F.rect(x,z0+16+i*4,14,4,rim);
      F.rect(x+1,z0+16+i*4,12,2,i%2?ochre:ivory);
    }
  }
  northWall(P, G, u, plan, pal, windows);
  const wall = (x, y, w, h) => {
    const horizontal = w > h;
    P.rect(x, y + H, w, h + (horizontal ? 5 : 0), rim);
    P.rect(x + 1, y + H + 1, Math.max(1, w - 2), Math.max(1, h - 2), ivory);
    if (horizontal) P.rect(x + 1, y + H + h, w - 2, 4, pal.plaster);
    F.frect(x + 2, y + 2, w, h, (a, b) => shadeP(F.get(a, b), -0.24));
  };
  for (const b of plan.walls) wall(...rect(b));
  for (const x of [x0, x1 - 3]) wall(x, z0 - H, 3, z1 - z0 + H);
  const door = px(plan.spots[0].x);
  if (z1 === F.h || u.loft) {
    FR.rect(x0, 4, W, 10, rim); FR.rect(x0 + 1, 5, W - 2, 3, ivory); FR.rect(x0 + 1, 9, W - 2, 4, pal.trim);
    if (!plan.north) FR.rect(door - 8, 3, 16, 11, 0);
  } else {
    wall(x0, z1 - 3, W, 3);
    if (!plan.north) P.rect(door - 8, z1 + H - 3, 16, 8, 0);
  }
  if(u.loft) {
    // Cut ends of the rafters and the descending stair treads in the opening.
    const oak=ramp(pal.wood);
    for(const x of [x0-4,x1-2]){
      P.rect(x,z0,6,z1-z0+H,rim);
      P.rect(x+1,z0+1,4,z1-z0+H-2,oak[1]);
      P.vline(x+1,z0+1,z1-z0+H-2,oak[3]);
      for(let y=z0+6;y<z1+H;y+=37){
        P.rect(x-1,y,8,6,rim);P.rect(x,y+1,6,4,oak[2]);P.hline(x,y+1,6,ochre);
      }
    }
    for(let i=0;i<3;i++){
      FR.rect(door-8,5+i*3,16,3,rim);
      FR.hline(door-7,5+i*3,14,oak[3-i]);
      FR.hline(door-7,6+i*3,14,oak[2-i]);
    }
  }
}

export function paintDwelling(spec, units) {
  const w = px(spec.w), h = px(spec.d);
  const F = new Pix(w, h), P = new Pix(w, h + H), G = new Pix(w, h + H), FR = new Pix(w, 14);
  const furniture = [], doors = [], windows=[], parts=[];
  for (const u of units) {
    const plan = dwellingPlan(u), pal = colours(u.loft ? {market:0,library:5,supermarket:1}[u.loft] : plan.seed);
    surfaces(F, P, G, FR, u, plan, pal, windows);
    for(const b of plan.walls)parts.push({r:[b.x-b.w/2,b.z-b.d/2,b.x+b.w/2,b.z+b.d/2],gaps:[]});
    doors.push({ x: plan.spots[0].x, z: plan.north ? u.z0 : u.z1 });
    function add(b) {
      const s = dwellingPiece(b, plan, pal);
      const [x, y, width, depth] = rect(b);
      const dz = b.d, kind = b.kind === 'toilet' ? 'seat-toilet' : b.kind === 'shower' ? 'shower' : b.kind;
      if (kind !== 'screen') F.frect(x + 2, y + 2, width + 1, depth + 1, (a, v) => shadeP(F.get(a, v), -0.25));
      furniture.push({ canvas: s.P.toCanvas(), glow: s.G?.toCanvas() || null, w: s.w, h: s.h, ax: s.ax, ay: s.ay,
        x: b.x, z: b.z + dz / 2, dz, kind });
    }
    for (const b of plan.pieces) {
      add(b);
      if (b.kind === 'shower') add({ ...b, kind: 'screen' });
    }
  }
  return {
    lightPlan:{windows,parts},
    floor: { canvas: F.toCanvas(), w, h },
    walls: { canvas: P.toCanvas(), glow: G.any() ? G.toCanvas() : null, w, h: h + H, oy: H },
    front: { canvas: FR.toCanvas(), w, h: 14, ay: 14, z: units[0]?.loft ? units[0].z1 : spec.d },
    furniture: furniture.sort((a, b) => a.z - b.z), door: doors[0], doors, unmatched: [],
  };
}
