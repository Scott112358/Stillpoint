import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { makeWorld } from './play-traffic.mjs';
import { init } from '../src/world/index.js';
import { paths } from '../src/core/woodland.js';
import { railStops, railPose, tramSigns } from '../src/core/rail-line.js';
import { textW } from '../src/pixel/art/buildings-kit.js';
import { InteractRegistry } from '../src/core/interact.js';
import { Train } from '../src/life/rail.js';
import { setupTram } from '../src/life/rail-ride.js';
import { setupBusRides } from '../src/life/busride.js';
import { busLanding } from '../src/life/bus-journey.js';
import { Ledger } from '../src/econ/ledger.js';

async function village(wallet=42.5) {
  const {ctx,traffic,solid}=makeWorld(23);
  ctx.interact=new InteractRegistry();
  ctx.interact.add=()=>{};
  ctx.time.clockString=()=>'12:00';
  ctx.world=await init(ctx);
  const p=ctx.player={
    position:new Vector3(),stats:{money:wallet},
    addMoney(n){this.stats.money=+(this.stats.money+n).toFixed(2);},
    enterVehicle(vehicle,{stop}){return this.riding={vehicle,from:stop.id};},
    exitVehicle({stop}){this.riding=null;this.position.set(stop.x,ctx.world.groundHeight(stop.x,stop.z),stop.z);},
  };
  const ledger=new Ledger(ctx);
  ledger.open('council','org','Council',100);
  ledger.seal();
  ctx.econ={pay:ledger.pay.bind(ledger)};
  const train=ctx.life.train=solid.train=new Train(ctx,new Group());
  setupTram(ctx,train);
  const bus=ctx.life.bus=setupBusRides(ctx,ctx.life,traffic);
  const [a,d]=traffic.stops;
  const b=traffic.bus;
  ctx.ui={pickOnMap:async()=>d.id};
  const berth=s=>{
    b.isBus=true;b.route=traffic.busSeq;b.routeI=traffic.busSeq.indexOf(s.lane.to);
    traffic._activate(b,s.lane,s.front-b.half-.45,0);
    b.dwellStop=s;b.dwellT=7;
    solid.update(0,true);
  };
  return {ctx,p,ledger,train,bus,b,a,d,berth,traffic};
}

test('a No 7 fare goes straight to the council, once across a reload and an emergency transfer',async()=>{
  const {ledger,p,bus,b,a,d,berth}=await village();
  const outside=ledger.bal('outside');
  berth(a);p.position.set(a.x,.15,a.z);
  bus.board(b);await Promise.resolve();
  assert.equal(p.riding.paid,true);
  assert.deepEqual(ledger.playerTx.map(t=>[t.amount,t.reason,t.other]),[[-1.8,'bus fares','council']]);
  const save=bus.save();p.riding=null;bus.load(save);
  assert.equal(p.riding.to,d.id);
  bus.evacuate(b);assert.equal(bus.credit,d.id);
  bus.load([],bus.credit);berth(a);p.position.set(a.x,.15,a.z);
  bus.board(b);await Promise.resolve();
  assert.equal(bus.credit,null);assert.equal(p.riding.paid,true);
  berth(d);p.riding.checkArrival();assert.equal(p.riding,null);
  assert.equal(ledger.bal('player'),4070);assert.equal(ledger.bal('council'),10180);
  assert.equal(ledger.bal('outside'),outside);assert.equal(ledger.transfers.moved,180);
  assert.equal(ledger.playerTx.length,1);assert.equal(ledger.audit().drift,0);
});

test('a waived fare, cancelled choice and stale destination never move cash',async()=>{
  const {ctx,ledger,p,bus,b,a,d,berth}=await village(1.79);
  const outside=ledger.bal('outside');
  berth(a);p.position.set(a.x,.15,a.z);
  bus.board(b);await Promise.resolve();
  assert.equal(p.riding.paid,false);bus.evacuate(b);assert.ok(!bus.credit);
  ctx.ui.pickOnMap=async()=>null;
  p.position.set(a.x,.15,a.z);bus.board(b);await Promise.resolve();assert.equal(p.riding,null);
  ledger.pay('outside','player',10,'test income');
  let finish;ctx.ui.pickOnMap=()=>new Promise(r=>finish=r);
  p.position.set(a.x,.15,a.z);bus.board(b);bus.evacuate(b);finish(d.id);await Promise.resolve();
  assert.equal(p.riding,null);assert.equal(ledger.bal('player'),1179);assert.equal(ledger.bal('council'),10000);
  assert.equal(ledger.bal('outside'),outside-1000);assert.equal(ledger.audit().drift,0);
});

test('a blocked cancellation waits for the home kerb, including across reload, and never grants a ticket',async()=>{
  const {ctx,p,bus,b,a,berth,ledger,traffic}=await village();
  const clear=ctx.world.blocked;
  berth(a);p.position.set(a.x,.15,a.z);
  ctx.ui.pickOnMap=async()=>null;ctx.world.blocked=()=>true;
  bus.board(b);await Promise.resolve();
  for(let i=0;i<50;i++)p.riding.checkArrival();
  assert.ok(traffic.busHold(b,a));assert.ok(!p.riding.to);
  const saved=bus.save();p.riding=null;bus.load(saved);
  assert.equal(p.riding?.blockedStop,a.id);
  assert.equal(bus.ringBell(),null);
  assert.equal(bus.rideTo(bus.nextStop().id),false);
  const retry=bus.riderActions().find(o=>o.key==='F');
  assert.match(retry.label,/Choose/);
  ctx.world.blocked=clear;p.riding.checkArrival();
  assert.equal(p.riding,null);assert.equal(traffic.busHold(b,a),false);
  retry.run();assert.equal(p.riding,null);assert.equal(ledger.transfers.moved,0);
  assert.equal(ledger.audit().drift,0);
});

test('an unfinished picker saved at the origin returns to the kerb and ignores a late choice',async()=>{
  const {ctx,p,bus,b,a,d,berth,ledger,traffic}=await village();
  berth(a);p.position.set(a.x,.15,a.z);
  let finish;ctx.ui.pickOnMap=()=>new Promise(r=>finish=r);
  bus.board(b);
  const saved=JSON.parse(JSON.stringify(bus.save()));p.riding=null;bus.load(saved);
  assert.ok(traffic.busHold(b,a));finish(d.id);await Promise.resolve();
  assert.ok(!p.riding.to);
  p.riding.checkArrival();assert.equal(p.riding,null);
  assert.equal(traffic.busHold(b,a),false);assert.equal(ledger.transfers.moved,0);
  assert.ok(!ctx.layout.isOnRoad(p.position.x,p.position.z));
});

test('choosing again after a blocked cancellation requires a fare and only charges once',async()=>{
  const {ctx,p,bus,b,a,d,berth,ledger,traffic}=await village();
  const clear=ctx.world.blocked;
  berth(a);p.position.set(a.x,.15,a.z);
  ctx.ui.pickOnMap=async()=>null;ctx.world.blocked=()=>true;
  bus.board(b);await Promise.resolve();
  let finish;ctx.ui.pickOnMap=()=>new Promise(r=>finish=r);
  const retry=bus.riderActions().find(o=>o.key==='F');retry.run();retry.run();
  ctx.world.blocked=clear;p.riding.checkArrival();
  assert.ok(traffic.busHold(b,a));assert.deepEqual(bus.riderActions(),[]);
  finish(d.id);await Promise.resolve();retry.run();
  assert.equal(traffic.busHold(b,a),false);
  assert.equal(p.riding.to,d.id);assert.equal(p.riding.paid,true);
  assert.equal(ledger.transfers.moved,180);assert.equal(ledger.audit().drift,0);
});

test('a blocked destination retries or lets an existing ticket continue, including legacy saves',async()=>{
  const {ctx,p,bus,b,a,d,berth,ledger,traffic}=await village();
  const clear=ctx.world.blocked;
  berth(a);p.position.set(a.x,.15,a.z);bus.board(b);await Promise.resolve();
  const old=bus.save();delete old[0].player.paid;p.riding=null;bus.load(old);
  berth(d);ctx.world.blocked=()=>true;p.riding.checkArrival();
  assert.ok(traffic.busHold(b,d));
  const onward=bus.riderActions().find(o=>o.key==='F'),next=bus.nextStop();
  assert.ok(onward.label.includes(next.name));
  onward.run();assert.equal(p.riding.to,next.id);assert.equal(traffic.busHold(b,d),false);
  berth(next);p.riding.checkArrival();onward.run();assert.equal(p.riding.to,next.id);
  assert.ok(traffic.busHold(b,next));
  ctx.world.blocked=clear;p.riding.checkArrival();
  assert.equal(p.riding,null);assert.equal(traffic.busHold(b,next),false);
  assert.equal(ledger.bal('player'),4070);assert.equal(ledger.bal('council'),10180);
  assert.equal(ledger.transfers.moved,180);assert.equal(ledger.audit().drift,0);
});

test('platform posts match painted feet, woodland paths and all bus landings remain clear',async()=>{
  const {ctx,traffic}=await village();
  const W=ctx.world;
  assert.equal(tramSigns.length,6);
  for(const {stop,x,z,span} of tramSigns) {
    assert.equal(span*16,Math.max(50,textW('TRAM  '+stop.name.toUpperCase())+14));
    for(const post of [x-span/2,x+span/2]) assert.ok(W.blocked(post,z,.05),stop.name);
    assert.ok(!W.blocked(x,z,.4),stop.name);
  }
  for(const path of paths)for(let j=1;j<path.length;j++){
    const a=path[j-1],b=path[j],count=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)*5);
    for(let i=0;i<=count;i++){
      const x=a.x+(b.x-a.x)*i/count,z=a.z+(b.z-a.z)*i/count;
      assert.ok(!W.blocked(x,z,.4),x+', '+z);
    }
  }
  for(const s of traffic.stops){
    const spot=busLanding(ctx,s);
    assert.ok(spot&&!W.blocked(spot.x,spot.z,.45)&&!ctx.layout.isOnRoad(spot.x,spot.z),s.name);
  }
});

test('both ends of each tram platform allow boarding, tracks do not, free arrivals reach the path',async()=>{
  const {ctx,p,train:t,ledger}=await village();
  for(const [i,s] of railStops.entries()){
    const dir=i===railStops.length-1?-1:1;
    t.reset(i,dir);
    const item=ctx.interact.items.get(s.id);
    const rail=railPose(s.s);p.position.set(rail.x,0,rail.z);
    assert.deepEqual(item.actions(),[]);assert.ok(!await t.board(s,t.next.id));
    for(const end of [-5.8,5.8]){
      p.position.set(s.x+(s.east?0:end),0,s.z+(s.east?end:0));
      assert.match(item.actions()[0].label,/Board free/);
      assert.ok(await t.board(s,t.next.id));
      t.riderActions()[0].run();assert.equal(p.riding,null);
      assert.ok(!ctx.world.blocked(p.position.x,p.position.z,.4));
    }
  }
  t.reset(0,1);
  for(const s of [...railStops.slice(1),...railStops.slice(0,-1).reverse()]){
    p.position.set(t.at.x,0,t.at.z);assert.ok(await t.board(t.at,s.id));
    for(let i=0;i<600&&p.riding;i++)t.update(.1);
    assert.equal(p.riding,null,s.name);assert.equal(t.at,s);
    assert.equal(p.position.x,s.x);assert.equal(p.position.z,s.z);
  }
  assert.equal(ledger.transfers.moved,0);assert.equal(ledger.audit().drift,0);
});

test('a temporarily crowded tram destination retries the exit instead of leaving with the rider',async()=>{
  const {ctx,p,train:t}=await village();
  const s=t.next;
  p.position.set(t.at.x,0,t.at.z);await t.board(t.at,s.id);
  const blocked=ctx.world.blocked;
  ctx.world.blocked=(x,z,r)=>Math.hypot(x-s.x,z-s.z)<7||blocked(x,z,r);
  t.update(40);assert.equal(t.at,s);assert.ok(p.riding);
  assert.match(t.timetable(s),/platform to clear/);
  const stale=t.riderActions().find(a=>a.key==='F');
  ctx.world.blocked=blocked;t.update(.1);
  stale.run();
  assert.equal(p.riding,null);assert.equal(p.position.x,s.x);assert.equal(p.position.z,s.z);
});

test('an impassable platform still allows onward travel, with no stale boarding after walking away',async()=>{
  const {ctx,p,train:t}=await village();
  const s=t.next, blocked=ctx.world.blocked;
  p.position.set(t.at.x,0,t.at.z);
  let finish;ctx.ui.showChoice=()=>new Promise(r=>finish=r);
  const picking=t.board(t.at);p.position.z+=8;finish(s.id);await picking;
  assert.ok(!p.riding);
  p.position.set(t.at.x,0,t.at.z);await t.board(t.at,s.id);
  ctx.world.blocked=(x,z,r)=>Math.hypot(x-s.x,z-s.z)<7||blocked(x,z,r);
  t.update(40);
  const next=t.next, onward=t.riderActions().find(a=>a.key==='F');
  assert.deepEqual(t.riderActions().map(a=>a.key),['E','F']);
  assert.deepEqual(ctx.interact.items.get(s.id).actions(),[]);
  const car=ctx.life.traffic.free.own;
  Object.assign(car,railPose(s.s+45));
  onward.run();assert.equal(p.riding.to,next.id);
  assert.deepEqual(t.riderActions().map(a=>a.key),['E']);
  t.update(30);
  assert.ok(t.delayed && t.speed===0 && !t.at && t.s<s.s+38);
  assert.deepEqual(t.riderActions().map(a=>a.key),['E']);
  const stopped=t.s;onward.run();t.update(3);assert.equal(t.s,stopped);
  car.z+=15;t.update(.5);assert.equal(t.s,stopped);
  for(let i=0;i<600&&p.riding;i++)t.update(.1);
  assert.equal(t.at,next);assert.equal(p.riding,null);onward.run();assert.equal(p.riding,null);
});
