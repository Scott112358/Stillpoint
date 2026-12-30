import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Object3D, Vector3 } from 'three';
import * as layout from '../src/core/layout.js';
import { init } from '../src/story/index.js';

async function village(legacy = false) {
  const handlers = {}, interactions = new Map(), cast = [], messages = [], bag = new Set();
  const bus = {
    on(k, f) { (handlers[k] ||= []).push(f); },
    emit(k, e) { messages.push([k,e]); for (const f of handlers[k] || []) f(e); }
  };
  const ctx = {
    layout, bus, debug:{}, scene:new Scene(), qp:(k, d)=>legacy && k==='storyquests' ? '1' : d,
    time:{worldSeconds:36000, hour:10, driftYears:0, driftSeconds:0, simDt:0.1,
      setPaused(v, reason) { this.paused=v; bus.emit(v?'time:pause':'time:play',{reason}); }},
    player:{position:new Vector3(), forward:new Vector3(1,0,0), stats:{money:51}, inventory:{remove:id=>bag.delete(id)}},
    ui:{dialogueOpen:false, setQuests(rows){this.rows=rows;}, toast(text){messages.push(['toast',text]);}},
    interact:{register(i){ interactions.set(i.id,i); return ()=>interactions.delete(i.id); }},
    npcs:{spawn(spec){
      cast.push(spec);
      const object3D=new Object3D();
      return {id:spec.id,object3D,position:object3D.position,say(){},goTo(){}};
    }}
  };
  const api=ctx.story=await init(ctx);
  const load=save=>{assert.ok(api.load(structuredClone(save)));bus.emit('game:loaded',{});};
  return {ctx,api,s:api._story,interactions,cast,messages,bag,load};
}

test('Nell rescue still teaches carrying and unlocks free play, including after reload',async t=>{
  const {api,s,ctx,cast,interactions,load}=await village();
  api.begin();
  assert.equal(s.prologue.phase,'intro');
  assert.equal(ctx.time.canPause,false);
  for(let i=0;i<350&&!ctx.time.paused;i++) api.update(.1);
  assert.equal(s.prologue.phase,'frozen');
  assert.deepEqual(api.quests.map(q=>q.id),['prologue']);
  interactions.get('story_prologue_nell').actions(ctx).find(a=>a.key==='F').run();
  assert.equal(api.carrying.name,'her');
  s.carry.drop(layout.PROLOGUE.nellStart);
  assert.equal(api.pauseDenied(),false);
  ctx.time.setPaused(false,'player');
  t.mock.timers.enable({apis:['setTimeout']});
  api.update(13);
  t.mock.timers.tick(8001);
  assert.equal(api.flags.prologueDone,1);
  assert.equal(ctx.time.canPause,true);
  assert.deepEqual(api.quests,[]);
  assert.equal(interactions.has('story_prologue_nell'),false);
  assert.doesNotMatch(cast[0].persona.backstory,/Relationship arc/);
  load(api.serialize());
  assert.equal(s.prologue.phase,'done');
  assert.deepEqual(api.quests,[]);
  assert.equal(ctx.time.canPause,true);
  assert.equal(s.arc.nellSpot().key,'cafe');
  assert.deepEqual(interactions.get('story_nell').actions(ctx),[]);
  ctx.time.setPaused(true,'player');
  assert.ok(interactions.get('story_still_bench').actions(ctx).length);
  assert.ok(!interactions.has('story_elias'));
});

test('held legacy pram retires silently without affecting a bag, cash, plans or a live fire',async()=>{
  const old=await village(true);
  old.s.prologue.skip();
  assert.ok(old.api.quests.some(q=>q.id==='nell_cafe'));
  assert.ok(old.api.start('pram'));
  old.s.carry.pick(old.s.events.active.get('pram').data.pc);
  const saved=old.api.serialize();
  assert.ok(saved.events.active[0].held>=0);
  saved.quests.push({id:'ev_quiz',state:'done',note:'Kept my pie'},{id:'chalk',state:'active'},
    {id:'ev_flight',state:'active'},{id:'ev_pickpocket',state:'active'});
  const {api,s,ctx,load,cast,messages,bag}=await village();
  for(const id of ['bread','quiz_pie','okafor_passports','anwar_purse']) bag.add(id);
  const fire={id:'bakery_fire',story:'fire'},plan={npc:'nell',kind:'meet'};
  ctx.life={dispatch:{fx:{fires:[fire]}}};
  ctx.phones={plans:{past:[],openFor:()=>[plan]}};
  load(saved);
  assert.equal(api.start('pram'),false);
  assert.equal(api.start('nell_pub'),false);
  for(let i=0;i<80;i++) api.update(30);
  assert.deepEqual(api.quests,[]);
  assert.deepEqual(ctx.ui.rows,[]);
  assert.equal(api.carrying,null);
  assert.deepEqual(cast.map(n=>n.id),['nell']);
  assert.equal(ctx.scene.children.length,0);
  assert.deepEqual(ctx.life.dispatch.fx.fires,[fire]);
  assert.deepEqual(ctx.phones.plans.openFor(),[plan]);
  assert.deepEqual([...bag],['bread','quiz_pie']);
  assert.equal(ctx.player.stats.money,51);
  assert.equal(messages.some(([k])=>['story:event','story:quest','toast'].includes(k)),false);
  const after=api.serialize();
  assert.deepEqual(after.events.active,[]);
  assert.equal(after.quests.find(q=>q.id==='ev_quiz').note,'Kept my pie');
  for(const id of ['ev_pram','nell_cafe','chalk','ev_pickpocket','ev_flight'])
    assert.equal(s.quests.state(id),'interrupted');
  load(after);
  assert.deepEqual(api.serialize().quests,after.quests);
});

