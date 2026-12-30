import test from 'node:test';
import assert from 'node:assert/strict';
import { InteractRegistry } from '../src/core/interact.js';
import { initShops } from '../src/core/shops.js';
import { SHOPS } from '../src/econ/catalog.js';
import { installKeepsakes,selection } from '../src/ui/keepsakes.js';
import { installMarketHall } from '../src/ui/market-hall.js';
import { counterStock } from '../src/ui/counter-stock.js';
import { CoveredMarket } from '../src/town/covered-market.js';

const shops=Object.keys(SHOPS).filter(k=>SHOPS[k].player);
function village(){
  const interact=new InteractRegistry(),opened=[],charges=[],bag=[],donations=[];
  const roles=['market','arcade1','arcade2'];
  const interiors=Object.fromEntries(shops.map((p,i)=>[p,{till:{x:i*20,y:0,z:0}}]));
  interiors.cafe.spots=[{...interiors.cafe.till,tag:'queue',rotY:Math.PI}];
  for(const [i,id] of roles.entries()){
    const spots=[];
    for(let k=0;k<(i?1:15);k++){
      const x=k*6;
      spots.push({x,z:15,y:0,kind:'stand',trade:k===8?'junk':'',tag:'customer'},
        {x,z:12,y:0,kind:'counter',tag:'stallholder'});
    }
    interiors[id]={center:{x:24,z:3.2},spots,till:i?undefined:spots[10]};
  }
  let room,staff='staffed',price=1,sold=false;
  const world={interiors,isIndoors:()=>room};
  const ctx={world,interact,player:{position:{},stats:{},inventory:{add:i=>bag.push(i),has:id=>id==='quiz_pie'},spend:()=>true},
    bus:{emit(){}},layout:{KERB_H:0},time:{hour:12,day:1,worldSeconds:43200,paused:false},
    staffing:{desk:()=>({state:staff})},town:{possessions:{}},
    econ:{shops:SHOPS,shopItems:()=>[{id:'mug',name:'Mug',price,soldOut:sold},{id:'coat',name:'Yellow coat',price:3,def:{wear:true}}],
      donations:()=>({bag:[{id:'vest',name:'Vest',price:1,qty:1}],worn:[{slot:'top',id:'tee',name:'T-shirt',canOff:true}]}),
      donate:(p,id)=>{donations.push([p,id]);return {ok:true};},
      buy:(a,p,id)=>{charges.push([p,id,price]);return {ok:true,price};},stock:()=>20,redeemQuiz:()=>''},
    ui:{openPanel:(id,args)=>opened.push({id,...args}),openShop:o=>opened.push({id:'standard',...o})}};
  const M=ctx.town.market=new CoveredMarket(ctx);
  initShops(ctx);installKeepsakes(ctx);installMarketHall(ctx);
  const move=(p,pos=interiors[p].till)=>{
    world.playerIndoors=room=p;ctx.player.position={...pos};
    return interact.nearest(ctx,{...pos,z:pos.z+.02},{x:0,z:-1});
  };
  return {ctx,M,move,opened,charges,bag,donations,interiors,
    state:x=>staff=x,reprice:x=>price=x,out:()=>sold=true};
}
test('pressing up to the café counter keeps the till available alongside the server',()=>{
  const {ctx,move,opened}=village();
  move('cafe');
  const till=ctx.world.interiors.cafe.till;
  const player=ctx.player.position={...till,z:till.z-.35};
  ctx.interact.register({id:'npc:server',kind:'npc',radius:2.4,
    getPosition:out=>out.set(till.x,till.y,till.z-2.4),actions:()=>[{key:'E',label:'Talk'}]});
  const entry=ctx.interact.nearest(ctx,player,{x:0,z:-1});
  assert.equal(entry.item.id,'shop_cafe');
  entry.actions[0].run();
  assert.equal(opened.at(-1).title,SHOPS.cafe.title);
  ctx.interact.register({id:'npc:customer',kind:'npc',radius:2.4,
    getPosition:out=>out.set(till.x,till.y,till.z+1),actions:()=>[{key:'E',label:'Talk'}]});
  assert.equal(ctx.interact.nearest(ctx,player,{x:0,z:1}).item.id,'npc:customer');
  player.z=till.z-2.35;
  assert.deepEqual(entry.item.actions(ctx),[]);
  player.z=till.z-.35;
  ctx.world.isIndoors=()=>null;
  assert.deepEqual(entry.item.actions(ctx),[]);
});
test('One E till at every catalogue shop. Only the pub’s independent voucher can also be offered.',()=>{
  const {ctx,move,opened}=village();
  assert.equal(shops.length,14);
  for(const place of shops){
    const entry=move(place);
    assert.equal(entry.item.id,'shop_'+place);
    assert.deepEqual(entry.actions.map(x=>x.key),place==='pub'?['E','F']:['E']);
    if(place==='pub')assert.match(entry.actions[1].label,/voucher/);
    entry.actions[0].run();
    assert.equal(opened.at(-1).id,SHOPS[place].charity?'keepsakes':place==='market'?5:'standard');
    if(SHOPS[place].charity)assert.equal(opened.at(-1).place,place);
    ctx.time.paused=true;assert.equal(move(place).actions.length,1);ctx.time.paused=false;
  }
});
test('Shared fruit till, independent antiques, two arcades and every other market counter have a single specific shop action',()=>{
  const {ctx,M,move,opened}=village();
  for(const r of M.list()){
    const v=move(r.premises||'market',M.spot(r));
    const id=r.id===5?'shop_market':r.id===8?'market_antiques':'hall_stand_'+r.id;
    assert.equal(v.item.id,id);assert.deepEqual(v.actions.map(x=>x.key),['E']);
    v.actions[0].run();assert.equal(opened.at(-1).id,r.id===8?'keepsakes':r.id);
    if(r.id===8)assert.equal(opened.at(-1).place,'market');
    const count=opened.length;
    move('hospiceshop');v.actions[0].run();assert.equal(opened.length,count);
  }
  assert.equal(ctx.interact.items.has('hall_stand_8'),false);
  assert.equal(ctx.interact.items.has('hall_stand_5'),false);
});
for(const shop of ['hospiceshop','lifeboatshop'])test(shop+' bags, unique possessions and the clothes rail use one search with distinct IDs',()=>{
  const {ctx,move,charges,donations,bag,state}=village();
  move(shop);
  const desk=ctx.ui.tillAt(shop),buy=counterStock(ctx,shop,'Buy'),give=counterStock(ctx,shop,'Donate');
  assert.deepEqual(selection(buy,'Books & bric-a-brac','mug').map(x=>x.id),['retail/mug']);
  assert.deepEqual(selection(buy,'Clothes rail','coat').map(x=>x.id),['retail/coat']);
  assert.deepEqual(give.map(x=>x.id),['retail/vest','retail/worn/top']);
  assert.equal(counterStock(ctx,shop,'Repair').length,0);
  desk.buy(buy[0].original);desk.donate(give[0].original);
  assert.deepEqual(charges,[[shop,'mug',1]]);assert.deepEqual(donations,[[shop,'vest']]);assert.equal(bag.length,1);
  for(const code of ['unstaffed','closed','shortage']){
    state(code);desk.buy(buy[0].original);desk.donate(give[0].original);
    assert.equal(move(shop).actions.length,1);
  }
  state('staffed');move('market');desk.buy(buy[0].original);desk.donate(give[0].original);
  assert.equal(charges.length,1);assert.equal(donations.length,1);
});
test('Ordinary shop offers reject price changes, stock loss or moving away. No stale payments',()=>{
  const {move,opened,charges,reprice,out}=village();
  move('cafe').actions[0].run();
  const desk=opened.at(-1),item=desk.items[0];
  reprice(2);desk.onBuy(item);reprice(1);move('bakery');desk.onBuy(item);
  move('cafe');out();desk.onBuy(item);
  assert.deepEqual(charges,[]);
});
