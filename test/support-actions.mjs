import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Network } from '../src/phones/core.js';
import { Support } from '../src/town/support.js';
import { Neighbours } from '../src/town/neighbours.js';
import { shareConcern } from '../src/town/support-actions.js';
import { supportOptions,supportTry,checkOffer } from '../src/lives/food-offer.js';
import { deliverGroceries } from '../src/lives/grocery-help.js';
import { checkRelative } from '../src/lives/family-help.js';
import { checkRequest, groceryOptions, groceryTry } from '../src/lives/food-request.js';
import { Persistence } from '../src/town/persistence.js';
import { Food } from '../src/lives/food.js';
import { HomeLife } from '../src/lives/homelife.js';
import { careReceived } from '../src/lives/care.js';
import { serveCooked } from '../src/lives/meals.js';
import { Ledger } from '../src/econ/ledger.js';
import { Commitments } from '../src/town/commitments.js';
import { give,receive } from '../src/npc/handover.js';
import { exchange } from '../src/town/agency-commerce.js';
import { resolveFavour } from '../src/npc/favours.js';

function scene(){
  const time={hour:10,worldSeconds:36000,day:1};
  const adults=['Alex','Bill','Chris','Dee'].map(id=>({id,first:id,name:id,age:32,role:'townsfolk',
    position:{x:5,y:0,z:0},settled:true,home:id,at:id,inside:true,rel:new Map(),traits:['generous'],
    life:{today:{},acts:[],health:.88},needs:{energy:.9,hunger:.22,social:.75},pocket:[],
    plan:[{s:0,e:24,kind:'home',place:id}]}));
  const [a,b,c,d]=adults,byId=new Map(adults.map(n=>[n.id,n]));
  for(const n of adults)for(const p of adults)if(n!==p)n.rel.set(p.id,{aff:95,kind:'friend'});
  const stock={Alex:{food:0},Bill:{food:9},Chris:{food:0},Dee:{food:6}};
  const ctx={time,town:{},npcs:{list:adults,get:id=>byId.get(id)},bus:new EventEmitter(),
    phones:{has:()=>true,contacts:id=>adults.filter(n=>n.id!==id)},world:{isIndoors:()=>null},
    econ:{pantry:h=>stock[h],shoppingList:h=>stock[h].food?[]:[{cat:'food',urgent:true}],
      consume(h,{food}){if(!food||stock[h].food<food)return false;stock[h].food-=food;return true;}}};
  const net=ctx.phones.network=new Network(ctx,{npc:ctx.npcs.get,has:()=>true,name:id=>id,
    show(){},asleep:()=>false,atWork:()=>false},()=>{});
  ctx.phones.text=net.text.bind(net);
  const led=new Ledger(ctx);
  for(const n of adults)led.open(n.id,'npc',n.id,n===b?100:0);
  led.seal(4);
  ctx.econ.account=id=>({balance:led.balance(id)});ctx.econ.pay=led.pay.bind(led);
  const s=ctx.town.support=new Support(ctx);
  ctx.commitments=new Commitments(ctx);
  const S={ctx,byId,list:adults,now:()=>time.worldSeconds,hour:()=>time.hour,day:()=>time.day,
    door:id=>({x:id==='Bill'?14:0,z:0}),text(){},log(){},hash:()=>2,econ:()=>ctx.econ,rng:()=>.5,
    homes:new Map(adults.map(n=>[n.home,[n]])),remember(){},blockNow:n=>n.plan.find(x=>x.s<=time.hour&&time.hour<x.e),
    replan(n,s,e,kind,place,rest){n.plan=[{s,e,kind,place,...rest}];}};
  S.home=new HomeLife(S);S.food=new Food(S);
  ctx.lives={supportOptions:(n,v)=>supportOptions(S,n,v),supportTry:(n,v,k)=>supportTry(S,n,v,k)};
  const soc=ctx.town.society={ctx,U:s.U,state:{},reserved:()=>false,record(){}};
  soc.neighbours=new Neighbours(soc);
  const advance=t=>{time.worldSeconds+=t;time.hour=time.worldSeconds/3600;net.tick();};
  const read=()=>{assert.equal(net.pending.length,1);advance(net.pending[0].readAt-S.now()+1);checkOffer(S,b);};
  function save(){
    const data=JSON.parse(JSON.stringify({s:s.serialize(),life:adults.map(n=>n.life),net:net.saveRequests()}));
    s.load(data.s);net.loadRequests(data.net);adults.forEach((n,i)=>n.life=data.life[i]);
  }
  function disclose(n=a){
    b.at=n.home;
    const v=soc.neighbours.chat(n,b);
    b.at=b.home;return v;
  }
  async function offer(n=a){
    const v=disclose(n);
    ctx.life={jev:{available:true}};ctx.npcs.choose=async()=>({src:'jev',key:'offer'});
    s.tick(b);await Promise.resolve();s.tick(b);
    assert.equal(v.state,'started');
    assert.equal(net.pending.length,1);return v;
  }
  function first(){
    b.at=a.home;a.pocket=[{id:'apple',qty:1,owner:a.id}];
    const record=ctx.commitments.agree(a,{kind:'give',requester:b.id,items:[{id:'apple',qty:1}]}).record;
    assert.equal(s.list(b).length,0);
    assert.ok(ctx.commitments.deliver(a,record.id).ok);
    assert.equal(a.pocket.length,0);assert.equal(b.pocket[0].owner,b.id);
    assert.equal(s.list(b).length,1);
    b.at=b.home;
  }
  return {a,b,c,d,ctx,S,s,soc,led,stock,net,advance,read,save,disclose,offer,first};
}

test('a declined or unread grocery request cools down per contact, including after a reload and a later shop',()=>{
  for(const mode of ['declined','timeout','legacy','undated']){
    const {a,b,c,S,ctx,stock,advance,net}=scene(),record={};
    const A=ctx.town.agency={ctx,of:()=>record,person:()=>record};
    const P=A.persistence=new Persistence(A);
    a.life.today.caring=true;
    S.food.checkHousehold(a.home,[a],S.hour());
    const r=P.pending(a,a.life.foodRequest);
    assert.equal(groceryTry(S,a,r,'help').state,'started');
    r.state='started';assert.equal(r.data.to,b.id);
    b.life.today.caring=true;
    advance(mode==='timeout'?3601:1100);checkRequest(S,a);
    assert.equal(r.state,'dropped');assert.equal(net.stats.texts,1);
    const k=S.home.st(a.home);
    if(mode==='legacy'||mode==='undated')k.foodAsked=[b.id];
    if(mode==='undated')delete k.requestDay;
    const reload=()=>S.home.load(JSON.parse(JSON.stringify(S.home.serialize())));
    reload();stock.Alex.food=5;
    const candidate=()=>groceryOptions(S,a,{data:{home:a.home}}).find(x=>x.action==='help')?.key;
    assert.equal(candidate(),undefined);
    stock.Alex.food=0;
    for(const day of [2,3,4]){
      ctx.time.day=day;ctx.time.worldSeconds=86400*(day-1)+36000;
      reload();
      assert.equal(candidate(),day===4?b.id:c.id,mode);
    }
    assert.equal(net.stats.texts,1);
  }
});

test('a grocery cooldown cannot veto a voluntary visit or a separate medicine request',async()=>{
  const {a,b,S,offer,read,stock}=scene();
  const k=S.home.st(a.home);k.foodAsked=[b.id];k.requestDay=1;
  S.home.load(S.home.serialize());
  await offer();read();read();b.at=a.home;deliverGroceries(S,b);
  assert.equal(stock.Alex.food,2);
  a.kin={siblings:[b.id]};
  S.food.cantAfford(a.id,a.home,'medicine');
  assert.equal(a.life.today.funds.who,b.id);
});

test('only the confidant knows. Two real SMS reads and a visit return or pass on a real gift once',async()=>{
  for(const forward of [false,true]){
    const {a,b,c,d,S,s,net,first,offer,stock,read,save}=scene(),recipient=forward?c:a;
    first();save();
    assert.equal(s.open(b,a)?.kind,'gift');
    await offer(recipient);save();
    assert.equal(s.needs(d).length,0);assert.equal(s.list(d).length,0);
    assert.equal(stock.Bill.food,9);read();save();
    assert.equal(stock.Bill.food,9);assert.equal(net.stats.texts,2);
    read();save();
    assert.equal(stock.Bill.food,7);
    assert.equal(b.life.foodDrop.qty,2);
    deliverGroceries(S,b);assert.equal(stock[recipient.id].food,0);
    b.at=recipient.home;deliverGroceries(S,b);deliverGroceries(S,b);
    assert.equal(stock[recipient.id].food,2);assert.equal(s.needs(b)[0].state,'done');
    assert.equal(s.list(b)[1].status,forward?'forward':'returned');
    assert.equal(s.list(b).length,2);assert.equal(net.stats.texts,2);
    if(forward)assert.equal(s.list(a).length,1);
  }
});

test('no disclosure at a distance. Declining, restocking or changing shifts prevents the delivery',async()=>{
  for(const mode of ['no','restock','shift','late','reserve','moved','repeat']){
    const {a,b,S,s,ctx,offer,stock,read,net,advance,disclose}=scene();
    assert.equal(shareConcern(ctx,a,b),undefined);
    const v=await offer();
    if(mode==='no')a.rel.get(b.id).aff=-5;
    if(mode==='restock')stock.Alex.food=3;
    if(mode==='reserve')stock.Bill.food=3;
    if(mode==='repeat')a.life.today.invite='earlier';
    read();assert.equal(net.stats.read,1);
    if(mode==='shift')b.plan[0].kind='work';
    if(mode==='moved')a.home='elsewhere';
    if(mode==='late'){advance(3800);checkOffer(S,b);}else read();
    assert.equal(b.life.foodDrop,undefined,mode);
    assert.equal(stock.Bill.food,mode==='reserve'?3:9);
    assert.equal(s.list(b).length,0);
    assert.ok(['declined','missed'].includes(v.state),mode);
    assert.equal(disclose(),undefined);
  }
});

test('a visit for company earns credit only after ten uninterrupted minutes at the same home',async()=>{
  const {a,b,S,s,offer,read,advance,save,stock}=scene();
  stock.Alex.food=4;a.needs.social=.18;
  await offer();read();read();
  assert.equal(s.list(b).length,0);
  b.at=a.home;checkOffer(S,b);advance(500);checkOffer(S,b);assert.equal(s.list(b).length,0);
  a.inside=false;checkOffer(S,b);a.inside=true;checkOffer(S,b);
  advance(300);save();checkOffer(S,b);assert.equal(s.list(b).length,0);
  advance(300);checkOffer(S,b);
  assert.equal(s.list(b)[0].kind,'company');assert.ok(Math.abs(a.needs.social-.33)<1e-8);
  assert.equal(stock.Bill.food,9);
});

test('an interrupted donation comes home once and never settles an earlier kindness',async()=>{
  const {a,b,S,s,offer,read,stock,first,save}=scene();
  first();await offer();read();read();save();
  assert.equal(stock.Bill.food,7);
  b.plan=[{kind:'home',place:b.home,s:0,e:24}];
  deliverGroceries(S,b);deliverGroceries(S,b);
  assert.equal(stock.Bill.food,9);assert.equal(stock.Alex.food,0);
  assert.equal(s.needs(b)[0].state,'missed');assert.equal(s.open(b,a).kind,'gift');
  assert.equal(a.life.today.invite,undefined);
});

test('care counts after time together, only a present parent learns of the cover and children owe nothing',()=>{
  const {a,b,c,d,S,s,advance}=scene();
  c.age=7;c.home=a.home;c.kin={parents:[a.id]};
  c.life.today={carer:b.id,sick:true};
  c.at=a.home;a.at='work';careReceived(S,c);advance(610);careReceived(S,c);
  b.at=a.home;careReceived(S,c);advance(500);careReceived(S,c);
  assert.equal(s.list(c).length,0);
  advance(100);careReceived(S,c);
  assert.equal(s.list(c)[0].child,true);assert.equal(s.open(c),undefined);
  assert.equal(s.list(a).length,0);
  a.at=a.home;careReceived(S,c);careReceived(S,c);
  assert.equal(s.list(a).length,1);assert.equal(s.list(a)[0].from,b.id);
  assert.equal(s.list(d).length,0);
});

test('one real cooked portion, a visitor at home and no duplicate credit for an empty tray',()=>{
  const {a,b,S,s}=scene();
  a.at=b.home;a.plan=[{kind:'visit',host:b.id,place:b.home,s:0,e:24,act:'guest'}];
  b.life.acts=[{eat:'dinner',s:11}];
  S.home.cook(b,{cook:'dinner',s:9,e:10});
  const sv={m:{},hold:{}},ate={};
  assert.equal(s.list(a).length,0);
  serveCooked(S.home,a,'dinner',b.home,sv,ate);
  serveCooked(S.home,a,'dinner',b.home,sv,ate);
  assert.equal(s.list(a).length,1);assert.equal(s.list(a)[0].kind,'food');
  assert.equal(S.home.st(b.home).portions.dinner.left,0);
  assert.equal(S.econ().pantry(b.home).food,8);
});

test('voluntary player gifts are specific and bounded. Paid service and rejection earn nothing',()=>{
  const {a,b,ctx,s}=scene();
  a.inside=false;a.relationshipWithPlayer=10;
  let count=5;
  ctx.player={position:{x:5,z:0},inventory:{has:()=>count>0,get:()=>({}),remove:()=>count-->0}};
  receive(ctx,b,'tea',1,'service');
  assert.equal(s.list(b).length,0);
  a.relationshipWithPlayer=-20;
  assert.equal(give(ctx,a,'apple').ok,false);assert.equal(count,5);
  assert.equal(s.list(a).length,0);
  a.relationshipWithPlayer=10;
  for(let i=0;i<5;i++)assert.ok(give(ctx,a,'apple').ok);
  assert.equal(count,0);assert.equal(a.pocket.length,5);
  assert.equal(s.list(a).length,1);assert.equal(s.list(a)[0].item,'apple');
});

test('a real sale earns no credit. A free transfer counts and only an actual witness learns of it',()=>{
  const {a,b,c,d,ctx,s,led}=scene();
  for(const n of [a,b,c,d])n.inside=false;
  a.pocket=[{id:'apple',qty:1},{id:'water',qty:1}];
  ctx.econ.shops={shop:{}};ctx.econ.price=()=>1;
  ctx.awareness={sense:n=>n===c?'seen':'heard'};
  assert.equal(exchange(s.U,a,b,{kind:'sell',item:'apple',amount:1,min:1}).status,'done');
  assert.equal(led.balance(b.id),99);assert.equal(led.balance(a.id),1);
  assert.equal(s.list(b).length,0);
  assert.equal(exchange(s.U,a,b,{kind:'give',item:'water'}).status,'done');
  assert.equal(s.list(b).length,1);assert.equal(s.list(c)[0].status,'witnessed');
  assert.equal(s.list(d).length,0);assert.equal(led.audit().drift,0);
});

test('request fatigue applies to actual repeated favours, never a status question or hunger',async()=>{
  const {a,ctx,s,advance}=scene();
  ctx.player={position:{x:70,z:0},stats:{hunger:70}};
  a.relationshipWithPlayer=30;
  const input={op:'request',spec:{kind:'give',items:[{id:'apple',qty:1}]}};
  for(let i=0;i<4;i++){
    await resolveFavour(ctx,a,'Can I have an apple?',input,()=>true);
    advance(400);
  }
  assert.equal(s.pressure(a,'player'),4);
  a.pocket=[{id:'apple',qty:1}];
  const refusal=await resolveFavour(ctx,a,'Can I have an apple?',input,()=>true);
  assert.match(refusal.say,/quite a bit/);
  const before=s.pressure(a,'player');
  await resolveFavour(ctx,a,'Have you helped me?',{op:'say',say:'No.'},()=>true);
  advance(400);ctx.player.stats.hunger=5;
  await resolveFavour(ctx,a,'Can I have an apple?',input,()=>true);
  assert.equal(s.pressure(a,'player'),before);
  assert.equal(ctx.commitments.active(a)?.status,'collected');
  assert.equal(s.list(a).length,0);
});

test('family shopping money requires a read, willingness, current need and a protected £80 reserve',()=>{
  for(const mode of ['yes','restocked','decline','short','late']){
    const {a,b,S,s,net,led,advance,save,stock}=scene();
    a.kin={siblings:[b.id]};
    S.food.cantAfford(a.id,a.home,'food');S.food.cantAfford(a.id,a.home,'food');save();
    assert.equal(net.pending.length,1);assert.equal(led.balance(b.id),100);
    if(mode==='restocked')stock.Alex.food=4;
    if(mode==='short')stock.Bill.food=0;
    if(mode==='decline')b.rel.get(a.id).aff=-50;
    advance(mode==='late'?3700:1100);
    checkRelative(S,a);checkRelative(S,a);
    const paid=mode==='yes'?20:0;
    assert.equal(led.balance(b.id),100-paid);assert.equal(led.balance(a.id),paid);
    assert.equal(led.audit().drift,0);
    assert.equal(s.pressure(b,a),0);
    assert.equal(s.list(a).length,paid?1:0);
  }
});
