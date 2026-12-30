import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import {makeWorld} from './play-traffic.mjs';
import {Kerbs} from '../src/life/road-kerbs.js';
import {upgradeJourneys} from '../src/life/lane-upgrade.js';
import {formerNodes,oldLength,oldBay} from '../src/life/legacy-lanes.js';

const sample=(l,s)=>l.sample(s,{});
function vehicleFixture(){
  const {ctx,traffic:T}=makeWorld(42);
  for(const v of [...T.vehicles])T._deactivate(v);
  ctx.life.roadTrips={K:new Kerbs(ctx)};
  return {ctx,T};
}

test('two lanes meet each swept junction tangentially and stay on the carriageway',()=>{
  const {T}=vehicleFixture();
  for(const l of [...T.G.lanes,...T.G.turns]) {
    for(let s=0;s<=l.len;s+=.25){
      const {x,z,hx,hz}=sample(l,s);
      for(const w of [-1.04,1.04])assert.ok(L.isOnRoad(x+w*hz,z-w*hx),l.id);
    }
    if(!l.junction?.node.radius||l.kind!=='turn')continue;
    const j=L.INTERSECTIONS.find(j=>j.id===l.junction.id),from=sample(l.inLane,l.inLane.len),to=sample(l.outLane,0);
    const x=j.x+(j.arms.east?1:-1)*j.radius,z=j.z+(j.arms.south?1:-1)*j.radius;
    for(const [s,p] of [[0,from],[l.len,to]]) {
      const q=sample(l,s);
      assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<.001);
      assert.ok(q.hx*p.hx+q.hz*p.hz>.999);
    }
    for(let s=0;s<l.len;s+=.25) {
      const p=sample(l,s);
      assert.ok(Math.abs(Math.abs(Math.hypot(p.x-x,p.z-z)-j.radius)-3)<.025);
    }
  }
  for(const b of T.G.parking)for(const d of [-2.4,2.4])for(const w of [-1.03,1.03]) {
    const a=Math.sin(b.yaw),c=Math.cos(b.yaw);
    assert.ok(L.isOnRoad(b.x+a*d+c*w,b.z+c*d-a*w),b.lane);
  }
});

test('cars brake for a pedestrian on the old blind side of a bend but not on the parallel walk',()=>{
  for(const onLane of [true,false]){
    const {ctx,T}=vehicleFixture(),l=T.G.laneById.get('Rx_1_0+'),v=T._free('hatch');
    T._activate(v,l,l.len*.4,6);
    const p=sample(l,v.s+v.half+(7+6*1.9)*.3);
    assert.ok(Math.abs(p.z+135)>7.6);
    ctx.player={position:{x:p.x,z:p.z-(onLane?0:5.5)}};
    T._gatherPeds();T._step(v,.1);
    assert.equal(v.reason==='ped',onLane);
    assert.equal(v.braking,onLane);
  }
});

test('old save transfers kerb waits, later crossings, bus queue, driver and parked cars once',()=>{
  const {ctx,T}=vehicleFixture();
  const to={x:171.5,z:-143.5,edge:{crossing:true,intersection:'I_4_0',crossesAxis:'x'}};
  const from={x:171.5,z:-126.5};
  const wait={position:{...from},walk:{x:122,z:-144},waiting:true,path:[to]};
  const future={position:{x:130,z:-136},walk:{x:122,z:-144},path:[from,to]};
  const cafe={position:{x:-60,z:114},state:{inside:true},goal:{kind:'spot',place:'cafe'},walk:{direct:true,x:-60,z:115}};
  const bus={queue:'stop_police',position:{x:175.5,z:2},goal:{kind:'bus',from:'stop_police'}};
  const drive={x:-45,z:-151,yaw:1.57};
  const records={player:{...drive,vehicles:{inCar:true,car:drive,borrowed:[{id:'b1',x:178,z:-137,yaw:2}]}},
    npcs:[wait,future,cafe,bus].map(walk=>({walk})),life:{roads:{cars:[['home',9],['house',5]],trips:[]},
    bus:[{lane:'Rz_4_2-',s:oldLength('Rz_4_2-')*.98,player:{paid:180}}]},time:{paused:true,hour:7}};
  const d=structuredClone(records);
  upgradeJourneys(ctx,d);
  assert.deepEqual(d.time,records.time);
  assert.deepEqual(d.npcs[2].walk,cafe);
  const parked=ctx.life.roadTrips.K.bays;
  assert.equal(parked[d.life.roads.cars[0][1]].lane.id,oldBay(9).lane);
  assert.ok(!parked[d.life.roads.cars[1][1]].short);
  assert.notEqual(d.life.roads.cars[0][1],d.life.roads.cars[1][1]);
  assert.equal(d.player.vehicles.car.x,d.player.x);
  assert.notEqual(d.player.z,drive.z);
  assert.ok(L.isOnRoad(d.player.x,d.player.z));
  const borrowed=d.player.vehicles.borrowed[0];assert.ok(L.isOnRoad(borrowed.x,borrowed.z));
  assert.equal(d.life.bus[0].s,T.G.laneById.get('Rz_4_2-').len*.98);
  assert.equal(d.life.bus[0].player.paid,180);
  assert.equal(d.npcs[3].walk.position.x,L.BUS_STOPS.find(s=>s.id==='stop_police').x);
  const e=L.NAV.edges.find(e=>e.intersection==='I_4_0'&&e.crossesAxis==='x');
  const ends=[e.a,e.b].map(i=>L.NAV.nodes[i]).sort((a,b)=>b.z-a.z);
  const pending=d.npcs[0].walk,later=d.npcs[1].walk;
  for(const [a,b] of [[pending.position,ends[0]],[pending.path[0],ends[1]],[later.path[0],ends[0]],[later.path[1],ends[1]]]){
    assert.equal(a.x,b.x);assert.equal(a.z,b.z);
  }
  assert.ok(pending.waiting);
  assert.deepEqual(later.path[1].edge,to.edge);
  const again=structuredClone(d);
  upgradeJourneys(ctx,again);assert.deepEqual(again,d);
});

test('an old pavement lost to traffic offers a safe footing without moving unaffected saves',()=>{
  const {ctx}=vehicleFixture();
  const former=formerNodes(L);
  for(let i=0;i<674;i++)assert.equal([...former.values()][i].id,i);
  assert.equal(former.get('-188.50,-152.00').tag,'woodland');
  const player={x:-45,z:-140,rotY:1.2};
  assert.ok(L.isOnRoad(player.x,player.z));
  upgradeJourneys(ctx,{player});
  assert.ok(!L.isOnRoad(player.x,player.z,.5));assert.equal(player.rotY,1.2);
  const home={x:-146.7,z:129.9,yaw:1.57},car=structuredClone(home);
  upgradeJourneys(ctx,{player:{x:-72,z:126.5,vehicles:{car}}});
  assert.equal(car.x,home.x);
  const road=L.ROADS.find(r=>r.id==='Rx_0_3');
  assert.ok(Math.abs(car.z-(L.centre(road,home.x)-5.1))<.001);
  assert.ok(Math.abs(ctx.life.traffic.free.own.z-car.z)<.2);
  const still={x:-60,z:130,yaw:1.57};
  upgradeJourneys(ctx,{player:{x:-72,z:126.5,vehicles:{car:still}}});
  assert.deepEqual(still,{x:-60,z:130,yaw:1.57});
  for(const p of [{x:-72,z:126.5},{x:-33.12,z:54.8},{x:12,z:150},{x:-61,z:112}]){
    const saved=structuredClone(p);upgradeJourneys(ctx,{player:p});assert.deepEqual(p,saved);
  }
});
