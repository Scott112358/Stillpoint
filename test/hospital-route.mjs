import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { clinicalDesks, hospitalStations, hospitalWings, hospitalWorker } from '../src/core/hospital-plan.js';
import { fitPublic } from '../src/world/fit-public.js';
import { finishFurniture } from '../src/world/furniture.js';
import { paintInterior } from '../src/pixel/art/interiors.js';
import { Pix } from '../src/pixel/art/buildings-kit.js';
import { Routine } from '../src/npc/routine.js';
import { claimWorkSpot } from '../src/npc/staffspot.js';

const W={L,interiors:{},surfaces:{},reserved:[],colliders:[],furniture:[]};
fitPublic(W,L.place('hospital'));
for(const wing of hospitalWings)fitPublic(W,{...wing,side:'S',facing:0,entrance:{x:wing.x,z:-90}});
finishFurniture(W);
const solid=(x,z,r=.4)=>W.colliders.find(c=>!c.walkable&&
  x>=c.minX-r&&x<=c.maxX+r&&z>=c.minZ-r&&z<=c.maxZ+r);
function walk(x0,z0,x1,z1){
  const steps=Math.ceil(Math.hypot(x1-x0,z1-z0)*20);
  for(let k=0;k<=steps;k++){
    const x=x0+(x1-x0)*k/steps,z=z0+(z1-z0)*k/steps;
    assert.equal(solid(x,z),undefined,'Obstruction at '+x+', '+z);
  }
}
test('street to both wings has an unbroken route, with real walls either side',()=>{
  walk(135,-54,135,-75);
  for(const p of hospitalWings){
    walk(135,-75,p.x,-75);
    walk(p.x,-75,p.x,p.id==='ward'?-95.7:-109);
    for(const x of [p.x-2,p.x+2])assert.ok(solid(x,-90,.08));
    assert.ok(solid(p.x,-116));
  }
  assert.equal(W.interiors.hospital.beds.length,20);
  assert.equal(W.interiors.ward.beds.length,12);
});
test('hospital counters separate visitors and staff with clear standing points',()=>{
  walk(131.6,-60.6,140.8,-60.6);
  walk(140.8,-60.6,140.8,-63.7);
  walk(135,-72,132,-72);
  for(const k of clinicalDesks){
    const s=hospitalStations[k],n=hospitalWorker(k);
    assert.ok(!solid(s.x,s.z),k+' visitor');
    assert.ok(!solid(n.x,n.z),k+' staff');
    assert.ok(solid(n.x,n.z+1.1),k+' counter');
  }
  assert.ok(W.interiors.hospital.spots.filter(s=>s.tag==='waiting').length>=16);
});
test('clinical staff keep clinical work points, visitors use waiting chairs and family can visit',()=>{
  const patient={id:'family',life:{hospital:{}}};
  const routine=Object.assign(Object.create(Routine.prototype),{
    ctx:{world:W,npcs:{list:[patient]},layout:L},rng:()=>0,spotUse:new Map()
  });
  assert.equal(claimWorkSpot(routine,{jobKey:'nurse'},'hospital',{}).tag,'nursing');
  assert.equal(claimWorkSpot(routine,{jobKey:'doctor'},'hospital',{}).tag,'medical');
  assert.equal(routine.claimSpot({},'hospital','seat').tag,'waiting');
  const family={goal:{block:{who:patient.id}}};
  assert.equal(routine.claimSpot(family,'hospital','seat').tag,'visit:0');
});
test('the wing layouts share their actual clinical equipment with the pixel view',()=>{
  const canvas=Pix.prototype.toCanvas;
  try{
    Pix.prototype.toCanvas=function(){return this;};
    for(const wing of hospitalWings){
      const room=W.interiors[wing.id];
      const art=paintInterior({...wing,type:wing.id,facing:'s'},room);
      assert.deepEqual(art.unmatched,[]);
      assert.equal(art.furniture.length,room.furniture.length);
      assert.ok(art.front.canvas.get(128,6)===0);
    }
  }finally{Pix.prototype.toCanvas=canvas;}
});
