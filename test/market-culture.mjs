import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { CoveredMarket } from '../src/town/covered-market.js';
import { Possessions } from '../src/town/possessions.js';
import { Rural } from '../src/rural/index.js';
import { put } from '../src/rural/batches.js';
import { recipes,BUSINESSES } from '../src/town/market-goods.js';

const yes=x=>{assert.equal(x.ok,true,x.msg);return x;};
function scene(player=false){
  const v=village(149),{ctx,list:[owner,b,c,rival],ledger,time}=v;
  const a=player?'player':owner;
  ctx.player={position:{x:54,z:0},stats:{hunger:20,mood:60,money:300},addMoney(x){this.stats.money+=x;}};
  ctx.time.clockString=()=>'10:00';
  ledger.reconcilePlayer();
  const spots=[];
  for(let i=0;i<15;i++)spots.push({x:i*6,z:0,kind:'stand',tag:'customer'},{x:i*6,z:3,kind:'counter',tag:'stallholder'});
  Object.assign(ctx.world,{interiors:{market:{spots}},isIndoors:(x,z)=>z===112?'flat':z===111?'home':'market',playerIndoors:'market'});
  Object.assign(ctx.econ,{account:id=>({kind:id==='player'?'player':ledger.acc.get(id)?.kind,balance:ledger.balance(id)}),isOpen:id=>id==='market'});
  for(const n of ctx.npcs.list)Object.assign(n,{at:'market',home:'flat',position:{x:54,z:0},needs:{energy:.7,hunger:.35}});
  const O=ctx.town.possessions=new Possessions(ctx),R=ctx.town.rural=new Rural(ctx);
  const M=ctx.town.market=new CoveredMarket(ctx),C=M.culture,T=M.trade;
  const position=(n,x,z)=>{
    if(n==='player'){ctx.world.playerIndoors=z===111?'home':'market';ctx.player.position={x,z};}
    else{n.position={x,z};n.at=z===112?'flat':'market';}
  };
  const lease=(n,id,name)=>{yes(M.apply(n,id,{business:'preserves',name}));yes(M.accept(n,id));return M.get(id);};
  const row=lease(a,9,'Orchard');
  const make=(n,sku)=>{
    const r=M.of(n);position(n,0,n==='player'?111:112);yes(T.produce(n,r.id,sku));
    position(n,r.id*6,3);T.open(r);
  };
  const check=()=>{assert.equal(ledger.audit().grand,1192000);assert.equal(ledger.audit().drift,0);};
  const buy=(n,sku)=>yes(T.commit(yes(T.quote(n,9,sku))));
  return {a,b,c,rival,M,T,C,row,make,R,O,lease,time,position,ctx,check,ledger,buy};
}

test('No feedback at a distance, when closed, twice in a day or on behalf of the player',()=>{
  const {a,b,C,row,make,position,time,check}=scene();
  make(a,'jamjar');position(b,48,0);
  assert.equal(C.ask(a,row,b.id).ok,false);
  position(b,54,0);C.ask(a,row,b.id);
  assert.equal(C.review(row).attempts,1);
  assert.equal(C.ask(a,row,b.id).ok,false);
  assert.equal(C.ask(a,row,'player').ok,false);
  yes(C.feedback('player',row,'berry'));
  assert.equal(C.feedback('player',row,'price').ok,false);
  time(2,19);assert.equal(C.replies('player',row).length,0);
  check();
});

test('A prototype spends actual ingredients only at home, is limited to a batch, and survives reload',()=>{
  const {a,C,row,M,T,R,O,ledger,make,buy,check,time}=scene();
  yes(C.choose(a,row,'pear'));
  assert.equal(T.produce(a,9,'trial').ok,false);
  const site=R.sites().find(s=>R.produces(s.id,'pear'));
  put(R,site.id,'pear',9,'fixture');
  const balance=ledger.balance(R.account(site.id));
  make(a,'trial');assert.equal(R.stock(site.id,'pear'),0);
  assert.equal(ledger.balance(R.account(site.id))-balance,2.25);
  time(1,11);a.at='flat';a.position.z=112;
  assert.equal(T.produce(a,9,'trial').ok,false);
  a.at='market';a.position.z=3;
  const receipt=buy('player','trial');assert.equal(O.get(receipt.itemId).market.product,'Golden pear preserve');
  assert.equal(row.trade.trial.sold,1);assert.equal(row.trade.trial.revenue,3.5);
  M.load(M.serialize());
  assert.equal(M.culture.list('player')[0].kind,'bought');
  const r=M.of(a);assert.equal(r.trade.trial.cost,2.25);
  assert.equal(M.culture.choose(a,r,'apple').ok,false);
  yes(M.culture.choose(a,r,'adopt'));assert.equal(r.trade.trial.adopted,true);
  assert.equal(M.culture.choose(a,r,'apple').ok,false);
  check();
});

test('Two distinct customers start a trend. Only a rival in sight can copy these sales. Stock pressure increases the next cost.',()=>{
  const {a,b,c,rival,C,row,T,lease,ctx,make,R,buy,check,position,time}=scene();
  const other=lease(rival,10,'Next Door');
  const site=R.sites().find(s=>R.produces(s.id,'pear'));
  put(R,site.id,'pear',9,'fixture');
  position(rival,60,3);yes(C.choose(a,row,'pear'));make(a,'trial');
  ctx.awareness={canSee:(n,x,_,range)=>Math.hypot(n.position.x-x.position.x,n.position.z-x.position.z)<range};
  const copy=()=>C.options(rival,other).find(x=>x.key==='pear').label.includes('rival');
  buy(b,'trial');assert.equal(copy(),false);assert.equal(C.trends().length,0);
  buy(c,'trial');assert.equal(copy(),true);assert.equal(C.trends()[0].count,2);
  yes(C.choose(rival,other,'pear'));make(rival,'trial');
  assert.equal(other.trade.trial.imitated,true);
  assert.equal(other.trade.trial.cost,3.04);assert.equal(other.trade.local,0);
  assert.equal(T.report(row).competition,1);time(6,10);assert.equal(C.trends().length,0);check();
});

test('Seeing a display cannot start a trend. A positive recommendation needs a real buyer and a trusted conversation.',()=>{
  const {a,b,c,rival,C,row,ctx,make,buy,check,position,time}=scene();
  make(a,'jamjar');
  c.rel.set(b.id,{aff:40});position(c,54,0);
  ctx.awareness={canSee:()=>true};C.meet(b,c);assert.deepEqual(C.list(c),[]);
  // A modest price makes the purchase attractive even to a careful shopper.
  yes(ctx.town.market.trade.setPrice(a,9,'jamjar',3));
  buy(b,'jamjar');const product=ctx.town.market.trade.offers(row).find(p=>p.id==='jamjar');
  ctx.awareness.canSee=()=>false;C.meet(b,c);
  assert.equal(C.list(c).length,0);const before=C.boost(c,row,product);
  ctx.awareness.canSee=()=>true;
  for(let day=1;day<=3&&!C.list(c).length;day++){time(day,12);C.meet(b,c);}
  assert.equal(C.list(c)[0].kind,'heard');assert.ok(C.boost(c,row,product)>before);
  assert.ok(C.interest(c,row)>0);assert.equal(C.trends().length,0);
  assert.equal(C.list(rival).length,0);assert.equal(row.trade.sales,1);check();
});

test('Stale replies and stale quotes cannot reprice a new tenancy or enrol it in a test',async()=>{
  const {a,C,row,M,T,ctx,make,buy,check}=scene();
  make(a,'jamjar');
  let done;ctx.life={jev:{available:true,ask:()=>new Promise(resolve=>{done=resolve;})}};
  const late=C.suggest(a,row),q=yes(T.quote('player',9,'jamjar'));
  yes(C.choose(a,row,'discount'));assert.equal(T.commit(q).ok,false);
  buy('player','jamjar');assert.equal(C.review(row).test.sold,1);
  yes(C.choose(a,row,'restore'));assert.equal(T.offers(row)[0].price,4);
  M.load(M.serialize());done({act:{choice:'berry'}});
  assert.equal((await late).ok,false);assert.equal(M.of(a).trade.trial,undefined);check();
});

test('Every new line is a real constrained product. Unsold prototypes keep their identity even if the maker winds down.',()=>{
  for(const k of Object.keys(BUSINESSES))for(const p of recipes(k)){
    assert.ok(p.cost>0&&p.qty>0&&p.min<=p.price&&p.price<=p.max,p.name);
  }
  const {a,C,row,make,M,check}=scene(true);
  yes(C.choose(a,row,'apple'));make(a,'trial');
  yes(C.choose(a,row,'retire'));assert.equal(C.choose(a,row,'berry').ok,false);
  yes(M.close(a,9));yes(M.apply(a,9,{name:'Orchard',business:'preserves'}));yes(M.accept(a,9));
  assert.equal(M.of(a).trade.trial.name,'Sharp apple jelly');
  assert.equal(M.of(a).trade.lots[0].counter,false);
  check();
});

test('An actual friend’s recommendation can tip an undecided customer but cannot pay on their behalf',()=>{
  function run(chat){
    const {a,b,c,T,ctx,row,make,check,buy,ledger}=scene();
    make(a,'jamjar');yes(T.setPrice(a,row.id,'jamjar',3.5));
    buy(b,'jamjar');c.rel.set(b.id,{aff:40});ctx.awareness={canSee:()=>true};
    const cash=ledger.balance(c.id);
    if(chat)ctx.bus.emit('npc:chat',{a:b,b:c,lines:['Hello','Morning']});
    assert.equal(ledger.balance(c.id),cash);assert.equal(row.trade.sales,1);
    const result=T.browse(c,row);
    assert.equal(ledger.balance(c.id),cash-(result.ok?3.5:0));check();
    return result.ok;
  }
  assert.equal(run(false),false);assert.equal(run(true),true);
});
test('A customer finishes three servings before returning for a fresh jar. The empty jar stays theirs.',()=>{
  const {a,b,T,O,row,make,check,buy,time,position}=scene();
  make(a,'jamjar');yes(T.setPrice(a,9,'jamjar',3));
  const receipt=buy(b,'jamjar');time(2,9);
  assert.equal(T.browse(b,row).ok,false);
  position(b,0,112);
  for(let h=10;h<=12;h++){time(2,h);yes(O.commerce.use(b,receipt.itemId));}
  position(b,54,0);yes(T.browse(b,row));
  assert.equal(O.list(b).filter(i=>i.kind==='jamjar').length,2);
  assert.equal(O.get(receipt.itemId).uses,3);check();
});
test('A redesigned special at the same price cannot earn credit for the prior test',()=>{
  const {a,T,M,row,make,buy,C,time,check}=scene();
  const variant={base:'jamjar',style:'deluxe',motif:'pier'};
  yes(M.configure(a,9,{variant}));make(a,'special');yes(C.choose(a,row,'discount'));
  const test=C.review(row).test;
  buy('player','special');buy('player','special');
  assert.equal(test.sold,2);
  yes(M.configure(a,9,{variant:{...variant,motif:'robin'}}));
  time(2,11);make(a,'special');yes(T.setPrice(a,9,'special',test.price));
  buy('player','special');assert.equal(test.sold,2);
  assert.equal(C.choose(a,row,'restore').ok,false);yes(C.choose(a,row,'end'));check();
});
test('An unaffordable berry batch leaves room for a cheaper existing product and can be put aside',()=>{
  const {a,C,row,T,ledger,time,position,check}=scene();
  yes(C.choose(a,row,'berry'));position(a,0,112);
  ledger.pay(a.id,'outside',ledger.balance(a.id)-48,'Fixture household spending');
  yes(T.prepare(a,row));assert.ok(row.trade.trial.blocked);
  assert.equal(row.trade.lots[0].id!=='trial',true);
  time(2,11);T.prepare(a,row);assert.equal(row.trade.trial,undefined);check();
});
