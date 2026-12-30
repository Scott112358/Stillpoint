import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import * as layout from '../src/core/layout.js';
import {makeRng} from '../src/core/rng.js';
import {init} from '../src/world/index.js';
import {Walker,separate} from '../src/npc/walker.js';
import {Routine} from '../src/npc/routine.js';
import {schoolWalk} from '../src/npc/school.js';
import {railOperator} from '../src/npc/room-route.js';
import {operatorGate} from '../src/pixel/art/operator-gate.js';

const ctx={layout,bus:new EventEmitter(),debug:{},time:{hour:12,worldSeconds:43200},npcs:{list:[]},
  interact:{register(){}},qp:(k,d)=>d,rng:makeRng(42),quality:'low'};
const W=ctx.world=await init(ctx);
test('walkers at precisely the same doorway part without dislodging a fixed resident',()=>{
  const a={id:'a',position:{x:0,z:0}},b={id:'b',position:{x:0,z:0}};
  separate([a,b],null,.05);
  assert(a.position.x<0&&b.position.x>0);
  a.position.x=b.position.x=0;b.anchored=true;
  separate([a,b],null,.05);
  assert(a.position.x<0&&b.position.x===0);
});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function visit(id,i,far){
  const walker=new Walker(ctx),sys={ctx,walker,list:[],rnd:()=>.4},R=new Routine(sys);
  const door=W.doorOf(id),room=W.interiors[id],spot=room.spots[i];
  const b=id==='signals'?{kind:'work',place:'station',section:id}:{kind:'leisure',place:id};
  const n={id:'test',jobKey:id==='signals'?'station':'baker',position:{...door,y:.15},nav:{},
    walkSpeed:1.38,yaw:0,goalBlock:b,goal:{kind:'spot',place:id,block:b},inside:true,
    at:id,spot:{...spot,i,place:id},animMode:'walk',look:{}};
  const gate=room.staffGate,passes=[];
  function walk(to){
    let crossed=false;
    for(let frame=0;frame<1000;frame++){
      walker.processQueue();
      if(walker.step(n,.05,far))break;
      const p=n.position;
      if(gate&&Math.abs(p.z-gate.z)<.2){
        assert(n.nav.operator);assert(Math.abs(p.x-gate.x)<.72);
        assert(W.blocked(p.x,gate.z,.3),'the player must remain blocked');
        crossed=true;
      }else if(distance(p,spot)>.7&&distance(p,door)>.7){
        assert(!W.blocked(p.x,p.z,.11),id+' '+i+' crossed furniture');
      }
    }
    assert(n.nav.arrived&&distance(n.position,to)<.4,id+' '+i+' destination');
    if(gate)passes.push(crossed);
  }
  walker.go(n,spot.x,spot.z,{direct:true,room:!spot.route&&id});
  if(id==='school')schoolWalk(n,null,spot);
  walk(spot);
  Object.assign(n.position,{x:spot.x,z:spot.z});
  n.goalBlock={kind:'home',place:'home'};
  R.leave(n);
  assert.equal(n.exitVia.room,id);
  walker.go(n,door.x,door.z,{direct:true});
  walk(door);
  if(gate)assert.deepEqual(passes,[true,true]);
}

test('an actual walking resident uses aisles on entry and exit, near and at distance',()=>{
  for(const far of [false,true])for(const [id,i] of [['cafe',0],['pub',3],['bank',6],['church',11],['school',36],['hospital',47],['home',1]])
    visit(id,i,far);
});

test('only an assigned railway worker uses the operator gate, including the way out after work',()=>{
  const R=new Routine({ctx,rnd:()=>.5});
  const n={jobKey:'station',goalBlock:{kind:'leisure'},spot:{place:'signals',tag:'rail'}};
  assert(!railOperator(n));assert.equal(R.claimSpot(n,'signals','seat','rail'),null);
  n.jobKey='baker';n.goalBlock={kind:'work',place:'station',section:'signals'};
  assert(!railOperator(n));assert.equal(R.claimSpot(n,'signals','seat','rail'),null);
  for(let i=0;i<W.interiors.signals.spots.length;i++)visit('signals',i,false);
});

test('the sliding gate responds to an authorised crossing, never just to a bystander',()=>{
  const gate=W.interiors.signals.staffGate,frames=[];
  const observer={...ctx,pixel:{xray:true,sprites:{asset:k=>k,draw:(a,index)=>frames.push(index)}},
    npcs:{list:[{position:gate,nav:{i:0,path:[{aisle:true}]}}]}};
  operatorGate(observer);observer.npcs.list[0].nav.operator=true;operatorGate(observer);
  observer.npcs.list[0].nav.i=1;operatorGate(observer);
  assert.deepEqual(frames,[0,6,0]);
});
