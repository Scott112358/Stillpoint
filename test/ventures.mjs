import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import { exchangePayments } from '../src/ui/ledger-pages.js';
import { Ledger } from '../src/econ/ledger.js';
import { Ventures } from '../src/econ/ventures.js';
import { TRADES,kinds } from '../src/econ/trades.js';

function village(count=12,seed=5) {
  const people=Array.from({length:count},(_,i)=>({id:'n'+i,name:'Resident '+i,first:'R'+i,age:22+i%45,
    role:'townsfolk',jobKey:i===4?'banker':'jobless',home:'res_'+i,at:'res_'+i,traits:['curious'],rngSeed:i+seed,
    life:{drives:true,happy:.55,hobbies:['gardening'],today:{},health:.9,bike:true},needs:{energy:.5,stress:.6},
    plan:[],position:{x:8,z:3},rel:new Map()}));
  const homes=new Map(people.map(n=>[n.home,{id:n.home,car:true,members:[n.id],pantry:{food:3},wear:{[n.id]:.95}}]));
  const time={day:1,hour:10,worldSeconds:36000,clockString:()=>'10:00'};
  const news=[],mem=[],ctx={time,bus:new bus.constructor(),player:{stats:{money:40},addMoney(n){this.stats.money+=n;}},
    library:{loans:{open:()=>false},byAuthor:()=>[],computerReady:()=>false},
    minds:{add:(id,item)=>mem.push({id,...item})},lives:{divert:()=>true,mess:()=>.8},npcs:{list:people}};
  const L=new Ledger(ctx);
  for(const n of people)L.open(n.id,'npc',n.name,500);
  for(const id of ['bank','newsagent','council'])L.open(id,'business',id,2500);
  L.seal(count);
  const E={ctx,clock:time,ledger:L,npc:id=>people.find(n=>n.id===id),npcList:()=>people,
    market:{state:{},afford:n=>({cash:L.balance(n.id),buffer:20})},supply:{shops:new Map()},
    households:{of:id=>homes.get(E.npc(id)?.home),map:homes,get:id=>homes.get(id)},
    trade:{report:(id,k,text)=>news.push({id,k,text}),closed:()=>false},homeName:id=>id};
  const V=E.ventures=new Ventures(E);
  const open=(kind,n)=>{V.people.learn(n,kind,'the library');return V.capital.open(n,kind,V.capital.quote(n,kind));};
  const simulate=(fn)=>{ctx.brain={online:true,ask:async q=>{
    const rows=JSON.parse(q.messages[0].content);
    return {json:{choices:rows.map((x,row)=>({row,pick:fn(x),reason:x.reasons[0]}))}};
  }};};
  return {V,E,L,people,news,mem,time,ctx,open,simulate};
}

test('no opening firms, real learning and an autonomous yes or no, protected from stale choices',async()=>{
  const {V,E,L,people:[a,b],ctx,time,simulate}=village();
  assert.deepEqual(V.firms(),[]);
  assert.equal(V.capital.open(a,'coach',{cash:35}),undefined);
  ctx.bus.emit('library:read',{reader:a.id,book:'seed_venture',title:'My First Customer'});
  const kind=Object.keys(V.state.ideas[a.id].known)[0];
  assert.ok(TRADES[kind]);
  simulate(()=>kind);await V.people.consider();assert.equal(V.firms().length,0);
  time.day=2;simulate(()=>'wait');await V.people.consider();assert.equal(V.firms().length,0);
  time.day=7;simulate(()=>kind);await V.people.consider();
  const [f]=V.firms();assert.equal(f.kind,kind);assert.equal(f.owner,a.id);
  assert.equal(L.balance(a.id),500-TRADES[kind].capital);
  assert.equal(L.balance(f.id),TRADES[kind].capital-f.setup);
  for(let i=0;i<25&&!V.state.ideas[b.id];i++){time.day++;ctx.bus.emit('npc:chat',{a,b});}
  assert.ok(V.state.ideas[b.id].known[kind].via.includes(a.name));
  time.day++;let complete;
  ctx.brain.ask=()=>new Promise(resolve=>complete=resolve);
  const pending=V.people.consider();V.load(V.save());
  complete({json:{choices:[{row:0,pick:kind,reason:'income'}]}});await pending;
  assert.equal(V.firms().length,1);assert.equal(L.audit().drift,0);
  V.load();assert.equal(V.firms().length,0);
});
test('a loan uses the lender’s own float and is repaid from trade, protection for household cash',async()=>{
  const {V,L,people:[a,b,c],open,time,simulate}=village();
  const banker=open('banker',b);const start=L.balance(banker.id);
  L.pay(a.id,'outside',430);V.people.learn(a,'gardener','study');
  const quote=V.capital.quote(a,'gardener');assert.equal(quote.backer.amount,28.8);
  simulate(()=>'no');await V.capital.request(a,'gardener',quote);assert.equal(V.firms().length,1);
  simulate(()=>'yes');await V.capital.request(a,'gardener',quote);
  const f=V.people.owns(a.id)[0];assert.equal(f.credit.due,30.24);
  assert.equal(L.balance(banker.id),start-28.8);assert.equal(L.balance(a.id),50.8);
  assert.ok(V.services.order(f,c.id,'gardener').ok);
  V.capital.repay(f,true);assert.equal(f.credit,undefined);
  assert.equal(L.balance(banker.id),start+1.44);
  time.day++;L.pay(f.id,'outside',L.balance(f.id));
  for(let i=0;i<3;i++){V.capital.daily();time.day++;}
  assert.ok(!V.current(f));assert.equal(L.audit().drift,0);
});
test('equity can change hands by mutual agreement and pays the new holder only',async()=>{
  const {V,L,people:[a,b,c,buyer],open,time,simulate}=village();
  const investor=open('investor',b),trader=open('trader',c);
  L.pay(a.id,'outside',440);V.people.learn(a,'coach','study');
  const q=V.capital.quote(a,'coach');assert.equal(q.backer.stake,true);
  simulate(()=>'yes');await V.capital.request(a,'coach',q);
  const [f]=V.people.owns(a.id);assert.equal(f.stake.id,investor.id);
  assert.ok(V.services.order(f,buyer.id,'coach').ok);
  time.day=5;simulate(()=>'pass');await V.capital.market();assert.equal(f.stake.id,investor.id);
  const quote=V.capital.price(f),before=L.balance(investor.id);
  simulate(()=>'trade');await V.capital.market();
  assert.equal(f.stake.id,trader.id);assert.equal(L.balance(investor.id),+(before+quote).toFixed(2));
  const funds=L.balance(trader.id);V.capital.payout(f,10);assert.equal(L.balance(trader.id),+(funds+3).toFixed(2));
  V.inherit(c,null);assert.equal(f.stake.id,'council');
  assert.equal(L.audit().drift,0);
});
test('paid advertising, hiring, unavailable workers, commission and succession persist',async()=>{
  const {V,L,people:[a,b,c],open,time,simulate}=village();
  const f=open('coach',a);
  time.day=2;const start=L.balance('newsagent');
  simulate(()=>'ad');await V.people.manage();
  assert.equal(f.adUntil,5);assert.equal(L.balance('newsagent'),start+3);
  simulate(()=>'accept');await V.people.recruit(f);
  const [helper]=f.staff;assert.ok(helper);
  a.plan=[{s:9,e:16,kind:'work'}];const before=L.balance(helper);
  assert.equal(V.worker(f),helper);
  assert.ok(V.api().order(f.id,'coach').ok);assert.equal(L.balance(helper),before+5.4);
  assert.equal(V.worker(f),null);
  V.load(JSON.parse(JSON.stringify(V.save())));const firm=V.firms()[0];
  assert.equal(V.worker(firm),null);time.hour++;
  assert.equal(V.worker(firm),helper);
  V.inherit(a,helper===b.id?c:b);assert.notEqual(firm.owner,a.id);assert.equal(L.audit().drift,0);
});
test('a chosen app needs a valid computer session and affects customers only when used',async()=>{
  const {V,people:[a,b],time,L,open,simulate,ctx}=village();
  const f=open('developer',a);
  simulate(()=>'basket');
  await V.editions.chooseProject(f);
  assert.equal(f.project,'basket');assert.equal(V.editions.computer(a),false);
  assert.equal(V.view().products.length,0);
  ctx.library.computerReady=()=>true;assert.ok(V.editions.computer(a));
  const p=V.editions.products[0];assert.equal(p.app,'basket');assert.equal(p.period,7);
  assert.ok(V.editions.buy(b.id,p.id).ok);
  assert.equal(V.editions.used(b.id,p.app),false);
  assert.equal(V.editions.use(b.id,p.id),true);assert.equal(V.editions.used(b.id,p.app),true);
  assert.equal(V.editions.use(b.id,p.id),false);
  time.day+=7;V.editions.daily();assert.ok(!V.editions.view(b.id)[0].owned);
  assert.equal(L.audit().drift,0);
});
test('an established operator can branch out without double booking or exceeding two firms',()=>{
  const {V,people:[a,b],open,time,L}=village();
  const garden=open('gardener',a),coach=open('coach',a);
  assert.ok(!open('plumber',a));
  assert.ok(V.services.order(garden,b.id,'gardener').ok);
  assert.equal(V.worker(coach),null);
  time.hour++;a.override={type:'idle'};assert.equal(V.worker(coach),null);
  delete a.override;assert.equal(V.worker(coach),a.id);
  assert.equal(L.audit().drift,0);
});

test('newspaper wholesale and subscription cash flow survive save and a failed renewal',()=>{
  const {V,L,people:[a],open,time}=village();
  const f=open('paper',a);V.editions.daily();
  assert.equal(V.editions.wholesale('newsagent',8,.75),6);
  assert.equal(V.editions.wholesale('newsagent',8,.75),0);
  const p=V.view().products[0];assert.ok(V.api().buy(p.id).ok);
  assert.equal(L.balance('player'),38.5);assert.equal(f.revenue,7.5);
  const data=V.save();V.load(data);time.day++;V.editions.daily();assert.equal(L.balance('player'),37);
  L.pay('player','outside',37);time.day++;V.editions.daily();
  assert.equal(V.view().products[0].owned,false);
  assert.equal(L.audit().drift,0);
});
test('a losing resale moves each price once, with no loss charge or reserve subsidy',async()=>{
  const {V,L,people:[owner,b,c,customer],open,time,simulate}=village();
  const firm=open('coach',owner),first=open('trader',b),second=open('trader',c);
  assert.ok(V.services.order(firm,customer.id,'coach').ok);
  const balances=()=>[owner.id,first.id,second.id,firm.id,'outside'].map(id=>L.bal(id));
  const [start,bid,ask,cash,reserve]=balances(),total=L.grand;
  simulate(()=>'trade');time.day=4;
  await V.capital.market();
  assert.equal(firm.stake.id,first.id);assert.equal(firm.stake.paid,11.03);
  assert.deepEqual(balances(),[start+1103,bid-1103,ask,cash,reserve]);
  assert.equal(L.audit().drift,0);
  // A real £10 expense reduces the resale quote of the 30% stake by £3.
  assert.ok(V.cost(firm,'outside',10,'equipment'));
  const before=balances();
  for(let i=0;i<10;i++)assert.equal(V.capital.price(firm),8.03);
  assert.deepEqual(balances(),before);
  const data=JSON.parse(JSON.stringify({ledger:L.serialize(),ventures:V.save()}));
  L.load(data.ledger);V.load(data.ventures);
  time.day=7;await V.capital.market();
  assert.equal(V.state.firms[firm.id].stake.id,second.id);
  assert.deepEqual(balances(),[start+1103,bid-300,ask-803,cash-1000,reserve+1000]);
  assert.equal(L.grand,total);assert.equal(L.audit().drift,0);
  const [sale,buy]=L.exchange.trades;
  assert.equal(sale.from,second.name);assert.equal(sale.to,first.name);
  assert.equal(buy.from,first.name);assert.equal(buy.to,owner.name);
  assert.equal(sale.cost-sale.pence,300);
  const html=exchangePayments({...L.audit(),exchange:L.exchange});
  assert.match(html,/lost £3.00 on resale/);assert.match(html,/Balanced to the penny/);
  assert.match(html,/Trade reserve/);assert.match(html,/£11.03/);
  assert.equal(data.ledger.exchange.trades.length,1);
});
test('default pays every remaining penny to the lender and cannot reopen the closed firm',async()=>{
  const {V,L,people:[a,b],open,simulate}=village();
  const banker=open('banker',b);
  L.pay(a.id,'outside',430);V.people.learn(a,'gardener','study');
  const principal=L.bal(banker.id),reserve=L.outside;
  simulate(()=>'yes');await V.capital.request(a,'gardener',V.capital.quote(a,'gardener'));
  const f=V.people.owns(a.id)[0];
  assert.equal(L.bal(banker.id),principal-2880);
  assert.equal(L.outside,reserve+2112);assert.equal(L.bal(f.id),2688);
  const ownerCash=L.bal(a.id);
  V.capital.close(f);
  assert.equal(f.credit.due,3.36);
  assert.equal(L.bal(banker.id),principal-2880+2688);
  assert.equal(L.outside,reserve+2112);assert.equal(L.bal(a.id),ownerCash);
  const count=L.exchange.count;
  assert.equal(L.pay(a.id,f.id,5,'late payment'),0);
  assert.equal(L.pay(banker.id,'missing-employee',1,'piecework'),0);
  assert.equal(L.bal(a.id),ownerCash);assert.equal(L.exchange.count,count);
  assert.ok(!L.acc.has(f.id)&&!L.acc.has('missing-employee'));
  assert.equal(L.audit().drift,0);
});
test('old saves start a fresh trail and a missing estate sends the closing balance to the reserve',()=>{
  const {L,V,people:[a],open}=village();
  const f=open('gardener',a);
  const saved=L.serialize();delete saved.exchange;
  L.load(saved);assert.equal(L.exchange.count,0);
  const cash=L.bal(f.id),before=L.outside;
  V.capital.close(f,'missing-estate');
  assert.equal(L.outside,before+cash);
  assert.equal(L.exchange.payments[0].to,'Trade reserve');
  assert.equal(L.audit().drift,0);
  assert.ok(!L.acc.has('missing-estate'));
});

test('eight weeks of optional local trading, no scripted openings, within fixed money supply',()=>{
  const results=[];
  for(const seed of [1,47]){
    const {V,E,L,people,time,news,ctx}=village(36,seed);
    for(let day=1;day<=56;day++){
      time.day=day;time.hour=9;
      const visitor=people[day%people.length];
      V.people.atLibrary(visitor);
      ctx.bus.emit('npc:chat',{a:people[(day+1)%people.length],b:visitor});
      for(const h of [10,11,14,16,17,18,19]){time.hour=h;V.hour(h);}
      if(day===30)V.load(JSON.parse(JSON.stringify(V.save())));
      assert.equal(L.audit().drift,0);
      assert.equal(L.grand,36*8000*100);
      assert.equal(L.townTotal()+L.outside,L.grand);
      assert.ok(L.outside>=0&&[...L.acc.values()].every(a=>Number.isSafeInteger(a.p)&&a.p>=0));
      assert.ok(L.exchange.payments.length<=8&&L.exchange.trades.length<=4);
      assert.ok(people.every(n=>V.people.owns(n.id).length<=2));
      for(const f of V.firms()){
        assert.ok(E.npc(f.owner));assert.ok(L.balance(f.id)>=0);
        assert.ok(!f.staff.includes(f.owner));
      }
    }
    const trades=[...new Set(V.firms().map(f=>f.kind))];
    const sold=V.firms().reduce((v,f)=>v+f.sales,0);
    assert.ok(trades.length>=4&&sold>0);
    results.push(trades);
    console.log('seed',seed,'open',V.firms().length,'kinds',trades.length,'sales',sold,'starts',news.filter(n=>n.k==='startup').length);
  }
  assert.notDeepEqual(results[0],results[1]);
});
