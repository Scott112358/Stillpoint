import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { foundVillage, populate, fillVacancies, MUST, VILLAGE_SIZES, DEFAULT_SIZE, villageSize } from '../src/npc/population.js';
import { JOBS, worksToday } from '../src/npc/jobs.js';
import { WAGES } from '../src/econ/catalog.js';
import { Recruitment } from '../src/econ/recruitment.js';
import { SERVICES, ROLE_OF } from '../src/lives/data.js';
import { Supply } from '../src/econ/supply.js';
import { Shoppers } from '../src/econ/shoppers.js';
import { Households } from '../src/econ/households.js';
import { dwellingPlan } from '../src/core/home-spots.js';
import { Minds } from '../src/minds/index.js';
import { Ledger, CASH_PER_PLACE } from '../src/econ/ledger.js';

const make = (size,seed=1987) => foundVillage(makeRng(seed).fork(1001),L,size);
test('new game choices include one story NPC, retain the classic seed and reject unsupported values',()=>{
  assert.equal(DEFAULT_SIZE,150);
  for(const invalid of [undefined, null, '', -1, 151, '500', '1.1', Infinity, 'lots']) assert.equal(villageSize(invalid),150);
  for(const size of VILLAGE_SIZES) assert.equal(villageSize(String(size)),size);
  const classic=populate(makeRng(1987).fork(1001),80,L);
  fillVacancies(classic,L);
  assert.deepEqual(make(84),classic);
  assert.deepEqual(make(100),make(100));
  assert.notDeepEqual(make(100,42),make(100));
});

for(const size of VILLAGE_SIZES) test('households, relationships, jobs and headcount at '+size,()=>{
  for(const seed of [1987,'hedgerow','cottage', ...Array.from({length:96},(_,i)=>i)]) {
    const people=make(size,seed), ids=new Map(people.map(n=>[n.id,n]));
    assert.equal(people.length,size-1,'seed '+seed);
    assert.equal(ids.size,people.length);
    const homes=new Map(), shifts=[...MUST().slice(0,48),'station','office','office'];
    for(const n of people){
      assert.equal(n.role,'townsfolk');
      assert.ok(JOBS[n.jobKey]);
      const slot=shifts.indexOf(n.jobKey);
      if(slot>=0)shifts.splice(slot,1);
      const h=L.place(n.home);
      assert.ok(h && h.entrance);
      homes.set(h.id,1+(homes.get(h.id)||0));
      if(n.kin.partner)assert.equal(ids.get(n.kin.partner).kin.partner,n.id);
      for(const id of n.kin.parents){
        const p=ids.get(id);
        assert.ok(p.age>n.age && p.kin.children.includes(n.id));
      }
      for(const k of ['siblings','flatmates'])for(const id of n.kin[k]){
        assert.notEqual(id,n.id);
        assert.ok(ids.get(id).kin[k].includes(n.id));
      }
      if(n.age<18)assert.ok(n.kin.parents.some(id=>ids.get(id)?.home===h.id));
    }
    if(size>84){
      assert.deepEqual(shifts,[],'unfilled roles on seed '+seed);
      assert.ok(homes.size<=L.RESIDENCES.length+L.FLATS.length-2);
    }
    for(const count of homes.values())assert.ok(count<=5);
  }
  for(const [id,people] of Object.entries(Object.groupBy(make(size),n=>n.home))){
    const {spots}=dwellingPlan({id,x0:0,x1:9,z0:0,z1:12,doorX:4.5,beds:people.length});
    assert.equal(spots.filter(s=>s.kind==='bed').length,people.length);
  }
});

test('150 residents cover continuous shifts across the week and leave people available for work',()=>{
  // Check permanent vacancies with solvent employers, before any daily absences.
  const hiring=new Recruitment({ctx:{},trade:{hiring:()=>true,debt:()=>0},
    payroll:{rate:()=>1},ledger:{balance:()=>1e6}});
  const shifts={nurse:17,nurseNight:23,firefighter:12,firefighterNight:21,
    police:10,policeLate:18,policeNight:23,busdriver:9,busdriverLate:19,smlate:20};
  for(const seed of [1987,'hedgerow','cottage',...Array.from({length:96},(_,i)=>i)]){
    const people=make(150,seed);
    assert.ok(people.filter(p=>p.age<18).length>=20);
    assert.ok(people.filter(p=>p.jobKey==='jobless').length>=2);
    for(const [key,hour] of Object.entries(shifts)){
      const workers=people.filter(n=>n.jobKey===key);
      const [place,role]=ROLE_OF[key];
      assert.equal(workers.length,hiring.vacancy(key,[]).needed,key+' seed '+seed);
      for(let day=0;day<7;day++){
        const required=SERVICES[place].roles(hour,day).find(([k])=>k===role)[1];
        assert.ok(workers.filter(n=>worksToday(JOBS[key],day,n)).length>=required,
          key+' seed '+seed+' weekday '+day);
      }
    }
  }
});

for(const [size,places,cash,meals] of [[120,119,952000,714],[villageSize(),149,1192000,894]])
test('village of '+size+' funds '+places+' places and provisions each household by size',()=>{
  const people=make(size), byId=new Map(people.map(n=>[n.id,n]));
  const ctx={time:{day:1},npcs:{list:people},player:{stats:{money:42.50}}};
  const ledger=new Ledger(ctx);
  for(const n of people) ledger.open(n.id,'npc',n.id,100);
  ledger.seal();
  assert.equal(ledger.capacity,places);
  assert.equal(ledger.audit().grand,cash);
  assert.equal(ledger.audit().drift,0);
  const homes=new Households({npc:id=>byId.get(id),earns:n=>!!WAGES[n.jobKey],livesReal:()=>false,clock:ctx.time});
  homes.build(people,makeRng(987));
  assert.equal(homes.byNpc.size,places);
  assert.ok(L.RESIDENCES.length+L.FLATS.length-homes.map.size>=2);
  for(const n of people)assert.equal(homes.of(n.id).id,n.home);
  let food=0,drink=0;
  for(const h of homes.map.values()){
    const t=homes.target(h);
    assert.equal(h.members.length,h.adults+h.kids);
    assert.ok(h.adults>0 && h.pantry.food>0 && h.pantry.drink>0);
    food+=t.food;drink+=t.drink;
  }
  assert.equal(food,meals);
  assert.equal(drink,meals);
});

test('opening shelves scale once and retain their own limits after a cross-size load',()=>{
  function open(size){
    const people=make(size), E={};
    E.supply=new Supply(E);
    const shoppers=new Shoppers(E,makeRng(7312));
    const plan=opening=>shoppers.calibrate(people,JOBS,WAGES,worksToday,opening);
    plan(true);
    return {s:E.supply, groceries:E.supply.item('supermarket','groceries'),plan};
  }
  const classic=open(100),medium=open(120),large=open(DEFAULT_SIZE);
  const it=medium.groceries;
  assert.equal(classic.groceries.cap,260);
  assert.equal(it.cap,313);
  assert.equal(it.stock,250);
  assert.equal(large.groceries.cap,391);
  assert.equal(large.groceries.stock,313);
  assert.ok(large.groceries.stock>it.stock);
  assert.equal(it.price,classic.groceries.price);
  it.stock=9;
  it.cap+=12;
  medium.plan(false);
  assert.equal(it.stock,9);
  assert.equal(it.cap,325);
  large.s.load(medium.s.serialize());
  assert.equal(large.groceries.cap0,313);
  assert.equal(large.groceries.cap,325);
  assert.equal(large.groceries.stock,9);
  const old=classic.s.serialize();
  delete old.shops.supermarket.floors;
  medium.s.load(old);
  assert.equal(it.stock,classic.groceries.stock);
  assert.equal(it.cap0,260);
});

test('switching villages matches memories to the restored person, even when ids overlap',()=>{
  const n={id:'npc_0',name:'Anne Hill',first:'Anne',age:33,persona:{},traits:[],rel:new Map()};
  const list=[n];
  const M=new Minds({rng:makeRng(68),npcs:{list,get:id=>list.find(n=>n.id===id)}});
  M.rep={};
  M.file(n.id).facts.secret='Only Anne knows';
  M.file(n.id).mems.push({sid:'s1'});
  M.files.set('npc_147',{name:'Other village'});
  n.name='Ben Lake';n.first='Ben';
  const saved={npc_0:{name:'Ben Lake',facts:{job:'Painter'},memories:[]}};
  assert.equal(M.ingest(saved,true),1);
  assert.equal(M.files.size,1);
  assert.equal(M.file(n.id).name,'Ben Lake');
  assert.equal(M.file(n.id).facts.job,'Painter');
  assert.equal(M.file(n.id).facts.secret,undefined);
  assert.equal(M.file(n.id).mems.length,0);
  n.name='Anne Hill';n.first='Anne';
  assert.equal(M.ingest(saved,true),0);
  assert.notEqual(M.file(n.id).facts.job,'Painter');
});

test('fast forward waits for the disk batch before encoding another set of memories',async()=>{
  const M=new Minds({rng:makeRng(68)});
  M.live=true;
  let release;
  const writes=[];
  M.persist={enabled:true,writeParts:parts=>{
    writes.push(parts);
    return new Promise(resolve=>{release=()=>resolve(parts.length);});
  }};
  M.disk=f=>({version:f.version});
  for(let i=0;i<49;i++)M.files.set('npc_'+i,{id:'npc_'+i,dirty:true,version:1});
  M.queueFlush();
  for(let i=0;i<1000;i++)M.stepFlush();
  assert.equal(writes.length,1);
  assert.equal(M.inflight.size,1);
  M.files.get('npc_24').version=2;
  release();await M.settled();
  for(let i=0;i<24;i++)M.stepFlush();
  assert.equal(writes.length,2);
  assert.match(writes[1][0],/"version":2/);
  release();await M.settled();
  M.stepFlush();
  assert.equal(writes[2].length,1);
  release();await M.settled();
  assert.equal(M.inflight.size,0);
});

test('new villages seal cash once and reloading a smaller village restores its supply',()=>{
  const ctx={time:{day:1},player:{stats:{money:0}}};
  const ledger=new Ledger(ctx);
  ledger.seal(83);
  const old=ledger.serialize();
  for(const size of VILLAGE_SIZES){
    const l=new Ledger(ctx);
    l.seal(size-1);
    assert.equal(l.audit().grand,(size-1)*CASH_PER_PLACE);
    l.seal(500);
    assert.equal(l.audit().grand,(size-1)*CASH_PER_PLACE);
    l.load(old);
    assert.equal(l.capacity,83);
    assert.equal(l.audit().grand,83*CASH_PER_PLACE);
    assert.equal(l.audit().drift,0);
  }
});
