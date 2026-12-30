// aircraft.js: painters for aircraft (the airliners at Merrowby Airport) and their point lights.
//
// paintAirliner(livery = 0, { dirs = 16 }) -> sheet {
//   canvas, glow, w, h, fw, fh, ax, ay, frames:[{x,y,w,h,ax,ay}], dirs, phases:1, len, wid, flipX:false,
//   lights: [frame][{ k, dx, dy, vis }] }
//   livery: 0 Merrowby Air (teal), 1 Kittiwake (terracotta), 2 Gannet (navy), or a livery object (aircraft-livery.js).
//   Frame d is heading d/dirs·2π (0 = nose north/up, clockwise), as vehicleFrame() in vehicles.js.
//   Each frame is cropped to its own pixels with its own anchor (ax, ay) = ground centre of the aircraft.
//   `glow`: cabin windows, cockpit, fin logo floodlight. Point lights are NOT baked: `lights[frame]` gives each
//   light's pixel offset from the anchor (dy includes its height) and whether it is visible in that frame, so the
//   engine can blink them (k: red/green nav, strobe, tail, beacon, taxi, land).
// paintAirlinerFrame(livery, dir, dirs = 16) -> one heading of that sheet as its own sprite (same fields, single frame).
// paintPlaneLight(k) -> { canvas, glow, w, h, ax, ay } a 5×5 (3×3 for taxi) emissive dot centred on (ax, ay).
// Pure and deterministic; the sheet is not cached here (the engine's atlas caches by key).
import { renderSheet, renderSprite } from './aircraft-raster.js';
import { airlinerModel } from './aircraft-jet.js';
import { LIVERIES } from './aircraft-livery.js';
import { Px, C } from './people-px.js';

export { LIVERIES };
const pick = (l) => (typeof l === 'object' && l ? l : LIVERIES[((l | 0) % LIVERIES.length + LIVERIES.length) % LIVERIES.length]);
export function paintAirliner(livery = 0, { dirs = 16 } = {}) {
  const liv = pick(livery), s = renderSheet(airlinerModel(liv), dirs);
  s.kind = 'plane'; s.livery = liv.name; return s;
}
// One heading only (what the engine uses: each heading is painted the first time a plane shows it, ~1/16 of the
// sheet's cost and memory). -> { canvas, glow, w, h, ax, ay, lights:[{k,dx,dy,vis}] }
export function paintAirlinerFrame(livery = 0, dir = 0, dirs = 16) {
  const s = renderSprite(airlinerModel(pick(livery)), (((dir % dirs) + dirs) % dirs) / dirs * Math.PI * 2);
  s.kind = 'plane'; return s;
}
// frame index for a heading (0 = north, clockwise)
export function airlinerFrame(sheet, angle) { const TAU = Math.PI * 2, a = ((angle % TAU) + TAU) % TAU; return Math.round((a / TAU) * sheet.dirs) % sheet.dirs; }

const DOT = {
  red: ['#ff4a3a', '#b8231c', '#ff5a48'], green: ['#5dff8a', '#1f9a4a', '#62ff90'], tail: ['#fffaf0', '#c9c2b4', '#fff4dc'],
  strobe: ['#ffffff', '#dfe8ff', '#ffffff'], beacon: ['#ff3b2e', '#a81f18', '#ff4a3a'], taxi: ['#fff6dc', '#e9d9a8', '#fff0c2'], land: ['#ffffff', '#fff0c2', '#fff6dc'],
};
export function paintPlaneLight(k) {
  const [core, rim, gl] = DOT[k] || DOT.tail, big = k !== 'taxi', n = big ? 5 : 3, c = n >> 1;
  const px = new Px(n, n), g = new Px(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.abs(x - c) + Math.abs(y - c);
    if (d === 0) { px.set(x, y, C(core)); g.set(x, y, C(gl)); }
    else if (d === 1 || (big && d === 2 && (x === c || y === c))) { px.set(x, y, C(d === 1 && big ? core : rim)); g.set(x, y, C(rim)); }
  }
  return { canvas: px.toCanvas(), glow: g.toCanvas(), w: n, h: n, ax: c, ay: c };
}
