import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeU } from '../src/town/util.js';
import { Society } from '../src/town/society.js';
import { HomeLife } from '../src/lives/homelife.js';
import { populate,fillVacancies } from '../src/npc/population.js';
import { makeRng } from '../src/core/rng.js';
import { makeRooms } from '../src/pixel/rooms.js';
import * as L from '../src/core/layout.js';

function family(seed='test') {
  const home=L.RESIDENCES[0].id, other=L.RESIDENCES[1].id;
  const list=['Kit','Jo','Sam'].map((id,i)=>({id,first:id,name:id,age:33,role:'townsfolk',inside:true,
    home:i===2?other:home,at:i===2?other:home,rel:new Map(),plan:[{s:0,e:24,kind:'home',place:i===2?other:home}],
    life:{today:{},acts:[{act:'having dinner',eat:'dinner',s:18,e:19}]}}));
  const seen=[],bag=['bread','bread'], time={day:1,hour:18,worldSeconds:64800};
  const ctx={layout:L,bus:new EventEmitter(),time,qp:()=>seed,npcs:{list,get:id=>list.find(n=>n.id===id)},
    player:{inventory:{has:id=>bag.includes(id),remove:id=>bag.splice(bag.indexOf(id),1)}},
    minds:{add:(id,m)=>seen.push([id,m])}};
  const shelves={[home]:{food:0},[other]:{food:7}};
  ctx.econ={pantry:id=>shelves[id],consume:(id,{food})=>{shelves[id].food-=food;}};
  ctx.town={U:makeU(ctx)};
  const s=ctx.town.society=new Society(ctx.town);
  ctx.bus.emit('game:start',{});
  const meals=new HomeLife({ctx,hash:()=>0,day:()=>1,hour:()=>18,econ:()=>ctx.econ,rng:()=>0.7,
    homes:new Map([[home,list.slice(0,2)]]),log(){},replan(n,s,e,kind,place,extra){ n.plan.push({s,e,kind,place,...extra}); },placeName:id=>id});
  return {home,other,ctx,list,seen,bag,s,aid:s.neighbours,shelves,meals};
}
test('one real loaf changes dinner for two, is remembered and survives a reload',()=>{
  for(const give of [false,true]) {
    const {home,s,aid,shelves,list,bag,seen,meals}=family();
    if(give) {
      assert.ok(aid.give(home));assert.equal(bag.length,1);
      const copy=structuredClone(s.serialize());
      s.load();s.load(copy);
      assert.equal(aid.give(home),false);
      assert.equal(shelves[home].food,2);
      assert.equal(list[0].relationshipWithPlayer,3);assert.ok(seen.length);
    }
    meals.cook(list[0],{s:17.7,cook:'dinner'});
    const result=meals.st(home);
    assert.equal(shelves[home].food,0);
    assert.equal(result.cooked.dinner===1,give);
    assert.equal(result.takeaway?.place,give?undefined:'cornershop'); assert.equal(list[0].plan.some(b=>b.act==='takeaway'),!give);
    assert.equal(s.state.history.filter(e=>e.kind==='supper').length,give?1:0);
  }
});
test('a conversation can redistribute food across families without creating it',()=>{
  const {ctx,list,shelves,home,other}=family();
  const [a,,b]=list;
  b.rel.set(a.id,{aff:98});
  ctx.bus.emit('npc:chat',{a,b,lines:['Hello','Hello']});
  assert.equal(shelves[home].food,2);assert.equal(shelves[other].food,5);
  assert.equal(a.rel.get(b.id).aff,4);
  ctx.bus.emit('npc:chat',{a,b,lines:['Another','Hello']});
  assert.equal(shelves[home].food,2);
});
test('no doorstep handover during pause or while the house is empty',()=>{
  const {ctx,aid,home,list,bag}=family();
  ctx.time.paused=true;assert.equal(aid.give(home),false);
  ctx.time.paused=false;for(const n of list)n.inside=false;
  assert.equal(aid.give(home),false);assert.equal(bag.length,2);
});
test('social variation is per game, save stable and opt-in deterministic for testing',()=>{
  const {s,list}=family('summer'), calc=()=>s.interest(list[0],list[1].id);
  const v=calc(), copy=structuredClone(s.serialize());
  assert.notEqual(family('winter').s.state.variant,s.state.variant);
  assert.equal(family('summer').s.state.variant,s.state.variant);
  s.load();s.load(copy);assert.equal(v,calc());
  delete copy.state.variant;s.load(copy);assert.equal(s.state.variant,0);
});
test('new jobs take vacant flats without changing the original census',()=>{
  const specs=populate(makeRng(1987).fork(1001),80,L), before=structuredClone(specs);
  fillVacancies(specs,L);fillVacancies(specs,L);
  assert.deepEqual(specs.slice(0,80),before);
  assert.equal(specs.length,83);
  for(const n of specs.slice(80))assert.equal(specs.filter(m=>m.home===n.home).length,1);
});
test('different dining chairs, no duplicate outside sprites and no movement while paused',()=>{
  const {ctx,list,home}=family();
  const p=L.place(home), r={b:{minX:p.x-8,minZ:p.z-5,w:16,d:10,residences:[home]},mode:'open',int:{floor:0,a:1},h:{}};
  const rooms=makeRooms(ctx,[r]);rooms.update();
  const a=rooms.visible(list[0]),b=rooms.visible(list[1]);
  assert.equal(a.activity,'eating');assert.notEqual(a.spot,b.spot);
  list[0].life.acts[0].act='reading in bed';
  rooms.update();assert.equal(a.pose,'walk');
  const x=a.x,z=a.z;rooms.update();assert.equal(a.x,x);assert.equal(a.z,z);
  ctx.time.worldSeconds+=30;rooms.update();assert.ok(a.x!==x || a.z!==z);
  list[0].inside=false;rooms.update();assert.equal(rooms.position(list[0]),undefined);
  r.mode='full';assert.equal(rooms.visible(list[1]),null);
});


test('food used before supper cannot be credited again after shopping',()=>{
  const {s,aid,home,list}=family();
  aid.give(home);
  aid.used(home,0);
  aid.meal(list[0],2,2);
  assert.equal(s.state.history.some(e=>e.kind==='supper'),false);
});

test('visits affect both sides only once and only at the correct bed',async()=>{
  const {Hospital}=await import('../src/lives/hospital.js');
  const {ctx,list,s}=family();
  const [patient,v]=list;
  patient.life.hospital={};patient.life.happy=0.5;patient.needs={social:0.25};
  ctx.world={interiors:{hospital:{beds:[{place:'hospital'}]}}};
  const memories=[];
  const H=new Hospital({ctx,byId:new Map(list.map(n=>[n.id,n])),day:()=>1,remember:n=>memories.push(n.id)});
  Object.assign(v,{at:'hospital',settled:true,spot:{tag:'visit:1'}});
  H.atBed(v,patient.id);
  assert.equal(memories.length,0);
  v.spot.tag='visit:0';
  H.atBed(v,patient.id);H.atBed(v,patient.id);
  assert.equal(patient.needs.social,0.4);
  assert.equal(patient.rel.get(v.id).aff,2);
  assert.deepEqual(memories,[patient.id,v.id]);
  assert.equal(s.state.history.filter(e=>e.kind==='visit').length,1);
});

test('the door offer works when activities initialise before the town',async()=>{
  const {installNeighbourhood}=await import('../src/activities/neighbourhood.js');
  const {ctx,home}=family();
  const town=ctx.town;ctx.town=null;
  ctx.pixel={statics:{recs:[]}};
  const doors=new Map();
  installNeighbourhood({ctx,state:{},reg:d=>doors.set(d.id,d)});
  ctx.town=town;
  const actions=doors.get('share_'+home).acts();
  assert.equal(actions.length,1);assert.ok(actions[0].run());
  assert.equal(ctx.econ.pantry(home).food,2);
});
