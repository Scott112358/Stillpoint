import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { parcels, paths } from '../src/core/woodland.js';
import { buildWoodland } from '../src/world/woodland.js';
import { makeCollision } from '../src/world/collide.js';
import { makeWoodland } from '../src/pixel/woodland.js';
import { bakeGroundMap, M } from '../src/pixel/groundmap.js';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/world/index.js';

test('the routes clear real railings, street furniture and trunks, and plots are vacant',async()=>{
  const ctx={layout:L,rng:makeRng(1),time:{hour:12,worldSeconds:43200},
    bus:{on(){},emit(){}},qp:(key,d)=>d,debug:{},interact:{add(){},register(){}}};
  const w=await init(ctx);
  for(const path of paths)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)*4);
    for(let j=0;j<=n;j++){
      const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n;
      assert.ok(!w.blocked(x,z,.45),'Obstruction at '+[x,z]);
    }
  }
  for(const p of parcels)for(const box of w.colliders){
    if(box.walkable||box.woodland)continue;
    if(p.x+8>box.minX && p.x-8<box.maxX && p.z+6>box.minZ && p.z-6<box.maxZ)
      assert.fail('Obstruction on '+p.name);
  }
});

test('public routes reach every address and remain walkable after development',()=>{
  const map=bakeGroundMap({layout:L});
  const cottages=L.HOUSING_SITES.filter(s=>s.kind==='cottage').map(s=>s.address);
  const reserved=[...cottages,...parcels.map(p=>({...p,w:16,d:12}))];
  assert.equal(new Set(parcels.map(p=>p.id)).size,parcels.length);
  assert.ok(parcels.some(p=>p.protected));
  for(const p of parcels) {
    assert.deepEqual(L.placePos(p.id),p.gate);
    assert.equal(L.place(p.id).type,'woodland');
    const route=L.findPath(-220,-126.5,p.x,p.z+7);
    assert.ok(route.length>2,p.id);
    assert.ok(route.slice(1,-1).every(pt=>pt.edge),p.id);
    assert.ok(p.trees.length>=7,p.id);
    for(const [i,t] of p.trees.entries()) {
      assert.equal(t.index,i);
      assert.ok(!L.isOnRoad(t.x,t.z));
    }
    for(const b of reserved) if(b.id!==p.id)
      assert.ok(Math.abs(b.x-p.x)>8+b.w/2 || Math.abs(b.z-p.z)>6+b.d/2,p.id+' overlaps '+b.id);
  }
  for(const path of paths)for(let j=1;j<path.length;j++){
    const a=path[j-1], b=path[j];
    const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)*4);
    for(let i=0;i<=steps;i++) {
      const x=a.x+(b.x-a.x)*i/steps,z=a.z+(b.z-a.z)*i/steps;
      for(const p of reserved)if(Math.abs(x-p.x)<p.w/2+.7&&Math.abs(z-p.z)<p.d/2+.7)
        assert.fail('Path inside '+p.id+' at '+[x,z]);
      assert.ok(!L.isOnRoad(x,z),'Path on road at '+[x,z]);
      const m=map.mat[Math.floor(x-map.x0)+Math.floor(z-map.z0)*map.GW];
      assert.ok([M.pave,M.dirt,M.cobble].includes(m),'Missing trail at '+[x,z]);
    }
  }
});

test('a cut, planting, regrowth, construction and a reload affect both trees and collisions',()=>{
  const p=parcels[0], t=p.trees[0];
  const state={stage:'wild',cuts:{}};
  const ctx={town:{land:new Map([[p.id,state]])},time:{day:10}};
  const W={ctx,colliders:[]};
  buildWoodland(W);
  const coll=makeCollision(L,W.colliders,[]);
  const calls=[];
  const draw=makeWoodland(ctx,{asset:key=>key,draw:(key,f,x,y,z)=>{if(x===t.x&&z===t.z)calls.push(key);}}, {});
  function check(expected,blocked){
    calls.length=0;
    draw({cam:t,W:640,H:480,zoom:1});
    assert.equal(coll.blocked(t.x,t.z,.35),blocked);
    assert.equal(calls.length,expected?1:0);
    if(expected)assert.ok(calls[0].startsWith(expected),calls[0]);
  }
  check('tree:',true);
  state.stage='open';state.use='forestry';check('tree:',true);
  state.cuts[0]={day:8,planted:null};check('grove:stump0',false);
  state.cuts[0].planted=9;check('grove:stump1',false);
  ctx.time.day=22;check('grove:stump3',false);
  delete state.cuts[0];check('tree:',true);
  state.stage='building';state.use='house';check(null,false);
  state.stage='open';check(null,false);
  ctx.town.land=new Map([[p.id,{stage:'wild'}]]);check('tree:',true);
});
