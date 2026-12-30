import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeU } from '../src/town/util.js';
import { Society } from '../src/town/society.js';
import { Attend } from '../src/town/attend.js';
import { Gatherings } from '../src/town/gatherings.js';

function fixture() {
  const [a,b,c,clerk] = ['A','B','C','Clerk'].map(id=>({
    id, name:id, first:id, role:'local', age:33, metPlayer:1, relationshipWithPlayer:90,
    persona:{outlook:'devout',social:'extrovert'}, plan:[], rel:new Map(), life:{today:{}},
    position:{x:9,z:0}, needs:{stress:.1,social:.4}
  }));
  Object.assign(clerk,{at:'townhall',jobKey:'clerk'});
  const list=[a,b,c,clerk], calls=[], texts=[], mem=[], time={hour:10,day:1,worldSeconds:36000};
  const ctx={
    bus:new EventEmitter(), npcs:{list,get:id=>list.find(n=>n.id===id)},time,
    world:{interiors:{townhall:{spots:[{tag:'queue',x:0,z:0},{tag:'ceremony',x:20,z:0}]}}},
    player:{position:{x:0,z:0}}, lives:{staff:()=>[clerk]}, minds:{add:(id,e)=>mem.push({id,...e})},
    phones:{
      call:async(from,to)=>{calls.push([from,to]);return {answered:true};},
      text:(from,to,text)=>new Promise(resolve=>texts.push({from,to,text,resolve})),
    }
  };
  const T=ctx.town={U:makeU(ctx),R:()=>.1};
  T.attend=new Attend(T);
  T.gatherings=new Gatherings(T);
  const s=T.society=new Society(T), h=s.hall;
  const at=(day,hour)=>Object.assign(time,{day,hour,worldSeconds:T.U.at(day,hour)});
  return {ctx,a,b,c,s,h,calls,texts,mem,at,clerk};
}
test('same published hours for a weekday or weekend and any kind of group, no double-booking',async()=>{
  const {h,calls,clerk,at,a,ctx}=fixture();
  assert.equal((await h.request('player','<b>Club</b>',1,16,[])).ok,false);
  for (const [day,hour] of [[1,10],[1,10.5],[1,22],[9,12],[0,11]]) assert.equal(h.slots(day).includes(hour),false);
  const result=await h.request('player','Sikh discussion group',7,9,[]);
  assert.equal(result.booking.via,'desk');
  assert.equal(calls.length,0);
  assert.equal((await h.request(a.id,'Humanist group',7,9,[])).ok,false);
  assert.equal((await h.request(a.id,'Humanist group',7,10,[])).booking.via,'phone');
  assert.deepEqual(calls,[[a.id,clerk.id]]);
  assert.deepEqual(h.calendar().map(b=>b.start),[9,10]);
  clerk.at='home';
  assert.equal((await h.request('player','Another group',3,9,[])).ok,false);
  clerk.at='townhall'; at(6,10);
  assert.equal((await h.request('player','Another group',7,15,[])).ok,false);
  assert.equal(ctx.npcs.list.some(n=>n.plan.length),false);
});
test('racing calls, missed calls and late replies after loading cannot book the same hour',async()=>{
  const {ctx,h,s}=fixture();
  ctx.phones.call=async()=>({answered:false});
  assert.equal((await h.request('A','A new idea',1,14,[])).ok,false);
  let resolve;
  ctx.phones.call=()=>new Promise(r=>resolve=r);
  const early=h.request('A','A new idea',1,14,['B']);
  await h.request('player','Poetry',1,14,[]);
  resolve({answered:true});
  assert.equal((await early).ok,false);
  const pending=h.request('B','Boat club',1,16,[]);
  s.load(structuredClone(s.serialize()));
  resolve({answered:true});
  assert.equal((await pending).ok,false);
  assert.equal(h.calendar().length,1);
});
test('only delivered invitations change plans, and a planned journey is not attendance',async()=>{
  const {a,b,c,h,s,texts,at,mem}=fixture();
  b.plan=[{s:18,e:20,kind:'work',place:'library'}];
  const {booking}=await h.request('player','A gathering',1,19,['A','B','C','A']);
  assert.equal(texts.length,3);
  assert.ok(texts.every(t=>t.from==='player'&&t.text.includes('19:00')&&t.text.includes('Village Hall')));
  assert.equal(h.fact('A'),'');
  texts[0].resolve({read:true});texts[1].resolve({read:true});
  await Promise.resolve(); h.tick();
  assert.deepEqual(booking.guests.map(g=>g.reply),['yes','yes','no','sent']);
  assert.equal(s.reserved('A',19,20),true);
  at(1,18.6);h.tick();
  assert.equal(a.plan[0].tag,'foyer'); assert.equal(a.plan[0].e,19); assert.equal(a.plan[1].s,19); assert.equal(a.plan[1].tag,'ceremony');
  assert.equal(b.plan[0].kind,'work');
  assert.equal(c.plan.length,0);
  at(1,19.5);h.tick();
  assert.equal(booking.guests.some(g=>g.arrived),false);
  Object.assign(a,{at:'townhall',inside:true,settled:true,spot:{tag:'ceremony'},goalBlock:a.plan[1]});
  h.tick();h.tick();
  assert.equal(mem.filter(e=>e.key==='attend:'+booking.id).length,1);
  assert.equal(a.persona.outlook,'devout');
  at(1,20);h.tick();
  assert.equal(h.calendar().length,0);
  assert.deepEqual(s.state.history[0].npcs,['A']);
});
test('reload only retries unread texts, does not claim a gathering took place across a time jump',async()=>{
  const {h,s,at,texts}=fixture();
  await h.request('player','Sunday walk',7,13,['A','B']);
  texts[0].resolve({read:true});await Promise.resolve();h.tick();
  s.load(structuredClone(s.serialize()));
  texts[1].resolve({read:true});await Promise.resolve();h.tick();
  assert.equal(texts.filter(t=>t.to==='A').length,1);
  assert.equal(texts.filter(t=>t.to==='B').length,2);
  assert.equal(h.fact('B'),'');
  at(8,11);h.tick();
  assert.equal(s.state.history.length,0);
});
test('a belief, interrupted speech or a refusal cannot form a group. Mutual agreement lets a member call',async()=>{
  const {ctx,h,a,b,c,calls,texts}=fixture();
  const topic='Quiet reflection';
  const chat=(peer,answer)=>ctx.bus.emit('npc:chat',{a,b:peer,source:'ai',meeting:topic,
    lines:[{who:'A',text:'Shall we book the hall for Quiet reflection?'},...(answer?[{who:peer.name,text:answer}]:[])]});
  h.tick();chat(b);chat(b,'Yes, but I cannot come.');chat(b,'Perhaps some day.');h.tick();
  assert.equal(calls.length,0);
  chat(b,'Yes, count me in.');h.tick();await Promise.resolve();
  assert.deepEqual(calls,[['A','Clerk']]);
  assert.equal(h.calendar().length,1);
  assert.deepEqual(texts.map(t=>t.to),['B']);
  chat(c,'I’d love to.');
  assert.deepEqual(texts.map(t=>t.to),['B','C']);
  assert.equal(h.calendar()[0].title,topic);
  assert.equal(b.plan.length,0);
});

test('a cancellation releases the slot, tells the guests and invalidates unread replies',async()=>{
  const {h,texts}=fixture();
  const {booking}=await h.request('player','Singing',2,10,['A','B']);
  texts[0].resolve({read:true});await Promise.resolve();h.tick();
  assert.equal(h.cancel(booking.id,'B'),false);
  assert.equal(h.cancel(booking.id,'player'),true);
  texts[1].resolve({read:true});await Promise.resolve();h.tick();
  assert.ok(h.slots(2).includes(10));
  assert.equal(texts.filter(m=>m.text.includes('cancelled')).length,2);
  assert.equal(h.fact('A'),'');
  assert.equal(h.fact('B'),'');
});
test('two interested readers can start a discussion, with no automatic change to either outlook',async()=>{
  const {ctx,h,a,b,at}=fixture();
  a.persona.outlook='atheist';
  a.rel.set('B',{aff:40});b.rel.set('A',{aff:40});
  for(const reader of ['A','B']) ctx.bus.emit('library:read',{reader,book:'1',title:'The glass ceiling'});
  assert.equal(h.data.circles.length,0);
  for(let day=1;day<=10;day++){at(day,10);h.circles.meet(a,b);}
  assert.equal(h.data.circles[0].title,'Reading group - The glass ceiling');
  assert.equal(a.persona.outlook,'atheist');
  assert.equal(b.persona.outlook,'devout');
  at(14,10);
  assert.equal(h.circles.bookInCommon(a,b),undefined);
});

test('the organisers can agree a weekend date when Friday is full, then change their minds',async()=>{
  const {h,a,b,at,texts}=fixture();
  at(5,16);
  a.plan=[{s:16.5,e:24,kind:'work'}];
  b.plan=[{s:16.5,e:24,kind:'work'}];
  h.circles.agree(a,b,'Making time');
  h.tick();await Promise.resolve();
  const meeting=h.calendar()[0];
  assert.equal(meeting.day,6);
  assert.equal(texts[0].to,'B');
  b.rel.set('A',{aff:-25});
  texts[0].resolve({read:true});await Promise.resolve();h.tick();
  assert.equal(meeting.guests[1].reply,'no');
  at(6,meeting.start+1);h.tick();
  assert.ok(h.data.circles[0].done);
});
test('Sunday church is not imposed on a household by an outlook',async()=>{
  const {dayRolls}=await import('../src/lives/days.js');
  const {a,b}=fixture();
  b.age=12;
  for(const n of [a,b]) Object.assign(n.life,{devout:true,hobbies:[]});
  dayRolls({wd:()=>6,day:()=>7,list:[a,b],homes:new Map([['house',[a,b]]]),rngFor:()=>()=>.99,kin:()=>[]});
  assert.equal(a.life.today.church,undefined);
  assert.equal(b.life.today.church,undefined);
});
