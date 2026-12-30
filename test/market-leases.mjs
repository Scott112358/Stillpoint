import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { CoveredMarket } from '../src/town/covered-market.js';
import { Shoppers } from '../src/econ/shoppers.js';
import { patchPlan } from '../src/npc/schedule.js';
import { Routine } from '../src/npc/routine.js';
import { Possessions } from '../src/town/possessions.js';
import { during, begin } from '../src/lives/ambitions-sess.js';

const yes=r=>assert.ok(r.ok,r.msg);
const no=r=>assert.equal(r.ok,false,r.msg);
test('a clothes errand cannot replace the scheduled tenant shift after work',()=>{
  const {M,a,ctx,apply,time}=hall();
  yes(apply());yes(M.accept(a,4));
  const route=new Shoppers({ctx},()=>0);
  a.goalBlock={kind:'leisure'};
  a.plan=[{s:0,e:13,kind:'work'},{s:13,e:17,kind:'leisure'}];
  ctx.lives.divert=(id,o)=>{
    a.plan=patchPlan(a.plan,o.from,o.until,o.kind,o.place,{act:o.reason,tag:o.tag});
    return true;
  };
  time(1,13);assert.ok(route.free(a));
  assert.ok(M.plan(a,M.of(a),'counter',14.36,false,13));
  time(1,13.68);assert.equal(route.free(a),false);assert.equal(route.free(a,true),false);
  time(1,14.4);assert.ok(route.free(a));
  a.plan[1].tag='pitch/stand/4';time(1,13.68);assert.ok(route.free(a));
});
function hall(){
  const v=village(149),{ctx,list:[a,b],ledger}=v;
  const spots=[];
  for(let i=0;i<15;i++)spots.push({x:i*4,z:0,kind:'stand',tag:'customer'},{x:i*4,z:3,kind:'counter',tag:'stallholder'});
  ctx.world.interiors={market:{spots}};
  ctx.world.isIndoors=(x,z)=>z===99?'home':'market';
  Object.assign(ctx.econ,{account:id=>({kind:ledger.acc.get(id)?.kind,balance:ledger.balance(id)}),isOpen:()=>true});
  for(const n of v.list)Object.assign(n,{home:'home',at:'market',needs:{energy:.8,hunger:.2},plan:[{s:0,e:24,kind:'home'}]});
  const M=ctx.town.market=new CoveredMarket(ctx);
  const apply=(n=a,id=4,extra={})=>M.apply(n,id,{business:'woodwork',name:'Jo’s boatyard',...extra});
  const check=()=>{assert.equal(ledger.audit().grand,1192000);assert.equal(ledger.audit().drift,0);};
  return {...v,M,a,b,apply,check};
}
test('a trader prefers a longer gap and visitors wait for the real counter, without occupying another pitch',()=>{
  const {M,a,b,list,apply,check,time,ctx,ledger}=hall();
  ctx.town.possessions=new Possessions(ctx);
  yes(apply());yes(M.accept(a,4));
  const r=M.of(a);M.trade.report(r);
  r.trade.lots.push({id:'toyboat',qty:2,counter:false,maker:a.id,source:'Joinery'});
  a.plan=[{s:10,e:11,kind:'leisure'},{s:11,e:12,kind:'work'},{s:12,e:15,kind:'leisure'}];
  const x=M.spot(r).x;
  ctx.layout={...ctx.layout,placePos:()=>({x,z:0})};
  for(const n of list.slice(1)){
    ledger.pay(n.id,'outside',930,'fixture');n.position.x=x;n.life.hobbies=['gaming'];
  }
  ctx.lives.divert=(id,d)=>{
    const n=ctx.npcs.get(id);
    n.plan=patchPlan(n.plan,d.from,d.until,d.kind,d.place,{act:d.reason,tag:d.tag});
    return true;
  };
  const routine=new Routine({ctx});
  const first=routine.claimSpot(b,'market','seat','pitch/stand/4');
  assert.equal(first.x,x);
  assert.equal(routine.claimSpot(list[2],'market','seat','pitch/stand/4'),null);
  routine.releaseSpot(b);
  assert.equal(routine.claimSpot(list[2],'market','seat','pitch/stand/4').x,x);
  M.tick();
  assert.equal(M.visits[a.id].from,12);assert.equal(M.visits[a.id].until,15);
  assert.equal(M.visits[b.id],undefined);
  const booked=a.plan;
  a.plan=[{s:11,e:16,kind:'work',act:'covering'}];
  time(1,11+20/60);M.tick();assert.equal(M.visits[b.id],undefined);
  a.plan=booked;
  time(1,11.5);M.tick();
  assert.equal(M.visits[b.id].side,'stand');assert.equal(M.visits[list[2].id],undefined);
  time(1,11.75);M.tick();
  assert.equal(M.visits[b.id].done,undefined);assert.equal(r.trade.sales,0);assert.equal(r.trade.lots[0].counter,false);
  time(1,12.05);a.position={x,z:3};M.tick();
  assert.equal(M.visits[a.id].success,true);assert.equal(r.trade.lots[0].counter,true);
  time(1,14.9);M.tick();assert.equal(M.visits[list[2].id],undefined);
  check();
});
test('market pitches have fixed addresses, real room checks and protected permanent counters',()=>{
  const {M,a,apply}=hall();
  assert.deepEqual(['established','keepsake','lease','casual'].map(k=>M.list().filter(r=>r.type===k).length),[6,1,5,3]);
  for(const r of M.list().slice(0,15))assert.equal(M.spot(r).x,4*r.id);
  no(apply(a,0));no(apply(a,8));no(apply(a,14));no(apply(a,6,{business:'constructor'}));
  no(apply(a,6,{name:'<b>Bad</b>'}));no(apply(a,6,{close:20}));
  a.position.z=99;no(apply());a.position.z=0;a.age=17;no(apply());
});
test('competing offers do not reserve premises. One negotiation pays one real rent and a weekly renewal',()=>{
  const {M,apply,a,b,ledger,check,time}=hall();
  yes(apply());yes(apply(b));
  const before=ledger.balance('market');
  yes(M.negotiate(a,4,7));const fee=M.application(a).rate;
  assert.ok(fee>7&&fee<14);no(M.negotiate(a,4,9));yes(M.accept(a,4));no(M.accept(b,4));
  no(apply(a,6));assert.equal(M.application(b),null);
  assert.equal(ledger.balance('market'),before+fee);assert.equal(ledger.balance(a.id),1000-fee);
  const r=M.of(a);
  yes(M.configure(a,4,{name:'Seafarers',style:'plain',open:9,colour:'#dd0000'}));
  no(M.configure(b,4,{name:'Stolen'}));no(apply(b,6,{name:'Seafarers'}));
  M.trade.report(r);r.trade.revenue=10;
  M.load(M.serialize());time(8);M.renew();M.renew();
  assert.equal(M.of(a).rent,fee*2);check();
  ledger.pay(a.id,'outside',ledger.balance(a.id),'fixture');
  time(15);M.renew();assert.equal(M.of(a),undefined);assert.equal(ledger.balance(a.id),0);check();
});
test('Friday casual pitch returns at close, batches kept with the maker, no aliasing or duplicate books',()=>{
  const {M,apply,a,b,time,check}=hall();time(5);
  yes(apply(a,14));yes(M.accept(a,14));
  const r=M.of(a);M.trade.report(r);
  r.trade.lots=[{id:'toyboat',qty:2,counter:true,maker:a.id},{id:'used',copy:'bound',qty:1}];
  time(5,17);M.renew();assert.equal(M.of(a),undefined);
  time(6);yes(apply(b,14));yes(M.accept(b,14));
  assert.equal(M.trade.report(M.of(b)).home,0);
  yes(apply(a,6,{name:'New Boats'}));yes(M.accept(a,6));
  assert.equal(M.trade.report(M.of(a)).home,2);assert.equal(M.of(a).trade.lots.length,1);
  assert.equal(M.of(a).rent,r.rate+M.of(a).rate);check();
});
test('resident opens a named stall. Invalid typed results fall back. A delayed result cannot cross slots',async()=>{
  const {M,a,ctx}=hall();
  ctx.life={jev:{available:true,ask:async()=>({base:{choice:'forged'}})}};
  a.first='Chloe';a.life.hobbies=['baking'];
  assert.equal(M.openBusiness(a,M.get(4)),true);
  assert.equal(M.of(a).name,'Chloe’s Preserves');
  assert.equal((await M.suggest(a,'woodwork')).src,'local');
  let resolve;ctx.life.jev.ask=()=>new Promise(r=>{resolve=r;});
  const late=M.suggest(a,'woodwork');M.load(M.serialize());
  resolve({base:{choice:'toyboat'},motif:{choice:'pier'},style:{choice:'pair'}});
  no(await late);assert.equal(M.of(a).variant,null);
});
test('no imaginary day-trippers, protected appointments, or arrival payments for an old stall ambition',()=>{
  const {M,a,ctx,ledger,check}=hall();const v=ledger.balance(a.id);
  const mock={S:{ctx,list:[a],ff:true},E:ctx.econ,rng:()=>0,talk:{say(){}}};
  const A={id:'stall',habit:true,data:{stock:9}},s={k:'stall'};
  begin(mock,a,A,s);during(mock,a,A,s);
  assert.equal(ledger.balance(a.id),v);assert.equal(A.data.stock,9);
  ctx.lives.divert=()=>true;a.plan[0].kind='work';
  assert.equal(M.plan(a,M.get(4),'stand',11),false);
  a.plan[0].kind='home';a.life.acts=[{s:9,e:11}];
  assert.equal(M.plan(a,M.get(4),'stand',11),false);
  a.life.acts=[];assert.ok(M.plan(a,M.get(4),'stand',11));check();
});
