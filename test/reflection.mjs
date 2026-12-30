import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Society } from '../src/town/society.js';
import { makeU } from '../src/town/util.js';
import { MindFile, normalise } from '../src/minds/store.js';
import { Links } from '../src/minds/links.js';
import { setCompanion } from '../src/npc/everyday.js';
import { Food } from '../src/lives/food.js';

function village(){
  const list=['Alan','Beth','Cal','Dee','Ed','Flo'].map(id=>({id,name:id,first:id,rel:new Map(),age:35,life:{},needs:{},
    persona:{social:'ambivert',temperament:'gentle'},plan:[],home:'house'+id}));
  for(const n of list)for(const o of list)if(n!==o)n.rel.set(o.id,{aff:60,kind:'close friend'});
  const time={worldSeconds:72000,hour:20,day:1}, ctx={time,bus:new EventEmitter(),npcs:{list,get:id=>list.find(n=>n.id===id)}};
  const fs=Object.fromEntries(list.map(n=>[n.id,new MindFile(n.id,n.name)]));
  let sid=0;
  const M={ctx,npc:ctx.npcs.get,first:id=>id,file:id=>fs[id],newSid:()=>'s'+ ++sid,closeness:()=>.83,
    now:()=>({t:time.worldSeconds,day:time.day}),add(id,m){return fs[id].add(normalise(m,M.now())).mem;}};
  const L=new Links(M);
  ctx.minds={review:L.review.bind(L),add:M.add,closeness:M.closeness};
  const U=makeU(ctx), T=ctx.town={U,gatherings:{free:()=>false}};
  const s=T.society=new Society(T);
  const at=(day,h=22)=>{Object.assign(time,{worldSeconds:U.at(day,h),day,hour:h});s.tick();};
  const incident=(id='Alan')=>M.add(id,{kind:'crime',priority:'high',key:'incident:case-1',valence:-.9,text:'Someone took my shopping.'});
  return {ctx,s,t:s.thoughts,M,L,at,incident,list};
}
test('22:00 is once per night, pause and skips respect evidence, graph links to the memory',()=>{
  const {t,ctx,incident,at,L,M}=village();
  incident();
  M.add('Beth',{kind:'rumour',text:'Someone took my shopping.',valence:-.9});
  M.add('Cal',{kind:'routine',text:'Shift at work.'});
  at(1,21.99);ctx.time.paused=true;at(1);assert.deepEqual(t.of('Alan'),[]);
  ctx.time.paused=false;at(2,8);
  assert.equal(t.of('Alan').length,1);assert.equal(t.of('Alan')[0].day,1);
  assert.equal(t.of('Beth').length+t.of('Cal').length,0);
  const graph=L.graph('Alan','insight:safety:1');
  assert.equal(graph.nodes[0].source,'Reflection');
  assert.ok(graph.edges.some(e=>e.i===0 && graph.nodes[e.j].id==='incident:case-1'));
  at(2,9);assert.equal(t.of('Alan').length,1);
  assert.ok(L.motivation('Alan').friend>0);
});
test('only suggestions actually spoken travel. Listeners weigh them overnight and never inherit private details',()=>{
  const {s,t,at,incident,M,list:[a,b,c,d]}=village();
  incident();incident('Dee');at(1);at(2,9);
  const line=t.offer(a,b);
  assert.ok(line);assert.equal(t.of(b.id).length,0);assert.equal(t.data.links.length,0);
  assert.equal(t.spoken(a,b,line[2]),true);
  assert.equal(t.spoken(a,b,line[2]),false);
  t.meet(a,c);
  assert.deepEqual(t.groups(),[]);
  const save=JSON.parse(JSON.stringify(s.serialize()));s.load(save);
  at(2);
  assert.deepEqual(t.groups(),[{topic:'safety',ids:['Alan','Beth','Cal']}]);
  assert.equal(t.of(b.id)[0].via,a.id);
  assert.doesNotMatch(JSON.stringify(M.file(b.id).mems),/shopping/);
  assert.ok(t.of(d.id).length);
  assert.equal(t.of('Ed').length,0);
  at(3,10);t.meet(b,c);at(3);
  assert.equal(t.of(c.id).length,1);
  at(10);assert.deepEqual(t.groups(),[]);
});
test('independent counterevidence weakens a conviction and leaves the old account intact',()=>{
  const {t,at,incident,M}=village();incident();at(1);const first=t.of('Alan')[0];
  at(2,13);M.add('Alan',{kind:'justice',text:'The police returned my stolen property.',valence:.35});
  at(2);const second=t.of('Alan')[0];
  assert.ok(second.change<0 && second.strength<first.strength);
  assert.equal(second.previous,first.text);
  assert.notEqual(first.text,second.text);
  assert.equal(first.strength,t.of('Alan')[1].strength);
});
test('a shared walk needs a real friend nearby going to the same place',()=>{
  const {ctx,at,incident,list:[a,b]}=village();
  const sys={ctx,byId:new Map([[a.id,a],[b.id,b]])};
  for(const n of [a,b]){n.goal={kind:'place',place:'square'};n.position={x:1,z:1};}
  incident();at(1);
  setCompanion(sys,a);setCompanion(sys,b);assert.equal(a.walkWith,b);assert.equal(b.walkWith,a);
  b.goal.place='library';setCompanion(sys,a);assert.equal(a.walkWith,null);
});
test('one bounded model batch, valid doubts change action, invalid rows keep fallback',async()=>{
  const {ctx,t,at,incident,list}=village();
  let calls=0;
  ctx.brain={online:true,async ask(r){
    calls++;assert.equal(JSON.parse(r.messages[0].content).length,4);
    return {json:{thoughts:[{row:0,thought:'I reckon this could cause more fuss.',approach:'doubt'},
      {row:1,thought:'I am posting a message.',approach:'announce'},{row:2,thought:'<script>',approach:'share'}]}};
  }};
  for(const n of list)incident(n.id);
  at(1);await t.pending;at(1,23);at(1,23.5);
  assert.equal(calls,1);
  const revised=list.filter(n=>t.of(n.id)[0].ai);
  assert.equal(revised.length,1);assert.equal(t.strength(revised[0].id,'safety'),0);
});
test('late answers never cross save slots or overwrite later evidence',async()=>{
  const {ctx,t,s,at,incident}=village();
  let send;
  ctx.brain={online:true,ask:()=>new Promise(r=>send=r)};
  incident();at(1);const pending=t.pending;
  s.load(JSON.parse(JSON.stringify(s.serialize())));
  send({json:{thoughts:[{row:0,approach:'doubt',thought:'I cannot possibly agree.'}]}});
  await pending;at(1,23);assert.equal(t.of('Alan')[0].ai,false);
  s.load();assert.equal(t.of('Alan').length,0);
});
test('an invented anecdote cannot enter the journal or travel with a genuine judgement',async()=>{
  const {ctx,t,incident,at,list:[a,b]}=village();
  ctx.brain={online:true,ask:async()=>({json:{thoughts:[
    {row:0,approach:'share',thought:'My bike chain slipped and I promised to ride home with Sam.'}
  ]}})};
  incident();at(1);await t.pending;at(1,23);
  assert.equal(t.of('Alan')[0].ai,true);
  assert.equal(t.of('Alan')[0].approach,'share');
  assert.doesNotMatch(t.fact(a.id),/bike|Sam/);
  t.meet(a,b);assert.doesNotMatch(JSON.stringify(t.data),/bike|Sam/);
});
test('a failed turnout changes the minds of actual participants and cannot recruit new people',()=>{
  const {t,incident,M,at}=village();
  incident();at(1);at(2,14);
  for(const id of ['Alan','Beth'])M.add(id,{text:'I turned up but the watch fell through.',kind:'initiative',key:'failed:safety:2',valence:-.2});
  at(2);
  assert.ok(t.of('Alan')[0].change<0);
  assert.deepEqual(t.of('Beth'),[]);
});
test('shopping can wait for a meeting, urgent items go to a free housemate first',()=>{
  const {ctx,s,list:[a,b]}=village();
  s.reserved=id=>id===a.id;
  a.life.today={};b.life.today={};
  const sent=[];
  let urgent=false;
  const food=new Food({ctx,blockNow:()=>({kind:'leisure',e:21}),rng:()=>0,
    econ:()=>({shoppingList:()=>[{cat:'food',urgent}]})});
  food.needShop=(who,rush)=>sent.push([who.id,rush]);
  food.checkHousehold('home',[a],19);
  assert.deepEqual(sent,[]);
  urgent=true;
  food.checkHousehold('home',[a,b],19);
  food.checkHousehold('home',[a],19);
  assert.deepEqual(sent,[[b.id,true],[a.id,true]]);
});
test('a direct question can bring back an older view about a different subject',()=>{
  const {t,M,at,incident}=village();
  incident();at(1);at(2,12);
  M.add('Alan',{kind:'hospital',priority:'high',valence:-.8,text:'I needed an ambulance.'});
  at(2);
  assert.match(t.fact('Alan'),/poorly/);
  assert.match(t.fact('Alan','Do you feel safe walking home?'),/safer/);
});
