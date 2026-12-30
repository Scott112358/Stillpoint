import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { bus } from '../src/core/events.js';
import { makeRng } from '../src/core/rng.js';
import { InteractRegistry } from '../src/core/interact.js';
import { init } from '../src/world/index.js';
import { findSpots } from '../src/activities/spots.js';
import { Pix } from '../src/pixel/art/buildings-kit.js';
import { paintInterior } from '../src/pixel/art/interiors.js';
import { specFromPlace } from '../src/pixel/art/buildings.js';
import { buildingSpec } from '../src/pixel/artlink.js';
import { collectBuildings } from '../src/pixel/statics.js';

const ctx={layout,bus,rng:makeRng(1987),quality:'low',time:{hour:12},debug:{},
  interact:new InteractRegistry(),npcs:{list:[]},qp:(_,fallback)=>fallback};
const world=ctx.world=await init(ctx);
const H=world.home.house, spec=specFromPlace(layout.place('home'));
function point(x,z,up=false) {
  const [u,y,v]=H.F.p(x,up?2.8:0,z);
  return {x:u,y,z:v};
}
function clear(p) {
  const q=world.collide(p.x,p.z,.4,undefined,p.y);
  return Math.hypot(p.x-q.x,p.z-q.z)<1e-6;
}
// Inspect the actual typed pixel buffers without requiring a DOM in Node.
Pix.prototype.toCanvas=function(){return this;};
const plans=[0,1].map(floor=>paintInterior(spec,world.interiors.home,{floor}));
const wall=(level,x,z)=>plans[level].walls.canvas.get(Math.round((x+8)*16),plans[level].walls.oy+Math.round((z+7)*16));

for(const [name,level,horizontal,at,low,high] of [
  ['kitchen arch',0,true,1.5,-2,.3],
  ['hall door',0,false,1.9,5.55,6.45],
  ['bedroom door',1,false,.6,-1.7,-.6],
  ['bathroom door',1,true,-1.95,2,3.1],
]) test(name+' has visible jambs and no wall across the actual opening',()=>{
  const along=(n,offset=0)=>horizontal?[n,at+offset]:[at+offset,n];
  for(let n=low+.07;n<high-.05;n+=.06) {
    for(const offset of [-.05,0,.05,.12]) assert.equal(wall(level,...along(n,offset)),0,n.toFixed(2));
  }
  for(const n of [low-.1,high+.1]) {
    assert(wall(level,...along(n)));
    assert(!clear(point(...along(n),level)));
  }
  for(const sign of [-1,1]) for(let n=-.6;n<=.6;n+=.05)
    assert(clear(point(...along((low+high)/2,n*sign),level)),name+' blocked at '+n);
});
test('only the ground floor opens to the street, and the back is solid',()=>{
  const x=Math.round(10.6*16);
  assert.equal(plans[0].front.canvas.get(x,8),0);
  assert(plans[1].front.canvas.get(x,8));
  assert(clear(point(2.6,6.9)));assert(!clear(point(2.6,6.9,true)));
  for(const level of [0,1]) {
    assert(wall(level,1.3,-4.9));
    assert(!clear(point(1.3,-4.9,level)));
  }
});
test('the stairwell has a solid rail upstairs and a cupboard underneath',()=>{
  assert(wall(0,2.6,-.4));assert.equal(wall(1,2.6,-.4),0);
  assert(wall(1,1.9,1.5));assert(wall(1,2.6,3.2));assert.equal(wall(0,2.6,3.2),0);
  for(const dir of [1,-1]) {
    let y=dir===1?H.K+2.8:H.K;
    for(let j=0;j<=100;j++){
      const p=point(2.6,1.4+dir*(j-50)*.05);
      const next=H.ground(p.x,p.z,y);
      assert(Math.abs(next-y)<.16);
      assert(clear({...p,y}));
      y=next;
    }
    assert(Math.abs(y-H.K-(dir===1?0:2.8))<1e-6);
  }
});
test('home activity standing points clear furniture and connect to the stairs or hall',()=>{
  const spots=findSpots(ctx).home;
  for (const level of [0,1]) {
    const targets=level?['basinAt','toiletAt','bedSide']:['cookAt','teaAt','sinkAt'];
    const queue=[[26,level?-11:60]], seen=new Set();
    for(let i=0;i<queue.length;i++) {
      const [x,z]=queue[i],key=x+','+z;
      if(seen.has(key)||x< -32||x>32||z< -47||z>67) continue;
      const p=point(x/10,z/10,level);
      if(!clear(p)||H.ground(p.x,p.z,p.y)!==p.y)continue;
      seen.add(key);
      queue.push([x-1,z],[x+1,z],[x,z-1],[x,z+1]);
    }
    for(const key of targets) {
      const p=spots[key];
      assert(clear(p),key);
      const [x,z]=H.local(p.x,p.z);
      assert(seen.has(Math.round(x*10)+','+Math.round(z*10)),key+' unreachable');
    }
  }
  assert(clear(world.home.life.sofaSeat.stand));
  // Keep a walkable viewing position clear of the armchair and corner of
  // the fireplace. The loo's standing mark is tangent to the porcelain.
  for(const [id,p,target,r] of [
    ['tv',point(-2.1,5.05),point(-2.4,5.65),2],
    ['loo',point(.2,-3.6,true),spots.toiletAt,1.1],
  ]) {
    assert.equal(H.collide(p.x,p.z,.4,p.y),null,id);
    assert.equal(H.roomAt(p),H.roomAt(target));
    assert(Math.hypot(p.x-target.x,p.z-target.z)<r);
  }
});
test('home furniture never offers actions on the wrong side of a partition or floor',()=>{
  const probe=(id,from,to,kind='activity')=>{
    const registry=new InteractRegistry();
    registry.register({id,kind,radius:2,getPosition:o=>o.copy(to),actions:()=>[{key:'E'}]});
    assert.equal(registry.nearest(ctx,from,null),null,id);
    assert.equal(registry.nearest(ctx,to,null).item.id,id);
  };
  probe('home_books',point(1,.9),point(1.1,2.2));
  probe('home_wardrobe',point(2.6,5.3),point(2.1,5.3,true));
  probe('home_cat',point(2.55,3.6),point(.98,3.62),'animal');
  probe('home_bath',point(-2,-1.2,true),point(-2,-3,true));
  probe('player_bench_10',point(.4,-.75,true),point(.4,-.75),'seat');
});
test('shell door widths, pixels and walkable entrances match in every orientation',()=>{
  const checked=[];
  for(const b of collectBuildings(ctx)){
    const room=world.interiors[b.placeId];
    if (!room?.doorW) continue;
    const s=buildingSpec(ctx,b), I=paintInterior(s,room);
    const facing=s.facing, along='ns'.includes(facing), {x,z}=I.door;
    const sample=u=>facing==='s'?I.front.canvas.get(u,6):facing==='n'?
      I.walls.canvas.get(u,I.walls.oy-6):I.walls.canvas.get(facing==='e'?I.walls.w-2:1,u+I.walls.oy);
    const mid=along?x:z;
    for(let u=mid-room.doorW/2+.1;u<mid+room.doorW/2-.08;u+=.08)
      assert.equal(sample(Math.round(u*16)),0,b.placeId+' '+facing+' '+u);
    for(const sign of [-1,1]) assert(sample(Math.round((mid+sign*(room.doorW/2+.1))*16)),b.placeId+' jamb');
    const p={x:s.x-s.w/2+x,y:H.K,z:s.z-s.d/2+z};
    assert(clear(p),b.placeId+' physical doorway');
    checked.push(b.placeId);
  }
  assert(checked.length>=20,checked.join(', '));
});
