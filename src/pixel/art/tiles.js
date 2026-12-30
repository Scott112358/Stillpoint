// tiles.js: the GROUND ATLAS for the 2.5D pixel view. Pure (canvas only), deterministic.
//
//   import { paintTiles } from './tiles.js';   const atlas = paintTiles();
//
// atlas = { canvas, tileSize:16, materials:[names], priority:{name:n}, variants:8, decals:{name:{x,y,w,h}},
//           get(material, variant=0, edgeMask=0) -> {x,y}        (top-left pixel of the 16x16 tile in atlas.canvas)
//           decal(name, variant?) -> {x,y,w,h} | null
//           edgeMask(material, n8) -> mask 0..255                (see below)
//           resolve(material, n8, variant=0) -> { under:{x,y}|null, tile:{x,y}, mask }
//           water frame helpers: atlas.waterFrames = 8 }
// One tile = one metre (PPM 16). Draw cells in ground order; no alpha in base tiles, binary alpha in edge tiles.
//
// ATLAS LAYOUT (canvas is 256 px wide, 16 columns):
//   rows 0..18  base tiles: row = materials.indexOf(name) (order below), column = variant 0..7.
//   decal block: starts at y = DECAL_Y (atlas.decalY), 16 per row, in the order of Object.keys(atlas.decals).
//   edge block:  starts at y = EDGE_Y (atlas.edgeY). For each edge material m (order: atlas.edgeMaterials) and
//                edge variant ev (0|1) a block of 3 rows x 16 cols; slot = maskIndex(mask) (1..46; slot 0 unused).
//                x = (slot % 16) * 16,  y = EDGE_Y + ((edgeMaterials.indexOf(m) * 2 + ev) * 3 + floor(slot / 16)) * 16.
//   get(material, v, mask): mask 0 -> base tile (v & 7); mask != 0 -> edge tile (ev = v & 1) of that material.
//
// MATERIALS: grass lawn flowerbed pave cobble plaza road tarmac sand wetsand shingle rail boardwalk dirt
//            water_shallow water_deep floor_wood floor_tile floor_carpet
//   * rail: variants 0-3 run EAST-WEST (rails horizontal), 4-7 run NORTH-SOUTH. No edges.
//   * boardwalk: variants 0-3 planks run east-west, 4-7 north-south. (Edge dressing is orientation neutral.)
//   * water_shallow / water_deep: the 8 variants are a seamless 8-frame loop (ripples drift). Animate by
//     v = (floor(time * 4) + cellPhase) & 7, using one global phase per body of water for continuity.
//   * interiors (floor_*) have no edge tiles; walls are drawn by the buildings agent.
//
// AUTOTILE (edges). Priority, low -> high (a higher material dresses its own border next to a lower one):
//   water_deep < water_shallow < wetsand < sand < shingle < road < tarmac < dirt < cobble < plaza < pave
//   < boardwalk < grass < lawn < flowerbed.   (rail, floor_* never get edges; treat rail as priority 0 base.)
// For each cell with material M and its 8 neighbours n8 = [N,E,S,W,NE,SE,SW,NW] (material names; null/off-map
// counts as equal to M):  mask = sum of bit(dir) for each neighbour with priority < priority(M).
//   bits: N=1 E=2 S=4 W=8 NE=16 SE=32 SW=64 NW=128. atlas.edgeMask(M, n8) does it. get() reduces the mask to the
//   47-blob set itself (corner bits next to a set edge bit are ignored), so raw masks are fine.
// Drawing: if mask != 0, first draw the BASE tile of the lowest-priority masked neighbour material (the "under"
// layer: ragged edges are transparent and show it), then the edge tile. atlas.resolve() does exactly this.
// Look of the dressed border by material: grass/lawn/flowerbed/dirt/sand/shingle = ragged organic edge with a dark
// rim and lit upper-left blades; wetsand = tide line + white foam breaking onto the water cell; water_shallow =
// dithered fade into deep; pave/plaza/cobble = stone kerb (lit N/W lip, visible S kerb face, shaded E);
// boardwalk = plank lip; road/tarmac = crumbly asphalt verge.
// Typical cells: pave next to road -> kerb tiles on the pave cell. grass next to pave -> turf spilling onto it.
// sand next to wetsand next to water_shallow gives the shoreline.
//
// DECALS (stamp over base tiles; transparent, 16x16): see tiles-decals.js. Names: mark_dash_h/v, mark_line_h/v,
// mark_edge_n/s/e/w, stop_h/v, giveway_line_h/v, giveway_tri_n/s/e/w (apex direction), zebra_h/v (+ _h2/_v2: stripes
// run ALONG traffic: zebra_v for a N-S road), dyl_n/s/e/w (UK double yellow hugging that tile edge), zigzag_h/v,
// busbox_l/m/r (E-W) and busbox_v_t/m/b (N-S), bay_line_h/v, manhole, manhole2, drain, puddle0..3, leaves0..5,
// stain0/1, crack0/1, chalk.
import { rng } from './palette.js';
import { Img } from './tiles-img.js';
import * as G from './tiles-ground.js';
import * as U from './tiles-urban.js';
import { EDGE_STYLE, MASKS, maskIndex, reduceMask, edgeTile, N, E, S, W, NE, SE, SW, NW } from './tiles-edges.js';
import { decals as paintDecals } from './tiles-decals.js';

export const MATERIALS = ['grass', 'lawn', 'flowerbed', 'pave', 'cobble', 'plaza', 'road', 'tarmac', 'sand', 'wetsand', 'shingle', 'rail', 'boardwalk', 'dirt', 'water_shallow', 'water_deep', 'floor_wood', 'floor_tile', 'floor_carpet'];
export const PRIORITY_ORDER = ['water_deep', 'water_shallow', 'wetsand', 'sand', 'shingle', 'rail', 'road', 'tarmac', 'dirt', 'cobble', 'plaza', 'pave', 'boardwalk', 'grass', 'lawn', 'flowerbed'];
const PAINT = { grass: G.grass, lawn: G.lawn, flowerbed: G.flowerbed, pave: U.pave, cobble: U.cobble, plaza: U.plaza, road: U.road, tarmac: U.tarmac, sand: G.sand, wetsand: G.wetsand, shingle: G.shingle, rail: U.rail, boardwalk: U.boardwalk, dirt: G.dirt, water_shallow: G.waterShallow, water_deep: G.waterDeep, floor_wood: U.floorWood, floor_tile: U.floorTile, floor_carpet: U.floorCarpet };
export const EDGE_MATERIALS = Object.keys(EDGE_STYLE);
const DIRS = [N, E, S, W, NE, SE, SW, NW];

// variants that carry a visible feature (use sparingly; see pickVariant). Floors: variants are DESIGNS, pick one per room.
export const FEATURE = { grass: [3, 6, 7], lawn: [1, 4, 5], pave: [2, 3], cobble: [5], plaza: [], road: [1, 2, 4], tarmac: [1, 2, 4], sand: [2, 5, 6, 7], wetsand: [4], shingle: [5], dirt: [6] };
let cache = null;
export function paintTiles() {
  if (cache) return cache;
  const prio = {}; PRIORITY_ORDER.forEach((m, i) => { prio[m] = i; }); prio.floor_wood = prio.floor_tile = prio.floor_carpet = -1;
  const baseRows = MATERIALS.length, decalList = paintDecals(), decalNames = Object.keys(decalList);
  const DECAL_Y = baseRows * 16, decalRows = Math.ceil(decalNames.length / 16), EDGE_Y = DECAL_Y + decalRows * 16;
  const H = EDGE_Y + EDGE_MATERIALS.length * 2 * 3 * 16;
  const atlasImg = new Img(256, H), bases = {};
  MATERIALS.forEach((m, mi) => { bases[m] = []; for (let v = 0; v < 8; v++) { const t = PAINT[m](v); bases[m].push(t); atlasImg.blit(t, v * 16, mi * 16); } });
  const decalPos = {}; decalNames.forEach((n, i) => { const x = (i % 16) * 16, y = DECAL_Y + Math.floor(i / 16) * 16; atlasImg.blit(decalList[n], x, y); decalPos[n] = { x, y, w: 16, h: 16 }; });
  EDGE_MATERIALS.forEach((m, ei) => {
    for (let ev = 0; ev < 2; ev++) for (let slot = 1; slot < MASKS.length; slot++) {
      const t = edgeTile(bases[m][ev * 3], m, MASKS[slot], ev);
      atlasImg.blit(t, (slot % 16) * 16, EDGE_Y + ((ei * 2 + ev) * 3 + Math.floor(slot / 16)) * 16);
    }
  });
  const atlas = {
    canvas: atlasImg.toCanvas(), tileSize: 16, materials: MATERIALS, edgeMaterials: EDGE_MATERIALS, priority: prio, variants: 8, waterFrames: 8,
    decals: decalPos, decalY: DECAL_Y, edgeY: EDGE_Y, width: 256, height: H, maskCount: MASKS.length,
    get(material, variant = 0, edgeMask = 0) {
      const mi = MATERIALS.indexOf(material); if (mi < 0) return { x: 0, y: 0 };
      const m = reduceMask(edgeMask), ei = EDGE_MATERIALS.indexOf(material);
      if (!m || ei < 0) return { x: (variant & 7) * 16, y: mi * 16 };
      const slot = maskIndex(m), ev = variant & 1;
      return { x: (slot % 16) * 16, y: EDGE_Y + ((ei * 2 + ev) * 3 + Math.floor(slot / 16)) * 16 };
    },
    // pickVariant(material, h1, h2): h1,h2 in [0,1) (e.g. from a cell hash). Plain variants most of the time,
    // feature variants (cracks, flowers, patches, inlays) about 10% of the time so they stay rare.
    pickVariant(material, h1, h2 = h1 * 7.31 % 1) {
      const f = FEATURE[material]; if (!f || !f.length) return Math.floor(h1 * 8) & 7;
      if (h2 < 0.1) return f[Math.floor(h1 * f.length)];
      const plain = [0, 1, 2, 3, 4, 5, 6, 7].filter((v) => !f.includes(v)); return plain[Math.floor(h1 * plain.length)];
    },
    decal(name, variant) { return decalPos[variant == null ? name : name + variant] || decalPos[name] || null; },
    edgeMask(material, n8) {
      const p = prio[material]; let mask = 0;
      for (let i = 0; i < 8; i++) { const nm = n8[i]; if (nm && nm !== material && prio[nm] !== undefined && prio[nm] < p && p >= 0) mask |= DIRS[i]; }
      return mask;
    },
    resolve(material, n8, variant = 0) {
      const mask = this.edgeMask(material, n8);
      if (!mask || EDGE_MATERIALS.indexOf(material) < 0) return { under: null, tile: this.get(material, variant, 0), mask: 0 };
      let under = null;
      for (let i = 0; i < 8; i++) if (mask & DIRS[i]) { const nm = n8[i]; if (!under || prio[nm] < prio[under]) under = nm; }
      return { under: this.get(under, variant, 0), underMaterial: under, tile: this.get(material, variant, mask), mask };
    },
  };
  cache = atlas; return atlas;
}
export { rng };
