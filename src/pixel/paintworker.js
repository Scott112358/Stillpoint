import { setVillageName, villageName } from '../core/village-name.js';
// Paint worker (perf): runs the pure painters off the main thread. Bundled separately by build.mjs and inlined
// into the main bundle as __SP_PAINT_WORKER__ (a string); paintpool.js starts it from a Blob URL.
// Painters are pure functions of their arguments (NOTES-pixel.md "Painters"), so a sheet painted here is
// pixel-identical to one painted on the main thread. Canvases (OffscreenCanvas here, see palette.makeCanvas) are
// sent back as raw RGBA buffers (transferred, not copied) and uploaded straight into the atlas.
// Message in:  { id, job: 'person'|'vehicle'|'vehicleHeading'|'building'|'plane'|'animal'|'fire'|'fireWin', a: args }
// Message out: { id, out } or { id, err }
import { paintPerson, clearPeopleCache } from './art/people.js';
import { paintVehicle, paintVehicleHeading, clearVehicleCache } from './art/vehicles.js';
import { paintBuilding, clearBuildingCache } from './art/buildings.js';
import { paintAirlinerFrame } from './art/aircraft.js';
import { paintAnimal, clearAnimalCache } from './art/animals.js';
import * as FIRE from './art/fire.js';
import { analyse } from './firescan.js';

let heads = 0;
const JOBS = {
  person: (a) => { const s = paintPerson(a.look || {}, { lite: !a.full }); clearPeopleCache(); return s; },
  vehicle: (a) => { const s = paintVehicle(a.model, a.color != null ? { color: a.color } : {}); clearVehicleCache(); return s; },
  building: (a) => { const s = paintBuilding(a.spec); clearBuildingCache(); return s; },
  vehicleHeading: (a) => { if (++heads % 200 === 0) clearVehicleCache(); return paintVehicleHeading(a.model, a.opts || {}, a.d); },
  plane: (a) => paintAirlinerFrame(a.liv, a.dir, a.dirs),
  animal: (a) => { const s = paintAnimal(a.kind, a.opts || {}); clearAnimalCache(); return s; },
  fire: (a) => FIRE[a.fn](...(a.args || [])), // art/fire.js sheets (pixel/fire.js)
  fireWin: (a) => { const s = analyse(paintBuilding(a.spec)); clearBuildingCache(); return { ...s, doors: s.doors.map((d) => ({ ...d })) }; }, // a burning building's windows (firescan.js): data only
};

const isCanvas = (o) => typeof OffscreenCanvas !== 'undefined' && o instanceof OffscreenCanvas;
// plain data copy of a painter result: canvases → { __cv, w, h, d: ArrayBuffer }, functions dropped
function pack(o, tr, seen, depth = 0) {
  if (o == null || typeof o !== 'object') return typeof o === 'function' ? undefined : o;
  if (seen.has(o)) return seen.get(o);
  if (isCanvas(o)) {
    const d = o.getContext('2d').getImageData(0, 0, o.width, o.height).data;
    const p = { __cv: 1, w: o.width, h: o.height, d: d.buffer }; tr.push(d.buffer); seen.set(o, p); return p;
  }
  if (ArrayBuffer.isView(o) || depth > 8) return o;
  if (Array.isArray(o)) { const a = []; seen.set(o, a); for (const v of o) a.push(pack(v, tr, seen, depth + 1)); return a; }
  const out = {}; seen.set(o, out);
  for (const k in o) { const v = pack(o[k], tr, seen, depth + 1); if (v !== undefined) out[k] = v; }
  return out;
}

self.onmessage = (e) => {
  const { id, job, a, village } = e.data;
  if(village!==villageName())setVillageName(village);
  try {
    const fn = JOBS[job]; if (!fn) throw new Error(`unknown paint job ${job}`);
    const t0 = performance.now(); const res = fn(a); const tr = [];
    const out = pack(res, tr, new Map());
    self.postMessage({ id, out, bytes: tr.reduce((n, d) => n + d.byteLength, 0), ms: performance.now() - t0 }, tr);
  } catch (err) { self.postMessage({ id, err: String(err && err.message || err) }); }
};
