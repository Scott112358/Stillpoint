import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Agency } from '../src/town/agency.js';
import { share } from '../src/town/joint-assets.js';
import { ties } from '../src/town/joint-family.js';
import { situation, promptFor, localIdea } from '../src/town/agency-ideas.js';

function press(){
  const v=village(),p=v.fund(),stock=v.supply.item('cornershop','newspaper');
  v.work(p,3,2);v.work(p,0,3);v.work(p,0,4);
  for(const d of [5,6]){stock.stock=0;v.work(p,0,d,'operate');}
  const act=(i,kind,params={})=>v.run(i,{kind,project:p.id,...params});
  const reload=()=>{v.board.load(JSON.parse(JSON.stringify(v.board.serialize())));return v.board.find(p.id);};
  const offer={person:'Sam',portion:'all',amount:140};
  return {...v,p,act,stock,reload,offer};
}
function audit(p,ledger){
  assert.equal(p.shares.reduce((a,s)=>a+s.pence,0),26200);
  assert.equal(p.shares.reduce((a,s)=>a+s.income,p.pastIncome||0),p.distributed);
  assert.equal(ledger.audit().drift,0);
}

test('a counter replaces the quote, never the shares, until the right person accepts',()=>{
  const {p,act,offer,reload,ledger,list,memories}=press(),paid=share(p,'Jo').income,jo=ledger.balance('Jo'),sam=ledger.balance('Sam');
  assert.ok(paid>0);
  const before=list[0].life.happy;
  assert.equal(act(0,'offerShare',offer).status,'done');
  const first=p.offer.ticket;
  assert.equal(act(0,'acceptShare',{ticket:first}).status,'failed');
  assert.equal(act(2,'acceptShare',{ticket:first}).status,'failed');
  assert.equal(act(1,'counter',{ticket:first,amount:115.54}).status,'done');
  assert.equal(act(1,'acceptShare',{ticket:first}).status,'failed');
  assert.equal(ledger.balance('Jo'),jo);
  const saved=reload(),ticket=saved.offer.ticket;
  assert.equal(act(0,'acceptShare',{ticket:first}).status,'failed');
  assert.equal(act(0,'acceptShare',{ticket}).status,'done');
  assert.equal(act(0,'acceptShare',{ticket}).status,'failed');
  assert.equal(ledger.balance('Sam'),Math.round((sam-115.54)*100)/100);
  assert.equal(ledger.balance('Jo'),Math.round((jo+115.54)*100)/100);
  assert.equal(saved.lead,'Sam');assert.equal(saved.pastIncome,paid);
  assert.ok(list[0].life.happy<before);
  assert.ok(memories.some(([id,m])=>id==='Jo'&&m.includes('I miss being part of')));
  assert.equal(share(saved,'Sam').pence,22000);
  audit(saved,ledger);
});

test('a fall in cash, a refusal, expiry and a death protect against stale transfers',()=>{
  const {p,act,offer,time,board,ledger}=press();
  assert.equal(act(0,'offerShare',{...offer,amount:0}).status,'failed');
  assert.equal(act(0,'offerShare',{...offer,person:'Tess'}).status,'failed');
  assert.equal(act(0,'offerShare',offer).status,'done');
  const t={ticket:p.offer.ticket};
  ledger.pay('Sam','outside',ledger.balance('Sam')-150);
  assert.equal(act(1,'acceptShare',t).status,'failed');
  assert.equal(act(1,'declineShare',t).status,'done');
  assert.equal(share(p,'Jo').pence,12000);
  time(10);act(0,'offerShare',offer);time(15);assert.ok(!p.offer);
  time(19);act(0,'offerShare',offer);
  const old={ticket:p.offer.ticket};
  board.inherit('Jo','Al');
  assert.ok(!p.offer);
  assert.equal(act(1,'acceptShare',old).status,'failed');
  audit(p,ledger);
});

test('one generation can hand on half to a new partner, then split the remainder between siblings',()=>{
  const {p,act,offer,list,board,ledger,work,stock}=press();
  list[0].kin={children:['Tess','Al']};list[3].age=17;
  const gift={...offer,portion:'half',person:'Tess',amount:0};
  assert.equal(act(0,'offerShare',gift).status,'failed');
  list[3].age=18;
  assert.equal(act(0,'offerShare',gift).status,'done');
  assert.ok(!share(p,'Tess'));
  assert.equal(act(3,'acceptShare',{ticket:p.offer.ticket}).status,'done');
  assert.equal(share(p,'Tess').pence,6000);assert.equal(share(p,'Tess').income,0);
  board.inherit('Jo','Sam');
  assert.equal(share(p,'Tess').pence,9000);assert.equal(share(p,'Al').pence,7200);
  assert.equal(share(p,'Sam').pence,10000);
  assert.equal(ties(p,'Tess').inherited,'Jo');
  stock.stock=0;work(p,3,10,'operate');
  assert.ok(share(p,'Tess').income>0);
  list[3].kin={children:['Sam']};board.inherit('Tess','Al');
  assert.equal(share(p,'Sam').pence,19000);
  assert.ok(p.history.some(e=>e.text.includes('inherited Tess')));
  audit(p,ledger);
});

test('an underage heir can receive dividends but cannot accept a deal, vote or work',()=>{
  const {p,act,list,board,ledger,work,stock}=press();
  list[0].kin={children:['Tess']};list[3].age=9;
  board.inherit('Jo','Sam');
  act(1,'expand');
  assert.equal(act(3,'vote',{ticket:p.motion.ticket,yes:true}).status,'failed');
  assert.equal(act(3,'operate').status,'failed');
  assert.equal(act(3,'enrol').status,'failed');
  assert.equal(act(3,'offerShare',{person:'Sam',portion:'all',amount:80}).status,'failed');
  const before=ledger.balance('Tess');
  stock.stock=0;work(p,1,7,'operate');
  assert.ok(ledger.balance('Tess')>before);
  audit(p,ledger);
});

test('a disagreement changes the relationship, and a majority can fund more capacity only once',()=>{
  const {p,act,ledger,list,ctx,work,stock}=press();
  const before=ledger.balance('Jo'),reserve=ledger.balance('outside'),trust=list[0].rel.get('Sam').aff;
  act(0,'expand');
  const ticket=p.motion.ticket;
  assert.equal(ledger.balance('Jo'),before);
  assert.equal(act(0,'vote',{ticket,yes:true}).status,'failed');
  assert.equal(act(1,'vote',{ticket,yes:false}).status,'done');
  assert.equal(list[0].rel.get('Sam').aff,trust-2);
  assert.equal(act(1,'vote',{ticket,yes:true}).status,'failed');
  assert.equal(act(2,'vote',{ticket,yes:true}).status,'done');
  assert.ok(p.upgrade);assert.equal(ledger.balance('Jo'),before-36);
  assert.equal(p.upgrade.capital,26200);
  assert.deepEqual(p.upgrade.votes.map(v=>v.weight),[12000,10000,4200]);
  assert.equal(ledger.balance('outside'),reserve+36);
  assert.equal(act(1,'expand').status,'failed');
  const sale=ctx.econ.localDelivery;let batch;
  ctx.econ.localDelivery=(...args)=>{batch=args.at(-1);return sale(...args);};
  stock.stock=0;work(p,2,8,'operate');assert.equal(batch,15);
  audit(p,ledger);
});

test('neither a failed funding check nor a silent partner can authorise spending',()=>{
  const {p,act,time,ledger}=press();
  act(0,'expand');time(12);
  assert.ok(!p.upgrade&&!p.motion);
  time(16);act(0,'expand');
  ledger.pay('Jo','outside',ledger.balance('Jo')-38);
  const reserve=ledger.balance('outside');
  act(2,'vote',{ticket:p.motion.ticket,yes:true});
  assert.ok(!p.upgrade&&!p.motion);
  assert.equal(ledger.balance('outside'),reserve);audit(p,ledger);
});

test('lessons take real time together, respect school and leave a lasting vocational preference',()=>{
  const {board,list,time,p,memories}=press();
  const parent=list[0],child={...list[3],id:'Kit',name:'Kit',rel:new Map()};
  child.persona={want:'to learn to print books'};
  list.push(child);
  parent.kin={children:[child.id]};child.kin={parents:[parent.id]};child.age=12;
  child.plan=[{s:8,e:14,kind:'school'}];
  const session=day=>{for(let k=0;k<=2;k++)time(day,10+k/6);};
  const before=ties(p,child.id)?.skill||0;
  for(let i=7;i<40;i++)session(i);
  assert.equal(ties(p,child.id)?.skill||0,before);
  child.plan=[];child.at='park';
  for(let i=40;i<65;i++)session(i);
  assert.equal(ties(p,child.id)?.skill||0,before);
  child.at='library';
  for(let i=65;i<160;i++)session(i);
  assert.equal(ties(p,child.id).teacher,'Jo');
  assert.equal(ties(p,child.id).skill,3);
  assert.ok(memories.some(([id,m])=>id==='Kit'&&m.includes('laying out type')));
  assert.equal(board.familyJob(child,['gardener','teacher']),'teacher');
  assert.equal(board.familyJob(child,['gardener']),undefined);
});

test('a student can choose to sell, pay tuition once and finish a course over three days',()=>{
  const {ctx,board,p,list,ledger,act,time}=press(),n=list[2];
  n.age=19;n.persona.want='to be the first in the family to go to university';
  ledger.pay(n.id,'outside',ledger.balance(n.id)-82);
  const A=ctx.town.agency=new Agency(ctx);A.joint=board;
  const r=A.person(n.id);
  const context=situation(ctx,n,r,A.groups,board);
  const sale=localIdea(ctx,n,r,context,A.groups,board).find(x=>x.steps[0].kind==='offerShare');
  assert.ok(sale.motive.includes('university'));
  assert.equal(act(2,'enrol').status,'failed');
  assert.equal(board.run(n,sale.steps[0],{source:'local'}).status,'done');
  const buyer=list.findIndex(c=>c.id===p.offer.buyer);
  assert.equal(act(buyer,'acceptShare',{ticket:p.offer.ticket}).status,'done');
  const before=ledger.balance('council');
  assert.equal(act(2,'enrol').status,'done');
  assert.equal(act(2,'enrol').status,'failed');
  assert.equal(ledger.balance('council'),before+75);
  let trained;
  ctx.econ.ventures={university:x=>{trained=x.id;}};
  const study=(day,h)=>{
    const s={kind:'practise',subject:'study'};
    for(let i=0;i<=2;i++){time(day,h+i/6);A.practise(n,r,s);}
  };
  study(7,10);study(7,11);study(8,10);
  assert.equal(board.courses[0].lessons,2);assert.equal(trained,undefined);
  study(9,10);assert.equal(trained,'Al');
  assert.equal(board.courses[0].finished,9);
  audit(p,ledger);
});

test('an incoming quote reaches the decision prompt and a model can counter through the normal queue',async()=>{
  const {ctx,p,board,list,offer,act}=press();
  const A=ctx.town.agency=new Agency(ctx);A.joint=board;
  act(0,'offerShare',offer);
  const n=list[1],facts=situation(ctx,n,A.person(n.id),A.groups,board).facts;
  const prompt=promptFor(facts);
  assert.ok(prompt.messages[0].content.length<6000&&prompt.system.length<12000);
  const q=JSON.parse(prompt.messages[0].content).shared.projects[0].business.offer;
  assert.ok(q.reply);assert.equal(q.amount,140);
  ctx.brain={online:true,ask:async()=>({json:{goal:'Negotiate',motive:'Stay solvent',obstacle:'Price',
    tomorrow:'Check the offer',steps:[{kind:'counter',project:p.id,ticket:q.ticket,amount:125}]}})};
  A.review(n,true);await Promise.resolve();A.settle();
  assert.equal(A.of(n.id).plan.source,'model');
  A.act(n,A.of(n.id));
  assert.equal(p.offer.amount,125);assert.equal(p.offer.reply,'Jo');
  assert.equal(p.history[0].source,'model');
});

test('siblings with equal inherited stakes can disagree, pursue different careers and remain co-owners',()=>{
  const {ctx,p,board,list,act,ledger,time}=press();
  const [parent]=list;
  parent.kin={children:['Kit','Bea']};
  for(const [id,want,savings] of [['Kit','to print stories',450],['Bea','to study at university',75]]){
    const n={...parent,name:id,id,kin:{parents:[parent.id]},rel:new Map(),age:20,persona:{want}};
    list.push(n);ledger.open(id,'npc',id,savings);
  }
  board.inherit(parent.id,'Sam');
  const A=ctx.town.agency=new Agency(ctx);A.joint=board;
  const idea=(i,kind)=>{
    const n=list[i],r=A.person(n.id),s=situation(ctx,n,r,A.groups,board);
    return localIdea(ctx,n,r,s,A.groups,board).find(x=>x.steps[0].kind===kind);
  };
  assert.equal(share(p,'Kit').pence,share(p,'Bea').pence);
  act(4,'expand');
  const objection=idea(5,'vote');
  assert.equal(objection.steps[0].yes,false);
  assert.equal(board.run(list[5],objection.steps[0],{source:'local'}).status,'done');
  assert.equal(act(1,'vote',{ticket:p.motion.ticket,yes:true}).status,'done');
  assert.ok(p.upgrade);
  time(10);
  assert.ok(idea(5,'offerShare').motive.includes('university'));
  assert.ok(!idea(4,'offerShare'));
  assert.equal(share(p,'Kit').pence,share(p,'Bea').pence);
  audit(p,ledger);
});

test('a legacy save restores real workshop experience once, with no new money or invented lessons',()=>{
  const {p,ledger,board,reload}=press();
  delete p.ties;
  const before=ledger.audit().grand;
  const saved=reload();
  assert.equal(ties(saved,'Jo').skill,1);
  assert.ok(ties(saved,'Jo').attachment>ties(saved,'Sam').attachment);
  assert.ok(!ties(saved,'Tess').teacher);
  assert.deepEqual(reload().ties,saved.ties);
  assert.equal(ledger.audit().grand,before);
  assert.ok(board.fact('Jo').includes('Helped with'));
  audit(saved,ledger);
});

test('a baby inherits an exact cut of an odd stake and pending proceeds remain in the estate',()=>{
  const {p,ctx,list,ledger,board,work,stock,time}=press();
  const pay=ctx.econ.pay;
  ctx.econ.pay=(f,t,...a)=>t==='Jo'?0:pay(f,t,...a);
  stock.stock=0;work(p,0,7,'operate');
  assert.ok(p.due.length);
  ctx.generations={s:{young:['baby','b','c','d','e','f','g'].map(id=>({first:id,id}))}};
  list[0].kin={children:ctx.generations.s.young.map(x=>x.id)};
  board.inherit('Jo','Sam');
  assert.equal(share(p,'baby').pence,1715);
  assert.equal(share(p,'g').pence,1714);
  assert.equal(p.due[0].id,'Sam');
  ctx.econ.pay=pay;time(8);
  assert.equal(p.due.length,0);
  stock.stock=0;work(p,1,9,'operate');
  assert.ok(ledger.balance('baby')>0);
  audit(p,ledger);
});
