import assert from 'node:assert/strict';
import { makeU, DAY } from '../src/town/util.js';
import { goods, recipes, productionState, tickProduction, phase, make, options, condition,
  stock, put, take, transfer, canTransfer, reason } from '../src/rural/production.js';

function village(day=1) {
  const time = { worldSeconds:(day-1)*DAY, get day(){ return Math.floor(this.worldSeconds/DAY)+1; } };
  const ctx = { time, world:{weather:'clear'} };
  const R = { ctx, U:makeU(ctx), s:{production:productionState()},
    sites:()=>['farm','greenhouse','allotments'].map(id=>({id,type:id})), type:id=>id,
    pass(hours) { time.worldSeconds += hours*3600; tickProduction(R); } };
  tickProduction(R);
  return R;
}

// Visit every job and check every physical input and output. A missing
// ingredient must leave all other inputs, tools and timers intact.
for (const [id, job] of Object.entries(recipes)) {
  const R = village(), site = id === 'repair' ? 'bakery' : job.type==='forestry'?'wood_1':job.type;
  if(job.type==='forestry'){
    const cuts=id==='replant'?{0:{day:1,planted:null}}:{};
    const lot={id:'wood_1',use:'forestry',stage:'open',cuts};
    R.ctx.town={land:new Map([[lot.id,lot]])};
    R.type=k=>k===lot.id?'forestry':k;
  }
  if (id === 'repair') R.s.production.equipment[site] = 0;
  if (id.endsWith('sow')) R.s.production.fields[site] = {growth:0, at:0};
  if (id.endsWith('harvest')) R.s.production.fields[site] = {growth:1, at:0, ripe:0};
  for (const [item, n] of Object.entries(job.inputs)) {
    const before = structuredClone(R.s);
    assert.equal(make(R,site,id,'player'), null, id);
    assert.deepEqual(R.s, before);
    assert.ok(put(R,site,item,n,'supplier'));
  }
  assert.ok(options(R,site).includes(id), id);
  assert.ok(make(R,site,id,'player'), id);
  for (const item of Object.keys(job.inputs)) assert.equal(stock(R,site,item),0);
  for (const [item,n] of Object.entries(job.outputs)) {
    assert.ok(goods[item].price>0);
    assert.equal(stock(R,site,item),n);
  }
  assert.equal(condition(R,site),100-job.wear);
}

{
  const R = village();
  assert.equal(phase(R,'farm'),3);
  assert.ok(make(R,'farm','harvest','farmer'));
  assert.equal(phase(R,'farm'),0);
  assert.equal(make(R,'farm','harvest','farmer'),null);
  assert.ok(transfer(R,'farm','mill','wheat',4));
  assert.ok(make(R,'mill','flour','miller'));
  assert.ok(transfer(R,'mill','cart1','flour',2));
  assert.ok(transfer(R,'cart1','bakery','flour',2));
  assert.ok(!R.s.production.batches.cart1);
  assert.ok(make(R,'bakery','bread','baker'));
  const [bread] = R.s.production.batches.bakery;
  assert.equal(bread.actor,'baker');
  assert.equal(bread.source,'bakery ← mill ← farm');
  assert.ok(make(R,'farm','sow','farmer'));
  assert.equal(phase(R,'farm'),1);
  R.pass(12);
  assert.equal(phase(R,'farm'),2);
  R.s = JSON.parse(JSON.stringify(R.s));
  R.pass(12);
  assert.equal(phase(R,'farm'),3);
  R.pass(12);
  assert.equal(stock(R,'bakery','bread'),0);
  assert.equal(R.s.production.waste.bakery,8);
  R.pass(36);
  assert.equal(phase(R,'farm'),0);
  assert.ok(R.s.production.waste.farm>0);
}

{
  for (const [day, sky, expected] of [[1,'rain',3],[1,'clear',2],[11,'clear',1]]) {
    const R = village(day);
    make(R,'farm','harvest','farmer');
    make(R,'farm','sow','farmer');
    R.ctx.world.weather = sky;
    R.pass(20);
    assert.equal(phase(R,'farm'),expected);
  }
  const R = village();
  R.ctx.world.weather = 'storm';
  assert.equal(make(R,'marina','fish','skipper'),null);
  assert.equal(make(R,'farm','harvest','farmer'),null);
  R.ctx.world.weather = 'clear';
  assert.ok(make(R,'pasture','wool','shepherd'));
  R.pass(71);
  assert.match(reason(R,'pasture','wool'),/60 min/);
  R.pass(1);
  assert.ok(make(R,'pasture','wool','shepherd'));
  R.s.production.equipment.marina = 0;
  assert.equal(make(R,'marina','fish','skipper'),null);
  put(R,'marina','tools',1,'garage');
  assert.deepEqual(options(R,'marina'),['repair']);
  assert.ok(make(R,'marina','repair','mechanic'));
  assert.ok(make(R,'marina','fish','skipper'));
}

{
  const R = village();
  put(R,'marina','fish',6,'first haul');
  R.pass(1);
  put(R,'market','fish',3,'second haul');
  assert.ok(transfer(R,'marina','market','fish',6));
  assert.ok(take(R,'market','fish',1));
  assert.ok(transfer(R,'market','cart27','fish',7));
  assert.equal(stock(R,'market','fish'),1);
  R.pass(17);
  assert.equal(stock(R,'cart27','fish'),2);
  assert.equal(R.s.production.waste.inTransit,5);
  R.pass(1);
  assert.ok(!R.s.production.batches.cart27);
  assert.equal(R.s.production.waste.inTransit,7);
  put(R,'library','newspaper',5,'press');
  R.pass(24);
  assert.equal(stock(R,'library','wastepaper'),5);
  R.pass(24);
  assert.equal(stock(R,'library','wastepaper'),5);
}

{
  const R = village();
  for (let i=0;i<255;i++) assert.ok(put(R,'garage','parts',1,'salvage'));
  put(R,'mill','parts',1,'first');
  put(R,'mill','parts',1,'second');
  const before = structuredClone(R.s);
  assert.equal(canTransfer(R,'mill','garage','parts',2),false);
  assert.equal(transfer(R,'mill','garage','parts',2),false);
  for (const n of [-1,0,NaN,Infinity,1.5,3]) assert.equal(take(R,'mill','parts',n),false);
  assert.equal(transfer(R,'mill','mill','parts',2),false);
  assert.deepEqual(R.s,before);
  assert.ok(transfer(R,'mill','garage','parts',1));
  assert.equal(put(R,'garage','parts',1,'salvage'),false);
  // Four harvest outputs need four free slots.
  for (let i=0;i<253;i++) assert.ok(put(R,'farm','tools',1,'garage'));
  const full = structuredClone(R.s);
  assert.equal(make(R,'farm','harvest','farmer'),null);
  assert.deepEqual(R.s,full);
  assert.ok(take(R,'farm','tools',1));
  assert.ok(make(R,'farm','harvest','farmer'));
  assert.equal(R.s.production.batches.farm.length,256);
}
console.log('Production passed:', Object.keys(recipes).length, 'jobs, crop and livestock cycles, repairs, spoilage, provenance and capacity');
