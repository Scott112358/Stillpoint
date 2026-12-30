import assert from 'node:assert/strict';
import test from 'node:test';
import { village } from './joint-fixture.mjs';
import { Rural } from '../src/rural/index.js';
import { parcels } from '../src/core/woodland.js';
import { make, put, reason, tickProduction } from '../src/rural/production.js';
import { orders, drop, needs } from '../src/rural/orders.js';
import { route, routeLength } from '../src/rural/routes.js';
import { manifest, collect } from '../src/rural/consignments.js';
import { pose } from '../src/rural/fleet.js';
import { Routine } from '../src/npc/routine.js';
import { woodlandBooks } from '../src/library/volumes/woodlandBooks.js';
import { terms } from '../src/town/land-use.js';
import { recipes, goods } from '../src/rural/recipes.js';

test('Permanent forestry editions quote current land costs and real manufacturing yields',()=>{
  const [trade,planning,walk]=woodlandBooks.map(b=>b.pages.join(' '));
  const {capital,shifts}=terms(parcels[0],'sawmill');
  assert.ok(planning.includes('£'+capital));
  assert.equal(shifts,4);
  const planks=recipes.fell.outputs.timber/recipes.saw.inputs.timber*recipes.saw.outputs.planks;
  assert.ok(trade.includes('£'+planks*goods.planks.price));
  for(const p of parcels.filter(p=>p.protected))assert.ok(walk.includes(p.name),p.name);
});

const grove='wood_1',mill='wood_3',factory='wood_4';
test('A worker settles at the gate while a cottage occupant enters their home',()=>{
  const {ctx,list:[n]}=village();
  ctx.town.land={home:id=>id===factory?{kind:'social'}:null};
  const routine=new Routine({ctx,rnd:()=>.5});
  assert.deepEqual(routine.targetFor(n,grove,{}),{...parcels[0].gate,enter:false});
  assert.deepEqual(routine.targetFor(n,mill,{}),{...parcels[2].gate,enter:false});
  assert.ok(routine.isResidence(factory));
  assert.ok(routine.targetFor(n,factory,{}).enter);
});
function setup(){
  const v=village(),{ctx,list,ledger,board}=v;
  ctx.town.agency={joint:board,of:()=>null};
  ctx.npcs.workCab=()=>{};
  ctx.town.land=new Map([[grove,'forestry'],[mill,'sawmill'],[factory,'factory'],['wood_2','forestry']]
    .map(([id,use])=>[id,{id,use,cuts:{},stage:'open',owner:list[0].id}]));
  const R=ctx.town.rural=new Rural(ctx);
  R.s.started=true;
  for(const id of [grove,mill,factory])assert.ok(R.pay('outside',id,80,'commission'));
  return {...v,R,lot:ctx.town.land.get(grove),grand:ledger.audit().grand};
}

test('A timed shift cuts one mature tree. A separate shift plants its replacement, even when resting.',()=>{
  const {R,lot,list:[n],time,ledger,grand}=setup();
  assert.equal(make(R,'wood_2','fell',n.id),null);
  lot.stage='building';
  assert.equal(make(R,grove,'fell',n.id),null);
  lot.stage='open';
  Object.assign(n,{at:grove,inside:false,position:{...parcels[0].gate}});
  const step=R.check(n,{kind:'supply',choice:'shift/'+grove+'/fell'});
  assert.ok(step);
  const plan={source:'local',link:'test'};
  const before=R.balance(n.id);
  for(let i=0;i<=3;i++){
    time(1,10+i/6);
    assert.equal(R.run(n,step,plan).status,i===3?'done':'wait');
    if(i<3){
      assert.equal(R.forestWork(grove).tree.index,0);
      assert.equal(R.stock(grove,'timber'),0);
    }
  }
  assert.equal(R.balance(n.id),before+4);
  assert.equal(R.balance(grove),76);
  assert.equal(R.stock(grove,'timber'),4);
  assert.equal(lot.cuts[0].planted,null);
  time(2,11);
  assert.match(reason(R,grove,'fell'),/Replant/);
  assert.equal(make(R,grove,'replant',n.id),null);
  lot.resting=true;
  put(R,grove,'seed',1,'farm');
  assert.ok(make(R,grove,'replant',n.id));
  assert.equal(R.stock(grove,'seed'),0);
  assert.equal(lot.cuts[0].planted,2);
  time(15);tickProduction(R);assert.ok(lot.cuts[0]);
  time(16);tickProduction(R);assert.deepEqual(lot.cuts,{});
  assert.match(reason(R,grove,'fell'),/Resting/);
  assert.equal(ledger.audit().grand,grand);
  assert.equal(ledger.audit().drift,0);
});

test('Logs and boards move through sealed consignments with payment only on delivery',()=>{
  const {R,ledger,grand,time}=setup();
  assert.ok(make(R,grove,'fell','Jo'));
  orders(R);
  const x=R.s.loads.find(x=>x.from===grove&&x.to===mill);
  assert.ok(x?.road);
  assert.equal(R.stock(grove,'timber'),0);
  assert.equal(R.stock(mill,'timber'),0);
  assert.equal(R.balance(grove),80);
  const van=R.s.transport.vans[0];
  van.shiftEnd=R.U.now()+14400;
  van.manifest=manifest(R,van,R.U.now());
  assert.equal(collect(R,van,R.U.now()),x);
  assert.equal(pose(R,van).cargo,'timber');
  assert.ok(drop(R,x));
  assert.equal(drop(R,x),false);
  assert.equal(R.balance(grove),92);
  assert.equal(R.balance(mill),68);
  assert.ok(make(R,mill,'saw','Sam'));
  assert.equal(R.stock(mill,'timber'),2);
  assert.equal(R.stock(mill,'planks'),6);
  time(1,11);orders(R);
  const y=R.s.loads.find(y=>y.from===mill&&y.to===factory);
  assert.ok(y?.road);
  assert.ok(drop(R,y));
  assert.equal(R.balance(factory),76);
  assert.equal(R.balance(mill),72);
  put(R,factory,'parts',2,'salvage');
  assert.ok(make(R,factory,'fabricate','Al'));
  assert.equal(R.stock(factory,'tools'),3);
  assert.equal(ledger.audit().grand,grand);
  assert.equal(ledger.audit().drift,0);
});

test('Gallery framing and a worn fishing boat draw delivered boards and pay existing wages',()=>{
  const {ctx,R,list:[n],ledger,grand}=setup(),gallery=grove,shed=factory;
  ctx.town.land.get(gallery).use='gallery';
  ctx.town.land.get(shed).use='boathouse';
  R.refresh();
  needs(R);
  assert.equal(R.s.demand[shed].planks,undefined);
  assert.equal(R.s.demand[gallery].planks,2);
  put(R,mill,'planks',12,mill);
  put(R,gallery,'paper',3,'salvage');
  put(R,gallery,'ink',1,'salvage');
  put(R,shed,'tools',1,'garage');
  R.s.production.equipment[shed]=25;
  const cash=R.balance(n.id);
  assert.equal(make(R,shed,'repair',n.id),null);
  assert.equal(make(R,gallery,'gallery_print',n.id),null);
  assert.equal(R.stock(shed,'tools'),1);
  assert.equal(R.stock(gallery,'paper'),3);
  orders(R);
  for(const site of [shed,gallery]){
    const load=R.s.loads.find(x=>x.item==='planks'&&x.to===site);
    assert.equal(load.from,mill);
    assert.ok(load.road&&drop(R,load));
  }
  assert.match(R.produce(gallery,'gallery_print',n,'local',true),/Frame artwork/);
  assert.match(R.produce(shed,'repair',n,'local',true),/Refit the fishing boat/);
  assert.equal(R.stock(gallery,'magazine'),6);
  assert.equal(R.stock(gallery,'planks'),1);
  assert.equal(R.stock(shed,'planks'),0);
  assert.equal(R.stock(shed,'tools'),0);
  assert.equal(R.s.production.equipment[shed],100);
  needs(R);
  assert.equal(R.s.demand[shed].planks,undefined);
  assert.equal(R.balance(n.id),cash+10);
  assert.equal(R.balance(mill),86);
  assert.equal(R.balance(gallery),72);
  assert.equal(R.balance(shed),72);
  assert.equal(ledger.audit().grand,grand);
  assert.equal(ledger.audit().drift,0);
});

test('Every gate is reachable from the depot and town, with direct travel between neighbouring plots',()=>{
  for(const {id,gate} of parcels){
    for(const start of ['bay0','market']){
      const path=route(start,id);
      assert.ok(routeLength(path)>0);
      assert.deepEqual(path.at(-1),gate);
      assert.deepEqual(route(id,start)[0],gate);
      assert.ok(path.some(p=>Math.abs(p.x+220)<2),id+' must use West Lane');
    }
  }
  assert.ok(routeLength(route('wood_31','wood_32'))<100);
  for(const {id,gate} of parcels.filter(p=>p.x< -190&&p.z>100)){
    const crossing=route('wood_1',id);
    assert.ok(crossing.some(p=>Math.abs(p.x+220)<2&&p.z>100),id+' uses south entrance');
    assert.ok(crossing.some(p=>Math.abs(p.x+220)<2&&p.z< -115),id+' uses north entrance');
    assert.ok(crossing.every(p=>p.z<=gate.z+.01),id+' travels directly to the right turn');
  }
});
