import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeRng } from '../src/core/rng.js';
import { createInventory } from '../src/player/needs.js';
import { playerUmbrella } from '../src/player/umbrella.js';
import { init as trade } from '../src/npc/trade.js';
import { Ledger } from '../src/econ/ledger.js';
import { PlayerSide } from '../src/econ/player.js';
import { Supply } from '../src/econ/supply.js';
import { SHOPS } from '../src/econ/catalog.js';
import { commerce, menuReply } from '../src/npc/service.js';
import { Staffing } from '../src/lives/staffing.js';
import { makeWork, workState } from '../src/pursuits/work.js';

test('a corner shop quote and umbrella sale use shelf stock, not personal possessions',()=>{
  const player={position:{x:2,z:2},stats:{money:12},addMoney(n){this.stats.money+=n;}};
  const vendor={at:'cornershop',inside:true,position:{x:2,z:3},pocket:[]};
  const ctx={player,bus:new EventEmitter(),time:{day:1,hour:10,worldSeconds:36000,clockString:()=> '10:00'},
    npcs:{list:[vendor]},world:{isIndoors:()=> 'cornershop',playerIndoors:'cornershop',weather:'rain'}};
  const L=new Ledger(ctx);
  L.open('cornershop','business','Corner Shop',100);
  L.seal(149);
  const E={ctx,ledger:L,clock:{day:1,hour:10,wd:0},rng:makeRng(18)};
  const s=E.supply=new Supply(E),side=new PlayerSide(E);
  const inv=player.inventory=createInventory(ctx,player);
  ctx.econ={shops:SHOPS,shopItems:id=>side.shopItems(id,{}),isOpen:()=>true,
    staffAt:()=>[vendor],account:id=>({balance:L.balance(id)}),price:s.price.bind(s),stock:s.stockOf.bind(s),
    buy(id,place,item,qty){
      const price=s.price(place,item)*qty;
      assert.equal(L.pay(id,place,price),price);s.take(place,item,qty,id);
      return {ok:true,price};
    }};
  const before=s.stockOf('cornershop','umbrella');
  assert.match(menuReply(ctx,vendor,'How much is your umbrella?').say,/£6\.00/);
  assert.equal(L.bal('player'),1200);
  assert.ok(commerce(ctx,vendor,'Can I buy an umbrella?').ok);
  assert.deepEqual(vendor.pocket,[]);
  assert.equal(s.stockOf('cornershop','umbrella'),before-1);
  assert.equal(L.bal('player'),600);
  assert.equal(L.bal('cornershop'),10600);
  assert.equal(L.audit().drift,0);
  assert.equal(inv.count('umbrella'),1);
  assert.equal(playerUmbrella(ctx),null);
  ctx.world.playerIndoors=null;
  assert.ok(playerUmbrella(ctx));
  inv.use('umbrella');
  inv.load(JSON.parse(JSON.stringify(inv.serialize())));
  assert.equal(playerUmbrella(ctx),null);
  inv.use('umbrella');assert.ok(playerUmbrella(ctx));
  for(const k of ['sitting','carrying','driving','riding','poseOverride']){
    player[k]=true;assert.equal(playerUmbrella(ctx),null,k);player[k]=false;
  }
  ctx.pursuits={cycling:true};assert.equal(playerUmbrella(ctx),null);
  ctx.pursuits.cycling=false;
  ctx.world.weather='clear';assert.equal(playerUmbrella(ctx),null);
  ctx.world.weather='storm';assert.ok(playerUmbrella(ctx));
  inv.remove('umbrella');assert.equal(playerUmbrella(ctx),null);
});

test('going to work never opens a pocket or buys a snack; a real shopping stop can',()=>{
  const n={id:'bea',age:20,rngSeed:1,life:{},role:'townsfolk',goalBlock:{kind:'work',place:'market'}};
  let buys=0;
  const ctx={bus:new EventEmitter(),time:{},rng:makeRng(1),npcs:{list:[n]},
    econ:{shops:SHOPS,account:()=>({balance:12}),spending:()=>{},buy(){buys++;return {ok:true};}}};
  const t=trade(ctx),arrive=()=>ctx.bus.emit('npc:arrived',{place:'market',npc:n});
  arrive();assert.equal(n.pocket,undefined);
  n.pocket=[];arrive();assert.equal(buys,0);
  n.goalBlock.kind='shop';arrive();arrive();
  assert.equal(buys,1);
  const result=()=>t.contents(n).map(x=>[x.id,x.qty]);
  assert.deepEqual(result(),[['apple',1]]);
  t.load(JSON.parse(JSON.stringify(t.serialize())));
  assert.deepEqual(result(),[['apple',1]]);
  assert.equal(n.pocket[0].owner,'bea');
});

test('the bell cannot pull a server away from a delivery or summon someone after closing',()=>{
  const n={at:'cafe',inside:true,position:{x:0,z:0},tableRun:{qty:2}};
  const ctx={world:{interiors:{cafe:{till:{x:0,z:0}}}}};
  const desk=new Staffing({S:{ctx,hour:()=>20,wd:()=>0},roster:()=>[n],hoursOpen:()=>false});
  assert.deepEqual(desk.present('cafe'),[]);
  assert.deepEqual(desk.onPremises('cafe'),[]);
  assert.equal(desk.ring('cafe').coming,null);
  n.tableRun=null;
  assert.deepEqual(desk.present('cafe'),[n]);
  n.hidden=true;n.backUntil=60;
  assert.deepEqual(desk.present('cafe'),[]);
  assert.deepEqual(desk.onPremises('cafe'),[n]);
});

test('a closed counter, a short till or missing staff prevents an unpayable shift',async()=>{
  const work=workState();work.job='barista';
  const time={hour:9,day:1,worldSeconds:32400,clockString:()=> '09:00'};
  const player={stats:{money:2,energy:85,hunger:85},position:{x:1,z:1},addMoney(n){this.stats.money+=n;}};
  const ctx={time,player,world:{isIndoors:()=> 'cafe'}};
  const l=new Ledger(ctx);l.open('cafe','business','Café',2);l.seal(149);
  let state='closed',wait=0;
  ctx.staffing={desk:()=>({state})};
  ctx.econ={account:id=>({balance:l.balance(id)}),pay:l.pay.bind(l)};
  const choices=['shift','shift','shift','shift',1,0];
  const api={ctx,state:{work},visit:()=>true,toast(){},adjust(){},
    pick:async(t,s,rows)=>{const key=choices.shift();assert.ok(rows.some(o=>o.value===key));return key;},
    passTime:async()=>{wait++;time.worldSeconds+=1800;return false;}};
  const jobs=makeWork(api);
  await jobs.menu();state='unstaffed';await jobs.menu();state='staffed';await jobs.menu();
  assert.equal(wait,0);assert.equal(l.bal('player'),200);
  l.pay('outside','cafe',12);
  const reserve=l.bal('outside');
  await jobs.menu();
  assert.equal(wait,1);assert.equal(work.shifts.barista,1);
  assert.equal(l.bal('cafe'),1400-575);
  assert.equal(l.bal('player'),200+575-104);
  assert.equal(l.bal('outside'),reserve+104);
  assert.equal(l.audit().drift,0);
});
