import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAnimals } from '../src/animals/index.js';
import { wildClear } from '../src/animals/motion.js';
import { parcels } from '../src/core/woodland.js';
import * as layout from '../src/core/layout.js';
import { init } from '../src/world/index.js';
import { yard } from '../src/rural/yard.js';
import { makeRng } from '../src/core/rng.js';

function scene(seed=1987) {
  const lots=new Map(),land={revision:0,get:id=>lots.get(id)};
  const time={worldSeconds:43200,worldDt:2,hour:12,get day(){return Math.floor(this.worldSeconds/86400)+1;}};
  const ctx={layout,rng:makeRng(seed),seed,time,town:{land},bus:{on(){},emit(){}},qp:(k,d)=>d,
    player:{position:{x:0,y:0,z:0}},debug:{},interact:{add(){},register(){}}};
  return {ctx,lots,land,time};
}
function start(ctx){
  const A=ctx.animals=makeAnimals(ctx),E=ctx.ecology;
  const fox=A.get('west:fox'),pack=E.byId.get(fox.familyId);
  const tick=(n=1,seconds=2)=>{
    for(let i=0;i<n;i++){
      ctx.time.worldDt=seconds;ctx.time.worldSeconds+=seconds;A.update(.1);
    }
  };
  return {A,E,fox,pack,tick};
}
const coop={id:'coop',name:'Orchard Hens',kind:'coop',x:-234,z:36.5,risk:.04,food:.9,diet:['fox']};
function build(lots,land,id){
  lots.set(id,{stage:'building',use:'house',cuts:{}});
  land.revision++;
}

test('loaded world, lost home and an uninterrupted physical journey to the gate',async()=>{
  const {ctx,lots,land}=scene();
  ctx.world=await init(ctx);
  const {A,E,fox,pack,tick}=start(ctx);
  const rural=ctx.town.rural={ctx,s:{tasks:{}},vehicles:()=>[],U:{now:()=>ctx.time.worldSeconds},sites:()=>[]};
  rural.yard=yard(rural);
  const from=pack.home;
  const arrivals=[];
  ctx.raids={targets:()=>[coop],attempt(f,a,t){
    assert.equal(a,A.get(f.leader));
    assert.ok(Math.hypot(a.position.x-t.x,a.position.z-t.z)<1.8);
    arrivals.push(a.id);return {success:true,food:.8,text:'A meal at the gate.'};
  }};
  assert.equal(pack.members.length,2);
  build(lots,land,from);
  const path=[];
  for(let i=0;i<1300&&!arrivals.length;i++){
    const old={...fox.position};
    tick();
    const p=fox.position;
    assert.ok(Math.hypot(old.x-p.x,old.z-p.z)<.72);
    assert.ok(wildClear(ctx,fox,p.x,p.z));
    if(i%100===0)path.push([Math.round(p.x),Math.round(p.z),pack.action,pack.reason]);
  }
  assert.ok(E.events.some(e=>e.familyId===pack.id&&e.kind==='displaced'));
  assert.deepEqual(arrivals,[fox.id],JSON.stringify(path));
  assert.equal(pack.hunger,0);
  const pup=A.get(pack.members[1]);
  assert.ok(pup.young&&pup.radius<fox.radius&&Math.hypot(pup.position.x-fox.position.x,pup.position.z-fox.position.z)<7,
    JSON.stringify({adult:fox.position,pup:pup.position}));
  assert.equal(E.events.filter(e=>e.kind==='fed').length,1);
});

test('frozen journeys, mid-route saves, stale food, guarded retreat and resumed movement',()=>{
  const {ctx,time,lots,land}=scene();
  const {A,E,fox,pack,tick}=start(ctx);
  let cooks=[coop],attempts=0,aborts=0;
  ctx.raids={targets:()=>cooks,attempt:()=>{attempts++;return {success:false,text:'Protected.'};},aborted:()=>aborts++};
  build(lots,land,pack.home);tick(33);
  assert.equal(pack.target.id,'coop');
  const saved=structuredClone(A.serialize());
  time.paused=true;
  A.update(.12);
  assert.deepEqual(A.serialize(),saved);
  time.paused=false;
  const clock=time.worldSeconds;
  tick(12);time.worldSeconds=clock;
  A.load(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(A.get(fox.id).position,saved.positions[fox.id]);
  assert.deepEqual(E.byId.get(pack.id).path,saved.ecology.families.find(o=>o.id===pack.id).path);
  cooks=[];tick(650);
  assert.equal(attempts,0);assert.equal(aborts,1);
  assert.equal(E.byId.get(pack.id).hunger,pack.hunger);
  time.worldSeconds=clock;A.load(saved);
  cooks=[{...coop,risk:.98}];tick(650);
  assert.equal(attempts,1);
  assert.equal(E.byId.get(pack.id).hunger,pack.hunger);
  assert.ok(E.events.some(e=>e.kind==='repelled'));
  assert.ok(Math.hypot(fox.position.x-coop.x,fox.position.z-coop.z)>6);
  time.worldSeconds=clock;A.load(saved);
  E.disturb(pack.id,{x:-221,z:60});
  assert.equal(E.byId.get(pack.id).target,null);
  assert.equal(aborts,2);
});

test('decision invalidation, physical cover loss and gradual recovery after planting',()=>{
  const {ctx,lots,land,time}=scene();
  const {pack,E,tick}=start(ctx);
  const home=pack.home,trees=parcels.find(p=>p.id===home).trees;
  let revision=0,offers=[coop];
  ctx.raids={targets:()=>offers};
  ctx.ecologyJev={
    select(f,facts,options,fallback){
      if(f===pack&&options.raid)return null;
      return {choice:fallback,source:'local'};
    },cancel(f){if(f===pack)revision++;}
  };
  lots.set(home,{stage:'wild',use:'woodland',cuts:trees.map(()=>({day:1,planted:1}))});
  land.revision++;tick();
  assert.equal(pack.target,null);
  assert.equal(pack.displaced,true);
  const before=revision;
  offers=[];tick();
  assert.ok(revision>before);assert.notEqual(pack.action,'raid');
  const resident=E.families.find(f=>f!==pack);
  resident.home=home;
  time.worldSeconds+=12*86400;
  E.catchUp();
  const data=E.serialize().food.find(([id])=>id===home);
  assert.ok(data[1]>.08&&data[1]<1);
  lots.get(home).cuts={};land.revision++;
  time.worldSeconds+=4*86400;
  E.catchUp();
  assert.ok(E.serialize().food.find(([id])=>id===home)[1]>.7);
});

test('long-term survival, births, migration, territorial pressure and bounded identity',()=>{
  const {ctx,time,land,lots}=scene();
  ctx.animalCare={records:new Map(),visits:new Map()};
  const {E,A,tick}=start(ctx);
  const seen=new Set(),seasons=new Set(),parents=new Map();
  let largest=0;
  for(let day=0;day<330;day++){
    for(const a of A.wild){
      ctx.animalCare.records.set(a.id,{history:['fed']});
      ctx.animalCare.visits.set(a.id,{});
    }
    if(day===45)build(lots,land,E.families.find(f=>f.home&&!parcels.find(p=>p.id===f.home).protected).home);
    tick(16,5400);
    E.events.forEach(e=>seen.add(e.kind));
    seasons.add(E.list()[0].season);
    assert.ok(A.wild.length<=84&&E.families.length<=54);
    assert.equal(new Set(A.wild.map(a=>a.id)).size,A.wild.length);
    assert.ok(E.events.length<=96);
    for(const id of ctx.animalCare.records.keys())assert.ok(A.get(id));
    for(const id of ctx.animalCare.visits.keys())assert.ok(A.get(id));
    assert.equal(E.families.flatMap(f=>f.members).length,A.wild.length);
    for(const f of E.families){
      assert.ok(f.members.includes(f.leader)&&f.hunger>=0&&f.hunger<=1);
      for(const id of f.members)assert.equal(A.get(id).familyId,f.id);
    }
    for(const a of A.wild){
      if(a.parent&&a.mateParent){
        const first=[a.parent,...parents.get(a.parent)||[]],second=[a.mateParent,...parents.get(a.mateParent)||[]];
        assert.ok(!second.some(id=>first.includes(id)),'parents, siblings or close relatives');
      }
      parents.set(a.id,[a.parent,a.mateParent].filter(Boolean));
    }
    if(day%10===0){
      const snapshot=JSON.stringify(A.serialize());
      largest=Math.max(largest,Buffer.byteLength(snapshot));
      A.load(JSON.parse(snapshot));
    }
  }
  assert.ok(largest<220000);
  console.log('330 days, maximum sampled animal save bytes',largest,'unique animals',parents.size);
  assert.equal(time.day,331);
  assert.deepEqual(seasons,new Set(['summer','autumn','winter','spring']));
  for(const k of ['birth','loss','dispersal','migrate','displaced'])assert.ok(seen.has(k),k);
  for(const species of ['fox','hare','deer'])assert.ok(A.wild.some(a=>a.species===species));
});

test('camera movement remains collision checked at every observer speed and never claims offline raids',()=>{
  for(const rate of [1,5,15,50]){
    const {ctx,lots,land,time}=scene();
    const {E,fox,pack,tick}=start(ctx);
    ctx.pixel={view:{cam:fox.position}};
    ctx.observer={active:true,rate};
    let count=0;
    ctx.raids={targets:()=>[coop],attempt(){count++;return {success:true,food:.4,text:'Egg'};}};
    build(lots,land,pack.home);
    for(let i=0;i<1500&&!count;i++)tick(1,rate*2);
    assert.equal(count,1,rate+'x did not arrive');
    assert.equal(pack.target,null);
    time.worldSeconds+=86400;E.catchUp();
    assert.equal(count,1);
  }
});

test('a contested home is settled only once and pressure changes foraging choices',()=>{
  const {ctx}=scene();
  const {E,pack,tick}=start(ctx);
  const rival=E.families.find(f=>f.species===pack.species&&f!==pack);
  const home=pack.home;
  rival.home=home;rival.hunger=.9;
  tick();
  assert.equal(E.families.filter(f=>f.home===home&&f.species==='fox').length,1);
  assert.ok(E.events.some(e=>e.kind==='displaced'&&e.site===home&&/dispute/.test(e.text)));
});

test('construction resolves only animals trapped by a new structure',()=>{
  const {ctx,land,lots}=scene();
  const {fox,pack,tick,A}=start(ctx),lot=parcels.find(p=>p.id===pack.home);
  ctx.world={isIndoors:(x,z)=>Math.abs(x-lot.x)<8&&Math.abs(z-lot.z)<6?lot.id:null};
  Object.assign(fox.position,{x:lot.x,z:lot.z});
  const neighbour=A.get(pack.members[1]);
  Object.assign(neighbour.position,{x:lot.x+3,z:lot.z+9});
  const before={...neighbour.position};
  assert.equal(ctx.world.isIndoors(before.x,before.z),null);
  build(lots,land,lot.id);
  tick();
  assert.equal(ctx.world.isIndoors(fox.position.x,fox.position.z),null);
  assert.ok(wildClear(ctx,fox,fox.position.x,fox.position.z));
  assert.ok(Math.hypot(before.x-neighbour.position.x,before.z-neighbour.position.z)<.2);
});

test('shelter and food choices vary, and a garden waypoint cannot grant a free meal',()=>{
  const actions=new Set();
  for(const seed of [1987,23,71,301,2026]){
    const {ctx,lots,land}=scene(seed);
    const {pack,fox,tick}=start(ctx);
    const garden={kind:'garden',id:'garden',x:-220,z:74,name:'Kitchen garden',food:.1,risk:.12,diet:['fox']};
    let taken=false,passed=false;
    ctx.raids={targets:()=>[coop,garden],attempt(f,a,t){
      assert.equal(t.id,coop.id);assert.equal(passed,true);
      taken=true;return {success:true,food:.42,text:'Egg taken.'};
    }};
    pack.hunger=seed===1987?.85:0;
    build(lots,land,pack.home);tick();
    actions.add(pack.action);
    if(pack.action==='raid'){
      assert.equal(pack.via,garden.name);
      for(let i=0;i<1000&&!taken;i++){
        if(Math.hypot(fox.position.x-garden.x,fox.position.z-garden.z)<2)passed=true;
        tick();
      }
      assert.equal(taken,true);
    }
  }
  assert.ok(actions.has('raid')&&actions.has('relocate'));
});
