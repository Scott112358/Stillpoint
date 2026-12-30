import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import {Routine} from '../src/npc/routine.js';
import {Walker} from '../src/npc/walker.js';
import {restoreJourneys,saveJourney} from '../src/npc/journey-state.js';

function makeTown(){
  const spots=[{x:1,z:2,kind:'seat'},{x:3,z:2,kind:'seat'}];
  const ctx={layout,world:{interiors:{cafe:{spots}},doorOf:()=>({x:0,z:0})},
    time:{day:2,hour:9,worldSeconds:118800,timeScale:20},life:{},bus:{emit(){throw Error('False arrival');}}};
  const list=spots.map((s,i)=>{
    const b={s:8,e:12,place:'cafe',kind:'work'};
    return {id:'r'+i,name:'Example '+i,_loadedRoutineDay:2,plan:[b],goalBlock:b,at:'cafe',spot:{place:'cafe',i,...s},
      position:{x:s.x,z:s.z},goal:{kind:'spot',place:'cafe',block:b},inside:true,animMode:'sit',
      settled:true,walkSpeed:1.1,nav:{arrived:true},yaw:0};
  });
  const sys={ctx,list,walker:new Walker(ctx),social:{endChat(){}},rnd:()=>.5,
    snapY(){},resyncAll(people){this.fallback=people;}};
  sys.routine=new Routine(sys);
  sys.routine.spotUse.set('cafe',new Set([0,1]));
  return sys;
}
const snapshot=sys=>new Map(sys.list.map(n=>[n.id,JSON.parse(JSON.stringify(saveJourney(sys,n)))]));

test('restore the same seats without a second shop arrival, even when generated seats are swapped',()=>{
  const sys=makeTown(),[a,b]=sys.list;
  sys.loadedWalks=snapshot(sys);
  [a.spot,b.spot]=[b.spot,a.spot];
  a.position.x=3;b.position.x=1;
  restoreJourneys(sys);
  assert.deepEqual(sys.list.map(n=>[n.spot.i,n.position.x,n.animMode]),[[0,1,'sit'],[1,3,'sit']]);
  assert.equal(sys.routine.spotUse.get('cafe').size,2);
  assert.equal(sys.lastWorld,118800);
  assert.equal(sys.fallback,undefined);
});

test('an ordinary walker resumes on the same pavement and still waits at a red crossing when far away',()=>{
  const sys=makeTown(),n=sys.list[0];
  sys.routine.leave(n);
  n.goal={kind:'place',place:'cafe',block:n.goalBlock,x:300,z:2};
  n.position.x=-17;
  const path=[{x:-4,z:2,edge:{crossing:true,intersection:'a',crossesAxis:'z'}},{x:300,z:2}];
  Object.assign(n.nav,{path,i:0,arrived:false,dest:{x:300,z:2},direct:false});
  sys.loadedWalks=snapshot(sys);
  n.position.x=202;
  restoreJourneys(sys);
  assert.equal(n.position.x,-17);
  sys.ctx.life.pedestrianCanCross=()=>false;
  sys.walker.step(n,.1,30);
  assert.ok(n.waitingCross);
  assert.equal(n.position.x,-17);
  sys.ctx.life.pedestrianCanCross=()=>true;
  n.nav.react=0;
  sys.walker.step(n,.1,30);
  assert.ok(n.position.x>-17&&n.position.x<=-17+.1*1.15*n.walkSpeed+1e-8);
  assert.equal(n.goal.block,n.plan[0]);
});

test('stale day records and a conflicting player seat use ordinary fallback',()=>{
  const sys=makeTown(),[a,b]=sys.list;
  sys.loadedWalks=snapshot(sys);
  a._loadedRoutineDay=1;
  sys.ctx.player={sitting:{x:3,z:2}};
  restoreJourneys(sys);
  assert.equal(sys.fallback.length,2);
  assert.equal(sys.routine.spotUse.get('cafe').size,0);
  assert.equal(a.spot,null);assert.equal(b.spot,null);
});

test('resync to the current block does not announce a second purchase or new visit',()=>{
  const sys=makeTown(),n=sys.list[0];
  const block={s:8,e:12,kind:'leisure',place:'cafe'};
  n.plan=[block];
  sys.routine.targetFor=()=>({x:0,z:0,enter:true});
  sys.routine.resync(n,false);
  assert.equal(n.at,'cafe');
});

test('out-of-town riders resume their existing hidden trip without taking a second seat',()=>{
  const sys=makeTown(),[n]=sys.list,from={id:'test',x:8,z:6};
  sys.busRides={stops:[from],riders:new Set()};
  const b={s:8,e:14,kind:'away',place:'@bus'};
  Object.assign(n,{plan:[b],goalBlock:b,goal:{kind:'bus',place:'@bus',block:b,from,away:true},
    hidden:true,onBus:true,boardedAt:118100,spot:null,inside:false,settled:false,position:{x:8,z:6}});
  sys.loadedWalks=snapshot(sys);
  n.onBus=false;n.hidden=false;n.boardedAt=undefined;n.position.x=222;
  restoreJourneys(sys);
  assert.deepEqual([n.hidden,n.onBus,n.boardedAt,n.position.x],[true,true,118100,8]);
  assert.ok(sys.busRides.riders.has(n));assert.equal(n.goal.from,from);
});
