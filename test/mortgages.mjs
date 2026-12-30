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
test('vendor mortgage settles only deposit, collects once per day, pays off and survives reload',()=>{
  const {M,L,E,days}=village();
  assert.equal(M.quote('Pier').price,1495);
  assert.equal(M.buy('Pier','b'),false);
  assert.equal(M.buy('Pier','a'),true);
  assert.equal(M.buy('Pier','a'),false);
  M.charge();
  assert.equal(L.balance('a'),3201);assert.equal(L.balance('bank'),10299);
  assert.equal(M.quote('Pier').debt,1196);
  assert.equal(M.quote('Pier').daily,7.18);
  const saved=E.market.save();E.market.load(saved);
  days(1);M.charge();
  assert.equal(L.balance('a'),3193.82);assert.equal(L.balance('bank'),10306.18);
  assert.equal(M.quote('Pier').debt,1189.42);
  days(180);assert.ok(M.quote('Pier').debt>0);
  days(1);assert.equal(M.quote('Pier').debt,0);
  assert.equal(M.view().ownerOccupied,1);assert.equal(M.view().bankRentals,2);
  assert.equal(M.view().mortgaged,0);
  assert.equal(L.bal('a')+L.bal('bank'),1350000);
});
test('equity draw is bounded by collateral and actual cash, sale pays net proceeds once',()=>{
  const {M,L,days}=village();
  M.buy('Pier','a');assert.equal(M.release('Pier','a',1),false);
  days(90);
  const q=M.quote('Pier');
  for(const amount of [0,-1,NaN,Infinity,.001,q.release+.01])assert.equal(M.release('Pier','a',amount),false);
  assert.equal(M.release('Pier','b',1),false);
  const owner=L.bal('a'),bank=L.bal('bank');
  assert.equal(M.release('Pier','a',100),true);
  assert.equal(L.bal('a'),owner+10000);assert.equal(L.bal('bank'),bank-10000);
  assert.equal(M.quote('Pier').debt,Math.round((q.debt+100)*100)/100);
  assert.equal(M.sell('Pier','b'),false);
  assert.equal(M.sell('Pier','a'),true);assert.equal(M.sell('Pier','a'),false);
  assert.equal(L.bal('a'),owner+Math.round(q.equity*100));
  assert.equal(L.bal('bank'),bank-Math.round(q.equity*100));
  assert.equal(M.quote('Pier').owner,'bank');assert.equal(L.audit().drift,0);
});
test('bank shortage blocks purchase, release and buyback without changing title',()=>{
  const {M,L,days}=village();
  L.pay('bank','outside',10000);
  assert.equal(M.buy('Pier','a'),false);
  L.pay('outside','bank',10000);M.buy('Pier','a');days(90);
  L.pay('bank','outside',L.balance('bank'));
  const before=L.bal('a');
  assert.equal(M.release('Pier','a',1),false);
  assert.equal(M.sell('Pier','a'),false);assert.equal(M.quote('Pier').owner,'a');
  assert.equal(L.bal('a'),before);assert.equal(L.audit().drift,0);
});
test('partial payments count principal once, catch-up cures default and eventual buyback preserves equity',()=>{
  const {M,L,days}=village();M.buy('Pier','a');
  L.pay('a','outside',3200);
  days(1);assert.equal(M.quote('Pier').overdue,6.18);assert.equal(M.quote('Pier').debt,1195.6);
  L.pay('outside','a',13.36);days(1);
  assert.equal(M.quote('Pier').overdue,0);assert.equal(L.bal('a'),0);
  days(13);assert.equal(M.quote('Pier').owner,'a');
  const before=L.bal('bank'),equity=M.quote('Pier').equity;
  days(1);assert.equal(M.quote('Pier').owner,'bank');
  assert.equal(L.bal('a'),Math.round(equity*100)-59);
  assert.equal(L.bal('bank'),before-L.bal('a'));
});
test('the inherited deed carries its loan, even for an owner living elsewhere',()=>{
  const {U,M,L,a,b,days}=village();M.buy('Pier','a');U.inherit(a,b);days(1);
  assert.equal(M.view().privateRentals,1);
  assert.equal(M.quote('Pier').owner,'b');assert.equal(M.quote('Pier').debt,1189.42);
  assert.equal(L.balance('b'),3492.82);assert.equal(L.balance('a'),3201);
  U.inherit(b,null);assert.equal(M.quote('Pier').owner,'bank');assert.equal(L.audit().drift,0);
});
test('temporary occupancy, low income, arrears and an obsolete AI reply do not commit a purchase',async()=>{
  const {E,M,L,a,H}=village();
  E.ctx.generations.moves={busy:()=>true};assert.equal(M.buy('Pier','a'),false);
  E.ctx.generations.moves=null;
  a.jobKey='jobless';assert.equal(M.buy('Pier','a'),false);a.jobKey='office';
  H.get('Pier').arrears=1;assert.equal(M.buy('Pier','a'),false);H.get('Pier').arrears=0;
  const reply={json:{choices:[{row:0,pick:'buy',reason:'family'}]}};
  E.ctx.brain={online:true,ask:async()=>reply};
  const pending=M.review();E.clock.day++;await pending;
  assert.equal(M.view().mortgaged,0);
  E.clock.day+=3;await M.review();assert.equal(M.view().mortgaged,1);
  assert.equal(M.view().history[0].via,'ai');assert.equal(M.view().history[0].reason,'family');
  assert.equal(L.audit().drift,0);
});
test('the same home passes from bank rental to owner, then back to rent without charging twice',()=>{
  const {H,L,M,E}=village(),h=H.get('Pier');
  const verify=(rent,mortgage,bankGain)=>{
    const b=H.bill(h),bank=L.bal('bank'),owner=L.bal('a'),reserve=L.outside;
    assert.equal(b.rent,rent);assert.equal(b.mortgage,mortgage);
    E.clock.day++;H.charge(h);M.charge();
    assert.equal(owner-L.bal('a'),Math.round(b.total*100));
    assert.equal(L.bal('bank')-bank,bankGain);assert.equal(L.outside-reserve,1495);
    assert.equal(L.audit().drift,0);
  };
  verify(23,0,805);
  assert.equal(M.buy('Pier','a'),true);verify(14.95,7.18,718);
  assert.equal(M.sell('Pier','a'),true);verify(23,0,805);
});
test('arrears pass to a landlord’s estate and a minor inherits without charges until adulthood',()=>{
  const {H,L,U,M,a,b,days}=village(),h=H.get('Parade');
  M.buy('Pier','a');b.age=17;
  h.debts=[['a',150],['outside',65]];h.arrears=2.15;
  const pier=H.get('Pier');pier.debts=[['a',123]];pier.arrears=1.23;
  U.inherit(a,b);days(3);
  assert.deepEqual(h.debts,[['outside',65]]);assert.equal(h.arrears,.65);
  assert.deepEqual(pier.debts,[['b',123]]);assert.equal(pier.arrears,1.23);
  assert.equal(M.quote('Pier').daily,0);assert.equal(L.balance('b'),3500);
  b.age=18;days(1);assert.equal(L.balance('b'),3492.82);
  U.state.homes.Pier.owner='missing';days(1);
  assert.equal(M.quote('Pier').owner,'bank');
});
test('a borrower can choose equity release, then decline or accept a voluntary sale',async()=>{
  const {M,E,L,days,b}=village();b.jobKey='jobless';
  M.buy('Pier','a');days(90);
  let pick='release';
  E.ctx.brain={online:true,ask:async req=>{
    const [row]=JSON.parse(req.messages[0].content);
    assert.ok(row.options[pick]);
    if(pick==='release')assert.ok(row.details.firstDailyPayment>0);
    return {json:{choices:[{row:0,pick,reason:'family'}]}};
  }};
  const bank=L.bal('bank');await M.review();
  assert.equal(M.view().history[0].kind,'release');assert.equal(L.bal('bank'),bank-(89700-(119600-90*658)));
  days(17);pick='wait';await M.review();assert.equal(M.quote('Pier').owner,'a');
  days(17);pick='sell';await M.review();assert.equal(M.quote('Pier').owner,'bank');
  assert.equal(M.view().history[0].via,'ai');assert.equal(L.audit().drift,0);
});

test('a recent purchase does not silence the owner until repossession after a missed instalment',async()=>{
  const {M,E,L,days}=village();
  assert.ok(M.buy('Pier','a'));
  L.pay('a','outside',L.balance('a'),'other expenses');
  days(1);
  assert.ok(M.quote('Pier').overdue>0);
  let decision;
  E.ctx.brain={online:true,ask:async q=>{
    decision=JSON.parse(q.messages[0].content)[0];
    return {json:{choices:[{row:0,pick:'sell',reason:'bills'}]}};
  }};
  await M.review();
  assert.ok(decision.options.sell);
  assert.equal(M.quote('Pier').owner,'bank');
  assert.equal(M.view().history[0].via,'ai');
  assert.equal(L.audit().drift,0);
});

