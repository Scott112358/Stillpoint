import assert from 'node:assert/strict';
import test from 'node:test';
import { Ledger } from '../src/econ/ledger.js';
import { Market } from '../src/econ/market.js';
import { Households } from '../src/econ/households.js';

function village(){
  const people=[
    {id:'a',home:'Pier',jobKey:'office',age:40,name:'Asha'},
    {id:'b',home:'Parade',jobKey:'office',age:50,name:'Ben'}
  ];
  const ctx={time:{day:1,clockString:()=> '12:00'},generations:{homes:['Pier','Parade','Bay']}};
  const L=new Ledger(ctx);
  const E={ctx,clock:ctx.time,ledger:L,npc:id=>people.find(n=>n.id===id),npcList:()=>people,
    powerTariff:1,shockActive:()=>false,earns:()=>true,homeName:id=>id,emit:()=>{},stats:{arrears:0},
    trade:{report:(id,kind,text)=>L.note(kind,text)}};
  const H=E.households=new Households(E);
  for(const n of people){L.open(n.id,'npc',n.name,3500);H.join(n);}
  L.open('bank','org','Bank',10000);L.open('council','org','Council');L.open('power','org','Power');L.seal(10);
  const U=(E.market=new Market(E)).living,M=U.mortgages;
  function days(k){for(let i=0;i<k;i++){E.clock.day++;M.charge();assert.equal(L.audit().drift,0);}}
  return {E,L,H,U,M,days,a:people[0],b:people[1]};
}

test('a private commission can transfer to a consenting tenant, paying the vendor in full',async()=>{
  const {M,L,H,E}=village();
  assert.ok(M.commission('Pier','private','b'));
  assert.equal(M.commission('Pier','private','a'),false);
  assert.equal(M.buy('Pier','a'),false);
  const seen=[];
  E.ctx.brain={online:true,async ask({messages}){
    const row=JSON.parse(messages[0].content)[0];
    seen.push(row.question);
    const pick=seen.length===1?'buy':'sell';
    return {json:{choices:[{row:0,pick,reason:pick==='buy'?'security':'cash'}]}};
  }};
  E.clock.day=17;
  E.ctx.generations.moves={busy:id=>id==='Parade'};
  await M.review();
  assert.equal(seen.length,2);
  assert.equal(M.quote('Pier').owner,'a');
  assert.equal(M.quote('Pier').debt,1196);
  assert.equal(L.balance('b'),3500+1495);
  assert.equal(L.balance('a'),3500-299);
  assert.equal(L.balance('bank'),10000-1196);
  assert.equal(H.bill(H.get('Pier')).mortgage,7.18);
  assert.equal(L.audit().drift,0);
});

test('a declined offer or a late change to the deed never spends the deposit',async()=>{
  for(const action of ['refuse','move','cash']){
    const {M,L,a,E}=village();
    M.commission('Pier','split','b');
    E.ctx.generations.moves={busy:id=>id==='Parade'};
    E.clock.day=20;
    let count=0;
    E.ctx.brain={online:true,async ask(){
      if(!count++)return {json:{choices:[{row:0,pick:'buy',reason:'security'}]}};
      if(action==='move')a.home='Bay';
      if(action==='cash')L.pay('bank','outside',9999);
      return {json:{choices:[{row:0,pick:action==='refuse'?'keep':'sell',reason:'income'}]}};
    }};
    await M.review();
    assert.equal(count,2);
    assert.equal(M.quote('Pier').owner,'b');
    assert.equal(L.balance('b'),3500);
    assert.equal(L.balance('a'),3500);
    assert.equal(L.audit().drift,0);
  }
});

test('protected homes pay reduced rent to the council and shelters avoid new bills',()=>{
  for(const [kind,fraction] of [['social',.55],['retirement',.75],['temporary',0]]){
    const {M,L,H,E}=village();
    const home=H.get('Pier');
    const standard=H.bill(home).rent;
    E.ctx.town={council:{tenure:id=>id==='Pier'?{kind}:undefined}};
    E.ctx.generations.moves={shelter:id=>kind==='temporary'&&id==='Pier'};
    assert.equal(M.buy('Pier','a'),false);
    const charge=H.bill(home);
    assert.equal(charge.rent,Math.round(standard*100*fraction)/100);
    if(!fraction)assert.equal(charge.total,0);
    H.charge(home);
    assert.equal(L.bal('council'),Math.round((charge.rent+charge.councilTax)*100));
    assert.equal(L.balance('bank'),10000);
    assert.equal(M.view().publicRentals,fraction?1:0);
    assert.equal(L.audit().drift,0);
  }
});
