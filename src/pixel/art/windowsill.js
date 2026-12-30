// The world outside Merrowby. Painted once for each window size.
import { brushes, ivy, sage } from './botany.js';
import { makeCanvas } from './palette.js';

export function paintSill(w, h, x, y, size, night) {
  const { c, g } = makeCanvas(w, h);
  const { rect, oval, r, dot, leaf, fern, line } = brushes(g, 781);
  const grad = g.createLinearGradient(0, 0, 0, y);
  grad.addColorStop(0, night ? '#0a1524' : '#173f4b');
  grad.addColorStop(0.62, night ? '#22465a' : '#639793');
  grad.addColorStop(1, night ? '#554655' : '#eab273');
  rect(0, 0, w, h, grad);
  const glow = g.createRadialGradient(x + 45, y * 0.55, 6, x, y * 0.5, size * 0.82);
  glow.addColorStop(0, night ? '#8ec4dc77' : '#ffdea8bf'); glow.addColorStop(1, '#0b292c00');
  rect(0, 0, w, y, glow);
  for (let i = 0; i < 190; i++) {
    const a = r.int(0, w), z = r.int(0, y);
    oval(a, z, 4 + r.int(1, 10), 5 + r.int(1, 10), r.pick(['#fff2ae10','#0a343b0b','#e7ffa516']));
  }
  const edge = Math.round(x - size * 0.56);
  for (const a of [edge, x + size * 0.54]) {
    rect(a - 7, 0, 16, y, '#142c32'); rect(a + 6, 0, 3, y, '#4b5b50'); rect(a - 8, 0, 1, y, '#dfbc7d8c');
  }
  rect(0, y * 0.42, w, 9, '#1c3540ab'); rect(0, y * 0.42, w, 1, '#f7c9976b');
  for (let i = 0; i < 220; i++) {
    const a = r.int(0, w), z = y - Math.pow(r(), 3) * y * 0.45;
    oval(a, z, r.int(8, 30), r.int(8, 36), r.pick(['#112e30a8','#2b5244b6','#324d36af']));
  }
  rect(0, 0, edge, y, '#0c2026ee');
  for (let j = 0; j < 12; j++) {
    const a = r.int(0, edge), l = r.int(10, 30), u = r.int(70, 245);
    rect(a, y - u, l, u, r.pick(['#182d2c','#39262b','#463635','#192e39']));
    rect(a + 1, y - u + 6, l - 2, 2, '#c28b5755');
    rect(a + 1, y - 25, l - 2, 2, '#d6ab7255');
  }
  for (let i = 0; i < 9; i++) {
    leaf(w + 15, y, -r.int(15, 95), -r.int(60, 175), r.int(15, 32), 18, i % 2 ? ivy : sage);
    leaf(edge - 15, y, -r.int(30, 100), -r.int(20, 110), 17, 13, ivy);
  }
  for (let i = 0; i < 10; i++) fern(w - r.int(0, 95), -10, -r.int(0, 70), r.int(65, 122), 14, ivy, 2);
  rect(0, y - 6, w, 6, '#152830'); rect(0, y, w, h - y, '#703e31');
  for (let a = y; a < h; a++) {
    const v = (a - y) / (h - y);
    rect(0, a, w, 1, v < 0.65 ? r.pick(['#965438','#85432e','#a25b38']) : '#673827');
    for (let i = 0; i < 17; i++) rect(r.int(0, w), a, r.int(5, 74), 1, r.pick(['#2716232f','#f4b7663b']));
    if (v < 0.62) rect(x - size * 0.49 + r.int(-18, 18), a, size * 0.96, 1, '#f8bb5538');
  }
  rect(0, y + 1, w, 2, '#f2b167'); rect(0, y + (h - y) * 0.65, w, 3, '#331f28');
  const base = y + size * 0.084;
  for (let i = 4; i >= 0; i--) oval(x, base, size * (0.34 + i * 0.043), size * (0.032 + i * 0.006), '#130f1e45');
  for (let i = 0; i < 140; i++) dot(r.int(0, w), r.int(0, y), r.pick(['#ffe2999c','#fce29c62','#e4efbb4f']), i % 6 ? 1 : 2);
  if (night) rect(0, 0, w, h, '#0a142e35');
  return c;
}
