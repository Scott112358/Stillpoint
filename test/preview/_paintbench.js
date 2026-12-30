// Paint-cost microbenchmark (perf work): paints people / buildings / vehicles / a plane heading and packs them into
// an atlas page the way atlas.js does (drawImage + glow getImageData + rect getImageData), with painter canvases
// GPU-backed (window.__spGpuCanvas) or CPU-backed. Prints ms per stage and a pixel hash so the two modes can be compared.
import { makeLook } from '../../src/npc/look.js';
import { JOBS } from '../../src/npc/jobs.js';
import { rng as prng, hashStr } from '../../src/pixel/art/palette.js';
import { paintPerson } from '../../src/pixel/art/people.js';
import { paintBuilding, specFromPlace } from '../../src/pixel/art/buildings.js';
import { paintVehicle, vehicleKinds } from '../../src/pixel/art/vehicles.js';
import { PLACES } from '../../src/core/layout.js';
function R(seed) { const r = prng(seed); r.range = (a, b) => a + r() * (b - a); r.fork = (n) => R(seed * 31 + n); return r; }
const out = {};
const page = document.createElement('canvas'); page.width = page.height = 2048; const pg = page.getContext('2d', { willReadFrequently: true });
let px = 0, py = 0, rowH = 0, hash = 2166136261;
function pack(o) {
  const cv = o.canvas, glow = o.glow?.canvas || o.glow || null; let t = performance.now();
  const w = cv.width, h = cv.height; if (px + w > 2048) { px = 0; py += rowH; rowH = 0; } if (py + h > 2048) { px = py = rowH = 0; }
  pg.drawImage(cv, px, py); const td = performance.now() - t; t = performance.now();
  if (glow) glow.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, glow.width, glow.height);
  const tg = performance.now() - t; t = performance.now();
  const d = pg.getImageData(px, py, w, h).data; const tr = performance.now() - t;
  for (let i = 0; i < d.length; i += 97) hash = Math.imul(hash ^ d[i], 16777619);
  px += w + 2; rowH = Math.max(rowH, h + 2); return [td, tg, tr];
}
function run(name, list, paint) {
  let tp = 0, td = 0, tg = 0, tr = 0;
  for (const it of list) { const t = performance.now(); const o = paint(it); tp += performance.now() - t; const [a, b, c] = pack(o); td += a; tg += b; tr += c; }
  out[name] = { n: list.length, paint: +(tp / list.length).toFixed(2), drawImage: +(td / list.length).toFixed(2), glowRead: +(tg / list.length).toFixed(2), rectRead: +(tr / list.length).toFixed(2) };
}
const jobKeys = Object.keys(JOBS).filter((k) => JOBS[k].outfit);
const looks = []; for (let i = 0; i < 30; i++) { const r = R(5000 + i * 7 + (window.__seed || 0)), jk = jobKeys[i % jobKeys.length], job = JOBS[jk]; looks.push(makeLook(r, { age: 20 + i, sex: i % 2 ? 'f' : 'm', outfit: job.outfit, jobKey: jk })); }
run('person', looks, (l) => paintPerson(l, { lite: true }));
run('building', PLACES.slice(0, 14), (p) => paintBuilding({ ...specFromPlace(p), seed: hashStr(p.id) + (window.__seed || 0) }));
run('vehicle', ['hatch', 'sedan', 'van', 'taxi', 'bus'].filter((k) => vehicleKinds().includes(k)).map((k, i) => [k, 0x336699 + i * 4000 + (window.__seed || 0)]), ([k, c]) => paintVehicle(k, { color: c }));
out.hash = hash >>> 0; out.gpu = !!window.__spGpuCanvas;
document.body.textContent = JSON.stringify(out); window.__done = true; window.__out = out;
