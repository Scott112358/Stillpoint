import test from 'node:test';
import assert from 'node:assert/strict';
import { Agency } from '../src/town/agency.js';
import { village } from './joint-fixture.mjs';
import { Rural } from '../src/rural/index.js';
import { put } from '../src/rural/production.js';
import { bookShelf, orders } from '../src/rural/orders.js';
import { roadTick, pose } from '../src/rural/fleet.js';
import { notice } from '../src/rural/rounds.js';
import { rowPhase } from '../src/pixel/field-work.js';

function world(){
  const d=village(),{ctx,list,supply}=d,n=list[0];
  ctx.town.agency={of:()=>null};
  ctx.econ.receiveOrder=supply.receiveOrder.bind(supply);
  ctx.lives.divert=(id,b)=>{ctx.npcs.get(id).plan=[{s:b.from,e:b.until,place:b.place,act:b.reason,kind:b.kind}];return true;};
  ctx.npcs.workCab=(n,cab)=>{n.hidden=!!cab;n.driving=cab?{cab}:null;};
  n.life.drives=true;
  const R=ctx.town.rural=new Rural(ctx);
  R.tick();
  const at=site=>Object.assign(n,{position:R.location(site),at:site,inside:false});
  const clock=t=>{ctx.time.worldSeconds=t;ctx.time.hour=t/3600;};
  const advance=t=>{clock(t);roadTick(R);};
  const v=()=>R.drivers.get(n.id);
  const step=()=>advance(v().end);
  const start=choice=>{
    const ticket=R.check(n,{kind:'supply',choice});
    assert.ok(ticket,choice);
    const plan={link:'test-round',source:'model'};
    assert.equal(R.run(n,ticket,plan).status,'wait');return ticket;
  };
  const ship=(item='apple',qty=2,unit=.4)=>{
    assert.ok(put(R,'allotments',item,qty,'allotments'));
    const shelf=supply.item('market',item);shelf.stock=0;
    assert.ok(bookShelf(R,'allotments',{shop:'market',item,unit},qty,false));
    return shelf;
  };
  return {...d,R,n,at,advance,step,v,start,ship,clock};
}

test('No dispatch by timer. The right driver must report in person and have time to drive',()=>{
  const {R,n,ship,clock,ledger,start,at}=world();
  const shelf=ship(),load=R.s.loads[0];
  clock(load.due+150);orders(R);
  assert.equal(shelf.stock,0);assert.equal(R.stock(load.bin,'apple'),2);
  const allowed=()=>R.check(n,{kind:'supply',choice:'drive/depot'});
  n.life.drives=false;assert.equal(allowed(),null);
  n.life.drives=true;
  n.plan=[{s:R.U.hour()+1.9,e:23,kind:'work'}];
  assert.ok(allowed(),'A short round fits a free morning before work');
  n.plan=[{s:8,e:20,kind:'work'}];
  assert.equal(allowed(),null);n.plan=[];
  start('drive/depot');roadTick(R);
  assert.equal(R.drivers.get(n.id).mode,'report');
  assert.equal(allowed(),null);at('depot');roadTick(R);
  assert.equal(n.driving.cab,'van1');assert.ok(n.hidden);
  assert.equal(ledger.audit().drift,0);
});

test('Consolidated deliveries survive a mid-route save, keep each payee and settle once',()=>{
  const {R,n,ship,step,v,ledger,at,start,advance}=world();
  const apples=ship(),pears=ship('pear'),other=R.balance('allotments');
  const opening=ledger.audit().grand;
  at('depot');start('drive/depot');roadTick(R);
  step();step();assert.equal(v().mode,'deliver');
  assert.equal(v().manifest.length,1);
  advance((v().start+v().end)/2);
  const before=pose(R,v());
  assert.ok(before.loaded&&before.moving);
  assert.equal(apples.stock+pears.stock,0);
  const frozen=JSON.parse(JSON.stringify(R.serialize()));
  R.load(frozen);
  assert.deepEqual(pose(R,v()),before);assert.equal(n.driving.cab,v().id);
  assert.equal(R.balance('allotments'),other);
  step();assert.equal(v().mode,'unload');assert.equal(apples.stock+pears.stock,0);
  const parked=pose(R,v());
  step();assert.equal(v().mode,'unload');assert.equal(parked.yaw,pose(R,v()).yaw);
  assert.equal(parked.x,pose(R,v()).x);assert.equal(parked.z,pose(R,v()).z);
  step();step();assert.equal(apples.stock,2);assert.equal(pears.stock,2);
  assert.equal(R.s.transport.totals.drops,2);
  assert.equal(R.balance('allotments'),other+1.6);
  assert.equal(ledger.balance('market'),498.24);
  assert.equal(ledger.balance(n.id),1004);
  orders(R);roadTick(R);
  assert.equal(R.s.transport.totals.drops,2);
  assert.equal(ledger.audit().grand,opening);
  assert.equal(ledger.audit().drift,0);
});

test('A breakdown holds the cargo, pays the garage and can cause a refusal with no phantom sale',()=>{
  const {R,ship,step,v,ledger,at,start}=world();
  const shelf=ship();
  put(R,'garage','tools',1,'garage');
  at('depot');start('drive/depot');roadTick(R);
  v().condition=0;step();step();
  assert.equal(v().mode,'repair');assert.equal(R.s.transport.totals.repairs,1);
  assert.equal(shelf.stock,0);
  const until=v().end,prior=R.balance('garage');
  step();assert.equal(v().start,until);assert.equal(R.balance('garage'),prior+6);
  assert.equal(R.stock('garage','tools'),0);
  shelf.stock=shelf.cap;step();step();
  assert.equal(R.s.transport.totals.refused,1);
  assert.equal(R.stock('allotments','apple'),2);
  assert.equal(ledger.balance('market'),500);assert.equal(ledger.audit().drift,0);
});

test('Driver illness releases a reserved load and clears the physical cab',()=>{
  const {R,n,ship,step,v,at,start}=world();
  ship();at('depot');start('drive/depot');roadTick(R);
  assert.equal(v().mode,'fetch');
  n.life.today={sick:true};step();
  assert.equal(v(),undefined);assert.equal(n.hidden,false);
  assert.equal(R.s.loads[0].van,undefined);
  assert.equal(R.stock(R.s.loads[0].bin,'apple'),2);
});

test('Public job notices respect a model refusal, hide the declined job and spend the existing budget',async()=>{
  const {ctx,R,n,ship}=world();
  const A=ctx.town.agency=new Agency(ctx);
  ctx.npcs.config={};
  ctx.brain={online:true,ask:async()=>({json:{accept:false,reply:'I have other priorities.'}})};
  ship();
  const offer=R.offers(n).find(o=>o.id==='drive/depot');
  assert.ok(offer);
  assert.ok(A.askAboutWork(n,offer));await Promise.resolve();A.settle();
  assert.equal(A.of(n.id).plan,undefined);
  assert.equal(A.counters.calls,1);
  assert.equal(A.of(n.id).log[0].source,'model');
  assert.equal(R.s.transport.replies[0].actor,n.id);
  assert.match(R.s.transport.replies[0].text,/Declined.*other priorities/);
  assert.equal(R.check(n,{kind:'supply',choice:'drive/depot'}),null);
  assert.equal(R.drivers.size,0);
  assert.equal(A.askAboutWork(n,offer),false);
});

test('A real accepted offer locks the quoted rate. An unused shift cannot be forged or paid twice',async()=>{
  const {ctx,R,n,at,ship,step,ledger}=world();
  const A=ctx.town.agency=new Agency(ctx);
  ctx.npcs.config={};
  ctx.brain={online:true,ask:async()=>({json:{accept:true,reply:'I’ll take the round.',rate:999}})};
  for(let i=0;i<8;i++)ship('pear',1);
  at('depot');
  const offer=R.offers(n).find(o=>o.id==='drive/depot');
  assert.equal(offer.rate,2.5);
  assert.ok(A.askAboutWork(n,offer));await Promise.resolve();A.settle();
  const p=A.of(n.id).plan;
  assert.equal(p.source,'model');assert.equal(p.steps[0].rate,2.5);
  assert.ok(R.pay('depot','outside',36,'previous expenses'));
  A.act(n,A.of(n.id));roadTick(R);
  assert.equal(R.drivers.get(n.id).rate,2.5);
  step();step();step();step();
  assert.equal(ledger.balance(n.id),1002.5);
  assert.equal(ledger.audit().drift,0);
  assert.equal(R.check(n,{kind:'supply',choice:'drive/depot',rate:999}),null);
});

test('A ripe field seeks help after a day but leaves existing plans and refusals intact',()=>{
  const {ctx,R,n,list,time}=world();
  const A=ctx.town.agency=new Agency(ctx);
  for(const person of list)A.person(person.id);
  n.jobKey='jobless';n.life.hobbies=['gardening'];
  A.of(n.id).workOffer=2;
  A.of(list[1].id).plan={status:'active',goal:'See my sister'};
  const volunteer=list[2];
  volunteer.life.hobbies=['gardening'];volunteer.jobKey='jobless';
  time(2);notice(R);
  assert.equal(A.of(n.id).plan,undefined);
  assert.equal(A.of(list[1].id).plan.goal,'See my sister');
  const r=A.of(volunteer.id);
  assert.equal(r.plan.reason,'Harvest notice');
  assert.equal(r.plan.steps[0].choice,'tractor/farm/harvest');
  assert.equal(r.plan.source,'local');
  assert.equal(R.stock('farm','wheat'),0);
});

test('A farm pays only after the tractor returns. Working rows change progressively',()=>{
  const {R,n,ledger,at,start,v,step,advance}=world();
  at('barn');start('tractor/farm/harvest');roadTick(R);
  assert.equal(v().mode,'field');
  assert.equal(R.stock('farm','wheat'),0);
  const begin=pose(R,v());
  advance(v().start+(v().end-v().start)*.48);
  assert.notEqual(pose(R,v()).z,begin.z);
  Object.assign(n.position,pose(R,v()));
  assert.equal(rowPhase(R,'farm',-237,-29,3),0);
  assert.equal(rowPhase(R,'farm',-210,-12,3),3);
  assert.equal(ledger.balance(n.id),1000);
  step();
  assert.equal(R.stock('farm','wheat'),16);assert.equal(ledger.balance(n.id),1004);
  assert.equal(R.s.transport.totals.fields,1);assert.equal(R.s.tasks.farm,undefined);
  const gate=R.location('barn');
  assert.ok(Math.hypot(n.position.x-gate.x,n.position.z-gate.z)<3);
  assert.equal(n.hidden,false);assert.equal(ledger.audit().drift,0);
});
