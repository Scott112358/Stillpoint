// Promenade dressing (pixel view only, purely cosmetic: flat ground-layer art, no colliders, no logic).
// The 3D promenade is one long plain plaza; at zoom 1 that reads as an empty car park. This lays a kept
// Victorian seafront over it: a red-brick herringbone band with cream kerbs along the sea wall and along
// the road kerb, a compass-rose mosaic on the pier's axis, flat flowerbeds between the benches, and sand
// blown up against the sea wall. Everything is painted here once, into a handful of reusable canvases.
const PPM = 16;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };

// 64 m herringbone band, `rows` px deep, cream edging on both sides
function paintBand(rows, length) {
  const w = Math.round(length * PPM), [c, g] = cv(w, rows);
  const brick = ['#9c4f3a', '#a85a42', '#8e4634', '#b0634a'];
  for (let y = 2; y < rows - 2; y++) for (let x = 0; x < w; x++) {
    const u = x + y, v = x - y, cell = Math.floor(u / 8) + Math.floor(v / 8);
    const joint = (cell & 1 ? u % 8 === 0 : v % 8 === 0);
    g.fillStyle = joint ? '#6e3426' : brick[(Math.floor(u / 8) * 3 + Math.floor(v / 8) * 5) & 3]; g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = '#e8dfcc'; g.fillRect(0, 0, w, 2); g.fillRect(0, rows - 2, w, 2);
  g.fillStyle = '#c9bea6'; for (let x = 0; x < w; x += 12) { g.fillRect(x, 0, 1, 2); g.fillRect(x + 6, rows - 2, 1, 2); }
  return { canvas: c, w, h: rows, ax: 0, ay: 0 };
}

// compass rose mosaic, radius r metres
function paintCompass(r) {
  const R = Math.round(r * PPM), S = R * 2 + 2, [c, g] = cv(S, S), cx = R + 1, cy = R + 1;
  const put = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x - cx + 0.5, dy = y - cy + 0.5, d = Math.hypot(dx, dy); if (d > R) continue;
    const a = Math.atan2(dy, dx), tess = ((x >> 2) + (y >> 2)) & 1;
    let col = tess ? '#e7dcc4' : '#ddd0b4';                                            // field
    if (d > R - 3) col = '#2a5a66'; else if (d > R - 5) col = '#e9c98f'; else if (d > R - 7) col = '#2a5a66';
    else {
      // eight points: long N/E/S/W, short diagonals; halves shaded for the light from the upper left
      const k8 = Math.round(a / (Math.PI / 4)), off = a - k8 * (Math.PI / 4), long = (k8 & 1) === 0, len = (long ? 0.92 : 0.58) * (R - 8);
      const half = Math.abs(off) < (1 - d / len) * (long ? 0.26 : 0.2) && d < len;
      if (half) col = (off > 0) === ((k8 & 3) < 2) ? (long ? '#1f3a5f' : '#7a3a2c') : (long ? '#f4efe2' : '#c97a52');
      if (d < 4) col = '#e9c98f'; if (d < 2) col = '#7a2430';
      if (Math.abs(d - (R - 16)) < 0.7 && !half) col = '#b9ab90';
    }
    put(x, y, col);
  }
  // north marker
  g.fillStyle = '#7a2430'; g.fillRect(cx - 1, 5, 3, 6); g.fillRect(cx - 2, 7, 1, 3); g.fillRect(cx + 2, 7, 1, 3);
  return { canvas: c, w: S, h: S, ax: cx, ay: cy };
}

// a raised-edge flowerbed seen from above (w x d metres), flowers seeded
function paintBed(wm, dm, seed) {
  const w = Math.round(wm * PPM), h = Math.round(dm * PPM), [c, g] = cv(w, h);
  const flowers = [['#e0503a', '#f4c94a'], ['#d070b0', '#f4f1ea'], ['#5b8fd0', '#f4c94a'], ['#f08a3a', '#c8e06a']][seed & 3];
  g.fillStyle = '#d9cdb2'; g.fillRect(0, 0, w, h); g.fillStyle = '#b5a787'; g.fillRect(0, h - 2, w, 2); g.fillRect(w - 2, 0, 2, h);
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);
  g.fillStyle = '#5a3f2c'; g.fillRect(3, 3, w - 6, h - 6);
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
    const q = hash(seed * 7919 + x * 131 + y * 977);
    if (q < 0.42) { g.fillStyle = q < 0.2 ? '#3f6b34' : '#4f7f3c'; g.fillRect(x, y, 1, 1); }
    else if (q < 0.56 && (x + y) % 3 === 0) { g.fillStyle = flowers[q < 0.5 ? 0 : 1]; g.fillRect(x, y, 1, 1); }
  }
  return { canvas: c, w, h, ax: 0, ay: 0 };
}

// wind-blown sand against the wall: a soft dithered drift, `wm` metres long
function paintDrift(wm, seed) {
  const w = Math.round(wm * PPM), h = 22, [c, g] = cv(w, h);
  for (let x = 0; x < w; x++) {
    const t = x / w, depth = Math.sin(t * Math.PI) * (0.6 + 0.4 * Math.sin(t * 9 + seed)) * (h - 2);
    for (let y = 0; y < h; y++) {
      const e = (h - y) / Math.max(1, depth); if (e > 1.15) continue;
      if (e > 0.75 && hash(seed * 31 + x * 17 + y * 101) < (e - 0.75) * 2.2) continue;
      g.fillStyle = e > 0.6 ? '#e2cf9e' : y % 4 === 1 && x % 7 === seed % 7 ? '#cdb784' : '#d8c38f'; g.fillRect(x, y, 1, 1);
    }
  }
  return { canvas: c, w, h, ax: 0, ay: h };
}

export function makePromenade(ctx, S, lazy) {
  const L = ctx.layout, P = L.PROMENADE; if (!P) return { count: 0 };
  const SEA = L.SEA_Z ?? P.z1, pierX0 = -51.5, pierX1 = -38.5;
  const SHELTERS = L.SHELTERS;
  let n = 0;
  const put = (key, painter, o) => { n++; lazy.put(o.x + 4, o.z, () => { try { S.add(S.asset(key, painter), { y: 0, ...o, ground: true }); } catch (e) { console.warn('[pixel] promenade', key, e.message); } }); };
  // bands: along the sea wall (inside the bench line) and along the road kerb, 64 m tiles
  function band(start,end,z,rows){
    for(let x=start;x<end;x+=64){
      const len=Math.min(end-x,64);
      put(`prom:band:${rows}:${len}`,()=>paintBand(rows,len),{x,z});
    }
  }
  band(P.x0,pierX0-1,SEA-5.2,18);
  band(pierX1+1,P.x1,SEA-5.2,18);
  band(P.x0,P.x1,P.z0+.7,14);
  // compass rose on the pier's axis, in front of the arch
  put('prom:compass', () => paintCompass(5), { x: (pierX0 + pierX1) / 2, z: SEA - 13 });
  // flowerbeds between bench positions, clear of shelters, the kiosk, the pier mouth and the rose
  for (let x = P.x0 + 30; x < P.x1 - 20; x += 44) {
    if (SHELTERS.some((s) => Math.abs(x - s) < 12) || Math.abs(x + 45) < 18 || Math.abs(x + 62) < 8) continue;
    const seed = Math.round(x) & 255; put(`prom:bed:${seed & 3}`, () => paintBed(7, 2.2, seed & 3), { x: x - 3.5, z: SEA - 10.2 });
  }
  // sand drifts against the wall
  for (let x = P.x0 + 6; x < P.x1 - 10; x += 13) {
    const q = hash(Math.round(x) * 7 + 3); if (q > 0.45 || (x > pierX0 - 6 && x < pierX1 + 6)) continue;
    const len = 3 + Math.round(q * 12), seed = Math.round(q * 50);
    put(`prom:drift:${len}:${seed % 4}`, () => paintDrift(len, seed % 4), { x, z: SEA - 0.55 });
  }
  return { count: n };
}
