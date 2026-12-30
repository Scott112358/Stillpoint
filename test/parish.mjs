import test from 'node:test';
import assert from 'node:assert/strict';
import {remembrance,standingPlace} from '../src/generations/remembrance.js';
import {inscription,candleSlot,installParish} from '../src/activities/parish.js';
import {marker} from '../src/pixel/art/parish.js';
import {patchPlan} from '../src/npc/schedule.js';
import {flame} from '../src/ui/cottage/hearth.js';
import {cottageSounds} from '../src/ui/audio/cottage.js';
import {spatial} from '../src/ui/audio/acoustics.js';
import {Routine} from '../src/npc/routine.js';
import {setVillageName,villageName} from '../src/core/village-name.js';

function village(){
  const events=[],memories=[],diversions=[];
  const kin={parents:[],children:['r'],siblings:[],grandchildren:[]};
  const relative={id:'r',name:'Jo Bright',age:41,kin:{parents:['p']},life:{today:{}},
    position:{x:34,z:21},inside:false,plan:[{s:9,e:18,kind:'leisure',place:'park'}]};
  const friend={...relative,id:'f',name:'Tess Reed',kin:{},plan:[{s:9,e:18,kind:'work'}]};
  const world={interiors:{church:{graves:[{x:2,y:.15,z:2},{x:6,y:.15,z:2}]}}};
  const G={day:2,hour:11,get:id=>({r:relative,f:friend})[id],s:{people:{r:{born:-40},f:{born:-42}},rate:28,memorial:[]},
    ctx:{world,bus:{emit:type=>events.push(type)},time:{day:2,worldSeconds:3600},lives:{
      divert:(id,{from,until,kind,tag,place,reason})=>{
        diversions.push(id);
        const n=G.get(id);n.plan=patchPlan(n.plan,from,until,kind,place,{tag,act:reason});
        return true;
      }}},soc:{U:{remember:(id,text)=>memories.push(text)}}};
  const R=G.remembrance=remembrance(G);G.ctx.generations=G;
  function death(id='p',name='Ed Bright'){
    const entry={id,name,kin,day:G.day,age:83};
    G.s.memorial.unshift(entry);
    R.register(entry,{kin,job:'baker'},[relative,friend]);return entry;
  }
  return {G,R,death,relative,events,memories,diversions};
}

test('only a confirmed farewell reserves a stone and the next day’s service honours holds',()=>{
  const {G,R,death,events,relative}=village();
  relative.life.dead=true;R.tick();assert.equal(R.records.size,0);
  const m=death();
  G.day=3;G.hour=13.9;R.tick();assert.equal(m.buried,undefined);
  G.ctx.time.paused=true;G.hour=14;R.tick();assert.equal(m.buried,undefined);
  G.ctx.time.paused=false;G.ctx.time.hold=true;R.tick();assert.equal(m.buried,undefined);
  G.ctx.time.hold=false;R.tick();R.tick();R.restore();R.tick();
  assert.equal(m.buried,3);assert.deepEqual(events,['generations:burial']);
  assert.equal(R.plots[m.stone][0],m);
});

test('a real arrival creates a memory, a plan and a failed route do not',()=>{
  const {G,R,death,relative,memories,diversions}=village(),m=death();
  G.day=3;G.hour=13;R.tick();
  assert.deepEqual(diversions,['r']);
  const plan=relative.plan.find(p=>p.tag);
  assert.equal(plan.place,'church');assert.equal(plan.kind,'leisure');
  G.ctx.layout={XS:[1,2,3,4],ZS:[1,2,3,4],ROAD_W:5,SIDEWALK_W:2};
  const routine=new Routine({ctx:G.ctx}),spot=routine.targetFor(relative,plan.place,plan);
  assert.equal(spot.enter,false);assert.equal(spot.graveside,true);
  G.hour=14;R.tick();relative.settled=true;R.tick();
  assert.equal(memories.length,0);
  relative.position=spot;R.tick();assert.equal(memories.length,0);
  relative.settled=false;
  relative.goal={...spot,place:plan.place,kind:'place',block:plan};
  routine.arrive(relative);
  assert.equal(relative.settled,true);assert.equal(relative.yaw,spot.face);
  relative.hidden=true;R.tick();assert.equal(memories.length,0);
  relative.hidden=false;R.tick();R.tick();
  assert.equal(memories.length,1);assert.equal(m.visits[0].name,relative.name);
  assert.match(memories[0],/burial of Ed Bright/);
  R.honour(m,'flowers');R.honour(m,'flowers');
  assert.equal(memories.length,2);assert.match(memories[1],/wildflowers/);
  assert.doesNotMatch(memories[1],/stranger/);
  assert.equal(m.flowers,6);
  assert.equal(standingPlace({blocked:()=>true},R.stones[0]),undefined);
});

test('shared headstones retain every name and never confuse a new holder of an id',()=>{
  const {G,R,death,relative,memories}=village();
  const first=death();
  for(let i=0;i<30;i++)death(i===1?'p':'res_'+i,'Other '+i);
  assert.equal(R.records.size,31);assert.notEqual(first.entry,G.s.memorial[0].entry);
  G.day=6;R.tick();
  G.s=structuredClone(G.s);R.restore();
  const old=R.records.get(first.entry);
  assert.equal(old.name,'Ed Bright');assert.equal(old.stone,first.stone);
  assert.equal(R.plots.flat().length,31);
  relative.position=R.route('grave/'+first.entry+'/0');
  relative.settled=true;G.s.people.r.born=-29;
  R.tick();R.honour(old,'flowers');assert.equal(memories.length,0);
  R.honour(first,'candle');assert.equal(first.candleDay,undefined);
});

test('family stones distinguish a later resident with the same name and id',()=>{
  for(const born of [-40,-32]){
    const {G,death,relative}=village();
    death();death('second');death('third');
    G.s.people.r.born=born;
    const person=death(relative.id,relative.name);
    assert.equal(person.stone,born===-40?0:1);
  }
});

test('the war memorial honours a custom village name',async()=>{
  const {G}=village(),previous=villageName();
  let shown;
  G.ctx.ui={showChoice:async({text})=>{shown=text}};
  const parish=installParish({ctx:G.ctx,state:{candles:[]},reg(){},onUpdate(){}});
  setVillageName('North Haven');
  try{
    await parish.memorial();
    assert.match(shown,/people of North Haven lost in wartime/);
    assert.match(shown,/sailed from this harbour/);
  }finally{setVillageName(previous)}
});

test('legacy names migrate in order without invented visits or clobbering existing candles',()=>{
  const {G,R,events}=village();
  const legacy=[{id:'l',name:'Lee',day:1,age:72},{id:'a',name:'Ash',day:1,age:80}];
  G.s.memorial=legacy;G.day=4;R.restore();R.tick();
  assert.equal(R.plots[0][0].name,'Ash');assert.equal(R.plots[1][0].name,'Lee');
  assert.equal(legacy[0].visits,undefined);assert.equal(events.length,0);
  assert.equal(candleSlot([120,200],100),2);assert.equal(candleSlot([120,200],120),0);
  assert.equal(candleSlot(Array(12).fill(999),100),-1);
});

test('a named candle expires on the village clock and is remembered at its own stone',()=>{
  const {G,R,death,relative,memories}=village(),m=death();
  const S={candles:[1500]},A={ctx:G.ctx,state:S,reg(){},onUpdate(){}};
  const parish=installParish(A);
  G.hour=14;G.day=3;R.tick();
  G.ctx.activities={spots:{church:{candles:relative.position}}};
  relative.inside=true;relative.at='church';
  G.ctx.time.worldSeconds=1200;parish.dedicate(m,0);
  assert.deepEqual(parish.burning(),[m.name]);
  assert.match(inscription(m,S,G.ctx.time),/A candle burns for Ed Bright/);
  assert.match(memories[0],/light a candle/);
  G.ctx.time.worldSeconds=1500;
  assert.deepEqual(parish.burning(),[]);
  assert.match(inscription(m,S,G.ctx.time),/You lit a candle on day 3/);
  parish.dedicate(null,0);assert.equal(S.votiveEntries[0],null);
});

test('named stones, fresh and faded wildflowers have distinct art',()=>{
  const stages=[0,1,2,3].map(k=>marker(12,k).d);
  for(let i=1;i<stages.length;i++)assert.notDeepEqual(stages[i-1],stages[i]);
});

test('fire stays rooted and moves with time, cottage sound follows the camera',()=>{
  const a=flame(5,2),b=flame(5,2.32);
  assert.deepEqual(a,flame(5,2));assert.equal(a.x,b.x);assert.equal(a.y,b.y);
  assert.notEqual(a.h,b.h);assert.notEqual(a.bend,b.bend);
  const collect=(yaw,day=1,rain=0)=>{
    const p={x:0,z:0,room:'cottage'},out={};
    cottageSounds({yaw},day,rain)(p,(key,clip,x,z,opt)=>{out[clip]=spatial(p,{x,z,...opt})});
    return out;
  };
  assert.ok(collect(Math.PI).fire.gain>collect(0).fire.gain);
  assert.ok(collect(Math.PI/2).fire.pan<0&&collect(-Math.PI/2).fire.pan>0);
  assert.ok(collect(0).birds);assert.ok(collect(0,0).crickets);
  assert.ok(collect(0,.2,.8).window);assert.equal(collect(0,.2,.8).birds,undefined);
});
