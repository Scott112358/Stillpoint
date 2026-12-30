// props.js: public entry for street-furniture and seaside prop sprites.
//
//   import { PROP_PAINTERS, propFor } from './props.js';
//   const spr = PROP_PAINTERS.bench({ rot: Math.PI });   // sprite { canvas, w, h, ax, ay, glow?, frames?, sortDy? }
//
// Sprites are cached; (ax,ay) = ground centre of the footprint (the world x,z of the object); sortDy = px from the
// anchor to the footprint's south edge (sort by anchor z + sortDy/16 for wide things). `glow` = emissive mask aligned
// with the canvas. `head` (lamps) = pixel of the lamp head for the light pool. frames: [{x,y,w,h}] sheets.
//
// PROP_PAINTERS: key -> (opts) => sprite. Keys follow the world's own names / data arrays:
//   lamp            opts {style:'heritage'|'prom'|'park'|'modern', rot}   world: W.lampAt[{x,z,style,rot}], road lamps in
//                   world/props.js buildStreet (styles heritage/prom/modern), W.lampSpots (wall lights; heritage head only)
//                   modern: rot 0 -> arm toward south, PI -> north
//   bench           opts {rot}   world: W.benchSpots[{x,z,rot}], shelter benches. facing = (sin rot, cos rot): 0 s, PI n, PI/2 e, -PI/2 w
//   bin             world: bin() beside ~35% of benches
//   bollard         opts {style:'black'|'white'}   world: W.bollards[{x,z}]
//   phone_box       K6 box (all four sides alike)   world: phoneBox() in props.js
//   post_box        pillar box   world: pillarBox()
//   bus_shelter     opts {rot}  open side faces as bench. world: L.BUS_STOPS busShelter(); rot from the road side
//   bus_sign        flag pole beside the shelter
//   traffic_light   opts {back:true}  sheet frames: 0 red, 1 red+amber, 2 green, 3 amber, 4 off (choose from
//                   life/signals.js SignalCtl.stateFor(axis)). glow sheet aligned. Junction corners from L.INTERSECTIONS with signal
//   belisha         sheet frames: 0 lit, 1 dim; blink ~1 Hz. world: W.beacons[{x,z}] (ground.js zebra crossings)
//   bike_rack, bike {color, facing:'e'|'w'}  (dressing.js bikes leaning on High Street lamp posts)
//   railing_h {style:'park'|'prom'|'iron', post:bool}  16 px tile along x; railing_v {style}  16 px tile along z (edge-on)
//                   world: railing() in outdoor.js (park '#25332e', promenade '#2a6f75'); a post every 12 bars => post:true every 2.4 m
//   fence_h {style:'picket'|'timber'}, fence_v   garden fences
//   street_sign {name, kind:'blue'|'white'}, signpost (finger post), a_board {seed}  (W.aBoards in dressing.js)
//   cafe_table {color} parasol table with chairs (dressing.js tables: cafe + pub), cafe_table_bare
//   beach_hut {i} or {color,trim}   world: promenade() in outdoor.js, 14 huts each side at x = P.x0-14-4.2k / P.x1+14+4.2k, z = SEA_Z-6; colour HUT_COLOURS[k%8]
//   boat {kind:'row'|'fishing', color, facing}  boats on the shingle (life/boats.js / marina)
//   lobster_pot, buoy {color}, deckchair {i}
//   ice_cream_cart {color}, ice_cream_kiosk  (world: kiosk at (-62, SEA_Z-8), 'Ices')
//   market_stall {color, variant}   (Covered Market, places.js)
//   bunting {len, orient:'h'|'v', seed}  sheet of 3 flutter frames   (dressing.js: High Street zig-zags between lamp posts; orient 'v')
//   festoon {len, orient}  string of bulbs with glow  (W.festoons[{a,b,sag}] in props.js; promenade lamps)
//   planter_box (stone planter under cabbage palms: the tree anchor is lifted 7 px; sprite.topDy), tub {color}
import * as A from './props-street.js';
import { paintRadialBench } from './park-bench.js';
import * as B from './props-sea.js';

const face = (rot = 0) => { const x = Math.sin(rot), z = Math.cos(rot); return Math.abs(z) >= Math.abs(x) ? (z >= 0 ? 's' : 'n') : (x > 0 ? 'e' : 'w'); };
export const PROP_PAINTERS = {
  lamp: (o = {}) => A.paintLamp(o.style || 'heritage', o.style === 'modern' ? face(o.rot) : 's'),
  bench: (o = {}) => o.radial ? paintRadialBench(o.rot) : A.paintBench(face(o.rot)),
  bin: () => A.paintBin(), bollard: (o = {}) => A.paintBollard(o.style),
  phone_box: () => A.paintPhoneBox(), post_box: () => A.paintPostBox(),
  bus_shelter: (o = {}) => A.paintBusShelter(face(o.rot)), bus_sign: () => A.paintBusSign(),
  traffic_light: (o = {}) => A.paintTrafficLight(o.back ? 'back' : 'front'), belisha: () => A.paintBeacon(),
  bike_rack: () => A.paintBikeRack(), bike: (o = {}) => A.paintBike(o.color, o.facing),
  railing_h: (o = {}) => A.paintRailing(o.style, !!o.post), railing_v: (o = {}) => A.paintRailingV(o.style),
  fence_h: (o = {}) => A.paintFence(o.style), fence_v: (o = {}) => A.paintFenceV(o.style),
  street_sign: (o = {}) => A.paintStreetSign(o.name, o.kind), signpost: () => A.paintSignpost(), a_board: (o = {}) => A.paintABoard(o.seed || 0),
  cafe_table: (o = {}) => A.paintCafeTable(o.color || '#2a7f86'), cafe_table_bare: () => A.paintCafeTable(null),
  beach_hut: (o = {}) => B.paintBeachHut(o.color || B.HUT_COLOURS[(o.i || 0) % 8], o.trim),
  boat: (o = {}) => B.paintBoat(o.kind, o.color, o.facing), lobster_pot: (o = {}) => B.paintLobsterPot(o.variant || 0), buoy: (o = {}) => B.paintBuoy(o.color), deckchair: (o = {}) => B.paintDeckchair(o.i || 0),
  ice_cream_cart: (o = {}) => B.paintIceCreamCart(o.color), ice_cream_kiosk: () => B.paintIceKiosk(),
  market_stall: (o = {}) => B.paintMarketStall(o.color, o.variant || 0),
  bunting: (o = {}) => B.paintString(o.len || 96, o.orient || 'h', 'bunting', o.seed || 1), festoon: (o = {}) => B.paintString(o.len || 96, o.orient || 'h', 'festoon', o.seed || 1),
  planter_box: () => B.paintPlanterBox(), tub: (o = {}) => B.paintTub(o.color, o.seed || 1),
};
export const propFor = (key, opts) => PROP_PAINTERS[key](opts);
export { HUT_COLOURS } from './props-sea.js';
