import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Attachment } from '../src/town/attachment.js';
import { knownLoss,loyaltyOptions,tickLoyalty,tryLoyalty,sharedVenue } from '../src/town/attachment-loyalty.js';
import { disagreement,estranged } from '../src/town/estrangement.js';
import { Network } from '../src/phones/core.js';
import { patchPlan } from '../src/npc/schedule.js';
import { Livelihoods } from '../src/econ/livelihoods.js';
import { lostTime } from '../src/econ/loyalty.js';
import { createBonds } from '../src/generations/bonds.js';
import { ordinaryMemory } from '../src/minds/accounts.js';

function setup(v=village()){
  const {ctx,time,list,ledger}=v,[a,b]=list;
  const A=ctx.town.attachment=new Attachment(ctx);
  for(const n of list){
    Object.assign(n,{first:n.name,home:'house'+n.id,at:'park',inside:false,traits:['loyal'],
      needs:{energy:.9,hunger:.25,stress:.1},kin:{siblings:[]},plan:[{kind:'home',place:'home',s:0,e:24}]});
    n.life.today={};
  }
  for(const [n,p] of [[a,b],[b,a]])n.rel.set(p.id,{aff:64,fam:.8});
  const people={npc:ctx.npcs.get,show(){},name:x=>x,asleep:()=>false,atWork:()=>false,has:()=>true};
  const net=ctx.phones.network=new Network(ctx,people,()=>{});
  Object.assign(ctx.phones,{contacts:()=>list,has:()=>true,people});
  ctx.lives.divert=(id,q)=>{
    const n=ctx.npcs.get(id);
    n.plan=patchPlan(n.plan,q.from,q.until,q.kind,q.place,{act:q.reason});
    return true;
  };
  const G=ctx.generations={ctx,get:ctx.npcs.get,s:{people:{},bonds:{}},get day(){return ctx.time.day;}};
  G.bonds=createBonds(G);
  const ritual={id:'bond:Jo/Sam',nextDay:1,weekday:0,members:['Jo','Sam']};
  G.s.bonds['Jo/Sam']={id:'Jo/Sam',a:a.id,b:b.id,best:{},ritual};
  return {...v,a,b,A,net,G,ritual,time,ledger};
}
function row(v,day){
  v.time(day);v.a.needs.stress=.9;
  disagreement(v.ctx,v.a,v.b,'business');
  assert.equal(estranged(v.ctx,v.a,v.b),true);
  assert.equal(v.G.bonds.current(v.ritual.id),null);
  v.time(day+3);
  return v.A.get(v.a,v.b);
}
test('named expansion vote, calm disagreement, then strained school friends. No cash lost',()=>{
  const v=village(),p=v.fund(),stock=v.supply.item('cornershop','newspaper');
  v.work(p,3,2);v.work(p,0,3);v.work(p,0,4);
  for(const d of [5,6]){stock.stock=0;v.work(p,0,d,'operate');}
  const {ctx,a,b,ledger,A}=setup(v);
  for(const n of v.list){n.at='library';n.inside=true;}
  v.time(7);
  const before=ledger.balance(a.id),outside=ledger.balance('outside');
  a.needs.stress=.9;
  const act=(i,kind,yes)=>v.run(i,{kind,project:p.id,ticket:p.motion?.ticket,yes});
  assert.equal(act(0,'expand').status,'done');
  assert.equal(act(1,'vote',false).status,'done');
  assert.equal(estranged(ctx,a,b),true);
  assert.equal(A.list(v.list[2]).length,0);
  assert.equal(ledger.balance(a.id),before);
  assert.equal(act(2,'vote',true).status,'done');
  assert.equal(ledger.balance(a.id),before-36);
  assert.equal(ledger.balance('outside'),outside+36);
  assert.equal(ledger.audit().drift,0);
  const calm=setup();calm.time(7);
  disagreement(calm.ctx,calm.a,calm.b,'business');
  assert.equal(estranged(calm.ctx,calm.a,calm.b),false);
});
for(const [day,yes] of [[7,false],[18,true]])test('saved apology needs two actual reads, reply '+yes,()=>{
  const v=setup(),{a,b,ctx,A,net,G,ritual,time}=v;
  let r=row(v,day);
  const low=a.rel.get(b.id).aff;
  assert.equal(tryLoyalty(ctx,a,r,'reconcile').state,'started');
  assert.equal(tryLoyalty(ctx,a,r,'reconcile').state,'blocked');
  assert.equal(tryLoyalty(ctx,b,A.get(b,a),'reconcile').state,'blocked');
  time(day+3,10.5);net.tick();tickLoyalty(ctx,a,r);
  assert.equal(r.loyalty.letter.yes,yes);
  assert.equal(estranged(ctx,b,a),true);
  A.load(JSON.parse(JSON.stringify(A.serialize())));
  net.loadRequests(JSON.parse(JSON.stringify(net.saveRequests())));
  r=A.get(a,b);
  time(day+3,11);net.tick();tickLoyalty(ctx,a,r);
  assert.equal(estranged(ctx,b,a),!yes);
  assert.equal(estranged(ctx,a,b),!yes);
  assert.equal(a.rel.get(b.id).aff,low+(yes?3:0));
  assert.equal(!!G.bonds.current(ritual.id),yes);
  time(day+100);
  assert.deepEqual(loyaltyOptions(ctx,a,r),[]);
  assert.equal(net.requests.size,0);
});
test('a rift can outlast two years out of touch without a forced reconciliation',()=>{
  const v=setup(),{a,b,A,time,ctx,net,list}=v;
  row(v,18);
  const contacts=ctx.phones.contacts,low=a.rel.get(b.id).aff;
  ctx.phones.contacts=()=>[];
  for(let day=21;day<748;day++){
    time(day);A.observe(list);A.tick(a);
  }
  assert.equal(net.stats.texts,0);assert.equal(estranged(ctx,a,b),true);
  A.load(JSON.parse(JSON.stringify(A.serialize())));
  ctx.phones.contacts=contacts;
  a.age+=2;b.age+=2;a.needs.stress=.2;
  const r=A.get(a,b);
  for(let day=748;day<=1113;day++){
    time(day);net.tick();A.observe(list);A.tick(a);
    for(const h of [10.5,11]){
      time(day,h);net.tick();A.observe(list);
    }
  }
  assert.equal(net.stats.texts,2);
  assert.equal(r.decision.source,'local');assert.equal(r.decision.action,'reconcile');
  assert.ok(r.decision.t>=747*86400);
  assert.equal(a.rel.get(b.id).aff,low+(estranged(ctx,a,b)?0:3));
  assert.equal(net.requests.size,0);
});
test('an unread reply, privacy boundary or death prevents reopening contact',()=>{
  for(const why of ['expiry','privacy','death']){
    const v=setup(),{ctx,a,b,time,net}=v,r=row(v,18);
    tryLoyalty(ctx,a,r,'reconcile');
    time(21,10.5);net.tick();tickLoyalty(ctx,a,r);
    if(why==='death')b.life.dead=true;
    if(why==='privacy')r.noContactUntil=Infinity;
    time(21,why==='expiry'?21:11);net.tick();tickLoyalty(ctx,a,r);
    assert.equal(estranged(ctx,a,b),true);
    assert.equal(net.requests.size,0);
  }
});
test('bereavement uses personal places only, survives a save and requires a real stay',()=>{
  const {ctx,a,b,A,time}=setup();
  a.age=81;b.age=84;a.kin.partner=b.id;
  A.contact(a,b,{place:'park',kind:'chat'});
  b.life.dead=true;knownLoss(ctx,a,b,'partner');
  const r=A.get(a,b);assert.equal(r.phase,'grieving');
  a.at=a.home;time(3);a.plan[0].kind='work';
  assert.deepEqual(loyaltyOptions(ctx,a,r),[]);
  a.plan[0].kind='home';
  assert.equal(tryLoyalty(ctx,a,r,'remember').state,'started');
  time(3,10.25);tickLoyalty(ctx,a,r);
  assert.equal(r.loyalty.loss.visited,undefined);
  a.at='park';time(3,10.5);tickLoyalty(ctx,a,r);
  A.load(JSON.parse(JSON.stringify(A.serialize())));
  const saved=A.get(a,b);
  time(3,10.67);tickLoyalty(ctx,a,saved);
  assert.ok(saved.loyalty.loss.visited);
  assert.equal(saved.phase,'grieving');
  assert.deepEqual(loyaltyOptions(ctx,a,saved),[]);
  assert.match(saved.reason,/Mill Pond Park/);
  assert.equal(A.contact(a,b,{kind:'chat'}),undefined);
});
test('no fabricated place when a partner dies, and an interrupted walk earns no memory',()=>{
  for(const place of [undefined,'houseSam','park']){
    const {ctx,a,b,A,time}=setup();
    a.kin.partner=b.id;
    if(place)A.contact(a,b,{place,kind:'chat'});
    b.life.dead=true;knownLoss(ctx,a,b,'partner');time(4);
    const r=A.get(a,b);
    if(place==='park'){
      assert.equal(tryLoyalty(ctx,a,r,'remember').state,'started');
      a.life.hospital=true;time(4,10.5);tickLoyalty(ctx,a,r);
    }
    assert.deepEqual(loyaltyOptions(ctx,a,r),[]);
    assert.equal(r.loyalty.loss.visited,undefined);
  }
});
test('normal attachment decisions over 90 days can prompt a single private memorial visit',()=>{
  const {ctx,a,b,A,time}=setup();
  a.age=79;b.age=82;a.kin.partner=b.id;
  for(let day=1;day<=6;day++){
    time(day);A.contact(a,b,{kind:'chat',place:'park',quality:2});
  }
  const r=A.get(a,b);assert.equal(r.pattern.interval,1);
  b.life.dead=true;knownLoss(ctx,a,b,'partner');
  const memories=[];
  ctx.minds.add=(id,m)=>memories.push(m);
  for(let day=7;day<=96;day++){
    a.at=a.home;
    a.plan=[{kind:'home',s:0,e:24,place:a.home}];
    for(let slot=0;slot<16;slot++){
      time(day,10+slot/6);
      const route=a.plan.find(b=>b.act==='remembering'&&b.s+.25<=ctx.time.hour&&b.e>ctx.time.hour);
      if(route)a.at=route.place;
      A.observe([a]);A.tick(a);
    }
  }
  assert.equal(r.decision?.action,'remember');
  assert.equal(r.phase,'grieving');
  assert.equal(r.history.filter(e=>e.kind==='remembered').length,1);
  assert.equal(memories.length,1);
  assert.equal(ordinaryMemory(memories[0]),false);
});
test('merely seeing a person once outdoors is not a shared place memory',()=>{
  const {ctx,a,b,A,time}=setup();
  a.kin.partner=b.id;
  A.contact(a,b,{kind:'regular',place:'park'});
  b.life.dead=true;knownLoss(ctx,a,b,'partner');time(5);
  assert.deepEqual(loyaltyOptions(ctx,a,A.get(a,b)),[]);
});
function cafe(){
  const v=setup(),{a,b,A,G,ctx,time}=v;
  a.kin.partner=b.id;
  a.age=77;b.age=80;
  Object.assign(G.s,{years:8,rate:28});
  ctx.world.interiors={cafe:{}};
  ctx.world.isIndoors=(x,z)=>x===1&&z===2?'cafe':null;
  ctx.econ.shops={cafe:{}};
  ctx.econ.isOpen=()=>true;
  for(const n of [a,b]){n.at='cafe';n.inside=true;n.position={x:1,z:2};}
  assert.equal(sharedVenue(ctx,a,b,'cafe'),true);
  for(let d=1;d<=4;d++){
    time(d);A.contact(a,b,{place:'cafe',kind:'chat',quality:2});
  }
  a.position.x=0;
  assert.equal(sharedVenue(ctx,a,b,'cafe'),false);
  b.life.dead=true;knownLoss(ctx,a,b,'partner');
  a.at=a.home;time(6);
  const r=A.get(a,b);
  assert.equal(r.loyalty.loss.place,'cafe');
  return {...v,r};
}
test('a remembered café needs opening hours, access and real indoor presence',()=>{
  const {a,ctx,time,r}=cafe();
  const choices=()=>loyaltyOptions(ctx,a,r);
  time(6,16.5);assert.deepEqual(choices(),[]);
  time(7);ctx.econ.isOpen=()=>false;assert.deepEqual(choices(),[]);
  ctx.econ.isOpen=()=>true;ctx.npcs.fireClosed=()=>true;
  assert.deepEqual(choices(),[]);
  ctx.npcs.fireClosed=()=>false;delete ctx.world.interiors.cafe;
  assert.deepEqual(choices(),[]);
  ctx.world.interiors.cafe={};
  assert.equal(tryLoyalty(ctx,a,r,'remember').state,'started');
  a.at='cafe';a.inside=true;
  for(const h of [10.2,10.37]){time(7,h);tickLoyalty(ctx,a,r);}
  assert.equal(r.loyalty.loss.visits,0);
  a.position.x=1;
  time(7,10.5);tickLoyalty(ctx,a,r);
  ctx.econ.isOpen=()=>false;
  time(7,10.67);tickLoyalty(ctx,a,r);
  assert.equal(r.loyalty.loss.walk,undefined);
  assert.equal(r.loyalty.loss.visits,0);
});
test('a café can become a quiet anniversary tradition without an annual mood penalty',()=>{
  const {ctx,a,G,r,time,ledger}=cafe(),loss=r.loyalty.loss,notes=[];
  ctx.minds.add=(id,m)=>notes.push(m);
  const visit=d=>{
    a.plan=[{kind:'home',s:0,e:24,place:a.home}];a.at=a.home;
    time(d);
    assert.equal(tryLoyalty(ctx,a,r,'remember').state,'started');
    a.at='cafe';a.position.x=1;
    time(d,10.33);tickLoyalty(ctx,a,r);
    time(d,10.5);tickLoyalty(ctx,a,r);
    assert.deepEqual(loyaltyOptions(ctx,a,r),[]);
  };
  visit(6);
  G.s.years=8.5;time(18);assert.deepEqual(loyaltyOptions(ctx,a,r),[]);
  G.s.years=9;visit(32);
  G.s.rate=365;G.s.years=10;visit(397);
  assert.equal(loss.visits,3);assert.equal(loss.lastYear,2);
  assert.match(notes[2].text,/Kettle & Crumb/);
  assert.deepEqual(notes.map(m=>m.valence),[-.15,0,0]);
  assert.equal(r.phase,'grieving');
  assert.equal(ledger.audit().drift,0);
});
test('a real shift change competes with a recurring afternoon and money pressure',()=>{
  const {ctx,a,b,A,ledger,list,time}=setup();
  a.jobKey='barista';a.rotaOff=0;
  const E={ctx,ledger,clock:ctx.time,npcList:()=>[a],households:{of:()=>({arrears:0})},
    payroll:{owed:new Map(),rate:k=>k==='barista'?11.5:12}};
  const work=new Livelihoods({E,staff:()=>list});
  for(let d=1;d<=13;d++){
    time(d,17);A.contact(a,b,{place:'park',kind:'chat',quality:3});
  }
  assert.equal(lostTime(E,a,'bakeshop',12),undefined);
  const clash=lostTime(E,a,'barstaff',12);
  assert.equal(clash.hour,17);
  assert.equal(work.applicant('pub'),null);
  assert.equal(A.get(a,b).jobChoice.applied,false);
  E.payroll.owed.set(a.id,60);
  assert.ok(lostTime(E,a,'barstaff',12).weight<clash.weight);
  assert.equal(work.applicant('pub')?.[1],'barstaff');
  assert.equal(ledger.audit().drift,0);
});
