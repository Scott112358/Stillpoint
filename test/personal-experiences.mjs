import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Knowledge } from '../src/minds/knowledge.js';
import { observations } from '../src/minds/observations.js';
import { wirePersonal } from '../src/minds/personal-events.js';
import { MindFile, toDisk, fromDisk } from '../src/minds/store.js';
import { company } from '../src/minds/personal-choices.js';
import { Awareness } from '../src/town/awareness.js';
import { Gatherings } from '../src/town/gatherings.js';
import { PlanLife } from '../src/phones/plans-life.js';
import { interview, stillCurrent, spoken, streetReport } from '../src/npc/interview.js';
import { commerceContext } from '../src/npc/service.js';
import { makeReact } from '../src/activities/react.js';
import { classroom } from '../src/generations/playground.js';

function scene(){
  const list=Array.from({length:150},(_,i)=>({id:'p'+i,name:'Person '+i,role:'townsfolk',age:33,
    relationshipWithPlayer:10,needs:{energy:.8,stress:.1,social:.5},life:{today:{},hobbies:[]},
    traits:[],rel:new Map(),position:{x:i<4?2+i:500+i,z:0},at:'park',inside:false}));
  const [a,b,c,d]=list,byId=new Map(list.map(n=>[n.id,n])),files=new Map(list.map(n=>[n.id,new MindFile(n.id,n.name)]));
  const ctx={npcs:{list,get:id=>byId.get(id)},time:{worldSeconds:43200,hour:12,day:1,clockString:()=>'12:00'},
    bus:new EventEmitter(),world:{nearColliders:()=>[]},player:{position:{x:0,z:0}},
    layout:{place:id=>({name:id,entrance:{x:0,z:1}})}};
  ctx.awareness=new Awareness(ctx);
  let serial=0;
  const M={ctx,npc:id=>typeof id==='object'?id:byId.get(id),file:id=>files.get(id),newSid:()=>String(++serial),
    relCount:()=>0,closeness:()=>0,now:()=>({t:ctx.time.worldSeconds,day:ctx.time.day})};
  M.knowledge=new Knowledge(M);
  const k=M.knowledge.api;
  ctx.minds={knowledge:k};
  wirePersonal(M,observations(M));
  const rows=n=>k.list(n.id);
  const restore=n=>files.set(n.id,fromDisk(JSON.parse(JSON.stringify(toDisk(files.get(n.id),{}))),new MindFile(n.id,n.name)));
  return {ctx,a,b,c,d,k,rows,list,restore,emit:(name,e)=>ctx.bus.emit(name,e)};
}

test('care is personal. A visit requires the bedside and a summary cannot tell anyone who was treated',async()=>{
  const {ctx,a,b,c,d,k,rows,emit,restore}=scene();
  emit('lives:admitted',{npc:a.id,reason:'confidential',family:[d.id]});
  emit('phones:visit',{who:b.id,patient:a.id});
  assert.equal(rows(b).length,0);
  emit('lives:surgery',{npc:a.id,doctor:c.id,nurse:b.id});
  assert.deepEqual(rows(c)[0].about,[]);
  assert.deepEqual(rows(d),[]);
  emit('lives:bedside',{visitor:b.id,patient:a.id});
  assert.equal(company(ctx,a,b),16);
  assert.equal(company(ctx,d,b),0);
  assert.equal(streetReport(ctx,a,d,false),undefined);
  const snapshot=rows(a);restore(a);assert.deepEqual(rows(a),snapshot);
  assert.doesNotMatch(JSON.stringify(snapshot),/confidential/);
  const out=await interview(ctx,a,'How are things with you?');
  assert.ok(stillCurrent(ctx,out));
  assert.equal(k.list('player').length,0);
  spoken(ctx,out);
  const [heard]=k.list('player');
  assert.equal(heard.topic,'conversation');
  assert.equal(heard.private,true);
  assert.deepEqual(heard.about,[]);
  assert.doesNotMatch(JSON.stringify(heard),/surgery|ward|hospital|health|recipient|visitor|p1|p2|confidential/i);
});

test('only completed arrangements and handovers change later preferences. Memories expire naturally',()=>{
  const {ctx,a,b,rows,emit,restore}=scene();
  const life=new PlanLife(ctx),wait=()=>life.patience(a,{place:{}})/60;
  emit('phones:plan',{npc:a.id,id:'p1',state:'waiting'});
  assert.equal(wait(),35);
  emit('phones:plan',{npc:a.id,id:'p1',state:'done',result:'stoodup'});
  restore(a);assert.equal(wait(),25);
  emit('phones:plan',{npc:a.id,id:'p2',state:'done',result:'met'});
  assert.equal(wait(),39);
  const r={id:'promise_1',npc:a.id,requester:b.id,status:'collected',items:['SECRET']};
  emit('commitment:changed',{record:r});
  assert.equal(company(ctx,b,a),0);
  r.status='done';emit('commitment:changed',{record:r});
  assert.equal(company(ctx,b,a),16);
  assert.doesNotMatch(JSON.stringify(rows(b)),/SECRET/);
  ctx.time.worldSeconds+=6*86400;
  assert.equal(wait(),35);assert.equal(company(ctx,b,a),0);
});

test('school contacts affect later choices without telling a child what another privately thinks',async()=>{
  const {ctx,a,b,c,d,emit,rows}=scene();
  for(const n of [a,b,c])n.age=12;
  const G={ctx,person:()=>({}),pick:options=>options[0]},B={get:()=>null,affinity:()=>10};
  const school=classroom(G,B);
  assert.equal(school.choose(a,[b,c],2,false),b);
  emit('school:lesson',{pupil:a.id,teacher:d.id,enjoyed:true});
  emit('social:bond',{a:b.id,b:a.id,kind:'rivalry'});
  assert.equal(school.choose(a,[b,c],2,false),c);
  assert.deepEqual(rows(c),[]);
  assert.deepEqual(rows(d)[0].about,[]);
  assert.notEqual(rows(a).find(m=>m.version==='rivalry').reaction,rows(b)[0].reaction);
  const reply=await interview(ctx,a,'How is school?');
  assert.equal(reply.statement.reply.choice,'decline');
});

test('a gathering needs real overlap. A later invitation uses only a safe impression from the guest',async()=>{
  const {ctx,a,b,c,d,k,rows,emit,restore}=scene();
  const T={U:{ctx,npc:ctx.npcs.get,now:()=>43200,placePos:()=>a.position,
    bond(){a.rel.set(b.id,{aff:3});b.rel.set(a.id,{aff:3});},remember(){},
    first:id=>id,social:()=>0,aff:()=>0},R:()=>.41,attend:{free:()=>true}};
  const g=new Gatherings(T);
  const plan=()=>({place:'park',day:1,start:12,depart:43000,end:46800,idea:'a walk',interests:[],
    host:a.id,pairs:[],guests:[a,b].map(n=>({id:n.id,routed:true,answer:'yes'}))});
  a.needs.stress=.8;g.plan=plan();
  b.position.y=3;g.tick();assert.deepEqual(rows(a),[]);
  b.position.y=0;g.tick();g.tick();assert.equal(rows(b).length,1);
  restore(b);
  assert.equal(rows(b)[0].event,rows(a)[0].event);
  assert.equal(rows(a)[0].intent,'space');assert.equal(rows(b)[0].intent,'welcome');
  b.needs.stress=.8;
  emit('town:outingEncounter',{a:b.id,b:ctx.npcs.list[4].id,place:'park'});
  assert.equal(rows(b)[0].intent,'space');
  assert.equal(streetReport(ctx,b,c,false),undefined);
  emit('lives:admitted',{npc:b.id,reason:'SECRET'});
  const calls=[];
  ctx.life={jev:{available:true}};ctx.npcs.choose=async(n,kind,q)=>{calls.push(q);return {key:'no',src:'jev'};};
  g.plan=plan();g.plan.depart=46000;g.plan.guests=[];
  g.invite(a,b,43200);g.invite(a,c,43200);
  assert.equal(calls[0].fallback,'yes');assert.equal(calls[1].fallback,'no');
  assert.match(calls[0].state.previous_outing,/enjoyed/);
  assert.equal(calls[1].state.previous_outing,undefined);
  assert.doesNotMatch(JSON.stringify(calls),/SECRET|hospital|ward|friends|health/i);
  g.load();await Promise.resolve();assert.equal(g.plan,null);
  assert.deepEqual(k.list(d.id),[]);
});

test('the same performance can inspire or irritate. A listener cannot identify the pianist by sound alone',()=>{
  const {ctx,a,b,c,d,rows,emit,list}=scene();
  ctx.world.playerIndoors='pub';
  for(const n of [a,b,c]){n.at='pub';n.inside=true;n.yaw=-Math.PI/2;}
  a.life.hobbies=['music'];b.traits=['shy'];c.yaw=Math.PI/2;
  const react=makeReact(ctx);let added=0;ctx.minds.add=()=>added++;
  react.notice(0,0,{personal:'piano',r:15,mood:5,memory:{text:'spoiler'}});
  assert.equal(added,0);assert.equal(d.relationshipWithPlayer,10);
  for(let i=0;i<12;i++)emit('activity:piano',{good:true,title:'PRIVATE'});
  assert.equal(rows(a)[0].intent,'music');assert.equal(rows(b)[0].intent,'quiet');
  assert.equal(rows(c)[0].mode,'heard');assert.deepEqual(rows(c)[0].about,[]);
  assert.doesNotMatch(rows(c)[0].text,/player|visitor/i);
  assert.equal(list.flatMap(rows).length,3);
  ctx.time.paused=true;emit('activity:bell',{night:true});assert.deepEqual(rows(d),[]);
  ctx.time.paused=false;emit('activity:bell',{night:true});
  assert.deepEqual(rows(d)[0].about,[]);assert.equal(rows(d)[0].mode,'heard');
});

test('service, meals and books are bounded and carry no basket, family ledger or reading log',()=>{
  const {ctx,a,b,c,d,rows,emit}=scene();
  ctx.player.inventory={list:()=>[{id:'tea',name:'PRIVATE',qty:3}]};
  assert.doesNotMatch(commerceContext(ctx,a),/PRIVATE|hand you/);
  emit('library:read',{reader:a.id,author:b.id,title:'PRIVATE'});
  emit('library:published',{author:b.id,book:{seed:true}});
  assert.deepEqual(rows(a),[]);assert.deepEqual(rows(b),[]);
  for(let i=0;i<20;i++){
    emit('library:studied',{reader:a.id,title:'PRIVATE'});
    emit('npc:served',{npc:b,item:'PRIVATE'});
    emit('lives:wentWithout',{npc:c.id,householdId:'PRIVATE'});
    emit('npc:received',{npc:d,item:'PRIVATE',qty:3});
  }
  assert.deepEqual([a,b,c,d].map(n=>rows(n).length),[1,1,1,1]);
  assert.doesNotMatch(JSON.stringify([a,b,c,d].flatMap(rows)),/PRIVATE/);
});
