import test from 'node:test';
import assert from 'node:assert/strict';
import { Ledger, CASH_PER_PLACE } from '../src/econ/ledger.js';
import { Payroll } from '../src/econ/payroll.js';
import { Businesses } from '../src/econ/business.js';
import { Supply } from '../src/econ/supply.js';
import { JOBS } from '../src/npc/jobs.js';
import { SHOPS } from '../src/econ/catalog.js';
import { makeRng } from '../src/core/rng.js';
import { makePlan } from '../src/npc/schedule.js';

const world=()=>({time:{day:1,clockString:()=> '09:00'},player:{stats:{money:42.50},
  addMoney(amount){this.stats.money=+(this.stats.money+amount).toFixed(2);}}});
function audit(L,expected){
  const a=L.audit();
  assert.equal(a.drift,0);assert.equal(a.grand,expected);assert.ok(a.outside>=0);
  assert.equal(Math.round(a.town*100)+Math.round(a.outside*100),expected*100);
}
test('the supply is fixed by founding capacity, including wallets and incoming residents',()=>{
  const ctx=world(),L=new Ledger(ctx);
  L.open('bakery','business','Rise',100);
  L.seal(83);const cap=83*CASH_PER_PLACE;
  assert.equal(L.balance('outside'),cap-142.5);
  ctx.generations={cap:99};L.seal(99);
  assert.equal(L.pay('outside','bakery',cap),0);
  assert.equal(L.pay('outside','bakery',cap,'test',{partial:true}),cap-142.5);
  assert.equal(L.open('new','npc','New',300).p,0);
  ctx.player.addMoney(10);audit(L,cap);assert.equal(ctx.player.stats.money,42.50);
  assert.equal(L.pay('bakery','player',10),10);
  assert.equal(L.pay('player','outside',.01),.01);
  assert.equal(L.pay('outside','new',.01),.01);
  audit(L,cap);
  const saved=L.serialize(),second=new Ledger(ctx);second.seal(99);second.load(saved);
  audit(second,cap);assert.equal(second.capacity,83);
  const larger=new Ledger(world());larger.seal(100);audit(larger,100*CASH_PER_PLACE);
});
test('legacy balances above the new ceiling are preserved on one-time migration',()=>{
  const L=new Ledger(world());L.seal(83);
  L.load({acc:[['bank','org','Bank',90000000]],grand:4250,playerP:4250,outside:-90000000});
  assert.equal(L.balance('bank'),900000);
  const cap=L.audit().expected;
  assert.ok(cap>900000);L.load(L.serialize());audit(L,cap);
});
function village(){
  const ctx=world(),ledger=new Ledger(ctx),people=[],events=[];
  const E={ledger,ctx,clock:{day:1,wd:0,hour:9},stats:{visitorSpend:0,wages:0},rng:()=>0,
    npcList:()=>people,npc:id=>people.find(x=>x.id===id),households:{of:()=>({arrears:0})},
    emit:(name,data)=>events.push({name,...data}),orgName:id=>SHOPS[id]?.title||id};
  ctx.lives={changeTrade(n,k){n.jobKey=k;n.workPlace=JOBS[k].place;},currentBlock:n=>n.block,
    service:()=>({open:true}),divert:()=>true,scheduledAt:n=>n.inside};
  for(const id of Object.keys(SHOPS))ledger.open(id,'business',id,id==='bakery'?0:1200);
  ledger.open('council','org','Council',2000);
  E.payroll=new Payroll(E);E.supply=new Supply(E);E.trade=new Businesses(E);
  const add=(id,jobKey,balance=0)=>{
    const n={id,jobKey,age:34,name:id,traits:[],role:'townsfolk',life:{today:{},health:1},plan:[]};
    people.push(n);ledger.open(id,'npc',id,balance);return n;
  };
  const day=d=>{E.clock.day=d;ctx.time.day=d;E.trade.daily(d);};
  return {E,T:E.trade,W:E.trade.work,L:ledger,add,day,events};
}
test('day trippers cannot take stock on credit when the reserve is exhausted',()=>{
  const {L,E}=village();L.seal(83);
  const pastry=E.supply.item('bakery','pastry'),before=pastry.stock;
  L.pay('outside','council',L.balance('outside'),'grant');
  assert.equal(E.supply.visitor('bakery','pastry',1),0);
  assert.equal(pastry.stock,before);assert.equal(E.stats.visitorSpend,0);
  E.payroll.surplus();
  assert.equal(E.supply.visitor('bakery','pastry',1),1);
  assert.equal(pastry.stock,before-1);assert.equal(L.balance('bakery'),pastry.price);
  audit(L,83*CASH_PER_PLACE);
});
test('the shorter shop day changes actual work blocks and closing removes the shift',()=>{
  const {T,add}=village();
  const n=add('baker','baker');
  Object.assign(n,{home:'flat',needs:{hunger:.15,energy:.9,social:.5},friends:[],life:{extro:.5,today:{}}});
  const shift=()=>makePlan(makeRng(8),n,{weekdayIdx:2,rain:false,trading:T.hours('bakery')})
    .filter(b=>b.kind==='work').map(b=>[b.s,b.e]);
  assert.deepEqual(shift(),[[5,13]]);
  T.change('bakery',T.firms.bakery,'short');
  assert.deepEqual(shift(),[[6,13]]);
  n.jobKey='bakeshop';
  assert.deepEqual(shift(),[[9.5,14.75]]);
  T.change('bakery',T.firms.bakery,'closed');
  assert.deepEqual(shift(),[]);
});
test('rescue loans stop at the limit and a sale cannot raid a sole worker or an essential service',()=>{
  const {L,T,add,E}=village();
  L.open('bank','org','bank',5000);
  const seller=add('other','shopassist',300);seller.traits=['restless'];
  L.seal(83);E.payroll.loans.bakery=2467.45;
  E.payroll.rescue('bakery',1);
  assert.equal(L.balance('bakery'),32.55);assert.equal(E.payroll.loans.bakery,2500);
  E.payroll.rescue('bakery',2);
  assert.equal(L.balance('bank'),4967.45);
  assert.equal(T.work.applicant('bakery'),null);
  for(const id of ['vet','hospital','supermarket','cornershop'])assert.equal(T.view(id),null);
  audit(L,83*CASH_PER_PLACE);
});
test('a real local investor covers a shortfall and only recovers their return from surplus',()=>{
  const {L,T,E,add,day,events}=village();
  const worker=add('w','baker'),backer=add('investor','office',3500);L.seal(83);
  E.payroll.wage(worker.id,8);day(1);
  assert.equal(T.hiring('bakery'),false);assert.deepEqual(T.hours('bakery').open,[7.5,14.5]);
  assert.equal(L.balance(backer.id),2900);assert.equal(L.balance('bakery'),600);
  day(2);assert.equal(L.balance(backer.id),2900);
  E.payroll.settle();L.pay('outside','bakery',4000,'sales');
  for(let d=3;d<9;d++)day(d);
  assert.equal(T.debt('bakery'),0);assert.equal(L.balance(backer.id),3530);
  assert.equal(T.hiring('bakery'),true);assert.equal(T.hours('bakery'),null);
  assert.ok(events.some(e=>e.kind==='recovery'));audit(L,83*CASH_PER_PLACE);
});
test('failed trading releases workers, preserves the claim, and a buyer needs a worker before paying',()=>{
  const {L,T,E,add,day,events}=village();
  const n=add('worker','baker');L.seal(83);E.payroll.wage(n.id,8);
  for(let d=1;d<=9;d++)day(d);
  assert.equal(n.jobKey,'jobless');assert.equal(T.closed('bakery'),true);
  assert.equal(T.debt('bakery'),100);assert.ok(events.some(e=>e.kind==='jobLoss'));
  const saved=T.save();T.load(saved);assert.equal(T.closed('bakery'),true);
  assert.equal(E.supply.isOpen('bakery',11,1),false);
  const buyer=add('buyer','office',3000);
  n.life.hospital=true;day(14);assert.equal(T.closed('bakery'),true);assert.equal(L.balance(buyer.id),3000);
  n.life.hospital=false;day(18);assert.equal(T.owner('bakery').id,buyer.id);
  assert.equal(T.debt('bakery'),0);assert.equal(n.jobKey,'baker');assert.equal(L.balance(buyer.id),2100);
  assert.ok(L.balance(n.id)>0);assert.equal(T.staff('bakery').length,1);audit(L,83*CASH_PER_PLACE);
});
test('a missed class and repeated ticks do not count towards the two library sessions',()=>{
  const {W,E,add,day}=village(),n=add('trainee','jobless');E.ledger.seal(83);
  day(1);day(2);n.block={act:'vocational training'};
  const a=W.state.seekers[n.id];assert.ok(a.course);
  W.hour(9);W.hour(11);assert.equal(a.lessons,0);
  n.inside=true;day(3);W.hour(9);W.hour(11);W.hour(11);assert.equal(a.lessons,1);
  day(4);W.hour(9);W.hour(11);assert.equal(a.lessons,2);day(5);
  assert.equal(n.jobKey,a.course);assert.equal(W.state.seekers[n.id],undefined);
});
test('a former baker risks savings, competes for visitors and sells usable stock to the player',()=>{
  const {W,E,add,day,L,T}=village(),n=add('founder','baker',300);
  const items=[];E.ctx.player.inventory={add:it=>items.push(it)};L.seal(83);
  L.pay('outside','bakery',1500,'takings'); // no rescue vacancy during the retraining check
  W.leave(n,'bakery');day(2);assert.equal(n.jobKey,'stallholder');
  assert.equal(L.balance(n.id),255);assert.equal(W.sell('player'),false);
  n.life.shift={place:'square'};n.block={place:'square'};W.hour(10);
  const s=W.state.stall;
  assert.ok(W.divert('bakery',{id:'pastry',price:2}));
  assert.ok(W.sell('player'));assert.equal(items[0].id,'pastry');assert.ok(items[0].food);
  assert.equal(s.stock+s.sold,36);assert.equal(L.balance('player'),40.95);
  const shopper=add('local','office',20);shopper.needs={hunger:.91};shopper.position={x:0,z:1};
  W.at={x:0,z:0};W.passers();W.passers();
  assert.equal(L.balance('local'),18.45);assert.ok(shopper.needs.hunger<.7);
  assert.equal(s.stock+s.sold,36);
  const save=T.save();T.load(save);assert.equal(W.state.stall.stock,s.stock);
  n.life.shift=null;assert.equal(W.sell('player'),false);
  day(6);assert.equal(W.state.stall,null);assert.equal(n.jobKey,'jobless');
  n.traits=['restless'];const savings=L.balance(n.id);
  day(7);assert.equal(W.state.stall,null);assert.equal(L.balance(n.id),savings);
  assert.ok(W.state.seekers[n.id].course);
  audit(L,83*CASH_PER_PLACE);
});
