import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Terrarium} from '../src/core/terrarium.js';
import {advanceSystem} from '../src/core/observe-time.js';
import {TimeSystem} from '../src/core/time.js';
import {chooseLeisure,CLOSED} from '../src/npc/schedule.js';
import * as L from '../src/core/layout.js';

function setup(){
  const time=new TimeSystem({startHour:9});
  const memories=[], visits=[];
  const world={weather:'clear', autoWeather:true, weatherState:{rain:0,wet:0,fog:0},
    blocked(){return false;}, setWeather(kind){this.weather=kind; this.autoWeather=false;}};
  const list=['reader','doubter','far'].map((id,i)=>({id,position:{x:i===2?350:8,z:10},
    traits:i?['careful']:['curious'],age:32,plan:[{s:8,e:11,kind:'leisure'}],nav:{}}));
  const ctx={world,time,npcs:{list},lives:{status:()=>({}),divert:(id,v)=>{visits.push([id,v]);return true;}},
    minds:{add:(id,m)=>memories.push([id,m])},layout:L,player:{position:{x:0,z:0}}};
  const jar=new Terrarium(ctx);
  return {jar,ctx,time,world,memories,visits};
}
test('only actual witnesses form a theory and only free, curious people investigate',()=>{
  const {jar,memories,visits}=setup();
  assert.deepEqual(jar.act('tap').npcs,['reader','doubter']);
  assert.deepEqual(visits.map(v=>v[0]),['reader']);
  assert.match(memories[0][1].text,/other side/);assert.match(memories[1][1].text,/ordinary/);
  assert.equal(typeof jar.act('tap'),'string');assert.equal(memories.length,2);
  assert.equal(jar.witnesses.far,undefined);
});
test('weather overrides expire after a save and a menu hold preserves time',()=>{
  const {jar,time,world}=setup();
  const initial=jar.temperature;
  jar.act('spray'); assert.equal(world.weather,'rain');assert.ok(jar.moisture>0);
  jar.act('sun'); assert.ok(jar.temperature>initial);assert.equal(jar.moisture,0);
  jar.act('move');assert.equal(world.weather,'storm');
  const state=structuredClone(jar.serialize());jar.load();jar.load(state);
  time.holdBy('observer');time.update(1000);jar.update();
  assert.equal(world.weather,'storm');assert.equal(time.extraLived,0);
  time.holdBy('observer',false);time.update(70);jar.update();
  assert.equal(world.weather,'clear');assert.ok(world.autoWeather);
});
test('dawn condensation and a fallen leaf respect village time and pathfinding',()=>{
  const {jar,ctx,time,world}=setup();
  time.worldSeconds=3*86400+6*3600;time.update(.01);jar.update();
  assert.equal(world.weather,'fog');
  const e=jar.act('leaf');assert.equal(L.isOnRoad(e.x,e.z),false);
  assert.ok(jar.blocked(e.x,e.z,.3)); assert.equal(ctx.npcs.list[0].nav.refine,true);
  const p={x:e.x,z:e.z};jar.pushOut(p,.35);
  assert.ok(Math.hypot(p.x-e.x,p.z-e.z)>1.79);
  const state=structuredClone(jar.serialize());jar.load();assert.equal(jar.box,null);
  jar.load(state);assert.ok(jar.box);
  time.update(361);jar.update();assert.equal(jar.leaf,null);assert.equal(jar.blocked(e.x,e.z),false);
});
test('50× movement is substepped and world time is not counted twice',()=>{
  const {ctx,time}=setup();time.update(.05*50);
  for(const name of ['life','npcs','town']){
    let elapsed=0,frames=0;
    advanceSystem(ctx,name,{update(){elapsed+=time.worldDt;frames++;if(name!=='town')assert.ok(time.simDt<=.1);}},.05);
    assert.equal(elapsed,50);assert.equal(frames,name==='town'?1:25);assert.equal(time.worldDt,50);
  }
});
test('a closed home at night cannot break a child’s plan or the save',()=>{
  const child={age:8,home:'res_test',needs:{stress:.2,energy:.4,hunger:.3},traits:[]};
  CLOSED.add(child.home);
  try {assert.equal(chooseLeisure(()=>.2,child,21,{}).place,'square');}
  finally {CLOSED.delete(child.home);}
});
