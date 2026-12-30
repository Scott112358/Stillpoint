import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Rural } from '../src/rural/index.js';
import { put, tickProduction } from '../src/rural/production.js';
import { playerShift } from '../src/rural/counter.js';
import { woodland } from '../src/rural/forestry.js';
import { InteractRegistry } from '../src/core/interact.js';
import { makeDevelopmentWorld } from '../src/world/developments.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { Actions } from '../src/npc/actions.js';
import { farmShop, buildFarmShop } from '../src/core/farm-shop.js';
import { westDoors, westPlan } from '../src/core/west-rooms.js';
import { paintInterior } from '../src/pixel/art/interiors.js';
import { orders, drop } from '../src/rural/orders.js';
import { roadTick, moveCrew, pose, restoreFleet } from '../src/rural/fleet.js';
import { westLane } from '../src/pixel/countryside.js';
import { makeWoodland } from '../src/pixel/woodland.js';

const mill='wood_3';
function setup(){
  const v=village(),{ctx,list:[n],board,ledger}=v;
  ctx.town.agency={joint:board,of:()=>null};
  ctx.town.land=new Map([[mill,'sawmill'],['wood_1','forestry'],['wood_17','orchard']]
    .map(([id,use])=>[id,{id,use,stage:'open',owner:n.id,cuts:{}}]));
  ctx.town.land.actions=()=>[];
  ctx.time.clockString=()=>String(ctx.time.hour);
  ctx.player={state:'idle',position:{...woodland.get(mill).gate,y:0},stats:{money:20},addMoney(v){this.stats.money+=v;}};
  ledger.reconcilePlayer();
  ctx.interact=new InteractRegistry();
  const R=ctx.town.rural=new Rural(ctx);
  R.begin();
  assert.ok(R.pay('outside',mill,80,'commission'));
  ctx.world.interiors={};
  const physical=makeDevelopmentWorld(ctx,ctx.world,[]);
  physical.update();
  const {position:p}=ctx.player;
  const prompt=()=>ctx.interact.nearest(ctx,p,{x:0,z:-1});
  const move=(x,z)=>{Object.assign(p,{x,z});physical.collide(p);R.checkPlayer();};
  const machine=ctx.world.interiors[mill].spots[0];
  return {...v,R,p,n,physical,machine,prompt,move,grand:ledger.audit().grand};
}

test('a shift survives the walk from the gate to the actual saw, settles just once and cancels off site',async()=>{
  const {ctx,R,p,prompt,move,machine,ledger,grand}=setup();
  const lot=woodland.get(mill);
  assert.ok(put(R,mill,'timber',4,'wood_1'));
  ctx.ui={showChoice:async q=>q.options.find(o=>o.value==='work/saw').value};
  await prompt().actions.find(a=>a.key==='F').run();
  assert.equal(R.s.player.site,mill);
  for(let i=1;i<=51;i++)move(lot.x,lot.gate.z-i*.1);
  for(let i=1;i<=41;i++)move(lot.x-i*.1,machine.z);
  assert.deepEqual([p.x,p.z],[machine.x,machine.z]);
  assert.equal(R.s.player?.site,mill);
  assert.equal(R.forestWork(mill)?.job,'saw');
  ctx.time.worldSeconds+=1800;
  playerShift(R);playerShift(R);
  assert.equal(R.stock(mill,'timber'),2);
  assert.equal(R.stock(mill,'planks'),6);
  assert.equal(R.balance('player'),24);
  assert.equal(R.balance(mill),76);
  ctx.time.worldSeconds+=3600; // Let the saw cool down before the next shift.
  R.need('wood_4','planks',12);
  await prompt().actions.find(a=>a.label.includes('shifts')).run();
  assert.equal(R.s.player.site,mill);
  move(lot.x+9,lot.z);
  assert.equal(R.s.player,undefined);
  ctx.time.worldSeconds+=1800;playerShift(R);
  assert.equal(R.stock(mill,'timber'),2);
  assert.equal(R.stock(mill,'planks'),6);
  assert.equal(R.balance('player'),24);
  assert.equal(R.balance(mill),76);
  assert.equal(ledger.audit().grand,grand);
  assert.equal(ledger.audit().drift,0);
});

test('woodland shifts can be reached beside the crop, tree or equipment only on open working land',()=>{
  const {ctx,R,p,prompt}=setup();
  for(const id of ['wood_1','wood_17',mill]){
    const lot=woodland.get(id),state=ctx.town.land.get(id);
    Object.assign(p,{x:lot.x,z:lot.z-3});
    assert.ok(R.near(id),id);
    assert.ok(prompt().actions.some(a=>a.label.includes('shifts')),id);
    state.stage='building';
    assert.ok(!R.near(id),id);
    assert.ok(!prompt()?.actions.some(a=>a.label.includes('shifts')),id);
  }
});

test('machines stop when a resident leaves the site or becomes unavailable',()=>{
  const {R,n}=setup();
  assert.ok(put(R,mill,'timber',2,'wood_1'));
  Object.assign(n,{at:mill,inside:false,position:R.location(mill)});
  const step=R.check(n,{kind:'supply',choice:'shift/'+mill+'/saw'});
  assert.equal(R.run(n,step,{link:'saw',source:'local'}).status,'wait');
  assert.equal(R.forestWork(mill)?.job,'saw');
  n.carried=true;
  assert.equal(R.forestWork(mill),null);
  n.carried=false;
  n.position.x+=20;
  assert.equal(R.forestWork(mill),null);
  assert.equal(R.stock(mill,'timber'),2);
});

test('a box packer is not announced as the sales assistant and earns one production wage',()=>{
  const {n,R,time,ledger,grand}=setup(),site='farmshop';
  Object.assign(n,{at:site,inside:false,position:R.location(site)});
  for(const item of ['potato','veg'])assert.ok(put(R,site,item,3,'farm'));
  const step=R.check(n,{kind:'supply',choice:'shift/farmshop/groceries'});
  const plan={link:'boxes',source:'local'};
  const before=R.balance(site),wallet=R.balance(n.id),stock=['potato','veg'].map(k=>R.stock(site,k));
  for(let i=0;i<=3;i++){
    time(1,10+i/6);
    assert.equal(R.run(n,step,plan).status,i===3?'done':'wait');
    assert.ok(!R.farmAssistant());
    if(i<3)assert.equal(R.workerAt(site),n);
  }
  assert.ok(!R.workerAt(site));
  assert.equal(R.stock(site,'groceries'),7);
  assert.deepEqual(['potato','veg'].map(k=>R.stock(site,k)),stock.map(x=>x-3));
  assert.equal(R.balance(n.id),wallet+4);
  assert.equal(R.balance(site),before-4);
  assert.equal(ledger.audit().grand,grand);
  assert.equal(ledger.audit().drift,0);
});

test('the farm shop offers a nearby conversation alongside payment and respects the pause',()=>{
  const {ctx,n,p,R,prompt}=setup(),site='farmshop';
  const r={b:{id:site,placeId:site,spec:{},...farmShop.bounds},h:{},mode:'open',int:{floor:0,a:1}};
  ctx.world.colliders=[];
  buildFarmShop(ctx.world);
  ctx.rooms=makeRooms(ctx,[r]);
  Object.assign(n,{at:site,inside:false,position:R.location(site),look:{}});
  Object.assign(p,{...farmShop.till,z:farmShop.till.z+.9});
  const spoken=[];
  new Actions({ctx,mind:{talk:n=>spoken.push(n.id)}}).register(n);
  const step=R.check(n,{kind:'supply',choice:'shift/farmshop/serve'});
  assert.equal(R.run(n,step,{link:'serve',source:'local'}).status,'wait');
  ctx.rooms.update();
  assert.equal(prompt().item.id,'farmshop_till');
  assert.deepEqual(prompt().actions.map(a=>a.key),['E','F']);
  prompt().actions[1].run();
  assert.deepEqual(spoken,[n.id]);
  p.z+=1;
  assert.deepEqual(prompt().actions.map(a=>a.key),['E']);
  p.z-=1;
  ctx.time.paused=true;
  assert.equal(prompt().item.npc,n);
  assert.ok(prompt().actions.some(a=>a.key==='G'));
});

test('glasshouse planters show bare soil, seedlings, leaves, fruit and bare soil again after picking',t=>{
  const {R,ctx,n}=setup(),id='plot1';
  const before=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class{
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>{this.rgba=im.data;}};}
  };
  t.after(()=>{if(before)globalThis.OffscreenCanvas=before;else delete globalThis.OffscreenCanvas;});
  const {spec}=westPlan(westDoors[id],'greenhouse');
  R.s.plots[id]={type:'greenhouse',stage:'open'};
  R.refresh();
  const bed=()=>{
    const room=paintInterior({...spec,phase:R.phase(id)});
    return Buffer.from(room.furniture.find(f=>f.kind==='planter').canvas.rgba);
  };
  const bare=bed();
  assert.ok(put(R,id,'seed',1,'farm'));
  assert.ok(R.produce(id,'greenhouse_sow',n,'local'));
  const seedling=bed();
  assert.ok(!bare.equals(seedling));
  ctx.time.worldSeconds+=8*3600;tickProduction(R);
  const leaves=bed();
  assert.ok(!leaves.equals(seedling));
  ctx.time.worldSeconds+=10*3600;tickProduction(R);
  const ripe=bed();
  assert.ok(!ripe.equals(leaves));
  assert.ok(R.produce(id,'greenhouse_harvest',n,'local'));
  assert.ok(bare.equals(bed()));
  assert.equal(R.stock(id,'strawberries'),8);
  assert.equal(R.stock(id,'veg'),8);
  assert.equal(R.stock(id,'fruit'),4);
  assert.equal(R.stock(id,'seed'),1);
});

test('a grazing cow stays visible when its initial position is outside the camera',()=>{
  const position={x:-228,z:15,frame:0},drawn=[];
  const ctx={animals:{get:id=>id==='meadow12'?{position}:null}};
  const draw=westLane(ctx,{asset:key=>key,draw:(key,frame,x,y,z)=>drawn.push({key,x,z})});
  draw(0,-228,15,9,5);
  assert.ok(drawn.some(d=>d.key==='west:cow0'&&d.x===position.x&&d.z===position.z));
});

test('the fronds beside Coppice End clear its west wall and return with the woodland',()=>{
  const lot=woodland.get(mill),herbs=[];
  const state={stage:'wild'};
  const ctx={time:{day:1},town:{land:{get:id=>id===mill?state:null}}};
  const paint=makeWoodland(ctx,{asset:key=>key,draw:(key,f,x,y,z)=>{
    if(key.startsWith('grove:herbs')&&x<lot.x-8&&x+49/32>lot.x-8&&Math.abs(z-lot.z)<6)herbs.push([x,z]);
  }},{});
  const fronds=()=>{
    herbs.length=0;
    paint({cam:lot,W:700,H:420,zoom:2});
    return herbs.slice();
  };
  const before=fronds();
  assert.ok(before.length);
  Object.assign(state,{stage:'open',use:'sawmill'});
  assert.deepEqual(fronds(),[]);
  state.stage='wild';
  assert.deepEqual(fronds(),before);
});

test('one resident fells, a second drives the sealed load, and a third saws the delivered logs',()=>{
  const {R,ctx,list:[cutter,driver,sawyer],ledger,grand}=setup(),grove='wood_1';
  // Supply the normal cab and schedule hooks of the four-person test village.
  // Each resident starts at their reporting point. All transport is by road.
  ctx.npcs.workCab=(n,cab)=>{n.hidden=!!cab;n.driving=cab?{cab}:null;};
  ctx.lives.divert=(id,b)=>{
    ctx.npcs.get(id).plan=[{s:b.from,e:b.until,place:b.place,act:b.reason,kind:b.kind}];
    return true;
  };
  restoreFleet(R);
  driver.life.drives=true;
  assert.ok(R.pay('outside',grove,80,'commission'));
  const clock=seconds=>{ctx.time.worldSeconds=seconds;ctx.time.hour=seconds/3600;};
  const begin=(n,site,choice)=>{
    Object.assign(n,{position:R.location(site),at:site,inside:false});
    const step=R.check(n,{kind:'supply',choice}),plan={link:n.id,source:'local'};
    assert.equal(step.place,site);
    const run=()=>R.run(n,step,plan).status;
    assert.equal(run(),'wait');
    return run;
  };
  const shift=(n,site,job)=>{
    const run=begin(n,site,'shift/'+site+'/'+job);
    for(let j=1;j<=3;j++){
      clock(R.U.now()+600);
      assert.equal(run(),j===3?'done':'wait');
    }
  };
  const reserve=R.balance('outside'),depot=R.balance('depot');
  shift(cutter,grove,'fell');
  assert.equal(R.stock(grove,'timber'),4);
  assert.equal(R.balance(grove),76);
  assert.equal(R.balance(cutter.id),1004);
  orders(R);
  const x=R.s.loads.find(x=>x.from===grove&&x.to===mill);
  assert.equal(R.stock(x.bin,'timber'),4);
  assert.equal(R.stock(grove,'timber'),0);
  assert.equal(R.stock(mill,'timber'),0);
  begin(driver,'depot','drive/depot');roadTick(R);
  const v=R.drivers.get(driver.id);
  assert.equal(v.load,x.id);
  const advance=()=>{clock(v.end);roadTick(R);};
  assert.equal(v.mode,'fetch');advance();
  assert.equal(v.mode,'load');advance();
  assert.equal(v.mode,'deliver');
  const p=pose(R,v);
  clock((v.start+v.end)/2);moveCrew(R);
  const q=pose(R,v);
  assert.ok(q.moving&&q.loaded&&q.cargo==='timber');
  assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>5);
  assert.deepEqual([driver.position.x,driver.position.z],[q.x,q.z]);
  advance();
  assert.equal(v.mode,'unload');
  assert.equal(R.balance(grove),76);
  assert.equal(R.stock(mill,'timber'),0);
  advance();
  assert.equal(drop(R,x),false);
  assert.equal(R.stock(x.bin,'timber'),0);
  assert.equal(R.stock(mill,'timber'),4);
  assert.equal(R.balance(grove),88);
  assert.equal(R.balance(mill),66.8);
  assert.equal(R.balance(driver.id),1002);
  assert.equal(R.balance('depot'),depot+.35);
  assert.equal(R.balance('outside'),reserve-1.15);
  shift(sawyer,mill,'saw');
  assert.equal(R.stock(mill,'timber'),2);
  assert.equal(R.stock(mill,'planks'),6);
  assert.equal(R.balance(sawyer.id),1004);
  assert.equal(R.balance(mill),62.8);
  assert.equal(ledger.audit().grand,grand);
  assert.equal(ledger.audit().drift,0);
});
