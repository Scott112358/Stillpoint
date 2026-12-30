import { Img, sprite } from '../pixel/art/tiles-img.js';

// Eight views of a step-through bicycle. Two spoke phases are enough at this scale.
function bicycle(dir, phase) {
  const a = dir * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a);
  const im = new Img(34, 32), ink = '#282637', steel = '#9aaba8', red = '#d54f33';
  const p = (q, h) => [Math.round(17 + q * dx), Math.round(22 + q * dz - h)];
  const line = (x, y, u, v, c) => im.line(...p(x, y), ...p(u, v), c);
  function wheel(q) {
    for (let i = 0; i < 32; i++) {
      const t = i * Math.PI / 16;
      const x = Math.round(17 + dx * q + Math.cos(t) * (1.3 + Math.abs(dx) * 3.5));
      const y = Math.round(18 + dz * q + Math.sin(t) * 4);
      if ((i + phase * 4) % 8 === 0) im.line(...p(q, 4), x, y, steel);
      im.set(x, y, ink);
    }
    im.set(...p(q, 4), '#efe9c8');
  }
  wheel(-8); wheel(8);
  line(-8, 4, -2, 10, red); line(-8, 4, 0, 4, red);
  line(-2, 10, 0, 4, red); line(0, 4, 5, 10, red); line(-2, 9, 5, 10, '#ffab61');
  line(5, 12, 8, 4, ink); line(5, 12, 3, 13, steel);
  im.hline(p(4, 13)[0] - 3, p(4, 13)[1], 7, ink);
  im.hline(p(-2, 10)[0] - 2, p(-2, 10)[1], 5, ink);
  im.rect(...p(6, 11), 2, 2, '#fff1ad'); im.set(...p(-8, 9), '#ef333a');
  return sprite(im, 17, 22);
}

export function drawCycle(S, pl, y, t) {
  const dir = (Math.round((pl.rotY || 0) * 4 / Math.PI) % 8 + 8) % 8;
  const phase = pl.speed > 0.25 ? Math.floor(t * 7) & 1 : 0;
  const a = S.asset('cycle:' + dir + ':' + phase, () => bicycle(dir, phase));
  S.draw(a, 0, pl.position.x, y, pl.position.z, { bias: 0.006 });
}

export function drawFlies(S, ctx, who, p, t) {
  if (!ctx.wellbeing?.status?.(who)?.smelly) return;
  const a = S.asset('hygiene:fly', () => {
    const im = new Img(4, 3); im.set(0, 0, '#d5ebe7'); im.set(3, 0, '#c2dada');
    im.rect(1, 1, 2, 2, '#25201d'); return sprite(im, 2, 2);
  });
  for (let i = 0; i < 3; i++) {
    const u = t * (3.5 + i) + 2.1 * i + p.x;
    S.draw(a, 0, p.x + Math.cos(u) * 0.62, (p.y || 0) + 1.65 + 0.55 * Math.sin(u * 1.7), p.z, { bias: 0.045 });
  }
}
