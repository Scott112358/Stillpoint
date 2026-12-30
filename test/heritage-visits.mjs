import assert from 'node:assert/strict';
import test from 'node:test';
import { village } from './joint-fixture.mjs';
import { Heritage } from '../src/town/heritage.js';
import { Memories } from '../src/town/memories.js';
import { Awareness } from '../src/town/awareness.js';
import { hash } from '../src/town/util.js';
import { patchPlan } from '../src/npc/schedule.js';
import { parcels } from '../src/core/woodland.js';

function visit(){
  const {ctx,list,time}=village(149),[elder,mate,child]=list,p=parcels[0];
  const H=ctx.town.heritage=new Heritage(ctx);
  ctx.town.memories=new Memories(ctx);ctx.awareness=new Awareness(ctx);
  ctx.time.daylight=1;
  ctx.town.land={get:()=>({stage:'wild',use:'woodland',cuts:{}})};
  const door={x:p.gate.x,z:p.gate.z+22};
  ctx.layout={placePos:()=>door};
  ctx.lives.divert=(id,o)=>{
    const n=ctx.npcs.get(id);
    n.plan=patchPlan(n.plan,o.from,o.until,o.kind,o.place,{act:o.reason});
    return true;
  };
  for(const [i,n] of [elder,mate,child].entries()){
    Object.assign(n,{first:n.name,age:[71,69,11][i],home:i===2?'childHome':'flat',
      position:{...p.gate},at:p.id,inside:false,yaw:Math.PI,traits:['kind'],
      kin:{},needs:{energy:.9,hunger:.2,stress:.1},plan:[{kind:'leisure',place:p.id,s:8,e:14}]});
    Object.assign(n.life,{today:{},hobbies:['birds']});
  }
  elder.kin={partner:mate.id,grandchildren:[child.id]};
  mate.kin.partner=elder.id;child.kin.grandparents=[elder.id];
  let d=1;
  while(!H.agrees(elder,mate,'place'))time(++d);
  time(d,11);H.observe([elder,mate]);time(d,11+1/6);H.observe([elder,mate]);
  assert.equal(H.list(elder).length,1);
  let day=7*Math.ceil((d+4)/7);
  time(day,15.25);
  while(!H.agrees(elder,child,'place')||hash([elder.id,day,'outing'])%100>=56){
    day+=7;time(day,15.25);
  }
  for(const n of [elder,child]){
    Object.assign(n,{at:'flat',position:{...door},inside:true});
    n.life.served={day,m:{sunday:true}};
    const meal={s:13,e:15.5,meal:'sunday',host:elder.id,place:'flat'};
    n.plan=[{s:0,e:13,kind:'home',place:n.home},n===elder?
      {...meal,kind:'home',act:'hosting',guests:[child.id]}:{...meal,kind:'visit',act:'guest'},
      {kind:'leisure',place:'park',s:15.5,e:16.15},
      {kind:'home',place:n.home,s:16.15,e:17.9},
      {kind:'home',act:'dinner',place:n.home,s:17.9,e:24}];
  }
  return {H,day,time,elder,child,p};
}
test('an actual family lunch allows an escorted walk across several free blocks and back to the child’s own home',()=>{
  const {H,day,time,elder,child,p}=visit();
  H.observe([elder,child]);
  for(const n of [elder,child]){
    const trip=n.plan.filter(b=>b.escort);
    assert.equal(trip.length,2);
    assert.equal(trip[0].place,p.id);assert.equal(trip[0].escort.leader,elder.id);
    assert.equal(trip[1].place,child.home);assert.ok(trip[1].e<17.9);
    assert.equal(n.plan.at(-1).act,'dinner');
    assert.equal(n.plan.find(b=>b.meal==='sunday').e,15.5);
    Object.assign(n,{at:p.id,inside:false,position:{...p.gate}});
  }
  assert.equal(H.list(child).length,0);
  time(day,16);H.observe([elder,child]);time(day,16+1/6);H.observe([elder,child]);
  assert.equal(H.list(child)[0].teacher,elder.id);
});
test('an invitation, an unserved lunch and a blocked return are each insufficient for a child trip',()=>{
  for(const reason of ['absent','noPlate','duty']){
    const {H,elder,child}=visit();
    if(reason==='absent')child.inside=false;
    if(reason==='noPlate')child.life.served.m={};
    if(reason==='duty')child.plan[3].act='homework';
    H.observe([elder,child]);
    assert.equal(child.plan.some(b=>b.escort),false,reason);
    assert.equal(H.list(child).length,0);
  }
});
