import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWorld,boxOverlap} from './play-traffic.mjs';
import {RoadTrips} from '../src/life/road-trips.js';
import {Dispatch} from '../src/life/dispatch.js';
import {Ledger} from '../src/econ/ledger.js';
import {Ventures} from '../src/econ/ventures.js';

const copy=p=>({x:p.x,z:p.z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function village(){
  const {ctx,traffic:T,step}=makeWorld(3);
  const home={x:-150,z:125},to={x:155,z:32},pickup={x:-75,z:115};
  const R=ctx.life.roadTrips=new RoadTrips(ctx);
  ctx.life.dispatch=new Dispatch(ctx,T);
  const work={kind:'work',place:'market',s:12.5,e:18};
  const employee=(id)=>({id,name:id,first:id,role:'townsfolk',age:35,home:'house',position:copy(home),
    goalBlock:work,plan:[work],life:{drives:true,health:1},nav:{}});
  const n=employee('driver'),other=employee('relative');
  const p=ctx.player={stats:{money:24},addMoney(x){this.stats.money+=x;},position:copy(pickup),teleport(x,z){this.position={x,z};},
    enterVehicle(vehicle){return this.riding={vehicle};},exitVehicle({stop}){this.position=copy(stop);this.riding=null;}};
  ctx.npcs={list:[n,other],get:id=>ctx.npcs.list.find(n=>n.id===id)};
  ctx.world={doorOf:id=>id==='house'?home:to};
  ctx.time.day=1;ctx.time.worldSeconds=43200;ctx.time.clockString=()=>'12:00';
  R.R={doorOf:ctx.world.doorOf,targetFor:()=>copy(to),leave(){},sys:{placeName:id=>id,
    walker:{stop(n){n.nav.dest=null;},go(n,x,z){n.nav.dest={x,z};}}}};
  const E={ctx,npc:ctx.npcs.get,clock:ctx.time,households:{of:()=>({car:true})},ledger:new Ledger(ctx),trade:{report(){}}};
  const V=new Ventures(E);
  const f=V.state.firms.venture_cab={id:'venture_cab',owner:n.id,kind:'taxi',name:'Cab',sales:0,price:6,staff:[],recent:[],costs:0,revenue:0};
  E.ledger.open(f.id,'firm','Cab');E.ledger.seal(2);
  function tick(){ctx.time.worldSeconds++;step(.05);R.update(.05);}
  function until(fn,secs=195) {
    for(let i=0;i<secs*20;i++) {
      if(fn())return;
      tick();
    }
    assert.fail(JSON.stringify({last:R.events.slice(-3),states:[...R.active.values()].map(j=>[j.phase,j.v?.reason,j.v?.path?.id])}));
  }
  return {ctx,R,T,n,other,p,f,V,E,tick,until,to,work};
}

test('household claim, physical car, turn reload, safe kerb and final walk',()=>{
  const {R,T,n,other,tick,until,to,work}=village();
  const j=R.start(n,work.place,to,work);
  assert.ok(j);
  assert.equal(n.hidden,false);
  assert.equal(R.start(other,work.place,to,work),undefined);
  assert.equal(T.parked.filter(v=>v.home&&v.active).length,1);
  assert.ok(distance(n.position,to)>250);
  n.position=copy(n.nav.dest);
  until(()=>j.v?.path?.kind==='turn');
  assert.equal(distance(n.position,j.v),0);
  assert.equal(j.car.active,false);
  const data=JSON.parse(JSON.stringify(R.save())),pos=copy(n.position);
  R.load(data);
  const loaded=R.people.get(n);
  assert.ok(loaded);
  assert.ok(distance(n.position,pos)<.01);
  assert.equal(T.vehicles.filter(v=>v.keep&&!v.isBus).length,1);
  tick();
  until(()=>!R.busy(n));
  assert.equal(R.events.at(-1).what,'arrived');
  assert.equal(n.hidden,false);
  assert.ok(distance(n.position,to)<68);
  assert.deepEqual(n.nav.dest,to);
  assert.equal(n.goal.block,work);
  assert.equal(R.canDrive(other),false);
  assert.equal(T.parked.filter(v=>v.home&&v.active).length,1);
  const last=copy(R.K.cars.get(n.home));
  R.load(JSON.parse(JSON.stringify(R.save())));
  assert.deepEqual(copy(R.K.cars.get(n.home)),last);
  R.load();
  assert.equal(T.parked.filter(v=>v.home).length,0);
});

test('no traffic capacity or a new override cannot warp a commuter to work',()=>{
  const {R,T,n,until,to,work}=village();
  const old=T._free;
  T._free=()=>null;
  assert.equal(R.start(n,work.place,to,work),undefined);
  assert.ok(distance(n.position,to)>250);
  T._free=old;
  const j=R.start(n,work.place,to,work);
  n.position=copy(n.nav.dest);
  until(()=>j.v?.speed>2);
  n.override={type:'idle'};
  R.interrupt(n);
  assert.equal(n.hidden,false);
  assert.ok(distance(n.position,to)>220);
  assert.equal(n.override.type,'idle');
  assert.equal(R.active.size,0);
});

test('taxi cancellation costs nothing and paid early drop-off stays near the cab after reload',()=>{
  const {R,n,p,V,f,E,until,to}=village();
  n.plan=[];
  const book=()=>R.taxi.request(V,f,null,{id:'market',label:'Market',price:6},n);
  assert.equal(book().pending,true);
  R.finish(R.people.get(n),'cancelled');
  assert.equal(f.sales,0);
  assert.equal(p.stats.money,24);
  assert.equal(book().pending,true);
  let j=R.people.get(n);
  n.position=copy(n.nav.dest);
  p.position=copy(j.pickup.walk);
  until(()=>j.phase==='waiting'||!R.busy(n));
  assert.equal(R.events.at(-1).what,'driving to pickup');
  assert.equal(p.stats.money,24);
  R.taxi.board(j);
  assert.equal(f.sales,1);
  assert.equal(p.stats.money,18);
  assert.equal(E.ledger.balance(f.id),5.28);
  assert.equal(E.ledger.audit().drift,0);
  R.taxi.board(j);
  until(()=>j.v.speed>3);
  p.riding=null;
  R.load(JSON.parse(JSON.stringify(R.save())));
  j=R.people.get(p);
  assert.equal(p.riding.vehicle,j.v);
  p.riding.endEarly();
  until(()=>!p.riding);
  assert.equal(R.events.at(-1).what,'early stop');
  assert.ok(distance(p.position,to)>100);
  assert.equal(f.sales,1);
  assert.equal(E.ledger.audit().drift,0);
});

test('all directed parking-lane pairs converge and parked obstructions are checked again',()=>{
  const {T}=village();
  const lanes=T.G.lanes.filter(l=>T.G.parking.some(b=>l.id===b.lane));
  assert.ok(lanes.length>=30);
  for(const goalLane of lanes)for(const start of lanes){
    const visited=new Set();
    let lane=start;
    while(lane!==goalLane){
      assert.ok(!visited.has(lane),'circuit '+lane.id+' to '+goalLane.id);
      visited.add(lane);
      lane=T._pickTurn({goalLane},lane).outLane;
    }
  }
  const from=lanes.find(l=>l.nexts.length>=2);
  const goalLane=from.nexts[0].outLane,vehicle={goalLane};
  const first=T._pickTurn(vehicle,from);
  const natural=T._exitBlocked;
  T._exitBlocked=t=>t===first;
  assert.notEqual(T._pickTurn(vehicle,from),first);
  T._exitBlocked=natural;
  assert.equal(T._pickTurn(vehicle,from),first);
});

test('fire engine reaches the right kerb without off-screen recovery on the former looping route',()=>{
  const {ctx,traffic:T,step}=makeWorld(3);
  ctx.time.timeScale=20;
  const D=ctx.life.dispatch=new Dispatch(ctx,T);
  const at={x:-147.48813377501477,z:-48.60045034046058};
  const j=D.request({service:'fire',at,reason:'road fire'});
  assert.equal(j.slot.lane.id,'Rx_0_1+');
  let previous;
  for(let k=0;k<3000&&j.stage!=='onscene';k++){
    step(.05);D.update(.05);
    if(j.v&&previous)assert.ok(distance(previous,j.v)<1.8);
    if(j.v)previous=copy(j.v);
  }
  assert.equal(j.stage,'onscene');
  assert.ok(distance(j.v,at)<9);
  assert.ok(!D.log.some(l=>l.includes('short cut')));
});

test('a passed incident on the same lane requires another approach',()=>{
  const {ctx,T}=village(),D=ctx.life.dispatch;
  const v=T.vehicles.find(u=>u.path?.kind==='lane'&&!u.isBus&&u.path.len>55);
  const lane=v.path;
  T._place(v,lane,34);v.speed=0;
  D._goal(v,{lane,s:11},false);
  assert.equal(D._arrived(v,.1),false);
  assert.notEqual(v.stopLane,lane);
});

test('a short taxi pickup on the opposite pavement avoids the village circuit',()=>{
  const {R,n,p,V,f,E,T,until}=village();
  n.plan=[];
  const from=R.K.nearest({x:-126.16,z:-35.2},64);
  assert.ok(from);
  n.position=copy(from.walk);
  R.K.park(n.home,from);
  p.position={x:-190.8,z:13.15};
  const offered=R.taxi.request(V,f,null,{id:'market',label:'Market',price:6},n);
  assert.equal(offered.pending,true);
  const j=R.people.get(n);
  assert.ok(j.pickup.short);
  assert.ok(distance(p.position,j.pickup.walk)<16);
  assert.ok(R.K.seconds(j.pickup,from)<24);
  assert.ok(distance(j.pickup.walk,j.pickup)>2.5);
  const pickup=j.pickup;
  // Stop 0.4 m shy of the waypoint as a human player did.
  p.position={x:pickup.walk.x-.4,z:pickup.walk.z};
  until(()=>j.phase==='waiting'||!R.busy(n),65);
  assert.equal(j.phase,'waiting');
  assert.ok(distance(p.position,j.v)<5);
  R.taxi.board(j);
  assert.equal(f.sales,1);
  until(()=>!R.busy(n));
  assert.equal(R.events.at(-1).what,'arrived');
  assert.equal(E.ledger.audit().drift,0);
});

test('an engine passes the estates outside the station without clipping their true footprints',()=>{
  const {ctx,traffic,step}=makeWorld(1987);
  ctx.time.timeScale=20;
  const D=ctx.life.dispatch=new Dispatch(ctx,traffic);
  const j=D.request({service:'fire',at:ctx.layout.place('bakery'),reason:'bakery'});
  let moving=0;
  for(let i=0;i<3000&&j.stage!=='onscene';i++){
    step(.05);D.update(.05);
    const v=j.v;
    if(!v?.active)continue;
    moving++;
    for(const u of [...traffic.vehicles,...traffic.parked]){
      if(u===v||u.active===false||distance(v,u)>15)continue;
      assert.equal(boxOverlap(v,u,0),false,v.id+' and '+u.id+' at '+i);
    }
  }
  assert.ok(moving>800);
  assert.equal(j.stage,'onscene');
});

test('proximity checks preserve the closest oriented vehicle on every edge and corner',()=>{
  const {traffic:T}=makeWorld(3);
  const at=(x,z,yaw,wid,half)=>({x,z,yaw,wid,half,path:true});
  const moving=[at(-3,4,.3,2,6),at(-6,2,.75,2,4),{...at(0,0,0,8,8),path:null}];
  const parked=[at(2,-6,-.6,4,5),at(6,6,1.56,1.75,1.81),{...at(0,0,0,10,10),active:false}];
  function closest(x,z,r){
    let best=null;
    for(const v of [...moving.slice(0,2),...parked.slice(0,2)]){
      const dx=x-v.x,dz=z-v.z,c=Math.cos(v.yaw),s=Math.sin(v.yaw);
      const d=Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-v.wid/2),Math.max(0,Math.abs(dx*s+dz*c)-v.half));
      if(d<r){r=d;best=v;}
    }
    return best;
  }
  for(const r of [0,.15,2,7])for(let x=-15;x<=15;x+=.5)for(let z=-15;z<=15;z+=.5){
    assert.equal(T.vehicleAt.call({vehicles:moving,parked},x,z,r),closest(x,z,r));
  }
});
