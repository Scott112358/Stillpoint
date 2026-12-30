import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/world/index.js';
import { makeCutaway } from '../src/pixel/cutaway.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { collectBuildings } from '../src/pixel/statics.js';
import { Actions } from '../src/npc/actions.js';
import { InteractRegistry } from '../src/core/interact.js';
import { farmShop } from '../src/core/farm-shop.js';
import { makeLocalLights } from '../src/pixel/fx/local-lights.js';
import { umbrellaOpen, aboveUmbrella } from '../src/npc/umbrella.js';
import { playerUmbrella } from '../src/player/umbrella.js';

const ctx={layout,bus:new EventEmitter(),debug:{},time:{worldSeconds:0},npcs:{list:[]},
  interact:new InteractRegistry(),qp:(k,d)=>d,rng:makeRng(1987),quality:'low'};
const world=ctx.world=await init(ctx);
const recs=collectBuildings(ctx).filter(b=>b.placeId&&world.interiors[b.placeId])
  .map(b=>({b,h:{asset:{},set(){}},meta:{reach:[],ax:0},chunk:{key:'test'},x:b.minX+b.w/2,z:b.maxZ,alpha:1}));
const rooms=ctx.rooms=makeRooms(ctx,recs);
const S={asset:(k,f)=>f(),add:()=>({set(){},remove(){}})};
const skin={interior:b=>({floor:{},walls:{},front:{},furniture:[],x0:b.minX,z0:b.minZ,d:b.d})};
const camera=makeCutaway(ctx,S,skin);
const player=ctx.player={position:{}};
function place(p){
  player.position=p;
  world.playerIndoors=world.isIndoors(p.x,p.z,p.y);
  camera.update(1,recs);
}
const actions=new Actions({ctx});

test('roofs cover indoor people and pets, even during an exit. Patio diners and the schoolyard remain visible',()=>{
  place({x:0,z:0});
  for(const id of ['cafe','newsagent','bakery','cornershop','pub','school','farmshop']){
    const {bounds,spots}=world.interiors[id];
    const inside=spots.find(p=>world.isIndoors(p.x,p.z,p.y)===id);
    assert.ok(inside,id);
    assert.ok(rooms.obscured({position:inside,inside:true,at:id}),id);
    assert.ok(rooms.obscured({position:inside,inside:false,at:null}),id+' leaving');
    for(const p of spots.filter(p=>p.outdoor)){
      assert.equal(rooms.obscured({position:p,inside:true,at:id}),false,id+' outside');
    }
    if(id==='cafe'||id==='newsagent'){
      const rear={x:(bounds.minX+bounds.maxX)/2,z:bounds.minZ+1};
      assert.ok(rooms.obscuredAt(rear));
      assert.ok(!rooms.obscuredAt({...rear,z:bounds.minZ-1}));
    }
  }
});

test('a cutaway reveals the selected floor. X-ray does not give physical reach through the rear wall',()=>{
  const position=world.interiors.cafe.spots.find(p=>p.tag==='staff');
  const n={id:'worker',position,at:'cafe',inside:true,look:{}};
  const street={x:position.x,z:world.interiors.cafe.bounds.minZ-.7,y:position.y};
  place(street);
  assert.ok(Math.hypot(street.x-position.x,street.z-position.z)<2.4);
  assert.deepEqual(actions.actionsFor(n,ctx),[]);
  ctx.observer={target:n};
  camera.update(1,recs);
  assert.ok(!rooms.obscured(n));
  ctx.observer=null;
  camera.xray=true;
  camera.update(1,recs);
  assert.ok(!rooms.obscured(n));
  assert.deepEqual(actions.actionsFor(n,ctx),[]);
  place({...position,x:position.x+1});
  assert.ok(actions.actionsFor(n,ctx).some(a=>a.talk));
  rooms.upper=true;
  camera.update(1,recs);
  assert.ok(rooms.obscured(n));
  assert.deepEqual(actions.actionsFor(n,ctx),[]);
  camera.xray=false;
  camera.update(1,recs);
  assert.ok(!rooms.obscured(n));
  ctx.time.paused=true;
  assert.ok(actions.actionsFor(n,ctx).some(a=>a.key==='F'));
  actions.carrying=n;
  place(street);
  assert.match(actions.actionsFor(n,ctx)[0].label,/Put/);
  ctx.time.paused=false;
  actions.carrying=null;
});

test('a walker leaving the lit pub puts up a brolly and uses a torch only beyond the wall',()=>{
  const pub=world.interiors.pub, p={...pub.spots.find(s=>world.isIndoors(s.x,s.z,s.y)==='pub')};
  place({...p});
  const n={id:'walker',inside:false,at:null,speed:1,position:p,look:{umbrella:'green'},
    rainDecision:{key:'umbrella'},indoorPlace:()=>rooms.indoorAt(p)};
  assert.equal(rooms.obscured(n),false);
  let open=true;
  const c={...ctx,npcs:{list:[n]},lives:{service:()=>({open})},phones:{has:()=>true},
    player:{position:p,state:'idle',inventory:new Map([['umbrella',{}]])},
    world:{...world,weather:'rain',playerIndoors:null}};
  const px={statics:{recs:recs.filter(r=>r.b.placeId==='pub')},entrances:{list:[]},
    sprites:{asset:k=>k,draw(){}}};
  const lights=makeLocalLights(c,px,{add(){}},{},{},[]);
  const torches=()=>{
    lights.update({W:800,H:600,zoom:1,cam:p},1);
    return lights.stats.phones;
  };
  assert.equal(torches(),0);
  assert.ok(lights.stats.rooms>0);
  assert.equal(umbrellaOpen(n,'rain'),false);
  assert.equal(aboveUmbrella(n,'rain',2),2);
  assert.equal(playerUmbrella(c),null);
  open=false;
  assert.equal(torches(),1,'a genuinely dark interior still allows a torch');
  assert.equal(umbrellaOpen(n,'rain'),false);
  open=true;
  Object.assign(p,{x:pub.door.x,z:pub.bounds.maxZ+1});
  assert.equal(world.isIndoors(p.x,p.z,p.y),null);
  c.world.playerIndoors='pub'; // The slower HUD poll has not seen the crossing yet.
  assert.equal(torches(),1);
  assert.ok(umbrellaOpen(n,'rain'));
  assert.ok(aboveUmbrella(n,'rain',2)>2);
  assert.ok(playerUmbrella(c));
});

test('the farm assistant can be spoken to at the counter, never at an empty spot in the lane',()=>{
  const lane={x:farmShop.x,z:farmShop.door.z+1.7,y:0};
  const n={id:'assistant',at:'farmshop',position:lane,look:{}};
  ctx.town={rural:{workerAt:id=>id==='farmshop'?n:null,farmAssistant:()=>n}};
  ctx.npcs.list=[n];
  actions.register(n);
  rooms.update();
  place(lane);
  assert.deepEqual(actions.actionsFor(n,ctx),[]);
  place({...farmShop.till,y:0,z:farmShop.till.z+.9});
  assert.equal(ctx.interact.nearest(ctx,player.position).item.npc,n);
  assert.ok(actions.actionsFor(n,ctx).some(a=>a.talk));
});
