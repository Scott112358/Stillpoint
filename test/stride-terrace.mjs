import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/world/index.js';
import { collectBuildings } from '../src/pixel/statics.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { buildingSpec } from '../src/pixel/artlink.js';
import { paintBuilding } from '../src/pixel/art/buildings.js';
import test from 'node:test';
import { Pets } from '../src/life/pets.js';
import { PetRoutes,petRadius } from '../src/life/pet-route.js';
import { facing8,foot,trackStride,strideLength } from '../src/core/gait.js';

globalThis.OffscreenCanvas=class {
  getContext(){return {
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{this.pixels=new Uint32Array(image.data.buffer);}
  };}
};
const ctx={layout,bus:new EventEmitter(),debug:{},time:{worldSeconds:0},npcs:{list:[]},
  interact:{register(){}},qp:(k,d)=>d,rng:makeRng(42),quality:'low'};
ctx.world=await init(ctx);
const recs=collectBuildings(ctx).map(b=>({b,h:{},alpha:1,mode:'full',x:b.minX+b.w/2,z:b.maxZ}));
ctx.town={council:{stage:()=>4}};
const rooms=ctx.rooms=makeRooms(ctx,recs);

test('each terrace shares addresses, front doors, party walls, garden gates and interiors',()=>{
  let total=0;
  for(const {b} of recs){
    const spec=buildingSpec(ctx,b);
    if(spec.type!=='terrace'||!b.units)continue;
    const art=paintBuilding(spec);
    assert.equal(art.doors.length,b.units.length,b.id);
    const offset=art.roofRect.x;
    for(const [i,u] of b.units.entries()){
      total++;
      const x=layout.place(u.id).entrance.x;
      assert.ok(Math.abs(art.doors[i].x-offset-(x-b.minX)*16)<=.501,u.name);
      assert.equal(rooms.addresses.get(u.id).unit,u);
      if(!b.site&&b.w>12){
        const z=u.facing==='s'?b.maxZ+1.4:b.minZ-1.4;
        assert.equal(ctx.world.blocked(x,z,.21),false,'gate at '+u.name);
      }
      if(i&&u.facing==='s')assert.ok(Math.abs(art.joins[i-1]-offset-u.x0*16)<=.501,u.name);
    }
  }
  assert.ok(total>=layout.RESIDENCES.length);
});

test('eight headings, lifted return, planted stance and distance-driven steps',()=>{
  assert.deepEqual(Array.from({length:8},(_,i)=>facing8(i*Math.PI/4)),['down','downRight','right','upRight','up','upLeft','left','downLeft']);
  assert.equal(facing8(-Math.PI/4),'downLeft');
  assert.equal(facing8(.4,'down'),'down');
  assert.equal(foot(.25,true).lift,0);
  assert.ok(foot(.2,true).forward>foot(.3,true).forward);
  assert.ok(foot(.2,false).forward<foot(.3,false).forward);
  assert.equal(foot(.25,false).lift,1);
  const row={};
  assert.equal(trackStride(row,0,0,'walk',1.7),0);
  const d=strideLength(1.7,false)/4;
  assert.equal(trackStride(row,d,0,'walk',1.7),.25);
  assert.equal(trackStride(row,d,0,'walk',1.7),.25);
  assert.equal(trackStride(row,40,40,'walk',1.7),.25);
});

const pets=Object.assign(Object.create(Pets.prototype),{ctx,routes:new PetRoutes(ctx)});
function dog(x,z,gx,gz){
  return {kind:'dog',scale:1,id:'test',x,z,y:.15,yaw:Math.PI,state:'walk',goal:{x:gx,z:gz,speed:1.3}};
}
test('the café counter forces a detour, including on coarse simulation ticks',()=>{
  for(const dt of [1/60,.28]){
    const a=dog(-60,111.5,-60,109.45);
    let around=false;
    for(let t=0;t<18;t+=dt){
      pets._move(a,dt);
      if(a.x>-57.8)around=true;
      assert.equal(ctx.world.blocked(a.x,a.z,.10),false);
      if(!a.goal||Math.hypot(a.x+60,a.z-109.45)<.1)break;
    }
    assert.ok(around);
    assert.ok(Math.hypot(a.x+60,a.z-109.45)<.1,JSON.stringify(a));
  }
});
test('walking against an unreachable counter stops the paws and leads pick clear sniffing spots',()=>{
  const a=dog(-61,111.45,-61,110.6);
  for(let k=0;k<170;k++)pets._move(a,1/30);
  assert.equal(a.moving,false);assert.equal(a.speed,0);
  const owner={x:-61,z:111.6};
  const p=pets.routes.sniff(a,owner,Math.PI,1.7);
  assert.ok(p.z>=111+petRadius(a)-.01);
});
