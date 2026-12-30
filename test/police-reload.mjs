import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld } from './play-traffic.mjs';
import { Dispatch } from '../src/life/dispatch.js';
import { clearAmbulances, saveAmbulances, restoreAmbulances,
  clearPatrols, savePatrols, restorePatrols } from '../src/life/ambulance-saves.js';
import { Emergency } from '../src/phones/emergency.js';
import { Network } from '../src/phones/core.js';

function village() {
  const {ctx, traffic:T, step}=makeWorld(3);
  const D=ctx.life.dispatch=new Dispatch(ctx,T);
  D.crewOverride={police:6,ambulance:6,fire:6};
  const at={x:T.police.x+10,z:T.police.z};
  const texts=[],statements=[],calls=[];
  ctx.player={position:at};
  ctx.ui={toast:s=>statements.push(s)};
  Object.assign(ctx.time,{worldSeconds:14400,day:1,hour:4,timeScale:20,clockString:()=>''});
  const P={npc:()=>null,list:[],name:id=>id,has:()=>true,show(){},
    dist:(_,v)=>Math.hypot(v.x-at.x,v.z-at.z)};
  const em=new Emergency(ctx,P,new Network(ctx,P,()=>{}),()=>{});
  ctx.phones={dispatch:()=>D,emergency:em,_statement:j=>em.statement(j)};
  ctx.bus.on('phones:text',e=>texts.push(e));
  ctx.bus.on('phones:call',e=>calls.push(e));
  ctx.bus.on('phones:dispatch',e=>{
    if(e.stage==='onscene'&&e.caller==='player')em.arrived(e);
  });
  function save() {
    return JSON.parse(JSON.stringify({calls:em.saveCalls(),police:savePatrols(D),
      ambulances:saveAmbulances(D),fires:D.fx.serialize(),when:ctx.time.worldSeconds}));
  }
  function load(d) {
    D.fx.reset();em.reset();em.restoreCalls(d.calls);
    ctx.time.worldSeconds=d.when;
    clearAmbulances(D);clearPatrols(D);
    restoreAmbulances(D,d.ambulances);restorePatrols(D,d.police);
    D.fx.restore(d.fires);
  }
  const job=()=>D.jobs.find(j=>j.service==='police');
  const call=()=>em.call999('player',{service:'police',at});
  function advance(done) {
    for(let i=0;i<4200;i++){
      if(done())return;
      ctx.time.worldSeconds++;step(.05);D.update(.05);
    }
    assert.fail('Stuck at '+JSON.stringify(D.active));
  }
  return {ctx,T,D,em,save,load,advance,call,job,texts,statements,calls};
}

test('a paused police call reconnects once, and a clean or legacy slot gets no visit',()=>{
  const {ctx,T,D,em,save,load,advance,call,job,texts,calls}=village();
  const clean=save();
  ctx.time.paused=true;
  call();
  const paused=save();
  load(paused);load(paused);
  assert.equal(calls.length,0);
  assert.equal(em.pausedCalls.length,1);
  ctx.time.paused=false;
  em.onPlay();em.onPlay();
  assert.equal(calls.length,1);assert.equal(texts.length,1);
  const reserved=save();
  load(reserved);
  assert.equal(job().roam,T.police);
  advance(()=>job().stage==='enroute');
  const active=save();
  assert.equal(T.sirens.length,1);
  for(const d of [clean,{when:clean.when}]){
    load(d);
    assert.equal(job(),undefined);
    assert.equal(T.sirens.length,0);
    assert.ok(!T.vehicles.some(v=>v.job||v.emergency));
    assert.equal(em.incidents.length,0);
    D.update(.05);
    assert.equal(texts.length,1);
    load(active);
    assert.equal(job().stage,'enroute');
  }
});

test('a patrol resumes in place, with one arrival and one statement across repeated loads',()=>{
  const old=village();
  old.call();
  old.advance(()=>old.job().stage==='enroute');
  const d=old.save(), v=old.job().v;
  const {T,D,load,save,advance,job,texts,statements,calls,call}=village();
  load(d);load(d);
  assert.equal(job().v.id,v.id);
  assert.ok(Math.hypot(job().v.x-v.x,job().v.z-v.z)<.01);
  assert.equal(T.sirens.length,1);
  assert.equal(D.active.length,1);
  assert.equal(call().duplicate,true);
  assert.equal(texts.length,0);
  advance(()=>job().stage==='onscene');
  assert.equal(texts.length,1);
  load(save());
  advance(()=>job().statementAsked);
  assert.equal(statements.length,1);
  load(save());
  advance(()=>!job());
  assert.equal(statements.length,1);
  assert.equal(calls.length,0);
  assert.equal(texts.length,1);
  assert.equal(T.sirens.length,0);
  assert.equal(D.done.length,1);
  load(save());
  assert.equal(D.done.length,0);
});

test('a mixed load keeps the assigned ambulance, patrol car and one bakery fire',()=>{
  const {ctx,D,call,save,load,advance}=village();
  call();
  D.request({service:'ambulance',at:{x:-75,z:115}});
  advance(()=>D.active.every(j=>j.stage==='enroute'));
  const ids=D.active.map(j=>j.unit).sort();
  const shop=ctx.layout.place('bakery');
  const fire=D.fx.start(shop.x,shop.z,{placeId:shop.id,id:'bakery-test'});
  D.request({service:'fire',fire,at:shop.entrance});
  const d=save();
  load(d);load(d);
  const jobs=D.active.filter(j=>j.stage!=='done');
  assert.deepEqual(jobs.map(j=>j.service).sort(),['ambulance','fire','police']);
  assert.deepEqual(jobs.map(j=>j.unit).filter(Boolean).sort(),ids);
  assert.equal(D.traffic.sirens.length,2);
  assert.equal(D.stats.arrived,0);
});
