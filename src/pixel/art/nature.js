// nature.js: public entry for trees, shrubs, hedges and shoreline nature. Pure painters, cached.
//
//   import { treeFor, NATURE } from './nature.js'
//
// WORLD KIND MAPPING (src/world/foliage.js: W.trees entries {x,z,y,s,kind,planter,pit}; kind default 0):
//   kind 0 -> 'oak'   1 -> 'blossom'   2 -> 'lime' (street trees, avenues)   3 -> 'pine' (conifer)   4 -> 'palm' (cabbage palm)
//   size from t.s: s < 0.85 -> 's', < 1.1 -> 'm', else 'l'.   autumn: pass 0.35 for oak/lime/blossom for the season.
//   treeFor(kind:number|string, s:number, seed:number, autumn:number) -> sprite (see nature-trees.js)
//   t.planter: draw props 'planter_box' under the tree, tree anchor raised ~0.6 m (10 px). t.pit: soil pit under it (decal 'dirt' tile).
//   (W.trees positions are in world metres: x*16, z*16 is the anchor pixel.)
//
// NATURE registry: name -> () => sprite, for everything else:
//   bush_round_{s,m,l}, bush_flowering_{s,m,l}, bush_berry_{s,m,l}, bush_low_{s,m,l}, bush_tall_{s,m,l}, topiary_{s,m,l}
//   hedges / hedges_flowering: frame index = mask N=1 E=2 S=4 W=8 (connections); tile 16x28, anchor (8,28) = south edge of the tile; see paintHedges
//     (world: 'hedge' strips in yards.js / outdoor.js, clipped hedges in the Winter Gardens block)
//   flowerbed_round_{32,48,64,80} (+ _0.._3 colour sets), tall_grass, reeds, rock_{s,m,l}, rock_mossy_{s,m,l},
//   rockpool_{0,1} (ground sprite), seaweed (2 frames), driftwood_{0,1}
import { paintTree, TREE_KINDS } from './nature-trees.js';
import * as S from './nature-small.js';

export { paintTree, TREE_KINDS };
export const KIND_BY_INDEX = ['oak', 'blossom', 'lime', 'pine', 'palm'];
export function treeFor(kind = 0, s = 1, seed = 1, autumn = 0) {
  const k = typeof kind === 'number' ? KIND_BY_INDEX[kind] || 'oak' : kind;
  return paintTree(k, s < 0.85 ? 's' : s < 1.1 ? 'm' : 'l', k === 'pine' || k === 'palm' ? 0 : autumn, seed);
}
export const NATURE = {};
for (const sz of ['s', 'm', 'l']) {
  for (const k of ['round', 'flowering', 'berry', 'low', 'tall']) NATURE[`bush_${k}_${sz}`] = () => S.paintBush(k, sz);
  NATURE[`topiary_${sz}`] = () => S.paintBush('topiary', sz);
  NATURE[`rock_${sz}`] = () => S.paintRock(sz, 1, false); NATURE[`rock_mossy_${sz}`] = () => S.paintRock(sz, 2, true);
}
NATURE.hedges = () => S.paintHedges(0); NATURE.hedges_flowering = () => S.paintHedges(1);
for (const d of [32, 48, 64, 80]) for (let i = 0; i < 4; i++) NATURE[`flowerbed_round_${d}_${i}`] = () => S.paintFlowerbedRound(d, i);
NATURE.tall_grass = () => S.paintTallGrass(1); NATURE.reeds = () => S.paintReeds(1);
NATURE.rockpool_0 = () => S.paintRockPool(1); NATURE.rockpool_1 = () => S.paintRockPool(2);
NATURE.seaweed = () => S.paintSeaweed(1); NATURE.driftwood_0 = () => S.paintDriftwood(0); NATURE.driftwood_1 = () => S.paintDriftwood(1);
