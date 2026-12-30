import assert from 'node:assert/strict';
import test from 'node:test';
import { village } from './joint-fixture.mjs';
import { Rural } from '../src/rural/index.js';
import { livestock, farmFit, farmSkill } from '../src/rural/husbandry.js';
import { make, put, reason, tickProduction } from '../src/rural/production.js';
import { orders } from '../src/rural/orders.js';

function sample() {
  const v = village(), {ctx,list,board} = v;
  ctx.town.agency = {joint:board,of:()=>null};
  const R = ctx.town.rural = new Rural(ctx);
  R.begin();
  R.s.plots.plot1 = {stage:'open',type:'dairy'};
  R.refresh();
  tickProduction(R);
  return {...v,R,senior:list[0],junior:list[1]};
}

test('Missed rounds reduce real yields, including on dairy plots, and eventually stop production',()=>{
  for (const [site,job,item,qty] of [
    ['pasture','wool','wool',4],['pasture','milk','milk',9],
    ['coop','eggs','eggs',5],['plot1','dairy_milk','milk',9],
  ]) {
    const {R,time} = sample();
    time(3);
    R.load(JSON.parse(JSON.stringify(R.serialize())));
    assert.equal(livestock(R,site).welfare,68);
    assert.match(make(R,site,job,'player'),new RegExp(qty+' ×'));
    assert.equal(R.stock(site,item),qty);
    time(6);
    assert.match(reason(R,site,job),/Feed/);
    const feed = R.type(site)+'_feed';
    const before = R.serialize();
    assert.equal(make(R,site,feed,'player'),null);
    assert.deepEqual(R.s,before);
    put(R,site,'wheat',2,'farm');
    R.s.production.equipment[site]=0;
    assert.ok(make(R,site,feed,'player'));
    assert.equal(livestock(R,site).welfare,40);
    assert.equal(make(R,site,feed,'player'),null);
    assert.equal(R.stock(site,'wheat'),1);
    assert.match(reason(R,site,job),/Equipment/);
    put(R,site,'tools',1,'garage');
    assert.ok(make(R,site,'repair','player'));
    assert.ok(make(R,site,job,'player'));
    assert.equal(R.s.production.batches[site].at(-1).source,site+' ← farm');
  }
});

test('Only completed work builds experience and a trusted handover. Each wage has one payer',()=>{
  const {R,senior,junior,time,ledger,list,memories} = sample();
  senior.age = 62;
  junior.kin = {parents:[senior.id]};
  const pay = n=>R.produce('pasture','pasture_feed',n,'local',true);
  put(R,'pasture','wheat',4,'farm');
  const start = R.balance('pasture'), wages = ledger.balance(junior.id);
  for (let day=1;day<=3;day++) {
    time(day);
    assert.ok(pay(senior));
  }
  assert.equal(farmSkill(R,senior.id).skill,3);
  assert.equal(farmFit(R,'pasture',junior),5);
  assert.equal(farmFit(R,'pasture',list[2]),0);
  list[2].rel.set(senior.id,{aff:20});
  assert.equal(farmFit(R,'pasture',list[2]),5);
  assert.equal(farmFit(R,'coop',junior),0);
  assert.ok(!pay(junior));
  assert.equal(farmSkill(R,junior.id),null);
  R.load(JSON.parse(JSON.stringify(R.serialize())));
  time(4);
  assert.ok(pay(junior));
  assert.deepEqual(farmSkill(R,junior.id),{skill:2,shifts:1,lessons:1,mentor:senior.id,site:'pasture'});
  assert.equal(livestock(R,'pasture').carer,junior.id);
  for (const n of [junior,senior]) assert.ok(memories.some(([id,text])=>id===n.id && text.includes('handover')));
  assert.equal(R.balance('pasture'),start-16);
  assert.equal(ledger.balance(junior.id),wages+4);
  assert.equal(ledger.audit().drift,0);
});

test('Late arrivals learn by practice alone and skill improves recovery',()=>{
  const {R,senior,junior,time} = sample();
  senior.age=65;
  senior.kin={children:[junior.id]};
  put(R,'coop','wheat',4,'farm');
  put(R,'pasture','wheat',1,'farm');
  for (let day=1;day<=3;day++) {
    time(day);
    assert.ok(make(R,'coop','coop_feed',senior.id));
  }
  time(8);
  assert.ok(make(R,'coop','coop_feed',junior.id));
  assert.equal(farmSkill(R,junior.id).lessons,0);
  assert.ok(make(R,'pasture','pasture_feed',senior.id));
  assert.equal(livestock(R,'coop').welfare,40);
  assert.equal(livestock(R,'pasture').welfare,46);
});

test('A missed local harvest leaves the coop able to buy feed from the depot',()=>{
  const {R,time,ledger} = sample();
  R.list = R.sites().filter(s=>s.id==='coop');
  const start = R.balance('coop'), seller = ledger.balance('outside');
  orders(R);
  assert.equal(R.s.loads.length,0);
  time(1,16);
  orders(R);
  const [load] = R.s.loads;
  assert.equal(load.from,'outside');
  assert.equal(load.item,'wheat');
  assert.equal(R.balance('coop'),start);
  time(1,20);
  orders(R);
  assert.equal(R.balance('coop'),start-load.price);
  assert.equal(ledger.balance('outside'),Math.round((seller+load.price)*100)/100);
  assert.ok(make(R,'coop','coop_feed','player'));
  assert.equal(R.stock('coop','wheat'),load.qty-1);
  assert.equal(ledger.audit().drift,0);
});
