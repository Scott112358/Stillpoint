// props-acts.js: props and particles for the activities module (src/activities/).
// Pure painters: Img from tiles-img.js, no ctx/THREE/Math.random. 1 m = 16 px on the ground, 12 px of height.
// Every function returns { canvas, w, h, ax, ay, glow?, frames? } and is memoised by its arguments.
//   paintActProp(kind, opt) -> sprite (or a sheet with `frames` for animated kinds)
//   kinds (anchor = ground centre of the footprint unless noted):
//     puff {r}          soft steam/smoke puff of radius r px (1..6), anchor = centre
//     drop              water streak 1x5 (frame 0) and a hanging bead with a glint (frame 1), anchor = centre
//     showerhead        chrome riser + head on a wall, anchor = the floor below it
//     curtain           drawn across the bath while showering, anchor = rail foot centre
//     ring {r}          splash / ripple ellipse outline, anchor = centre (flat: draw with bias < 0)
//     pan {food}        frying pan seen from above, 2 frames (sizzle). food: eggs | sausages | beans | toast | fish
//     zzz | note | coin | stone | bread | heart | sparkle | dart | card    tiny particles, anchor = centre
//     phonebox_front    the K6 front face with its 18 panes cut out (draw over a player standing inside the box);
//                       same canvas size and anchor as props-street paintPhoneBox
//     piano             upright piano, 2 m x 0.6 m x 1.3 m, keyboard on the south face
//     dartboard         wall board, anchor = bottom centre of the backing (hang it with y elevation)
//     claw              claw machine 1 x 1 x 1.9 m, 2 frames (marquee chase), glow
//     telescope         coin-op seafront binoculars on a post
//     rod               fishing rod + line + float from a player facing down: anchor = the player's feet,
//                       3 frames (float up, float down, bite)
//     gull              gull seen from above, 3 frames (wings up / level / down), anchor = centre
//     hat               upturned flat cap with coins in it
//     candles           votive stand with 12 tea-lights (unlit), anchor = ground centre
//     flame {votive}    six flicker frames anchored to one wick on the stand
//     rope              bell rope with a red, white and blue sally, 2 frames (rest, pulled), anchor = the floor point
//     board             noticeboard on two legs with pinned notices
//     ice               ice-cream cone held up (for the gull steal), anchor = centre
//     fish {kind}       mackerel | crab | boot, held up, anchor = centre
import { Img, sprite } from './tiles-img.js';
import { box, cyl, ramp } from './props-kit.js';

const memo = new Map(); const mm = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const sheetOf = (imgs, ax, ay, glows) => {
  const fw = imgs[0].w, fh = imgs[0].h, all = new Img(fw * imgs.length, fh), gl = glows ? new Img(fw * imgs.length, fh) : null;
  imgs.forEach((im, i) => { all.blit(im, i * fw, 0); if (gl && glows[i]) gl.blit(glows[i], i * fw, 0); });
  return { canvas: all.toCanvas(), w: all.w, h: fh, ax, ay, frames: imgs.map((_, i) => ({ x: i * fw, y: 0, w: fw, h: fh })), glow: gl ? gl.toCanvas() : undefined };
};
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function paintActProp(kind, opt = {}) {
  const k = kind + JSON.stringify(opt);
  return mm(k, () => (P[kind] ? P[kind](opt) : P.coin()));
}

// Both sheets are drawn at the stand's ground anchor. The atlas can
// crop either one without disturbing their registration by a pixel.
const standX=16,standY=21;
export const wick=i=>({x:3+5*(i%6),y:i<6?6:14});
// Pixel centre of the white heart, two rows above the wick. The ground
// projection strips the kerb height (elev(.15) is zero) from both sheets.
export function flameLight(i){
  const p=wick(i);
  return {x:(p.x-standX+.5)/16,z:(p.y-standY-2+.5)/16};
}
const P = {
  puff({ r = 3 }) {
    r = Math.max(1, Math.min(6, r | 0)); const n = r * 2 + 3, im = new Img(n, n), c = (n - 1) / 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - c, (y - c) * 1.1) / (r + 0.6); if (d > 1) continue;
      if (d > 0.72 && BAY[(y & 3) * 4 + (x & 3)] > 7) continue; // ragged dithered rim
      im.set(x, y, d < 0.4 && x < c && y < c ? '#ffffff' : d > 0.8 ? '#cfdcdd' : '#eef3f2');
    }
    return sprite(im, c | 0, c | 0);
  },
  drop() {
    const a = new Img(3, 5), b = new Img(3, 3);
    a.set(1, 0, '#ffffff'); a.set(1, 1, '#d6f0fa'); a.set(1, 2, '#9fd3e0'); a.set(1, 3, '#5f9fb8'); a.set(1, 4, '#3f7f98');
    b.set(1, 0, '#ffffff'); b.set(0, 1, '#bfe6f0'); b.set(1, 1, '#e6f6fb'); b.set(2, 1, '#4f8fa8'); b.set(1, 2, '#3f7f98');
    return sheetOf([a, b], 1, 2);
  },
  showerhead() {
    const im = new Img(10, 30), c = ['#5d656f', '#8a939d', '#c3cbd2', '#ffffff'];
    for (let y = 6; y < 28; y++) { im.set(4, y, c[2]); im.set(5, y, c[0]); }
    im.rect(2, 2, 6, 3, c[1]); im.hline(2, 2, 6, c[3]); im.hline(2, 4, 6, c[0]); im.set(4, 5, c[1]); im.set(5, 5, c[0]);
    im.rect(3, 27, 4, 2, c[1]); im.set(3, 27, c[3]);
    return sprite(im.outline(-0.5), 5, 28);
  },
  curtain() {
    const im = new Img(32, 28), rail = '#c3cbd2';
    im.hline(1, 1, 30, rail); im.hline(1, 2, 30, '#8a939d');
    for (let x = 1; x < 31; x++) {
      const fold = (x-1)%5;
      im.vline(x,3,fold<2?24:23,['#2f6f7a','#6fb3b0','#9bccc7','#f6f1e6','#6fb3b0'][fold]);
      if (!fold) im.set(x,3,'#8a939d');
    }
    return sprite(im.outline(-0.5), 16, 26);
  },
  ring({ r = 4 }) {
    const w = r * 2 + 3, h = r + 3, im = new Img(w, h), cx = w / 2 - 0.5, cy = h / 2 - 0.5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot((x - cx) / (r + 0.5), (y - cy) / (r / 2 + 0.6)); if (d > 0.78 && d <= 1.05) im.set(x, y, y < cy ? '#e6f6fb' : '#bfe6f0'); }
    return sprite(im, w >> 1, h >> 1);
  },
  pan({ food = 'eggs' }) {
    const fr = [0, 1].map((f) => {
      const im = new Img(20, 14), m = ['#1d1f24', '#2a2e35', '#3d434b', '#5d656f'];
      im.disc(7, 7, 6.2, (x, y, nx, ny) => (nx + ny < -0.9 ? m[3] : nx + ny > 0.9 ? m[0] : m[1])); im.disc(7, 7, 4.6, () => m[2]);
      for (let i = 0; i < 6; i++) { im.set(13 + i, 7, '#3a2216'); im.set(13 + i, 8, '#22140c'); }
      const F = {
        eggs: () => { for (const [x, y] of [[5, 6], [9, 8]]) { im.disc(x, y, 1.8, () => '#fbf6ea'); im.set(x, y, '#f2b632'); im.set(x + 1, y, '#e09a1a'); } },
        sausages: () => { for (const y of [5, 7, 9]) { im.hline(4, y, 6, '#9a4a2a'); im.set(4, y, '#c2693a'); im.set(9, y, '#6e3326'); } },
        beans: () => { im.disc(7, 7, 3.4, () => '#c2442a'); for (const [x, y] of [[6, 6], [8, 7], [7, 9], [5, 8]]) im.set(x, y, '#e2603e'); },
        toast: () => { im.rect(4, 4, 6, 6, '#d9a35c'); im.hline(4, 4, 6, '#f0c886'); im.rect(5, 5, 4, 4, '#f2d470'); },
        fish: () => { im.hline(3, 7, 8, '#5f8798'); im.hline(4, 6, 6, '#8fbccb'); im.hline(4, 8, 6, '#3d5f6e'); im.set(11, 6, '#5f8798'); im.set(11, 8, '#5f8798'); },
      };
      (F[food] || F.eggs)();
      if (f) { im.set(3, 9, '#fbf6ea'); im.set(10, 4, '#fbf6ea'); } else { im.set(4, 3, '#fbf6ea'); im.set(11, 10, '#fbf6ea'); }
      return im;
    });
    return sheetOf(fr, 7, 7);
  },
  zzz() { const im = new Img(5, 5); im.hline(0, 0, 5, '#cfe3ff'); for (let i = 1; i < 4; i++) im.set(4 - i, i, '#cfe3ff'); im.hline(0, 4, 5, '#9fb8ff'); return sprite(im, 2, 2); },
  note() { const im = new Img(5, 7); im.vline(3, 0, 6, '#252a36'); im.set(4, 0, '#252a36'); im.set(4, 1, '#252a36'); im.rect(1, 5, 3, 2, '#252a36'); im.set(1, 5, '#e9c98f'); return sprite(im, 2, 3); },
  coin() { const im = new Img(3, 3); im.rect(0, 0, 3, 3, '#d2a656'); im.set(0, 0, 0); im.set(2, 2, 0); im.set(0, 1, '#f8e6bc'); im.set(1, 0, '#f8e6bc'); im.set(2, 1, '#a8803a'); return sprite(im, 1, 1); },
  stone() { const im = new Img(6, 5); im.rect(1, 1, 4, 3, '#8a8f96'); im.hline(1, 1, 3, '#d6dbe0'); im.set(1, 2, '#c3cbd2'); im.hline(1, 3, 4, '#5d656f'); im.set(4, 2, '#6d7378'); return sprite(im.outline(-0.6), 3, 2); },
  bread() { const im = new Img(5, 4); im.rect(1, 1, 3, 2, '#d9a35c'); im.set(1, 1, '#f6e1b0'); im.set(2, 1, '#f0c886'); im.hline(1, 2, 3, '#b8823e'); return sprite(im.outline(-0.6), 2, 2); },
  heart() { const im = new Img(5, 5); im.set(1, 0, '#e85d4a'); im.set(3, 0, '#e85d4a'); im.hline(0, 1, 5, '#e85d4a'); im.hline(0, 2, 5, '#c2442a'); im.hline(1, 3, 3, '#c2442a'); im.set(2, 4, '#9b2f22'); im.set(1, 1, '#f6c9c6'); return sprite(im, 2, 2); },
  sparkle() { const im = new Img(5, 5); im.hline(0, 2, 5, '#fff2c0'); im.vline(2, 0, 5, '#fff2c0'); im.set(2, 2, '#ffffff'); return sprite(im, 2, 2); },
  dart() { const im = new Img(2, 4); im.vline(0, 0, 3, '#c3cbd2'); im.set(1, 2, '#e85d4a'); im.set(0, 3, '#e85d4a'); im.set(1, 3, '#2a7f86'); return sprite(im, 0, 0); },
  card() { const im = new Img(6, 4); im.rect(0, 0, 6, 4, '#f6f1e6'); im.hline(0, 3, 6, '#cbbb9c'); im.rect(4, 0, 2, 2, '#c2442a'); im.hline(1, 1, 2, '#8a939d'); return sprite(im, 3, 2); },
  phonebox_front() {
    const R = ramp('#c8202a'), W = 26, HH = 34, D = 17, im = new Img(W, HH + D + 6), x0 = 4, w = 17, gy1 = HH + 2 + D, fy = gy1 - HH + 2;
    for (let y = gy1 - HH; y < gy1; y++) for (let x = x0; x < x0 + w; x++) im.set(x, y, y > gy1 - 3 ? R[0] : x === x0 ? R[2] : x >= x0 + w - 3 ? R[0] : R[1]);
    im.rect(x0 + 2, fy - 1, w - 4, 4, R[0]); im.hline(x0 + 3, fy, w - 6, '#fff4dc'); im.hline(x0 + 3, fy + 1, w - 6, '#f0dfb6');
    for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) im.rect(x0 + 2 + c * 4, fy + 4 + r * 4, 3, 3, 0);
    for (let r = 0; r <= 6; r++) im.hline(x0 + 1, fy + 3 + r * 4, 13, R[2]);
    im.set(x0 + w - 4, fy + 16, '#e9c98f'); im.set(x0 + w - 4, fy + 17, '#a8803a');
    const g = new Img(W, HH + D + 6); g.hline(x0 + 3, fy, w - 6, '#fff4dc'); g.hline(x0 + 3, fy + 1, w - 6, '#fff4dc');
    return { ...sprite(im, x0 + w / 2 | 0, gy1 - D / 2 | 0), glow: g.toCanvas() };
  },
  piano() {
    const im = new Img(36, 34), wd = ramp('#4a2a1c'), gy0 = 16, gy1 = 26;
    box(im, 2, gy0, 34, gy1, 16, wd);
    im.rect(4, gy1 - 9, 28, 3, '#f6f1e6'); for (let x = 4; x < 32; x += 2) im.set(x, gy1 - 9, (x % 7) === 1 ? '#f6f1e6' : '#1d1d1f'); im.hline(4, gy1 - 6, 28, '#2a1a12');
    im.rect(14, gy1 - 15, 8, 4, '#f3ede2'); im.hline(14, gy1 - 15, 8, '#ffffff'); for (const x of [5, 30]) { im.set(x, gy1 - 15, '#e9c98f'); im.set(x, gy1 - 16, '#fff2c0'); }
    for (const x of [4, 31]) im.vline(x, gy1 - 5, 5, wd[0]);
    return sprite(im.outline(-0.5), 18, (gy0 + gy1) / 2 | 0);
  },
  oche() {
    const im = new Img(26, 6);
    im.rect(0, 1, 26, 4, '#38211a');
    im.rect(1, 1, 24, 2, '#d4a465');
    im.hline(1, 1, 24, '#ffebbd');
    for (const x of [2, 23]) im.set(x, 2, '#704329');
    im.rect(12, 0, 2, 4, '#fff6db');
    return sprite(im, 13, 2);
  },
  dartboard() {
    const im = new Img(18, 18), c = 8.5;
    im.rect(0, 0, 18, 18, '#2a1a12'); im.hline(0, 0, 18, '#4a2a1c');
    for (let y = 1; y < 17; y++) for (let x = 1; x < 17; x++) {
      const dx = x - c, dy = y - c, d = Math.hypot(dx, dy); if (d > 7.6) continue; const seg = Math.floor((Math.atan2(dy, dx) + Math.PI) / (Math.PI / 10)) & 1;
      im.set(x, y, d < 1.2 ? '#c2442a' : d < 2.2 ? '#3f7a45' : d > 6.4 ? (seg ? '#c2442a' : '#3f7a45') : d > 3.8 && d < 4.8 ? (seg ? '#3f7a45' : '#c2442a') : seg ? '#1d1d1f' : '#f0e6c8');
    }
    return sprite(im.outline(-0.5), 9, 17);
  },
  claw() {
    const fr = [0, 1].map((f) => {
      const im = new Img(22, 42), gl = new Img(22, 42), R = ramp('#5b3a6b'), gy0 = 24, gy1 = 39;
      box(im, 3, gy0, 19, gy1, 23, R);
      im.rect(5, gy1 - 21, 12, 10, '#2d4a5e'); for (let x = 5; x < 17; x++) im.set(x, gy1 - 21, '#8fbccb');
      for (const [x, c] of [[6, '#f06aa0'], [9, '#f2b632'], [12, '#6fa8dc'], [14, '#e85d4a']]) { im.rect(x, gy1 - 14, 2, 2, c); im.set(x, gy1 - 14, '#fff2d6'); }
      im.vline(11, gy1 - 21, 4, '#c3cbd2'); im.set(10, gy1 - 17, '#c3cbd2'); im.set(12, gy1 - 17, '#c3cbd2');
      im.rect(4, gy1 - 25, 14, 4, '#f2b632'); for (let x = 5; x < 17; x++) { const on = ((x + f) & 1) === 0; im.set(x, gy1 - 24, on ? '#fff2d6' : '#e85d4a'); gl.set(x, gy1 - 24, on ? '#fff2d6' : '#ff7aa8'); }
      im.rect(13, gy1 - 8, 3, 2, '#1d1d1f'); im.set(7, gy1 - 8, '#e85d4a'); im.set(8, gy1 - 8, '#e85d4a');
      return [im.outline(-0.5), gl];
    });
    return sheetOf(fr.map((x) => x[0]), 11, 31, fr.map((x) => x[1]));
  },
  telescope() {
    const im = new Img(14, 26), m = ramp('#2a6f75');
    cyl(im, 7, 23, 2, 12, m); im.rect(2, 7, 10, 5, m[2]); im.hline(2, 7, 10, m[4]); im.hline(2, 11, 10, m[0]);
    im.rect(3, 12, 3, 3, m[1]); im.rect(8, 12, 3, 3, m[1]); im.set(4, 13, '#8fbccb'); im.set(9, 13, '#8fbccb'); im.set(6, 9, '#d2a656'); im.set(7, 9, '#a8803a');
    return sprite(im.outline(-0.5), 7, 23);
  },
  rod() {
    const fr = [0, 1, 2].map((f) => {
      const im = new Img(30, 84), ax = 5, ay = 20, tipX = 25, tipY = 2;
      for (let i = 0; i <= 20; i++) { const x = Math.round(ax + 2 + (tipX - ax - 2) * i / 20), y = Math.round(ay - 12 + (tipY - ay + 12) * i / 20); im.set(x, y, i < 5 ? '#3a2216' : '#8c6040'); }
      const fy = 70 + (f === 1 ? 1 : 0) + (f === 2 ? 3 : 0);
      for (let y = tipY + 1; y < fy - 1; y++) im.set(tipX + (f === 2 ? Math.round((y - tipY) / 30) : 0), y, (y & 1) ? '#e6e2d8' : '#cfcac0');
      if (f === 2) { im.hline(tipX - 2, fy, 7, '#e6f6fb'); im.hline(tipX - 3, fy + 1, 9, '#bfe6f0'); }
      else { im.set(tipX, fy - 2, '#e85d4a'); im.set(tipX, fy - 1, '#e85d4a'); im.set(tipX, fy, '#f3ede2'); im.hline(tipX - 2, fy + 1, 5, '#bfe6f0'); }
      return im;
    });
    return sheetOf(fr, 5, 20);
  },
  gull() {
    const fr = [0, 1, 2].map((f) => {
      const im = new Img(15, 9), wy = f === 0 ? 1 : f === 1 ? 3 : 5;
      for (let i = 0; i < 6; i++) { im.set(1 + i, wy + Math.round(i * (3 - wy) / 6), i < 2 ? '#252a36' : '#b3bcc6'); im.set(13 - i, wy + Math.round(i * (3 - wy) / 6), i < 2 ? '#252a36' : '#b3bcc6'); }
      im.rect(5, 3, 5, 3, '#f6f6f2'); im.hline(5, 3, 5, '#ffffff'); im.hline(5, 5, 5, '#d6dbe0'); im.rect(6, 6, 3, 2, '#e8e8e2'); im.set(7, 2, '#f6f6f2'); im.set(7, 1, '#f2b632');
      return im.outline(-0.5);
    });
    return sheetOf(fr, 7, 4);
  },
  hat() { const im = new Img(12, 7), c = ramp('#5a4a3a'); im.ell(6, 3, 5.4, 2.6, (x, y, nx, ny) => (ny < -0.3 ? c[3] : c[2])); im.ell(6, 3, 3.6, 1.6, () => c[0]); im.set(5, 3, '#d2a656'); im.set(7, 3, '#c3cbd2'); im.set(6, 2, '#d2a656'); return sprite(im.outline(-0.5), 6, 3); },
  candles() {
    const im=new Img(32,30);
    for(const x of [3,26]){
      im.rect(x,18,2,9,'#25252a');im.hline(x-1,27,4,'#1b1b21');
      im.vline(x,20,6,'#565055');im.hline(x,24,2,'#c39f57');
    }
    for(const y of [8,16]){
      im.rect(1,y,30,6,'#242125');im.rect(2,y,28,4,'#514446');
      im.hline(1,y+4,30,'#aa7543');im.hline(1,y+5,30,'#422d29');
    }
    for(let i=0;i<12;i++){
      const {x,y}=wick(i);
      im.rect(x-2,y+3,5,2,'#5c351c');im.hline(x-1,y+3,3,'#dbac59');
      im.rect(x-1,y+1,3,2,'#f0d6a2');im.vline(x+1,y+1,2,'#bda279');
      im.hline(x-1,y+1,3,'#fff3ce');im.set(x,y,'#3c241b');
    }
    im.rect(11,21,10,5,'#82532d');im.rect(12,21,8,4,'#d1a453');
    im.hline(14,22,4,'#412d1b');im.hline(12,24,8,'#a97832');
    return sprite(im.outline(-.55),standX,standY);
  },
  flame({votive}) {
    const p=votive==null?{x:standX,y:standY}:wick(votive);
    const fr=[],gl=[];
    for(const [lean,tip] of [[0,1],[-1,0],[-1,1],[0,2],[1,1],[0,0]]){
      const im=new Img(5,6),g=new Img(5,6);
      // The tip leans in the draught, the white heart hugs the wick.
      im.vline(2+lean,tip,3-tip,'#ff8423');
      im.hline(1,2,3,'#ff9622');im.hline(1,4,3,'#ffb125');
      im.hline(0,3,5,'#f46a19');im.hline(1,3,3,'#ffe15a');
      im.vline(2,2,3,'#ffffdf');im.set(2,5,'#ffd148');
      g.hline(1,3,3,'#ffa839');g.vline(2,tip+1,5-tip,'#fff4af');
      fr.push(im);gl.push(g);
    }
    return sheetOf(fr,2+standX-p.x,5+standY-p.y,gl);
  },
  rope() {
    const fr = [0, 1].map((f) => {
      const im = new Img(7, 64), top = 0, sallyY = 34 + f * 8;
      for (let y = top; y < 60 + f * 2; y++) im.set(3, y, (y & 1) ? '#c9b38a' : '#a89270');
      for (let y = sallyY; y < sallyY + 9; y++) { const band = Math.floor((y - sallyY) / 3); const c = band === 0 ? '#c8202a' : band === 1 ? '#f3ede2' : '#2b4a8a'; im.rect(2, y, 3, 1, c); im.set(2, y, '#ffffff'); }
      return im.outline(-0.5);
    });
    return sheetOf(fr, 3, 63);
  },
  board() {
    const im = new Img(30, 34), wd = ramp('#6b4530');
    for (const x of [3, 25]) { im.rect(x, 12, 2, 20, wd[1]); im.set(x, 12, wd[3]); }
    im.rect(1, 0, 28, 18, wd[1]); im.rect(2, 1, 26, 16, '#c9a06a'); im.hline(1, 0, 28, wd[3]);
    for (const [x, y, w, h, c] of [[3, 2, 7, 8, '#f6f1e6'], [11, 3, 6, 6, '#f2b632'], [18, 2, 8, 7, '#e8f0f6'], [4, 11, 8, 5, '#f6c9c6'], [14, 10, 5, 6, '#d6e3cf'], [21, 10, 6, 6, '#f6f1e6']]) {
      im.rect(x, y, w, h, c); im.set(x + (w >> 1), y, '#c2442a'); for (let j = 2; j < h - 1; j += 2) im.hline(x + 1, y + j, w - 2, '#8a939d');
    }
    return sprite(im.outline(-0.5), 15, 31);
  },
  ice() { const im = new Img(5, 8); im.rect(1, 0, 3, 3, '#f6e7d0'); im.set(1, 0, '#ffffff'); im.set(2, 0, '#7a4a2a'); for (let y = 3; y < 8; y++) { const w = Math.max(1, 4 - (y - 3)); im.hline(2 - (w >> 1), y, w, (y & 1) ? '#d9a35c' : '#b8823e'); } return sprite(im.outline(-0.5), 2, 4); },
  fish({ kind = 'mackerel' }) {
    const im = new Img(12, 7);
    if (kind === 'crab') { im.ell(6, 4, 3.5, 2.2, () => '#d0503a'); im.set(5, 3, '#f2ab83'); for (const x of [1, 10]) { im.set(x, 2, '#c2442a'); im.set(x, 3, '#c2442a'); } im.set(5, 2, '#1d1d1f'); im.set(7, 2, '#1d1d1f'); }
    else if (kind === 'boot') { im.rect(3, 0, 4, 5, '#3a3226'); im.rect(3, 4, 8, 3, '#3a3226'); im.hline(3, 0, 4, '#5a4a3a'); im.hline(4, 5, 6, '#22201a'); }
    else { im.hline(1, 3, 9, '#5f8798'); im.hline(2, 2, 7, '#3f6f7a'); im.hline(2, 4, 7, '#c3cbd2'); for (let x = 3; x < 8; x += 2) im.set(x, 2, '#1d3a44'); im.set(9, 2, '#5f8798'); im.set(10, 1, '#5f8798'); im.set(10, 4, '#5f8798'); im.set(2, 3, '#1d1d1f'); }
    return sprite(im.outline(-0.5), 6, 3);
  },
};
