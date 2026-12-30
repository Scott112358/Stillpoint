import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bus} from '../src/core/events.js';
import {makeU} from '../src/town/util.js';
import {Council} from '../src/town/council.js';
import {Policy} from '../src/town/policy.js';
import {Election} from '../src/town/election.js';
import {interest,scoreVote} from '../src/town/election-vote.js';
import {politicalFact} from '../src/town/campaigns.js';

function village(){
  const messages=[],memories=[];
  const people=Array.from({length:16},(_,i)=>({id:'x'+i,name:'Resident '+i,age:34,traits:[],life:{},facts:{}}));
  const ctx={time:{},bus:new bus.constructor(),
    minds:{add:(id,m)=>memories.push({id,...m})},
    npcs:{list:people,get:id=>people.find(n=>n.id===id)},econ:{civic:n=>n.facts}};
  const date=(day,hour=12)=>Object.assign(ctx.time,{day,hour,worldSeconds:(day-1)*86400+hour*3600});
  date(1);
  const T={U:makeU(ctx),R:()=>.35,projects:{hist:[]},chat:{ids:people.map(n=>n.id),later:(...a)=>messages.push(a)}};
  T.policy=new Policy(T);T.election=new Election(T);T.council=new Council(T);
  const m=T.election.mayorRec={npcId:'x15',name:'Mayor',since:1,term:1,applied:[],platform:[]};
  const ai=fn=>{
    ctx.life={jev:{available:true}};
    ctx.npcs.choose=async(id,k,q)=>({key:fn(id,k,q),src:'jev'});
  };
  return {C:T.council,P:T.policy,E:T.election,T,ctx,m,date,people,messages,memories,ai};
}

test('rental property, pub management and a low-paid household give distinct priorities',()=>{
  const {T,C,people:[owner,tenant,pub],ctx,date}=village();
  owner.facts={properties:1,days:50};
  tenant.facts={properties:0,days:1,behind:30,rent:24,rentRise:1,basePay:11.5,gap:7};
  pub.jobKey='landlord';pub.facts={shop:'pub'};
  const score=n=>interest(T.U,n,'tax:levy');
  assert.ok(score(owner)<0);assert.ok(score(tenant)>0);assert.equal(score(pub),0);
  const c=[{npcId:'x4',platform:['rent:cap']},{npcId:'x5',platform:['tax:cut']}];
  T.election.start();
  assert.equal(scoreVote(T.U,T.election,tenant.id,c,()=>.5),0);
  assert.equal(scoreVote(T.U,T.election,owner.id,c,()=>.5),1);
  const prior=interest(T.U,tenant,'pay:floor');
  ctx.bus.emit('econ:trade',{ids:[tenant.id],kind:'refusal'});
  assert.ok(interest(T.U,tenant,'pay:floor')>prior);
  assert.match(politicalFact(T,tenant),/pay request/);
  date(60);
  assert.equal(interest(T.U,tenant,'pay:floor'),prior);
  assert.equal(C.priorities.profile(tenant).memories.length,0);
});
test('a standing decision can become a real nomination, a refusal cannot become a fallback candidate',async()=>{
  const {E,ai,people:[a,b],T}=village();
  a.facts={days:1,basePay:11.5,gap:8};b.facts={properties:1};
  ai((id,k,q)=>id===a.id&&q.options['pay:floor']?'pay:floor':'pass');
  E.start();E._open(E.cur);await Promise.resolve();await Promise.resolve();
  const me=E.current().candidates.find(c=>c.npcId===a.id);
  assert.equal(me.platform[0],'pay:floor');assert.match(me.reason,/starts below/);
  assert.equal(me.via,'experience');assert.equal(E.declareCandidate(b.id),false);
  E._nomClose(E.cur);
  assert.ok(!E.cur.candidates.some(k=>k.npcId===b.id));
  assert.ok(T.chat.ids.includes(a.id));
});
test('a challenge can recruit residents and change policy once without the mayor reapplying it',async()=>{
  const {C,E,P,m,people,ai,date,memories}=village();
  m.platform=['tax:levy'];m.applied=['tax:levy'];P.set('tax','levy',m.npcId);
  for(const n of people.slice(0,5))n.facts={properties:1};
  ai((id,k)=>({challenge:'open',petition:'sign',review:'repeal'})[k]);
  C.tick();await Promise.resolve();C.tick();await Promise.resolve();
  const r=C.state.review;assert.ok(r&&r.signers.length>=4);
  assert.equal(C.sign(r.who),false);assert.ok(C.sign());assert.ok(!C.sign());
  const copy=JSON.parse(JSON.stringify(C.state));C.load(copy);
  date(4);C.tick();await Promise.resolve();
  const v=C.state.review;
  assert.equal(v.stage,'vote');assert.equal(v.panel.length,7);
  assert.ok(v.panel.every(id=>!v.signers.includes(id)&&id!==m.npcId));
  assert.equal(P.get('tax'),'levy');
  date(5);C.tick();C.tick();
  assert.equal(P.get('tax'),'normal');
  assert.deepEqual(m.applied,[]);assert.deepEqual(m.reversed,['tax:levy']);
  E.applyPlatform({winner:m.npcId},3);assert.equal(P.get('tax'),'normal');
  assert.ok(memories.some(x=>x.text.includes('7 to reverse')));
  assert.equal(C.state.review,null);
});
test('too few signatures, changed policies and stale responses cannot trigger repeals',async()=>{
  const {C,P,date,ctx,people,ai}=village();
  P.set('library','extended');assert.ok(C.open('library:extended'));
  date(4);C.tick();assert.equal(C.state.review,null);assert.equal(P.get('library'),'extended');
  date(12);assert.ok(C.open('library:extended'));
  P.set('library','reduced');C.tick();assert.equal(C.state.review,null);
  let resolve;ai(()=>null);
  ctx.npcs.choose=()=>new Promise(r=>resolve=r);
  let applied=false;
  C.choose(people[0],'test','?',{keep:'Keep'},'keep',{},()=>applied=true);
  C.load();resolve({key:'keep'});await Promise.resolve();
  assert.equal(applied,false);assert.equal(P.get('library'),'reduced');
});
test('a poll with no valid votes cannot give a candidate power or change policy',()=>{
  const {T,E,P,m,messages}=village();
  T.attend={present:()=>[]};
  E.start();const c=E.cur;
  c.phase='polling';c.candidates.push({npcId:'player',platform:['pay:floor']});
  E._pollClose(c);E._applyOne(c);E._applyRest(c);
  assert.equal(c.winner,null);assert.equal(c.turnout,0);
  assert.equal(E.mayorRec,m);assert.equal(P.get('pay'),'normal');
  assert.match(messages.at(-1)[1],/No eligible candidate/);
});

test('the mayor is judged on actual effects and those effects are scoped to a term',()=>{
  const {E,m,C,people:[n],ctx}=village();
  const impact=amount=>ctx.bus.emit('econ:impact',{ids:[n.id],pid:'pay:floor',amount});
  const before=E.judge(n.id);impact(4.21);impact(1.79);
  assert.ok(E.judge(n.id)>before);
  assert.equal(C.priorities.record(n)[0].value,6);
  m.since++;assert.deepEqual(C.priorities.record(n),[]);
});
