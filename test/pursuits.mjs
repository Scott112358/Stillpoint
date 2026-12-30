import { test } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/pursuits/index.js';
import { Ledger } from '../src/econ/ledger.js';

function game(){
  const answers=[], p={stats:{money:42.50,hunger:90,energy:90,mood:65},addMoney(x){this.stats.money+=x;},position:{x:0,z:0}};
  const time={day:1,hour:10,worldSeconds:36000,clockString:()=> '10:00'};
  const ui={showChoice:async({options})=>{
    const v=answers.shift();
    assert.ok(options.some(o=>o.value===v),'Missing choice '+v);
    return v;
  },toast(){},waitUntil:async t=>{time.worldSeconds=t;time.hour=t/3600;return {reached:true};}};
  const ctx={player:p,time,ui,layout:{place:id=>({name:id})},life:{pets:{dogSp:{used:1,N:20}},attachDogTo:()=>({})},
    world:{doorOf:()=>({x:0,z:0})}};
  const l=new Ledger(ctx);
  for(const k of ['cafe','vet','gym','council'])l.open(k,'shop',k,100);
  ctx.econ={pay:l.pay.bind(l),inHours:()=>true};
  const sim=init(ctx);
  const choose=async(...items)=>{answers.push(...items);await sim.menu();assert.equal(answers.length,0);};
  return {sim,p,l,choose,time};
}

test('a shift pays real wages once, a library course survives saving',async()=>{
  const {choose,sim,p,l}=game();
  await choose('work','apply','barista');
  await choose('work','shift',2,0);
  assert.equal(l.balance('cafe'),77);assert.equal(sim.serialize().work.paid,18.86);
  assert.equal(+p.stats.money.toFixed(2),61.36);
  await choose('work','shift');assert.equal(l.balance('cafe'),77);
  await choose('study','barista',true,0);
  const s=sim.serialize();sim.load(null);assert.equal(sim.serialize().work.job,null);
  sim.load(s);assert.deepEqual(sim.serialize().work.courses,['barista']);
});
test('dog needs and bicycle ownership survive a slot change',async()=>{
  const {choose,sim,p,l,time}=game();
  await choose('dog',0);assert.equal(l.balance('vet'),124);
  time.worldSeconds+=7200;sim.update(1);
  const before=sim.serialize().dog.food;
  await choose('dog','feed');assert.ok(sim.serialize().dog.food>before);
  await choose('bike',true);await choose('bike');assert.equal(sim.cycling,true);
  assert.equal(p.stats.money,.5);
  const s=sim.serialize();sim.load(null);assert.equal(sim.serialize().dog,null);
  sim.load(s);assert.ok(sim.serialize().dog);assert.ok(sim.cycling);
});
