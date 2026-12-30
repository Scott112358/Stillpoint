// Crisp zig-zags. The world draws the zebra-crossing zig-zags as thin rotated parallelograms (0.14 m wide,
// +/-0.25 m), which rasterise into lumpy, wobbly strokes at 16 px/m. Here those triangles are lifted out of
// the marking mesh and redrawn as pixel-aligned runs: a 2 px (0.125 m) line, +/-0.15 m swing, every step
// on the 1/16 m grid, so each zig is identical wherever it lies.
const PX = 1 / 16;
const near = (a, b, e = 0.03) => Math.abs(a - b) < e;

export function crispZigzags(pos, col) {
  const keep = [], kcol = [], segs = new Map();
  for (let v = 0; v < pos.length; v += 9) {
    const xs = [pos[v], pos[v + 3], pos[v + 6]], zs = [pos[v + 2], pos[v + 5], pos[v + 8]];
    const dx = Math.max(...xs) - Math.min(...xs), dz = Math.max(...zs) - Math.min(...zs);
    const alongX = near(dx, 1.5) && near(dz, 0.64, 0.05), alongZ = near(dz, 1.5) && near(dx, 0.64, 0.05);
    const ci = (v / 3) * 3;
    if (!alongX && !alongZ) { for (let k = 0; k < 9; k++) keep.push(pos[v + k]); for (let k = 0; k < 9; k++) kcol.push(col[ci + k]); continue; }
    const a = alongX ? xs : zs, t = alongX ? zs : xs, a0 = Math.min(...a), a1 = Math.max(...a);
    const key = `${alongX ? 'x' : 'z'}:${a0.toFixed(2)}:${Math.min(...t).toFixed(2)}`;
    let s = segs.get(key); if (!s) segs.set(key, (s = { alongX, a0, a1, lo: [], hi: [], y: pos[v + 1], c: [col[ci], col[ci + 1], col[ci + 2]] }));
    for (let k = 0; k < 3; k++) (near(a[k], a0) ? s.lo : s.hi).push(t[k]);
  }
  const mean = (L) => L.reduce((p, q) => p + q, 0) / Math.max(1, L.length);
  const q = (v) => Math.round(v / PX) * PX;
  for (const s of segs.values()) {
    const t0 = mean(s.lo), t1 = mean(s.hi), mid = (t0 + t1) / 2, sw = Math.sign(t0 - mid) * 0.15;
    const A0 = q(s.a0), A1 = q(s.a1), n = Math.round((A1 - A0) / PX);
    let runStart = 0, runT = null;
    const flush = (i) => {
      if (runT == null) return;
      const a = A0 + runStart * PX, b = A0 + i * PX, c = runT, d = runT + 2 * PX;
      const quad = s.alongX ? [a, c, b, d] : [c, a, d, b]; // x0, z0, x1, z1
      const [x0, z0, x1, z1] = quad, y = s.y;
      keep.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0);
      for (let k = 0; k < 6; k++) kcol.push(...s.c);
    };
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, tl = q(mid + sw * (1 - 2 * f) - PX); // centre of the stroke, snapped
      if (tl !== runT) { flush(i); runStart = i; runT = tl; }
    }
    flush(n);
  }
  return { pos: keep, col: kcol, zigs: segs.size };
}
