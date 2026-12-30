// vehicles.js: paintVehicle(kind, opts) -> sprite sheet for every road, rail, air and sea vehicle in Merrowby.
//
// paintVehicle(kind, { color?, livery?, dirs? }) -> {
//   canvas, glow, w, h, fw, fh, ax, ay, frames, dirs, phases, len, wid, flipX:false }
//   kind (traffic `model`, see life/vehspec.js): 'hatch' | 'estate' | 'van' | 'taxi' | 'police' | 'ambulance' | 'bus' | 'fire'
//   extras: 'train-head' | 'train-mid' (tiling segments, dirs 4) | 'plane' (aircraft.js paintAirliner: livery 0-2 via opts.livery or opts.color, 16 dirs, frames cropped with own anchors) |
//           'motorboat' | 'sailboat' | 'dinghy' | 'trawler' | 'lifeboat' | 'ferry'
//   color: body paint as 0xRRGGBB number or '#rrggbb' (hatch, estate, van, motorboat hull, sailboat sail...).
//   Frame for a heading: vehicleFrame(sheet, angleRad, flashPhase)  where angle = headingOf(dx, dz)
//   (0 = north/up, pi/2 = east, clockwise). Frames are ordered phase-major: index = phase*dirs + dirIndex, dirIndex =
//   round(angle/2pi*dirs). phases is 2 for police/ambulance/fire (beacons alternate blue/white each phase), else 1.
//   (ax, ay) = ground centre of the vehicle; the sprite extends upward by its height. `glow` is a canvas of the same
//   layout holding emissive pixels (head/tail lamps, beacons, lit windows) for the night pass.
//   Default dirs: 16 (road/boats, planes), 8 (ferry, trawler), 4 (train: N,E,S,W; the line runs east-west).
import { renderSheet, renderHeading, vehicleFrame, headingOf } from './vehicles-raster.js';
import * as cars from './vehicles-cars.js';
import * as big from './vehicles-big.js';
import * as sea from './vehicles-sea.js';
import { paintAirliner } from './aircraft.js';

const hex = (c, d) => (c == null ? d : typeof c === 'number' ? '#' + (c & 0xffffff).toString(16).padStart(6, '0') : c);
const BUILD = {
  hatch: (o) => cars.hatch(hex(o.color, '#2f5d46')), estate: (o) => cars.estate(hex(o.color, '#b9bec6')), van: (o) => cars.van(hex(o.color, '#f4f4f1')),
  taxi: (o) => cars.taxi(hex(o.color, '#1c1e23')), police: () => cars.estate('#f3f4f6', true), ambulance: () => cars.ambulance(),
  bus: () => big.bus(), fire: () => big.fire(), tram: () => big.trainSeg('tram'), 'train-head': () => big.trainSeg('head'), 'train-mid': () => big.trainSeg('mid'),
  plane: null, // aircraft.js (column-voxel hero painter), see paintVehicle
  motorboat: (o) => sea.motorboat(hex(o.color, '#ffffff')), sailboat: (o) => sea.sailboat(hex(o.color, '#f3ede0'), hex(o.sail, '#f3ede0')),
  dinghy: (o) => sea.dinghy(hex(o.color, '#e9c98f')), trawler: () => sea.trawler(), lifeboat: () => sea.lifeboat(), ferry: () => sea.ferry(),
};
const DIRS = { tram: 32, ferry: 8, trawler: 8, 'train-head': 4, 'train-mid': 4 };
const cache = new Map();
export function vehicleKinds() { return Object.keys(BUILD); }
export function paintVehicle(kind, opts = {}) {
  const key = kind + '|' + JSON.stringify(opts);
  let s = cache.get(key); if (s) return s;
  if (kind === 'plane') return paintAirliner(opts.livery ?? opts.color ?? 0, { dirs: opts.dirs || 16 }); // not cached here: big
  const b = BUILD[kind]; if (!b) throw new Error('unknown vehicle kind ' + kind);
  const m = b(opts); s = renderSheet(m, { dirs: opts.dirs || DIRS[kind] || 16, cols: kind === 'ferry' || kind === 'plane' ? 2 : 4 });
  s.kind = kind; cache.set(key, s); return s;
}
export function clearVehicleCache() { cache.clear(); models.clear(); }
// paintVehicleHeading(kind, opts, d) -> one heading (index d of vehicleDirs(kind)) as a small sheet: { canvas, glow,
//   w, h, fw, fh, ax, ay, frames: [one per flash phase], dirs, phases, dir }. Same pixels as that heading's frames
//   in paintVehicle(kind, opts). Not for 'plane'. The model (and each phase's parts) is kept per kind+opts.
const models = new Map();
export const vehicleDirs = (kind, opts = {}) => opts.dirs || DIRS[kind] || 16;
export function paintVehicleHeading(kind, opts = {}, d = 0) {
  const key = kind + '|' + JSON.stringify(opts);
  let m = models.get(key);
  if (!m) { const b = BUILD[kind]; if (!b) throw new Error('unknown vehicle kind ' + kind); m = { model: b(opts), parts: [] }; models.set(key, m); }
  const s = renderHeading(m.model, d, vehicleDirs(kind, opts), m.parts); s.kind = kind; return s;
}
export { vehicleFrame, headingOf };
