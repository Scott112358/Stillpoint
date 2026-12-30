import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeU } from '../src/town/util.js';
import { Society } from '../src/town/society.js';
import { Attend } from '../src/town/attend.js';
import { Gatherings } from '../src/town/gatherings.js';
import { makeNews } from '../src/activities/news.js';

function fixture(){
  const list=Array.from({length:16},(_,i)=>({
    id:'n'+i,name:'Local '+i, first:'First '+i, role:'local', age:40, metPlayer:true,
    persona:{social:'extrovert'},plan:[],rel:new Map(),life:{today:{}},
    position:{x:8,z:4},needs:{stress:.15,social:.4}
  }));
  const [clerk,host]=list;
  Object.assign(clerk,{at:'townhall',jobKey:'clerk'});
  const t={hour:10,day:1,worldSeconds:36000},messages=[],memory=[];
  const ctx={
    bus:new EventEmitter(),time:t,npcs:{list,get:id=>list.find(n=>n.id===id)},
    world:{interiors:{townhall:{spots:[{tag:'queue',x:0,z:0},{tag:'ceremony',x:20,z:0}]}}},
    player:{position:{x:0,z:0}},lives:{staff:()=>[clerk]},minds:{add:(id,e)=>memory.push({id,...e})},
    phones:{call:async()=>({answered:true}),text:(from,to,text)=>new Promise(resolve=>messages.push({from,to,text,resolve}))},
    activities:{spots:{boards:[{x:30,z:30}]}}
  };
  const T=ctx.town={U:makeU(ctx),R:()=>.1};
  T.attend=new Attend(T);T.gatherings=new Gatherings(T);
  const s=T.society=new Society(T), h=s.hall;
  const at=(hour)=>Object.assign(t,{hour,worldSeconds:T.U.at(1,hour)});
  const reload=()=>s.load(structuredClone(s.serialize()));
  const news=makeNews({ctx,state:{post:[]}}), notices=()=>news.notices('the library').join(' ');
  return {list,host,ctx,h,s,at,reload,notices,messages,memory};
}
test('only advertised bookings appear, withdrawal and cancellation survive reload and free the slot',async()=>{
  const {host,ctx,h,notices,reload,messages}=fixture();
  assert.doesNotMatch(notices(),/amnesty|Knit|quiz/i);
  const secret=(await h.request('player','Private committee',1,13,[])).booking;
  assert.ok(secret);assert.equal(secret.visitors,false);
  const b=(await h.request(host.id,'Reading group',1,14,[],null,true)).booking;
  assert.match(notices(),/Reading group/);assert.doesNotMatch(notices(),/Private committee|Local 1/);
  assert.ok(h.visit(b.id,true));assert.ok(!h.visit(b.id,true));
  reload();
  let loaded=h.data.bookings.find(x=>x.id===b.id);
  assert.equal(loaded.host,host.id);assert.equal(loaded.guests.length,2);
  assert.equal(loaded.guests[1].arrived,undefined);
  assert.ok(h.visit(b.id,false));assert.equal(loaded.guests.length,1);
  assert.ok(h.visit(b.id,true));
  assert.ok(!h.cancel(b.id,'player'));
  assert.ok(h.cancel(b.id,host.id));
  reload();assert.ok(h.slots(1).includes(14));assert.equal(h.calendar().length,1);
  assert.doesNotMatch(notices(),/Reading group|Private committee/);assert.equal(messages.length,0);
  assert.ok((await h.request(ctx.npcs.list[2].id,'Next gathering',1,14,[])).ok);
});
test('public visitors must actually attend, can leave, and never get added to a recurring group',async()=>{
  const {host,ctx,h,at,reload,s}=fixture();
  const other=ctx.npcs.list[2];
  h.data.circles.push({id:'read',title:'Book group',day:1,next:1,ids:[host.id,other.id],reading:true});
  const b=(await h.request(host.id,'Book group',1,14,[],'read',true)).booking;
  assert.ok(h.visit(b.id,true));at(14.1);h.tick();
  assert.ok(!b.guests[1].arrived);assert.ok(!b.guests[0].arrived);
  ctx.player.position.x=20;h.tick();
  assert.equal(b.guests[1].arrived,true);assert.ok(!b.guests[1].met);
  Object.assign(host,{inside:true,at:'townhall',settled:true,spot:{tag:'ceremony'},goalBlock:{act:'town:circle',tag:'ceremony'}});
  h.tick();assert.equal(b.guests[1].met,true);
  assert.ok(h.visit(b.id,false));assert.equal(h.spaces(b),9);reload();
  assert.ok(!h.visit(b.id,true));assert.ok(h.calendar()[0].guests.some(g=>g.reply==='left'));
  at(15.1);h.tick();assert.equal(h.calendar().length,0);
  assert.ok(h.data.circles.every(c=>!c.ids.includes('player')));
  assert.ok(!s.state.history.some(e=>e.npcs?.includes(other.id)));
  assert.ok(!(await h.request(host.id,'Double booking',1,18,[])).ok);
});
test('a public notice can attract passers-by, never distant residents, with room held for replies',async()=>{
  const {h,list,at,reload}=fixture();
  const invitees=list.slice(1,7).map(n=>n.id);
  const b=(await h.request('player','Sea stories',1,15,invitees,null,true)).booking;
  h.tick();assert.equal(b.guests.length,7);assert.equal(h.spaces(b),3);
  for(const n of list.slice(7))n.position={x:30,z:30};
  at(10.1);h.tick();
  const visitors=b.guests.filter(g=>g.visitor);
  assert.ok(visitors.length>0&&visitors.length<=3);
  assert.ok(visitors.every(g=>!g.arrived && !invitees.includes(g.id)));
  reload();at(10.3);h.tick();
  const saved=h.calendar()[0];
  assert.ok(saved.guests.filter(g=>g.visitor).length===visitors.length);
  assert.ok(saved.guests.length<=10);
});

