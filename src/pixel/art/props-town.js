import { villageName } from '../../core/village-name.js';
import { signLetters } from './sign-letters.js';
// props-town.js: dressing for town projects and elections (src/town/props.js places them).
// Pure painters: Img from tiles-img.js, no ctx/THREE/Math.random. 1 m = 16 px across, 12 px of height.
// paintTownProp(kind, opt) -> { canvas, w, h, ax, ay, glow? }, memoised by its arguments. Anchor = bottom centre.
//   poster    {col, glyph}        a project poster pinned to a noticeboard or a wall (y ~1.2 m on a board)
//   candidate {col, letter}       an election poster on a stake: colour band, the candidate's initial, VOTE
//   stall     {col}               a trestle stall with a striped awning, cloth and things for sale
//   bunting   {cols}              a string of flags between two poles (about 4 m)
//   lights    {}                  a string of warm bulbs on two posts (glow after dark)
//   sign      {text}              an A-board with up to two short words (VOTE / HERE, ...)
//   banner    {text, col}         a cloth banner for a façade (HUSTINGS)
//   stage     {text, col}         a little wooden platform with a cloth banner on poles behind it (MAYOR PATEL, HUSTINGS)
//   bed       {}                  a raised garden bed with plants (the community garden, lasting)
//   barrier   {}                  red and white barriers (the fenced-off end of the pier, lasting)
//   glyph: wave cake book bag star pier flower boat quiz tin wrench paw
import { Img, sprite, shadeHex } from './tiles-img.js';

const memo = new Map(); const mm = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const INK = '#14181f', PAPER = '#f4ecd9', GOLD = '#e9c98f', WOOD = '#8c6040', DARK = '#4a2f22';
const G = {
  wave: ['.......', '.......', '.##..##', '#..##..', '.......', '.##..##', '#..##..'],
  cake: ['...#...', '...+...', '.#####.', '#+++++#', '#######', '#+++++#', '#######'],
  book: ['.......', '###.###', '#+#.#+#', '#+#.#+#', '#+#.#+#', '#######', '.......'],
  bag: ['..#.#..', '.#...#.', '#######', '#+++++#', '#+++++#', '#+++++#', '#######'],
  star: ['...#...', '..###..', '#######', '.#####.', '.##.##.', '##...##', '.......'],
  pier: ['.......', '#######', '#.#.#.#', '#.#.#.#', '#.#.#.#', '+++++++', '.+.+.+.'],
  flower: ['..#.#..', '.#+#+#.', '..#+#..', '...#...', '.#.#.#.', '..###..', '...#...'],
  boat: ['...#...', '...##..', '...###.', '...#...', '#######', '.#####.', '.......'],
  quiz: ['.#####.', '#.....#', '.....#.', '...##..', '...#...', '.......', '...#...'],
  tin: ['.#####.', '#+++++#', '#######', '#+++++#', '#+++++#', '#######', '.#####.'],
  wrench: ['.#...#.', '.##.##.', '..###..', '...#...', '...#...', '...#...', '...#...'],
  paw: ['.#...#.', '.......', '#.###.#', '..###..', '.#####.', '.#####.', '.......'],
};
// 3x5 capitals
const F = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', G: '011100101101011', H: '101101111101101', I: '111010010010111', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', Y: '101101010010010', K: '101101110101101', W: '101101111111101', F: '111100110100100', J: '001001001101010', Q: '010101101011001', X: '101101010101101', Z: '111001010100111' };
function text(im, s, x, y, col) { for (const ch of String(s).toUpperCase()) { const g = F[ch]; if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === '1') im.set(x + i, y + j, col); x += 4; } }
function glyph(im, name, x, y, col, light) { const g = G[name] || G.star; for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) { const c = g[j][i]; if (c === '#') im.set(x + i, y + j, col); else if (c === '+') im.set(x + i, y + j, light); } }

export function paintTownProp(kind, opt = {}) {
  const named=kind==='stage'&&(opt.village||!opt.text);
  return mm(`${kind}|${JSON.stringify(opt)}|${named?villageName():''}`, () => {
    if (kind === 'celebration') return celebration(opt.gifts);
    if (kind === 'wrapper') {
      const im = new Img(8, 6), col = ['#be5751','#54959a','#d89f42'][opt.variant] || PAPER;
      im.hline(1, 5, 5, '#746b5a');
      im.rect(1, 2, 5, 3, shadeHex(col,-.25));
      im.rect(2, 1, 4, 3, col);
      im.hline(3, 1, 2, PAPER); im.set(4, 3, PAPER); im.set(6, 2, '#bcbcb6');
      im.set(0, 3, '#e2d8bd');
      return sprite(im,4,5);
    }
    if (kind === 'poster') return poster(opt.col || '#c2593b', opt.glyph || 'star');
    if (kind === 'candidate') return candidate(opt.col || '#7a2430', opt.letter || 'M');
    if (kind === 'stall') return stall(opt.col || '#c2593b');
    if (kind === 'bunting') return bunting(opt.cols || ['#c2593b', '#e9c98f', '#3f7f8c', '#2f6d4f']);
    if (kind === 'lights') return lights();
    if (kind === 'sign') return sign(opt.text || 'VOTE HERE', opt.col || '#7a2430');
    if (kind === 'banner') return banner(opt.text || 'HUSTINGS', opt.col || '#7a2430');
    if (kind === 'stage') return stage(opt.text || 'MERROWBY', opt.col || '#7a2430', named ? (opt.village?'MAYOR MERROWBY':'MERROWBY') : null);
    if (kind === 'bed') return bed();
    if (kind === 'barrier') return barrier();
    return poster('#c2593b', 'star');
  });
}
// Two checked trestles for the party. Balloons are tied to the outside leg.
function celebration(gifts) {
  const im = new Img(42, 57), leg = gifts ? 32 : 10;
  for (const [dx, y, colour] of [[-5,13,'#be3d58'], [5,12,'#339a9b'], [0,6,'#eab54c']]) {
    const x = leg + dx;
    im.line(x, y+5, leg, 38, '#e6d9bf');
    im.ell(x,y,4.5,5.5,colour).ell(x-1,y-2,2,2,shadeHex(colour,.35));
    im.hline(x-1,y+5,2,shadeHex(colour,-.25)).set(x-2,y-3,PAPER);
  }
  for (const x of [8,32]) im.rect(x,44,3,12,WOOD).vline(x+2,44,12,DARK);
  im.rect(4,35,34,13,PAPER);
  for(let x=4;x<38;x+=6)im.rect(x,35,3,13,'#e6a486');
  for(let y=35;y<48;y+=5)im.hline(4,y,34,'#c76b58');
  im.rect(4,43,34,2,'#aa4747');
  if(gifts) {
    for(const [x,h,col] of [[7,10,'#208f9a'],[16,14,'#b84057'],[26,7,'#485697']]){
      im.rect(x,41-h,9,h,col).rect(x+3,41-h,2,h,GOLD);
      im.hline(x,44-h,9,GOLD).hline(x+1,40-h,6,GOLD);
    }
  } else {
    im.ell(21,39,12,3,'#b2c8cc').rect(12,33,18,7,'#ae6041').hline(12,36,18,PAPER);
    im.ell(21,33,9,3,PAPER);
    for(const x of [15,21,26])im.vline(x,28,5,'#db4b52').rect(x,25,1,3,'#ffd477');
  }
  return sprite(im.outline(-.42),21,56);
}
// 12 x 15: cream paper, a coloured header, the glyph, two lines of "text", a drawing pin
function poster(col, g) {
  const W = 12, H = 15, im = new Img(W, H);
  im.rect(0, 1, W, H - 1, PAPER); im.rect(0, 1, W, 3, col); im.hline(2, 2, 8, PAPER);
  glyph(im, g, 2, 5, col, shadeHex(col, 0.45));
  im.hline(2, 13, 8, shadeHex(INK, 0.4)); im.set(6, 0, '#c2442a'); im.set(6, 1, '#e06a4a');
  for (let y = 1; y < H; y++) { im.set(0, y, shadeHex(PAPER, -0.18)); im.set(W - 1, y, shadeHex(PAPER, -0.18)); } im.hline(0, H - 1, W, shadeHex(PAPER, -0.25));
  return sprite(im, W >> 1, H - 1);
}
// 16 x 30: a placard on a stake
function candidate(col, letter) {
  const W = 16, H = 30, im = new Img(W, H);
  im.vline(7, 16, 14, WOOD); im.vline(8, 16, 14, DARK);
  im.rect(0, 0, W, 17, PAPER); im.rect(0, 0, W, 5, col); text(im, 'VOTE', 0, 0, PAPER);
  im.disc(8, 10, 3.6, () => col); text(im, letter[0] || 'M', 7, 8, PAPER);
  im.hline(2, 15, 12, col);
  for (let y = 0; y < 17; y++) { im.set(0, y, shadeHex(col, -0.3)); im.set(W - 1, y, shadeHex(col, -0.3)); } im.hline(0, 16, W, shadeHex(col, -0.3));
  return sprite(im.outline(-0.5), 8, H - 1);
}
// 40 x 34: trestle table, striped awning on poles
function stall(col) {
  const W = 40, H = 34, im = new Img(W, H), pole = '#5d656f', cloth = shadeHex(col, 0.55);
  im.vline(2, 6, 28, pole); im.vline(37, 6, 28, pole);
  for (let x = 0; x < W; x++) for (let y = 2; y < 9; y++) im.set(x, y, ((x >> 2) & 1) ? col : PAPER);
  for (let x = 0; x < W; x += 4) { im.set(x + 1, 9, (x >> 2) & 1 ? col : PAPER); im.set(x + 2, 9, (x >> 2) & 1 ? col : PAPER); }
  im.hline(0, 2, W, shadeHex(col, -0.3));
  im.rect(3, 20, 34, 3, '#d9cdb4'); im.rect(3, 23, 34, 7, cloth); for (let x = 3; x < 37; x += 3) im.set(x, 29, shadeHex(cloth, -0.2));
  const goods = ['#c98a2b', '#f0d8a8', '#7a2430', '#2f6d4f', '#e9c98f', '#3f7f8c', '#c2593b'];
  for (let i = 0; i < 8; i++) { const x = 5 + i * 4; im.rect(x, 17, 3, 3, goods[i % goods.length]); im.set(x + 1, 16, shadeHex(goods[i % goods.length], 0.3)); }
  im.vline(5, 30, 4, DARK); im.vline(34, 30, 4, DARK);
  return sprite(im.outline(-0.45), W >> 1, H - 1);
}
// 64 x 40: two poles and a sagging line of triangular flags
function bunting(cols) {
  const W = 64, H = 40, im = new Img(W, H), pole = '#4a4f57';
  im.vline(1, 2, 38, pole); im.vline(62, 2, 38, pole); im.set(1, 1, GOLD); im.set(62, 1, GOLD);
  for (let x = 2; x < 62; x++) { const t = (x - 2) / 59, y = Math.round(4 + Math.sin(t * Math.PI) * 6); im.set(x, y, '#3a3f47'); if (x % 5 === 3) { const c = cols[(x / 5 | 0) % cols.length]; for (let j = 1; j <= 4; j++) for (let i = -2 + (j >> 1); i <= 2 - (j >> 1); i++) im.set(x + i, y + j, j === 1 ? shadeHex(c, 0.2) : c); } }
  return sprite(im, W >> 1, H - 1);
}
// 72 x 40: posts and a string of warm bulbs; the glow layer lights them after dark
function lights() {
  const W = 72, H = 40, im = new Img(W, H), gl = new Img(W, H), pole = '#3d434b';
  im.vline(1, 3, 37, pole); im.vline(70, 3, 37, pole);
  for (let x = 2; x < 70; x++) { const t = (x - 2) / 67, y = Math.round(5 + Math.sin(t * Math.PI) * 7); im.set(x, y, '#2a2e35'); if (x % 4 === 0) { const c = ['#ffd27a', '#ffb36b', '#fff0b8', '#ff9a8a'][(x / 4) % 4]; im.set(x, y + 1, c); im.set(x, y + 2, shadeHex(c, -0.15)); gl.set(x, y + 1, c); gl.set(x, y + 2, c); gl.set(x - 1, y + 1, shadeHex(c, -0.5)); gl.set(x + 1, y + 1, shadeHex(c, -0.5)); } }
  return sprite(im, W >> 1, H - 1, { glow: gl.toCanvas() });
}
// A-board: up to two words, 4 px a letter
function sign(t, col) {
  const words = String(t).split(' ').slice(0, 2), wpx = Math.max(...words.map((w) => w.length * 4)) + 4, W = Math.max(18, wpx), H = 28, im = new Img(W, H);
  for (let y = 0; y < 22; y++) { const inset = Math.floor((21 - y) * 0.12); for (let x = inset; x < W - inset; x++) im.set(x, 3 + y, x === inset || x === W - inset - 1 ? DARK : WOOD); }
  im.rect(2, 5, W - 4, 17, PAPER); im.rect(2, 5, W - 4, 3, col);
  words.forEach((w, i) => text(im, w, Math.floor((W - w.length * 4) / 2) + 1, 10 + i * 6, i ? col : INK));
  im.vline(2, 25, 3, DARK); im.vline(W - 3, 25, 3, DARK);
  return sprite(im.outline(-0.5), W >> 1, H - 1);
}
function banner(t, col) {
  const W = t.length * 4 + 8, H = 12, im = new Img(W, H);
  im.rect(0, 1, W, 10, col); im.hline(0, 1, W, shadeHex(col, 0.25)); im.hline(0, 10, W, shadeHex(col, -0.3)); text(im, t, 4, 3, PAPER);
  im.set(0, 0, '#3a3f47'); im.set(W - 1, 0, '#3a3f47');
  return sprite(im, W >> 1, H - 1);
}
// W x 44: banner (text) on two poles, a plank deck 12 px tall with a skirt of bunting and two steps in front
function stage(t, col, label) {
  t = String(t).toUpperCase().slice(0, 16); const W = Math.max(52, t.length * 4 + 14), H = 44, im = new Img(W, H), pole = '#3d434b';
  im.vline(3, 2, 30, pole); im.vline(W - 4, 2, 30, pole); im.set(3, 1, GOLD); im.set(W - 4, 1, GOLD);
  im.rect(4, 3, W - 8, 11, col); im.hline(4, 3, W - 8, shadeHex(col, 0.3)); im.hline(4, 13, W - 8, shadeHex(col, -0.35));
  for (let x = 5; x < W - 5; x += 3) im.set(x, 14, shadeHex(col, -0.2));
  const village=label&&signLetters(label,W-12,7);
  if(village)village({set:(x,y)=>im.set(x,y,PAPER),rect:(x,y,w,h)=>im.rect(x,y,w,h,PAPER)},W/2,5,PAPER);
  else text(im, t, Math.floor((W - t.length * 4) / 2) + 1, 6, PAPER);
  const deck = '#9a6a44', dk = '#5e3d27'; im.rect(1, 26, W - 2, 3, '#b8875c'); im.rect(1, 29, W - 2, 9, deck);
  for (let x = 1; x < W - 1; x += 6) im.vline(x, 29, 9, dk);
  const bcol = [col, GOLD, '#3f7f8c', PAPER]; for (let x = 2; x < W - 2; x += 4) { const c = bcol[(x >> 2) % 4]; im.hline(x, 30, 3, c); im.set(x + 1, 31, c); }
  im.rect(Math.floor(W / 2) - 6, 38, 12, 3, '#b8875c'); im.rect(Math.floor(W / 2) - 7, 41, 14, 3, deck); im.hline(Math.floor(W / 2) - 7, 43, 14, dk);
  return sprite(im.outline(-0.45), W >> 1, H - 1);
}
function bed() {
  const W = 40, H = 20, im = new Img(W, H);
  im.rect(0, 6, W, 14, '#6a4a30'); im.rect(2, 8, W - 4, 9, '#3b2a1e'); im.hline(0, 6, W, '#8c6040'); im.hline(0, 19, W, DARK);
  const pl = ['#5f8a4a', '#7aa85a', '#4a7038']; const fl = ['#e9c98f', '#e07a8a', '#f4ecd9', '#c2593b'];
  for (let i = 0; i < 9; i++) { const x = 4 + i * 4, h = 3 + (i * 7) % 4; im.vline(x, 9 - h + 3, h, pl[i % 3]); im.set(x - 1, 9 - h + 4, pl[(i + 1) % 3]); im.set(x + 1, 9 - h + 5, pl[(i + 2) % 3]); if (i % 2 === 0) im.set(x, 9 - h + 2, fl[i % 4]); }
  return sprite(im.outline(-0.4), W >> 1, H - 1);
}
function barrier() {
  const W = 44, H = 16, im = new Img(W, H);
  for (const x0 of [0, 22]) { im.vline(x0 + 1, 6, 10, '#d9d4c8'); im.vline(x0 + 20, 6, 10, '#d9d4c8'); for (let x = x0; x < x0 + 22; x++) for (let y = 4; y < 9; y++) im.set(x, y, (((x - x0) >> 2) & 1) ? '#c2442a' : '#f4ecd9'); }
  return sprite(im.outline(-0.5), W >> 1, H - 1);
}
