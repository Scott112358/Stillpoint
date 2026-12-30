import test from 'node:test';
import assert from 'node:assert/strict';
import { budget, divide, equipment, wage } from '../src/town/joint-assets.js';
import { Agency } from '../src/town/agency.js';
import { village } from './joint-fixture.mjs';

test('former household provenance follows the object, without relying on a specific resident or industry',()=>{
  const {board,list,proposal}=village();
  const own=board.options(list[0]);
  assert.ok(own.lots.some(s=>s.family&&s.asset==='printing press'));
  assert.equal(board.check(list[1],{...proposal,person:null}),null);
  assert.equal(board.check(list[0],{...proposal,amount:999}),null);
  assert.equal(board.check(list[0],{...proposal,title:'<script>'}),null);
  assert.equal(board.check(list[0],{...proposal,lot:'__proto__'}),null);
  list[0].age=17;
  assert.equal(board.check(list[0],proposal),null);
});

test('an invitation is voluntary, quotes are binding and a withdrawn stake returns to the right wallet',async()=>{
  const {board,run,list,start,proposal,ledger,inbox}=village();
  const p=start();await Promise.resolve();
  assert.equal(inbox.length,1);assert.equal(p.read,true);
  assert.equal(p.shares.length,1);
  assert.equal(ledger.balance('Sam'),1000);
  assert.equal(run(0,proposal).status,'failed');
  assert.equal(run(0,{kind:'back',project:p.id,amount:5}).status,'failed');
  const step=board.check(list[1],{kind:'back',project:p.id,amount:30.05});
  list[1].plan=[{s:9,e:12,kind:'work'}];
  assert.equal(run(1,step).status,'failed');
  list[1].plan=[];
  assert.equal(run(1,step).status,'done');
  assert.equal(ledger.balance(p.id),150.05);
  assert.equal(run(1,{kind:'withdraw',project:p.id}).status,'done');
  assert.equal(run(1,{kind:'withdraw',project:p.id}).status,'failed');
  assert.equal(ledger.balance('Sam'),1000);
  assert.equal(run(0,{kind:'withdraw',project:p.id}).status,'done');
  assert.equal(ledger.balance('Jo'),1000);
  assert.equal(ledger.audit().drift,0);
});

test('a shortfall can earn one extension, then an interrupted refund retries exactly once after reload',()=>{
  const {board,ctx,ledger,start,time,run}=village(),p=start();
  run(1,{kind:'back',project:p.id,amount:60});
  time(13);assert.ok(p.extended);
  const pay=ctx.econ.pay;
  ctx.econ.pay=(f,t,...a)=>t==='Jo'?0:pay(f,t,...a);
  time(18);
  assert.equal(p.stage,'closed');assert.equal(p.due.length,1);
  assert.equal(ledger.balance(p.id),120);
  board.load(JSON.parse(JSON.stringify(board.serialize())));
  ctx.econ.pay=pay;time(19);time(20);
  assert.equal(ledger.balance('Jo'),1000);assert.equal(ledger.balance('Sam'),1000);
  assert.equal(ledger.balance(p.id),0);assert.equal(ledger.audit().drift,0);
});

test('money for the unique lot goes to the trade reserve, real workers take the fees and shops pay for stock',()=>{
  const {fund,board,work,run,time,ledger,supply,events}=village();
  const outside=ledger.balance('outside'),p=fund();
  assert.equal(ledger.balance('outside')-outside,p.price);
  assert.equal(ledger.balance(p.id),budget(p)-p.price);
  assert.equal(run(0,{kind:'withdraw',project:p.id}).status,'failed');
  work(p,3,2);work(p,3,3);
  time(4);assert.equal(run(3,{kind:'restore',project:p.id}).status,'failed');
  work(p,0,4);
  assert.equal(p.stage,'ready');assert.equal(ledger.balance(p.id),0);
  assert.equal(ledger.balance('Tess'),1000+2*wage);
  assert.equal(run(3,{kind:'operate',project:p.id}).status,'failed');
  const item=supply.item('cornershop','newspaper');item.stock=item.cap-1;
  work(p,0,5,'operate');assert.equal(item.stock,item.cap);
  assert.equal(p.sales,1);assert.equal(p.revenue,p.distributed);
  assert.equal(ledger.balance('cornershop'),500-p.revenue/100);
  assert.equal(board.find(p.id).shares.reduce((sum,s)=>sum+s.income,0),p.revenue);
  assert.ok(events.some(([,text])=>text.includes('first sale')));
  assert.equal(ledger.audit().drift,0);
  assert.equal(supply.localDelivery(p.id,'cornershop','newspaper',1),undefined);
});

test('wear locks production, the service fee comes from sales and a real worker takes it once',()=>{
  const {fund,work,run,ledger,time,board,supply}=village(),p=fund();
  work(p,1,2);work(p,1,3);work(p,2,4);
  const stock=supply.item('cornershop','newspaper');
  for(let i=0;i<6;i++){stock.stock=0;work(p,1,5+i,'operate');}
  assert.equal(p.stage,'service');
  assert.equal(p.revenue-p.distributed,wage*100);
  assert.equal(ledger.balance(p.id),wage);
  board.load(JSON.parse(JSON.stringify(board.serialize())));
  const saved=board.find(p.id);
  time(11);
  assert.equal(run(1,{kind:'operate',project:p.id}).status,'failed');
  const before=ledger.balance('Tess');
  work(saved,3,11);
  assert.equal(saved.stage,'ready');
  assert.equal(saved.serviced,1);
  assert.equal(ledger.balance('Tess'),before+wage);
  assert.equal(ledger.balance(p.id),0);
  assert.equal(run(3,{kind:'restore',project:p.id}).status,'failed');
  stock.stock=0;work(saved,2,12,'operate');
  assert.equal(saved.sales,7);
  assert.equal(ledger.audit().drift,0);
});

test('a productive trade can draw a second seller and new residents can bring their own histories',()=>{
  const {fund,board,list,time}=village();
  const p=fund();
  list[3].persona.want='To reclaim the greenhouse my mother sold';
  time(7);assert.ok(board.lots.some(l=>l.former==='Tess'&&l.type==='glasshouse'));
  time(28);assert.equal(board.lots.filter(l=>l.type==='press').length,1);
  p.sales=5;time(56);
  const offers=board.lots.filter(l=>l.type==='press');
  assert.equal(offers.length,2);
  assert.notEqual(offers[0].id,offers[1].id);
  assert.equal(offers[1].former,undefined);
});

test('a stopped clock, absences and stolen turns cannot earn labour fees',()=>{
  const {fund,ctx,list,run,ledger,time,board}=village(),p=fund();
  const s={kind:'restore',project:p.id};
  ctx.time.hold=true;assert.equal(run(3,s).status,'failed');ctx.time.hold=false;
  list[3].at='park';assert.equal(run(3,s).status,'failed');
  list[3].at='library';assert.equal(run(3,s).status,'wait');
  assert.equal(run(0,{...s}).status,'failed');
  time(1,11);assert.equal(run(3,s).status,'wait');
  assert.equal(p.jobs.length,0);
  assert.equal(board.check(list[3],{...s,since:0,last:ctx.time.worldSeconds}).since,undefined);
  assert.equal(ledger.balance('Tess'),1000);
});

test('walking through the library is not half an hour at the printing press',()=>{
  const {fund,list,run,ledger,time}=village(),p=fund();
  const step={kind:'restore',project:p.id};
  const before=ledger.balance(p.id);
  list[3].settled=false;
  for(let i=0;i<=3;i++){time(2,10+i/6);assert.equal(run(3,step).status,'wait');}
  assert.equal(p.jobs.length,0);assert.equal(ledger.balance('Tess'),1000);
  list[3].settled=true;
  for(let i=0;i<=3;i++){time(2,11+i/6);assert.equal(run(3,step).status,i===3?'done':'wait');}
  assert.equal(ledger.balance(p.id),before-wage);assert.equal(ledger.balance('Tess'),1000+wage);
  assert.equal(ledger.audit().drift,0);
});

test('a partnership survives a death, even if the heir is already an owner',()=>{
  const {fund,board,work,ledger}=village(),p=fund();
  board.inherit('Jo','Sam');
  assert.equal(p.lead,'Sam');assert.equal(p.shares.length,2);
  assert.equal(p.shares.find(s=>s.id==='Sam').pence,22000);
  work(p,2,2);work(p,3,3);work(p,1,4);work(p,1,5,'operate');
  assert.equal(ledger.audit().drift,0);
  assert.equal(p.distributed,p.revenue);
  assert.ok(p.distributed>0);
  assert.equal(divide(1,p.shares).reduce((a,s)=>a+s.pence,0),1);
});

test('after an interrupted visit, asking for support by phone still requires an independent financial decision',async()=>{
  const {ctx,list,inbox,ledger}=village();
  ctx.phones.has=()=>true;
  ctx.brain={online:true,ask:async()=>({json:{aim:'Local books',goal:'Find a printing partner',
    motive:'Read together',obstacle:'Distance',tomorrow:'Wait for a reply',
    steps:[{kind:'travel',place:'park'},{kind:'talk',person:'Sam',text:'Would you support a printing fund?'}]}})};
  const A=ctx.town.agency=new Agency(ctx);
  A.review(list[0],true);await Promise.resolve();A.settle();
  const r=A.of('Jo');A.act(list[0],r);assert.equal(r.plan.status,'failed');
  ctx.time.worldSeconds+=3600;ctx.time.hour++;
  A.review(list[0],false);A.act(list[0],r);
  assert.deepEqual(inbox,[['Jo','Sam','Would you support a printing fund?']]);
  assert.equal(A.joint.rows.length,0);assert.equal(ledger.balance('Sam'),1000);
});

test('a model can originate a project and a local review can salvage an appeal after a failed trip',async()=>{
  const {ctx,list,proposal,ledger}=village();
  ctx.brain={online:true,ask:async()=>({json:{aim:'Put local writers in print',goal:'Run a print co-operative',
    motive:'Books matter',obstacle:'Time',tomorrow:'Talk to local writers',
    steps:[{kind:'travel',place:'park'},proposal]}})};
  const A=ctx.town.agency=new Agency(ctx);
  A.review(list[0],true);await Promise.resolve();A.settle();
  const r=A.of('Jo');
  assert.equal(r.plan.source,'model');A.act(list[0],r);assert.equal(r.plan.status,'failed');
  assert.equal(ledger.balance('Jo'),1000);
  ctx.time.worldSeconds+=3600;ctx.time.hour++;
  A.review(list[0],false);A.act(list[0],r);
  assert.equal(A.joint.rows[0].title,proposal.title);
  assert.equal(A.joint.rows[0].inspiredBy,'model');
  const save=JSON.parse(JSON.stringify(A.serialize()));A.load(save);
  assert.equal(A.joint.rows[0].shares.length,1);assert.equal(ledger.balance('Jo'),880);
  const registered=A.joint.rows[0].id,owner=A.of('Jo');
  assert.equal(owner.plan.steps[0].project,registered);
  assert.ok(owner.project.anchors.includes('joint/'+registered));
  assert.ok(equipment.press);
});

test('a locally chosen appeal stays attached to the actual funded project after reloading',()=>{
  const {ctx,list:[n],proposal,ledger}=village();
  const A=ctx.town.agency=new Agency(ctx),r=A.person(n.id);
  A.propose(n,r,{goal:'Publish the village poems',steps:[A.check(n,proposal)]},'local');
  A.act(n,r);
  const [p]=A.joint.rows;
  assert.equal(ledger.balance(p.id),120);
  assert.equal(ledger.balance(n.id),880);
  assert.equal(ledger.balance('Sam'),1000);
  assert.deepEqual(r.project.anchors,['joint/'+p.id]);
  A.load(A.serialize());
  const reloaded=A.of(n.id);reloaded.reviews++;
  A.propose(n,reloaded,{goal:'End the appeal',steps:[A.check(n,{kind:'withdraw',project:p.id})]},'local');
  assert.equal(reloaded.plan.project,r.project.link);
  A.act(n,reloaded);
  assert.equal(A.joint.find(p.id).stage,'closed');
  assert.equal(ledger.balance(p.id),0);assert.equal(ledger.balance(n.id),1000);
  assert.equal(ledger.audit().drift,0);
});
