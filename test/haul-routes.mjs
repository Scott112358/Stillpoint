import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { country, entries, fields } from '../src/core/countryside.js';
import { SHOPS } from '../src/econ/catalog.js';
import { buildGraph } from '../src/life/graph.js';
import { buildCountry } from '../src/world/countryside.js';
import { buildTrees } from '../src/world/foliage.js';
import { makeCollision } from '../src/world/collide.js';
import { depotBays, route, routeLength, tractorRoute, vehiclePose } from '../src/rural/routes.js';

const W={surfaces:{},colliders:[],trees:[]};
buildCountry(W);
buildTrees(W);
const coll=makeCollision(L,W.colliders,[]);
const sites=[...Object.keys(country),...Object.keys(SHOPS),'library','townhall',
  ...depotBays.map((_,i)=>'bay'+i)];
const line=[{x:0,z:0},{x:0,z:3},{x:7,z:3}];
assert.equal(routeLength(line),10);
assert.deepEqual(vehiclePose(line,-1),{x:0,z:0,yaw:0});
assert.deepEqual(vehiclePose(line,.5),{x:2,z:3,yaw:Math.PI/2});
assert.deepEqual(vehiclePose(line,2),{x:7,z:3,yaw:Math.PI/2});
assert.deepEqual(route('outside','mill'),route('depot','mill'));
assert.equal(depotBays.length,4);

function sample(points,check){
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*3);
    assert.ok(n>0);
    for(let j=0;j<=n;j++)check(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n);
  }
}
const stops=new Map();
let count=0;
for(const from of sites)for(const to of sites){
  if(from===to)continue;
  const path=route(from,to);
  assert.equal(path,route(from,to));
  assert.ok(routeLength(path)>0,from+' to '+to);
  for(const [id,p] of [[from,path[0]],[to,path.at(-1)]]){
    if(stops.has(id))assert.deepEqual(p,stops.get(id),id);
    else stops.set(id,p);
  }
  sample(path,(x,z)=>{
    if(x>=-185){
      if(!L.isOnRoad(x,z))assert.fail(from+' to '+to+' off road at '+[x,z]);
    }else{
      if(coll.blocked(x,z,.93))assert.fail(from+' to '+to+' blocked at '+[x,z]);
      // The north-west carriageway bows out as far as x=-195.
      if(x>-197&&!L.isOnRoad(x,z)&&!entries.some(v=>Math.abs(z-v)<12))assert.fail('Missing west entrance');
      for(const f of fields)if(x>f.x0&&x<f.x1&&z>f.z0&&z<f.z1)assert.fail('Van in field');
    }
  });
  count++;
}
const {parking}=buildGraph(L);
for(const [id,{x,z}] of stops){
  if(x> -185)assert.ok(parking.every(p=>Math.hypot(x-p.x,z-p.z)>5),id+' blocks parking');
}
for(const [i,p] of depotBays.entries()){
  const bay='bay'+i;
  assert.deepEqual(stops.get(bay),{x:p.x,z:p.z});
  // Check both bumpers through the tight turn past the depot wall.
  for(const dest of ['depot','garage']){
    const points=route(bay,dest),len=routeLength(points);
    for(let s=0;s<=len;s+=.1){
      const {x,z,yaw}=vehiclePose(points,s/len);
      for(const u of [-2.25,2.25])for(const v of [-.91,.91]){
        assert.ok(!coll.blocked(x+u*Math.sin(yaw)+v*Math.cos(yaw),z+u*Math.cos(yaw)-v*Math.sin(yaw)));
      }
    }
  }
}
for(const site of ['farm','allotments']){
  const path=tractorRoute(site);
  assert.deepEqual(path[0],stops.get(site));
  assert.deepEqual(path.at(-1),path[0]);
  const rows=new Map();
  sample(path,(x,z)=>{
    if(coll.blocked(x,z,1.05))assert.fail(site+' blocked at '+[x,z]);
    for(const f of fields){
      if(!(x>f.x0&&x<f.x1&&z>f.z0&&z<f.z1))continue;
      assert.ok(f.crop&&(site==='farm')===(f.crop!=='veg'));
      if(Math.abs(x-(f.x0+f.x1)/2)<.2){
        if(!rows.has(f.crop))rows.set(f.crop,new Set());
        rows.get(f.crop).add(z);
      }
    }
  });
  for(const f of fields.filter(f=>f.crop&&(site==='farm')===(f.crop!=='veg'))){
    const passes=rows.get(f.crop);
    assert.ok(passes?.size>=6);
    for(let z=f.z0+3,i=0;z<=f.z1-1;z+=1.5,i++){
      if(i%5!==4)assert.ok([...passes].some(p=>Math.abs(p-z)<=1.5),f.crop+' row '+z);
    }
  }
}
console.log(count+' van routes and both tractor circuits checked');
