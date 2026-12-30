import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import {village} from './joint-fixture.mjs';
import {farmShop,inFarmShop} from '../src/core/farm-shop.js';
import {buildCountry} from '../src/world/countryside.js';
import {makeCollision} from '../src/world/collide.js';
import {InteractRegistry} from '../src/core/interact.js';
import {put} from '../src/rural/production.js';
import {playerShift} from '../src/rural/counter.js';
import {westDoors,westPlan} from '../src/core/west-rooms.js';
import {makeDevelopmentWorld} from '../src/world/developments.js';
import {developmentTypes} from '../src/rural/development.js';
import {westExterior} from '../src/pixel/art/west-rooms.js';
import {Rural} from '../src/rural/index.js';
import {prices} from '../src/rural/retail.js';
import {createInventory} from '../src/player/needs.js';
import {paintInterior} from '../src/pixel/art/interiors.js';
import {makeRooms} from '../src/pixel/rooms.js';
import {collectBuildings} from '../src/pixel/statics.js';

function setup(){
  const {ctx,board,ledger,list,supply}=village();
  ctx.town.agency={joint:board,of:()=>null};
  ctx.econ.receiveOrder=supply.receiveOrder.bind(supply);
  ctx.time.clockString=()=>String(ctx.time.hour);
  ctx.interact=new InteractRegistry();
  const R=ctx.town.rural=new Rural(ctx);
  const tick=h=>{ctx.time.hour=h;ctx.time.worldSeconds=h*3600;R.tick();};
  tick(10);
  const W={ctx,surfaces:{},colliders:[],trees:[],interiors:{}};
  buildCountry(W);
  const collision=makeCollision(layout,W.colliders,[]);
  const recs=collectBuildings({layout,world:{W}}).filter(b=>b.id==='farmshop');
  assert.equal(recs.length,1);
  const r={b:recs[0],mode:'open',h:{},int:{floor:0,a:1}};
  ctx.rooms=makeRooms({...ctx,layout},[r]);
  return {ctx,R,ledger,tick,list,collision,r,W};
}

test('walk through front door to the working till, pay from inventory funds and leave',async()=>{
  const {ctx,R,ledger,collision}=setup();
  const p=ctx.player={position:{...R.location('farmshop'),y:0},stats:{money:20},addMoney(v){this.stats.money+=v;}};
  p.inventory=createInventory(ctx,p);ledger.reconcilePlayer();
  const walk=n=>{for(let i=0;i<Math.abs(n);i++){
    Object.assign(p.position,collision.collide(p.position.x,p.position.z+.1*Math.sign(n),.4));
  }};
  assert.ok(collision.blocked(farmShop.x-3,farmShop.door.z,.4));
  assert.equal(inFarmShop(p.position),false);
  walk(-63);
  assert.equal(inFarmShop(p.position),true);
  assert.ok(Math.abs(p.position.z+42.09)<.05);
  const prompt=ctx.interact.nearest(ctx,p.position,{x:0,z:-1});
  assert.equal(prompt.item.id,'farmshop_till');
  const before=R.balance('farmshop'),grand=ledger.audit().grand;
  ctx.ui={showChoice:async q=>q.options.find(o=>o.value==='buy/apple').value};
  await prompt.actions[0].run();
  assert.equal(R.stock('farmshop','apple'),4);
  assert.equal(p.inventory.count('apple'),1);
  assert.equal(R.balance('player'),20-prices('apple'));
  assert.equal(R.balance('farmshop'),Math.round((before+prices('apple'))*100)/100);
  assert.equal(ledger.audit().grand,grand);
  walk(64);assert.equal(inFarmShop(p.position),false);
  assert.equal(prompt.item.actions().length,0);
});

test('staff work at the till in person and get one funded wage per shift',()=>{
  const {R,ctx,ledger,list,tick}=setup();
  const n=list[0],choice='shift/farmshop/serve',sub={kind:'supply',choice};
  const step=R.check(n,sub);
  assert.equal(step.place,'farmshop');
  const plan={link:'test',source:'local'};
  const before=R.balance('farmshop'),wallet=R.balance(n.id),grand=ledger.audit().grand;
  Object.assign(n,{at:'farmshop',inside:false,position:R.location('farmshop')});
  for(let i=0;i<=3;i++){
    tick(10+i/6);
    assert.equal(R.run(n,step,plan).status,i===3?'done':'wait');
    ctx.rooms.update();
    if(i<3)assert.equal(ctx.rooms.visible(n).z,farmShop.staff.z);
  }
  assert.equal(R.check(n,sub),null);
  assert.equal(R.balance(n.id),wallet+4);
  assert.equal(R.balance('farmshop'),before-4);
  assert.equal(ledger.audit().grand,grand);
  assert.equal(ctx.rooms.visible(n),null);
  tick(19);assert.equal(R.check(n,sub),null);
});

test('the shop cutaway shows a working counter and shelves on both sides',t=>{
  const {r}=setup(),prior=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class{
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>{this.rgba=im.data;}};}
  };
  t.after(()=>{if(prior)globalThis.OffscreenCanvas=prior;else delete globalThis.OffscreenCanvas;});
  const I=paintInterior(r.b.spec);
  assert.equal(I.door.x,6);
  assert.equal(I.door.z,8);
  assert.ok(I.furniture.filter(f=>f.kind==='shelf').length>=3);
  const counter=I.furniture.find(f=>f.kind==='counter');
  assert.equal(counter.x+r.b.minX,farmShop.till.x);
  for(const p of Object.values(westDoors)){
    if(p.id==='farmshop')continue;
    for(const k of p.dynamic?Object.keys(developmentTypes):[p.id]){
      const {spec}=westPlan(p,k),room=paintInterior(spec);
      assert.ok(room.furniture.length>=3,k);
      assert.equal(room.door.x,p.w/2);
      assert.equal(room.door.z,p.d);
      const art=westExterior(k);
      assert.equal(art.doors[0].x,art.ax);
      assert.ok(art.canvas.rgba.some(x=>x),k);
    }
  }
});

test('every West Lane handover changes both the gate and the fitted room, including on restore',()=>{
  const {ctx,R,W,collision}=setup(),entries=[],world=makeDevelopmentWorld(ctx,W,entries);
  const p=westDoors.plot1;
  for(const type of Object.keys(developmentTypes)){
    R.s.plots.plot1={type,stage:'building'};world.update();
    assert.ok(collision.blocked(p.x,p.z,.4));
    R.s.plots.plot1.stage='open';world.update();
    assert.equal(entries.length,1);
    assert.equal(W.interiors.plot1.door.z,p.door.z);
    for(let i=0;i<=40;i++){
      const z=p.door.z+1.5-i*.14;
      assert.equal(collision.blocked(p.x,z,.4)||world.blocked(p.x,z,.4),false,type);
    }
    assert.equal(world.blocked(p.x-2,p.door.z,.4),true);
  }
  delete R.s.plots.plot1;world.update();
  assert.equal(entries.length,0);
  assert.equal(W.interiors.plot1,undefined);
  assert.ok(collision.blocked(p.x,p.z,.4));
});

test('joinery has a real paid shift, dispatch changes priority and a barn shift can be cancelled',async()=>{
  const {ctx,R,ledger}=setup();
  const p=ctx.player={position:{x:0,y:0,z:0},stats:{money:20},addMoney(v){this.stats.money+=v;}};
  ledger.reconcilePlayer();
  const start=ledger.audit().grand;
  const use=async(site,value)=>{
    Object.assign(p.position,westDoors[site].center);
    const prompt=ctx.interact.nearest(ctx,p.position,{x:0,z:-1});
    assert.equal(prompt.item.id,'west_bench');
    ctx.ui={showChoice:async q=>q.options.find(o=>o.value===value).value};
    await prompt.actions[0].run();
  };
  assert.ok(put(R,'workshop','timber',2,'woodland'));
  const before=R.balance('workshop');
  await use('workshop','work/planks');
  ctx.time.worldSeconds+=1800;playerShift(R);
  assert.equal(R.balance('workshop'),before-4);
  assert.equal(R.balance('player'),24);
  assert.equal(R.stock('workshop','timber'),0);
  assert.equal(R.stock('workshop','planks'),6);
  const load={id:9999,road:true,from:'workshop',to:'garage',item:'planks',qty:1};
  R.s.loads.push(load);
  await use('depot','priority/9999');
  assert.equal(load.priorityUntil,ctx.time.worldSeconds+6*3600);
  assert.ok(put(R,'farm','wheat',2,'farm'));
  await use('barn','special/seed');
  p.position.x=0;playerShift(R);
  assert.equal(R.balance('player'),24);
  assert.equal(R.stock('farm','wheat'),2);
  await use('barn','special/seed');
  ctx.time.worldSeconds+=1800;playerShift(R);
  assert.equal(R.balance('player'),28);
  assert.equal(R.stock('farm','wheat'),0);
  assert.equal(R.stock('farm','seed'),1);
  assert.equal(ledger.audit().grand,start);
});
