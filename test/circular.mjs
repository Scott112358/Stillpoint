import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import {makeWorld} from './play-traffic.mjs';
import {setupBusRides} from '../src/life/busride.js';
import {BusRides} from '../src/npc/bus.js';
import {busLanding} from '../src/life/bus-journey.js';
import {nearbyLabel} from '../src/ui/location.js';

function village(){
  let money=42.5;
  const w=makeWorld(23),{ctx,traffic:T}=w;
  const stops=T.stops;
  ctx.time.worldSeconds=28800;
  const actions={},events=[];
  ctx.interact={register(item){actions[item.id]=item.actions;}};
  ctx.ui={toast:s=>events.push(s),pickOnMap:async()=>stops[1].id};
  const p=ctx.player={position:new Vector3(),spend(x){money=+(money-x).toFixed(2);return true;},
    enterVehicle:(b,{stop})=>p.riding={kind:'bus',vehicle:b,from:stop.id},
    exitVehicle:({stop})=>{p.riding=null;p.position.set(stop.x,.1,stop.z);}};
  const api=ctx.life.bus=setupBusRides(ctx,ctx.life,T);
  const berth=(s,b=T.bus)=>{
    b.isBus=true;b.route=T.busSeq;b.routeI=T.busSeq.indexOf(s.lane.to);
    T._activate(b,s.lane,s.front-b.half-.45,0);
    b.dwellStop=s;b.dwellT=7;
  };
  function resident(){
    const block={kind:'work',place:'bank'},final={x:4,z:-48};
    const n={id:'b',plan:[block],position:new Vector3(),goal:{kind:'bus',from:stops[0],to:stops[1],place:'bank',block,final}};
    const sys={ctx,byId:new Map([[n.id,n]]),walker:{stop(){},go(n,x,z){n.dest={x,z};}},
      routine:{queues:new Map(),leaveQueue(){},leave(){},resync(){n.onBus=false;B.riders.delete(n);},targetFor:()=>final},snapY(){}};
    const B=new BusRides(sys); ctx.npcs={list:[n]};
    return {B,n,final};
  }
  return {...w,T,stops,p,api,actions,berth,resident,events,money:()=>money};
}

test('each stop has a kerbside landing outside the shelter, not in a road or another person',()=>{
  const {ctx,stops}=village();
  assert.equal(stops.length,8);
  for(const stop of stops) {
    const a=busLanding(ctx,stop);assert.ok(a,stop.id);
    assert.ok(Math.hypot(a.x-stop.x,a.z-stop.z)>=3);
    assert.equal(!!ctx.layout.isOnRoad(a.x,a.z),false);
    ctx.npcs={list:[{position:a}]};
    const b=busLanding(ctx,stop);assert.ok(b);assert.notDeepEqual(a,b);
  }
});
test('the minimap identifies the bus shelter before other nearby places and rejects distant woods',()=>{
  const p=[{x:5,z:0,name:'Mews',door:{x:1,z:0}},{x:2,z:0,name:'Marina bus stop',kind:'bus'},{x:52,z:0,cat:'woods',name:'May Copse'}];
  assert.equal(nearbyLabel(p,[],0,0),'Marina bus stop');
  assert.equal(nearbyLabel(p,[],11,0),'Near Mews');
  assert.equal(nearbyLabel(p,[{name:'Marina',center:{x:32,z:0}}],30,0),'Near Marina');
  assert.equal(nearbyLabel(p,[],84,0),'');
});
test('no fictitious service without a driver or boarding of a passing bus',()=>{
  const {T,api,p,actions,stops}=village(),s=stops[0];
  T.bus.notInService=true;
  assert.equal(api.eta(s.id),null);
  assert.equal(api.waveDown(s.id),null);
  assert.match(actions['life_busstop_'+s.id]()[0].label,/No bus/);
  T.bus.notInService=false;p.position.set(T.bus.x,.1,T.bus.z);
  assert.equal(api.board(),null);
});
test('board a second No 7, pay only once, preserve the paid ride and step off at the intended stop',async()=>{
  const {T,p,api,actions,stops,berth,money,events}=village();
  const a=stops[0],d=stops[1],extra=T._free('bus');
  berth(a,extra);p.position.set(a.x,.1,a.z);
  assert.equal(api.eta(a.id),0);assert.equal(api.atStop(a.id),true);
  const item=actions['life_busstop_'+a.id]()[0];assert.match(item.label,/Get on/);
  item.run();await Promise.resolve();
  assert.equal(p.riding.vehicle,extra);assert.equal(money(),40.7);assert.equal(p.riding.to,d.id);
  const save=api.save();assert.equal(save.length,1);
  const backup=extra.s;extra.s+=1;p.riding=null;api.load(save);
  assert.equal(p.riding.vehicle,extra);assert.equal(extra.s,backup);assert.equal(extra.dwellT,7);
  assert.equal(money(),40.7);assert.ok(api.occupied(extra));
  extra.dwellT=0;extra.served.add(a.id);
  assert.equal(api.nextStop().id,d.id);
  api.riderActions()[0].run();
  assert.match(events.at(-1),/step off automatically/);
  assert.equal(p.riding.to,d.id);
  berth(d,extra);p.riding.checkArrival();
  assert.equal(p.riding,null);assert.equal(money(),40.7);
  assert.ok(Math.hypot(p.position.x-d.x,p.position.z-d.z)<5);
});
test('mid-turn save restores the same route after traffic regeneration without another fare',async()=>{
  const {T,p,api,stops,berth}=village(),b=T.bus;
  berth(stops[0]);p.position.set(b.x,.1,b.z);
  api.board();await Promise.resolve();
  b.dwellT=0;b.dwellStop=null;
  T._advance(b,b.path.len-b.s+1.75);
  assert.notEqual(b.path.kind,'lane');
  const save=api.save();
  const other=village();other.api.load(JSON.parse(JSON.stringify(save)));
  const r=other.p.riding;assert.ok(r);
  assert.equal(r.vehicle.path.outLane.id,b.path.outLane.id);
  assert.equal(r.vehicle.s,b.s);
  assert.equal(r.to,stops[1].id);
  assert.equal(other.money(),42.5);
  assert.equal(r.vehicle.path.vehicles.filter(v=>v===r.vehicle).length,1);
});
test('the wrong bus cannot deliver a resident, even if it arrives at the same destination',()=>{
  const {T,api,stops,berth,resident}=village();
  const {B,n,final}=resident(),extra=T._free('bus');
  berth(stops[0],extra);B.board(n,extra);
  api.residents.move();
  assert.equal(n.position.x,extra.x);
  const save=api.save();api.load(save);
  assert.equal(B.travelling(n),extra);
  berth(stops[1],T.bus);
  B.onArrived({bus:T.bus,stopId:stops[1].id});
  assert.equal(n.onBus,true);
  berth(stops[1],extra);
  B.onArrived({bus:extra,stopId:stops[1].id});
  assert.equal(n.onBus,false);assert.deepEqual(n.dest,final);
});

import { Ledger } from '../src/econ/ledger.js';
import { Policy } from '../src/town/policy.js';
import { makeU } from '../src/town/util.js';
import { Services } from '../src/lives/services.js';
import { BusDuty } from '../src/lives/bus-duty.js';

function staffed(w) {
  const {ctx,T,stops}=w,stop=stops.find(s=>s.id==='stop_station');
  const list=['early','late'].map(id=>({id,position:new Vector3(stop.x,.1,stop.z),
    at:'@depot',settled:true,hidden:true,inside:true,life:{}}));
  const S={ctx,list,now:()=>ctx.time.worldSeconds,hour:()=>ctx.time.worldSeconds/3600,clock:()=>'08:00',log(){}};
  const services={S,roster:()=>services.shift,shift:[list[0]],cache:new Map(),stats:{busExtra:0,busOut:0},
    busCount:()=>T.vehicles.filter(v=>v.isBus&&!v.notInService&&!v.finishing).length};
  ctx.npcs={list,get:id=>list.find(n=>n.id===id)};
  const duty=new BusDuty(services);
  return {stop,services,duty,early:list[0],late:list[1]};
}

test('driver follows the vehicle, real handover at Station Road, off-duty service cannot admit new riders',async()=>{
  const w=village(),{api,T,p,stops,berth}=w,b=T.bus;
  const {stop,early,late,services,duty}=staffed(w);
  duty.refresh();
  assert.equal(b.operator,early);
  const away=stops.find(s=>s!==stop&&s!==stops[1]);berth(away);duty.move();
  assert.equal(early.position.x,b.x);assert.equal(early.position.z,b.z);
  services.shift=[late];duty.refresh();
  assert.equal(b.operator,early);assert.ok(api.canBoard(b));
  berth(stop);duty.refresh();
  assert.equal(early.busVehicle,undefined);assert.equal(b.operator,late);
  assert.equal(early.position.x,stop.x);assert.equal(late.busVehicle,b.id);
  berth(away);p.position.set(away.x,.1,away.z);
  api.board(b);await Promise.resolve();assert.equal(w.money(),40.7);
  services.shift=[];duty.refresh();
  assert.ok(b.finishing);assert.equal(api.eta(away.id),null);
  assert.equal(api.canBoard(b),false);assert.equal(p.riding.vehicle,b);
  berth(stops[1]);p.riding.checkArrival();assert.equal(p.riding,null);
  berth(stop);duty.refresh();assert.equal(b.active,false);
  assert.equal(late.busVehicle,undefined);
  early.at=null;services.shift=[early];duty.refresh();
  assert.equal(b.active,false);assert.match(api.etaText(stop.id),/Waiting for a driver/);
  for(const v of [...T.vehicles])T._deactivate(v);
  early.at='@depot';p.position.set(stop.x,.1,stop.z);duty.refresh();
  assert.equal(b.active,true);assert.equal(api.eta(stop.id),0);assert.equal(b.operator,early);
});

test('driver emergency brakes a moving bus and keeps a paid ticket for one onward ride',async()=>{
  const w=village(),{api,T,p,stops,berth,ctx}=w,b=T.bus;
  const {early,duty,services}=staffed(w);duty.refresh();
  const a=stops[0];berth(a);p.position.set(a.x,.1,a.z);
  api.board(b);await Promise.resolve();assert.equal(w.money(),40.7);
  b.dwellStop=null;b.dwellT=0;b.speed=5;
  services.shift=[];early.life.collapsed=true;duty.move();
  assert.ok(b.driverEmergency);assert.equal(p.riding.vehicle,b);
  for(let i=0;i<200&&b.active;i++){
    T.update(.05);duty.move();
  }
  assert.equal(p.riding,null);assert.equal(api.credit,stops[1].id);
  assert.equal(!!ctx.layout.isOnRoad(p.position.x,p.position.z),false);
  const ticket=api.credit;
  api.load([],ticket);
  berth(a);b.notInService=false;b.finishing=false;
  p.position.set(a.x,.1,a.z);api.board(b);await Promise.resolve();
  assert.equal(api.credit,null);assert.equal(w.money(),40.7);
  berth(stops[1]);p.riding.checkArrival();
  berth(a);p.position.set(a.x,.1,a.z);api.board(b);await Promise.resolve();
  assert.equal(w.money(),38.9);
});

test('sick driver reaches a clear pavement before triggering one street ambulance request',()=>{
  const w=village(),{ctx,stops,T,berth,api}=w,b=T.bus;
  const {early,duty,services}=staffed(w);duty.refresh();
  const calls=[];
  services.S.health={crisis(n,kind){
    assert.equal(b.speed,0);assert.equal(n.busVehicle,undefined);
    assert.equal(n.hidden,false);assert.equal(n.inside,false);assert.equal(n.at,null);
    assert.equal(!!ctx.layout.isOnRoad(n.position.x,n.position.z),false);
    n.life.collapsed={kind};calls.push(n.id);
  }};
  berth(stops[0]);b.dwellStop=null;b.dwellT=0;b.speed=4;
  assert.ok(duty.incident(early,'cardiac'));
  assert.equal(api.canBoard(b),false);assert.equal(api.save()[0].incident,'cardiac');
  services.shift=[];
  for(let i=0;i<200&&b.active;i++){T.update(.05);duty.move();}
  assert.equal(b.active,false);assert.deepEqual(calls,['early']);
});

test('F withdraws the wave and leaving a stop cannot hold the next bus',()=>{
  const {api,p,actions,stops,events}=village(),s=stops[2];
  const choices=actions['life_busstop_'+s.id];
  p.position.set(s.x,.15,s.z);api.waveDown(s.id);
  choices().find(a=>a.key==='F').run();assert.equal(api.waved,null);
  assert.match(events.at(-1),/stop waiting/);
  api.waveDown(s.id);p.position.x+=45;api.checkWave();assert.equal(api.waved,null);
});

test('an overnight layover does not inflate the reported morning wait',()=>{
  const w=village(),{T,ctx,api}=w,b=T.bus;
  const {stop,services,duty}=staffed(w);
  services.headway=new Map();
  duty.refresh();
  const arrival=()=>Services.prototype.busArrived.call(services,{stopId:stop.id,bus:b});
  const wait=()=>Services.prototype.busWait.call(services);
  arrival();
  ctx.time.worldSeconds+=900;
  arrival();
  assert.equal(wait(),8);
  services.shift=[];
  duty.refresh();
  assert.equal(services.headway.size,0);
  arrival();
  assert.equal(services.headway.size,0);
  ctx.time.worldSeconds+=7*3600;
  b.finishing=false;b.notInService=false;
  arrival();
  assert.equal(wait(),Math.round(api.loopSeconds*(ctx.time.timeScale||20)/120));
});
test('a driver gets one payment at handover, including the extra time on the road',()=>{
  const w=village(),b=w.T.bus;
  const {stop,services,early,late,duty}=staffed(w);
  const releases=[];
  services.onShift=n=>services.shift.includes(n);
  services.S.rhythm={endShift(n){releases.push([n.id,b.dwellStop?.id]);n.life.shift=null;}};
  early.life.shift={place:'@depot',t:w.ctx.time.worldSeconds};
  duty.refresh();
  w.berth(w.stops.find(s=>s!==stop));
  services.shift=[late];
  duty.refresh();
  assert.deepEqual(releases,[]);
  w.berth(stop);
  duty.refresh();duty.refresh();
  assert.deepEqual(releases,[[early.id,stop.id]]);
  assert.equal(b.operator,late);
});

test('the council buys one day of relief at the first clear berth, including a reload and policy reversal',()=>{
  const w=village(),{T,ctx,api,actions}=w,b=T.bus;
  const {stop,services,duty}=staffed(w);
  const L=new Ledger(ctx);L.open('council','public','Council',61);L.seal(2);
  ctx.time.day=1;ctx.time.clockString=()=>'08:00';
  const outside=L.bal('outside');
  ctx.econ={pay:(...a)=>L.pay(...a),account:id=>({balance:L.balance(id)})};
  const policy=new Policy({U:makeU(ctx)});ctx.town={policy};
  duty.refresh();
  assert.ok(b.operator);
  for(const v of [...T.vehicles])if(v!==b)T._deactivate(v);
  w.berth(stop);
  policy.set('bus','more');
  duty.refresh();
  assert.equal(L.bal('council'),6100);
  const legacy=JSON.parse(JSON.stringify(policy.serialize()));
  assert.equal(legacy.busPaidDay,undefined);
  policy.load(legacy);
  w.berth(w.stops.find(s=>s!==stop));duty.refresh();
  const second=services.busX;
  assert.equal(second.agency,true);
  assert.match(actions['life_busstop_'+stop.id]()[0].label,/relief bus/);
  assert.match(api.etaText(stop.id),/relief bus/);
  assert.equal(L.bal('council'),1600);
  assert.equal(L.bal('outside'),outside+4500);
  const saved=JSON.parse(JSON.stringify(policy.serialize()));
  policy.set('bus','normal');duty.refresh();
  assert.equal(second.active,false);
  policy.load(saved);duty.refresh();
  assert.equal(services.busX.agency,true);
  assert.equal(L.bal('council'),1600);
  policy.set('bus','normal');duty.refresh();
  ctx.time.day=2;policy.daily();
  policy.set('bus','more');duty.refresh();
  assert.equal(second.active,false);
  assert.equal(b.active,true);
  assert.ok(api.canBoard(b));
  assert.equal(L.bal('council'),1600);
  assert.equal(L.audit().drift,0);
});
