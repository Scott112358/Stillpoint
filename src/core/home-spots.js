import { furnishLoft } from './loft-plan.js';
// A single measured plan drives both the cutaway and the occupants. Coordinates in this
// module are metres from the whole building's NW corner, even when it holds several flats.
const pi = Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function addressSeed(id) {
  let n = 0;
  for (const ch of String(id)) n = (Math.imul(31, n) + ch.charCodeAt(0)) >>> 0;
  return n;
}

// Draw a plan from the back wall towards the front door. Mirror alternate addresses,
// then turn it into building coordinates once, including the direction of every seat.
export function dwellingPlan(u) {
  const seed = addressSeed(u.id ?? u.name), mirror = u.loft ? u.loft==='library' : !!(seed & 1), north = u.facing === 'n';
  const w = Math.max(5.3, u.x1 - u.x0), d = Math.max(10, u.z1 - u.z0);
  const sx = (u.x1 - u.x0) / w, sz = (u.z1 - u.z0) / d;
  const X = x => mirror ? u.x1 - x * sx : u.x0 + x * sx;
  const Z = z => north ? u.z1 - z * sz : u.z0 + z * sz;
  const point = (x, z) => ({ x: X(x), z: Z(z) });
  const box = (x, z, width, depth) => ({
    x: X(x), z: Z(z), w: width * sx, d: depth * sz,
  });
  const spots = [], pieces = [], floors = [], walls = [], rugs = [];
  const place = (kind, x, z, width, depth, variant = 0) => pieces.push({ kind, ...box(x, z, width, depth), variant });
  const floor = (kind, x0, z0, x1, z1) => floors.push({ kind, ...box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0) });
  const rug = (kind, x, z, width, depth) => rugs.push({ kind, ...box(x, z, width, depth) });
  const wall = (x0, z0, x1, z1) => walls.push(box((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) || 0.17, Math.abs(z1 - z0) || 0.17));
  const yaw = a => Math.atan2((mirror ? -1 : 1) * Math.sin(a), (north ? -1 : 1) * Math.cos(a));
  const count = clamp(Math.round(u.beds || 1), 1, 5);
  const c = w / 2, hall = X(c), left = c - 0.55, right = c + 0.55, span = left - 0.2;
  const rear = Math.max(d * 0.37, Math.min(4.7, count * 0.9 + 0.3)), lounge = rear + (d - rear) * 0.465;
  const dining = (rear + lounge) / 2, den = (lounge + d - 0.98) / 2;
  function spot(kind, x, z, a = 0, pose = 'idle', via = []) {
    spots.push({ kind, ...point(x, z), yaw: yaw(a), pose, via: via.map(([a, b]) => point(a, b)) });
  }
  const dx = clamp((mirror ? u.x1 - u.doorX : u.doorX - u.x0) / sx, 0.46, w - 0.46);
  spot('door', dx, d - 0.44, pi);
  rug('mat', dx, d - 0.48, Math.min(1.13, dx * 1.5, (w - dx) * 1.5), 0.54);
  rug('runner', c, d * 0.47, 0.8, d * 0.86);
  if(u.attic){
    // Three sleeping bays and a landing opening onto the existing hall.
    for(const side of [0,1]){
      const start=side ? right : 0, end=side ? w : left;
      floor('carpet',start,0,end,d);
      for(let i=0;i<2;i++){
        const z=d*(.23+.45*i), x=side ? w-1.6 : 1.6;
        if(i && side){
          place('books',x,z,2,.6);
          place('reading',x-2,z,1.05,1);
        }else{
          place('bed',x,z,2.15,1.15,i+2*side);
          spot('bed',x,z,-pi/2,'lie');
          spot('bedside',x+(side?-1.55:1.55),z,side?pi/2:-pi/2);
          place('wardrobe',x,z-1.4,1.65,.65);
          rug('bedside',x,z+1.05,2,.65);
        }
      }
      wall(start,d*.45,end,d*.45);
    }
    return {seed,mirror,north,hall,spots,pieces,floors,rugs,walls};
  }
  if(u.loft) {
    furnishLoft(u.loft,{place,spot,rug,wall,floor,mirror});
    return { seed, mirror, north, hall, spots, pieces, floors, rugs, walls };
  }

  // Sleeping wing. Horizontal beds match the two lying sprites. An aisle opens
  // at the foot of every bed. Wider homes have a wardrobe and an airing cupboard.
  floor('carpet', 0, 0, left, rear);
  wall(0, rear, left, rear);
  const pitch = Math.min(1.83, (rear - 0.4) / count), bedX = Math.min(1.43, span / 2 + 0.16);
  const bw = Math.min(2.15, span - 0.1), bd = Math.min(1.17, pitch - 0.12);
  if (span > 5.7) {
    // In a broad terrace, turn the beds into two banks along the outer walls.
    // Both open on to the central passage, which continues to the hall.
    const bays = Math.max(Math.ceil(count / 2), Math.floor(span / 2.65)), bay = span / bays;
    for (let i = 0; i < Math.max(count, bays * 2); i++) {
      const col = i % bays, row = Math.floor(i / bays);
      const x = 0.16 + bay * (col + 0.5), z = row === 0 ? 0.92 : rear - 0.92;
      if (i < count) {
        place('bed', x, z, Math.min(bay - 0.18, 2.08), 1.07, i);
        spot('bed', x, z, -pi / 2, 'lie', [[x, rear / 2]]);
        spot('bedside', x + (row ? .4 : -.4), rear / 2, row ? 0 : pi);
      } else {
        place(['wardrobe','books','cabinet'][i % 3], x, z, 1.57, 0.6);
        if (bay > 2.58) place(i % 2 ? 'lamp' : 'plant', x + 1.06, z, 0.4, 0.4);
      }
      if (col && bay > 2.75) wall(x - bay / 2, row ? rear : 0, x - bay / 2, row ? rear - 1.4 : 1.4);
    }
    rug('bedside', left / 2, rear / 2, left - 0.9, 0.75);
  } else {
    for (let i = 0; i < count; i++) {
      const z = 0.24 + pitch * (i + 0.5);
      place('bed', bedX, z, bw, bd, i);
      spot('bed', bedX, z, -pi / 2, 'lie');
      spot('bedside', Math.min(c,bedX + bw / 2 + .39), z, -pi / 2);
      if (i > 0 && i % 2 === 0 && pitch >= 1.35) wall(0, z - pitch / 2, bedX + bw / 2, z - pitch / 2);
    }
    const spare = rear - count * pitch - 0.24;
    if (spare > 0.88) {
      place('wardrobe', 0.94, rear - 0.42, 1.35, 0.54);
      if (left > 2.32) place('lamp', 1.99, rear - 0.43, 0.35, 0.35);
    }
    if (span > 3.6) {
      rug('bedside', (bedX + bw / 2 + left) / 2, rear / 2, Math.min(2.45, span - 2.7), rear - 0.9);
      if (span > 4.6 && pitch > 1.25) {
        place('books', left - 1.1, 0.41, 1.7, 0.36);
        place('plant', left - 0.52, rear - 0.34, 0.44, 0.37);
      }
    }
  }
  // Bathroom entrance opens into a transverse aisle rather than directly onto a fixture.
  const bathEnd = Math.min(w - 0.19, right + 4.15), bathW = bathEnd - right;
  const washX = right + 0.65, toiletX = bathEnd - 0.4, basinX = right + 0.62;
  const aisle = Math.min(2.1, rear / 2);
  floor('tile', right, 0, bathEnd, rear);
  wall(right, 0, right, aisle - 0.52); wall(right, aisle + 0.52, right, rear);
  wall(right, rear, bathEnd, rear);
  place('shower', washX, 0.83, 1.03, 1.15);
  spot('wash', washX, 0.83, pi, 'idle', [[washX, aisle]]);
  place('toilet', toiletX, 0.69, 0.45, 0.61);
  spot('toilet', toiletX, 0.69, 0, 'sit', [[toiletX, aisle]]);
  place('basin', basinX, rear - 0.42, 0.6, 0.45);
  spot('basin', basinX, rear - 1, 0, 'idle', [[basinX, aisle]]);
  rug('bath', basinX, rear - 1.06, 0.82, 0.48);
  if (bathW > 2.4) place('laundry', bathEnd - 0.55, rear - 0.58, 0.76, 0.79);
  if (w - bathEnd > 1.2) {
    wall(bathEnd, 0, bathEnd, rear - 1);
    const x = (w + bathEnd) / 2;
    const shelves = Math.ceil((w - bathEnd) / 2.25), step = (w - bathEnd) / shelves;
    for (let i = 0; i < shelves; i++) {
      const at = bathEnd + step * (i + 0.5);
      place(i % 2 ? 'books' : 'wardrobe', at, 0.66, step - 0.37, 0.76);
      place(i % 2 ? 'cabinet' : 'books', at, rear - 0.46, step - 0.42, 0.36);
    }
    rug('bedside', x, rear / 2, w - bathEnd - 0.7, rear - 2.5);
  }

  // Hob, draining board and a small pantry opposite the dining nook.
  floor('kitchen', right, rear + 0.08, w, lounge);
  const cookerX = right + 0.53;
  place('cooker', cookerX, rear + 0.59, 0.84, 0.76);
  spot('cook', cookerX, rear + 1.41, pi);
  const counterW = Math.min(2.7, span - 1.01);
  place('worktop', right + 1 + counterW / 2, rear + 0.59, counterW, 0.76);
  const sinkX=right+1+(mirror ? counterW-Math.min(0.56,counterW/2) : Math.min(0.56,counterW/2));
  spot('sink',sinkX,rear+1.36,pi);
  if (span > 2.8) place('fridge', w - 0.61, lounge - 0.62, 0.74, 0.77);
  if (span > 4.8) {
    place('pantry', w - 0.99, rear + 0.49, 1.36, 0.52);
    place('island', right + 1.87, lounge - 0.86, 2.26, 0.94);
  }
  const chairs = u.extended ? 3 : span < 2.5 ? count : Math.ceil(count / 2);
  const tableD = Math.min(lounge - rear - 0.95, Math.max(1.08, chairs * 0.79));
  const tx = span < 2.5 ? 0.8 : left / 2;
  const tw = Math.min(1.36, span * 0.45);
  rug('dining', tx + (span < 2.5 ? 0.22 : 0), dining, Math.min(span - 0.1, tw + 1.6), tableD + 0.45);
  place('table', tx, dining, tw, tableD);
  if (span > 5.7) {
    if (span >= 6.1) place('pantry', 0.82, rear + 0.53, 1.19, 0.6);
    place('plant', 0.56, lounge - 0.46, 0.45, 0.45);
    if (span > 8) {
      place('sideboard', left - 1.32, rear + 0.26, 2.1, 0.29);
      place('lamp', left - 2.72, rear + 0.24, 0.3, 0.3);
    }
  }
  if (span > 6.5) {
    if (span > 7) place('sideboard', w - 2.83, rear + 0.56, Math.min(1.72, 2 * (span - 6.5) + 0.18), 0.65);
    if (span > 9.5) place('pantry', right + 5, rear + 0.53, 1.59, 0.65);
  }
  for (const sign of [1, -1]) {
    const x = tx + sign * (tw / 2 + 0.36);
    if (x < 0.54) continue;
    for (let j = 0; j < chairs; j++) {
      const z = dining + tableD * ((j + 0.5) / chairs - 0.5);
      place('chair', x, z, 0.5, 0.5, sign);
      const edge = Math.max(0.29, x - 0.55);
      spot('table', x, z, -sign * pi / 2, 'sit', sign > 0 ? [] : [[edge, z], [edge, lounge - 0.15]]);
    }
  }

  // Sitting room and study, with a clear hall running across the front to the door.
  const usable = d - lounge - 1.02;
  const seats = Math.min(3, Math.max(1, Math.floor(usable / 0.78)));
  const length = Math.min(2.75, usable - 0.15);
  place('sofa', 0.72, den, 0.92, length);
  for (let i = 0; i < seats; i++) {
    const z = den + length * ((i + 0.5) / seats - 0.5);
    spot('chair', 0.82, z, pi / 2, 'sit', [[1.57, z], [1.57, den + 0.25]]);
  }
  rug('living', (1 + left) / 2, den, left - 1, Math.max(1.05, usable - 0.2));
  if (span > 2.9 && usable > 2.6) place('fire', left - 0.8, lounge + 0.49, 1.38, 0.51);
  if (usable > 4.2) place('plant', 0.61, lounge + 0.4, 0.45, 0.45);
  const deskX = Math.min(w - 0.94, right + Math.max(0.92, span / 2));
  place('desk', deskX, lounge + 0.49, 1.42, 0.61);
  place('chair', deskX, lounge + 1.24, 0.5, 0.5, 0);
  spot('desk', deskX, lounge + 1.24, pi, 'sit');
  if (usable > 2.3) place('books', w - 1.02, d - 1.46, 1.45, 0.37);
  if (span > 3.7) {
    place('lamp', deskX + 1, lounge + 0.42, 0.33, 0.33);
    if (usable > 2.6) place('plant', right + 0.46, d - 1.52, 0.45, 0.45);
    rug('study', deskX, den + 0.21, Math.min(2.5, span - 1.1), Math.max(1.08, usable - 1.33));
  }
  if (span > 5.7) {
    place('tv', 3.49, lounge + 0.46, 1.56, 0.48);
    place('books', right + 0.97, lounge + 0.37, 1.52, 0.36);
    place('reading', w - 0.95, lounge + 0.77, 1.02, 0.94);
    if (span > 9.4) {
      place('piano', 6.39, lounge + 0.51, 1.63, 0.61);
      place('plant', 7.63, lounge + 0.45, 0.45, 0.45);
      place('desk', right + 2.97, lounge + 0.45, 1.48, 0.58);
      place('sideboard', w - 2.94, lounge + 0.45, 1.44, 0.58);
    }
  }
  return { seed, mirror, north, hall, spots, pieces, floors, rugs, walls };
}

export function homeSpots(unit) { return dwellingPlan(unit).spots; }

// Intermediate points are stored from the furniture towards the hall. The door has
// its own transverse aisle, so residents can also walk in from an off-centre entrance.
export function homeRoute(unit, from, to) {
  const hall = (unit.x0 + unit.x1) / 2;
  const exit = p => {
    const via = p.via || [];
    return [...via, { x: hall, z: (via.at(-1) || p).z }];
  };
  const path = [...exit(from), ...exit(to).reverse(), { x: to.x, z: to.z }];
  let prev = from;
  return path.filter(p => {
    if (Math.hypot(prev.x - p.x, prev.z - p.z) < 0.001) return false;
    prev = p; return true;
  });
}
