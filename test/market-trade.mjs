import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { CoveredMarket } from '../src/town/covered-market.js';
import { Possessions } from '../src/town/possessions.js';
import { Rural } from '../src/rural/index.js';
import { put } from '../src/rural/batches.js';
import { BUSINESSES, special } from '../src/town/market-goods.js';
import { init as library } from '../src/library/index.js';

const yes=r=>{assert.equal(r.ok,true,r.msg);return r;};
const no=r=>assert.equal(r.ok,false,r.msg);
function market(business='woodwork',player=false,variant){
  const v=village(149), {ctx,list,ledger,supply,time}=v, [n,k,clerk]=list;
  ctx.time.clockString=()=>String(ctx.time.hour);
  ctx.player={position:{x:0,z:0},stats:{energy:60,hunger:20,mood:50,money:300},
    appearance:{name:'Alex'},addMoney(x){this.stats.money+=x;}};
  ledger.reconcilePlayer();
  ctx.staffing={present:()=>[clerk]};
  const spots=[];
  for(let i=0;i<15;i++)spots.push({x:i*6,z:0,kind:'stand',tag:'customer'},{x:i*6,z:3,kind:'counter',tag:'stallholder'});
  ctx.world.interiors={market:{spots}};
  ctx.world.isIndoors=(x,z)=>z===111?'home':z===112?'flat':'market';
  ctx.world.playerIndoors='market';
  Object.assign(ctx.econ,{account:id=>({kind:id==='player'?'player':ledger.acc.get(id)?.kind,balance:ledger.balance(id)}),
    stock:supply.stockOf.bind(supply),price:supply.price.bind(supply),isOpen:id=>id==='market'&&ctx.time.hour<17});
  for(const p of list)Object.assign(p,{home:'flat',at:'market',needs:{hunger:.7,energy:.5}});
  const O=ctx.town.possessions=new Possessions(ctx);
  const R=ctx.town.rural=new Rural(ctx);
  const M=ctx.town.market=new CoveredMarket(ctx);
  const trader=player?'player':n,buyer=player?k:'player';
  const id=4;
  yes(M.apply(trader,id,{name:'Test stall',business,variant}));yes(M.accept(trader,id));
  const row=()=>M.get(id), line=sku=>M.trade.offers(row()).find(p=>p.id===sku);
  const position=(a,x,z)=>{
    if(a==='player'){ctx.world.playerIndoors=z===111?'home':'market';ctx.player.position={x,z};}
    else{a.at=z===112?'flat':'market';a.position={x,z};}
  };
  const home=a=>position(a,0,a==='player'?111:112);
  const attend=()=>{position(trader,24,3);position(buyer,24,0);M.trade.open(row());};
  const quote=(sku,target)=>M.trade.quote(buyer,id,sku,target);
  const buy=(sku,target)=>yes(M.trade.commit(yes(quote(sku,target))));
  const make=sku=>{home(trader);return yes(M.trade.produce(trader,id,sku));};
  const check=()=>{const a=ledger.audit();assert.equal(a.grand,1192000);assert.equal(a.drift,0);};
  return {O,M,R,ctx,id,k,n,trader,buyer,home,line,row,attend,time,ledger,make,quote,buy,check,position,supply};
}

test('Reading the feedback book can change a trader’s conversation after the same sale, while a customer can still decline',async t=>{
  async function sale(finish,declines=false){
    const {ctx,M,n,k,row,id,position,attend,make,check}=market('preserves');
    ctx.debug={};ctx.rng={fork:()=>()=>.6};
    const L=await library(ctx);t.after(()=>L.dropPending());
    n.at='library';
    const book=L.search('customer feedback')[0];
    for(let page=0;page<book.pages-(finish?0:1);page++)assert.ok(L.read(n.id,book.id,page));
    make('jamjar');attend();position(k,24,0);
    if(declines)ctx.minds.avoids=()=>true;
    yes(M.trade.commit(yes(M.trade.quote(k,id,'jamjar'))));
    check();
    const d=M.culture.review(row());
    return [M.trade.report(row()).sales,d.attempts,d.heard.length];
  }
  assert.deepEqual(await sale(false),[1,0,0]);
  assert.deepEqual(await sale(true),[1,1,1]);
  assert.deepEqual(await sale(true,true),[1,1,0]);
});

test('home production from paid woodland timber, owner dispatch and player purchase conserve goods and cash across reload',()=>{
  const {M,O,R,ctx,row,line,n,ledger,make,attend,quote,buy,check}=market();
  no(M.trade.produce(n,4,'trainset'));
  assert.ok(put(R,'woodland','timber',2,'Woodland'));
  const timber=R.account('woodland'), bank=ledger.balance(n.id), before=ledger.balance(timber);
  make('trainset');
  assert.equal(R.stock('woodland','timber'),0);assert.equal(ledger.balance(timber),before+6);
  assert.equal(ledger.balance(n.id),bank-6);assert.equal(line('trainset').home,1);
  no(quote('trainset'));attend();assert.equal(line('trainset').stock,1);
  const q=yes(quote('trainset'));
  M.load(M.serialize());no(M.trade.commit(q));assert.equal(line('trainset').stock,1);
  const events=[];ctx.bus.on('econ:sale',e=>events.push(e));
  const game=buy('trainset'), item=O.get(game.itemId);
  assert.equal(item.kind,'trainset');assert.equal(item.owner,'player');assert.equal(item.place,'carried');
  assert.equal(events.length,1);assert.equal(events[0].pitch,4);assert.equal(events[0].seller,n.id);
  assert.equal(ledger.balance(n.id),bank+4);assert.equal(ledger.balance('player'),290);
  assert.equal(line('trainset').stock,0);no(quote('trainset'));
  const report=M.trade.report(row());
  assert.equal(report.profit,4-row().rent);assert.equal(report.local,2);assert.equal(report.reputation,53);check();
});

test('Jev choices vary physical inputs and outputs. A resident buys a real personalised gift from a player',()=>{
  const v={base:'toyboat',motif:'pier',style:'pair'}, pair=special('woodwork',v);
  assert.equal(pair.units,6);assert.equal(pair.qty,4);assert.equal(pair.price,7.2);
  assert.equal(special('woodwork',{...v,base:'unknown'}),undefined);
  assert.equal(special('woodwork',{...v,motif:'delete'}),undefined);
  assert.equal(special('books',{...v,base:'used'}),undefined);
  const {O,M,buyer,row,line,ledger,make,attend,buy,check}=market('gifts',true,{...v,style:'deluxe',base:'teddy'});
  const balance=ledger.balance('player');
  const paid=make('special').price;assert.equal(line('special').qty,1);
  assert.equal(ledger.balance('player'),balance-paid);attend();
  const sale=buy('special'), bear=O.get(sale.itemId);
  assert.equal(bear.kind,'teddy');assert.equal(bear.owner,buyer.id);assert.equal(bear.condition,100);
  assert.match(bear.history[0].text,/Made for Sam/);
  assert.equal(ledger.balance(buyer.id),1000-sale.price);
  assert.equal(ledger.balance('player'),balance-paid+sale.price);
  assert.equal(M.trade.report(row()).imported,3);check();
});

test('short stock and unaffordable materials are refused. Local garden and food inputs go to their real suppliers',()=>{
  const {M,R,n,time,home,make,attend,ledger,ctx,buy,line,row,check}=market('food');
  home(n);no(M.trade.produce(n,4,'fish'));assert.equal(M.trade.report(row()).costs,row().rent);
  assert.equal(M.trade.report(row()).materials,0);
  put(R,'farm','potato',5,'Farm');const before=ledger.balance(n.id);
  ledger.pay(n.id,'outside',before-45);no(M.trade.produce(n,4,'roast'));assert.equal(R.stock('farm','potato'),5);
  ledger.pay('outside',n.id,20);make('roast');assert.equal(ledger.balance(R.account('farm')),2.25);
  assert.equal(R.stock('farm','potato'),0);no(M.trade.produce(n,4,'roast'));attend();
  buy('roast');assert.equal(ctx.player.stats.hunger,49);assert.equal(line('roast').stock,2);
  time(2,10);assert.equal(line('roast').stock,0);assert.equal(M.trade.report(row()).waste,2);check();
});

test('quotes reject relocation, copied offers, owner changes, price changes, capacity loss and replay',()=>{
  for(const s of ['distance','seller','copy','price','serial','capacity','closed','replay']){
    const {M,O,ctx,n,attend,ledger,row,make,quote,check}=market();
    make('blocks');attend();
    let q=yes(quote('blocks'));
    if(s==='distance')ctx.player.position.x-=2.2;
    if(s==='seller')n.position.z=0;
    if(s==='copy')q={...q,price:.01};
    if(s==='price')yes(M.trade.setPrice(n,4,'blocks',7));
    if(s==='serial')row().serial++;
    if(s==='capacity')O.create({owner:'player',kind:'washer',place:'carried'});
    if(s==='closed')ctx.econ.isOpen=()=>false;
    if(s==='replay')yes(M.trade.commit(q));
    const balance=ledger.balance('player'), qty=row().trade.lots[0].qty;
    no(M.trade.commit(q));assert.equal(ledger.balance('player'),balance,s);
    assert.equal(row().trade.lots[0].qty,qty,s);check();
  }
});

test('repair requires custody and parts, honours quote staleness and changes the original appliance only',()=>{
  const {O,R,make,attend,quote,M,buy,check}=market('repairs');
  const w=O.create({kind:'vacuum',owner:'player',place:'carried',condition:28});
  put(R,'salvage','parts',2,'Salvage');make('service');attend();
  assert.equal(R.stock('salvage','parts'),0);
  const q=yes(quote('service',w.id));w.condition=27;no(M.trade.commit(q));
  const count=O.all().length;buy('service',w.id);
  assert.equal(w.condition,100);assert.equal(O.all().length,count);no(quote('service'));check();
});

test('second-hand sale transfers the existing copy including notes, never clones a protected book',()=>{
  const {O,M,home,attend,buyer,buy,check}=market('books',true);
  const book=O.create({kind:'novel',owner:'player',condition:55});home('player');
  yes(O.write(book,'For a rainy day'));yes(O.keep(book,true));no(M.trade.produce('player',4,'used'));
  yes(O.keep(book,false));yes(M.trade.produce('player',4,'used'));attend();
  const count=O.all().length;
  assert.equal(buy('used').itemId,book.id);assert.equal(book.owner,buyer.id);assert.equal(book.condition,55);
  assert.equal(O.all().length,count);
  assert.equal(O.inspect(book,buyer).notes[0].text,'For a rainy day');check();
});

test('new garden and preserve products work at home and never regenerate eaten helpings',()=>{
  for(const [business,sku] of [['preserves','jamjar'],['gardening','herbpot']]){
    const {O,R,make,attend,buy,home,ctx,time,check}=market(business);
    if(sku==='herbpot')put(R,'farm','seed',3,'Farm');
    make(sku);attend();const item=O.get(buy(sku).itemId);home('player');
    for(let d=1;d<=3;d++){time(d,10);yes(O.commerce.use('player',item.id));no(O.commerce.use('player',item.id));}
    assert.equal(ctx.player.stats.hunger,sku==='herbpot'?26:44);
    if(sku==='jamjar'){time(4,10);no(O.commerce.use('player',item.id));}
    check();
  }
});

test('each business and every valid variation has a real recipe and bounded price',()=>{
  for(const [key,b] of Object.entries(BUSINESSES)){
    assert.ok(b.products.length>=3);
    for(const p of b.products){
      assert.ok(p.min<=p.price&&p.max>=p.price&&p.qty>0&&p.units>0,p.id);
      if(p.used)continue;
      for(const style of ['pair','deluxe']){
        const v=special(key,{style,base:p.id,motif:'robin'});
        assert.ok(v.min<=v.price&&v.price<=v.max&&v.units>p.units,v.id);
      }
    }
  }
});

test('a handover voids old offers and keeps made stock. Proceeds follow the new tenant, not the original maker',()=>{
  const {M,n,k,O,ledger,make,attend,quote,position,row,buy,check}=market();
  make('toyboat');attend();const old=yes(quote('toyboat'));
  const original=ledger.balance(n.id),next=ledger.balance(k.id);
  assert.equal(M.handover(row(),k),true);
  no(M.trade.commit(old));no(quote('toyboat'));
  position(k,24,3);const boat=O.get(buy('toyboat').itemId);
  assert.equal(boat.market.maker,n.id);assert.equal(ledger.balance(n.id),original);
  assert.equal(ledger.balance(k.id),next+8);assert.equal(row().trade.lots[0].qty,1);
  assert.equal(M.handover(row(),n),true);
  assert.equal(buy('toyboat').price,8);
  assert.equal(ledger.balance(n.id),original+8);no(quote('toyboat'));check();
});

test('established produce uses the original finite grocery supply exactly once. Bread pays for real bakery stock',()=>{
  const {M,position,ctx,ledger,R,check,supply}=market(),S=ctx.econ;
  
  const v=M.get(2), before=ledger.balance('market');
  let debits=0;
  S.buy=(who,shop,sku,qty)=>{
    assert.equal(qty,1);assert.equal(shop,'market');assert.equal(sku,'apple');
    const price=S.price(shop,sku);
    assert.equal(ledger.pay(who,shop,price,'shop'),price);
    assert.equal(supply.take(shop,sku,qty,who),1);
    debits++;return {ok:true,price};
  };
  const stock=S.stock('market','apple');
  position('player',12,0);
  const q=yes(M.trade.quote('player',2,'apple'));
  yes(M.trade.commit(q));no(M.trade.commit(q));assert.equal(debits,1);
  assert.equal(S.stock('market','apple'),stock-1);
  assert.equal(M.trade.report(v).sales,1);assert.equal(ledger.balance('market'),before+q.price);
  const bread=M.get(5);put(R,'bakery','bread',3,'Bakery');
  M.trade.open(bread);M.trade.open(bread);
  assert.equal(ledger.balance(R.account('bakery')),1.44);
  assert.equal(R.stock('bakery','bread'),0);
  position('player',30,0);yes(M.trade.commit(yes(M.trade.quote('player',5,'bread'))));
  assert.equal(M.trade.offers(bread)[0].stock,2);
  assert.equal(ledger.balance('market'),before+q.price-1.44+1);check();
});

test('resident browsing makes one purchase and observes price, funds, reputation and competition',()=>{
  const {M,k,ledger,make,attend,position,check,row}=market('food',true);
  make('roast');attend();k.needs.hunger=.95;
  const before=ledger.balance(k.id);
  const other=M.get(6);
  yes(M.apply(k,6,{business:'food',name:'Snack bar'}));yes(M.accept(k,6));
  assert.equal(M.trade.report(row()).competition,1);yes(M.close(k,6));
  assert.equal(M.trade.report(row()).competition,0);
  no(M.trade.setPrice('player',4,'roast',.01));yes(M.trade.setPrice('player',4,'roast',1.5));
  position(k,15,0);no(M.trade.browse(k,row()));position(k,24,0);
  yes(M.trade.browse(k,row()));no(M.trade.browse(k,row()));
  assert.equal(ledger.balance(k.id),before-other.ask-1.5);
  assert.equal(M.trade.report(row()).sales,1);check();
});
