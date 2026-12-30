import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { makeWorld, boxOverlap } from './play-traffic.mjs';
import { Train } from '../src/life/rail.js';
import { JevService } from '../src/life/jev.js';
import { setupTram } from '../src/life/rail-ride.js';
import { BusRides } from '../src/npc/bus.js';
import { corner, railPose, railStops, end } from '../src/core/rail-line.js';
import { init } from '../src/world/index.js';

function setup() {
  const {ctx,solid,traffic}=makeWorld();
  ctx.interact={register(){},add(){}};
  ctx.time.worldSeconds=1200;
  const t=ctx.life.train=solid.train=new Train(ctx,new Group());
  ctx.life.jev=new JevService(ctx);
  setupTram(ctx,t);
  solid.update(0,true);
  return {t,ctx,traffic,solid,car:traffic.free.own};
}
function until(t,predicate) {
  for(let i=0;i<4000 && !predicate();i++) t.update(.1);
  assert.ok(predicate(),t.status());
}

test('both directions serve every stop, stay solid at speed and clear all static obstacles',async()=>{
  const {ctx,t,solid}=setup();
  ctx.world=await init(ctx);
  for(let s=-6;s<end+6;s+=.25) {
    const p=railPose(s);
    assert.ok(!ctx.world.blocked(p.x,p.z,1.4),'obstacle at '+s);
  }
  const visits=[];
  ctx.bus.on('life:trainArrived',({stop})=>visits.push(stop.id));
  t.reset(0,1);t.update(14);
  assert.ok(t.speed>10);assert.equal(solid.overlaps(t.x,t.z,.4),t.vehicle);
  assert.equal(solid.push(t.x,t.z,.4).v,t.vehicle);
  const before=t.s;t.update(0);assert.equal(t.s,before);
  until(t,()=>visits.length===12);
  assert.deepEqual(visits,[...railStops.slice(1),...railStops.slice(0,-1).reverse()].map(s=>s.id));
});

test('diagonal parked and driven vehicles cannot tunnel on the straight, bend or return journey',()=>{
  for(const [i,direction,s] of [[1,1,260],[3,1,corner+19],[6,-1,end-41],[1,-1,41]]) {
    const {t,car}=setup();t.reset(i,direction);
    Object.assign(car,railPose(s),{yaw:Math.PI/4,driven:i===6});
    t.update(120); assert.equal(t.speed,0);assert.ok(t.delayed);
    assert.ok(!boxOverlap(t.vehicle,car,0));assert.ok((s-t.s)*direction>7);
    const saved=t.serialize();t.reset(1,1);t.load(saved);t.update(12);
    assert.equal(t.s,saved.s);
    car.x=0;car.z=0;t.update(.5);assert.equal(t.s,saved.s);
    t.update(12);assert.ok((s-t.s)*direction<0);
  }
});

test('a pedestrian, resident, traffic and animal can each hold a tram',()=>{
  for (const what of ['player','resident','traffic','animal']) {
    const {ctx,t,traffic}=setup();
    const p=railPose(234);
    if (what==='player') ctx.player={position:p};
    if (what==='resident') ctx.npcs={list:[{position:p}]};
    if (what==='traffic') traffic.vehicles.push({...p,half:4,wid:2});
    if (what==='animal') ctx.life.pets={all:[p]};
    t.update(70);assert.ok(t.s<228 && t.delayed && !t.speed,what);
  }
});

test('real Jev queue passes the hazard to a stub provider, applies bounded caution and rejects unsafe replies',async()=>{
  for(const choice of ['wait','watch','ignore']) {
    const {ctx,t,car}=setup();let request;
    ctx.brain={online:true,decide:async r=>{
      request=r;
      return {answers:{driver__response:{choice}},ms:1};
    }};
    Object.assign(car,railPose(240));t.update(32);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(request.state.cases.driver.obstacle,'parked vehicle');
    assert.equal(t.hold.source,choice==='ignore'?'fallback':'jev');
    const before=t.s;t.update(30);assert.equal(t.s,before);
    car.z=5;t.update(2);
    assert.equal(t.s===before,choice==='wait');
    for (let i=0;i<100;i++) {
      t.update(.1);
      if (t.crawl>0) assert.ok(t.speed>0 && t.speed<=(choice==='wait'?1.8:4));
      else if (!t.hold) break;
    }
    assert.ok(t.speed>0 && !t.crawl && !t.hold);
  }
});

test('late Jev replies cannot shorten a second crossing, including the same person returning',async()=>{
  for (const same of [true,false]) {
    const {ctx,t}=setup();let answer,calls=0;
    ctx.brain={online:true,decide:()=>new Promise(resolve=>{calls++;answer=resolve;})};
    const person={position:railPose(260)};
    ctx.npcs={list:[person]};
    t.update(60);
    const x=t.s;
    assert.equal(t.hold.source,'pending');
    if (same) { person.hidden=true; t.update(.9); person.hidden=false; }
    else ctx.npcs.list=[{position:railPose(261)}]; // a metre further away, still fouling the line
    t.update(.1);
    answer({answers:{driver__response:{choice:'watch'}},ms:950});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(t.hold.source,'fallback');assert.equal(t.hold.choice,'wait');
    t.update(10);assert.equal(t.s,x);
    ctx.npcs.list=[];t.update(3.95);assert.equal(t.s,x);
    t.update(.1);assert.ok(t.s>x && t.limit===1.8);assert.equal(calls,1);
  }
});

test('a driver with no response still restarts after four clear seconds and ignores a stale reply',async()=>{
  const {ctx,t,car}=setup();let answer;
  ctx.brain={online:true,decide:()=>new Promise(resolve=>{answer=resolve;})};
  Object.assign(car,railPose(240));t.update(30);
  const stopped=t.s;
  car.z=0;t.update(3.95);
  assert.equal(t.s,stopped);
  t.update(.1);assert.ok(!t.hold && t.s>stopped);assert.equal(t.limit,1.8);
  answer({answers:{driver__response:{choice:'watch'}},ms:5000});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(t.limit,1.8);
  assert.deepEqual(ctx.life.jev.decisions['tram driver'],{jev:0,fallback:1,wait:1});
});

test('resident walks to a tram, rides through a reload and completes their original journey',()=>{
  const {t,ctx}=setup();
  const from=railStops[1],to=railStops[4],block={kind:'visit',place:'wood_23'};
  const n={age:31,position:new Vector3(from.x,0,from.z),plan:[block],id:'r'};
  const final={x:234,z:-50};
  ctx.npcs={list:[n]};
  const sys={ctx,byId:new Map([[n.id,n]]),walker:{go(n,x,z){n.dest={x,z}},stop(){}},
    routine:{queues:new Map(),leaveQueue(){},leave(){},targetFor:()=>final},
    snapY(){}};
  const B=new BusRides(sys);
  assert.equal(B.tram(n,final,block),true);
  assert.deepEqual(n.dest,{x:from.x,z:from.z});
  B.arrive(n);assert.equal(t.passengers,1);
  t.update(14);assert.equal(n.position.x,t.x);
  const saved=t.serialize();B.riders.clear();n.onBus=false;
  t.load(saved);assert.equal(t.passengers,1);
  until(t,()=>t.at===to);
  assert.equal(n.hidden,false);assert.equal(t.passengers,0);
  assert.deepEqual(n.dest,final);
});

test('a borrowed car persists on the line and resets between villages',()=>{
  const {traffic,t}=setup(),free=traffic.free;
  const car=traffic.parked.find(v=>!v.own), x=car.x;
  free.setDriven(car);Object.assign(car,railPose(270));free.setDriven(null);
  const saved=free.borrowed();free.restoreBorrowed();assert.equal(car.x,x);
  free.restoreBorrowed(saved);t.update(66);
  assert.ok(t.delayed && t.s<264);
});
