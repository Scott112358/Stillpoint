import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { bus } from '../src/core/events.js';
import { makeRng } from '../src/core/rng.js';
import { InteractRegistry } from '../src/core/interact.js';
import { init as build } from '../src/world/index.js';
import { village } from './joint-fixture.mjs';
import { CoveredMarket } from '../src/town/covered-market.js';
import { Possessions } from '../src/town/possessions.js';
import { books } from '../src/town/market-production.js';
import { Routine } from '../src/npc/routine.js';

const debug={};
const world=await build({layout,bus,rng:makeRng(1987),quality:'low',time:{hour:12},debug,
  interact:new InteractRegistry(),npcs:{list:[]},qp:(_,fallback)=>fallback});
const ok=q=>assert.equal(q.ok,true,q.msg);
const no=q=>assert.equal(q.ok,false,q.msg);
function scenario(player=false){
  const v=village(149),{ctx,list,ledger}=v,[a,b,c]=list;
  const owner=player?'player':a;
  ctx.player={stats:{money:300,hunger:10,mood:50},addMoney(x){this.stats.money+=x;}};
  ctx.time.clockString=()=>String(ctx.time.hour);
  ledger.reconcilePlayer();
  ledger.open('council','council','Council');
  ctx.world=world;
  ctx.econ.account=id=>({kind:id==='player'?'player':ledger.acc.get(id)?.kind,balance:ledger.balance(id)});
  ctx.econ.isOpen=id=>id==='market';
  ctx.town.possessions=new Possessions(ctx);
  const M=ctx.town.market=new CoveredMarket(ctx),X=M.expansion;
  const stand=(n,row,side='stand')=>{
    const place=row.premises||'market',p=M.spot(row,side);
    assert.equal(world.isIndoors(p.x,p.z,p.y),place);
    if(n==='player'){world.playerIndoors=place;ctx.player.position={...p};}
    else {n.at=place;n.position={...p};}
  };
  for(const n of list){
    Object.assign(n,{home:'flat',plan:[{kind:'leisure',s:7,e:18}],needs:{hunger:.35,energy:.9}});
    stand(n,M.get(4));
  }
  stand('player',M.get(4));
  ok(M.apply(owner,4,{name:'Orchard Toast',business:'preserves'}));ok(M.accept(owner,4));
  const r=M.get(4),t=books(r);
  t.lots.push({id:'applejam',qty:10,counter:false,maker:r.owner,made:M.U.now()});
  const audit=()=>{assert.equal(ledger.audit().grand,1192000);assert.equal(ledger.audit().drift,0);};
  return {...v,a,b,c,owner,M,X,r,t,stand,audit};
}
test('real staff plans, consent, family wages, physical attendance, reload and dismissal',()=>{
  const {a,b,c,ctx,M,X,r,t,stand,ledger,time,audit}=scenario();
  a.kin={children:[b.id]};
  b.plan[0].kind='work';no(X.hire(a,r,b,4));b.plan[0].kind='leisure';
  no(X.hire(a,r,b,1));ok(X.hire(a,r,b,4.31));assert.ok(r.staff.family);
  no(X.hire(a,r,c,4));assert.equal(M.seller(r),null);
  const p=ledger.bal(a.id),q=ledger.bal(b.id);
  let plan;ctx.lives.divert=(id,v)=>{assert.equal(id,b.id);plan=v;return true;};
  X.tick();assert.equal(plan.tag,'pitch/counter/4');assert.equal(ledger.bal(b.id),q);
  stand(b,r,'counter');b.life.today={sick:true};X.tick();assert.equal(M.seller(r),null);
  b.life.today={};X.tick();X.tick();assert.equal(M.seller(r),b);
  assert.equal(ledger.bal(a.id),p-431);assert.equal(ledger.bal(b.id),q+431);
  assert.equal(ledger.transfers.wages,431);assert.equal(r.wages,4.31);
  M.trade.open(r);assert.equal(t.lots[0].counter,true);
  const quote=M.trade.quote('player',4,'applejam');ok(quote);
  ok(M.trade.commit(quote));assert.equal(ledger.bal(a.id),p-431+250);
  M.load(M.serialize());M.expansion.tick();assert.equal(ledger.bal(b.id),q+431);
  time(1,12);assert.equal(M.seller(M.get(4)),null);
  ok(M.expansion.dismiss(a,M.get(4)));assert.equal(M.expansion.employed(b),false);audit();
});
test('resident declines poor offer, accepts funded shift and stops before unpaid work',()=>{
  const {b,M,X,r,stand,ledger,ctx,audit}=scenario(true);
  no(X.hire('player',r,b,2));ok(X.hire('player',r,b,6.17));
  ctx.lives.divert=()=>true;X.tick();stand(b,r,'counter');
  const q=ledger.bal(b.id);
  ledger.pay('player','council',ledger.balance('player'));X.tick();
  assert.equal(r.staff,undefined);assert.equal(M.seller(r),null);assert.equal(ledger.bal(b.id),q);audit();
});
test('stale sale, lack of funds, staff release, preserved stock and exact purchase',()=>{
  const {a,b,M,X,r,t,ledger,audit}=scenario();
  ok(X.hire(a,r,b,7));ok(X.listSale(a,r,350));const old=r.sale;
  no(X.buy('player',r,old));ok(X.listSale(a,r,31.17));no(X.buy('player',r,old));
  const offer=r.sale,p=ledger.bal(a.id);
  t.lots.push({id:'used',copy:'a personal book'});
  ok(X.buy('player',r,offer));no(X.buy('player',r,offer));
  assert.equal(ledger.bal(a.id),p+3117);assert.equal(ledger.bal('player'),26883);
  assert.equal(r.staff,undefined);assert.equal(M.of('player'),r);assert.equal(t.lots.length,1);
  ok(M.close('player',4));assert.equal(M.stores['player/preserves'].trade.lots[0].qty,10);audit();
});
test('resident accepts a listed going concern and pays player from their own account',()=>{
  const {X,r,t,ledger,time,audit}=scenario(true);
  t.revenue=45;ok(X.listSale('player',r,19.53));X.tick();assert.equal(r.owner,'player');
  time(2,9);X.tick();assert.notEqual(r.owner,'player');
  assert.equal(ledger.bal(r.owner),100000-1953);assert.equal(ledger.bal('player'),30000-1400+1953);audit();
});
test('minor beneficiary retains title across a reload without trading until adulthood',()=>{
  const {a,b,M,X,r,ledger,time,audit}=scenario();
  a.kin={children:[b.id]};a.life.dead=true;b.age=11;
  const before=ledger.bal(b.id),market=ledger.bal('market');M.bequeath(a,b);assert.equal(r.trust.id,b.id);assert.ok(!M.isOpen(r));
  M.load(M.serialize());time(21,10);M.renew();M.expansion.tick();assert.equal(M.get(4).owner,null);
  assert.equal(M.stores['estate/'+r.serial].trust.id,b.id);assert.equal(ledger.bal(b.id),before);
  b.age=18;time(21,11);M.expansion.tick();assert.equal(M.of(b),M.get(4));assert.ok(M.isOpen(M.get(4)));
  assert.equal(ledger.bal(b.id),before-1400);assert.equal(ledger.bal('market'),market+1400);
  assert.equal(M.get(4).trade.lots[0].qty,10);assert.equal(M.get(4).name,r.name);audit();
});
test('autonomous retirement passes a family trade to a consenting adult child',()=>{
  const {a,b,M,X,r,time,audit}=scenario();
  a.kin={children:[b.id]};a.age=68;time(2,11);X.tick();
  assert.equal(M.of(b),r);assert.ok(!M.of(a));audit();
});
test('a freehold stays in trust for a pre-school child even with another adult heir',()=>{
  const {a,b,c,M,X,r,t,ctx,time,audit}=scenario();
  Object.assign(t,{sales:7,revenue:67});ok(X.expand(a,r,15));
  a.kin={children:['infant']};a.life.dead=true;
  ctx.generations={s:{young:[{id:'infant',first:'Pat',born:17}],people:{}}};
  M.bequeath(a,b);M.load(M.serialize());
  const shop=M.get(15);
  assert.equal(shop.owner,'infant');assert.equal(M.isOpen(shop),false);assert.equal(M.of(b),undefined);
  ctx.generations.s.young=[];ctx.generations.s.people.infant={born:17};
  Object.assign(c,{id:'infant',age:5});time(2,10);M.expansion.tick();assert.ok(shop.trust);
  c.age=18;time(32,10);M.expansion.tick();assert.equal(M.of(c),shop);assert.ok(M.isOpen(shop));audit();
});
test('profitable owner moves autonomously, routes staff and customers to distinct accessible spots',()=>{
  const {a,b,c,M,X,t,ctx,time,ledger,audit}=scenario();
  const before=M.serialize();before.rows.length=15;M.load(before);
  assert.equal(M.get(16).owner,null);
  Object.assign(M.of(a).trade,{sales:7,revenue:67});time(2,11);M.expansion.tick();
  const shop=M.of(a);assert.equal(shop.premises,'arcade1');assert.equal(ledger.bal('council'),12000);
  const doors=debug.world.doorCheck();assert.equal(doors.arcade1,'ok');assert.equal(doors.arcade2,'ok');
  ok(M.expansion.hire(a,shop,b,6.45));
  const plans={};ctx.lives.divert=(id,v)=>{plans[id]=v;return true;};
  M.expansion.tick();assert.ok(M.plan(c,shop,'stand',13));
  const routine=new Routine({ctx});
  for(const n of [b,c]){
    const plan=plans[n.id];
    assert.equal(plan.place,shop.premises);assert.ok(routine.isBuilding(plan.place));
    const s=routine.claimSpot(n,plan.place,'seat',plan.tag);
    assert.equal(s.kind,n===b?'counter':'stand');
    const q=world.collide(s.x,s.z,.4,undefined,layout.KERB_H);
    assert.ok(Math.hypot(q.x-s.x,q.z-s.z)<.01);
    Object.assign(n,{at:plan.place,position:q,settled:false});
  }
  M.expansion.tick();assert.equal(shop.wages,0);assert.equal(M.seller(shop),null);
  b.settled=true;M.expansion.tick();assert.equal(shop.wages,6.45);assert.equal(M.seller(shop),b);
  c.settled=true;ok(M.trade.commit(M.trade.quote(c,shop.id,'applejam')));audit();
});
for(const id of [15,16])test('unit '+id+' has independent opening, sale, real doors and transferable title',()=>{
  const {a,M,X,r,t,ctx,stand,ledger,audit}=scenario();
  const entry=layout.place(M.get(id).premises).entrance;
  assert.ok(layout.findPath(45,-54.8,entry.x,entry.z).length);
  assert.equal(layout.place('market').navNode,686);
  no(X.expand(a,r,id));Object.assign(t,{sales:6,revenue:60});
  const p=ledger.bal(a.id);ok(X.expand(a,r,id));no(X.expand(a,r,id));
  const shop=M.get(id);assert.equal(shop.serial,r.serial);assert.equal(shop.trade,t);
  assert.equal(ledger.bal('council'),12000);assert.equal(ledger.bal(a.id),p-12000);
  assert.equal(M.get(4).owner,null);assert.equal(M.seller(shop),null);
  ctx.econ.isOpen=()=>false;stand(a,shop,'counter');
  no(M.trade.quote('player',id,'applejam'));stand('player',shop);
  const q=M.trade.quote('player',id,'applejam');ok(q);ok(M.trade.commit(q));
  assert.equal(t.lots[0].qty,9);assert.equal(ledger.bal(a.id),p-12000+250);
  M.load(M.serialize());const fresh=M.get(id);assert.equal(M.of(a),fresh);
  ok(M.expansion.listSale(a,fresh,140.05));ok(M.expansion.buy('player',fresh,fresh.sale));
  assert.equal(ledger.bal(a.id),p-12000+250+14005);ok(M.close('player',id));
  assert.equal(M.get(id).owner,null);assert.equal(M.get(id).premises,shop.premises);audit();
});
function previous(M,actor,qty){
  const variant={base:'berryjam',style:'pair',motif:'pier'};
  ok(M.apply(actor,11,{business:'preserves',name:'Old Kitchen',variant}));ok(M.accept(actor,11));
  const row=M.of(actor),t=books(row);
  Object.assign(t,{revenue:18.44,costs:12.68,sales:3});
  if(qty)t.lots.push({id:'special',qty,maker:row.owner,counter:true});
  ok(M.close(actor,11));
  return row.serial;
}
test('sold-out pop-up does not block a purchase or absorb the purchased trade',()=>{
  const {M,X,r,t,ledger,audit}=scenario();
  previous(M,'player',0);
  const saved=M.stores['player/preserves'];delete saved.serial;delete saved.name;
  const p=ledger.bal('player'),q=ledger.bal(r.owner);
  ok(X.listSale(M.U.npc(r.owner),r,21.07));const offer=r.sale;
  ok(X.buy('player',r,offer));no(X.buy('player',r,offer));
  assert.equal(ledger.bal('player'),p-2107);assert.equal(ledger.bal('Jo'),q+2107);
  assert.equal(r.trade,t);assert.equal(t.revenue,0);assert.equal(saved.trade.revenue,18.44);
  ok(M.close('player',4));M.load(M.serialize());
  assert.deepEqual(M.archives('player','preserves').map(s=>s.qty),[10,0]);
  assert.equal(M.stores['player/preserves'].others[0].trade.revenue,18.44);audit();
});
test('gift with prior stock keeps both recipes and balances separate, and selection is identity-bound',()=>{
  const {M,X,a,b,c,r,ledger,audit}=scenario();
  const serial=previous(M,b,4);a.kin={children:[b.id]};
  ok(X.listSale(a,r,7.21));const listing=r.sale,before=ledger.bal(b.id);
  ok(X.give(a,r,b));no(X.buy('player',r,listing));assert.equal(ledger.bal(b.id),before);
  ok(M.close(b,4));M.load(M.serialize());
  assert.equal(M.archives(b,'preserves').length,2);
  const opts={business:'preserves',name:'Reopened',archive:serial,variant:{base:'applejam',style:'deluxe',motif:'robin'}};
  no(M.apply(c,4,opts));ok(M.apply(b,4,opts));ok(M.accept(b,4));
  const back=M.of(b);
  assert.equal(back.trade.lots[0].qty,4);assert.equal(back.trade.revenue,18.44);
  assert.equal(back.trade.costs,12.68);assert.equal(back.variant.base,'berryjam');
  assert.equal(M.trade.offers(back).find(s=>s.id==='special').home,4);
  no(M.configure(b,4,{variant:opts.variant}));
  assert.equal(M.archives(b,'preserves')[0].qty,10);
  assert.equal(ledger.bal(b.id),before-1400);audit();
});
test('freehold reclaim ignores old stock, preserves reserved unit names and never charges the heir',()=>{
  const {M,X,a,b,c,r,t,ledger,audit}=scenario();
  previous(M,b,12);Object.assign(t,{sales:7,revenue:67});ok(X.expand(a,r,15));
  no(M.apply(c,4,{name:'UNIT 1',business:'preserves'}));
  a.kin={children:[b.id]};b.age=17;a.life.dead=true;M.bequeath(a,c);
  const before=ledger.bal(b.id);M.load(M.serialize());b.age=18;M.expansion.tick();
  assert.equal(M.of(b),M.get(15));assert.equal(M.archives(b,'preserves')[0].qty,12);
  assert.equal(M.of(b).trade.lots[0].qty,10);assert.equal(ledger.bal(b.id),before);audit();
});
test('inheriting a day pitch as a child never creates a weekly rental commitment',()=>{
  const {M,b,c,ledger,audit}=scenario();
  ok(M.apply(b,11,{business:'preserves',name:'Day Kitchen'}));ok(M.accept(b,11));
  books(M.of(b)).lots.push({id:'applejam',qty:6});
  b.kin={children:[c.id]};b.life.dead=true;c.age=13;M.bequeath(b,c);
  const before=ledger.bal(c.id);M.load(M.serialize());c.age=18;M.expansion.tick();
  assert.equal(M.of(c),undefined);assert.equal(M.archives(c,'preserves')[0].qty,6);
  assert.equal(ledger.bal(c.id),before);audit();
});
