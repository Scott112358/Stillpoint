import assert from 'node:assert/strict';
import test from 'node:test';
import * as layout from '../src/core/layout.js';
import { bus } from '../src/core/events.js';
import { makeRng } from '../src/core/rng.js';
import { InteractRegistry } from '../src/core/interact.js';
import { init } from '../src/world/index.js';
import { collectBuildings, makeStatics } from '../src/pixel/statics.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { makeCutaway } from '../src/pixel/cutaway.js';
import { boxCasters, exposedRooms, outsideRooms } from '../src/pixel/room-shapes.js';
import { spriteSurface, surface } from '../src/pixel/fx/surfaces.js';
import { roomMask, updateMask } from '../src/pixel/fx/room-mask.js';
import { fittings } from '../src/pixel/fx/fixtures.js';
import { paintInterior } from '../src/pixel/art/interiors.js';
import { buildingSpec } from '../src/pixel/artlink.js';
import { Pix } from '../src/pixel/art/buildings-kit.js';

const ctx={layout,bus,rng:makeRng(1987),quality:'low',time:{hour:12},debug:{},
  interact:new InteractRegistry(),npcs:{list:[]},qp:(_,fallback)=>fallback};
const world=ctx.world=await init(ctx);
const recs=collectBuildings(ctx).filter(b=>world.interiors[b.placeId])
  .map(b=>({b,h:{set(){}},chunk:{key:'test'},alpha:1}));
ctx.rooms=makeRooms(ctx,recs);
ctx.player={position:{}};
const find=id=>recs.find(r=>r.b.placeId===id);
const S={asset:(k,f)=>f(),add:()=>({set(){},remove(){}})};
const cut=makeCutaway(ctx,S,{interior:b=>({floor:{},walls:{oy:26},front:{},furniture:[],x0:b.minX,z0:b.minZ,d:b.d})});

function step(x,z,dt=1){
  ctx.player.position={x,z,y:.15};
  world.playerIndoors=world.isIndoors(x,z,.15);
  cut.update(dt,recs);
}
for(const [id,yard,door,z] of [['school',-102.8,-114.8,-90],['church',102.8,108.2,0]]){
  test(id+' opens at the building, keeps its yard outdoors even in X-ray, and reverses cleanly',()=>{
    const r=find(id);
    step(yard,z);
    assert.equal(world.playerIndoors,null);
    assert.equal(r.mode,'full');
    assert.ok(ctx.rooms.obscuredAt({x:door,z}));
    assert.ok(!ctx.rooms.obscuredAt({x:yard,z}));
    step(door,z,.03);
    assert.equal(world.playerIndoors,id);
    assert.equal(r.mode,'open');
    assert.ok(r.alpha>0&&r.alpha<1);
    assert.ok(Math.abs(r.alpha+r.int.a-1)<.00001);
    step(yard,z,.03);
    assert.ok(Math.abs(r.alpha+r.int.a-1)<.00001);
    step(door,z);
    assert.equal(r.alpha,0);
    assert.ok(!ctx.rooms.obscuredAt({x:door,z}));
    step(yard,z);
    assert.equal(r.alpha,1);
    assert.equal(r.int,null);
    cut.xray=true;
    step(yard,z);
    // A normal view streams three interiors per frame. This test has
    // no viewport culling and deliberately includes every public room.
    for(let i=0;i<recs.length/3;i++)cut.update(1,recs);
    assert.equal(r.mode,'open');
    assert.ok(cut.coversRoom(door,z));
    assert.ok(!cut.coversRoom(yard,z));
    const cast=boxCasters(world,[r.b]);
    assert.equal(cast.length,world.interiors[id].footprint.length);
    assert.ok(cast.every(b=>yard<b.minX||yard>b.maxX));
    if(id==='church')assert.deepEqual(cast.map(b=>b.h),[6.4,5,15.2]);
    cut.xray=false;
    step(yard,z);
  });
}
test('outdoor canopy and forecourt furniture keep their street layer',()=>{
  const s=world.interiors.school;
  assert.equal(s.furniture.filter(f=>outsideRooms(s,f)&&f.kind==='plant').length,2);
  assert.ok(!s.furniture.some(f=>outsideRooms(s,f)&&f.kind==='desk'));
  assert.equal(spriteSurface('cafe_table:#2a7f86'),surface.street);
  assert.equal(spriteSurface('int:cafe:0:floor'),surface.interior);
});
test('the visible part of a loft replaces only the converted bay of its host roof',()=>{
  const b={minX:20,minZ:0,maxX:50,maxZ:22,flats:[{loft:true,x0:6,x1:18,z0:3,z1:13}]};
  assert.deepEqual(exposedRooms(world,b,2,1.75),[{minX:26,minZ:1.25,maxX:38,maxZ:13}]);
  assert.deepEqual(exposedRooms(world,b,0,1.75),[{minX:20,minZ:-1.75,maxX:50,maxZ:22}]);
});
test('raised lamps keep clear of the actual café, market arcade and farm shop boards',()=>{
  const old=Pix.prototype.toCanvas;
  Pix.prototype.toCanvas=function(){return this;};
  try{
    for(const id of ['arcade1','farmshop','cafe']){
      const {b}=find(id);
      const {lightPlan}=paintInterior(buildingSpec(ctx,b),world.interiors[id]);
      assert.ok(lightPlan.fittings.length,id);
      const rooms=fittings(ctx,{b,int:{floor:0,lightPlan,hs:[]}},id);
      for(const {fixtures} of rooms)for(const [x,,,,mount] of fixtures)if(mount>1){
        for(const sign of lightPlan.fittings)assert.ok(Math.abs(x-b.minX-sign.x)>=sign.w/2+.35,id);
      }
    }
  }finally{ Pix.prototype.toCanvas=old; }
});
test('the dry mask follows connected hospital wings and forgets unloaded plans',()=>{
  const mask=roomMask(),view={cam:{x:135,z:-78},W:1400,H:1200,zoom:1};
  step(135,-58);
  for(let i=0;i<5;i++)cut.update(1,recs);
  updateMask(mask,cut.openRooms,view);
  assert.ok(mask.uCount.value>=3);
  for(const id of ['hospital','ward','physio'])assert.equal(find(id).mode,'open');
  step(0,0);
  updateMask(mask,cut.openRooms,view);
  assert.equal(mask.uCount.value,0);
});
test('without a painter worker every visible roof loads immediately, without repainting whole streets',()=>{
  const local={...ctx,world:{W:{}},player:null},painted=[];
  const sprites={...S,atlas:{chunkHeights:new Map(),pages:[]}};
  const art={building:b=>{painted.push(b.id);return {ax:0,ay:0};}};
  const st=makeStatics(local,sprites,collectBuildings(ctx),art);
  function frame(x,z,zoom){
    const W=832,H=554,hw=W/(32*zoom),hh=H/(32*zoom);
    st.update(.016,{W,H,zoom,cam:{x,z}});
    for(const {b,h} of st.recs)if(b.maxX>x-hw && b.minX<x+hw && b.maxZ>z-hh && b.minZ-b.h*.75<z+hh)
      assert.ok(h,b.id);
  }
  frame(-116,-90,2);
  const school=st.recs.find(r=>r.b.placeId==='school');
  assert.ok(school.h);
  assert.ok(school.chunk.recs.some(r=>!r.h));
  for(let i=0;i<2;i++){
    frame(-116,-90,1);
    frame(-153,118,2);
    frame(118,0,1);
    frame(135,-103,1);
    frame(-116,-90,2);
  }
  assert.equal(new Set(painted).size,painted.length);
});
