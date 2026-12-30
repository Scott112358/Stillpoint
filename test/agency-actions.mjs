import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { Ledger } from '../src/econ/ledger.js';
import { Supply } from '../src/econ/supply.js';
import { SHOPS } from '../src/econ/catalog.js';
import { Network } from '../src/phones/core.js';
import { init as trade } from '../src/npc/trade.js';
import { Hall } from '../src/town/hall.js';
import { Agency } from '../src/town/agency.js';
import { makeU } from '../src/town/util.js';
import { actionOptions, checkStep, runAction, isAvailable } from '../src/town/agency-actions.js';

function village(){
  const list = ['Jo','Al','Clerk'].map(id=>({id,name:id,age:30,at:'cafe',position:{x:0,z:0},
    inside:true,settled:true,role:'townsfolk',plan:[],pocket:[],life:{health:1},rel:new Map()}));
  const [a,b,c] = list, memory=[];
  a.jobKey='jobless'; b.jobKey='cafeowner'; c.jobKey='clerk'; c.at='townhall';
  const ctx={layout,bus:new EventEmitter(),time:{hour:10,day:1,worldSeconds:36000},
    npcs:{list,get:id=>list.find(p=>p.id===id)},minds:{add:(id,m)=>memory.push([id,m.text])},
    lives:{staff:p=>p==='townhall'?[c]:[b],changeTrade:(n,job)=>n.jobKey=job,
      divert:(id,o)=>{a.plan.push({kind:o.kind,s:o.from,e:o.until,act:o.reason,place:o.place});return true;}}};
  const L=new Ledger(ctx), S=new Supply({ctx});
  for(const p of list)L.open(p.id,'npc',p.name,50);
  for(const p of Object.keys(SHOPS))L.open(p,'business',p,800);
  L.seal(40);
  ctx.econ={shops:SHOPS,account:id=>({balance:L.balance(id)}),pay:L.pay.bind(L),
    price:S.price.bind(S),stock:S.stockOf.bind(S),isOpen:p=>S.isOpen(p,ctx.time.hour,0),
    buy:(id,p,item,q)=>{
      const price=S.price(p,item);
      if (!L.pay(id,p,price,'sale')) return {ok:false};
      S.take(p,item,q,id); return {ok:true,price,qty:q};
    },business:p=>p==='cafe'?{owner:b.name}:null,hiring:()=>true,payRate:()=>11.5};
  ctx.trade=trade(ctx);
  const P={has:id=>!!ctx.npcs.get(id),show(){},name:id=>id,npc:ctx.npcs.get,asleep:()=>false,atWork:()=>false};
  const net=new Network(ctx,P,()=>{});
  ctx.phones={has:P.has,contacts:()=>[b],text:net.text.bind(net),call:async()=>({answered:true})};
  const U=makeU(ctx), society={ctx,U,state:{},isClosed:()=>false,T:{gatherings:{free:()=>true}}};
  const hall=society.hall=new Hall(society);
  hall.reset();
  ctx.town={society};
  return {ctx,a,b,L,S,net,hall,memory,check:s=>checkStep(ctx,a,s),run:s=>runAction(ctx,a,s,{})};
}

test('sanitises model fields and rejects unknown targets, unsafe amounts and restricted goods',()=>{
  const {check,a,b,ctx}=village();
  assert.deepEqual(check({kind:'travel',place:'park',until:1,owner:'Al'}),{kind:'travel',place:'park'});
  for(const step of [{kind:'travel',place:'home'},{kind:'buy',place:'__proto__',item:'water'},
      {kind:'buy',place:'cafe',item:'keys'},{kind:'give',person:'Jo',item:'apple'},
      {kind:'give',person:'Al',item:'pk_Al'},{kind:'text',person:'Clerk',text:'Hi'},
      {kind:'talk',person:'Al',text:'<img>'},{kind:'apply',place:'cafe',person:'Al',rate:99}])
    assert.equal(check(step),null);
  for(const amount of [0,-2,.101,'1',Infinity,NaN,500])
    assert.equal(check({kind:'sell',person:'Al',item:'apple',amount}),null);
  b.age=15;
  assert.equal(check({kind:'give',person:b.id,item:'apple'}),null);
  a.age=16;
  assert.equal(check({kind:'buy',place:'cafe',item:'water'}),null);
  assert.ok(check({kind:'talk',person:b.id,text:'Hi'}));
  assert.equal(actionOptions(ctx,a).jobs.length,0);
});

test('journeys use the timetable, require actual arrival, and never erase a commitment',()=>{
  const {ctx,a,check,run}=village();
  const step=check({kind:'travel',place:'bakery'});
  a.plan=[{kind:'work',s:10.2,e:11}];
  assert.equal(run(step).status,'failed');
  assert.equal(a.plan.length,1);
  a.plan=[];
  assert.equal(run(step).status,'wait');
  assert.equal(a.at,'cafe');
  assert.equal(run(structuredClone(step)).status,'wait');
  assert.equal(a.plan.length,1);
  a.at='bakery'; a.inside=false;
  assert.equal(run(step).status,'wait');
  a.inside=true;
  assert.equal(run(step).status,'done');
  a.at='park'; a.plan=[];
  assert.equal(run(step).status,'failed');
  ctx.justice={isHeld:()=>true};
  assert.equal(isAvailable(ctx,a),false);
});

test('purchase, bargaining and reloaded pockets conserve units and pence',()=>{
  const {a,b,ctx,L,S,check,run}=village();
  const buy=check({kind:'buy',place:'cafe',item:'water'});
  assert.ok(actionOptions(ctx,a).purchases.some(x=>x.place==='cafe'&&x.item==='water'));
  const stock=S.stockOf('cafe','water');
  assert.equal(run(buy).status,'done');
  assert.equal(S.stockOf('cafe','water'),stock-1);
  const sale=check({kind:'sell',person:b.id,item:'water',amount:2,min:.5});
  b.position.x=5;
  assert.equal(run(sale).status,'failed');
  b.position.x=0;
  assert.equal(run({...sale,min:1.9}).status,'failed');
  assert.equal(L.balance(b.id),50);
  assert.match(run(sale).text,/bargaining/);
  assert.equal(run(sale).status,'failed');
  assert.equal(L.bal(a.id)+L.bal(b.id)+L.bal('cafe'),90000);
  assert.ok(L.balance(b.id)<50 && L.balance(b.id)>48);
  ctx.trade.load(JSON.parse(JSON.stringify(ctx.trade.serialize())));
  assert.equal(a.pocket.length,0);
  assert.equal(b.pocket.length,1);
  assert.equal(b.pocket[0].owner,b.id);
  assert.equal(runAction(ctx,b,{kind:'give',person:a.id,item:'water'}).status,'done');
  assert.equal(a.pocket[0].owner,a.id);
  assert.equal(b.pocket.length,0);
});

test('stale price, depleted stock, wrong owner, refusal or missing funds cannot transfer goods',()=>{
  const {a,b,L,S,run,check}=village();
  const step=check({kind:'buy',place:'cafe',item:'water'}), line=S.item('cafe','water');
  line.price=2;
  assert.equal(run(step).status,'failed');
  line.price=step.amount; line.stock=0;
  assert.equal(run(step).status,'failed');
  line.stock=3; a.inside=false;
  assert.equal(run(step).status,'failed');
  a.inside=true; L.pay(a.id,b.id,50,'fixture');
  assert.equal(run(step).status,'failed');
  assert.equal(a.pocket.length,0);
  a.pocket.push({id:'water',owner:b.id});
  const gift=check({kind:'give',person:b.id,item:'water'});
  assert.equal(run(gift).status,'failed');
  a.pocket[0].owner=a.id; b.rel.set(a.id,{aff:-10});
  assert.equal(run(gift).status,'failed');
  assert.equal(b.pocket.length,0);
});

test('texts only become memories on a confirmed read and an interrupted save does not resend',async()=>{
  const {ctx,check,run,net,memory}=village();
  const s=check({kind:'text',person:'Al',text:'Would you like to meet?'});
  assert.equal(run(s).status,'wait');
  assert.equal(run(structuredClone(s)).status,'failed');
  assert.equal(run(s).status,'wait');
  assert.equal(net.stats.texts,1);
  assert.equal(memory.length,0);
  ctx.time.worldSeconds+=1200;
  net.tick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(run(s).status,'done');
  assert.deepEqual(memory,[['Al','Jo texted me “Would you like to meet?”.']]);
});

test('a synchronous time jump can use the actual delivery record without resending or guessing',()=>{
  const {ctx,check,run,net,memory}=village();
  ctx.phones.network=net;
  const s=check({kind:'text',person:'Al',text:'Did you find the key?'});
  assert.equal(run(s).status,'wait');
  ctx.time.worldSeconds+=1200;
  net.tick();
  ctx.time.worldSeconds+=8100;
  assert.equal(run(s).status,'done');
  assert.equal(memory.length,1);
  assert.equal(run(structuredClone({...s,receipt:null})).status,'failed');
  assert.equal(net.stats.texts,1);
});

test('hall books through the clerk, guests retain their own choice and reload cannot duplicate it',async()=>{
  const {hall,run,check}=village();
  const step=check({kind:'book',title:'Seaside sketching',day:2,start:15,guests:['Al']});
  assert.equal(run(step).status,'wait');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(run(structuredClone(step)).status,'done');
  assert.equal(hall.calendar().length,1);
  assert.equal(hall.calendar()[0].guests[1].reply,'sent');
  assert.equal(check(step),null);
});

test('paid employment requires both parties, viable payroll and current terms',()=>{
  const {a,b,ctx,check,run}=village();
  const proposal=check({kind:'apply',place:'cafe',person:'Al'});
  assert.equal(proposal.rate,11.5);
  b.rel.set(a.id,{aff:-8});
  assert.equal(run(proposal).status,'failed');
  b.rel.clear();
  ctx.econ.hiring=()=>false;
  assert.equal(run(proposal).status,'failed');
  ctx.econ.hiring=()=>true;
  assert.equal(a.jobKey,'jobless');
  b.goalBlock={kind:'work',place:'cafe'}; b.plan=[{...b.goalBlock,s:9,e:17}];
  assert.equal(run(proposal).status,'done');
  assert.equal(a.jobKey,'barista');
  assert.equal(run(proposal).status,'failed');
});

test('school collection, an empty counter and a held clock block changes',()=>{
  const {a,ctx,run,check,L}=village();
  const step=check({kind:'buy',place:'cafe',item:'coffee'});
  a.plan=[{kind:'errand',act:'collect',s:10.2,e:10.8}];
  assert.equal(run(check({kind:'travel',place:'park'})).status,'failed');
  assert.equal(a.plan.length,1);
  ctx.staffing={isDesk:()=>true,present:()=>[]};
  assert.equal(run(step).status,'failed');
  ctx.staffing.present=()=>[ctx.npcs.get('Al')];
  ctx.time.hold=true;
  assert.equal(run(step).status,'wait');
  assert.equal(L.balance(a.id),50);
  assert.equal(a.pocket.length,0);
});

test('only the owner can hire and the job seeker can turn them down',()=>{
  const {a,b,ctx}=village();
  const hire=checkStep(ctx,b,{kind:'hire',person:a.id,place:'cafe'});
  assert.equal(hire.job,'barista');
  assert.equal(checkStep(ctx,ctx.npcs.get('Clerk'),hire),null);
  a.rel.set(b.id,{aff:-6});
  assert.equal(runAction(ctx,b,hire).status,'failed');
  a.rel.clear();
  ctx.econ.payRate=()=>12;
  assert.equal(runAction(ctx,b,hire).status,'failed');
  assert.equal(a.jobKey,'jobless');
  ctx.econ.payRate=()=>11.5;
  assert.equal(runAction(ctx,b,hire).status,'done');
  assert.equal(a.jobKey,'barista');
});

test('a face to face remark records only the speaker’s words when both are free',()=>{
  const {a,b,run,check,memory}=village();
  const talk=check({kind:'talk',person:b.id,text:'Want to help?',reply:'I agree.'});
  b.talkingToPlayer=true;
  assert.equal(run(talk).status,'failed');
  assert.deepEqual(memory,[]);
  b.talkingToPlayer=false;
  assert.equal(run(talk).status,'done');
  assert.deepEqual(memory,[[b.id,a.name+' said “Want to help?”.']]);
});

test('an order from a seat cannot charge the resident before reaching the staffed till',()=>{
  const {ctx,a,L,S,check,run}=village();
  const buy=check({kind:'buy',place:'cafe',item:'water'});
  const stock=S.stockOf('cafe','water');
  ctx.world={interiors:{cafe:{till:{x:8,z:0}}},isIndoors:()=>a.at};
  a.goal={kind:'spot',place:a.at};
  assert.equal(run(buy).status,'wait');
  assert.equal(L.balance(a.id),50);
  assert.equal(S.stockOf('cafe','water'),stock);
  a.position.x=7;
  a.goal.kind='checkout';a.settled=false;
  assert.equal(run(buy).status,'wait');
  a.settled=true;
  ctx.world.isIndoors=()=>null;
  assert.equal(run(buy).status,'failed');
  assert.equal(a.pocket.length,0);
  ctx.world.isIndoors=()=>a.at;
  assert.equal(run(buy).status,'done');
  assert.equal(S.stockOf('cafe','water'),stock-1);
  assert.equal(a.pocket.length,1);
  assert.equal(L.bal(a.id)+L.bal('cafe'),85000);
  assert.equal(L.audit().drift,0);
});

test('an overdue or diverted ride cannot credit an arrival or spend a penny on a later visit',()=>{
  for(const interrupt of ['timeout','divert']){
    const {ctx,a,L,S,check}=village();
    const A=ctx.town.agency=new Agency(ctx),r=A.person(a.id);
    const stock=S.stockOf('bakery','scone'),before=L.bal('bakery');
    const steps=[check({kind:'travel',place:'bakery'}),check({kind:'buy',place:'bakery',item:'scone'})];
    A.propose(a,r,{goal:'Take a scone home',steps},'local');
    A.act(a,r);
    a.goalBlock=a.plan[0];
    a.onBus=true;
    ctx.time.hour+=.25;ctx.time.worldSeconds+=900;
    A.act(a,r);
    assert.equal(r.plan.status,'active');
    if(interrupt==='timeout'){ctx.time.hour+=1.1;ctx.time.worldSeconds+=3960;}
    else a.plan=[];
    Object.assign(a,{onBus:false,at:'bakery',inside:true,settled:true});
    A.act(a,r);
    assert.equal(r.plan.status,'failed');
    assert.equal(r.plan.index,0);
    assert.equal(L.balance(a.id),50);assert.equal(L.bal('bakery'),before);
    assert.equal(S.stockOf('bakery','scone'),stock);
    assert.equal(L.audit().drift,0);assert.deepEqual(a.pocket,[]);
  }
});
