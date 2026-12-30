// Small shared sheets. The flowers, crockery and laundry pick up the colours of the house.
import { Pix, ramp } from './buildings-kit.js';

const ink = '#3e3434', ivory = '#fff2cf', timber = '#945635', honey = '#db9a55';
const fabric = ['#28787c', '#b94d59', '#df953b', '#6b6692', '#53754e', '#507aa6'];
function sheet(w, h, ax, ay, n, paint) {
  const P = new Pix(w * n, h), G = new Pix(w * n, h), frames = [];
  for (let f = 0; f < n; f++) {
    paint(P, G, f * w, f);
    frames.push({ x: f * w, y: 0, w, h, ax, ay });
  }
  return { canvas: P.toCanvas(), glow: G.any() ? G.toCanvas() : null, w, h, ax, ay, frames };
}

function flowers(P, x, y, seed, trailing) {
  const C = ramp(fabric[seed % 6]);
  for (let i = -10; i <= 10; i++) {
    const a = Math.abs(i), h = (i * i + seed * 3 + 3) % 5;
    const py = y - 3 - h + Math.round(a * a / (trailing ? 13 : 30));
    P.vline(x + i, py, 4 + h, '#224332');
    P.vline(x + i, py, 2 + (a % 2), i % 3 ? '#498451' : '#8fae47');
    if ((i + seed) % 3 === 0) {
      P.rect(x + i - 1, py - 1, 3, 3, i % 2 ? C[3] : '#ed8792');
      P.set(x + i, py, ivory); P.set(x + i - 1, py + 2, C[1]);
    }
  }
}

export function smallLight(phone) {
  if (phone) return sheet(4,6,2,4,1,(P,G)=>{
    P.rect(0,0,4,6,ink); P.rect(1,1,2,4,'#8db7c8'); G.rect(1,1,2,3,'#d8f6ff');
  });
  return sheet(9,18,4,17,1,(P,G)=>{
    P.rect(3,6,3,11,ink); P.rect(1,15,7,2,ink); P.rect(1,2,7,8,ink);
    P.rect(3,0,3,3,ink); P.rect(2,4,5,5,honey); G.rect(2,4,5,5,'#ffcc73');
    G.rect(3,5,3,3,ivory);
  });
}

export function basket(seed) {
  return sheet(25, 27, 12, 0, 1, P => {
    P.hline(4, 0, 9, ink);
    for (let y = 0; y < 13; y++) {
      const dx = Math.round(y * 0.43);
      P.set(12 - dx, y, ink); P.set(12 + dx, y, ink);
    }
    P.rect(5, 13, 15, 5, ink); P.rect(7, 18, 11, 2, ink);
    P.rect(6, 14, 13, 3, timber); P.hline(8, 18, 9, honey);
    for (let i = 7; i < 19; i += 3) P.vline(i, 14, 3, honey);
    flowers(P, 12, 13, seed, true);
  });
}

export function patio(kind, seed) {
  const C = ramp(fabric[seed % 6]);
  return sheet(68, 44, 34, 40, kind === 'line' ? 4 : 1, (P, G, x, f) => {
    if (kind === 'line') {
      for (const a of [x + 3, x + 63]) {
        P.rect(a, 7, 3, 33, ink); P.vline(a + 1, 7, 32, honey); P.hline(a - 1, 7, 5, timber);
      }
      for (let i = 0; i < 60; i++) P.set(x + 4 + i, 10 + Math.round(Math.sin(i * Math.PI / 60) * 4), '#554539');
      // The fourth frame is the empty line on wet days.
      if (f === 3) return;
      for (let i = 0; i < 4; i++) {
        const a = x + 11 + i * 13, b = i === 0 || i === 3 ? 12 : 14;
        const R = i === 0 ? C : ramp(i === 1 ? '#ece4cf' : i === 2 ? '#718caa' : '#db8e7c');
        const h = [13, 17, 11, 9][i];
        for (let y = 0; y < h; y++) {
          const u = a + Math.round(Math.sin(y / 5) * (f - 1) * 2);
          P.hline(u, b + y, 9, R[y === h - 1 ? 1 : 2]); P.set(u, b + y, R[3]); P.set(u + 7, b + y, R[1]);
          if (i === 2 && y % 4 === 2) P.hline(u, b + y, 9, ivory);
          if (i === 0 && y < 5) { P.hline(u - 2, b + y, 2, R[2]); P.hline(u + 9, b + y, 2, R[1]); }
        }
        P.vline(a + 1, b - 1, 3, timber); P.vline(a + 7, b - 1, 3, honey);
      }
    } else if (kind === 'table') {
      for (const i of [6, 48]) {
        for (const j of [0, 12]) P.rect(x + i + j, 12, 2, 26, ink);
        for (let j = 0; j < 3; j++) P.rect(x + i, 13 + j * 3, 14, 2, C[2]);
        P.rect(x + i, 24, 14, 7, C[1]); P.rect(x + i, 24, 14, 5, C[3]);
      }
      for (const i of [23, 42]) P.rect(x + i, 24, 3, 15, timber);
      P.rect(x + 19, 13, 30, 17, C[1]); P.rect(x + 19, 13, 30, 14, ivory);
      for (let i = 0; i < 30; i += 5) P.vline(x + 19 + i, 13, 14, C[3]);
      for (let i = 0; i < 14; i += 5) P.hline(x + 19, 13 + i, 30, C[3]);
      for (const i of [23, 39]) { P.rect(x + i, 18, 5, 5, '#875a46'); P.rect(x + i, 17, 5, 5, ivory); P.hline(x + i + 1, 18, 3, timber); }
      P.rect(x + 31, 12, 5, 7, '#568e88'); P.vline(x + 33, 7, 6, '#455034'); P.rect(x + 31, 6, 5, 4, '#ed765a');
    } else {
      P.rect(x + 5, 25, 58, 13, ink); P.rect(x + 6, 26, 56, 11, '#714533');
      P.rect(x + 6, 31, 56, 5, timber); P.hline(x + 6, 31, 56, honey);
      for (const i of [7, 33, 59]) P.rect(x + i, 30, 3, 8, honey);
      for (let i = 0; i < 3; i++) flowers(P, x + 16 + 18 * i, 24 - i % 2 * 3, seed + i, false);
    }
  });
}

export function curtain(w, h, colour, awake) {
  const C = ramp(colour);
  return sheet(w, h, 0, 0, 1, (P, G) => {
    for (let i = 0; i < w; i++) {
      if (i === (w >> 1) && w >= 9) continue;
      const fold = (i < w / 2 ? i : w - i - 1) % 4;
      P.vline(i, 0, h, C[[1, 2, 3, 2][fold]]);
      if (awake) G.vline(i, 0, h, ['#713e29', '#b65d33', '#d48648', '#ad5a2b'][fold]);
    }
    P.hline(0, h >> 1, w, '#d9c7ac');
  });
}

export function leaf(seed) {
  return sheet(6, 5, 3, 2, 3, (P, G, x, f) => {
    P.hline(x + 1, 2, 4, '#7d442b');
    P.rect(x + 1, 1, 3, f === 1 ? 1 : 3, ['#de712d', '#e6aa3c', '#b84526'][seed]);
    P.set(x + 2, 1, '#ffdc74');
  });
}

export function lampPool(seed) {
  return sheet(40, 24, 20, 24, 4, (P, G, x, f) => {
    for (let y = 0; y < 24; y++) {
      const rx = Math.round(Math.sqrt(1 - ((y - 11.5) / 12) ** 2) * (14 + 3 * Math.sin(y * 0.56 + seed)));
      const cx = x + 20 + Math.round(Math.sin(y * 0.4 + seed) * 2);
      P.hline(cx - rx, y, rx * 2, '#607987');
      P.hline(cx - rx + 1, y, rx * 2 - 2, y % 5 === 1 ? '#a8c8cf' : '#8cabb8');
      const d = x + 20 + Math.round(1.5 * Math.sin(y * 1.6 + f * 1.57));
      if (y < 13) P.hline(d - 1, y, 2, '#475768');
      else if (y < 21) {
        const w = y === 13 || y === 20 ? 4 : 3;
        P.hline(d - w, y, w * 2, '#455263');
        if (w === 3) { P.hline(d - 2, y, 4, '#e4dcc1'); G.hline(d - 2, y, 4, '#ffd071'); }
      }
      if ((y + f) % 8 === 4) { P.hline(cx - 5, y, 11, '#cbdee1'); G.hline(cx - 5, y, 11, 0); }
    }
    P.hline(x + 2, 14, 3, '#a6bfc1'); P.hline(x + 33, 21, 5, '#819ea6');
  });
}
