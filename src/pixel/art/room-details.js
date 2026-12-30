import { signLetters } from './sign-letters.js';
// Hand-painted in the same 16 px per metre grid as the cutaway. Keep details on the
// walls and floors so existing furniture, door clearances and seat positions remain exact.
import { ramp, text, textW } from './buildings-kit.js';
import { shadeP } from './tiles-img.js';

const linen = '#ffebbd', ink = '#3f3439', brass = '#daa257', sea = '#4a8795';
// House colours, woven motifs and the subjects of the framed miniatures.
const rooms = {
  home: ['#2b7372', 'boat', 'ALMA'], nell_home: ['#8d4d64', 'flower', 'ROPE WALK'],
  cafe: ['#26676b', 'cup', 'COFFEE'], bakery: ['#a94635', 'loaf', 'RISE'],
  pub: ['#6e283a', 'clock', 'THE CLOCK'], cornershop: ['#246343', 'apple', 'PATEL'],
  library: ['#345373', 'book', 'READ'], school: ['#345b5b', 'pencil', 'ABC'],
  church: ['#694672', 'cross', 'ST BRENDAN'], bank: ['#294854', 'coin', 'SAVINGS'],
  police: ['#3c5278', 'star', 'POLICE'], hospital: ['#387977', 'cross', 'ST AGNES'],
  station: ['#8a3f35', 'train', 'RAIL'], market: ['#8e5f2f', 'apple', 'MARKET'],
  gym: ['#334766', 'weights', 'IRONWORKS'], vet: ['#315c50', 'paw', 'HARBOUR'],
  townhall: ['#7c3540', 'clock', 'MERROWBY'], newsagent: ['#7b3442', 'paper', 'NEWS'],
  chippy: ['#2f6187', 'fish', 'HADDOCK'], supermarket: ['#366751', 'basket', 'TIDEMARK'],
  boutique: ['#8b4c69', 'dress', 'DRIFTWOOD'], outfitters: ['#365466', 'shirt', 'QUAYSIDE'],
  hospiceshop: ['#795474', 'heart', 'HOSPICE'], lifeboatshop: ['#ad542e', 'ring', 'LIFEBOATS'],
  firestation: ['#9d3f36', 'flame', 'FIRE'], office: ['#525976', 'paper', 'CALDER'],
};
// Nine-pixel motifs leave the artwork legible on narrow lintels and small oval rugs.
const icons = {
  boat: ['....#....','...##....','..###.#..','.####.##.','....#....','#########','.#######.','..#####..'],
  flower: ['...##....','.######..','.##..##..','...##....','...#..##.','.###.##..','...##....','...#.....'],
  cup: ['..#.#....','.#.#.....','......##.','#########','######..#','########.','.####....','########.'],
  loaf: ['..#####..','.##.##.#.','##.##.###','#.##.##.#','#########','.#######.'],
  clock: ['..#####..','.#..#..#.','#...#...#','#...#...#','#...###.#','#.......#','.#.....#.','..#####..'],
  apple: ['....#.##.','....##...','.###.###.','##.######','#.#######','#########','.#######.','..##.##..'],
  book: ['.##...##.','#..#.#..#','#...#...#','#...#...#','#...#...#','#...#...#','####.####','....#....'],
  pencil: ['......##.','.....####','....#..#.','...####..','..####...','.####....','.###.....','##.......'],
  cross: ['...###...','...###...','#########','#########','#########','...###...','...###...','...###...'],
  coin: ['..#####..','.#.....#.','#..###..#','#..#....#','#.###...#','#..###..#','.#.....#.','..#####..'],
  star: ['....#....','...###...','#########','.#######.','..#####..','..##.##..','.#.....#.'],
  train: ['.#######.','.#..#..#.','.#..#..#.','.#######.','.##...##.','.#######.','..#...#..','.#.....#.'],
  weights: ['.##...##.','###...###','###...###','#########','###...###','###...###','.##...##.'],
  paw: ['..##.##..','..##.##..','#.......#','##..#..##','...###...','..#####..','.#######.','.##...##.'],
  paper: ['########.','#......##','#.####.##','#......##','#.##.#.##','#.##.#.##','#......##','#########'],
  fish: ['...###...','#.######.','###.###.#','#########','#.######.','...###...'],
  basket: ['....#....','...#.#...','..#...#..','#########','.#.#.#.#.','.#.#.#.#.','..#####..'],
  dress: ['..#...#..','..#####..','...###...','...###...','..#####..','..#####..','.#######.','#########'],
  shirt: ['..#...#..','.#######.','#########','##.###.##','..#####..','..#####..','..#####..'],
  heart: ['.##...##.','####.####','#########','#########','.#######.','..#####..','...###...','....#....'],
  ring: ['..##.##..','.###.###.','##.....##','##.....##','.........','##.....##','.###.###.','..##.##..'],
  flame: ['.....#...','....##...','..#.###..','.#####.#.','.#######.','###.#####','.##..###.','..#####..'],
};
function motif(P, x, y, kind, colour) {
  const rows = icons[kind];
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
    if (rows[j][i] === '#') P.set(x + i, y + j, colour);
  }
}

function miniature(P, x, y, kind, C, picture) {
  P.rect(x, y, 29, 17, ink); P.rect(x + 1, y + 1, 27, 15, brass);
  P.rect(x + 2, y + 2, 25, 13, linen);
  if (picture) {
    // A miniature of Merrowby harbour. Cream light on the water and the red lighthouse cap.
    P.rect(x + 3, y + 3, 23, 7, '#8bc4ca'); P.rect(x + 3, y + 10, 23, 4, sea);
    P.rect(x + 6, y + 4, 3, 3, linen); P.hline(x + 4, y + 12, 5, '#c6e4d9');
    P.rect(x + 20, y + 6, 3, 5, '#fff7dd'); P.hline(x + 19, y + 5, 5, '#ac4636');
    P.hline(x + 20, y + 8, 3, '#ac4636'); P.hline(x + 18, y + 11, 7, ink);
    P.rect(x + 11, y + 8, 3, 2, linen); P.vline(x + 14, y + 6, 4, ink); P.hline(x + 10, y + 10, 7, C[1]);
  } else {
    P.rect(x + 3, y + 3, 23, 11, C[1]); motif(P, x + 10, y + 5, kind, linen);
    for (const dx of [5, 21]) { P.hline(x + dx, y + 8, 3, brass); P.vline(x + dx + 1, y + 7, 3, brass); }
  }
}

// Baked once per cutaway. A narrow shade under a counter and a wider one below the
// shelves give the furniture weight without drawing another sprite for each item.
function floorDepth(P, items, facing) {
  for (let i = 0; i < 5; i++) {
    const k = -0.22 + i * 0.04;
    P.frect(4, i + 3, P.w - 8, 1, (x, y) => shadeP(P.get(x, y), k));
    P.frect(i + 3, 8, 1, P.h - 9, (x, y) => shadeP(P.get(x, y), k));
  }
  if (facing === 'n') {
    for (let x = 8; x < P.w - 24; x += 28) {
      for (let y = 8; y < 29; y++) {
        const light = y < 19 ? 0.16 : 0.08;
        P.frect(x + (y >> 2), y, 21, 1, (u, v) => shadeP(P.get(u, v), light));
      }
    }
  }
  for (const item of items) {
    if (!item.dz || /mat|rug|dais/.test(item.kind)) continue;
    const left = Math.round(item.x * 16 - item.ax) + 2, end = Math.round(item.z * 16);
    const depth = Math.round(item.dz * 16), width = item.w - 3;
    if (width < 3) continue;
    const reach = /books|shelf|fridge|wardrobe|cabinet|counter/.test(item.kind) ? 5 : 3;
    for (let i = 0; i < reach; i++) {
      const k = -.29 * (1 - i / reach);
      P.frect(left + i, end + i, width, 1, (x, y) => shadeP(P.get(x, y), k));
      P.frect(left + width + i, end - depth + i, 1, depth, (x, y) => shadeP(P.get(x, y), k));
    }
  }
}

export function roomDetails(spec, floor, FL, WP, WG, door, facing, wallH, wallItems, hasWall, items) {
  const style = rooms[spec.id] || rooms[spec.type];
  if (!style) return;
  const [col, symbol, label] = style, C = ramp(col);
  const W = FL.w, D = FL.h;
  const across = facing === 's' || facing === 'n';
  const x = across ? Math.round(door.x * 16) : facing === 'e' ? W - 32 : 32;
  const y = across ? facing === 's' ? D - 19 : 19 : Math.round(door.z * 16);
  // Flat 3 already has a fitted mat. Keep the woven fringe clear of display crates.
  const blocked = items.some(i => i.dz && Math.abs(i.x*16-x) < i.w/2+28 &&
    i.z*16 > y-9 && (i.z-i.dz)*16 < y+9);
  if (spec.id !== 'home' && !blocked && !floor && x >= 30 && x < W - 30 && y >= 13 && y < D - 13) {
    // A fringed woven doormat with a tiny maker's mark at either end.
    FL.rect(x - 26, y - 9, 52, 18, C[0]); FL.rect(x - 25, y - 8, 50, 16, brass);
    FL.rect(x - 24, y - 7, 48, 14, C[1]);
    for (let i = -7; i <= 7; i += 2) {
      FL.hline(x - 28, y + i, 2, linen); FL.hline(x + 26, y + i, 2, linen);
    }
    for (let i = -22; i < 23; i += 4) { FL.set(x + i, y - 6, C[3]); FL.set(x + i, y + 5, C[3]); }
    const sign=signLetters(label,39);
    if(sign)sign(FL,x,y-3,linen);
    else if (textW(label) <= 39) text(FL, x - Math.floor(textW(label) / 2), y - 3, label, linen);
    else motif(FL, x - 4, y - 4, symbol, linen);
  }
  floorDepth(FL, items, facing);
  if (!hasWall) return;
  // Reserve original noticeboards, menu boards, mirrors and the gap in any north shopfront.
  const clear = (lo, hi) => {
    if (facing === 'n' && Math.abs((lo + hi) / 2 - x) < 28 + (hi - lo) / 2) return false;
    if (facing !== 's') return true;
    return !wallItems.some(item => Math.abs(W / 2 + item.lx * 16 - (lo + hi) / 2) < item.wM * 8 + (hi - lo) / 2 + 5);
  };
  const top = Math.max(5, wallH - 22);
  const frames = [];
  for (let a = 19; a + 31 < W; a += 19) {
    if (!clear(a, a + 29)) continue;
    miniature(WP, a, top, symbol, C, (frames.length + floor) % 2 === 1);
    WG.rect(a, top, 29, 17, 0);
    frames.push(a);
    a += Math.max(45, Math.floor(W / 4));
    if (frames.length >= 3) break;
  }
  for (let a = 10; a < W - 12; a += 64) {
    if (!clear(a - 4, a + 4) || frames.some(p => a > p - 6 && a < p + 35)) continue;
    // Brass reading lights and small pools of warm light, with no new dynamic light sources.
    WP.rect(a - 2, 6, 5, 3, ink); WP.vline(a, 8, 4, brass);
    WP.rect(a - 2, 11, 5, 3, C[2]); WP.hline(a - 3, 14, 7, brass);
    WP.rect(a - 1, 15, 3, 2, linen); WG.rect(a - 2, 14, 5, 3, '#ffca71');
  }
}
