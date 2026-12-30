import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Rural } from '../src/rural/index.js';
import { put, make } from '../src/rural/production.js';
import { farmGoods, prices, shop, fillShelves, exportBatch } from '../src/rural/retail.js';
import { counter, playerShift } from '../src/rural/counter.js';
import { createInventory, ITEMS } from '../src/player/needs.js';
import { readProposal } from '../src/town/agency-ideas.js';

function sample(){
  const v=village(),{ctx,board,list,supply}=v;
  ctx.town.agency={joint:board,of:()=>null};
  ctx.econ.receiveOrder=supply.receiveOrder.bind(supply);
  ctx.time.clockString=()=>String(ctx.time.hour);
  const R=ctx.town.rural=new Rural(ctx);
  const tick=h=>{ctx.time.hour=h;ctx.time.worldSeconds=h*3600;R.tick();};
  tick(10);
  function step(n,choice){return R.check(n,{kind:'supply',choice});}
  function run(n,choice){
    const s=step(n,choice);
    assert.ok(s,choice);
    return R.run(n,s,{link:'test'+n.id,source:'model'});
  }
  return {...v,R,tick,step,run,jo:list[0],sam:list[1]};
}

test('Legacy startup and a save in transit never duplicate capital, stock or settlement',()=>{
  const {R,ledger,tick}=sample();
  assert.equal(R.sites().length,20);
  assert.equal(R.balance('mill'),120);
  const start=ledger.audit().grand;
  assert.ok(make(R,'farm','harvest','Jo'));
  tick(11);
  const load=R.s.loads.find(x=>x.from==='farm'&&x.to==='mill');
  assert.ok(load);
  assert.equal(R.stock(load.bin,'wheat'),load.qty);
  const after=R.balance('mill');
  const d=JSON.parse(JSON.stringify(R.serialize()));
  R.load(d);
  tick(11);
  assert.equal(R.balance('mill'),after);
  tick(12);tick(12);
  assert.equal(R.stock('mill','wheat'),load.qty);
  assert.equal(R.balance('mill'),after-load.price);
  assert.equal(R.stock(load.bin,'wheat'),0);
  assert.ok(!R.s.loads.some(x=>x.id===load.id));
  assert.equal(ledger.audit().grand,start);
  assert.equal(ledger.audit().drift,0);
});

test('Counteroffers are independent decisions and settle at their agreed price',()=>{
  const {R,jo,sam,step,run,tick,ledger}=sample();
  R.s.leads.mill=jo.id;R.s.leads.farm=sam.id;R.refresh();
  assert.equal(run(jo,'offer/mill/farm/wheat').status,'done');
  const initial=R.s.contracts[0].id;
  assert.equal(step(jo,'accept/'+initial),null);
  assert.equal(run(sam,'counter/'+initial).status,'done');
  assert.equal(R.s.totals.counter,0);
  const reply=R.s.contracts[0].id;
  assert.notEqual(initial,reply);
  assert.equal(step(sam,'accept/'+reply),null);
  assert.equal(step(jo,'accept/'+initial),null);
  assert.equal(run(jo,'accept/'+reply).status,'done');
  assert.equal(step(jo,'accept/'+reply),null);
  assert.ok(put(R,'farm','wheat',8,'farm'));
  tick(11);tick(12);
  assert.equal(R.s.totals.contracted,1);
  assert.equal(R.balance('mill'),120-Math.round(.65*8*1.08*100)/100);
  assert.equal(ledger.audit().drift,0);
});

test('A redundant model journey matches only the named shift. No remote wages or time supplied by the model',()=>{
  const {R,jo,step,tick,ledger}=sample();
  const choice='shift/farmshop/groceries',destination='West Lane Farm Shop';
  put(R,'farmshop','potato',3,'farm');put(R,'farmshop','veg',3,'farm');
  R.reserve('market','groceries',8,1.2);
  const context={facts:{contacts:[],supply:[{id:choice,site:'farmshop',destination}]},evidence:[]};
  const plan={motive:'I need wages',goal:'Pack boxes',obstacle:'Time',tomorrow:'Try again',
    steps:[{kind:'travel',place:destination},{kind:'supply',choice,place:'library',since:1}]};
  const read=()=>readProposal(plan,context,x=>R.check(jo,x));
  const a=read();
  assert.equal(a.steps.length,1);
  const s=a.steps[0];
  assert.equal(s.since,undefined);assert.equal(s.place,'farmshop');
  plan.steps[0].place='Bank';assert.equal(read(),undefined);
  assert.equal(step(jo,'shift/farmshop/invented'),null);
  const act=()=>R.run(jo,s,{link:'m',source:'model'});
  const before=R.balance(jo.id);
  assert.notEqual(act().status,'done');
  Object.assign(jo,{at:'farmshop',inside:false,position:R.location('farmshop')});
  for(let i=0;i<=3;i++){
    tick(10+i/6);
    assert.equal(act().status,i===3?'done':'wait');
  }
  assert.equal(R.balance(jo.id),before+4);
  assert.equal(R.stock('farmshop','potato'),0);
  assert.equal(R.stock('farmshop','groceries'),7);
  assert.equal(ledger.audit().drift,0);
});

test('Actual shop shelf, partial local supply and costlier late fallback use different payees',()=>{
  const {R,ledger,supply,tick}=sample();
  const shelf=supply.item('market','apple');shelf.stock=0;
  assert.equal(R.reserve('market','apple',8,.2),3);
  put(R,'allotments','apple',2,'allotments');
  fillShelves(R);
  assert.equal(shelf.stock,2);
  assert.equal(R.balance('allotments'),120.4);
  assert.equal(ledger.balance('market'),499.6);
  assert.equal(R.stock('allotments','apple'),0);
  tick(14);
  assert.equal(shelf.stock,3);
  assert.equal(ledger.balance('market'),499.38);
  assert.equal(R.s.totals.topUps,1);
  assert.equal(ledger.audit().drift,0);
});

test('Farm counter sells edible inventory only in person. Walking off a job cancels pay and inputs',async()=>{
  const {R,ctx,ledger}=sample();
  const p=ctx.player={position:{x:0,z:0},stats:{money:20},addMoney(v){this.stats.money+=v;}};
  p.inventory=createInventory(ctx,p);ledger.reconcilePlayer();
  for(const k of farmGoods)assert.ok(ITEMS[k]?.food,k);
  assert.equal(shop(R,'apple','player'),undefined);
  p.position=R.location('farmshop');
  const till=R.balance('farmshop');
  ctx.ui={showChoice:async()=> 'buy/apple'};
  await counter(R,'farmshop');
  assert.equal(R.stock('farmshop','apple'),4);
  assert.equal(p.inventory.count('apple'),1);
  assert.equal(R.balance('player'),20-prices('apple'));
  assert.equal(R.balance('farmshop'),Math.round((till+prices('apple'))*100)/100);
  p.position=R.location('farm');
  ctx.ui.showChoice=async()=> 'work/harvest';
  await counter(R,'farm');assert.ok(R.s.player);
  p.position=R.location('mill');playerShift(R);
  assert.equal(R.s.player,undefined);
  assert.equal(R.stock('farm','wheat'),0);
  assert.equal(R.balance('player'),20-prices('apple'));
  assert.equal(ledger.audit().drift,0);
});

test('A late retail request rescues short-dated goods once, paying the current holder',()=>{
  const {R,ctx,ledger,supply}=sample();
  const shelf=supply.item('market','strawberries');
  shelf.stock=0;
  put(R,'farmshop','strawberries',2,'plot1');
  put(R,'allotments','strawberries',6,'allotments');
  const till=R.balance('farmshop'),grower=R.balance('allotments');
  R.reserve('market','strawberries',5,1.12);
  fillShelves(R);fillShelves(R);
  assert.equal(R.s.totals.rescued,2);
  assert.equal(R.stock('farmshop','strawberries'),0);
  assert.equal(shelf.stock,2);
  assert.equal(R.balance('farmshop'),Math.round((till+2.24)*100)/100);
  assert.equal(R.balance('allotments'),grower);
  assert.equal(ledger.audit().drift,0);
});

test('A failed delivery restores the exact dated lots to the seller without a charge',()=>{
  const {R,tick,ledger}=sample();
  // Keep other buyers stocked so the returned grain is not immediately resold.
  for(const site of ['pasture','coop'])put(R,site,'wheat',2,'feed');
  put(R,'farm','wheat',8,'original crop');
  tick(11);
  const load=R.s.loads.find(x=>x.from==='farm'&&x.to==='mill');
  const [before]=R.s.production.batches[load.bin];
  assert.equal(R.pay('mill','outside',R.balance('mill'),'other bill'),true);
  const cash=R.balance('farm');
  tick(12);
  assert.equal(R.stock('mill','wheat'),0);
  assert.equal(R.balance('farm'),cash);
  assert.deepEqual(R.s.production.batches.farm,[before]);
  assert.equal(ledger.audit().drift,0);
});

test('Partnerships can only carry real loaves and exports cannot spend an empty reserve',()=>{
  const {ctx,R,ledger,supply}=sample();
  ledger.open('partnership-1','project','Van',0);
  ctx.town.agency.joint.find=()=>({type:'van',stage:'ready'});
  const shelf=supply.item('cornershop','bread');shelf.stock=0;
  const deliver=()=>supply.localDelivery('partnership-1','cornershop','bread',6);
  assert.equal(deliver(),undefined);
  put(R,'bakery','bread',2,'bakery');
  const first=deliver();
  assert.equal(first.qty,2);
  assert.equal(shelf.stock,2);
  assert.equal(R.stock('bakery','bread'),0);
  assert.equal(R.balance('bakery'),120.96);
  assert.equal(ledger.balance('partnership-1'),first.paid);
  assert.equal(deliver(),undefined);
  put(R,'workshop','furniture',2,'workshop');
  R.pay('outside','Jo',ledger.balance('outside'),'empty reserve');
  assert.equal(exportBatch(R,'workshop','furniture',1,'Jo','model'),undefined);
  assert.equal(R.stock('workshop','furniture'),2);
  assert.equal(ledger.audit().drift,0);
});
