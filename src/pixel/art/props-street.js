// props-street.js: street furniture painters (lamps, benches, bins, bollards, phone box, post box, bus stop,
// traffic lights, Belisha beacon, bike rack, bikes, railings, fences, signs, A-board).
// Each returns { canvas, w, h, ax, ay, glow?, frames? }. (ax, ay) = ground centre of the footprint. 1 m = 16 px
// on the ground, 12 px of height. Lights: `glow` canvas is pixel-aligned and added with bloom after dark.
import { LIGHT } from './palette.js';
import { Img, sprite, sheet, shadeHex } from './tiles-img.js';
import { box, cyl, ramp, art, HM } from './props-kit.js';

const memo = new Map(); const mm = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const SOD = LIGHT.sodium;

// ---- lamp posts. style: heritage (cast-iron Victorian, 5 m, dark green) | prom (teal, double globe arm) | park (like heritage, cream-green) | modern (8 m grey, arm toward `facing`)
// sprite also carries `head:{x,y}` (pixel of the lamp head for the light pool) and `poolDy` (pool centre below anchor, px).
export function paintLamp(style = 'heritage', facing = 's') {
  return mm(`lamp${style}${facing}`, () => {
    if (style === 'modern') {
      const H = 8 * HM, W = 22, off = Math.round(1.7 * 16), img = new Img(W, H + off + 17), gl = new Img(W, H + off + 17), ax = 11, ay = H + 14 + (facing === 'n' ? off : 0);
      const R = ramp('#6d7378'), dy = facing === 's' ? off : -off; const top = ay - H;
      for (let y = top; y < ay; y++) { img.set(ax, y, R[3]); img.set(ax + 1, y, R[1]); } img.set(ax - 1, ay - 1, R[2]); img.set(ax + 2, ay - 1, R[0]);
      img.rect(ax - 2, ay - 4, 5, 4, R[1]); img.hline(ax - 2, ay - 4, 5, R[3]);
      const hy = top + dy; for (let t = 0; t <= off; t += 1) { const y = top + (facing === 's' ? t : -t); img.set(ax, y, R[4]); img.set(ax + 1, y, R[2]); }
      img.rect(ax - 4, hy - 1, 9, 3, R[2]); img.hline(ax - 4, hy - 1, 9, R[4]); img.hline(ax - 4, hy + 1, 9, R[0]);
      gl.rect(ax - 3, hy + 2, 7, 1, SOD); img.rect(ax - 3, hy + 2, 7, 1, '#ffd59a');
      const o = img.outline(-0.5); return sprite(o, ax, ay, { glow: gl.toCanvas(), head: { x: ax, y: hy + 2 }, poolDy: facing === 's' ? 0 : -0, height: H });
    }
    const prom = style === 'prom', col = prom ? '#2a6f75' : style === 'park' ? '#2c4a3a' : '#1f2a26', R = ramp(col);
    const W = prom ? 42 : 18, H = 5 * HM + 12, ax = W >> 1, ay = H - 2, img = new Img(W, H), gl = new Img(W, H);
    // base plinth + shaft
    img.rect(ax - 3, ay - 9, 7, 9, R[1]); img.rect(ax - 3, ay - 9, 2, 9, R[2]); img.hline(ax - 4, ay - 1, 9, R[0]); img.hline(ax - 3, ay - 10, 7, R[3]); img.rect(ax - 2, ay - 12, 5, 2, R[2]);
    for (let y = ay - 12; y > ay - 50; y--) { img.set(ax - 1, y, R[3]); img.set(ax, y, R[2]); img.set(ax + 1, y, R[1]); }
    img.rect(ax - 2, ay - 38, 5, 1, R[3]); img.rect(ax - 2, ay - 37, 5, 1, R[1]);
    if (prom) {
      img.rect(ax - 16, ay - 53, 33, 2, R[2]); img.hline(ax - 16, ay - 53, 33, R[4]);
      for (const sx of [-15, 15]) { img.set(ax + sx, ay - 51, R[1]); img.set(ax + sx, ay - 50, R[1]); const gx = ax + sx; img.ell(gx, ay - 46, 4, 4.5, (x, y, nx, ny) => (nx + ny < -0.4 ? '#fff4d6' : '#ffe2b0')); gl.ell(gx, ay - 46, 4, 4.5, '#ffe2b0'); img.rect(gx - 3, ay - 52, 7, 1, R[2]); img.set(gx, ay - 53, R[3]); }
      var head = { x: ax, y: ay - 46 };
    } else {
      // lantern: tapered glass box, cap, finial
      img.rect(ax - 3, ay - 52, 7, 2, R[2]); img.hline(ax - 3, ay - 52, 7, R[3]);
      for (let y = 0; y < 8; y++) { const hw = 3 - (y > 5 ? 0 : 0); for (let x = -hw; x <= hw; x++) { const c = x < -1 ? '#fff0c2' : x > 1 ? '#f2b45f' : '#ffd59a'; img.set(ax + x, ay - 60 + y, c); gl.set(ax + x, ay - 60 + y, SOD); } }
      for (const x of [-4, 4]) for (let y = 0; y < 8; y++) img.set(ax + x, ay - 60 + y, R[2]);
      img.set(ax, ay - 59, R[1]); img.set(ax, ay - 56, R[1]);
      img.hline(ax - 5, ay - 61, 11, R[1]); img.hline(ax - 4, ay - 62, 9, R[2]); img.hline(ax - 3, ay - 63, 7, R[3]); img.hline(ax - 2, ay - 64, 5, R[2]); img.set(ax, ay - 65, R[4]); img.set(ax, ay - 66, R[3]);
      var head = { x: ax, y: ay - 56 };
    }
    return sprite(img.outline(-0.5), ax, ay, { glow: gl.toCanvas(), head, poolDy: 0, height: 5 * HM });
  });
}

// ---- benches. facing = direction the sitter faces: 's' (back to north), 'n', 'e', 'w'. world rot: facing = (sin rot, cos rot) in (x,z): rot 0 -> 's', PI -> 'n', PI/2 -> 'e', -PI/2 -> 'w'.
export function paintBench(facing = 's') {
  return mm('bench' + facing, () => {
    const wood = ramp('#8a5f3c'), iron = ramp('#1f2a26'), ew = facing === 'e' || facing === 'w';
    const L = 29, D = 11, seat = 6, back = 12;
    if (!ew) {
      const img = new Img(L + 2, D + back + 4), ax = (L + 2) >> 1, gy0 = back + 2, gy1 = gy0 + D; // footprint rows gy0..gy1
      const drawBack = () => { for (let k = 0; k < 3; k++) { const y = gy0 - back + k * 3; img.hline(1, y, L, wood[3]); img.hline(1, y + 1, L, wood[2]); img.hline(1, y + 2, L, k === 2 ? wood[0] : wood[1]); } for (const x of [3, L - 4]) img.vline(x + 1, gy0 - back, back, iron[2]); };
      const drawSeat = () => { for (let k = 0; k < 4; k++) { const y = gy0 - seat + 1 + k * 3; img.hline(1, y, L, wood[3]); img.hline(1, y + 1, L, wood[2]); img.hline(1, y + 2, L, wood[1]); } img.hline(1, gy1 - seat - 0, L, wood[0]); for (const x of [3, L - 4]) { img.vline(x + 1, gy1 - seat, seat, iron[2]); img.vline(x + 2, gy1 - seat, seat, iron[0]); img.hline(x, gy1 - 1, 4, iron[1]); } };
      if (facing === 's') { drawBack(); drawSeat(); } else { drawSeat(); drawBack(); for (const x of [3, L - 4]) img.vline(x + 1, gy1 - back, back, iron[2]); }
      return sprite(img.outline(-0.5), ax, gy0 + D / 2 | 0, { sortDy: D / 2 });
    }
    // side views: long axis runs north-south on screen
    const W = D + 6, H = L + back + 2, img = new Img(W, H), ax = W >> 1, gy0 = back + 1, gy1 = gy0 + L;
    const sx0 = 3, sx1 = sx0 + D, bx = facing === 'e' ? sx0 : sx1 - 2; // backrest on the side opposite to facing
    for (let y = gy0 - seat; y < gy1 - seat; y++) for (let x = sx0; x < sx1; x++) img.set(x, y, ((y - gy0) % 3 === 2) ? wood[1] : (y - gy0) % 3 === 0 ? wood[3] : wood[2]);
    for (let y = gy1 - seat; y < gy1; y++) for (const x of [sx0, sx1 - 2]) { img.set(x, y, iron[2]); img.set(x + 1, y, iron[0]); }
    for (let y = gy0 - back; y < gy1 - seat + 2; y++) { img.set(bx, y, y % 3 === 0 ? wood[4] : wood[3]); img.set(bx + 1, y, wood[1]); }
    img.hline(bx, gy1 - seat + 2, 2, wood[0]);
    return sprite(img.outline(-0.5), ax, gy0 + L / 2 | 0, { sortDy: L / 2 });
  });
}

export function paintBin() {
  return mm('bin', () => {
    const img = new Img(14, 20), R = ramp('#2b2f36'), ax = 7, ay = 17;
    cyl(img, ax, ay, 4, 12, R, ramp('#3d434b'));
    img.hline(ax - 4, ay - 3, 9, '#c9a646'); img.hline(ax - 4, ay - 4, 9, '#e9c98f'); img.hline(ax - 3, ay - 12, 7, R[2]); img.set(ax - 1, ay - 14, '#5d656f'); img.set(ax, ay - 14, '#5d656f');
    for (const x of [-2, 0, 2]) img.set(ax + x, ay - 8, R[0]);
    return sprite(img.outline(-0.5), ax, ay - 2);
  });
}
export function paintBollard(style = 'black') {
  return mm('bollard' + style, () => {
    const img = new Img(8, 15), R = ramp(style === 'white' ? '#d9d4c8' : '#2b2f36');
    cyl(img, 4, 12, 2, 9, R, ramp('#6d7378')); img.hline(2, 6, 5, '#e8e4da'); img.hline(2, 7, 5, '#c9c4b9');
    return sprite(img.outline(-0.5), 4, 12);
  });
}

export function paintPhoneBox() {
  return mm('phone', () => {
    const R = ramp('#c8202a'), W = 26, HH = 34, D = 17, img = new Img(W, HH + D + 6), gl = new Img(W, HH + D + 6);
    const x0 = 4, w = 17, gy0 = HH + 2, gy1 = gy0 + D;
    box(img, x0, gy0, x0 + w, gy1, HH, R);
    // domed roof: rounded top corners
    img.hline(x0 + 2, gy0 - HH - 1, w - 4, R[4]); img.hline(x0 + 5, gy0 - HH - 2, w - 10, R[3]);
    // front face windows: 3 columns x 6 rows of panes, door frame
    const fy = gy1 - HH + 2;
    img.rect(x0 + 2, fy - 1, w - 4, 4, R[0]); img.hline(x0 + 3, fy, w - 6, '#fff4dc'); gl.hline(x0 + 3, fy, w - 6, '#fff4dc'); gl.hline(x0 + 3, fy + 1, w - 6, '#fff4dc'); img.hline(x0 + 3, fy + 1, w - 6, '#f0dfb6');
    for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) { const px = x0 + 2 + c * 4, py = fy + 4 + r * 4; img.rect(px, py, 3, 3, r % 2 ? '#8fbccb' : '#a6d3dd'); img.set(px, py, '#d6eef2'); }
    for (let c = 0; c <= 3; c++) img.vline(x0 + 1 + c * 4, fy + 3, 24, R[2]);
    for (let r = 0; r <= 6; r++) img.hline(x0 + 1, fy + 3 + r * 4, 13, R[2]);
    img.vline(x0 + 1, fy + 3, 24, R[3]);
    return sprite(img.outline(-0.5), x0 + w / 2 | 0, gy1 - D / 2 | 0, { glow: gl.toCanvas(), sortDy: D / 2 });
  });
}
export function paintPostBox() {
  return mm('post', () => {
    const R = ramp('#c8202a'), img = new Img(16, 30), ax = 8, ay = 26;
    cyl(img, ax, ay, 5, 20, R, ramp('#e8443c')); img.hline(ax - 6, ay - 21, 13, R[1]); img.hline(ax - 5, ay - 22, 11, R[3]);
    img.rect(ax - 3, ay - 15, 7, 2, '#14181f'); img.rect(ax - 3, ay - 16, 7, 1, '#5a1018'); img.hline(ax - 3, ay - 11, 7, '#f2d9a8');
    img.hline(ax - 5, ay - 2, 11, '#2b2f36'); img.set(ax + 1, ay - 8, '#f2d9a8'); img.set(ax + 2, ay - 8, '#f2d9a8');
    return sprite(img.outline(-0.5), ax, ay - 3);
  });
}

// ---- bus stop. shelter facing: open side toward 's','n','e','w' (back wall opposite). Light box advert glows.
export function paintBusShelter(facing = 's') {
  return mm('shelter' + facing, () => {
    const ew = facing === 'e' || facing === 'w'; const LW = 70, DD = 29, H = 30, Wd = ew ? DD : LW, Dp = ew ? LW : DD;
    const R = ramp('#3a3f44'), img = new Img(Wd + 6, Dp + H + 8), gl = new Img(Wd + 6, Dp + H + 8), x0 = 3, gy0 = H + 4, gy1 = gy0 + Dp;
    const glassPix = (x, y, x1, y1) => { for (let j = y; j < y1; j++) for (let i = x; i < x1; i++) { const d = (i + j) % 7; img.set(i, j, d === 0 ? '#d6eef2' : d === 1 ? '#a6cbd6' : ((i + j) & 1) ? '#5f8798' : '#6f98a8'); } };
    // back wall of glass (and an end panel on the e/w versions), drawn first
    if (facing === 's') glassPix(x0 + 2, gy0 - H + 6, x0 + Wd - 2, gy0 + 1);
    if (facing === 'n') glassPix(x0 + 2, gy1 - H + 3, x0 + Wd - 2, gy1 + 1);
    if (facing === 'e') glassPix(x0 + 1, gy0 - H + 4, x0 + 4, gy1 - 1); if (facing === 'w') glassPix(x0 + Wd - 4, gy0 - H + 4, x0 + Wd - 1, gy1 - 1);
    // The three places run across the seat, 0.5 m back from the centre.
    const ax=(Wd+6)>>1,ay=gy0+(Dp>>1), sx=ax+(facing==='e'?-8:facing==='w'?8:0);
    const sy=ay+(facing==='s'?-8:facing==='n'?8:0)-6;
    for(let k=-4;k<=4;k++){
      const c=k===-4?'#c3cbd2':k%3===0?R[1]:R[3];
      if(ew)img.vline(sx+k,sy-20,40,c);else img.hline(sx-20,sy+k,40,c);
    }
    for(const s of [-16,16])img.rect(sx+(ew?0:s),sy+(ew?s:4),2,6,R[0]);
    // posts (front corners full height, back corners behind glass)
    for (const [px, gy] of [[x0 + 1, gy0 + 3], [x0 + Wd - 3, gy0 + 3], [x0 + 1, gy1 - 1], [x0 + Wd - 3, gy1 - 1]]) for (let y = 0; y < H; y++) { img.set(px, gy - y, R[3]); img.set(px + 1, gy - y, R[1]); }
    // Nearest light box. Keep the graphic and surround legible at night.
    if (!ew) {
      const bx=x0+Wd-13;
      img.rect(bx,gy0+2,9,24,'#2b2f36');img.rect(bx+1,gy0+3,7,21,'#e8f0f2');
      gl.rect(bx+1,gy0+3,7,21,'#544f49');
      img.rect(bx+2,gy0+6,5,6,'#c2593b');img.rect(bx+2,gy0+14,5,3,'#3f8f94');
    }
    const open = new Img(img.w,img.h);
    open.blit(img,0,0);
    // flat roof slab: thin, overhanging
    const rx0 = x0 - 1, rx1 = x0 + Wd + 1;
    for (let y = 0; y < Dp + 2; y++) for (let x = rx0; x < rx1; x++) { let c = '#6d7378'; if (y === 0 || x === rx0) c = '#8a939d'; else if (x === rx1 - 1 || y === Dp + 1) c = '#4a5058'; else if ((x + y * 3) % 17 === 0) c = '#5d656f'; img.set(x, gy0 - 1 - H + y, c); }
    for (let x = rx0; x < rx1; x++) { img.set(x, gy1 - H + 1, '#2f343c'); img.set(x, gy1 - H + 2, '#1f3a5f'); img.set(x, gy1 - H + 3, '#34486a'); img.set(x, gy1 - H + 4, '#14181f'); }
    for (let i = 0; i < Math.min(7, (rx1 - rx0 - 8) / 4); i++) img.set(rx0 + 6 + i * 4, gy1 - H + 3, '#f4f1ea');
    return sheet([img.outline(-.5),open.outline(-.5)],ax,ay,[gl,gl]);
  });
}
export function paintBusSign() {
  return mm('bussign', () => {
    const img = new Img(14, 44), R = ramp('#3a3f44'); for (let y = 12; y < 42; y++) { img.set(6, y, R[3]); img.set(7, y, R[1]); }
    img.disc(7, 8, 6, (x, y, nx, ny, d) => (d > 0.82 ? '#8f1a22' : nx + ny < -0.4 ? '#e8443c' : '#c8202a'));
    img.rect(4, 7, 7, 1, '#f4f1ea'); img.rect(5, 5, 5, 1, '#f4f1ea'); img.rect(5, 9, 5, 1, '#f4f1ea'); img.set(5, 7, '#c8202a'); img.set(9, 7, '#c8202a');
    img.hline(4, 41, 6, R[1]);
    return sprite(img.outline(-0.5), 7, 40);
  });
}

// ---- traffic lights (signal head on a pole, 3 m). frames: 0 red, 1 red+amber, 2 green, 3 amber, 4 all off. glow sheet aligned. facing: 'front' (lamps visible to the viewer) | 'back'
export function paintTrafficLight(facing = 'front') {
  return mm('tl' + facing, () => {
    const W = 14, H = 54, ax = 7, ay = 50, imgs = [], gls = [];
    const colours = { r: ['#e8443c', '#5a1a18'], a: ['#ffb43a', '#5a3d12'], g: ['#4fe08a', '#16402a'] };
    const states = [['r'], ['r', 'a'], ['g'], ['a'], []];
    for (const on of states) {
      const im = new Img(W, H), gl = new Img(W, H), R = ramp('#2b2f36');
      for (let y = 22; y < ay; y++) { im.set(ax - 1, y, R[3]); im.set(ax, y, R[2]); im.set(ax + 1, y, R[1]); } im.rect(ax - 3, ay - 3, 7, 3, R[1]); im.hline(ax - 3, ay - 3, 7, R[3]);
      im.rect(ax - 3, 4, 7, 18, '#14181f'); im.vline(ax - 3, 4, 18, '#3a3f52'); im.hline(ax - 3, 4, 7, '#3a3f52'); im.hline(ax - 4, 3, 9, '#5d656f'); // hood
      if (facing === 'front') ['r', 'a', 'g'].forEach((k, i) => { const y = 6 + i * 5, lit = on.includes(k); im.rect(ax - 1, y, 3, 3, colours[k][lit ? 0 : 1]); if (lit) { im.set(ax - 1, y, '#ffffff'); gl.rect(ax - 2, y - 1, 5, 5, colours[k][0]); } });
      im.rect(ax + 3, 10, 2, 10, '#14181f');
      imgs.push(im.outline(-0.4)); gls.push(gl);
    }
    return sheet(imgs, ax, ay, gls);
  });
}
// ---- Belisha beacon: black/white banded pole 2.7 m + amber globe. frames: 0 lit, 1 dim (blink between them)
export function paintBeacon() {
  return mm('belisha', () => {
    const W = 10, H = 48, ax = 5, ay = 45, imgs = [], gls = [];
    for (const lit of [true, false]) {
      const im = new Img(W, H), gl = new Img(W, H);
      for (let y = 8; y < ay; y++) { const band = Math.floor((ay - y) / 4) % 2; const c = band ? '#14181f' : '#f4f1ea'; im.set(ax - 1, y, c); im.set(ax, y, band ? '#252a36' : '#ffffff'); im.set(ax + 1, y, band ? '#14181f' : '#cfccc2'); }
      im.disc(ax, 5, 4, (x, y, nx, ny) => (lit ? (nx + ny < -0.3 ? '#fff0c2' : '#ffb43a') : (nx + ny < -0.3 ? '#c08a30' : '#8a5a1a')));
      if (lit) gl.disc(ax, 5, 4, '#ffb43a');
      im.hline(ax - 2, ay, 5, '#252a36'); imgs.push(im.outline(-0.5)); gls.push(gl);
    }
    return sheet(imgs, ax, ay, gls);
  });
}

export function paintBikeRack() {
  return mm('rack', () => {
    const im = new Img(32, 18), c = '#8a939d'; for (let i = 0; i < 3; i++) { const x = 4 + i * 10; im.vline(x, 6, 8, c); im.vline(x + 6, 6, 8, c); im.hline(x, 5, 7, '#c3cbd2'); im.hline(x + 1, 4, 5, '#c3cbd2'); im.hline(x, 14, 7, '#3d434b'); }
    return sprite(im.outline(-0.5), 16, 14);
  });
}
// ---- leaning bike, side view; facing e|w
export function paintBike(color = '#2a6f75', facing = 'e') {
  return mm('bike' + color + facing, () => {
    const im = new Img(24, 16), D = '#1b1b1b', C = color;
    for (const cx of [5, 18]) { im.ell(cx, 11, 4.4, 4.4, (x, y, nx, ny, d) => (d > 0.72 ? D : 0)); im.set(cx, 11, '#8a939d'); }
    im.line(5, 11, 10, 6, C); im.line(10, 6, 16, 6, C); im.line(5, 11, 11, 11, C); im.line(11, 11, 16, 6, C); im.line(10, 6, 11, 11, C); im.line(16, 6, 18, 11, C); im.line(16, 6, 15, 3, '#2b2f36'); im.hline(13, 3, 4, '#2b2f36'); im.hline(8, 5, 4, '#2b2f36');
    const o = im.outline(-0.5); return sprite(facing === 'e' ? o : o.flipH(), 12, 14);
  });
}

// ---- railings & fences. style park|prom|iron|picket. *_h tile: 16 wide run along x (bars every 4 px; post tile variant). *_v: run along z, seen edge-on (16 ground px long)
export function paintRailing(style = 'park', post = false) {
  return mm(`rail${style}${post}`, () => {
    const col = style === 'prom' ? '#2a6f75' : style === 'iron' ? '#1d1d1f' : '#25332e', R = ramp(col), H = 15, im = new Img(16, H + 4), ay = H + 2;
    for (const x of [1, 5, 9, 13]) { im.vline(x, ay - H + 1, H - 1, R[2]); im.set(x, ay - H, R[4]); }
    im.hline(0, ay - H + 2, 16, R[3]); im.hline(0, ay - H + 3, 16, R[1]); im.hline(0, ay - 3, 16, R[3]); im.hline(0, ay - 2, 16, R[1]);
    if (post) { im.rect(7, ay - H - 1, 3, H + 1, R[2]); im.vline(7, ay - H - 1, H + 1, R[3]); im.rect(6, ay - H - 2, 5, 2, R[3]); im.set(8, ay - H - 3, R[4]); }
    return sprite(im.outline(-0.45), 8, ay);
  });
}
export function paintRailingV(style = 'park') {
  return mm('railv' + style, () => {
    const col = style === 'prom' ? '#2a6f75' : style === 'iron' ? '#1d1d1f' : '#25332e', R = ramp(col), H = 15, im = new Img(7, 16 + H + 2);
    for (let y = 0; y < 16 + H; y++) { im.set(3, y + 1, y % 4 === 0 ? R[4] : R[3]); im.set(4, y + 1, R[1]); }
    for (let y = 0; y < 16; y += 8) { im.rect(2, y + 1 + 0, 3, 4, R[2]); im.set(3, y + 1, R[4]); }
    return sprite(im.outline(-0.45), 3, 16 + H + 1 - 1);
  });
}
export function paintFence(style = 'picket') {
  return mm('fence' + style, () => {
    const R = ramp(style === 'picket' ? '#ece6d8' : '#8c6040'), H = 12, im = new Img(16, H + 3), ay = H + 2;
    if (style === 'picket') for (let x = 0; x < 16; x += 4) { im.rect(x, ay - H + 1, 3, H - 1, R[3]); im.set(x + 1, ay - H, R[4]); im.set(x, ay - H + 1, R[4]); im.vline(x + 2, ay - H + 2, H - 2, R[1]); }
    else for (let x = 0; x < 16; x += 4) { im.rect(x, ay - H, 3, H, R[2]); im.vline(x, ay - H, H, R[3]); im.vline(x + 2, ay - H, H, R[0]); }
    im.hline(0, ay - 9, 16, R[1]); im.hline(0, ay - 4, 16, R[1]); im.hline(0, ay - 8, 16, R[0]); im.hline(0, ay - 3, 16, R[0]);
    return sprite(im.outline(-0.45), 8, ay);
  });
}
export function paintFenceV(style = 'picket') {
  return mm('fencev' + style, () => {
    const R = ramp(style === 'picket' ? '#ece6d8' : '#8c6040'), H = 12, im = new Img(6, 16 + H + 2);
    for (let y = 0; y < 16 + H; y++) { im.set(2, y + 1, y % 4 < 3 ? R[3] : R[1]); im.set(3, y + 1, R[1]); }
    return sprite(im.outline(-0.45), 2, 16 + H + 1);
  });
}

// ---- signs
export function paintStreetSign(name = 'High Street', side = 'blue') {
  return mm('sign' + name + side, () => {
    const im = new Img(26, 34), R = ramp('#3a3f44'); for (let y = 8; y < 32; y++) { im.set(12, y, R[3]); im.set(13, y, R[1]); }
    im.rect(1, 1, 24, 7, side === 'blue' ? '#1f3a5f' : '#f4f1ea'); im.hline(1, 1, 24, side === 'blue' ? '#4d6890' : '#fff'); im.rect(1, 7, 24, 1, '#14181f');
    for (let i = 0; i < Math.min(8, name.length); i++) if (name[i] !== ' ') im.rect(3 + i * 2 + (i > 3 ? 0 : 0), 3, 1, 3, side === 'blue' ? '#f4f1ea' : '#14181f');
    return sprite(im.outline(-0.5), 12, 32);
  });
}
export function paintSignpost() {
  return mm('finger', () => {
    const im = new Img(40, 44), R = ramp('#3a3f44'); for (let y = 6; y < 42; y++) { im.set(19, y, '#f4f1ea'); im.set(20, y, '#cfccc2'); im.set(21, y, '#8d8a86'); }
    for (const [y, dir, len] of [[8, 1, 17], [16, -1, 15], [24, 1, 12]]) { const x0 = dir > 0 ? 21 : 19 - len; im.rect(x0, y, len, 6, '#f4f1ea'); im.hline(x0, y, len, '#fff'); im.hline(x0, y + 5, len, '#cfccc2'); for (let i = 2; i < len - 3; i += 2) im.rect(x0 + i, y + 2, 1, 2, '#14181f'); const tipx = dir > 0 ? x0 + len : x0 - 1; im.set(tipx, y + 2, '#f4f1ea'); im.set(tipx, y + 3, '#f4f1ea'); }
    im.rect(17, 5, 7, 2, R[2]); im.rect(16, 41, 9, 3, R[1]);
    return sprite(im.outline(-0.5), 20, 41);
  });
}
export function paintABoard(seed = 0) {
  return mm('aboard' + seed, () => {
    const im = new Img(14, 22), W = ramp('#8c6040');
    for (let y = 0; y < 18; y++) { const hw = 3 + Math.floor(y * 0.22); for (let x = 7 - hw - 1; x <= 7 + hw; x++) im.set(x, 3 + y, x === 7 - hw - 1 ? W[3] : x === 7 + hw ? W[0] : '#2a3a34'); }
    for (const [x, y, w] of [[4, 6, 6], [4, 9, 5], [5, 12, 4], [4, 15, 6]]) im.hline(x, y, w, seed % 2 ? '#e9c98f' : '#f4f1ea');
    im.hline(5, 4, 4, '#f4f1ea');
    return sprite(im.outline(-0.5), 7, 20);
  });
}
// ---- cafe table + chairs, optional parasol (colour). A canopy of 8 wedges seen from above, valance on the south edge.
export function paintCafeTable(parasol = '#2a7f86') {
  return mm('cafe' + parasol, () => {
    const W = 50, H = 62, ax = 25, ay = 52, im = new Img(W, H);
    const ch = ramp('#2a6f75'), tb = '#e9e4da';
    for (const s of [-1, 1]) { const x = ax + s * 11; im.rect(x - 3, ay - 12, 7, 6, ch[2]); im.hline(x - 3, ay - 12, 7, ch[4]); im.rect(x - 3, ay - 6, 7, 3, ch[0]); im.vline(x - 2, ay - 3, 4, '#2b2f36'); im.vline(x + 3, ay - 3, 4, '#2b2f36'); im.rect(x - 3, ay - 20, 1, 8, ch[3]); im.rect(x + 3, ay - 20, 1, 8, ch[1]); }
    im.ell(ax, ay - 10, 8.5, 4.5, (x, y, nx, ny) => (nx + ny < -0.4 ? '#fff' : ny > 0.5 ? '#bdb7ab' : tb)); im.rect(ax - 1, ay - 5, 2, 5, '#2b2f36'); im.hline(ax - 4, ay, 9, '#2b2f36');
    if (parasol) {
      const cx = ax, cy = 22, r = 23, wedge = (a) => Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8);
      const P = ramp(parasol), cream = '#f1ebde';
      im.ell(cx, cy, r, r * 0.78, (x, y, nx, ny, d) => { const k = wedge(Math.atan2(ny, nx)); const c = k % 2 ? cream : parasol; let I = c; if (nx + ny > 0.55) I = shadeHex(c, -0.22); else if (nx + ny < -0.7) I = shadeHex(c, 0.2); if (d > 0.92) I = shadeHex(c, nx + ny > 0 ? -0.4 : -0.1); return I; });
      im.set(cx, cy, '#2b2f36'); im.set(cx, cy - 1, '#c9a646'); im.set(cx - 1, cy, P[4]);
      for (let a = -0.9; a <= 0.9; a += 0.18) { const x = Math.round(cx + Math.sin(a) * r * 0.97), y = Math.round(cy + Math.cos(a) * r * 0.76 + 1); im.set(x, y, Math.floor(a * 6) % 2 ? cream : parasol); }
    }
    return sprite(im.outline(-0.5), ax, ay - 1, { sortDy: 8 });
  });
}
