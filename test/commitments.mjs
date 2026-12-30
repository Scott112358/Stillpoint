import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Ledger } from '../src/econ/ledger.js';
import { Supply } from '../src/econ/supply.js';
import { SHOPS } from '../src/econ/catalog.js';
import { storyWallet } from '../src/econ/story-wallet.js';
import { patchPlan } from '../src/npc/schedule.js';
import { init } from '../src/npc/trade.js';
import { enjoyGift } from '../src/npc/handover.js';
import { createInventory } from '../src/player/needs.js';
import { Commitments } from '../src/town/commitments.js';
import { Persistence } from '../src/town/persistence.js';
import { decide } from '../src/town/persistence-choice.js';
import { contents } from '../src/town/agency-commerce.js';

const shop={kind:'shop',items:[{id:'milk',qty:1}],when:'home'};
const home=()=>[{s:0,e:24,kind:'home',place:'flat'}];
function fixture(){
  const person=id=>({id,name:id,home:'flat',age:27,role:'townsfolk',life:{},position:{x:0,z:0},pocket:[],plan:home()});
  const n=person('Sam'),peer=person('Jo'),nell={...person('nell'),role:'story',plan:null,setOverride(o){this.override=o;}};
  const list=[n,peer,nell],bus=new EventEmitter(),t={hour:10,worldSeconds:36000,day:1,clockString:()=> '10:00'};
  const ctx={bus,npcs:{list,get:id=>list.find(n=>n.id===id)},time:t,player:{position:{x:30,z:0},stats:{money:0}},
    world:{isIndoors:x=>x===5?'supermarket':null,doorOf:()=>({x:4,z:0})},town:{},
    lives:{divert(id,o){
      const a=list.find(n=>n.id===id);
      a.plan=patchPlan(a.plan,o.from,o.until,o.kind,o.place,{act:o.reason});
      return true;
    }}};
  const inv=ctx.player.inventory=createInventory(ctx,ctx.player);
  const ledger=new Ledger(ctx),trade=ctx.trade=init(ctx);
  for(const id of ['supermarket','cornershop'])ledger.open(id,'business',id,100);
  ledger.open(n.id,'npc',n.id,30);ledger.seal(3);
  storyWallet(ctx,ledger);
  const supply=new Supply({ctx,ledger,clock:t,rng:()=>.5,emit(){}});
  const E=ctx.econ={account:id=>({balance:ledger.balance(id)}),
    shops:{supermarket:SHOPS.supermarket,cornershop:SHOPS.cornershop},isOpen:()=>true,
    stock:supply.stockOf.bind(supply),price:supply.price.bind(supply),
    buy(id,place,item,qty){
      const price=+(qty*E.price(place,item)).toFixed(2);
      if(!E.isOpen(place)||E.stock(place,item)<qty||ledger.pay(id,place,price,'shop')!==price)return {ok:false};
      supply.take(place,item,qty,id,price/qty);
      return {ok:true,price,qty};
    }};
  const c=ctx.commitments=new Commitments(ctx);
  function tick(secs=301){
    t.worldSeconds+=secs;t.day=1+Math.floor(t.worldSeconds/86400);t.hour=t.worldSeconds%86400/3600;c.tick();
  }
  const arrive=()=>{n.at='supermarket';n.inside=true;n.position.x=5;};
  function save(){
    return JSON.parse(JSON.stringify({t,ledger:ledger.serialize(),stock:supply.serialize(),
      inv:inv.serialize(),trade:trade.serialize(),records:c.serialize(),plan:n.plan,pos:n.position,at:n.at,inside:n.inside}));
  }
  function load(d){
    Object.assign(t,d.t);ledger.load(d.ledger);supply.load(d.stock);inv.load(d.inv);
    n.plan=d.plan;n.position=d.pos;n.at=d.at;n.inside=d.inside;
    c.load(d.records);trade.load(d.trade);bus.emit('game:loaded');
  }
  return {ctx,n,peer,nell,ledger,c,E,supply,trade,t,inv,tick,arrive,save,load};
}

test('a promise waits for a new route and charges once at the second till',()=>{
  const {n,ctx,c,arrive,ledger,supply,inv,tick}=fixture(),person={};
  const agency=ctx.town.agency={ctx,of:()=>person,person:()=>person};
  const P=agency.persistence=new Persistence(agency);
  ctx.world.isIndoors=x=>x===5?'supermarket':x===9?'cornershop':null;
  const r=c.agree(n,{...shop,when:'soon',limit:1.3}).record;
  tick(1);arrive();
  supply.item('supermarket','milk').stock=0;tick();
  assert.equal(r.status,'blocked');
  const row=P.pending(n,r.id);
  assert.equal(row.data.promise,r.id);
  assert.match(row.reason,/short of milk/i);
  assert.equal(r.requester,'player');
  n.plan=home();tick(7200);
  assert.equal(r.status,'blocked');
  const options=P.options(n,row);
  assert.ok(options.some(o=>o.action==='adapt'));
  P.apply(n,row,options,{key:'adapt'},decide(ctx,n,person,row,options));tick(1);
  assert.equal(r.place,'cornershop');
  assert.equal(ledger.balance(n.id),30);
  n.at='cornershop';n.position.x=9;tick();
  assert.equal(r.status,'collected');
  assert.equal(row.state,'started');
  assert.equal(inv.count('milk'),0);
  ctx.player.position.x=9;tick();tick();
  assert.equal(r.status,'done');
  assert.equal(row.state,'done');
  assert.equal(inv.count('milk'),1);
  assert.equal(ledger.bal('Sam'),2875);
  assert.equal(ledger.bal('Sam')+ledger.bal('cornershop'),13000);
  assert.equal(ledger.audit().drift,0);
});

test('an agreed shop stays fixed and cancelling a blocked private errand ends the retry',()=>{
  const {n,ctx,c,peer,arrive,ledger,supply,tick}=fixture(),person={};
  const agency=ctx.town.agency={ctx,of:()=>person,person:()=>person};
  const P=agency.persistence=new Persistence(agency);
  const r=c.agree(n,{...shop,when:'soon',shop:'supermarket',requester:peer.id}).record;
  tick(1);arrive();supply.item('supermarket','milk').stock=0;tick();
  const row=P.pending(n,r.id);
  assert.equal(r.requester,peer.id);
  n.plan=home();tick(7200);
  assert.deepEqual(P.options(n,row),[]);
  c.cancel(n,r.id);supply.item('supermarket','milk').stock=50;tick(7200);
  assert.equal(row.state,'dropped');assert.equal(r.status,'cancelled');
  assert.equal(ledger.bal('Sam'),3000);assert.equal(ledger.audit().drift,0);
});

test('remote collection and expiry use existing phone contacts once, without a remote handover',()=>{
  for(const known of [true,false]){
    const f=fixture(),texts=[];
    f.ctx.phones={has:()=>true,contacts:()=>known?[{id:f.n.id}]:[],
      text:(from,to,text)=>texts.push({from,to,text})};
    assert.ok(f.c.agree(f.n,shop).ok);
    f.tick(1);f.arrive();f.tick();
    assert.equal(f.c.active(f.n).status,'collected');
    assert.equal(f.inv.count('milk'),0);
    assert.equal(texts.length,known?1:0);
    if(known)assert.match(texts[0].text,/milk.*hand it over/i);
    f.load(f.save());f.tick();
    assert.equal(texts.length,known?1:0);
    f.tick(2*86400);f.tick();
    assert.equal(texts.length,known?2:0);
    if(known)assert.match(texts[1].text,/couldn’t finish.*paid £/);
    assert.equal(f.inv.count('milk'),0);
    assert.equal(f.n.pocket.filter(x=>x.id==='milk'&&!x.commitment).length,1);
    assert.equal(f.ledger.bal('Sam')+f.ledger.bal('supermarket'),13000);
    assert.equal(f.ledger.audit().drift,0);
  }
});

test('Two real till lines survive a fresh load en route, after a partial purchase and after delivery',()=>{
  const f=fixture(),before=f.E.stock('supermarket','milk'),grand=f.ledger.audit().grand;
  assert.ok(f.c.agree(f.n,{...shop,items:[...shop.items,{id:'bread',qty:2}]}).ok);
  f.tick(1);
  assert.equal(f.c.active(f.n).status,'travelling');
  assert.equal(f.c.active(f.n).place,'supermarket');
  assert.equal(f.ledger.balance('Sam'),30);
  const g=fixture();g.load(f.save());g.arrive();g.tick();
  assert.equal(g.c.active(g.n).receipts.length,1);
  assert.equal(g.c.active(g.n).status,'shopping');
  assert.ok(!g.trade.consume(g.n,g.n.pocket[0].id));
  const h=fixture();h.load(g.save());h.tick(2);
  const r=h.c.active(h.n);
  assert.equal(r.status,'collected');
  assert.equal(r.spent,3);assert.equal(h.ledger.balance('Sam'),27);
  assert.equal(h.ledger.balance('supermarket'),103);
  assert.equal(h.E.stock('supermarket','milk'),before-1);
  assert.equal(h.n.pocket.length,3);
  assert.deepEqual(contents(h.ctx,h.n),[]);
  assert.equal(h.trade.take(h.n,'bread'),false);
  assert.equal(h.c.deliver(h.n,r.id).ok,false);
  const j=fixture();j.load(h.save());j.ctx.player.position.x=5;
  j.ctx.awareness={canSee:()=>false};j.tick();
  assert.equal(j.inv.count('milk'),0);
  j.ctx.awareness.canSee=()=>true;
  j.tick();j.tick();
  assert.equal(j.c.active(j.n),null);
  assert.equal(j.c.history(j.n)[0].status,'done');
  assert.equal(j.inv.count('milk'),1);assert.equal(j.inv.count('bread'),2);
  assert.equal(j.n.pocket.length,0);
  const k=fixture();k.load(j.save());k.tick();
  assert.equal(k.c.deliver(k.n,r.id).ok,false);
  assert.equal(k.inv.count('milk'),1);
  assert.equal(k.ledger.balance('Sam'),27);
  assert.equal(k.ledger.audit().grand,grand);assert.equal(k.ledger.audit().drift,0);
});

test('Late work, overnight closure, illness, missing stock and payment shortages all delay the same promise',()=>{
  const {c,n,tick,arrive,E,supply,ledger}=fixture();
  n.plan=[{s:0,e:22,kind:'work',place:'cafe'},{s:22,e:24,kind:'home',place:'flat'}];
  const r=c.agree(n,{...shop,place:'supermarket'}).record;
  tick(60);assert.match(r.reason,/work until 22:00/);
  E.isOpen=()=>false;tick(43200);assert.match(r.reason,/closed/);
  n.plan=home();E.isOpen=()=>true;n.life.today={sick:true};
  tick(36000);assert.match(r.reason,/unwell/);
  n.life.today.sick=false;
  const milk=supply.item('supermarket','milk');milk.stock=0;
  tick();assert.match(r.reason,/short of milk/);
  milk.stock=5;ledger.pay(n.id,'outside',30);tick();
  assert.match(r.reason,/money/);
  ledger.pay('outside',n.id,2);tick();assert.equal(r.status,'travelling');
  n.plan=home();tick();assert.match(r.reason,/didn’t reach/);
  tick();arrive();tick();assert.equal(r.status,'collected');
  assert.equal(milk.stock,4);
  assert.equal(r.receipts.length,1);assert.equal(ledger.audit().drift,0);
});

test('Refusal, replacement, cancellation, expiry and lost property never charge twice',()=>{
  const {c,n,E,arrive,ledger,tick,ctx}=fixture();
  ledger.pay(n.id,'outside',30);
  assert.equal(c.offer(n,shop).ok,false);
  c.decline(n,shop,'Too expensive.');
  assert.equal(c.history(n)[0].status,'declined');
  ledger.pay('outside',n.id,10);
  const first=c.agree(n,shop).record;
  assert.equal(c.agree(n,shop).ok,false);
  assert.equal(c.agree(n,{...shop,items:[{id:'keys',qty:1}],replace:first.id}).ok,false);
  assert.equal(c.active(n),first);
  const second=c.agree(n,{...shop,replace:first.id,deadline:ctx.time.worldSeconds+10}).record;
  assert.equal(first.status,'cancelled');
  tick(11);assert.equal(second.status,'expired');
  const third=c.agree(n,shop).record;
  arrive();tick();assert.equal(third.status,'collected');
  assert.equal(c.cancel(n,third.id).ok,true);
  assert.equal(n.pocket[0].commitment,undefined);
  assert.equal(ledger.balance(n.id),8.9);
  assert.equal(c.agree(n,shop).ok,false);
  tick(86401);
  const fourth=c.agree(n,shop).record;
  tick();n.pocket.pop();tick();
  assert.equal(fourth.status,'failed');
  assert.equal(ledger.balance(n.id),7.8);
  assert.equal(ledger.audit().drift,0);
});

test('Peers can reserve their own food, cannot eat or sell it and transfer only within reach',()=>{
  const {c,n,peer,trade,tick,ctx}=fixture();
  n.pocket.push({id:'tea',owner:n.id,fromPlayer:true,receivedAt:0});
  Object.assign(n,{animMode:'sit',settled:true,needs:{hunger:.4,energy:.2}});
  const p={kind:'give',items:[{id:'tea',qty:1}],requester:peer.id};
  ctx.observer={active:true};
  const r=c.agree(n,p).record;
  assert.equal(r.status,'collected');
  assert.equal(trade.consume(n,'tea'),false);
  enjoyGift(ctx,n);assert.equal(n.pocket.length,1);
  peer.position.x=10;tick();assert.equal(peer.pocket.length,0);
  peer.position.x=1;n.chatWith=peer.id;tick();
  assert.equal(peer.pocket[0].owner,peer.id);assert.equal(peer.pocket[0].delivery,r.id);
  assert.equal(n.pocket.length,0);assert.equal(c.history(peer)[0].status,'done');
});

test('Nell has one reserve-backed wallet, travels to the entrance and cannot buy from a distance',()=>{
  const {ctx,nell:n,c,tick,ledger,save,load}=fixture(),reserve=ledger.balance('outside');
  assert.equal(ledger.hasAccount(n.id),false);
  ctx.bus.emit('game:start');ctx.bus.emit('game:start');
  assert.equal(ledger.balance(n.id),20);
  assert.equal(ledger.balance('outside'),reserve-20);
  const r=c.agree(n,{...shop,when:'soon'}).record;
  tick(1);
  assert.equal(n.override.place,'supermarket');assert.equal(r.status,'travelling');
  n.override.done=true;tick();
  assert.equal(r.spent,0);
  n.position.x=4;tick();assert.equal(r.spent,1.1);
  assert.equal(ledger.balance(n.id),18.9);
  ledger.pay(n.id,'outside',18.9);
  const saved=save();load(saved);load(saved);
  assert.equal(ledger.balance(n.id),0);
  assert.equal(ledger.audit().drift,0);
});

test('No route fights a phone appointment or a companion. A closed shop cannot restart the walk.',()=>{
  const {c,nell:n,tick,ctx,E}=fixture();
  ctx.bus.emit('game:start');
  n.override={type:'idle',plan:'p1'};n._promise='p1';
  const r=c.agree(n,{...shop,when:'soon'}).record;
  tick();assert.match(r.reason,/appointment/);assert.equal(n.override.plan,'p1');
  n._promise=null;n.override={type:'follow',target:'player'};
  tick();assert.match(r.reason,/goodbye/);assert.equal(n.override.type,'follow');
  n.override=null;tick();assert.equal(n.override.errand,r.id);
  ctx.phones={plans:{openFor:()=>[{state:'agreed',leaveAt:ctx.time.worldSeconds+600}]}};
  tick();assert.match(r.reason,/appointment/);assert.equal(r.trip,undefined);
  ctx.phones=null;E.isOpen=()=>false;
  for(let i=0;i<12;i++)tick();
  assert.equal(r.events.filter(e=>e.status==='travelling').length,1);
  assert.match(r.reason,/closed/);assert.equal(r.spent,0);
  E.isOpen=()=>true;tick();
  assert.equal(r.status,'travelling');
  n.override={type:'idle',hazard:true};
  tick();tick();assert.equal(r.status,'blocked');assert.ok(n.override.hazard);
});

test('A till race, capacity change, price jump and overnight reload leave exactly one paid line on expiry',()=>{
  const {c,n,ctx,E,arrive,tick,supply,ledger,save}=fixture();
  const r=c.agree(n,{...shop,limit:1.4,place:'supermarket'}).record;
  tick();arrive();
  const buy=E.buy,milk=supply.item('supermarket','milk'),before=milk.stock;
  E.buy=()=>({ok:false,reason:'sold out'});
  tick();assert.match(r.reason,/sold out/);assert.equal(r.spent,0);
  E.buy=buy;
  milk.price=1.8;tick();assert.match(r.reason,/budget/);
  milk.price=1.1;n.pocket=Array.from({length:24},()=>({id:'apple'}));tick();
  assert.match(r.reason,/room/);assert.equal(milk.stock,before);assert.equal(ledger.balance(n.id),30);
  n.pocket=[];ctx.time.paused=true;tick();assert.equal(r.spent,0);
  ctx.time.paused=false;tick();assert.equal(r.spent,1.1);
  tick(86400);
  const f=fixture();f.load(save());f.tick(86400);
  assert.equal(f.c.active(f.n),null);
  const history=f.c.history(f.n);
  assert.equal(history[0].status,'expired');
  assert.equal(history[0].receipts.length,1);
  assert.equal(f.n.pocket[0].commitment,undefined);assert.equal(f.trade.consume(f.n,'milk'),true);
  assert.equal(f.E.stock('supermarket','milk'),before-1);
  assert.equal(f.ledger.balance('Sam'),28.9);assert.equal(f.ledger.audit().drift,0);
});
