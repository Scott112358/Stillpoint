// The walks are public rights of way. Buildings stop a metre before the
// gate even after the last tree has gone. Plot and tree numbers are save IDs.
export const wooded = land => !land || land.stage==='wild' || land.use==='forestry';
export function treeCover(p,lot,day){
  if(!wooded(lot))return 0;
  return p.trees.reduce((sum,t)=>{
    const cut=lot?.cuts?.[t.index];
    return sum+(!cut?1:cut.planted==null?0:Math.min(1,Math.max(0,(day-cut.planted)/14))*.8);
  },0)/p.trees.length;
}
const lots = [
  [1,-201,-162,'Elder Bank'], [2,-174,-163,'Badger Hill',true],
  [3,-148,-166,'Coppice End'], [4,-121,-162,'Ash Fold'],
  [5,-96,-161,'Hazel Brake'], [6,-73,-162,'Beech Halt',true],
  [7,-16,-161,'Rookery Wood'], [8,9,-160,'Primrose Rise'],
  [9,35,-164,'Briar Holt',true], [10,61,-160,'Nut Walk'],
  [11,87,-162,'Foxglove Bank'], [12,111,-165,'Hawthorn Edge'],
  [13,136,-167,'Bluebell Hollow',true], [14,160,-163,'Birch End'],
  [15,187,-159,'Keeper’s Corner'], [16,215,-163,'Stag Wood',true],
  [17,239,-144,'East Spinney'], [18,206,-130,'Plover Rise'],
  [19,238,-117,'Holly Bank'], [20,210,-102,'Rowan Grove',true],
  [21,239,-88,'Owl Hurst'], [22,208,-72,'Mossy Dell'],
  [23,240,-61,'Bramble Hill'], [24,209,-17,'Alder Lea'],
  [25,238,-10,'Fallow Glade',true], [26,207,7,'Chestnut Wood'],
  [27,239,15,'Fern Gully'], [28,208,55,'Gorse Hill'],
  [29,238,65,'Orchid Bank',true], [30,207,82,'May Copse'],
  [31,239,91,'Oak Fold'], [32,210,109,'Salt Wind Wood'],
  [33,238,119,'Seaward Pines',true], [34,238,145,'Sand Martin Hill'],
  [35,-236,101,'Stile Bank'], [36,-205,101,'Clover Rise'],
  [37,-236,119.5,'Quince Wood'], [38,-205,119.5,'Damson Way'],
  [39,-236,139,'Coast Coppice'],
];
import { pavementCorner } from './lane-plan.js';
const point = ([x,z]) => pavementCorner(x,z);
export const parcels = lots.map(([number,x,z,name,safe=false]) => {
  // Each grove has its own seed so new land never moves an existing trunk.
  let seed = number * 98713;
  const rand = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
  const trees = [];
  const count = safe ? 13 : 7 + number % 4;
  for (let i=0; i<300 && trees.length<count; i++) {
    const tx = x + rand()*15 - 7.5, tz = z + rand()*10.5 - 5.5;
    if (trees.some(t=>Math.hypot(tx-t.x,tz-t.z)<3.2)) continue;
    const kind = number>=32 && rand()<0.72 ? 3 : Math.floor(rand()*4);
    trees.push({x:tx,z:tz,index:trees.length,kind,size:rand()<0.36?1.25:1});
  }
  return {id:'wood_'+number,name,x,z,gate:{x,z:z+7},trees,protected:safe};
});

// Permanent wildlife ranges. Each pair owns one saved animal ID. These
// original home ranges must stay independent of path bends, junctions and
// pavement projection, which can all change without a change in habitat.
export const wildlifeRanges=[
  [[-220,-126.5],[-220,-145],[-213,-154],1,[-188.5,-152],2,[-160,-155],3,
    [-135,-155],4,[-107,-153],5,[-85,-150],6,[-64,-155],[-60,-159],[-46,-161],[-31,-154],
    7,[-3,-152],8,[23,-151],9,[48,-153],10,[73,-151],11,[98.5,-154],12,[124,-157],
    13,[148,-156],14,[173,-152],15,[199,-152],16,[224,-149]],
  [[224,-136],[220,-123],[223,-109],[225,-95],[222,-81],[219,-65],
    [227,-54],[234,-50],[236,-40],[232,-32],[224,-27],[220,-10],[223,-3],
    [221,14],[227,22],[236,22],[239,33],[232,40],[222,48],[220,58],[224,68],
    [222,75],[219,84],[223,97],[224,110],[222,126.5],[226,138],[223,149]],
].map(range=>range.map(k=>Array.isArray(k)?{x:k[0],z:k[1]}:parcels[k-1].gate));

// The northern walk threads between the north road and the platforms.
// The eastern walk weaves between groves and follows both cottage lanes.
import { railStops } from './rail-line.js';
const routes = [
  [[-220,-126.5],[-220,-145],[-213,-153],1,[-188.5,-155],2,[-160,-156],3,
    [-135,-155],4,[-107,-154],5,[-85,-154],6,[-64,-155],[-60,-159],[-46,-161],[-31,-154],
    7,[-3,-153],8,[23,-153],9,[48,-153],10,[73,-153],11,[98.5,-154],12,[124,-158],
    13,[148,-156],14,[173,-152],15,[199,-152],16,[224,-149],[224,-136]],
  [[224,-136],[220,-123],[223,-109],[225,-95],[222,-81],[219,-65],
    [227,-54],[234,-50],[236,-40],[232,-32],[224,-27],[220,-10],[223,-3],
    [221,14],[227,22],[236,22],[239,33],[232,40],[222,48],[220,58],[224,68],
    [222,75],[219,84],[223,97],[224,110],[222,126.5],[226,138],[223,149]],
  [[-188.5,-155],[-188.5,-143.5]], [[-85,-154],[-81.5,-143.5]],
  [[-3,-153],[-8.5,-143.5]], [[98.5,-154],[98.5,-143.5]],
  [15,[188.5,-143.5]], [[224,-136],17], [[220,-123],18,[196,-123],[188.5,-126.5]],
  [[223,-109],19], [[225,-95],20], [[222,-81],21], [[219,-65],22],
  [[227,-54],23], [[232,-32],[223,-36.5],[205,-36.5],[188.5,-36.5]],
  [[220,-10],24], [[223,-3],25], [[221,14],26], [[236,22],27],
  [[232,40],[223,36.5],[205,36.5],[188.5,36.5]], [[220,58],[218,62],28],
  [[224,68],[228,72],29], [[222,75],[216,89],30], [[223,97],[228,98],31],
  [[224,110],[219,116],32], [[222,126.5],33], [[222,126.5],[205,129],[188.5,126.5]],
  [[223,149],[228,152],34],
  // Stop the gravel at the paving. Cross the railing line north of its first post.
  [[226,138],[216,138],[213,141]],
  [[-220,126.5],[-220,108]], [35,[-220,108],36],
  [37,[-220,126.5],38], [[-220,126.5],[-225,133],[-225,143],[-227,146],39],
  ...railStops.map(s => [s.link,[s.x,s.z]]),
];
const anchors=routes.map(route=>route.map(k=>Array.isArray(k)?point(k):parcels[k-1].gate));
export const paths=anchors.slice();
export const woodlandBends=[];
// Keep gate, junction and tram anchors in the original save order. Ease
// the northern trail round the backs of the plots, flattening by gates.
const north=anchors[0];
paths[0]=[north[0]];
for(let i=1;i<north.length;i++){
  const a=north[i-1],b=north[i];
  if(b.x-a.x>5&&Math.abs(b.z-a.z)>1&&i>2){
    const turns=[.25,.75].map(t=>({
      x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t*t*(3-2*t)
    }));
    paths[0].push(...turns);
    woodlandBends.push([a,...turns,b]);
  }
  paths[0].push(b);
}
export function linkWoodland(nav, place) {
  for (const p of parcels) place(p.id).navNode = nav.add(p.gate.x,p.gate.z,'place:'+p.id);
  for (const path of anchors) {
    let prev;
    for (const {x,z} of path) {
      const node = nav.add(x,z,'woodland');
      if (prev!==undefined && !nav.nodes[node].adj.some(i=>{
        const e=nav.edges[i]; return e.a===prev || e.b===prev;
      })) nav.link(prev,node,{offPavement:true});
      prev=node;
    }
  }
}
