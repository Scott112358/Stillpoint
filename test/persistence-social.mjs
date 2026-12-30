import test from 'node:test';
import assert from 'node:assert/strict';
import { Persistence } from '../src/town/persistence.js';
import { decide } from '../src/town/persistence-choice.js';
import { Meetings } from '../src/town/meetings.js';
import { Attend } from '../src/town/attend.js';
import { Gatherings } from '../src/town/gatherings.js';
import { makeU } from '../src/town/util.js';
import { Food } from '../src/lives/food.js';
import { HomeLife } from '../src/lives/homelife.js';
import { groceryOptions,groceryTry,checkRequest } from '../src/lives/food-request.js';
import { deliverGroceries } from '../src/lives/grocery-help.js';
import { Network } from '../src/phones/core.js';

function scene(){
  const time={day:1,worldSeconds:36000,hour:10},clock=h=>{time.hour=h;time.worldSeconds=h*3600;};
  const adults=['Alex','Bill'].map(id=>({id,role:'townsfolk',age:33,life:{health:1,today:{},acts:[]},
    first:id,name:id,home:id,at:id,inside:true,position:{x:0,y:0,z:0},settled:true,traits:['generous'],
    needs:{hunger:.2,energy:.9},rel:new Map(),plan:[{s:0,e:24,kind:'home',place:id}]}));
  const [a,b]=adults;
  a.rel.set(b.id,{aff:95});b.rel.set(a.id,{aff:95});
  const stock={Alex:{food:0},Bill:{food:9}},messages=[],rows=new Map(),member=id=>adults.find(n=>n.id===id);
  const ctx={time,npcs:{list:adults,get:member},world:{weather:'clear'},town:{},
    layout:{place:id=>({id,name:id,center:{x:0,z:0},entrance:{x:0,z:0}})},
    phones:{has:()=>true,contacts:id=>adults.filter(n=>n.id!==id),
      text:(from,to,text)=>new Promise(resolve=>messages.push({from,to,text,resolve}))},
    econ:{pantry:h=>stock[h],shoppingList:()=>[{urgent:true,cat:'food'}],
      consume(h,{food}){if(stock[h].food<food)return false;stock[h].food-=food;return true;}}};
  const agent=ctx.town.agency={ctx,of:id=>rows.get(id),person(id){if(!rows.has(id))rows.set(id,{});return rows.get(id);}};
  const P=agent.persistence=new Persistence(agent);
  const S={ctx,byId:new Map(adults.map(n=>[n.id,n])),list:adults,day:()=>time.day,hour:()=>time.hour,
    now:()=>time.worldSeconds,hash:()=>10,econ:()=>ctx.econ,door:id=>({x:id===a.home?0:14,z:0}),
    text(){},log(){},remember(){},blockNow:n=>n.plan.find(b=>time.hour>=b.s&&time.hour<b.e),
    homes:new Map([[a.home,[a]],[b.home,[b,{id:'child'}]]]),
    replan(n,s,e,kind,place,extra){n.plan=[{s,e,kind,place,...extra}];}};
  S.food=new Food(S);S.home=new HomeLife(S);
  ctx.lives={groceryOptions:(n,r)=>groceryOptions(S,n,r),groceryTry:(n,r,k)=>groceryTry(S,n,r,k)};
  const U=makeU(ctx),T={U};
  const soc=T.society=ctx.town.society={U,T,ctx,state:{sessions:[],clubs:[],couples:[],planned:1},isClosed:()=>false,
    reserved:()=>false,met(){},record(){},outing(){}};
  soc.meetings=new Meetings(soc);
  T.attend=new Attend(T);
  const G=T.gatherings=ctx.town.gatherings=new Gatherings(T);
  function choose(row,key){
    const actions=P.options(a,row);
    assert.ok(actions.some(o=>o.action===key),JSON.stringify(actions));
    P.apply(a,row,actions,{key},decide(ctx,a,agent.of(a.id),row,actions));
  }
  const read=async (i=0)=>{messages[i].resolve({read:true});await Promise.resolve();};
  function ask(){
    a.life.today.caring=true;a.plan[0].act='caring';
    S.food.checkHousehold(a.home,[a],time.hour);
    const r=P.pending(a,a.life.foodRequest);
    assert.deepEqual(P.options(a,r).map(o=>o.action),['help']);
    choose(r,'help');return r;
  }
  function cancel(answer='yes'){
    G.plan={day:1,place:'park',idea:'a walk',host:a.id,cancelled:true,change:'Cancelled due to rain.',
      pairs:[],guests:[{id:a.id,answer:'yes'},{id:b.id,from:a.id,via:'chat',answer,changeHeard:35000}]};
    G.finish();
    return P.pending(a,'meet/outing/Alex/1');
  }
  return {a,b,ctx,P,S,soc,G,stock,clock,messages,choose,read,ask,cancel};
}

function networkScene(){
  const f=scene(),{a,ctx,P,soc,clock,messages}=f;
  ctx.bus={emit:(kind,msg)=>{if(kind==='phones:text')messages.push(msg);}};
  const people={has:ctx.phones.has,npc:ctx.npcs.get,name:id=>id,show(){},asleep:()=>false,atWork:()=>false};
  const net=ctx.phones.network=new Network(ctx,people,()=>{});
  ctx.phones.text=net.text.bind(net);
  const snapshot=()=>JSON.parse(JSON.stringify({requests:net.saveRequests(),state:soc.state,
    rows:ctx.town.agency.of(a.id).setbacks,now:ctx.time.worldSeconds}));
  function load(save=snapshot()){
    const d=structuredClone(save);
    ctx.time.worldSeconds=d.now;ctx.time.hour=d.now/3600;
    net.loadRequests(d.requests);
    soc.state=d.state;ctx.town.agency.of(a.id).setbacks=d.rows;
    return P.pending(a,d.rows[0].id);
  }
  function advance(){
    assert.equal(net.pending.length,1);
    clock((net.pending[0].readAt+1)/3600);net.tick();
  }
  return {...f,net,snapshot,load,advance,people};
}

test('an unanswered request resumes the original network delay and saves the real read without resending',()=>{
  const {a,b,S,net,ctx,stock,messages,ask,load,advance,snapshot,people}=networkScene();
  ask();const msg=net.pending[0],slot=snapshot();
  assert.equal(slot.requests.length,1);
  assert.ok(!JSON.stringify(slot.requests).includes('short of food'));
  load(slot);load(slot);
  assert.equal(net.pending[0].id,msg.id);assert.equal(net.pending[0].readAt,msg.readAt);
  assert.equal(net.pending[0].res,undefined);
  checkRequest(S,a);assert.equal(b.life.foodDrop,undefined);
  ctx.time.paused=true;advance();assert.equal(net.stats.read,0);
  ctx.time.paused=false;people.asleep=()=>true;net.tick();checkRequest(S,a);
  assert.equal(b.life.foodDrop,undefined);assert.equal(net.stats.read,0);
  const delayed=net.pending[0].readAt;
  load();assert.equal(net.pending[0].readAt,delayed);
  people.asleep=()=>false;advance();assert.equal(net.stats.read,1);
  const r=load();assert.equal(net.pending.length,0);
  b.onPhone=true;checkRequest(S,a);assert.equal(stock.Bill.food,9);
  b.onPhone=false;
  checkRequest(S,a);checkRequest(S,a);
  assert.deepEqual(net.saveRequests(),[]);
  assert.equal(stock.Bill.food,7);assert.equal(stock.Alex.food,0);
  b.at=a.home;deliverGroceries(S,b);deliverGroceries(S,b);
  assert.equal(stock.Alex.food,2);assert.equal(r.state,'done');
  assert.equal(messages.length,1);assert.equal(net.stats.read,1);
});

test('an older slot cannot inherit a read or expose an unrelated text from the previous slot',()=>{
  const {a,b,S,net,ask,advance,snapshot,load,clock}=networkScene();
  ask();
  const save=snapshot();
  delete save.requests;
  delete save.rows[0].data.sms;
  advance();
  net.text(a.id,b.id,'An unrelated message',{kind:'outing'});
  net.text(a.id,'player','Private player message',{kind:'groceries'});
  assert.equal(net.saveRequests().length,1);
  const r=load(save);
  assert.equal(net.inboxes.size,0);assert.equal(net.pending.length,0);
  assert.deepEqual(net.saveRequests(),[]);
  checkRequest(S,a);assert.equal(r.state,'started');
  clock(11.2);checkRequest(S,a);assert.equal(r.state,'dropped');
  assert.equal(b.life.foodDrop,undefined);
});

test('missing, unrelated, malformed or old-slot receipts cannot order groceries',()=>{
  for(const mode of ['legacy','foreign','swapped','future','identity','no longer needed','unavailable']){
    const {a,b,S,net,ctx,stock,messages,ask,load,advance,snapshot,clock}=networkScene();
    ask();const slot=snapshot(),old=net.pending[0];
    advance();const other=snapshot();
    if(mode==='legacy')delete slot.requests;
    if(mode==='foreign'){
      const second=networkScene();second.ask();second.advance();
      slot.requests=second.snapshot().requests;slot.now=other.now;
      assert.equal(slot.requests[0].id,old.id);
      assert.notEqual(slot.requests[0].request,old.request);
    }
    if(mode==='swapped')slot.requests[0].to=a.id;
    if(mode==='future')slot.requests[0].readT=slot.now+7200;
    if(mode==='identity')ctx.npcs.get=id=>id===a.id?a:{...b};
    if(mode==='no longer needed')stock.Alex.food=2;
    if(mode==='unavailable')b.life.today.caring=true;
    const r=load(slot);
    assert.equal(old.read,true);
    assert.ok(!net.box(b.id).some(m=>m.request));
    if(net.pending.length)advance();
    checkRequest(S,a);assert.equal(b.life.foodDrop,undefined,mode);
    if(['legacy','foreign','swapped','future'].includes(mode))assert.equal(r.state,'started');
    clock(11.1);net.tick();checkRequest(S,a);
    assert.equal(r.state,mode==='no longer needed'?'done':'dropped',mode);
    assert.equal(stock.Bill.food,9);assert.equal(messages.length,1);
  }
});

test('a saved meeting needs two actual reads, the original answer and continuing availability',()=>{
  for(const mode of ['agreed','declined','work','expired','changed answer']){
    const {b,soc,cancel,choose,net,load,advance,snapshot,clock,messages}=networkScene();
    choose(cancel(),'retry');load();
    if(mode==='declined'||mode==='changed answer')b.rel.get('Alex').aff=-4;
    const tick=()=>soc.meetings.tick();
    tick();assert.equal(messages.length,1);advance();tick();
    assert.equal(messages.length,2);assert.equal(soc.state.sessions.length,0);
    const save=snapshot();
    if(mode==='changed answer')save.state.rainChecks[0].yes=true;
    const r=load(save);
    tick();assert.equal(soc.state.sessions.length,0);
    if(mode==='work')b.plan[0].kind='work';
    if(mode==='expired')clock(11.5);
    else advance();
    net.tick();tick();tick();
    if(mode==='changed answer'){clock(11.5);tick();}
    assert.equal(soc.state.sessions.length,mode==='agreed'?1:0,mode);
    assert.equal(r.state,mode==='agreed'?'started':'dropped',mode);
    assert.equal(messages.length,2);
  }
});

test('A carer can ask by phone. Delivery preserves three portions per donor household member and needs both at home',async()=>{
  const {a,b,ctx,S,stock,read,ask}=scene();
  const r=ask();
  const total=()=>stock.Alex.food+stock.Bill.food+(b.life.foodDrop?.qty||0);
  checkRequest(S,a);assert.equal(stock.Bill.food,9);
  ctx.time.hold=true;await read();checkRequest(S,a);assert.equal(stock.Bill.food,9);
  ctx.time.hold=false;checkRequest(S,a);checkRequest(S,a);
  assert.equal(b.life.foodDrop.qty,2);assert.equal(stock.Bill.food,7);assert.equal(total(),9);
  assert.equal(r.state,'started');deliverGroceries(S,b);assert.equal(stock.Alex.food,0);
  b.at=a.home;a.inside=false;deliverGroceries(S,b);assert.equal(stock.Alex.food,0);
  a.inside=true;S.ff=true;deliverGroceries(S,b);assert.equal(stock.Alex.food,0);
  S.ff=false;ctx.time.paused=true;deliverGroceries(S,b);assert.equal(stock.Alex.food,0);
  ctx.time.paused=false;deliverGroceries(S,b);deliverGroceries(S,b);
  assert.equal(r.state,'done');assert.equal(stock.Alex.food,2);assert.equal(total(),9);
  assert.equal(a.life.foodRequest,undefined);
});

test('A partial donation leaves the shortage open. A restocked home needs no delivery',async()=>{
  for(const restocked of [false,true]){
    const {a,b,S,P,stock,read,ask}=scene();
    const r=ask();await read();checkRequest(S,a);
    S.homes.get(a.home).push({life:{}},{life:{}});
    if(restocked)stock.Alex.food=3;
    b.at=a.home;
    deliverGroceries(S,b);checkRequest(S,a);deliverGroceries(S,b);
    if(restocked){
      assert.equal(r.state,'done');
      assert.equal(stock.Alex.food,3);assert.equal(b.life.foodDrop.qty,2);
      b.plan=[{s:0,e:24,place:b.home,kind:'home'}];b.at=b.home;
      deliverGroceries(S,b);assert.equal(stock.Bill.food,9);
    }else{
      assert.equal(stock.Alex.food,2);assert.equal(stock.Bill.food,7);
      assert.equal(r.state,'waiting');assert.deepEqual(P.options(a,r),[]);
    }
  }
});

test('A late read, changed circumstances, refusal or protected reserves cannot start a trip or trigger another request',async()=>{
  for(const mode of ['meal','work','care','reserve','refusal','late','restocked','moved','reload']){
    const {a,b,ctx,S,stock,read,ask,clock,P,messages}=scene();
    const r=ask();
    if(mode==='meal')b.life.acts=[{s:10,e:11,eat:true}];
    if(mode==='work')b.plan[0].kind='work';
    if(mode==='care')b.life.today.caring=true;
    if(mode==='reserve')stock.Bill.food=6;
    if(mode==='refusal')b.rel.get(a.id).aff=-1;
    if(mode==='late')clock(11.1);
    if(mode==='restocked')stock.Alex.food=3;
    if(mode==='moved')a.home='away';
    if(mode==='reload')ctx.town.agency.of(a.id).setbacks=[structuredClone(r)];
    const before=structuredClone(stock);
    await read();checkRequest(S,a);
    assert.equal(P.pending(a,r.id),undefined,mode);
    assert.equal(b.life.foodDrop,undefined,mode);assert.deepEqual(stock,before,mode);
    S.food.checkHousehold('Alex',[a],ctx.time.hour);
    assert.equal(messages.length,1);
  }
});

test('Interrupted groceries stay with the donor and return to the same pantry once',async()=>{
  const {a,b,S,stock,read,ask,clock}=scene();
  const r=ask();await read();checkRequest(S,a);
  b.plan=[{s:0,e:24,place:b.home,kind:'home'}];
  deliverGroceries(S,b);deliverGroceries(S,b);clock(12);checkRequest(S,a);
  assert.equal(stock.Bill.food,9);assert.equal(stock.Alex.food,0);assert.equal(r.state,'dropped');
});

test('An outing requires an original yes, two phone reads, travel and ten minutes together at the new place',async()=>{
  const {a,b,ctx,cancel,choose,read,soc}=scene();
  const r=cancel();ctx.world.weather='rain';
  choose(r,'adapt');
  const step=()=>soc.meetings.tick();
  step();assert.equal(soc.state.sessions.length,0);
  await read();step();assert.equal(soc.state.sessions.length,0);
  await read(1);step();
  const m=soc.state.sessions[0];
  assert.equal(m.place,'library');
  const time=h=>{ctx.time.hour=h;ctx.time.worldSeconds=h*3600;step();};
  time(m.start-.5);time(m.start);
  assert.deepEqual(m.routed,[a.id,b.id]);assert.equal(r.state,'started');
  a.at=m.place;time(m.start+.2);assert.equal(m.credited,false);
  b.at=m.place;time(m.start+.3);time(m.start+.46);assert.equal(m.credited,false);
  time(m.start+.48);assert.equal(r.state,'done');assert.equal(m.credited,true);
});

test('A declined, unanswered or now conflicting invitation cannot reserve somebody else’s day',async()=>{
  for(const answer of ['no','busy'])assert.equal(scene().cancel(answer),undefined);
  for(const mode of ['refuse','conflict','unread']){
    const {b,cancel,choose,read,soc,clock,messages}=scene();
    const r=cancel();choose(r,'retry');
    if(mode==='refuse')b.rel.get('Alex').aff=-5;
    if(mode==='unread')clock(12);
    await read();soc.meetings.tick();
    if(mode!=='unread'){
      if(mode==='conflict')b.plan[0].kind='work';
      await read(1);soc.meetings.tick();
    }
    soc.meetings.tick();
    assert.equal(r.state,'dropped',mode);assert.equal(soc.state.sessions.length,0);
    assert.equal(messages.filter(m=>m.from==='Alex').length,1);
  }
});
