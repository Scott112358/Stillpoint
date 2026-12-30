import assert from 'node:assert/strict';
import test from 'node:test';
import { makeRng } from '../src/core/rng.js';
import { Market } from '../src/econ/market.js';
import { Ledger } from '../src/econ/ledger.js';
import { Businesses } from '../src/econ/business.js';
import { Households } from '../src/econ/households.js';
import { Payroll } from '../src/econ/payroll.js';
import { Supply } from '../src/econ/supply.js';
import { Shoppers } from '../src/econ/shoppers.js';
import { SHOPS } from '../src/econ/catalog.js';

function village(){
  const people=[],events=[];
  const ctx={time:{day:1,clockString:()=> '16:00'},player:{stats:{money:42.50}}};
  const L=new Ledger(ctx);
  const E={ctx,ledger:L,powerTariff:1,clock:{hour:16,day:1,wd:0},weather:'clear',
    stats:{wages:0,priceMoves:0},rng:makeRng(19),itemName:id=>id,itemLower:id=>id,
    emit:(event,data)=>events.push({event,...data}),homeName:id=>id,orgName:id=>id,
    npcList:()=>people,npc:id=>people.find(n=>n.id===id),livesReal:()=>false,
    shockActive:k=>E.supply.shocks.some(x=>x.kind===k)};
  for(const id of Object.keys(SHOPS))L.open(id,'business',id,2300);
  for(const id of ['power','council'])L.open(id,'org',id,500);
  E.trade=new Businesses(E);E.supply=new Supply(E);E.payroll=new Payroll(E);E.households=new Households(E);
  const add=(id,jobKey,balance)=>{
    const n={id,name:id,first:id,at:'supermarket',age:35,role:'townsfolk',traits:[],look:{},home:id+' home',jobKey,life:{}};
    people.push(n);L.open(id,'npc',id,balance);E.households.join(n);return n;
  };
  const m=add('manager','smmanager',6200),a=add('Arun','smlate',140),b=add('Emily','smcashier',150);
  E.mon={owners:{manager:id=>id==='supermarket'?m:null}};
  E.buy=(id,shop,item,qty)=>{
    const it=E.supply.item(shop,item);
    if(it.stock<qty||!L.pay(id,shop,it.price*qty,'purchase'))return {ok:false};
    E.supply.take(shop,item,qty,id);
    return {ok:true,unit:it.price};
  };
  const M=E.market=new Market(E);
  L.seal(83);
  return {E,L,M,U:M.living,m,a,b,events};
}
function choose(E,fn){
  E.ctx.brain={online:true,ask:async req=>{
    const rows=JSON.parse(req.messages[0].content);
    return {json:{choices:rows.map((q,row)=>({row,pick:fn(q,row),reason:q.reasons[0]}))}};
  }};
}
test('named village seeds give reproducible but distinct people and leave numeric seeds alone',()=>{
  const draw=s=>[1,2,3,4].map(i=>makeRng(s).fork(i)());
  assert.deepEqual(draw('1987'),draw(1987));
  assert.deepEqual(draw('hedgerow'),draw('hedgerow'));
  assert.notDeepEqual(draw('hedgerow'),draw('harbour'));
  assert.equal(new Set(draw('hedgerow')).size,4);
});
test('weather changes demand by item, distinct local buyers add interest that fades',()=>{
  const {E,M}=village(),S=E.supply;
  const dry=S.demandMult('umbrella');
  E.weather='rain';const first=S.demandMult('umbrella');
  M.hour(11,false);assert.ok(S.demandMult('umbrella')>first&&first>dry);
  E.weather='clear';S.add({kind:'heatwave',until:3});
  assert.ok(S.demandMult('water')>S.demandMult('pint'));
  assert.ok(S.demandMult('bbq')>2);assert.ok(S.demandMult('tea')<1);
  for(let i=0;i<8;i++)M.sold('bbq','player');
  assert.equal(M.buzz('bbq'),0);
  for(let i=0;i<9;i++)M.sold('bbq','npc'+i);
  assert.equal(M.buzz('bbq'),1);
  E.clock.day=4;M.hour(0,false);assert.equal(M.buzz('bbq'),0);
});
test('a poor harvest reduces deliveries and raises affected prices without compounding forever',()=>{
  const {E}=village(),S=E.supply,s=S.shop('supermarket'),it=s.items.get('bread');
  const before=it.price;s.primed=true;it.stock=0;it.sold=it.cap;it.ema=it.cap;
  S.add({kind:'harvest',until:5,items:['bread'],cost:1.24});
  S.deliver(s,1);assert.equal(it.stock,Math.ceil(it.cap*.62));
  assert.ok(it.price>before);assert.equal(S.costMult('food','apple'),1);
  for(let i=0;i<5;i++)S.reprice(s);
  assert.ok(it.mult<1.25);
  const high=it.price;S.expire(6);
  for(let i=0;i<15;i++)S.reprice(s);
  assert.ok(it.price<high);
  assert.equal(E.ledger.audit().drift,0);
});
test('the AI can decline, buy real stock, and influence only a friend who heard about it',async()=>{
  const {E,L,M,a,b}=village();E.weather='rain';
  const line=E.supply.item('supermarket','umbrella'),stock=line.stock;
  choose(E,(_,i)=>i?'skip':'umbrella');
  M.visit(a,a.at);M.visit(b,b.at);await M.flush();
  assert.equal(M.profile(a).last.via,'ai');assert.equal(M.profile(b).last.pick,'skip');
  assert.ok(a.look.umbrella);assert.equal(line.stock,stock-1);
  assert.equal(L.balance(a.id),140-line.price);assert.equal(L.balance(b.id),150);
  M.chat(a,b);assert.equal(M.profile(b).heard.umbrella,undefined);
  b.rel=new Map([[a.id,{aff:25}]]);M.chat(a,b);
  assert.equal(M.profile(b).heard.umbrella.who,a.name);
  const saved=M.save();delete a.look.umbrella;M.load(saved);
  assert.ok(a.look.umbrella);assert.equal(L.audit().drift,0);
});
test('stale orders are cancelled on departure, changes of price and save switching',async()=>{
  const {E,M,a,L}=village();E.weather='rain';choose(E,()=> 'umbrella');
  M.visit(a,a.at);let promise=M.flush();a.at='pub';await promise;
  a.at='supermarket';M.visit(a,a.at);promise=M.flush();E.supply.item(a.at,'umbrella').price++;await promise;
  M.visit(a,a.at);promise=M.flush();M.load();await promise;
  assert.equal(a.look.umbrella,undefined);assert.equal(L.balance(a.id),140);
});
test('a minor cannot be sold beer even if a model asks for it',async()=>{
  const {E,M,a}=village();a.age=17;a.at='pub';
  let opts;choose(E,q=>{opts=q.options;return 'pint';});
  M.visit(a,a.at);await M.flush();
  assert.ok(!opts.pint&&!opts.pair);assert.notEqual(a.pubDrink,'pint');
  assert.equal(E.supply.item('pub','pint').sold,0);
});
test('a joint request can change real wages, survives reload and applies only to this employer',async()=>{
  const {E,M,L,U,a,b,events}=village();
  E.powerTariff=1.35;choose(E,q=>q.options.sign?'sign':'raise');
  await U.review();
  assert.deepEqual(events.filter(e=>e.event==='econ:trade').map(e=>e.kind),['petition','payRise']);
  const before=L.balance('supermarket');
  M.load(M.save());assert.equal(E.payroll.rate('shopassist'),11.5);
  assert.equal(E.payroll.rate(b.jobKey),12.08);assert.equal(E.payroll.wage(b.id,5),60.4);
  assert.equal(L.balance('supermarket'),before-60.4);assert.equal(L.audit().drift,0);
  assert.match(M.fact(a),/agreed higher pay/);
});
test('one signature is private and cannot trigger a pay rise',async()=>{
  const {E,U,events}=village();E.powerTariff=1.35;
  choose(E,(_,row)=>row?'wait':'sign');await U.review();
  assert.equal(events.length,0);assert.equal(U.state.terms.supermarket.rise,0);
});
test('cash awards come from the till, a broke employer cannot promise them',async()=>{
  for(const broke of [false,true]){
    const {E,U,L,a}=village();E.powerTariff=1.35;
    if(broke)L.pay('supermarket','outside',2210,'bills');
    let options;choose(E,q=>{if(q.options.sign)return 'sign';options=q.options;return 'bonus';});
    await U.review();
    assert.equal(!!options.bonus,!broke);assert.equal(!!options.raise,!broke);
    assert.equal(L.balance(a.id),broke?140:155);assert.equal(L.balance('supermarket'),broke?90:2270);
    assert.equal(L.audit().drift,0);
  }
});
test('property costs savings, redirects paid rent without increasing bills and passes to an heir',async()=>{
  const {E,L,U,m,a,b}=village(),h=E.households.of(a.id);
  const before=E.households.bill(h);choose(E,()=> 'buy');await U.listing();
  const deed=U.state.homes[h.id];
  assert.equal(L.balance(m.id),6200-deed.price);
  assert.deepEqual(E.households.bill(h),before);E.households.charge(h);
  assert.equal(L.balance(m.id),6200-deed.price+deed.received);
  assert.ok(deed.received>0);assert.equal(L.balance(a.id),140-before.total);
  U.inherit(m,b);assert.equal(U.landlord(h),b);assert.equal(L.audit().drift,0);
});
test('a declining till can fund a one-off award without promising a permanent rise',async()=>{
  const {E,U}=village();E.powerTariff=1.35;
  E.mon.rows=Array.from({length:7},()=>({s:{supermarket:[0,0,0,0,0,4200]}}));
  let options;
  choose(E,q=>{if(q.options.sign)return 'sign';options=q.options;return 'bonus';});
  await U.review();
  assert.ok(options.bonus);assert.ok(!options.raise);
  assert.equal(U.state.terms.supermarket.rise,0);
});
test('the AI can set an economical grocery plan that expires after three more days',async()=>{
  const {E,M,a}=village();
  E.ctx.brain={online:true,ask:async()=>({json:{choices:[{row:0,pick:'skip',reason:'budget',plan:'economise'}]}})};
  M.visit(a,a.at);await M.flush();
  assert.equal(M.plan(a),'economise');
  assert.equal(M.unitValue(a,{id:'apple',price:.72},2),.36);
  M.load(M.save());assert.equal(M.plan(a),'economise');
  E.clock.day+=4;assert.equal(M.plan(a),null);
});
test('a shop losing money reviews prices before running out of stock or taking a loan',()=>{
  const {E}=village(),s=E.supply.shop('supermarket'),it=s.items.get('water');
  E.mon.rows=Array(7).fill({});E.mon.shopSum=(_,col)=>col===0?800:-180;
  s.primed=true;it.sold=it.cap/2;const price=it.price;
  E.supply.reprice(s);assert.ok(it.price>price);assert.match(it.marketNote,/trading losses/);
});
test('matched day trippers actually buy more umbrellas in rain and water and barbecue boxes in heat',()=>{
  const run=weather=>{
    const {E,L}=village(),shop=E.supply.shop('supermarket');
    E.stats.visitorSpend=0;
    if(weather==='hot')E.supply.add({kind:'heatwave',until:2});
    else E.weather=weather;
    const visitors=new Shoppers(E,makeRng(114));
    for(const it of shop.items.values())it.stock=5000;
    shop.scale=800;
    visitors.visitors('supermarket');
    assert.equal(L.audit().drift,0);
    return Object.fromEntries([...shop.items].map(([id,it])=>[id,it.visSold]));
  };
  const clear=run('clear'),rain=run('rain'),hot=run('hot');
  assert.ok(rain.umbrella>clear.umbrella);
  assert.ok(hot.water>clear.water);
  assert.ok(hot.bbq>clear.bbq);
});

test('rent cap, levy and wage floor move real money and revert without changing contracts',()=>{
  const {E,U,L,m,a,b,events}=village(),h=E.households.of(a.id);
  const rules={};E.ctx.town={policy:{get:k=>rules[k]}};
  U.state.homes[h.id]={owner:m.id,received:0};
  U.state.prices.push({day:1,index:120});
  assert.equal(E.households.bill(h).rent,25.76);
  Object.assign(rules,{rent:'cap',tax:'levy',pay:'floor'});
  const bill=E.households.bill(h);assert.equal(bill.rent,20.7);
  const council=L.balance('council'),owner=L.balance(m.id);
  E.households.charge(h);
  const deed=U.state.homes[h.id];
  assert.equal(deed.levy,1.45);
  assert.equal(L.balance(m.id),owner+deed.received);
  assert.equal(L.balance('council'),council+bill.councilTax+deed.levy);
  assert.equal(L.balance(a.id),140-bill.total);
  assert.equal(E.payroll.wage(b.id,5),62.5);
  assert.equal(events.find(x=>x.pid==='pay:floor').amount,5);
  rules.pay='normal';rules.tax='cut';
  assert.equal(E.payroll.rate(b.jobKey),11.5);
  assert.equal(E.households.bill(h).councilTax,2.2);
  L.pay(a.id,'outside',L.balance(a.id),'empty purse');
  E.households.charge(h);assert.equal(deed.levy,1.45);assert.ok(h.arrears>0);
  assert.equal(L.audit().drift,0);
});

test('a hospital strike preserves overnight shifts and minimum day cover even after illness',()=>{
  const {E,U}=village();
  const staff=['nurseNight','doctor','registrar','nurse','nurse','hca'].map((jobKey,id)=>({jobKey,id,life:{today:{}}}));
  E.ctx.lives={offOn:id=>({works:true,shift:id===0?[19.5,31.5]:[8,18]})};
  const w=U.walkouts;
  assert.deepEqual(w.available('hospital',3,staff).map(n=>n.id),[2,4,5]);
  staff[1].life.today.off=staff[3].life.today.off=true;
  w.roster=()=>staff;
  U.state.terms.hospital={dispute:{stage:'notice',day:3,ids:[2,4,5]}};
  w.plan(3);
  assert.equal(U.state.terms.hospital.dispute.stage,'cancelled');
  assert.ok(staff.every(n=>!n.life.today.strike));
});

test('a refused request needs a fresh majority for a real unpaid strike and can reopen talks',async()=>{
  for(const united of [false,true]){
    const {E,L,U,M,a,b,m,events}=village();E.powerTariff=1.35;
    E.ctx.lives={offOn:()=>({works:true,shift:[9,17]})};
    for(const n of [a,b,m])n.life.today={};
    choose(E,q=>q.options.sign?'sign':'refuse');await U.review();
    const terms=()=>U.state.terms.supermarket;
    assert.equal(terms().dispute.stage,'ballot');
    E.clock.day++;
    choose(E,(q,i)=>united||!i?'strike':'work');
    await U.walkouts.ballot('supermarket',terms());
    if(!united){assert.ok(!terms().dispute);assert.equal(a.life.today.off,undefined);continue;}
    const d=terms().dispute.day;M.load(M.save());U.walkouts.plan(d);
    assert.ok(a.life.today.off&&b.life.today.off);assert.ok(!m.life.today.off);
    E.clock.day=d;U.walkouts.hour(8);U.walkouts.hour(8);
    assert.equal(events.filter(e=>e.kind==='strike').length,1);
    choose(E,()=> 'bonus');U.walkouts.hour(18);await new Promise(r=>setImmediate(r));
    assert.equal(L.balance(b.id),165);assert.ok(!terms().dispute);assert.equal(L.audit().drift,0);
    M.load(M.save());a.life.today={};U.walkouts.plan(d);assert.ok(a.life.today.off);
    a.life.today={};U.walkouts.plan(d+1);assert.ok(!a.life.today.off);
  }
});
