// props-ads.js: shop adverts for the economy (src/econ/ads.js places them; owners decide to advertise).
// Pure painters: Img from tiles-img.js, no ctx/THREE/Math.random. 1 m = 16 px on the ground, 12 px of height.
// paintAdProp(kind, opt) -> { canvas, w, h, ax, ay, glow? }, memoised by its arguments.
//   kinds (anchor = ground centre of the footprint unless noted):
//     board   {col, glyph, offer}   A-frame sandwich board: shop-coloured header, chalkboard, the item's glyph, chalk lines;
//                                   offer: a gold starburst with a "%" in the corner
//     poster  {col, glyph, offer}   a paper poster for a south-facing shop window, anchor = its bottom centre (place it
//                                   on the façade with y ≈ 0.55 m); glow = the paper, lit from inside after dark
//     flag    {col, glyph}          feather flag on a pole with a weighted foot (window adverts of n/e/w-facing shops)
//     card    {col, glyph}          a small advert card pinned to a town noticeboard (place it on the board face, y ~1.3 m)
//     rack    {}                    a wire newspaper stand: two rows of folded papers, the Ledger's masthead on top
//   glyph: loaf | cup | pint | fish | chips | fruit | pill | shirt | paper | star | bag | paw | fuel
import { Img, sprite, shadeHex } from './tiles-img.js';

const memo = new Map(); const mm = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const INK = '#14181f', CHALK = '#ece6d6', CHALK2 = '#c9c3b4', SLATE = '#2a3530', PAPER = '#f4ecd9', GOLD = '#e9c98f';
// 7x7 glyphs: '#' main colour, '+' light, '.' clear
const G = {
  loaf: ['.......', '..###..', '.#+++#.', '#+###+#', '#+###+#', '#######', '.......'],
  cup: ['..+.+..', '.......', '#####..', '#+++###', '#+++#.#', '#+++###', '.###...'],
  pint: ['.+++++.', '.#####.', '.#####.', '.#####.', '.#####.', '..###..', '.#####.'],
  fish: ['.......', '.##...#', '#+##.##', '#####+#', '.##...#', '.......', '.......'],
  chips: ['.#.#.#.', '.#.#.#.', '#######', '#+++++#', '.#+++#.', '.#####.', '.......'],
  fruit: ['...#...', '..#....', '.##+##.', '##+####', '#######', '.#####.', '..###..'],
  pill: ['.......', '..###..', '.#+####', '#+##+##', '####+#.', '.###...', '.......'],
  shirt: ['.##.##.', '#######', '##+#+##', '.#+++#.', '.#####.', '.#####.', '.......'],
  paper: ['#######', '#+++++#', '#+###+#', '#+++++#', '#+#+#+#', '#+++++#', '#######'],
  star: ['...#...', '..###..', '#######', '.#####.', '.##.##.', '##...##', '.......'],
  bag: ['..#.#..', '.#...#.', '#######', '#+++++#', '#+++++#', '#+++++#', '#######'],
  paw: ['.#...#.', '.......', '#.###.#', '..###..', '.#####.', '.#####.', '.......'],
  fuel: ['####...', '#++#.#.', '#++#..#', '####..#', '####.#.', '####...', '####...'],
};
function glyph(im, name, x, y, col, light) {
  const g = G[name] || G.star;
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) { const c = g[j][i]; if (c === '#') im.set(x + i, y + j, col); else if (c === '+') im.set(x + i, y + j, light); }
}
function burst(im, cx, cy, col) { // tiny 9px starburst with a % sign
  for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const r = Math.hypot(i, j), a = Math.atan2(j, i), spike = 3.2 + Math.cos(a * 6) * 1.1; if (r <= spike) im.set(cx + i, cy + j, col); }
  im.set(cx - 2, cy - 2, INK); im.set(cx + 2, cy + 2, INK); im.line(cx + 2, cy - 2, cx - 2, cy + 2, INK);
}

export function paintAdProp(kind, opt = {}) {
  const col = opt.col || '#c2593b', g = opt.glyph || 'star', off = !!opt.offer;
  return mm(`${kind}|${col}|${g}|${off}`, () => {
    if (kind === 'poster') return poster(col, g, off);
    if (kind === 'flag') return flag(col, g);
    if (kind === 'rack') return rack();
    if (kind === 'card') return card(col, g);
    return board(col, g, off);
  });
}
// A-frame board, 16 x 26 px, seen from the south: two splayed legs, a header in the shop's colour, a slate face.
function board(col, g, off) {
  const W = 18, H = 28, im = new Img(W, H), wood = '#8c6040', dark = '#4a2f22', hi = '#b0825a';
  for (let y = 0; y < 22; y++) { const hw = 5 + Math.floor(y * 0.16); const x0 = 9 - hw, x1 = 8 + hw; for (let x = x0; x <= x1; x++) im.set(x, 3 + y, x === x0 ? hi : x === x1 ? dark : wood); }
  for (let y = 0; y < 19; y++) { const hw = 4 + Math.floor(y * 0.16); for (let x = 9 - hw; x <= 8 + hw; x++) im.set(x, 4 + y, SLATE); }
  for (let x = 4; x <= 13; x++) for (let y = 4; y <= 7; y++) im.set(x, y, y === 4 ? shadeHex(col, 0.25) : col); // header strip
  im.hline(6, 6, 6, PAPER);
  glyph(im, g, 6, 10, CHALK, GOLD);
  im.hline(5, 19, 8, CHALK2); im.hline(6, 21, 6, CHALK);
  im.vline(4, 25, 3, dark); im.vline(13, 25, 3, dark); im.hline(5, 2, 8, dark); im.set(9, 1, dark);
  if (off) burst(im, 13, 9, GOLD);
  return sprite(im.outline(-0.5), 9, H - 1);
}
// Window poster 16 x 20: cream paper, colour band, glyph, headline bars; glows softly at night (lit from the shop).
function poster(col, g, off) {
  const W = 16, H = 20, im = new Img(W, H), gl = new Img(W, H);
  im.rect(1, 1, 14, 18, PAPER); im.rect(1, 1, 14, 5, col); im.hline(1, 1, 14, shadeHex(col, 0.22));
  im.hline(3, 3, 10, PAPER); im.hline(4, 4, 7, shadeHex(PAPER, -0.12));
  glyph(im, g, 4, 7, col, shadeHex(col, 0.45));
  im.hline(3, 15, 10, INK); im.hline(4, 17, 8, shadeHex(INK, 0.5));
  for (let x = 0; x < W; x++) { im.set(x, 0, INK); im.set(x, H - 1, INK); } for (let y = 0; y < H; y++) { im.set(0, y, INK); im.set(W - 1, y, INK); }
  if (off) burst(im, 12, 8, GOLD);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) gl.set(x, y, (x + y) % 3 ? '#5a4a30' : '#7a6440');
  return sprite(im, W >> 1, H - 1, { glow: gl.toCanvas() });
}
// Feather flag 14 x 40: a tall curved banner on a pole, weighted cross foot.
function flag(col, g) {
  const W = 14, H = 40, im = new Img(W, H), pole = '#3d434b', light = shadeHex(col, 0.3), dark = shadeHex(col, -0.25);
  im.vline(3, 2, 35, pole); im.vline(4, 2, 35, '#5d656f');
  for (let y = 3; y < 32; y++) { const w = Math.round(8 - Math.max(0, (y - 22) * 0.45) - Math.max(0, (8 - y) * 0.5)); for (let x = 5; x < 5 + w; x++) im.set(x, y, x === 4 + w ? dark : y < 6 ? light : col); }
  glyph(im, g, 5, 10, PAPER, light);
  im.vline(7, 19, 9, PAPER); im.vline(9, 20, 7, light);
  im.hline(1, 37, 7, '#262a30'); im.hline(2, 38, 5, '#3d434b');
  return sprite(im.outline(-0.5), 4, H - 2);
}
// Newspaper stand 18 x 26: green-painted wire frame, a header board, two tiers of folded papers.
function rack() {
  const W = 18, H = 26, im = new Img(W, H), fr = '#2f4a3c', frL = '#4d6e5a';
  im.rect(1, 1, 16, 6, '#14181f'); im.hline(3, 3, 12, PAPER); im.hline(4, 5, 9, '#c2593b');
  for (const y of [8, 15]) { im.hline(1, y, 16, frL); im.hline(1, y + 6, 16, fr); for (let k = 0; k < 3; k++) { const x = 2 + k * 5; im.rect(x, y + 1, 4, 5, k === 1 ? '#efe6d2' : PAPER); im.hline(x, y + 1, 4, k === 0 ? '#14181f' : k === 1 ? '#c2593b' : '#2a6470'); im.hline(x + 1, y + 3, 2, '#8a8478'); } }
  im.vline(1, 1, 24, fr); im.vline(16, 1, 24, fr); im.vline(2, 22, 3, frL); im.vline(15, 22, 3, frL);
  return sprite(im.outline(-0.5), 9, H - 1);
}
// Advert card 9 x 11: cream card, shop-colour band, a tiny glyph, a red drawing pin.
function card(col, g) {
  const im = new Img(9, 11); im.rect(0, 1, 9, 10, PAPER); im.rect(0, 1, 9, 3, col); im.set(4, 0, '#c2442a'); im.set(4, 1, '#e06a4a');
  const G7 = G[g] || G.star; for (let j = 0; j < 7; j += 2) for (let i = 0; i < 7; i += 2) if (G7[j][i] === '#') im.set(1 + (i >> 1) * 2, 5 + (j >> 1), col);
  im.hline(1, 9, 7, '#8a8478');
  for (let x = 0; x < 9; x++) im.set(x, 10, '#a89a80');
  return sprite(im, 4, 10);
}
