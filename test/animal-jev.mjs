import { makeAnimals } from '../src/animals/index.js';
import { parcels } from '../src/core/woodland.js';
import { animalView } from '../src/ui/animal-view.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AnimalJev } from '../src/animals/jev.js';
import { JevService } from '../src/life/jev.js';
import { railStops } from '../src/core/rail-line.js';
import { platformSign } from '../src/pixel/art/platform-sign.js';
import { Pix, textW } from '../src/pixel/art/buildings-kit.js';

function setup(){
  let ms=0;
  const asks=[];
  const ctx={player:{position:{x:0,z:0}},debug:{},time:{worldSeconds:300},qp:(k,d)=>d,
    brain:{online:true,decide:q=>new Promise(res=>asks.push({q,res}))}};
  ctx.life={jev:new JevService(ctx)};
  const state={trust:.44,fear:0,feeling:'relaxed',intent:'idle',last:''};
  const actor=(species,i=0)=>({species,name:species,id:species+i,position:{x:2.9+i/2,z:0}});
  const a=actor('deer');a.wild=true;
  const AI=new AnimalJev(ctx,()=>ms);
  const step=(list=[a],dt=100)=>{
    ms+=dt;ctx.time.worldSeconds+=dt*.02;
    AI.begin(dt/1000);
    const result=list.map(item=>AI.choose(item,state));
    AI.flush();return result;
  };
  async function reply(choices){
    const ask=asks.at(-1);
    const answers=Object.fromEntries(Object.keys(ask.q.questions).map((k,i)=>[k,{choice:choices[i]}]));
    ask.res({answers,ms:140});
    await Promise.resolve();await Promise.resolve();await Promise.resolve();
  }
  return {AI,state,actor,ctx,a,step,asks,reply};
}

test('all species can receive real typed choices without disclosing actor ids or permitting unsafe approaches',async()=>{
  for(const s of ['cat','dog','fox','deer','hare','sheep','cow','hen','gull','duck','pigeon']){
    const {AI,state,actor,step,asks,reply}=setup(),a=actor(s);
    assert.deepEqual(step([a]),['idle']);
    assert.equal(asks.length,1);
    const q=asks[0].q,stateIn=Object.values(q.state.cases)[0],question=Object.values(q.questions)[0];
    assert.equal(stateIn.species,s);assert.equal(stateIn.trust,state.trust);
    assert.equal(question.type,'choice');
    assert.deepEqual('approach' in question.criteria,['dog','cat'].includes(s));
    assert.ok(!JSON.stringify(q).includes(a.id));
    await reply(['watch']);
    assert.deepEqual(step([a]),['watch']);
    assert.equal(AI.latest(a).source,'jev');
    assert.equal(AI.stats.applied,1);
    for(let i=0;i<32;i++)step([a]);
    assert.equal(AI.latest(a).source,'local');
    assert.equal(asks.length,1);
  }
});

test('one batched request prioritises nearby species, avoids flock duplicates and keeps responses separate',async()=>{
  const {AI,actor,a,step,asks,reply,ctx}=setup();
  const dog=actor('dog',1),gull=actor('gull',2),cat=actor('cat',3);
  const list=[cat,actor('gull',3),gull,a,dog];
  step(list);
  assert.equal(asks.length,1);
  assert.deepEqual(Object.values(asks[0].q.state.cases).map(x=>x.species),['deer','dog','gull']);
  await reply(['flee','approach','stay']);
  assert.deepEqual(step(list),['idle','idle','stay','flee','approach']);
  assert.equal(AI.stats.applied,3);
  assert.equal(ctx.life.jev.decisions['animal encounter'].jev,3);
  for(let i=0;i<140;i++)step(list);
  assert.equal(asks.length,1);
});

test('disabled, concealed, out of range, carried, frightened and mandatory local responses never enqueue a request',()=>{
  for(const mode of ['offline','hold','fast','away','hidden','carried','flying','distant','wall','flee','stay','approach','observer']){
    const {step,ctx,a,state,asks}=setup();
    if(mode==='offline')ctx.brain.online=false;
    if(mode==='hold')ctx.time.hold=true;
    if(mode==='fast')ctx.brain.fastForward=true;
    if(mode==='away')ctx.catchingUp=true;
    if(mode==='flying'||mode==='hidden')a[mode]=true;
    if(mode==='distant')a.position.x=11;
    if(mode==='carried')a.raw={carried:true};
    if(mode==='wall')state.visible=false;
    if(mode==='observer')ctx.observer={active:true};
    if(['stay','flee','approach'].includes(mode))state.intent=mode;
    assert.deepEqual(step(),[state.intent]);
    assert.equal(asks.length,0,mode);
  }
});

test('slow, malformed or stale answers cannot cross gaps, pause, changed circumstances, subject replacement or save restoration',async()=>{
  for(const mode of ['late','gap','pause','owner','fear','distance','replacement','reload','invalid','visibility']){
    const {AI,state,actor,a,step,ctx,reply}=setup();
    step();
    if(mode==='late')for(let i=0;i<38;i++)step();
    if(mode==='gap')step([]);
    if(mode==='pause'){ctx.time.paused=true;step();ctx.time.paused=false;}
    if(mode==='owner')a.owner='handler';
    if(mode==='fear')state.fear=.9;
    if(mode==='distance')a.position.x=6;
    if(mode==='reload')AI.reset();
    if(mode==='visibility'){state.visible=false;step();state.visible=true;}
    await reply([mode==='invalid'?'teleport':'flee']);
    assert.deepEqual(step(mode==='replacement'?[actor('deer')]:[a]),['idle'],mode);
    assert.equal(AI.stats.applied,0,mode);
  }
});

test('each station face has two evenly spaced, continuous iron supports seated on the platform and no centre stump',()=>{
  for(const stop of railStops){
    const gap=stop.id==='tram_central'?144:Math.max(50,textW('TRAM  '+stop.name.toUpperCase())+14);
    const base=stop.id==='tram_central'?43:33;
    const p=new Pix(gap+15,base+2);
    platformSign(p,stop,7,7+gap,1,base);
    for(const x of [7,7+gap]){
      for(let y=1;y<=base;y++)assert.ok(p.get(x,y),stop.id+' at '+x+','+y);
      assert.equal(p.get(x,base+1),0);
    }
    for(let y=17;y<=base;y++)assert.equal(p.get(7+gap/2,y),0);
    assert.ok(p.get(1,2)&&p.get(gap+13,2));
    assert.ok(!p.get(0,2)&&!p.get(gap+14,2));
  }
});

test('a static player does not keep asking Jev, and a new encounter still respects both cooldowns',async()=>{
  const {actor,a,step,asks,reply,state}=setup();
  step();await reply(['watch']);
  for(let i=0;i<900;i++)step();
  assert.equal(asks.length,1);
  state.last='waited quietly';
  step();assert.equal(asks.length,2);
  await reply(['watch']);
  const dog=actor('dog');
  for(let i=0;i<149;i++)step([dog]);
  assert.equal(asks.length,2);
  step([dog]);assert.equal(asks.length,3);
  await reply(['idle']);
  step([a]);assert.equal(asks.length,3);
  for(let i=0;i<600;i++)step();
  assert.equal(asks.length,4);
});

test('individual names survive flock reordering and a different farm opening after a reload',()=>{
  const field=parcels[1],other=parcels[0];
  const bird=id=>({id:'duck_'+id,kind:'duck',x:id,z:0,y:0});
  function animals(order,open){
    const ctx={life:{birds:{animals:order.map(bird)},pets:{all:[{name:'Ruby',kind:'dog',id:'dog_17'}]}},
      town:{land:{get:id=>open.includes(id)?{stage:'open',use:'dairy'}:null}}};
    const a=makeAnimals(ctx);
    return new Map(a.list.map(b=>[b.id,b.name]));
  }
  const a=animals([1,3],[field.id]),b=animals([3,1],[other.id,field.id]);
  assert.equal(a.get('dog_17'),'Ruby');
  assert.notEqual(a.get('duck_1'),a.get('duck_3'));
  assert.notEqual(b.get(field.id+'_0'),b.get(other.id+'_0'));
  for(const [id,name] of a)assert.equal(b.get(id),name,id);
});

test('the Observer can display a familiar animal after transient Jev history is gone',()=>{
  const shown=[],actor={id:'a',species:'deer',name:'Deer 2'};
  const records=new Map([['a',{species:'deer',history:[{at:2300,event:'accepted a stroke'}]}]]);
  const ctx={animals:{get:()=>actor},animalJev:{recent:[]},animalCare:{records,info:()=>({trust:.83,fear:0,feeling:'trusting'})}};
  animalView(ctx,(_,line)=>{shown.push(line);return {dataset:{}};});
  const out=shown.join(' ');
  assert.match(out,/Deer 2.+trusting.+accepted a stroke.+83%/);
});

test('native escape behaviour cannot be interrupted by a pending watch suggestion',async()=>{
  for(const [kind,raw] of [['cat',{state:'flee'}],['pigeon',{mode:'startle'}]]){
    const {actor,step,reply,AI}=setup(),a=actor(kind);
    step([a]);await reply(['watch']);
    a.raw=raw;
    assert.deepEqual(step([a]),['flee']);
    assert.equal(AI.stats.applied,0);
    assert.equal(AI.latest(a).source,'local');
  }
});
