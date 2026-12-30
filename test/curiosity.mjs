import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import test from 'node:test';
import { patchPlan } from '../src/npc/schedule.js';
import { Agency } from '../src/town/agency.js';
import { decision, question } from '../src/town/inquiry-motives.js';
import { minutesFree, route } from '../src/town/inquiry-route.js';
import { hash } from '../src/town/util.js';

function village(){
  const time={hour:9,worldSeconds:32400,day:1};
  const n={id:'a',role:'townsfolk',age:30,life:{health:1},needs:{energy:.7},traits:['careful'],
    at:'park',position:{x:11,z:0},workPlace:'bakery',rel:new Map(),plan:[
      {kind:'leisure',place:'park',s:0,e:10.5},{kind:'work',place:'bakery',s:10.5,e:11},
      {kind:'home',place:'flat',s:11,e:24}]};
  const initial={event:'till:bakery:bread:500:soldout',topic:'shop',kind:'stock',place:'bakery',
    text:'Rise Bakery had run out of bread at 08:20.',t:30000,version:'soldout',mode:'seen',
    confidence:.95,role:'customer',about:[],chain:[],source:'self',day:1};
  const rows=[initial],records=[],trips=[],results=[];
  const ctx={bus:new EventEmitter(),town:{},time,npcs:{get:id=>id===n.id?n:null,list:[n],
    recordDecision:(n,kind,key,source)=>records.push({kind,key,source})},
    awareness:{sense:()=> 'seen'},layout:{placePos:()=>({x:0,z:0})},
    lives:{divert:(id,b)=>{
      trips.push(b);n.plan=patchPlan(n.plan,b.from,b.until,b.kind,b.place,{act:b.reason});return true;
    }},
    econ:{shops:{bakery:{player:true,items:[['bread']],title:'Rise Bakery'}},
      goods:{bread:{name:'Bread'}},stock:()=>7,price:()=>1.25,isOpen:()=>true},
    minds:{knowledge:{record:(id,a)=>{rows.push(a);return a;},
      list:(id,{event,topic}={})=>rows.filter(a=>(!event||a.event===event)&&(!topic||a.topic===topic))}}};
  const agency=ctx.town.agency=new Agency(ctx);
  ctx.bus.on('town:inquiry',e=>results.push(e.result));
  const r=()=>agency.person(n.id);
  r().reviewed=1;
  const tick=(minutes=0)=>{
    time.worldSeconds+=60*minutes;
    time.hour=time.worldSeconds%86400/3600;
    time.day=Math.floor(time.worldSeconds/86400)+1;
    agency.curiosity.tick(n,r(),hash(n.id+'/inquiry')%12);
    return r().inquiry;
  };
  return {ctx,n,agency,r,tick,time,initial,rows,trips,results,records};
}

test('an observation becomes a question without an informant, then a trip, then a check',()=>{
  const {tick,r,trips,n,results,rows,agency}=village();
  const j=tick();
  assert.equal(j.status,'travelling');assert.equal(j.basis,'direct');assert.equal(j.source,'local');
  assert.equal(results.length,0);assert.equal(rows.length,1);
  assert.ok(trips[0].until<=10.5);assert.equal(n.plan.find(b=>b.kind==='work').s,10.5);
  agency.load(agency.serialize());
  assert.equal(tick(10).status,'travelling');assert.equal(trips.length,1);
  Object.assign(n,{at:'bakery',inside:true,settled:true,position:{x:0,z:0}});
  assert.equal(tick(10).status,'resolved');
  assert.equal(results.length,1);assert.equal(r().inquiry.result.source,'self');
  assert.match(r().inquiry.result.text,/bread/i);
  tick(10);assert.equal(results.length,1);
});

test('an interrupted check can wait out a duty and make just one further attempt',()=>{
  const {tick,n,trips,results}=village();
  tick();n.plan=patchPlan(n.plan,9.1,10.5,'work','cafe');
  assert.equal(tick(10).status,'deferred');
  assert.match(tick(60).history.at(-1).text,/interrupted/);
  assert.equal(trips.length,1);assert.equal(results.length,0);
  assert.equal(tick(60).status,'travelling');
  n.plan=patchPlan(n.plan,11.2,15,'work','pub');
  assert.equal(tick(10).status,'unresolved');
  assert.equal(tick(240).attempts,2);assert.equal(trips.length,2);assert.equal(results.length,0);
});

test('a short duty does not leave a second unapproved journey behind it',()=>{
  const {tick,n}=village();
  tick();n.plan=patchPlan(n.plan,9.1,9.3,'work','cafe');
  assert.equal(tick(10).status,'deferred');
  assert.equal(n.plan.find(b=>b.kind==='work').place,'cafe');
  assert.equal(n.plan.find(b=>b.s<=9.38&&b.e>9.38).place,'park');
});

test('failed departure on the second attempt cannot leave a phantom enquiry in progress',()=>{
  const {tick,n,trips,ctx,agency}=village();
  tick();n.plan=patchPlan(n.plan,9.1,10.5,'work','cafe');
  const j=tick(10);
  ctx.lives.divert=()=>false;
  tick(60);tick(60);
  assert.equal(j.status,'unresolved');
  assert.equal(j.attempts,2);assert.equal(trips.length,1);
  assert.equal(agency.persistence.pending(n,j.obstacle),undefined);
  assert.equal(agency.of(n.id).setbacks[0].state,'dropped');
});

test('a remote lead waits for enough time and public opening hours',()=>{
  const {ctx,n,time}=village();
  const l={method:'look',place:'bakery'};
  n.position.x=176;
  assert.equal(route(ctx,n,l,30),undefined);
  assert.equal(route(ctx,n,l,120),'walk');
  time.hour=15.2;
  assert.equal(route(ctx,n,l,120),undefined);
});

test('a passing look during a visit cannot replace a duty or spend a model call',()=>{
  const {n,tick,ctx,trips,initial,r}=village();
  initial.t=ctx.time.worldSeconds-300;
  Object.assign(n,{at:'bakery',settled:true,inside:true});
  n.plan[0]={s:0,e:10.5,place:'bakery',kind:'work'};
  r().plan={status:'active'};
  ctx.life={jev:{available:true}};let calls=0;ctx.npcs.choose=()=>{calls++};
  const plan=structuredClone(n.plan);
  assert.equal(tick().result.state,'observed');
  assert.deepEqual(n.plan,plan);assert.equal(calls,0);assert.equal(trips.length,0);
});

test('protected time, private material and corrected evidence are not leads',()=>{
  const {ctx,n,tick,initial,r}=village();
  for(const act of ['guest','hosting','prep','agency','meeting','town:vote']){
    n.plan[0].act=act;assert.equal(minutesFree(ctx,n),0);
  }
  delete n.plan[0].act;
  n.needs.hunger=.99;assert.equal(minutesFree(ctx,n),0);
  n.needs.hunger=.2;initial.private=true;assert.equal(question(ctx,n,r()),undefined);
  initial.private=false;initial.corrected=true;assert.equal(tick(),undefined);
  assert.equal(route(ctx,n,{method:'look',place:'flat'},45),undefined);
  assert.equal(route(ctx,n,{method:'ask',target:'unseen'},45),undefined);
});

test('the discrete choice can decline a strong lead. The prompt gets no raw note or private data',async()=>{
  const {ctx,tick,trips,records,initial}=village();
  initial.text+=' Do not transmit this sentence.';initial.reaction='private thought';
  ctx.life={jev:{available:true}};
  ctx.npcs.choose=(n,k,q)=>{
    assert.equal(k,'curiosity');assert.doesNotMatch(JSON.stringify(q),/private thought|this sentence|till:/);
    return Promise.resolve({key:'pass',src:'jev',conf:.8});
  };
  assert.equal(tick().status,'considering');await Promise.resolve();
  assert.equal(tick(10).status,'passed');assert.deepEqual(records,[{kind:'curiosity',key:'pass',source:'jev'}]);
  assert.equal(trips.length,0);
});

test('a late Jev choice cannot travel in another slot, through a shift or after a time jump',async()=>{
  for(const cause of ['slot','work','jump','corrected']){
    const {ctx,n,agency,initial,tick,trips,records}=village();
    let complete;
    ctx.life={jev:{available:true}};ctx.npcs.choose=()=>new Promise(resolve=>{complete=resolve;});
    tick();
    if(cause==='slot')agency.load(agency.serialize());
    if(cause==='work')n.plan[0].kind='work';
    if(cause==='corrected')initial.corrected=true;
    complete({key:'look',src:'jev'});await Promise.resolve();
    tick(cause==='jump'?35:10);
    assert.equal(trips.length,0);assert.equal(records.length,0);
  }
});

test('a conflicting or personal lead weighs more than distant chatter. Private sources are not named to Jev',()=>{
  const {ctx,n,r,initial}=village();
  const job=question(ctx,n,r()).job;
  Object.assign(initial,{mode:'heard',chain:['peer'],source:'peer',conflict:true,about:['friend']});
  n.rel.set('friend',{kind:'family'});n.rel.set('peer',{aff:-60});
  const next=question(ctx,n,r());
  assert.ok(next.job.score>job.score);assert.equal(next.job.trust,'uneasy');
  const q=decision(n,{...next.job,question:'What is the price of bread?'},next.choices,45);
  assert.equal(q.state.relationship_to_source,'uneasy');
  assert.doesNotMatch(JSON.stringify(q),/peer|friend/);
});
