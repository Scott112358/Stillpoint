import {test} from 'node:test';
import assert from 'node:assert/strict';
import { Pensions } from '../src/econ/pensions.js';
import { Ledger } from '../src/econ/ledger.js';
import { Households } from '../src/econ/households.js';

function fixture(){
  const clock={day:1,hour:9,clockString:()=>''};
  const ctx={time:clock},ledger=new Ledger(ctx);
  const people=[['Grace',66,'retired'],['Dai',71,'lifeboatvol'],['Bob',64,'retired'],['Sarah',65,'office']]
    .map(([id,age,jobKey])=>({id,name:id,age,jobKey,role:'townsfolk',home:'h',life:{health:.8}}));
  const E={ctx,clock,npc:id=>people.find(n=>n.id===id),npcList:()=>people,ledger,livesReal:()=>false,earns:()=>true,
    education:{reserved:()=>false},api:{ownedBy:()=>false},trade:{report(){}},shockActive:()=>false,powerTariff:1};
  ctx.lives={changeTrade(n,k){n.jobKey=k;}};
  for(const n of people)ledger.open(n.id,'npc',n.name);
  ledger.seal(people.length);
  E.pensions=new Pensions(E);
  E.households=new Households(E);
  E.households.build(people,()=>.5);
  return {E,ledger,people,P:E.pensions,clock};
}
test('one state pension per day including volunteers, reduced entitlement and the birthday increase',()=>{
  const {E,ledger,people,P,clock}=fixture();
  P.pay(people[1]);P.daily();P.load(P.s);P.daily();
  assert.deepEqual(people.map(n=>ledger.balance(n.id)),[32,32,24,0]);
  E.households.stipends(E.households.get('h'));
  assert.deepEqual(people.map(n=>ledger.balance(n.id)),[32,46,24,0]);
  people[2].age=66;clock.day++;
  P.daily();assert.equal(ledger.balance('Bob'),56);
  assert.equal(P.view().budget,96);assert.equal(ledger.audit().drift,0);
});
test('a dry state reserve carries unpaid pensions forward and honours the estate',()=>{
  const {ledger,people,P,clock}=fixture();
  ledger.open('safe','public','Savings');
  ledger.pay('outside','safe',ledger.balance('outside')-1,'reserve test');
  P.daily();assert.equal(P.view().due,87);
  assert.equal(ledger.balance('Grace'),1);
  P.inherit('Grace','Sarah');people[0].life.dead=true;
  clock.day++;ledger.pay('safe','outside',400,'reserve test');
  P.daily();P.daily();
  assert.equal(P.view().due,0);assert.equal(ledger.balance('Sarah'),31);
  assert.equal(ledger.balance('Dai'),64);assert.equal(ledger.audit().drift,0);
});
test('an eligible worker can retire by choice before 66 and receives the reduced income',()=>{
  const {P,ledger,people}=fixture();
  ledger.pay('outside','Sarah',3000,'saved wages');
  P.review();assert.equal(people[3].jobKey,'retired');P.daily();
  assert.equal(ledger.balance('Sarah'),3024);
  assert.equal(ledger.audit().drift,0);
});
