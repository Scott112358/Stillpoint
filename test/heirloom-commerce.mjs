import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Possessions } from '../src/town/possessions.js';
import { GOODS } from '../src/town/heirloom-goods.js';
import { Donations } from '../src/econ/donate.js';
import { playerLaundry } from '../src/econ/laundry.js';
import { hash } from '../src/town/util.js';
import { buildActs } from '../src/lives/homeacts.js';
import { checkout } from '../src/npc/checkout.js';

const venues=['market','hospiceshop','lifeboatshop'];
function shop(){
  const v=village(149), {ctx,ledger,list,time}=v, [n,k,clerk]=list;
  ledger.clockFn=()=>({day:ctx.time.day,time:'10:00'});
  for(const id of venues.slice(1))ledger.open(id,'business',id,300);
  ctx.player={position:{x:0,z:0},stats:{energy:50,mood:50,money:100},
    appearance:{name:'Jane',top:'#abc123',legs:'#121212',coat:'none'},addMoney(x){this.stats.money+=x;}};
  ledger.reconcilePlayer();
  const room={till:{x:0,z:0},spots:[{x:0,z:0,kind:'stand',trade:'junk'}]};
  Object.assign(ctx.world,{interiors:Object.fromEntries(venues.map(p=>[p,room])),isIndoors:(x,z)=>z===1?'flat':ctx.world.playerIndoors});
  const enter=p=>{ctx.world.playerIndoors=p;};
  enter('market');
  ctx.staffing={present:()=>[clerk]};
  Object.assign(ctx.econ,{isOpen:()=>true,account:id=>({kind:id==='player'?'player':ledger.acc.get(id)?.kind,name:id,balance:ledger.balance(id)})});
  for(const p of [n,k]){
    p.home='flat';p.at='flat';p.position.z=1;
    p.needs={social:.4,energy:.5,hunger:.3};
    p.plan=[{s:7,e:20,kind:'home',place:p.home}];
  }
  ctx.lives.divert=(id,o)=>{
    ctx.npcs.get(id).plan=[{s:o.from,e:o.until,kind:o.kind,act:o.reason,place:o.place}];
    return true;
  };
  const arrive=p=>{n.position.z=0;n.at=p;enter(p);};
  const O=ctx.town.possessions=new Possessions(ctx), C=O.commerce;
  const get=(p,kind)=>C.stock(p).find(i=>i.kind===kind);
  const trade=(p,i,action='buy',a='player')=>{
    const offer=C.quote(a,p,i.id,action);
    assert.equal(offer.ok,true,offer.msg);
    const who=a.id||a, before=ledger.balance(who), shopBefore=ledger.balance(p), count=O.all().length;
    const result=C.commit(offer);
    assert.equal(result.ok,true,result.msg);
    const debit=(action==='sell'?-1:1)*offer.price;
    assert.equal(ledger.balance(who),before-debit);
    assert.equal(ledger.balance(p),shopBefore+debit);
    assert.equal(O.all().length,count);
    assert.equal(C.commit(offer).ok,false);
    audit();
    return offer.price;
  };
  function audit(){
    const audit=ledger.audit();
    assert.equal(audit.grand,1192000);assert.equal(audit.drift,0);
    const held=[...venues,'player',...list.map(p=>p.id)].flatMap(p=>O.list(p));
    assert.equal(held.length,O.all().length);
    assert.equal(new Set(held.map(i=>i.id)).size,held.length);
  }
  return {O,C,n,k,time,ctx,ledger,enter,get,trade,audit,arrive};
}

test('92 kinds and 136 identifiable pieces. Player sale, resale and charity donation survive reload',()=>{
  const {O,C,enter,get,trade,audit}=shop();
  assert.equal(Object.values(GOODS).filter(g=>!g.marketOnly).length,92);
  assert.equal(Object.keys(GOODS).length,95);
  assert.deepEqual(venues.map(p=>C.stock(p).length),[44,44,48]);
  const i=get('market','pocketwatch');
  const cost=trade('market',i);
  assert.equal(i.place,'carried');
  assert.equal(O.write(i,'From the pier, on a clear day.').ok,true);
  const bid=trade('market',i,'sell');
  assert.ok(bid<cost&&bid>=cost*.7);
  trade('market',i);
  enter('lifeboatshop');
  trade('lifeboatshop',i,'donate');
  const old=C.quote('player','lifeboatshop',i.id,'buy');
  O.load(O.serialize());C.seed();
  assert.equal(C.commit(old).ok,false);
  assert.equal(O.all().length,139);
  const next=O.get(i.id);
  assert.equal(next.owner,'lifeboatshop');
  trade('lifeboatshop',next);
  assert.equal(O.inspect(next,'player').notes[0].text,'From the pier, on a clear day.');
  assert.deepEqual(next.history.slice(0,5).map(x=>x.kind),['bought','donated','bought','sold','bought']);
  audit();
});

test('charity takings reach named causes from actual balances on Monday',()=>{
  const {ledger,ctx,enter,trade,get,audit}=shop();
  const events=[];
  const D=new Donations({ctx,E:{ledger,households:{map:new Map()},emit:(name,e)=>events.push(e)}});
  for(const place of venues.slice(1)){
    ledger.pay('outside',place,350);
    enter(place);trade(place,get(place,'teddy'));
  }
  D.morning(6);assert.equal(events.length,0);
  const before=ledger.balance('outside');
  D.morning(0);
  assert.deepEqual(events.map(e=>e.cause).sort(),["St Brigid's Hospice",'the Merrowby lifeboat']);
  for(const p of venues.slice(1))assert.equal(ledger.balance(p),400);
  assert.equal(ledger.balance('outside'),before+D.stats.toCause);
  audit();
});

test('quotes recheck owner, condition, clerk, geography, funds, identity, close time and transfer refusal',()=>{
  for(const scenario of ['distance','outside','no clerk','closure','expired','cash','changed','copied','refused','holder']){
    const {O,C,ctx,get,ledger,audit}=shop(), i=get('market','locket');
    let q=C.quote('player','market',i.id,'buy');
    assert.equal(q.ok,true);
    if(scenario==='distance')ctx.player.position.x=3.1;
    if(scenario==='outside')ctx.player.position.z=1;
    if(scenario==='no clerk')ctx.staffing.present=()=>[];
    if(scenario==='closure')ctx.econ.isOpen=()=>false;
    if(scenario==='expired')ctx.time.worldSeconds+=601;
    if(scenario==='cash')ledger.pay('player','outside',100);
    if(scenario==='changed')i.condition--;
    if(scenario==='copied')q={...q,price:.01};
    if(scenario==='refused')O.move=()=>false;
    if(scenario==='holder')O.note(i,'repair','Restored.');
    const before=ledger.balance('player'), shopBefore=ledger.balance('market');
    assert.equal(C.commit(q).ok,false,scenario);
    assert.equal(ledger.balance('player'),before);
    assert.equal(ledger.balance('market'),shopBefore);
    assert.equal(i.owner,'market');
    audit();
  }
});

test('powered vacuum needs a free trolley, clears real dust, wears, then repairs at a staffed counter',()=>{
  const {C,ctx,get,enter,trade}=shop(), i=get('market','vacuum');
  assert.ok(trade('market',i)<=7);
  assert.equal(C.quote('player','market',get('market','teddy').id,'buy').ok,false);
  assert.equal(C.use('player',i.id).ok,false);
  enter('home');
  const condition=i.condition;
  assert.equal(C.canUse('player',i.id).ok,true);assert.equal(i.condition,condition);
  assert.equal(C.use('player',i.id).ok,true);
  assert.equal(i.condition,condition-4);
  assert.equal(C.house.dirt('player'),0);
  assert.equal(ctx.player.stats.mood,54);
  assert.equal(C.use('player',i.id).ok,false);
  enter('market');trade('market',i,'repair');assert.equal(i.condition,100);
});

test('protective clothing affects real soiling and a quick wash moves a real garment through laundry once',()=>{
  const {O,C,ctx,get,enter,trade,time}=shop();
  const p=ctx.player,L=p.laundry=playerLaundry(p,ctx), i=get('market','scarf');
  trade('market',i);enter('home');assert.equal(C.use('player',i.id).ok,true);
  O.load(O.serialize());
  L.tick(20);assert.equal(L.serialize().age.top,13);
  assert.equal(O.put(O.get(i.id),'home').ok,false);
  assert.equal(C.use('player',i.id).ok,true);
  O.put(O.get(i.id),'home');
  L.tick(7);assert.equal(L.inspect().wear.top,'Needs washing');
  enter('hospiceshop');const w=get('hospiceshop','washer');
  assert.ok(trade('hospiceshop',w)<=24);
  enter('home');assert.equal(C.use('player',w.id).ok,false);
  const old='cl.shirt.abc123';
  assert.equal(L.swap('top',old,'test').wash,true);
  assert.equal(L.inspect().loads[0].minutes,120);
  assert.equal(C.use('player',w.id).ok,true);
  assert.equal(L.inspect().loads[0].minutes,60);
  assert.equal(L.quickWash(true),false);
  time(1,11);L.tick(0);
  assert.equal(L.inspect().clean.filter(id=>id===old).length,1);
});

test('cookbook waits for cooking, tools mend an actual textile, toy play needs a present child',()=>{
  const {O,C,ctx,n,k,enter}=shop();enter('home');
  const item=kind=>O.create({kind,owner:'player',condition:72});
  const r=item('recipebook'),t=item('sewing'),d=item('doll');
  assert.equal(C.use('player',r.id).ok,true);assert.equal(r.uses,0);
  ctx.bus.emit('activity:cooked',{meal:'beans on toast'});
  assert.equal(r.uses,1);assert.equal(ctx.player.stats.mood,56);
  ctx.bus.emit('activity:cooked',{});assert.equal(r.uses,1);
  assert.equal(C.use('player',t.id,d.id).ok,true);
  assert.equal(d.condition,87);assert.equal(t.condition,64);
  k.age=8;n.rel.set(k.id,{kind:'family',aff:30});
  const toy=O.create({kind:'trainset',owner:n});
  assert.equal(C.use(n,toy.id).ok,true);
  assert.equal(k.needs.social,.52);assert.equal(n.rel.get(k.id).aff,32);
  ctx.time.worldSeconds+=7200;k.inside=false;
  assert.equal(C.use(n,toy.id).ok,true);assert.equal(k.needs.social,.52);
});

test('every ordinary dealer bid is below all retail prices, even after a paid restoration',()=>{
  const {C}=shop();
  for(const kind of Object.keys(GOODS))for(let condition=0;condition<=100;condition++){
    const i={kind,condition}, cheap=C.price(i,'hospiceshop');
    assert.ok(C.price(i,'market','sell')<cheap);
    assert.ok(C.price({kind,condition:100},'market','sell')<cheap+C.price(i,'market','repair'));
  }
});

test('real household decisions send carried objects to market or charity, interrupted journeys leave custody unchanged',()=>{
  for(const action of ['sell','donate','repair','interrupted']){
    const {O,C,ctx,n,arrive,time,audit,ledger}=shop();
    if(action==='donate')n.traits=['generous'];
    O.create({owner:n,kind:'toolbox',condition:95});
    const i=O.create({owner:n,kind:'toolbox',condition:action==='repair'?12:60});
    C.tick([n]);const visit=C.trips.visits.get(n.id);
    assert.equal(visit.itemId,i.id);
    assert.equal(visit.action,action==='interrupted'?'sell':action);
    assert.equal(i.owner,n.id);assert.equal(i.place,'carried');
    const {place}=visit, money=ledger.balance(n.id), counter=ledger.balance(place);
    O.load(O.serialize());const item=O.get(i.id);
    time(1,10.5);C.tick([n]);assert.equal(item.owner,n.id);
    arrive(place);
    if(action==='interrupted')ctx.staffing.present=()=>[];
    C.tick([n]);
    if(action==='interrupted'){
      assert.equal(item.owner,n.id);assert.equal(ledger.balance(n.id),money);
      time(1,12);C.tick([n]);assert.equal(item.place,'carried');
    }else if(action==='repair'){
      assert.equal(item.owner,n.id);assert.equal(item.condition,100);
      assert.ok(ledger.balance(n.id)<money);
    }else{
      assert.equal(item.owner,place);
      assert.equal(ledger.balance(n.id),money+(action==='donate'?0:C.price(item,place,'sell')));
    }
    assert.equal(ledger.balance(n.id)+ledger.balance(place),money+counter);
    audit();
  }
});

test('spare-time shopping reserves household money and never overrides shifts',()=>{
  const {C,n,arrive,time,audit,ledger,O}=shop();
  let d=1;while(hash(n.id+'/'+d+'/shop')%100>=7)d++;
  time(d);n.plan[0].kind='work';C.tick([n]);assert.equal(C.trips.visits.size,0);
  n.plan[0].kind='home';
  ledger.pay(n.id,'outside',935);C.tick([n]);assert.equal(C.trips.visits.size,0);
  ledger.pay('outside',n.id,30);C.tick([n]);
  const v=C.trips.visits.get(n.id), before=C.stock(v.place).length, balance=ledger.balance(v.place);
  time(d,10.5);arrive(v.place);C.tick([n]);C.tick([n]);
  const i=O.list(n)[0];
  assert.ok(v.success);assert.equal(i.place,'carried');assert.equal(i.owner,n.id);
  assert.equal(C.stock(v.place).length,before-1);
  assert.equal(ledger.balance(v.place),balance+C.price(i,v.place));
  assert.equal(ledger.balance(n.id),95-C.price(i,v.place));audit();
});

test('owner hears and turns down a generous dealer offer for a treasured ring, without moving money',()=>{
  const {C,O,n,arrive,time,audit,ledger}=shop();
  const ring=O.create({kind:'ring',owner:n,heirloom:true,condition:100});
  O.touch(ring,n,'Remembered Mum',80);
  let day=1;while(hash(n.id+'/'+day+'/bid')%14!==0)day++;
  time(day);C.tick([n]);
  assert.equal(C.trips.visits.get(n.id).action,'appraise');
  assert.equal(C.bid(n,ring.id).refused,undefined);
  time(day,10.5);arrive('market');C.tick([n]);
  assert.match(O.prior(n)[0].text,/turned down £52/);
  assert.equal(O.prior(n)[0].kind,'refused');assert.equal(ring.owner,n.id);
  assert.equal(ledger.balance(n.id),1000);assert.equal(ledger.balance('market'),500);audit();
});

test('ordinary indoor routines permit a real shopping decision while free, never while eating',()=>{
  const {C,n,time,O}=shop();
  n.life.hobbies=[];n.hidden=true;n.traits=['generous'];
  n.plan=[{s:6,e:8,kind:'work',place:'bakery'},{s:8,e:15,kind:'home',place:n.home}];
  n.life.acts=buildActs({day:()=>1,hash,wd:()=>0,rngFor:()=>()=>.9,worksToday:()=>true},n);
  O.create({owner:n,kind:'toolbox',condition:94});
  const i=O.create({owner:n,kind:'toolbox',condition:70});
  time(1,12.55);C.tick([n]);assert.equal(C.trips.visits.size,0);
  time(1,12.85);C.tick([n]);assert.equal(C.trips.visits.get(n.id)?.action,'donate');
  assert.equal(i.place,'carried');
});

test('arriving at the second-hand stall settles a real purchase once, including between coarse ticks',()=>{
  const {C,n,arrive,time,audit,O,ctx,ledger}=shop();
  let d=1;while(hash(n.id+'/'+d+'/shop')%100>=7)d++;
  time(d);C.tick([n]);
  const v=C.trips.visits.get(n.id), before=ledger.balance(n.id);
  time(d,10.5);arrive(v.place);
  n.position.x=9;n.goal={block:n.plan[0],place:v.place,kind:'checkout'};
  const item=C.stock(v.place)[0];
  assert.equal(C.quote(n,v.place,item.id,'buy').ok,false);
  n.position.x=0;n.settled=false;
  checkout({ctx},n);checkout({ctx},n);
  assert.equal(v.success,true);assert.equal(O.list(n).length,1);
  assert.equal(ledger.balance(n.id),before-C.price(O.list(n)[0],v.place));audit();
});
