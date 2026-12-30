import test from 'node:test';
import assert from 'node:assert/strict';
import { init as trade } from '../src/npc/trade.js';
import { createInventory } from '../src/player/needs.js';
import { Ledger } from '../src/econ/ledger.js';
import { Aftercare } from '../src/town/aftercare.js';
import { makeU } from '../src/town/util.js';
import { Ambitions } from '../src/lives/ambitions.js';

function village() {
  const listeners={}, bus={on:(k,f)=>(listeners[k]??=[]).push(f),emit:(k,e)=>listeners[k]?.forEach(f=>f(e))};
  const [n,m]=['Bea','Liv'].map(id=>({id,name:id,first:id,age:36,rel:new Map(),needs:{stress:.5},life:{},
    relationshipWithPlayer:20,pocket:[{id:'water',name:'Bottle of water'}],transcript:[{role:'assistant',content:''}]}));
  n.rel.set(m.id,{aff:20});m.rel.set(n.id,{aff:20});
  const p={stats:{money:5,energy:24},addMoney(value){this.stats.money+=value;}};
  const time={day:1,hour:8,worldSeconds:28800,clockString:()=> '08:00'}, ctx={time,player:p,bus,npcs:{list:[n,m],get:id=>[n,m].find(n=>n.id===id)}};
  p.inventory=createInventory(ctx,p);
  const l=new Ledger(ctx);
  l.open(n.id,'npc',n.name,3);l.open(m.id,'npc',m.name,54);
  ctx.econ={pay:l.pay.bind(l),account:id=>({balance:l.balance(id)})};
  const t=trade(ctx), log=[];
  const s={ctx,U:makeU(ctx),record:(k,text)=>log.push([k,text]),state:{variant:1}};
  const c=new Aftercare(s);
  ctx.town={society:{aftercare:c}};
  const day=d=>{time.day=d;time.worldSeconds=(d-1)*86400+28800;c.tick();};
  const ask=(action,text='Can I have a bottle of water?')=>{
    const out={ai:true,say:'Of course',action};t.resolve(n,text,out);return out;
  };
  return {ctx,t,p,n,m,bus,s,c,l,day,log,ask};
}
test('older gifts recover a usable bottle without converting unrelated souvenirs',()=>{
  const {p}=village();
  p.inventory.load([{id:'gift_bea_17',name:'A bottle of water'}, {id:'gift_bea_18',name:'Water colour sketch'}, {id:'water',qty:2}]);
  assert.equal(p.inventory.count('water'),3);
  assert.equal(typeof p.inventory.get('water').use,'function');
  assert.ok(p.inventory.has('gift_bea_18'));
});
test('a direct memory of recent harm blocks a gift even with a positive relationship',()=>{
  const {ctx,ask,p}=village();
  ctx.minds={recall:()=>[{kind:'crime',day:1,source:'self'}]};
  ask('give_item:water');assert.equal(p.inventory.count('water'),0);
  ctx.time.day=5;ask('give_item:water');assert.equal(p.inventory.count('water'),1);
});
test('catalogue gift survives saving and drinking it consumes exactly one',()=>{
  const {ask,p,n,t,bus}=village();
  let drinks=0;bus.on('player:eat',({item})=>{if(item.id==='water')drinks++;});
  ask('give_item:water');const save=JSON.parse(JSON.stringify([t.serialize(),p.inventory.serialize()]));
  t.load(save[0]);p.inventory.load(save[1]);
  assert.equal(t.contents(n).length,0);
  ask('give_item:water');assert.equal(p.inventory.count('water'),1);
  assert.ok(p.inventory.use('water'));assert.equal(drinks,1);assert.equal(p.inventory.count('water'),0);
});
test('sale requires consent, moves real money, can be declined and cannot replay',()=>{
  const {ask,p,n,t,l}=village();
  ask('sell_item:water');t.answer(n,'No thanks');assert.equal(p.stats.money,5);
  ask('sell_item:water');assert.equal(p.inventory.count('water'),0);
  t.answer(n,'Yes please');t.answer(n,'Yes please');
  assert.equal(p.stats.money,4);assert.equal(l.balance(n.id),4);assert.equal(p.inventory.count('water'),1);
  assert.ok(t.give(n,'water'));assert.equal(p.inventory.count('water'),0);
  assert.ok(t.take(n,'water'));assert.equal(t.take(n,'water'),false);
});

test('a spoken offer cannot imply handover, override the quote, cross a wall or sell reserved goods',()=>{
  const {ask,t,n,p,ctx,l}=village();
  n.position={x:0,z:0};p.position={x:0,z:1};
  const offer={say:'Here you go, you paid me a fiver.',action:'sell_item:water',ai:true};
  t.resolve(n,'Could you sell me a bottle of water?',offer);
  assert.doesNotMatch(offer.say,/here you go|paid/i);
  assert.match(offer.say,/£1\.00\?/);
  assert.match(t.answer(n,'Yes £0.01').say,/Nothing charged/);
  assert.equal(n.receipts[0].kind,'expired');
  ask('sell_item:water');p.position.z=4;t.answer(n,'yes');
  p.position.z=1;ctx.world={isIndoors:(x,z)=>z?'house':null};
  ask('give_item:water');ask('sell_item:water');t.answer(n,'yes');
  ctx.world=null;
  ask('give_item:water','Can I have two bottles of water?');
  ask('give_item:water','Can I have water and an apple?');
  ask('sell_item:water');n.pocket[0].commitment='reserved';t.answer(n,'yes');
  assert.equal(p.inventory.count('water'),0);
  assert.equal(l.balance('player'),5);assert.equal(l.balance(n.id),3);
  delete n.pocket[0].commitment;
  ask('sell_item:water');
  assert.match(t.answer(n,'Yes £1.00').say,/£1\.00 paid/);
  assert.equal(p.inventory.count('water'),1);
  assert.equal(l.balance('player'),4);assert.equal(l.balance(n.id),4);
  assert.equal(n.receipts[0].kind,'sale');
  assert.match(n.receipts[0].line,/paid £1\.00/);
  assert.ok(!n.receipts.some(r=>r.kind==='offer'));
});
test('mismatched, unasked, unaffordable and expired actions cannot conjure goods',()=>{
  const {ask,p,n,t}=village();
  ask('give_item:apple');ask('give_item:water','Where can I buy water?');
  ask('sell_item:water');t.close(n);t.answer(n,'yes');
  assert.equal(p.stats.money,5);
  p.stats.money=0;ask('sell_item:water');t.answer(n,'yes');
  assert.equal(t.contents(n)[0].qty,1);assert.equal(p.inventory.count('water'),0);
});
test('after an assault, a friend can lend, then be repaid after a reload',()=>{
  const {s,c,n,m,day,bus,l,log}=village();
  bus.emit('justice:crime',{kind:'assault',victim:n.id,offender:'player'});
  day(2);day(2);assert.equal(l.balance(n.id),9);assert.equal(l.balance(m.id),48);
  s.state=structuredClone(s.state);assert.match(c.fact(n.id),/owe Liv/);
  l.pay('outside',n.id,12,'shift');day(5);
  assert.equal(l.balance(m.id),54);assert.equal(c.data.loans.length,0);
  assert.deepEqual(log.map(([k])=>k),['setback','support','repayment']);
  assert.ok(s.U.aff(n.id,m.id)>25);
});
test('missed payment changes the next goal and strains the friendship without creating money',()=>{
  const {c,n,m,day,bus,l,s,ctx}=village();
  bus.emit('lives:admitted',{npc:n.id});day(2);day(5);
  assert.ok(c.motive(n.id,'newjob'));assert.equal(c.data.loans.length,1);
  const a=Object.create(Ambitions.prototype);a.S={ctx};
  assert.ok(a.motive(n,'newjob'));
  day(8);assert.equal(c.data.loans.length,0);assert.ok(s.U.aff(n.id,m.id)<20);
  assert.equal(l.balance(n.id)+l.balance(m.id),57);
});
test('success only spreads to a friend after a conversation and inspiration expires',()=>{
  const {c,n,m,bus,day}=village();
  bus.emit('lives:ambition',{npc:n.id,result:'done',id:'bake'});
  assert.ok(c.motive(n.id,'stall'));assert.equal(c.motive(m.id,'bake'),'');
  bus.emit('npc:chat',{a:n,b:m,lines:['one','two']});
  assert.ok(c.motive(m.id,'bake'));day(24);assert.equal(c.motive(m.id,'bake'),'');
});
