import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAnimals } from '../src/animals/index.js';
import { parcels } from '../src/core/woodland.js';
import { yard } from '../src/rural/yard.js';
import { graze } from '../src/pixel/art/new-fields.js';
import { makeWoodland } from '../src/pixel/woodland.js';
import { Birds } from '../src/life/birds.js';
import { makeRng } from '../src/core/rng.js';
import * as layout from '../src/core/layout.js';

function scene(){
  const field=parcels[0],lots=new Map(),seen=[];
  const land={revision:1,get:id=>lots.get(id)};
  const ctx={layout:{},time:{day:1},player:{position:{x:0,y:0,z:0}},town:{land},
    animalCare:{observe:(a,dt)=>({intent:a.test||'idle',trust:.8})},
    animalJev:{choose(a,c){seen.push(a.id);return c.intent;}},
    life:{pets:{all:[]},birds:{animals:[]}}};
  const A=ctx.animals=makeAnimals(ctx);
  return {A,ctx,lots,field,land,seen};
}
test('deer is drawn and solid at the exact same position, including a frozen or long step',()=>{
  const {A,ctx}=scene(),animal=A.wild.find(a=>a.kind==='doe'&&a.position.x>0);
  const {x,z}=animal.position,from={x,y:0,z:z+2};
  ctx.player.position=from;
  const p=A.collide({x,z:z-2},.4,from);
  assert.ok(p.z>=z+.89);
  const frames=[];
  const draw=makeWoodland(ctx,{asset:key=>key,draw:(k,f,x,y,z)=>frames.push({k,x,y,z})},{});
  draw({cam:{x,z},W:256,H:256,zoom:1});
  assert.ok(frames.some(a=>a.k.startsWith('grove:doe')&&a.x===x&&a.z===z));
  animal.test='flee';A.update(0);assert.equal(animal.position.z,z);
  A.update(.1);assert.ok(animal.position.z<z);
  const saved=JSON.parse(JSON.stringify(A.serialize())),at=animal.position.z;
  A.update(.1);A.load(saved);assert.equal(animal.position.z,at);
});

test('an approaching animal respects walls and stops while feeding',()=>{
  const {A,ctx}=scene();
  const a=A.wild.find(a=>a.kind==='doe'&&a.position.x>0);
  const p=a.position,original=p.z;
  ctx.player.position={x:p.x,z:p.z+4,y:0};
  a.test='approach';
  ctx.world={blocked:(x,z,r)=>z+r>original+1};
  for(let i=0;i<30;i++)A.update(.1);
  assert.ok(p.z>original&&p.z<original+1);
  a.test='stay';const hold={...p};A.update(.1);
  assert.equal(p.x,hold.x);assert.equal(p.z,hold.z);
});

test('pasture, new farms, renderer and contact grid share a body after a move',()=>{
  const {A,ctx,land,lots,field}=scene();
  const R=ctx.town.rural={ctx,s:{tasks:{}},vehicles:()=>[],U:{now:()=>1},sites:()=>[field]};
  R.yard=yard(R);
  for(const [use,kind,n] of [['dairy','cow',4],['hens','hen',9],['sheep','sheep',6]]){
    lots.set(field.id,{use,stage:'open'});land.revision++;A.update(0);
    const a=A.get(field.id+'_0');assert.equal(a.kind,kind);
    const p=a.position;
    ctx.player.position={x:p.x+2,z:p.z,y:0};
    a.test='flee';const x=p.x;A.update(.1);assert.ok(p.x<x);
    const output=[];
    graze({asset:k=>k,draw:(k,f,x,y,z)=>output.push({x,z})},field,use,0,A);
    assert.equal(output.length,n);assert.equal(output[0].x,p.x);assert.equal(output[0].z,p.z);
    assert.equal(R.yard.get(a.id).x,p.x);
    assert.ok(R.yard.blocked(p.x,p.z,.3));
  }
  lots.clear();land.revision++;A.update(0);assert.equal(A.get(field.id+'_0'),undefined);
  assert.equal(A.list.filter(a=>a.id.startsWith('meadow')).length,30);
});

test('all live species reach care and Jev, airborne, carried and retired animals do not',()=>{
  const {A,ctx,seen}=scene();
  for(const kind of ['duck','gull','pigeon'])ctx.life.birds.animals.push({id:kind+'_0',kind,x:1,z:1,y:0});
  for(const kind of ['cat','dog'])ctx.life.pets.all.push({id:kind+'_0',kind,x:1,z:1,y:0});
  A.update(.1);
  const kinds=new Set(A.list.map(a=>a.species));
  assert.equal(kinds.size,11);
  for(const kind of kinds){
    const a=A.list.find(a=>a.species===kind);
    ctx.player.position={x:a.position.x+2,y:0,z:a.position.z};
    a.test='watch';A.update(.01);
    assert.ok(seen.includes(a.id),kind);
  }
  const cat=A.get('cat_0');cat.raw.carried=true;
  ctx.life.birds.animals[0].mode='fly';
  ctx.life.pets.all.pop();seen.length=0;A.update(.1);
  assert.equal(A.get('dog_0'),undefined);
  assert.ok(!seen.includes(cat.id)&&!seen.includes('duck_0'));
});

test('paused birds hold their ground, a sprint flushes grounded pigeons and gulls before contact',()=>{
  for(const kind of ['pigeon','gull']){
    const {ctx,A}=scene();
    Object.assign(ctx,{layout,rng:makeRng(19),camera:{position:{}},bus:{emit(){}}});
    const birds=ctx.life.birds=new Birds(ctx,null,{});
    const b=birds.animals.find(b=>b.kind===kind&&b.mode!=='fly'&&b.y<1.65);
    const pl=ctx.player.position={x:b.x,z:b.z-6,y:.15};
    A.update(0);
    const frozen=A.collide({x:b.x,z:b.z+1},.4,pl);
    assert.ok(frozen.z<=b.z-.54,kind);
    for(let i=0;i<40;i++){
      pl.z+=.15;
      birds.update(.025);A.update(.025);
      if(b.mode==='fly')break;
      assert.ok(Math.hypot(pl.x-b.x,pl.z-b.z)>.5,kind);
    }
    assert.equal(b.mode,'fly');
  }
});

test('a spooked duck swims away from the shore and remains in the pond',()=>{
  const {ctx,A}=scene();
  Object.assign(ctx,{layout,rng:makeRng(19),camera:{position:{}},bus:{emit(){}}});
  const birds=ctx.life.birds=new Birds(ctx,null,{});
  const b=birds.ducks[0],pond=birds.pond;
  Object.assign(b,{x:pond.x+pond.rx*.87,z:pond.z,yaw:Math.PI/2});
  ctx.player.position={x:pond.x+pond.rx,z:b.z,y:.15};
  A.update(0);A.get(b.id).test='flee';
  for(let i=0;i<60;i++){
    A.update(.05);birds.update(.05);
    assert.ok(Math.hypot((b.x-pond.x)/pond.rx,(b.z-pond.z)/pond.rz)<1);
  }
  assert.ok(b.x<pond.x+pond.rx*.8);
});

test('an oncoming van interrupts grazing and a replacement lead retains its registered id',()=>{
  const {ctx,A}=scene(),doe=A.wild.find(a=>a.kind==='doe'&&a.position.x>0);
  const p=doe.position,z=p.z;
  ctx.player.position={x:p.x+6,y:0,z};
  ctx.life.vehicleAt=()=>({x:p.x,z:z+3,yaw:Math.PI,speed:4});
  const owner={id:'Jo'};
  ctx.life.pets.all=[{id:'dog_0',kind:'dog',owner,x:0,y:0,z:0}];
  A.update(.1);assert.equal(doe.mode,'flee');assert.ok(p.z<z);
  const replacement={...ctx.life.pets.all[0],id:'dog_1'};
  ctx.life.pets.all=[replacement];A.update(.1);
  assert.equal(A.get('lead:Jo').raw,replacement);
});
