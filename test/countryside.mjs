import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { country, entries, spine } from '../src/core/countryside.js';
import { makeCollision } from '../src/world/collide.js';
import { buildCountry } from '../src/world/countryside.js';
import { buildTrees } from '../src/world/foliage.js';
import { westExterior } from '../src/pixel/art/west-rooms.js';
import { westLane } from '../src/pixel/countryside.js';
import { collectBuildings } from '../src/pixel/statics.js';

const W={surfaces:{},colliders:[],trees:[]};
buildCountry(W);
buildTrees(W);
const coll = makeCollision(L,W.colliders,[]);
const buildings=collectBuildings({layout:L,world:{W}});
const doors=['farmshop','workshop','mill','salvage','garage','depot','barn'];
assert.equal(buildings.filter(b=>!doors.includes(b.id)).length,L.PLACES.length,'generic facades would cover the farm');
for(const id of doors){
  const [b,...duplicates]=buildings.filter(q=>q.id===id);
  assert.ok(b.enterable&&b.spec&&!duplicates.length,id);
  const door=W.interiors[id].door;
  assert.equal(coll.blocked(door.x,door.z,.4),false,id);
  assert.ok(coll.blocked(door.x-2,door.z,.4),id+' has a solid wall');
  let pos={x:door.x,z:door.z+1.5};
  for(let i=0;i<38;i++)pos=coll.collide(pos.x,pos.z-.15,.4);
  assert.ok(pos.z<door.z-3.6,id+' enter');
  for(let i=0;i<38;i++)pos=coll.collide(pos.x,pos.z+.15,.4);
  assert.ok(pos.z>door.z+1.4,id+' exit');
}
assert.ok(coll.blocked(country.mill.x-2,country.mill.z-5),'millstone');
for(const [id,{x,z,name}] of Object.entries(country)){
  const p=L.place(id);
  assert.deepEqual(p.center,{x,z});
  assert.equal(p.name,name);
  assert.equal(coll.blocked(x,z,1),false,id);
  for(const entry of entries){
    const route=L.findPath(-188.5,entry,x,z);
    assert.ok(route.length>2,id);
    assert.ok(route.some(q=>q.x===spine||q.x===x));
    for(let i=1;i<route.length;i++){
      const a=route[i-1],b=route[i];
      if(b.x>-191&&a.x>-191)continue;
      const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)*4);
      for(let j=0;j<=steps;j++){
        const t=j/(steps||1), px=a.x+(b.x-a.x)*t, pz=a.z+(b.z-a.z)*t;
        assert.ok(!coll.blocked(px,pz,0.55),id+' path blocked at '+px+', '+pz);
      }
    }
  }
}

// Exercise the production pixel painters in Node without loading WebGL.
const original=globalThis.OffscreenCanvas;
globalThis.OffscreenCanvas=class {
  getContext(){return {
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:im=>{this.pixels=im.data;},
  };}
};
try{
  const cache=new Map(), seen=[];
  let phase=0, apples=4;
  const plots={};
  const recs=buildings.map(b=>({b,h:{},alpha:1}));
  const draw=westLane({pixel:{statics:{recs}},town:{rural:{phase:()=>phase,stock:(_,item)=>item==='apple'?apples:0,s:{plots}}}},{
    asset(key,fn){
      if(!cache.has(key)){
        const a=fn();
        assert.ok(a.canvas.pixels.some(x=>x),key);
        cache.set(key,a.canvas.pixels);
      }
      return key;
    },
    draw(k,f,x,y,z){seen.push([k,x,y,z]);}
  });
  draw(0,0,0,30,20);
  assert.equal(cache.size,0);
  for(const [i,stage] of ['planned','building','open','open'].entries()){
    phase=i;
    plots.plot1={stage,type:i===3?'mill':'greenhouse'};
    draw(i,-220,0,55,170);
    assert.ok(cache.has('west:crop:wheat'+i+'0'));
  }
  // Greenhouses now use the streamed building painter and keep their growth phases.
  const glass=i=>westExterior('greenhouse',i).canvas.pixels;
  assert.ok(glass(2).some(x=>x));
  assert.notDeepEqual(glass(0),glass(2));
  assert.notDeepEqual(cache.get('west:sails:6'),cache.get('west:sails:21'));
  assert.notDeepEqual(cache.get('west:crop:wheat00'),cache.get('west:crop:wheat30'));
  const frames=t=>{seen.length=0;draw(t,-220,0,55,170);return seen.slice();};
  assert.deepEqual(frames(5),frames(5));
  assert.ok(frames(5).some(([key])=>key==='west:crate:apple4'));
  apples=0;
  assert.ok(!frames(5).some(([key])=>key.startsWith('west:crate:')));
  for(const kind of ['hen','sheep','cow']){
    const at=t=>frames(t).filter(([key])=>key.startsWith('west:'+kind)).map(([,x,z])=>[x,z]);
    assert.notDeepEqual(at(0),at(2));
  }
}finally{
  if(original)globalThis.OffscreenCanvas=original;
  else delete globalThis.OffscreenCanvas;
}
console.log('West Lane routes, gates, animals, sails, construction and crop stages passed');
