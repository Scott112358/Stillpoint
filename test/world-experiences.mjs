import test from 'node:test';
import assert from 'node:assert/strict';
import {bus} from '../src/core/events.js';
import {Awareness} from '../src/town/awareness.js';
import {Knowledge} from '../src/minds/knowledge.js';
import {MindFile} from '../src/minds/store.js';
import {wireWorld} from '../src/minds/world-events.js';
import {observations} from '../src/minds/observations.js';
import {Choices} from '../src/npc/choices.js';
import {setupResidents} from '../src/npc/tram.js';
import {railStops} from '../src/core/rail-line.js';
import {makeU} from '../src/town/util.js';
import {Attend} from '../src/town/attend.js';
import {Election} from '../src/town/election.js';
import {hearHustings,interestInDebate} from '../src/town/civic-experience.js';

function town(){
  const list=[],files=new Map(),walls=[];
  const npc=id=>list.find(n=>n.id===id);
  const t={hour:12,worldSeconds:43200,day:1,weekday:'Mon',daylight:1};
  const ctx={npcs:{list,get:npc},time:t,bus:new bus.constructor(),player:{position:{x:0,z:0}},
    qp:(_,fallback)=>fallback,life:{train:{stops:railStops}},world:{nearColliders:()=>walls}};
  let i=0;
  const sys={ctx,list,placeName:id=>id,rnd:()=>.32,routine:{
    queues:new Map(),leaveQueue(n){n.queueStop=null;},isBuilding:()=>true,doorOf:id=>railStops.find(p=>p.id===id)
  }};
  const M={ctx,sys,npc,file:id=>files.get(id),relCount:()=>0,closeness:()=>.8,
    now:()=>({day:t.day,t:t.worldSeconds}),newSid:()=>'s'+i++};
  ctx.awareness=new Awareness(ctx);
  const K=M.knowledge=new Knowledge(M);
  ctx.minds={knowledge:K.api};
  wireWorld(M,observations(M));
  function add(x=1,extra={}){
    const id='n'+list.length;
    const n={id,name:id,age:34,role:'townsfolk',traits:[],rel:new Map(),position:{x,z:0},
      needs:{},life:{},plan:[{s:0,e:24,kind:'home',place:'home'}],...extra};
    list.push(n);files.set(id,new MindFile(id,id));return n;
  }
  return {ctx,sys,list,walls,add,t,K,emit:(key,e)=>ctx.bus.emit(key,e),cards:(n,topic)=>K.list(n.id,{topic})};
}

test('a pond sighting changes a real plan only for someone inclined to return',async()=>{
  const {sys,add,emit,cards,t}=town(),C=new Choices(sys);
  const a=add(2,{traits:['kind']}),b=add(3),outside=add(20,{traits:['kind']});
  const plan=async n=>{
    n.plan=[{place:'cafe',s:0,e:13,kind:'work'},{place:'home',s:13,e:24,kind:'home'}];
    C.planStop(n,...n.plan);await Promise.resolve();return n.plan[1].place;
  };
  assert.equal(await plan(a),'home');
  emit('life:feed',{kind:'duck'});
  assert.notEqual(cards(a)[0].reaction,cards(b)[0].reaction);
  assert.deepEqual(cards(outside),[]);
  assert.deepEqual(await Promise.all([a,b,outside].map(plan)),['park','home','home']);
  t.worldSeconds+=86400;
  assert.equal(await plan(a),'home');
});

test('a delayed choice cannot overwrite a replacement shift or claim a reason for a Jev choice',async()=>{
  const {sys,add}=town(),C=new Choices(sys),n=add();
  const notes=[];
  sys.decisions={record(...args){notes.push(args.at(-1).line);}};
  C.ask=async()=>({key:'bakery',src:'jev'});
  n.plan=[{place:'cafe',s:0,e:13,kind:'work'},{place:'home',s:13,e:24,kind:'home'}];
  C.planStop(n,...n.plan);
  n.plan=n.plan.map(x=>({...x}));await Promise.resolve();
  assert.equal(notes.length,0);
  C.planStop(n,...n.plan);await Promise.resolve();
  assert.equal(n.plan[1].place,'bakery');assert.doesNotMatch(notes[0],/cuppa|wanted|needed|stopped/i);
});

test('only the visible animal is known, including refusal, and lightning stays outdoors',()=>{
  const {add,emit,cards,t,walls}=town();
  const a=add(1),b=add(3,{inside:true,at:'home'}),c=add(4),d=add(2,{animMode:'sleep'});
  walls.push({minX:2.8,maxX:3.2,minZ:-2,maxZ:2,h:2});
  const cat={kind:'cat',animal:{x:2,z:0},declined:true,name:'Secret',friendship:2};
  t.paused=true;emit('life:pet',cat);t.paused=false;
  t.hold=true;emit('life:pet',cat);t.hold=false;assert.deepEqual(cards(a),[]);
  emit('life:pet',cat);emit('life:pet',cat);
  assert.equal(cards(a).length,1);assert.equal(cards(a)[0].version,'declined');
  assert.doesNotMatch(JSON.stringify(cards(a)),/Secret|friendship/);
  for(const n of [b,c,d])assert.deepEqual(cards(n),[]);
  emit('world:lightning');emit('world:lightning');
  assert.deepEqual([a,b,c,d].map(n=>cards(n,'weather').length),[1,0,1,0]);
});

test('a siren, a sighting and a blocked view reveal no caller, diagnosis or cause',()=>{
  const {ctx,emit,cards,add}=town();
  const a=add(2),b=add(16),c=add(60),d=add(3,{inside:true,at:'house'}),e=add(22);
  const v={x:0,z:0,id:'am'};
  ctx.life.dispatch={jobs:[{id:1,v}]};
  emit('life:siren',{...v,on:true,kind:'ambulance'});
  emit('phones:dispatch',{id:1,unit:'am',at:c.position,service:'ambulance',stage:'onscene',caller:'secret',reason:'diagnosis'});
  assert.deepEqual(cards(a).map(x=>x.version),['ambulance','siren']);
  assert.ok(cards(b).every(x=>x.partial));
  assert.equal(cards(e)[0].mode,'heard');assert.equal(cards(e).length,1);
  assert.deepEqual(cards(c),[]);assert.deepEqual(cards(d),[]);
  assert.doesNotMatch(JSON.stringify(cards(e)),/ambulance/);
  assert.doesNotMatch(JSON.stringify(cards(a)),/secret|diagnosis/);
  emit('life:nearMiss',{x:0,z:0,vehicle:{x:44,z:0}});assert.deepEqual(cards(a,'traffic'),[]);
  emit('life:nearMiss',{x:0,z:0,vehicle:v});assert.equal(cards(a,'traffic')[0].version,'nearMiss');
});

test('a failed tram wait affects only the originating platform until another boarding',()=>{
  const {ctx,sys,add,t,cards}=town(),C=new Choices(sys);
  const [from,to]=railStops,n=add(1,{traits:['careful'],position:{x:from.x,z:from.z}}),other=add();
  const block={s:15,kind:'work',place:to.id};
  const trip=(person,place=from.id)=>{C.planTrip(person,{place},block);return C.tripFor(person,block).mode;};
  assert.equal(trip(n),'tram');
  const B={ctx,sys,riders:new Set(),alight(){},board(who){who.hidden=true;who.onBus=true;}};
  setupResidents(B);
  n.goal={tram:true,from,to};n.queueSince=t.worldSeconds-5600;n.queueStop=from;
  B.tramThink(n);
  assert.equal(cards(n)[0].version,'waited');
  assert.equal(trip(n),'walk');assert.equal(trip(other),'tram');
  assert.equal(trip(n,railStops[3].id),'tram');
  ctx.life.train.at=from;t.worldSeconds+=60;n.queueStop=from;
  B.tramThink(n);
  assert.equal(cards(n)[0].version,'boarded');assert.equal(trip(n),'tram');
});

test('a bill can prompt attendance but no-show invitees never hear speeches or learn another ballot',()=>{
  const {ctx,add,t,emit,cards,list}=town();
  const a=add(),outside=add(),speaker=add(),other=add(),booked=add(),child=add(1,{age:9});
  const U=makeU(ctx),T={U,R:()=>.35,chat:{ids:list.map(n=>n.id),later(){}}};
  T.attend=new Attend(T);
  const E=T.election=new Election(T);
  const candidates=[{npcId:speaker.id,platform:['rent:cap']}];
  const c=E.cur={id:'vote',candidates,hustings:{day:1,h:19}};
  booked.plan[0].kind='work';
  emit('econ:impact',{ids:[a.id,outside.id,booked.id,child.id],pid:'rent:cap',amount:20});
  assert.equal(cards(a)[0].private,true);assert.equal(cards(child).length,0);
  assert.equal(interestInDebate(U,a.id,candidates),.32);
  assert.equal(interestInDebate(U,other.id,candidates),0);
  E._hustingsCall(c);
  assert.deepEqual(c.hustings.ids,[speaker.id,a.id,outside.id]);
  assert.ok(a.plan.some(b=>b.place==='townhall'));assert.ok(!other.plan.some(b=>b.place==='townhall'));
  for(const n of [a,speaker])Object.assign(n,{inside:true,at:'townhall'});
  t.hour=19.5;t.worldSeconds=t.hour*3600;
  hearHustings(U,c);
  assert.deepEqual(c.hustings.heard,{[a.id]:[speaker.id]});
  assert.equal(cards(a,'election')[0].version,'hustings');
  assert.equal(cards(a,'election')[0].mode,'heard');
  assert.deepEqual(cards(outside,'election'),[]);assert.deepEqual(cards(other),[]);
  t.worldSeconds+=86400;t.day++;
  Object.assign(c,{phase:'polling',voted:[],votes:{},preferences:{[a.id]:speaker.id}});
  assert.ok(E.vote(a.id));const ballot=cards(a,'election').find(x=>x.version==='voted');
  assert.ok(ballot.private);assert.deepEqual(ballot.about,[]);assert.doesNotMatch(ballot.text,new RegExp(speaker.id));
  assert.deepEqual(cards(outside,'election'),[]);
  t.worldSeconds+=14*86400;assert.equal(interestInDebate(U,a.id,candidates),0);
});

test('work notices remain private, physical deliveries require an actual counter shift',()=>{
  const {ctx,add,emit,cards}=town();
  const worker=add(1,{inside:true,at:'bakery'}),coworker=add(1,{at:'home'});
  ctx.staffing={present:()=>[worker,coworker]};
  emit('econ:wagesShort',{npc:worker.id,paid:10,due:12,payer:'bakery'});
  emit('econ:restock',{placeId:'bakery',items:{bread:1},short:['milk']});
  emit('econ:backpay',{npc:worker.id,amount:2,remaining:0,payer:'bakery'});
  emit('lives:promoted',{npc:worker.id,placeId:'bakery'});
  emit('lives:hired',{npc:coworker.id,sim:true});
  assert.deepEqual(cards(worker).map(x=>x.version).sort(),['backpay','promoted','shortDelivery','shortPay']);
  assert.ok(cards(worker).every(a=>a.private));assert.deepEqual(cards(coworker),[]);
  emit('econ:shortage',{placeId:'bakery'});
  assert.ok(cards(worker).some(a=>!a.private&&a.version==='shortage'));
});

test('a member of the public must reach the meeting and a friend can make it more personal',()=>{
  const {add,emit,cards}=town();
  const organiser=add(),friend=add(1,{at:'library',inside:true}),other=add(2,{at:'library',inside:true}),late=add();
  friend.rel.set(organiser.id,{aff:80});
  for(const n of [friend,other,late])emit('town:attended',{id:n.id,place:'library',version:'meeting',
    title:'Save the Library',organiser:organiser.id});
  assert.equal(cards(friend)[0].text,cards(other)[0].text);
  assert.notEqual(cards(friend)[0].reaction,cards(other)[0].reaction);
  assert.deepEqual(cards(late),[]);assert.deepEqual(cards(organiser),[]);
});
