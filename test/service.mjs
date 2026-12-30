import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { createInventory } from '../src/player/needs.js';
import { Ledger } from '../src/econ/ledger.js';
import { Supply } from '../src/econ/supply.js';
import { commerce, updateService, clearService, commerceContext, menuReply, saveService, loadService } from '../src/npc/service.js';
import { enjoyGift, giftAction } from '../src/npc/handover.js';
import { init as trade } from '../src/npc/trade.js';
import { Walker } from '../src/npc/walker.js';
import { favourInput, awarenessPrompt } from '../src/npc/favours.js';
import { restoreReceipts } from '../src/npc/receipts.js';

function fixture(){
  const position=(x,z)=>({x,z,y:0});
  const server={name:'Sam',id:'sam',position:position(0,0),at:'cafe',inside:true,settled:true,nav:{},
    talkingToPlayer:true,spot:{kind:'counter'},walkSpeed:1.2,yaw:0,relationshipWithPlayer:0};
  const nell={name:'Nell',first:'Nell',id:'nell',age:27,position:position(5,3),at:'cafe',
    inside:true,animMode:'sit',override:{type:'follow',target:'player'},settled:true,
    spot:{kind:'seat',table:true},pocket:[],needs:{hunger:.5,energy:.3}};
  const ctx={bus:new EventEmitter(),time:{worldSeconds:36000,day:1,hour:10,clockString:()=> '10:00'},
    world:{interiors:{cafe:{spots:[nell.spot]}},playerIndoors:'cafe',isIndoors:()=> 'cafe'},
    player:{position:position(0,1),stats:{money:30},addMoney(n){this.stats.money=+(this.stats.money+n).toFixed(2);}},
    npcs:{list:[server,nell]},ui:{showChoice:async()=> 'tea'}};
  ctx.player.inventory=createInventory(ctx,ctx.player);
  ctx.trade=trade(ctx);
  const L=new Ledger(ctx);
  L.open('cafe','business','Cafe',1200);L.seal(3);
  const stock=new Supply({ctx,ledger:L,clock:{day:1,hour:10,wd:0},rng:()=>.5,emit(){},
    itemLower:id=>id,stats:{shortages:0}});
  ctx.econ={staffAt:()=>[server],price:stock.price.bind(stock),stock:stock.stockOf.bind(stock),
    account:id=>({balance:L.balance(id)}),isOpen:()=>true,
    buy(id,place,item,qty){
      const unit=stock.price(place,item),price=+(unit*qty).toFixed(2);
      if(id!=='player'||place!=='cafe'||stock.stockOf(place,item)<qty||L.pay(id,place,price,'shop')!==price)return {ok:false};
      stock.take(place,item,qty,id,unit);
      return {ok:true,price,qty};
    }};
  const sys={ctx,walker:new Walker(ctx)};
  const tick=()=>{
    ctx.time.worldSeconds+=1;
    updateService(sys);
    if(server.nav.path)sys.walker.step(server,.15,0);
  };
  const run=()=>{for(let i=0;i<200;i++)tick();};
  return {ctx,sys,nell,server,stock,L,tick,run,inv:ctx.player.inventory};
}

test('Discussing a drink or asking a price never submits an order or hands over stock',()=>{
  const {ctx,server,nell,inv,L}=fixture();
  for(const question of ['Can you recommend a tea?','Can I have a price for two teas?',
    'The tea at the table was lovely','A cup of tea sounds nice','Could you tell me about your tea please?',
    'Two teas cost how much?','I already ordered two teas please','Do you serve tea?']){
    assert.equal(commerce(ctx,server,question),null,question);
  }
  assert.equal(L.balance('player'),30);
  assert.equal(inv.count('tea'),0);
  assert.equal(commerce(ctx,server,'Please bring us two unicorns').ok,false);
  assert.equal(commerce(ctx,server,'Two cups of tea').qty,2);
  ctx.player.position={...nell.position};
  assert.equal(commerce(ctx,nell,'Yesterday I bought you two teas'),null);
});

test('questions, hypothetical offers and memories never move the player or recipient’s goods',()=>{
  const {ctx,nell,server,inv,L}=fixture();
  ctx.player.position={...nell.position};
  inv.add('tea',2);
  for(const line of ['Did I give you a tea?', 'I bought you tea earlier.', 'I got you tea.', 'I will give you tea.',
    'Would you like me to hand you the tea?', 'If I give you a tea would you like sugar?',
    'Imagine I hand you a cup of tea.', 'I did not give you tea.', 'I asked for the tea for you.']){
    assert.equal(commerce(ctx,nell,line),null,line);
  }
  ctx.player.position={...server.position};
  for(const line of ['Have I paid for two teas?', 'Suppose I ask you to bring us two teas', 'I asked you to bring us two teas',
    'Could you not bring me tea?', 'I ordered tea earlier', 'If I said two teas please would that be £4.40?',
    'Have you brought over two teas?', 'You delivered to the table with my tea a minute ago.']){
    assert.equal(commerce(ctx,server,line),null,line);
  }
  assert.equal(inv.count('tea'),2);
  assert.equal(nell.pocket.length,0);
  assert.equal(L.balance('player'),30);
});

test('the drinks menu only offers stocked drinks at their actual till prices',()=>{
  const {ctx,server,stock}=fixture();
  const query=()=>menuReply(ctx,server,'What is on the hot drinks menu?').say;
  assert.match(query(),/tea £2\.20/);
  assert.doesNotMatch(query(),/chocolate|cake/);
  stock.item('cafe','tea').stock=0;
  assert.doesNotMatch(query(),/tea/);
});

test('a price question, request for a discount or tentative remark never orders five teas',()=>{
  const {ctx,server,stock,inv,L}=fixture();
  const before=stock.stockOf('cafe','tea'),till=L.bal('cafe');
  for(const text of ['How much is a tea?', 'Can I have £5 off my tea?', 'Do you have tea?',
    'Can I get tea for 50p?', 'How much would two teas be?', 'Can I have a discount on two teas?']){
    const quote=menuReply(ctx,server,text).say;
    assert.match(quote,/£2\.20/,text);
    if(text.startsWith('How much would'))assert.match(quote,/£4\.40/);
    assert.equal(commerce(ctx,server,text),null);
  }
  for(const text of ['No thanks, I don’t want two teas.', 'Maybe I’ll have two teas later.',
    'What if I order two teas?', 'I might have two teas.', 'Can I have two teas tomorrow?',
    'Can I have a teapot?', 'Can I have a tea pot?', 'Can I have tea and biscuits?']){
    assert.ok(!commerce(ctx,server,text)?.ok,text);
  }
  assert.equal(inv.count('tea'),0);
  assert.equal(stock.stockOf('cafe','tea'),before);
  assert.equal(L.bal('cafe'),till);
  assert.equal(L.bal('player'),3000);
  assert.equal(L.audit().drift,0);
});

test('one cheese and pickle sandwich, one debit and one credit, even when the next order fails',()=>{
  const {ctx,server,stock,inv,L}=fixture();
  const before=stock.stockOf('cafe','sandwich'),till=L.bal('cafe');
  const sale=commerce(ctx,server,'Can I buy a cheese and pickle sandwich to go?');
  assert.ok(sale.ok);assert.match(sale.reply,/£4\.50/);
  assert.match(commerce(ctx,server,'Can I buy twelve sandwiches to go?').reply,/more than/);
  assert.equal(inv.count('sandwich'),1);
  assert.equal(stock.stockOf('cafe','sandwich'),before-1);
  assert.equal(L.bal('cafe'),till+450);
  assert.equal(L.bal('player'),2550);
  assert.equal(L.audit().drift,0);
});

test('a customer can withdraw a pending order before the server delivers',()=>{
  const {ctx,server,run,inv,L}=fixture();
  const till=L.bal('cafe');
  assert.ok(commerce(ctx,server,'Two teas for our table please').pending);
  assert.match(commerce(ctx,server,'No thanks, I don’t want two teas.').reply,/Cancelled/);
  server.talkingToPlayer=false;
  run();
  assert.equal(inv.count('tea'),0);
  assert.equal(L.bal('cafe'),till);
  assert.equal(L.bal('player'),3000);
});

test('two identical orders retain separate outcomes, and a live prompt gets the paid total after reload',()=>{
  const {ctx,server,L,inv,run,stock}=fixture();
  const ask=text=>favourInput(ctx,server,text)?.say;
  const before=stock.stockOf('cafe','tea');
  assert.ok(commerce(ctx,server,'Two teas for the table please').pending);
  assert.match(ask('What have I ordered?'),/£4\.40 due.*Nothing paid/);
  const saved=restoreReceipts(server.receipts);
  assert.match(saved[0].line,/stopped.*Nothing charged/);
  assert.match(commerce(ctx,server,'Cancel my order please').reply,/Cancelled/);
  run();
  assert.match(ask('Have I paid?'),/cancelled.*Nothing charged/);
  assert.ok(commerce(ctx,server,'Two teas to take away please.').ok);
  server.receipts=restoreReceipts(JSON.parse(JSON.stringify(server.receipts)));
  for(const words of ['Have I paid?', 'What was the total I paid you for those drinks?', 'How much did I pay for the teas?'])
    assert.match(ask(words),/served 2.*paid £4\.40/,words);
  assert.match(ask('Which of my two orders did you cancel?'),/cancelled.*Nothing charged.*paid £4\.40/);
  assert.match(ask('What about that cancelled order?'),/cancelled.*Nothing charged/);
  assert.match(awarenessPrompt(ctx,server),/paid £4\.40.*cancelled.*Nothing charged/);
  assert.equal(inv.count('tea'),2);
  assert.equal(stock.stockOf('cafe','tea'),before-2);
  assert.equal(L.bal('player'),2560);
  assert.equal(L.bal('cafe'),120440);
  assert.equal(L.audit().drift,0);
});

test('a claimed player gift cannot stand in for an actual handover or consumption',()=>{
  const {ctx,nell,inv}=fixture();
  const claim=()=>favourInput(ctx,nell,'I already gave you a tea, remember?')?.say;
  ctx.player.position={...nell.position};
  assert.match(claim(),/don't remember/);
  assert.equal(commerce(ctx,nell,'Here is your tea').ok,false);
  assert.match(claim(),/don't remember/);
  inv.add('tea',1);
  assert.ok(commerce(ctx,nell,'Here is your tea').ok);
  assert.match(claim(),/gave me 1 × Takeaway tea/);
  assert.doesNotMatch(awarenessPrompt(ctx,nell),/finished/);
  ctx.time.worldSeconds+=181;
  enjoyGift(ctx,nell);enjoyGift(ctx,nell);
  assert.match(awarenessPrompt(ctx,nell),/finished.*tea.*gave me/);
  assert.equal(inv.count('tea'),0);
  assert.equal(nell.pocket.length,0);
  assert.equal(nell.receipts.filter(x=>x.kind==='finished').length,1);
});

test('a worker away from the till and the last portion both block oversized spoken orders',()=>{
  const {ctx,server,stock,inv,L}=fixture();
  const item=stock.item('cafe','tea'),till=L.bal('cafe');
  item.stock=1;
  ctx.staffing={atCounter:()=>false};
  assert.match(commerce(ctx,server,'One tea to go please').reply,/on duty/);
  ctx.staffing.atCounter=()=>true;
  assert.match(commerce(ctx,server,'Two teas to go please').reply,/enough left/);
  assert.equal(item.stock,1);
  assert.equal(L.bal('player'),3000);
  assert.equal(L.bal('cafe'),till);
  assert.equal(inv.count('tea'),0);
  assert.ok(commerce(ctx,server,'One tea to go please').ok);
  assert.equal(item.stock,0);
  assert.match(menuReply(ctx,server,'How much is tea?').say,/sold out/);
  assert.equal(L.bal('player'),2780);
  assert.equal(L.bal('cafe'),till+220);
  assert.equal(inv.count('tea'),1);
  assert.equal(L.audit().drift,0);
});

test('Two teas, one real server, a trip to the table and back and only one payment',()=>{
  const {ctx,server,nell,stock,L,inv,tick,run}=fixture();
  const before=stock.stockOf('cafe','tea'),price=stock.price('cafe','tea')*2;
  const order=commerce(ctx,server,'Can I have 2x cups of tea brought to our table please?');
  assert.ok(order.pending);
  assert.equal(order.qty,2);
  assert.match(commerceContext(ctx,nell),/pending/);
  assert.equal(commerce(ctx,server,'Two teas please').ok,false);
  tick();assert.ok(!server.tableRun);
  server.talkingToPlayer=false;tick();
  assert.equal(server.tableRun.qty,2);
  assert.equal(L.balance('player'),30);
  assert.equal(stock.stockOf('cafe','tea'),before);
  ctx.player.position={x:5,z:4.5,y:0};
  run();
  assert.equal(inv.count('tea'),1);
  assert.equal(nell.pocket[0].id,'tea');
  assert.equal(stock.stockOf('cafe','tea'),before-2);
  assert.equal(L.balance('player'),30-price);
  assert.equal(L.balance('cafe'),1200+price);
  assert.equal(L.audit().drift,0);
  assert.ok(Math.hypot(server.position.x,server.position.z)<.35);
  assert.equal(server.tableRun,undefined);
});

test('A solo guest receives both portions and a table number never multiplies the bill',()=>{
  const {ctx,nell,server,inv,L,run}=fixture();
  nell.override=null;
  const order=commerce(ctx,server,'Table 4, two cups of tea please bring them over');
  assert.equal(order.qty,2);
  assert.ok(order.pending);
  server.talkingToPlayer=false;
  ctx.player.sitting=ctx.player.position={x:5,z:5,y:0};
  run();
  assert.equal(inv.count('tea'),2);
  assert.equal(nell.pocket.length,0);
  assert.equal(L.audit().drift,0);
});

test('Takeaway, spoken handover, pocket persistence, consumption and the explicit Give action',async()=>{
  const {ctx,server,nell,inv,L}=fixture();
  assert.ok(commerce(ctx,server,'Two takeaway teas please').ok);
  assert.equal(inv.count('tea'),2);
  assert.equal(commerce(ctx,nell,'Here is the tea').ok,false);
  ctx.player.position={...nell.position};
  assert.equal(commerce(ctx,nell,'Do you want a tea?'),null);
  assert.equal(commerce(ctx,nell,'Here are three teas').ok,false);
  assert.equal(commerce(ctx,nell,'Here’s the tea').ok,true);
  assert.equal(inv.count('tea'),1);
  ctx.trade.load(JSON.parse(JSON.stringify(ctx.trade.serialize())));
  assert.equal(nell.pocket[0].owner,nell.id);
  ctx.time.worldSeconds+=200;enjoyGift(ctx,nell);enjoyGift(ctx,nell);
  assert.equal(nell.pocket.length,0);
  assert.ok(nell.needs.hunger<.5);
  await giftAction(ctx,nell).run();
  assert.equal(inv.count('tea'),0);
  assert.equal(commerce(ctx,nell,'heres the tea').ok,false);
  assert.equal(nell.pocket.length,1);
  assert.equal(L.audit().drift,0);
});

test('Closed doors, depleted stock, interrupted shifts, full pockets and a reload cannot fabricate a sale',()=>{
  for(const reason of ['closed','stock','pocket','funds','leave','reload','interrupt']){
    const {ctx,server,nell,inv,L,stock,sys,tick,run}=fixture();
    assert.ok(commerce(ctx,server,'Please bring us two teas at our table').pending);
    server.talkingToPlayer=false;tick();
    ctx.player.position={...nell.position};
    if(reason==='closed')ctx.econ.isOpen=()=>false;
    if(reason==='stock')stock.item('cafe','tea').stock=1;
    if(reason==='pocket')nell.pocket=Array(24).fill({id:'apple'});
    if(reason==='funds')L.pay('player','outside',30,'other purchase');
    if(reason==='leave')ctx.world.playerIndoors='pub';
    if(reason==='reload')clearService(sys);
    if(reason==='interrupt')server.override={type:'hide'};
    const before=stock.stockOf('cafe','tea');
    run();
    assert.equal(L.balance('cafe'),1200,reason);
    assert.equal(stock.stockOf('cafe','tea'),before,reason);
    assert.equal(inv.count('tea'),0);
    assert.equal(L.audit().drift,0);
  }
});

function savedOrder({ctx,server}){
  return JSON.parse(JSON.stringify({service:saveService(ctx,server),receipts:server.receipts}));
}
function resumeOrder({ctx,server},data){
  server.receipts=restoreReceipts(data.receipts);
  server.talkingToPlayer=false;
  if(data.service)loadService(ctx,server,data);
  ctx.time.worldSeconds=(data.service?.start??ctx.time.worldSeconds)+10;
}
test('a fresh roster resumes an accepted order before seating and mid-walk, then pays exactly once',()=>{
  for(const withGuest of [true,false]){
    const a=fixture(),b=fixture(),c=fixture();
    const sit=f=>f.ctx.player.sitting=f.ctx.player.position={x:5,z:4,y:0};
    if(!withGuest)a.nell.override=null;
    assert.ok(commerce(a.ctx,a.server,'Two teas for the table please').pending);
    resumeOrder(b,savedOrder(a));
    assert.match(commerceContext(b.ctx,b.server),/payment still pending/);
    sit(b);b.tick();b.tick();b.tick();
    assert.ok(b.server.tableRun);
    const data=savedOrder(b);
    assert.equal(data.service.start,36000);
    assert.ok(data.service.seat);
    const before=c.stock.stockOf('cafe','tea');
    sit(c);resumeOrder(c,data);
    assert.match(commerce(c.ctx,c.server,'One tea to go please').reply,/already an order/);
    c.tick();assert.ok(c.server.tableRun);
    c.run();c.run();
    assert.equal(c.inv.count('tea'),withGuest?1:2);
    assert.equal(c.nell.pocket.length,withGuest?1:0);
    assert.equal(c.stock.stockOf('cafe','tea'),before-2);
    assert.equal(c.L.bal('cafe'),120440);assert.equal(c.L.bal('player'),2560);
    assert.equal(c.L.audit().drift,0);
    assert.equal(c.server.receipts.length,1);
    assert.equal(c.server.receipts[0].kind,'sale');
    assert.equal(savedOrder(c).service,undefined);
    assert.equal(c.server.tableRun,undefined);
  }
});
test('cancelled, stale, displaced and no-longer-staffed orders cannot be revived by loading',()=>{
  for(const reason of ['cancelled','shift','left','timeout','guest','stock','moved','closed','price']){
    const a=fixture(),b=fixture();
    if(reason==='moved')a.nell.override=null;
    assert.ok(commerce(a.ctx,a.server,'Two teas for the table please').pending);
    if(reason==='cancelled')commerce(a.ctx,a.server,'Cancel the order');
    a.server.talkingToPlayer=false;
    a.ctx.player.sitting=a.ctx.player.position={x:5,z:4,y:0};
    a.tick();
    const data=savedOrder(a);
    if(reason==='cancelled')assert.equal(data.service,undefined);
    resumeOrder(b,data);
    b.ctx.player.position={x:5,z:4,y:0};
    if(reason==='shift')b.ctx.econ.staffAt=()=>[];
    if(reason==='left')b.ctx.world.playerIndoors='pub';
    if(reason==='timeout')b.ctx.time.worldSeconds+=1800;
    if(reason==='guest')b.nell.override=null;
    if(reason==='closed')b.ctx.econ.isOpen=()=>false;
    if(reason==='stock')b.stock.item('cafe','tea').stock=1;
    if(reason==='price')b.ctx.econ.price=()=>9;
    const before=b.stock.stockOf('cafe','tea');
    b.run();
    assert.equal(b.stock.stockOf('cafe','tea'),before,reason);
    assert.equal(b.L.bal('cafe'),120000);assert.equal(b.L.bal('player'),3000);
    assert.equal(b.inv.count('tea'),0);assert.equal(b.nell.pocket.length,0);
    assert.equal(b.server.receipts[0].kind,'cancelled',reason);
    assert.doesNotMatch(commerceContext(b.ctx,b.server),/payment still pending/);
    assert.equal(savedOrder(b).service,undefined);
  }
});
