import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld } from './play-traffic.mjs';
import { QuestBook } from '../src/story/quests.js';
import { Carry } from '../src/story/carry.js';
import { Events, EVENT_DEFS } from '../src/story/events/scheduler.js';
import { Ledger } from '../src/econ/ledger.js';
import { tipBusker } from '../src/story/events/moments.js';

function scene() {
  const {ctx,bus}=makeWorld(1987);
  const actors=new Map(), actions=new Set(), items=new Map(), fires=[];
  const {Object3D,Vector3,Scene}=ctx.THREE;
  ctx.scene=new Scene();
  ctx.npcs={
    spawn({id}) {
      assert.ok(!actors.has(id));
      const object3D=new Object3D();
      const n={id,object3D,position:object3D.position,say(){},despawn(){actors.delete(id);}};
      actors.set(id,n); return n;
    }, get:id=>actors.get(id),despawn:id=>actors.delete(id),
  };
  ctx.interact={register(def){actions.add(def);return ()=>actions.delete(def);}};
  ctx.life.dispatch={fx:{fires,start(x,z,o){const fire={...o,x,z};fires.push(fire);return fire;}}};
  ctx.player={position:new Vector3(),forward:new Vector3(1,0,0),stats:{money:1},addMoney(n){this.stats.money+=n;},
    inventory:{add(it){items.set(it.id,it);},remove(id){items.delete(id);}}};
  ctx.time.worldSeconds=86400;ctx.time.clockString=()=>"12:00";
  const s={ctx,bus,pierMid:()=>({x:14,z:16}),log(){},flags:{},actors:[],narrator:{say(){}}};
  s.carry=new Carry(s);
  const Q=s.quests=new QuestBook(s), E=s.events=new Events(s);
  const load=(quests=Q.serialize(),events=E.serialize())=>{
    const clone=v=>JSON.parse(JSON.stringify(v)), rows=clone(quests);
    s.carry.held=null; E.cancelAll(true); E.load(clone(events),rows);
    Q.load(rows); E.resume(); E.resume();
  };
  return {s,ctx,Q,E,load,items,actors,actions,fires};
}

for(const {id} of EVENT_DEFS)test('Save reopens one '+id+' scene, retaining actor identity and props',()=>{
  const {ctx,E,load,actors,actions}=scene();
  const e=E.trigger(id);
  assert.ok(e);
  const a=e.actors[0];
  if(a?.handle)a.handle.pocket=[{id:'bread',qty:3}];
  e.simT=4.875;
  const ids=e.actors.map(x=>x.id), counts=[actors.size,actions.size,ctx.scene.children.length];
  load();
  const b=E.active.get(id);
  assert.ok(b);
  assert.equal(b.simT,4.875);
  assert.deepEqual(b.actors.map(x=>x.id),ids);
  assert.deepEqual([actors.size,actions.size,ctx.scene.children.length],counts);
  if(a?.handle)assert.deepEqual(b.actors[0].handle.pocket,[{id:'bread',qty:3}]);
});

test('A paused rescue keeps a held person and safe names, awards once, and stays resolved',()=>{
  const {ctx,E,load,s,Q,fires}=scene();
  ctx.time.paused=true;
  const e=E.trigger('fire'),d=e.data;
  const away=[d.face.x+4,d.face.z+2.85];
  d.people[2].setPos(d.face.x,d.face.z+7);
  E.update(.15);assert.match(Q.get('ev_fire').desc,/out of the road/);
  d.people[2].setPos(...away);
  s.carry.pick(d.carryables[1]);
  E.update(.15); load();
  const b=E.active.get('fire');
  assert.equal(s.carry.held,b.data.carryables[1]);
  assert.equal(fires.length,1);
  E.update(.15);
  assert.equal(b.simT,0);
  assert.match(Q.get('ev_fire').desc,/Mr Lowe/);
  s.carry.drop(); for(const a of b.data.people)a.setPos(...away);
  E.update(.15);
  assert.match(Q.get('ev_fire').desc,/All three clear/);
  ctx.time.paused=false;
  E.update(.15);load();
  assert.ok(Q.isDone('ev_fire')); assert.equal(s.flags.helped,1);
  assert.equal(E.active.size,0);
  assert.match(Q.get('ev_fire').desc,/Ron, Kit and Mr Lowe/);
});
test('Crew never credited before arrival, unsuccessful quest remembers actual help',()=>{
  const {E,Q}=scene(), e=E.trigger('fire');
  e.simT=59;
  E.update(.1);assert.ok(Q.isActive('ev_fire'));
  e.data.fx.water={x:1,z:1};
  E.update(.1);assert.equal(Q.state('ev_fire'),'failed');
  assert.match(Q.get('ev_fire').desc,/fire crew/);
  assert.ok(e.data.people.every(a=>a.handle.rescued.player===false));
});
test('An older save lacking its cast keeps its record without fabricating a rescue',()=>{
  const {E,Q,load,s}=scene();E.trigger('fire');load(Q.serialize(),{cool:{}});
  assert.equal(E.active.size,0);
  assert.equal(Q.state('ev_fire'),'interrupted');
  assert.equal(s.flags.helped,undefined);
});
test('The passports stay in the bag until handed back once',()=>{
  const {ctx,E,actions,load,items,Q}=scene();E.trigger('flight');
  function press(label){const act=[...actions].flatMap(r=>r.actions(ctx)).find(a=>a.label===label); assert.ok(act);act.run();}
  press('Pick up the passports');load();
  assert.equal(items.size,1);assert.equal(E.active.get('flight').data.pp.visible,false);
  press('Are these yours?');E.update(.01);load();
  assert.equal(items.size,0);assert.ok(Q.isDone('ev_flight'));
});
test('A visiting busker receives exactly one coin, with no extra debit after a reload',()=>{
  const {ctx,E,load}=scene();
  const L=ctx.econ=new Ledger(ctx), a=L.outside;
  tipBusker(E.trigger('busker'));load();
  tipBusker(E.active.get('busker'));assert.equal(L.bal('player'),0);assert.equal(L.outside-a,100);
  const next=E.trigger('busker');tipBusker(next);
  assert.equal(!!next.data.coin,false);assert.equal(L.outside-a,100);
});

import { createInventory, ITEMS } from '../src/player/needs.js';
import { settleQuiz } from '../src/story/events/people.js';
import { PlayerSide } from '../src/econ/player.js';
import { wireEvents } from '../src/minds/events.js';
import { Approach } from '../src/minds/approach.js';

test('Score, not peeking, determines the quiz result. Pie comes out of pub stock exactly once.',()=>{
  const {ctx,E,s,load}=scene();
  let pies=1,staff=[];
  ctx.story=s;
  const I=ctx.player.inventory=createInventory(ctx,ctx.player);
  const ledger=new Ledger(ctx);
  const bar=new PlayerSide({ctx,ledger,clock:{},atCounter:()=>staff,trade:{closed:()=>false},supply:{
    isOpen:()=>true,stockOf:()=>pies,
    take:(place,item,n,buyer,paid)=>{assert.deepEqual([place,item,n,buyer,paid],['pub','pie',1,'player',0]);pies--;return 1;},
  }});
  const redeem=()=>bar.redeemQuiz(ITEMS.pie);
  const lose=E.trigger('quiz');Object.assign(lose.data,{score:3,cheats:3});settleQuiz(lose);
  assert.equal(I.count('quiz_pie'),0);assert.equal(s.flags.quizCheated,1);
  const win=E.trigger('quiz');win.data.score=4;settleQuiz(win);settleQuiz(win);
  assert.equal(I.count('quiz_pie'),1);
  const saved=JSON.parse(JSON.stringify(I.serialize()));
  load();I.load(saved);
  assert.match(redeem(),/staffed/); staff=[{}];pies=0;
  assert.match(redeem(),/Out of pies/);assert.equal(I.count('quiz_pie'),1);pies=1;
  const add=I.add; I.add=()=>false;
  assert.match(redeem(),/Make room/); assert.equal(pies,1);
  I.add=add;assert.match(redeem(),/redeemed/);assert.equal(pies,0);
  assert.equal(I.count('pie'),1);assert.equal(I.count('quiz_pie'),0);assert.match(redeem(),/No voucher/);
  assert.equal(ledger.bal('player'),100);assert.equal(ledger.outside,0);
  const extra=E.trigger('quiz');I.add=()=>false;extra.data.score=5;settleQuiz(extra);
  assert.equal(s.flags.piesAtBar,1);I.add=add;pies=1;
  assert.match(redeem(),/redeemed/);assert.equal(s.flags.piesAtBar,0);
});
test('Biscuit follows his name or a voluntary one-unit gift, with no phantom food',()=>{
  const {ctx,E,actions,load}=scene(),inv=ctx.player.inventory=createInventory(ctx,ctx.player);
  const options=()=>[...actions].flatMap(r=>r.actions(ctx));
  E.trigger('biscuit');
  assert.ok(!options().some(a=>a.key==='G'));
  options().find(a=>/Call Biscuit/.test(a.label)).run();
  load();assert.equal(E.active.get('biscuit').data.mode,'follow');assert.equal(inv.count('eggs'),0);
  E.trigger('biscuit');inv.add('eggs',2);
  const give=options().find(a=>a.key==='G');give.run();give.run();
  assert.equal(inv.count('eggs'),1);assert.equal(E.active.get('biscuit').data.mode,'follow');
});
test('An unseen rescue is not retold as a witnessed act. A subsequent face-to-face approach requires consent.',()=>{
  const {ctx}=scene();
  const n={id:'sam',name:'Sam',position:{x:1,z:0},persona:{},relationshipWithPlayer:0};
  const v={...n,id:'nell',name:'Nell'},other={...n,id:'obscured'},heard=[];
  ctx.awareness={canSeePoint:o=>o!==other};
  const sys={list:[v,n,other],say(){},setOverride:(person,task)=>person.override=task};
  const m={sys,ctx,stats:{approaches:0},note(){},rnd:()=>.25,now:()=>({day:1}),newSid:()=>1,npc:id=>sys.list.find(o=>o.id===id),
    add:(id,fact)=>heard.push({id,...fact}),closeness:()=>0};
  wireEvents(m);
  ctx.bus.emit('story:quest',{id:'prologue',state:'done'});
  const memory=heard.find(h=>h.id==='sam');
  assert.equal(memory.source,'aftermath');assert.doesNotMatch(memory.tell,/pulled/);
  assert.equal(heard.some(o=>o.id==='obscured'),false);
  const A=new Approach(m),candidate={n,f:{approached:new Set()},m:memory};
  A.start(candidate); A.follow(.1);
  assert.equal(A.stats.opened,0);
  const reply=n._offerChat();assert.equal(A.stats.opened,1);assert.doesNotMatch(reply.greeting,/saw the whole thing/);
  A.start(candidate); n.override={type:'hide',hazard:true};A.follow(.1);
  assert.equal(n._offerChat,undefined);assert.equal(n.override.hazard,true);
  A.start(candidate);ctx.bus.emit('game:loaded');assert.equal(n._offerChat,undefined);
});

test('A busker with a local wallet keeps the tip',()=>{
  const {ctx,E}=scene(), L=ctx.econ=new Ledger(ctx),e=E.trigger('busker'),id=e.data.b.id;
  L.open(id,'resident','Local musician'); L.account=id=>L.acc.get(id);
  tipBusker(e);assert.equal(L.bal(id),100);assert.equal(L.bal('player'),0);assert.equal(L.outside,0);
});
test('A fresh page with an as-yet unannounced event can still start its quest',()=>{
  const a=scene(),b=scene();
  a.E.trigger('comeback');
  b.load(a.Q.serialize(),a.E.serialize());
  b.ctx.bus.emit('time:pause',{reason:'player'});
  assert.ok(b.Q.isActive('ev_comeback'));
});
