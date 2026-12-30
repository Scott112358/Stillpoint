import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Ventures } from '../src/econ/ventures.js';
import { CoveredMarket } from '../src/town/covered-market.js';
import { Awareness } from '../src/town/awareness.js';
import { Possessions } from '../src/town/possessions.js';
import { hash } from '../src/town/util.js';
import { seal } from '../src/pixel/art/market-label.js';

const yes=r=>{assert.equal(r.ok,true,r.msg);return r;};
function shop(){
  const {ctx,ledger,time,list}=village(149),[reader,artist,publisher,other]=list;
  ctx.time.clockString=()=>String(ctx.time.hour);
  ctx.player={position:{x:0,z:3},stats:{money:180},addMoney(x){this.stats.money+=x;}};
  ledger.reconcilePlayer();
  ledger.open('council','public','Council',10);
  ctx.activities={spots:{boards:[{x:0,z:0}]}};
  ctx.town.awareness=ctx.awareness=new Awareness(ctx);
  ctx.world.playerIndoors='market';
  ctx.world.interiors={market:{spots:Array.from({length:5},()=>[
    {x:0,z:0,kind:'stand',tag:'customer'},{x:0,z:3,kind:'counter',tag:'stallholder'}]).flat()}};
  ctx.world.isIndoors=(x,z)=>z===111?'home':z===112?'flat':'market';
  for(const n of list)Object.assign(n,{home:'flat',at:'market',needs:{hunger:.7,energy:.5}});
  artist.life.hobbies=['painting'];artist.at='flat';artist.position.z=112;
  const E={ctx,ledger,clock:ctx.time,npc:ctx.npcs.get,supply:{shops:new Map()},trade:{report(){}}};
  const V=E.ventures=new Ventures(E);
  Object.assign(ctx.econ,{ventures:V.api(),isOpen:id=>id==='market',
    account:id=>({kind:id==='player'?'player':ledger.acc.get(id)?.kind,balance:ledger.balance(id)})});
  const O=ctx.town.possessions=new Possessions(ctx);
  const M=ctx.town.market=new CoveredMarket(ctx),row=()=>M.get(4);
  yes(M.apply('player',4,{name:'Windfall',business:'preserves'}));yes(M.accept('player',4));
  ctx.player.position.z=111;
  yes(M.trade.produce('player',4,'jamjar'));
  ctx.player.position.z=3;M.trade.open(row());
  const issue=()=>{
    const f={id:'venture_ink',owner:publisher.id,kind:'paper',staff:[],name:'Pier Press',sales:0,
      price:1.5,recent:[],costs:0,revenue:0};
    ledger.open(f.id,'venture',f.name,30);
    V.state.firms[f.id]=f;
    V.editions.issue(f);
    return f;
  };
  const offer=channel=>M.voice.view(row()).offers.find(q=>q.channel===channel);
  const order=channel=>yes(M.voice.commit(offer(channel)));
  const tick=m=>{time(1,10+m/60);M.voice.tick(600+m);};
  const check=()=>{assert.equal(ledger.audit().drift,0);assert.equal(ledger.audit().grand,1192000);};
  return {M,O,V,reader,other,artist,publisher,time,tick,ledger,row,issue,offer,order,check};
}

test('only actual readers discover a paid placement, with attribution on a real purchase',()=>{
  const {M,V,ledger,reader,other,row,offer,order,issue,check}=shop();
  assert.equal(offer('paper'),undefined);
  const f=issue(),ed=V.editions,p=ed.products[0],start=ledger.balance('player');
  order('paper');assert.equal(ledger.balance('player'),start);
  assert.equal(ed.wholesale('market',2,1),2);
  assert.equal(ledger.balance('player'),start-6);
  assert.equal(ledger.balance(f.id),37.32);
  assert.equal(f.revenue,8);
  assert.match(p.pages.at(-1),/Windfall.*jam/);
  assert.equal(M.voice.interest(reader,row()),0);
  ed.sold(reader.id,'market');
  assert.equal(M.voice.interest(reader,row()),0);
  assert.equal(ed.use(reader.id,p.id),true);
  assert.ok(M.voice.interest(reader,row())>0);
  assert.equal(M.voice.interest(other,row()),0);
  const [line]=M.trade.offers(row());
  assert.ok(M.voice.boost(reader,row(),line)>0);
  M.load(M.serialize());
  assert.equal(M.voice.view(row()).campaigns[0].sales,0);
  yes(M.trade.commit(yes(M.trade.quote(reader,4,'jamjar'))));
  assert.equal(M.voice.view(row()).campaigns[0].sales,1);
  assert.equal(ledger.balance('player'),start-6+4);
  assert.equal(ledger.balance(reader.id),996);
  assert.equal(M.trade.offers(row())[0].stock,1);
  check();
});

test('publisher withdrawal, missed issue and changed stock cannot take money',()=>{
  const {M,V,ledger,row,offer,order,issue,tick,time,check}=shop();
  const f=issue(),balance=ledger.balance('player');
  const old=offer('paper');M.load(M.serialize());assert.equal(M.voice.commit(old).ok,false);
  const stale=offer('paper');
  delete V.state.firms[f.id];
  assert.equal(M.voice.commit(stale).ok,false);
  V.state.firms[f.id]=f;order('paper');
  delete V.state.firms[f.id];tick(1);
  assert.match(M.voice.view(row()).campaigns[0].text,/cancelled/);
  V.state.firms[f.id]=f;order('paper');
  row().trade.lots[0].counter=false;
  assert.equal(V.editions.wholesale('market',2,1),2);
  assert.doesNotMatch(V.editions.products[0].pages.join(' '),/Windfall/);
  time(4);M.voice.tick(4920);
  assert.match(M.voice.view(row()).campaigns[0].text,/cancelled/);
  assert.equal(ledger.balance('player'),balance);
  assert.equal(ledger.balance(f.id),31.32);
  check();
});

test('council card reaches nearby passers only and interest fades',()=>{
  const {M,ledger,reader,other,publisher,order,tick,row,time,check}=shop();
  const balance=ledger.balance('player');
  order('noticeboard');
  assert.equal(ledger.balance('player'),balance-2);
  assert.equal(ledger.balance('council'),12);
  assert.match(M.voice.cards()[0].c.line,/Windfall/);
  const near=[reader,other,publisher].find(n=>hash([n.id,1,1])%100<45);
  assert.ok(near);near.inside=false;near.position.z=2;
  M.ctx.world.isIndoors=()=>null;
  near.yaw=0;
  tick(2);
  assert.equal(M.voice.view(row()).campaigns[0].reads,0,'facing away');
  near.yaw=Math.PI;
  M.ctx.world.nearColliders=()=>[{minX:-1,maxX:1,minZ:.9,maxZ:1.1,h:3}];
  tick(4);
  assert.equal(M.voice.view(row()).campaigns[0].reads,0,'wall between reader and board');
  M.ctx.world.nearColliders=()=>[];
  tick(6);
  assert.equal(M.voice.view(row()).campaigns[0].reads,1);
  assert.ok(M.voice.interest(near,row())>0);
  time(5);
  assert.equal(M.voice.interest(near,row()),0);
  check();
});

test('a restocked arcade move cannot print or charge for the old pitch, even before the next tick',()=>{
  const {M,V,ledger,row,order,issue,check}=shop();
  const f=issue();order('noticeboard');order('paper');
  Object.assign(row().trade,{sales:8,revenue:90});
  yes(M.expansion.expand('player',row(),15));
  M.load(M.serialize());
  const moved=M.get(15);
  moved.trade.lots[0].counter=true;
  assert.ok(M.trade.offers(moved)[0].stock);
  assert.equal(M.voice.cards().length,0);
  const balance=ledger.balance('player');
  assert.equal(V.editions.wholesale('market',2,1),2);
  assert.doesNotMatch(V.editions.products[0].pages.join(' '),/Windfall/);
  assert.equal(ledger.balance('player'),balance);
  assert.equal(ledger.balance(f.id),31.32);
  assert.match(M.voice.view(moved).campaigns[0].text,/cancelled/);
  check();
});

test('first print after a handover cannot bill the old or new owner',()=>{
  const {M,V,ledger,row,reader,order,issue,check}=shop();
  const f=issue();order('paper');
  const balance=ledger.balance('player'),next=ledger.balance(reader.id);
  assert.ok(M.handover(row(),reader));
  assert.equal(V.editions.wholesale('market',2,1),2);
  assert.doesNotMatch(V.editions.products[0].pages.join(' '),/Windfall/);
  assert.equal(ledger.balance('player'),balance);
  assert.equal(ledger.balance(reader.id),next);
  assert.equal(ledger.balance(f.id),31.32);
  check();
});

test('a resident accepts, pauses, resumes after load and earns pay for a completed label',()=>{
  const {M,O,V,ledger,reader,artist,order,tick,row,check}=shop();
  const balance=ledger.balance('player');
  order('design');tick(1);
  assert.ok(row().design.accepted);
  for(let i=2;i<=12;i++)tick(i);
  artist.override=true;tick(13);artist.override=false;
  assert.equal(row().design.done,10);
  M.load(M.serialize());V.load(V.save());
  assert.equal(ledger.balance('player'),balance);
  assert.equal(ledger.balance(artist.id),1000);
  for(let i=14;i<=34;i++)tick(i);
  assert.equal(row().brand.artist,artist.name);
  assert.equal(ledger.balance('player'),balance-9);
  assert.equal(ledger.balance(artist.id),1009);
  assert.equal(row().trade.promotion,9);
  const sale=yes(M.trade.commit(yes(M.trade.quote(reader,4,'jamjar'))));
  const item=O.get(sale.itemId);
  assert.deepEqual(item.market.brand,row().brand);
  const pixels=[];seal({rect:(...v)=>pixels.push(v)},0,0,item.market.brand);
  assert.ok(pixels.length>10);
  check();
});

test('an owner reacts to a visitor passing, then books the Gazette and credits a player who actually read it',()=>{
  const {M,V,reader,other,issue,row,ledger,tick,time,check}=shop();
  const r=row();
  assert.ok(M.handover(r,reader));
  reader.position.z=3;
  M.culture.passed(other,r,[M.trade.offers(r)[0]]);
  assert.equal(M.culture.review(r).misses,1);
  const balance=ledger.balance(reader.id);
  tick(10);assert.ok(r.design);
  for(let i=11;i<=43;i++)tick(i);
  assert.ok(r.brand);
  assert.equal(ledger.balance(reader.id),balance-9);
  issue();
  M.ctx.library={marketSkills:()=>['ads']};
  time(2);M.voice.tick(2040);
  assert.equal(r.campaigns[0].channel,'paper');
  assert.equal(ledger.balance(reader.id),balance-9);
  V.editions.daily();
  const p=V.editions.products[0];
  V.api().readMarketPage(p.id,p.pages.length-1);
  assert.equal(r.campaigns[0].readers.length,0);
  yes(V.editions.buy('player',p.id));
  assert.equal(ledger.balance(reader.id),balance-15);
  V.api().readMarketPage(p.id,0);
  assert.equal(r.campaigns[0].readers.length,0);
  V.api().readMarketPage(p.id,p.pages.length-1);
  assert.equal(r.campaigns[0].readers.length,1);
  M.ctx.player.position.z=0;
  yes(M.trade.commit(yes(M.trade.quote('player',4,'jamjar'))));
  assert.equal(r.campaigns[0].sales,1);
  check();
});

test('an unfinished commission expires without paying a different resident or changing cash',()=>{
  const {M,ledger,artist,order,tick,row,check}=shop(),balance=ledger.balance('player');
  order('design');tick(1);assert.ok(row().design);
  artist.name='New resident';tick(2);
  assert.equal(row().design,undefined);
  assert.equal(row().brand,undefined);
  assert.equal(ledger.balance('player'),balance);
  assert.equal(ledger.balance(artist.id),1000);
  check();
});
