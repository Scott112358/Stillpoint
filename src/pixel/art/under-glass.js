import { traceLane } from '../../core/lanes.js';
// A miniature of the current street plan. Shared projection for buildings, people and picking.
import { makeCanvas } from './palette.js';
import { brushes, ivy, sage, lime, lilac, bells } from './botany.js';

export const tinyX = x => Math.round(180 + x * 0.64);
export const tinyY = z => Math.round(222 + z * 0.38);
const stone = ['#382e3b','#54404b','#855a4e','#af7f5c','#f3bf78'];

export function paintBottle(L, dark = false) {
  const { c, g } = makeCanvas(360, 400);
  const b = brushes(g, 2834);
  const { r, rect, dot, oval, line, spark, leaf, moss, fern, flowers } = b;
  const stops = (a, z, colours) => {
    const grd = g.createLinearGradient(0, a, 0, z);
    colours.forEach((col, i) => grd.addColorStop(i / (colours.length - 1), col));
    return grd;
  };
  const radius = y => {
    if (y < 67) return 95;
    if (y < 150) return 95 + 66 * (0.5 - 0.5 * Math.cos(Math.PI * (y - 67) / 83));
    if (y < 325) return 161;
    return 161 * Math.sqrt(Math.max(0, 1 - ((y - 325) / 58) ** 2));
  };
  // The shoulders curve into the neck, the foot is thick and pale.
  const glass = stops(45, 380, dark ? ['#12313d','#244557','#476080','#16484d','#173531'] :
    ['#174452','#438090','#f9c883','#dced98','#48764e','#212e2d']);
  for (let y = 50; y < 383; y++) {
    const v = radius(y);
    rect(180 - v, y, v * 2, 1, glass);
  }
  g.save(); g.beginPath();
  for (let y = 51; y < 382; y++) g.rect(181 - radius(y), y, 2 * radius(y) - 2, 1);
  g.clip();
  // A whole sky between the cork and the canopy.
  for (let i = 0; i < 138; i++) {
    const x = r.int(40, 320), y = r.int(72, 157);
    if (i % 14 === 0) spark(x, y, 2, '#fff5be'); else dot(x, y, '#fff5beaa');
  }
  for (let k = 5; k > 0; k--) oval(195, 144, 19 + k * 8, 19 + k * 8, '#ffdb7f16');
  oval(195, 144, 19, 19, dark ? '#fffadd' : '#fff7bd');
  for (let i = 0; i < 18; i++) {
    const x = r.int(80, 266), y = r.int(107, 161);
    rect(x, y, r.int(10, 45), 1, '#ffedbc85'); rect(x + 5, y - 2, r.int(5, 16), 2, '#fff2c145');
  }
  for (let k = 0; k < 3; k++) for (let x = 25; x < 335; x++) {
    const y = 163 + k * 10 + 6 * Math.sin(x * 0.089 + k * 3) - Math.abs(x - 180) * 0.19 + r.int(0, 3);
    rect(x, y, 1, 112, ['#5c8770','#396e57','#225548'][k]);
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = 180 + d * (102 + r.int(-8, 33)), y = 190 + i * 13;
      leaf(x, y, d * r.int(-62, 28), -r.int(72, 123), r.int(11, 24), d * r.int(-15, 25), [ivy, sage, lime][i % 3]);
    }
    fern(180 + d * 109, 193, -d * 65, -76, 13, lime);
    for (let i = 0; i < 6; i++) flowers(180 + d * r.int(86, 131), 201 + i * 9, r.int(48, 88), r.int(-20, 20), i % 2 ? lilac : bells);
  }
  // Accreted bands of earth, pebbles and roots under the waterline.
  rect(0, 270, 360, 120, '#1a2325');
  for (let i = 0; i < 470; i++) {
    const x = r.int(20, 340), y = r.int(318, 377), w = r.int(2, 10), h = r.int(2, 5);
    oval(x, y, w, h, '#172327'); oval(x, y - 1, w - 1, h - 1, r.pick(stone.slice(0, 3)));
    rect(x - w / 2, y - h, w / 2, 1, '#cd957667');
  }
  oval(180, 258, 193, 91, '#224636');
  for (let i = 0; i < 40; i++) moss(r.int(36, 318), r.int(178, 295), r.int(8, 26), r.int(6, 13), r.pick([ivy, lime]));
  // Sheltered bay with a copper sunset reflected off little ripples.
  oval(181, 299, 134, 42, stops(278, 343, ['#509a8b','#297984','#144351']));
  for (let i = 0; i < 390; i++) {
    const x = r.int(85, 275), y = r.int(286, 337);
    rect(x, y, r.int(1, 9), 1, Math.abs(x - 191) < r.int(2, 30) ? '#fbd483ad' : r.pick(['#b0efe28f','#1a505a','#ffecb452']));
  }
  for (let x = 47; x <= 313; x++) {
    const y = 280 - ((180 - x) ** 2 / 1600);
    rect(x, y - 98, 1, 106, '#7c994b');
    rect(x, y + 5, 1, 6, r.pick(stone.slice(0, 3)));
  }
  for (let i = 0; i < 1200; i++) dot(r.int(50, 310), r.int(176, 280), r.pick(['#344d37aa','#bfce5d','#527442']));
  for (const lane of [...L.ROADS, ...L.FOOTPATHS]) {
    for (const p of traceLane(L,lane,1)) {
      const x = tinyX(p.x), y = tinyY(p.z);
      if (lane.walk) rect(x - 1, y, 3, 2, '#f5d289');
      else rect(x - 2, y - 1, 5, 3, '#dcb670');
    }
  }
  rect(148, 284, 7, 38, '#8a5140');
  for (let y = 285; y <= 322; y += 2) rect(148, y, 7, 1, '#f8c072');
  for (let y = 288; y < 320; y += 7) for (const x of [147, 155]) { rect(x, y, 1, 6, '#482f32'); dot(x, y, '#fffab2', 2); }
  oval(144, 227, 12, 5, '#246773'); rect(138, 225, 7, 1, '#94d6bb');
  // Trees round the green and windswept hedges soften the edge of the plots.
  for (let i = 0; i < 32; i++) moss(54 + i * 8, 168 + r.int(-4, 3), r.int(6, 11), r.int(5, 9), i % 3 ? ivy : lime);
  for (const [x, y] of [[127,219],[137,206],[154,209],[166,229],[131,234],[216,210],[226,232],[114,257],[168,255],[221,272],[207,191],[279,251],[106,225]]) {
    oval(x + 1, y, 6, 2, '#325033'); rect(x - 1, y - 8, 3, 8, '#583632');
    moss(x, y - 10, 5, 4, r.pick([ivy, lime]));
  }
  for (const x of [243, 274]) {
    rect(x, 241, 23, 25, '#265966'); rect(x + 1, 242, 21, 23, '#418385');
    for (let a = 4; a < 20; a += 6) { rect(x + a, 246, 2, 11, '#b7764d'); oval(x + a + 3, 252, 1, 4, '#fff7ce'); }
  }
  const lights = [];
  const roofs = ['#ab4833', '#a43e30', '#bb6441', '#3b5968', '#58435a'];
  function cottage(x, y, w, h, roof, wall, clock = false) {
    const left = x - Math.floor(w / 2), top = y - h;
    oval(x + 3, y, w * 0.66, 3, '#2d473a9c');
    rect(left - 1, top, w + 2, h, '#402e31'); rect(left, top, w, h - 1, wall);
    rect(left + w - 4, top, 4, h - 1, '#a36548'); rect(left, top, w, 2, '#784037');
    rect(left + 3, top - 9, 3, 8, '#783b32'); rect(left + 2, top - 10, 5, 2, '#472d34');
    const pitch = Math.round(w * 0.35);
    for (let i = 0; i <= pitch; i++) {
      const a = Math.round((pitch - i) * 0.8), z = top - pitch + i;
      rect(left + a - 2, z, w - a * 2 + 4, 1, '#472834');
      rect(left + a - 1, z, w - a * 2 + 2, 1, i === 0 ? '#f0a252' : roof);
      if (i % 2 === 0) for (let j = left + a; j < left + w - a; j += 3) dot(j + i % 3, z, '#ffbc7055');
    }
    rect(left - 2, top + 1, w + 4, 1, '#4b2730');
    for (let j = left + 2; j < left + w - 2; j += 5) for (let k = top + 3; k < y - 3; k += 6) {
      rect(j - 1, k, 4, 4, '#513331'); rect(j, k, 2, 3, '#ffbe49'); dot(j, k, '#fffab2'); lights.push([j, k]);
    }
    rect(x - 1, y - 5, 4, 5, '#33383b'); dot(x, y - 3, '#fece75');
    if (clock) {
      rect(x - 6, top - 21, 13, 22, '#633831'); rect(x - 5, top - 21, 9, 21, '#e1af73');
      for (let a = 0; a < 16; a++) rect(x - (a >> 1), top - 36 + a, 1 + (a >> 1) * 2, 1, a % 3 === 0 ? '#28424b' : '#3c6769');
      oval(x, top - 13, 5, 5, '#3e3537'); oval(x, top - 13, 4, 4, '#ffecaa');
      line(x, top - 13, x, top - 16, '#352937'); line(x, top - 13, x + 2, top - 12, '#352937');
      rect(x, top - 40, 1, 6, '#552e2f'); spark(x, top - 40, 2, '#fff3af');
    }
  }
  const points = [];
  for (const p of [...L.PLACES, ...L.EXTRA_PLACES, ...L.RESIDENCES].sort((a, d) => a.z - d.z || a.x - d.x)) {
    const x = tinyX(p.x), y = tinyY(p.z + p.d / 2);
    const civic = p.id === 'townhall', w = civic ? 31 : Math.round(Math.max(11, Math.min(28, p.w * 0.86)));
    cottage(x, y, w, civic ? 17 : w < 14 ? 8 : 12, r.pick(roofs), r.pick(['#ffe1a1','#f3bf79','#e6915c','#d77f4d']), civic);
    if (p.type !== 'residence') points.push({ x, y: y - 6, p });
  }
  for (const p of L.OUTDOOR_PLACES) points.push({ x: tinyX(p.center.x), y: tinyY(p.center.z), p });
  cottage(151, 322, 15, 8, '#47616c', '#f3d296');
  for (const [x, y] of [[213,302],[102,294],[232,316]]) {
    rect(x - 6, y, 13, 2, '#713f3c'); rect(x - 4, y + 2, 9, 1, '#3a3646');
    rect(x, y - 12, 1, 12, '#4a3935');
    for (let k = 1; k < 10; k++) rect(x + 1, y - 12 + k, 1 + k * 0.62, 1, '#fff2c5');
  }
  for (const d of [-1, 1]) {
    const x = 180 + d * 127;
    for (let k = 0; k < 10; k++) moss(x + r.int(-4, 20), 201 + k * 12, 19, 11, k % 3 ? ivy : lime);
    fern(x, 302, -d * 46, -63, 10, lime);
    leaf(x, 310, d * 18, -95, 17, d * 12, sage);
    for (let i = 0; i < 13; i++) {
      const a = 180 + d * (126 - i * 7), y = 306 + i * 2;
      if (i < 6) flowers(a, y, r.int(29, 62), r.int(-6, 6), i % 3 ? bells : lilac);
      moss(a, y + 6, 17, 10, i % 3 ? lime : ivy);
    }
  }
  for (let i = 0; i < 19; i++) moss(70 + i * 12, 346 + r.int(-3, 4), 13, 6, r.pick([ivy, sage]));
  if (dark) {
    rect(0, 60, 360, 324, '#1220448c');
    oval(195, 137, 13, 13, '#f4f3c5');
    for (const [x, y] of lights) { oval(x, y, 4, 4, '#ffb34524'); rect(x, y, 2, 3, '#ffd987'); }
  }
  g.restore();
  finishGlass(b, radius, stops);
  return { canvas: c, points, lights };
}

function finishGlass(b, radius, stops) {
  const { r, rect, oval, dot, spark } = b;
  for (let y = 56; y < 383; y++) {
    const v = Math.round(radius(y));
    for (const d of [-1, 1]) {
      const x = 180 + v * d;
      rect(x - 2, y, 5, 1, '#152934'); rect(x - 1, y, 3, 1, '#82c9c7'); dot(x, y, '#f1ffeb');
      rect(x - d * 5 - 2, y, 5, 1, '#93ddd77a');
      if (v > 62) {
        const k = Math.round(Math.sin((y - 80) * 0.014) * 6);
        rect(x - d * (14 + k) - 4, y, 9, 1, '#bdefdf21');
        if (y > 86 && y < (d < 0 ? 183 : 138) || y > 251 && y < 329) rect(x - d * (12 + k), y, y % 72 < 58 ? 3 : 1, 1, '#e3fff8aa');
      }
    }
  }
  for (let i = 0; i < 64; i++) {
    const y = r.int(83, 333), x = 180 + r.pick([-1, 1]) * (radius(y) - r.int(8, 39)), k = r.int(1, 3);
    oval(x, y, k, k + 1, '#0c373e66'); oval(x, y, k, k, '#a5e1d46a'); dot(x - 1, y - 1, '#faffea');
  }
  for (const [x, y, k] of [[41,135,5],[325,258,4],[287,94,3],[66,361,3],[124,114,2]]) spark(x, y, k, '#ffffe8');
  oval(180, 65, 102, 10, '#82c7bc'); oval(180, 63, 101, 10, '#edffed'); oval(180, 61, 99, 10, '#387679');
  const cork = stops(18, 67, ['#eab36c','#c78945','#a05c35','#673629']);
  for (let y = 22; y < 61; y++) {
    const w = 96 - Math.floor((y - 22) * 0.21);
    rect(180 - w, y, 2 * w, 1, cork);
    for (let j = 0; j < 34; j++) rect(r.int(181 - w, 175 + w), y, r.int(1, 4), 1, r.pick(['#65322588','#ffdf887d']));
  }
  oval(180, 22, 96, 11, '#ffdc8d'); oval(180, 21, 94, 10, '#d89a54');
  for (let i = 0; i < 268; i++) {
    const x = r.int(-90, 90);
    rect(179 + x, 21 + r.int(-8, 8) * Math.sqrt(1 - x * x / 8200), r.int(1, 4), 1, r.pick(['#f5c978','#b5794b']));
  }
  for (const y of [51, 62]) {
    for (let x = -102; x <= 102; x++) {
      const a = Math.round(7 * Math.sqrt(1 - (x / 102) ** 2));
      rect(180 + x, y + a, 1, 3, '#b6e4ccbf'); dot(180 + x, y + a, '#fcffd9');
    }
  }
  rect(78, 51, 5, 13, '#e5fff4'); rect(277, 51, 5, 13, '#9bc5bd');
  spark(101, 56, 4, '#fffedd');
}
