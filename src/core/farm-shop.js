import { country, structures } from './countryside.js';

// Keep the scheduled stop on the public lane. The physical door is set back
// from it, so delivery vans and passing walkers never enter the building.
const {x,z:lane,name}=country.farmshop;
const [w,d]=structures.farmshop;
const front=lane-1.7,z=front-d/2;
const door={x,z:front},till={x,z:z-.75};
export const farmShop={id:'farmshop',name,x,z,w,d,h:5,type:'shop',side:'S',entrance:door,
  center:{x,z},door,till,staff:{x:x+.65,z:till.z-1.1},bounds:{minX:x-w/2,maxX:x+w/2,minZ:front-d,maxZ:front}};

export function inFarmShop(pos) {
  const b=farmShop.bounds;
  return !!pos&&pos.x>b.minX&&pos.x<b.maxX&&pos.z>b.minZ&&pos.z<b.maxZ;
}

const teal='#326359',wood='#92603e';
export const shopFittings=[
  ['counter',0,-.75,4.2,.92,{col:teal,top:'#e2b57c',deco:['till','scales']}],
  ['cabinet',-3.6,-3.35,3.35,.8,{col:wood,deco:'sink'}],
  ['fridge',4.85,-3.2,1.4,1.05],
  ['shelf',2.92,-3.4,1.98,.72,{col:wood,seed:75}],
  ['crates',-4.9,-1.84,1.3,1.46],['crates',4.94,-1.84,1.15,1.35],
  ['plant',-5.08,3.24,.72,.72],['plant',5.08,3.24,.72,.72],
];
for(const s of [-1,1]){
  shopFittings.push(['shelf',s*5.45,1.28,.6,2.86,{col:wood,seed:s+2}]);
  for(const a of [.55,2.66])shopFittings.push(['table',s*2.92,a,2.4,1.05,{col:wood}]);
}
export const displays=[[-3.53,.55],[-2.31,.55],[-3.53,2.66],[-2.31,2.66],
  [2.31,.55],[3.53,.55],[2.31,2.66],[3.53,2.66],[-1.3,-.75]];

export function buildFarmShop(W){
  const {bounds,center,staff}=farmShop;
  W.farmShop=farmShop;
  (W.interiors??={}).farmshop={bounds,center,till,door,spots:[{...staff,kind:'stand',rotY:0}]};
  const box=(a,b,width,depth,h)=>W.colliders.push({country:true,minX:x+a-width/2,maxX:x+a+width/2,
    minZ:z+b-depth/2,maxZ:z+b+depth/2,h});
  box(0,-d/2+.1,w,.2,5);
  for(const s of [-1,1]){
    box(s*(w/2-.1),0,.2,d,5);
    box(s*3.5,d/2-.1,5,.2,5);
  }
  for(const [,a,b,width,depth] of shopFittings)box(a,b,width,depth,1);
}

export function fitFarmShop(I){
  I.style.dado=teal;
  I.floor('wood','#c18c56');
  I.floor('check','#d8c2a1',[-5.9,-3.92,5.9,-.75]);
  I.rug(-1.05,.6,1.05,3.65,teal,'#e7bf77');
  I.wall('board',0,3.6,{title:'WEST LANE',bg:teal});
  for(const s of [-1,1])I.wall('window',s*3.8,2.2);
  for(const f of shopFittings)I.at(...f);
  return {doorW:2};
}
