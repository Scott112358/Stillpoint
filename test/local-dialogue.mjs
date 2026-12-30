import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { EventEmitter } from 'node:events';
import { makeRng } from '../src/core/rng.js';
import { InteractRegistry } from '../src/core/interact.js';
import { init } from '../src/world/index.js';
import { Awareness } from '../src/town/awareness.js';
import { inView } from '../src/town/sight.js';
import { Mind } from '../src/npc/mind.js';
import { directions } from '../src/npc/directions.js';

const ctx={layout,bus:new EventEmitter(),rng:makeRng(1987),quality:'low',debug:{},qp:(_,d)=>d,
  time:{hour:12,weekday:'Tue',worldSeconds:43200,daylight:1,clockString:()=>'12:00'},
  interact:new InteractRegistry()};
const world=ctx.world=await init(ctx);
ctx.furniture=world.W.furnitureApi;

function office(){
  const spots=world.interiors.office.spots;
  const worker=(first,position,animMode)=>({id:first,name:first+' Moss',first,age:30,inside:true,at:'office',
    position:{x:position.x,y:position.y,z:position.z},animMode,settled:true,spot:position,transcript:[],memory:[],
    look:{top:'#836655'},persona:{traits:[]},needs:{energy:.8},rel:new Map(),jobKey:'office',relationshipWithPlayer:0,
    plan:[{s:9,e:17,kind:'work',place:'office',act:'working'}]});
  const cashier=worker('Ruth',spots.find(s=>s.kind==='counter'),'idle');
  const target=worker('Leah',spots.find(s=>s.kind==='seat'&&s.tag==='office'),'sit');
  cashier.rel.set(target.id,{aff:10,kind:'colleague'});
  const list=[cashier,target],calls=[];
  ctx.npcs={list,get:id=>list.find(n=>n.id===id)};
  ctx.awareness=new Awareness(ctx);
  const answer=()=>({say:'Try Leah, she’s over by the printer.',remember:'I pointed them towards the printer.'});
  ctx.brain={online:true,stats:{tokensOut:0},ask:async opt=>{calls.push(opt);return {json:answer()};}};
  ctx.player={position:layout.place('office').entrance};
  const mind=new Mind({ctx,list,byId:new Map(list.map(n=>[n.id,n])),rnd:()=>.4,
    distToPlayer:()=>2,placeName:id=>layout.place(id)?.name||id,infoFor:()=>({weather:'clear',placeName:'Calder & Finch'})});
  return {cashier,target,mind,calls,answer};
}

test('a real Calder workstation reaches the prompt and corrects an unsolicited referral',async()=>{
  const {cashier,mind,calls}=office();
  const reply=await mind.reply(cashier,'Who could help me with an invoice?');
  assert.match(calls[0].system,/Leah Moss sitting at the desk/);
  assert.match(reply.say,/Leah.*sitting at the desk/);
  assert.doesNotMatch(reply.say,/printer/);
  assert.ok(!reply.remember);
  assert.equal(JSON.parse(cashier.transcript.at(-1).content).say,reply.say);
});

test('recheck a long reply, including a move out of sight, and give a fresh offline answer',async()=>{
  const {cashier,target,mind,answer}=office();
  ctx.brain.ask=async()=>{
    target.position.x+=120;
    return {json:answer()};
  };
  const r=await mind.reply(cashier,'Where is Leah?');
  assert.match(r.say,/a moment ago.*can’t see/);
  ctx.brain.online=false;
  assert.match((await mind.reply(cashier,'Where’s Leah?')).say,/can’t see/);
  Object.assign(target.position,target.spot);
  assert.match((await mind.reply(cashier,'Where is Leah?')).say,/sitting at the desk/);
});

test('the same sight rules handle an outdoor seat, strangers, walls, floors and X-ray',()=>{
  const {cashier,target}=office();
  const bench=world.W.benchSeats.find(s=>s.radial);
  for(const n of [cashier,target]){n.inside=false;n.at=null;n.position={x:bench.x,z:bench.z,y:bench.y};}
  cashier.position.x+=Math.sin(bench.rotY)*2;
  cashier.position.z+=Math.cos(bench.rotY)*2;
  const sight=()=>inView(ctx,cashier);
  assert.match(sight()[0].place,/bench.*fountain/);
  cashier.rel.clear();
  assert.equal(sight()[0].name,'another resident');
  ctx.pixel={xray:true};
  target.hidden=true;assert.deepEqual(sight(),[]);
  target.hidden=false;target.position.y+=2;assert.deepEqual(sight(),[]);
  target.position.y-=2;
  const saved=world.nearColliders;
  try{
    const x=(target.position.x+cashier.position.x)/2;
    world.nearColliders=()=>[{h:2,minX:x-.1,maxX:x+.1,minZ:bench.z-3,maxZ:bench.z+3}];
    assert.deepEqual(sight(),[]);
  }finally{world.nearColliders=saved;}
});

test('ordinary mentions and a deliberate refusal keep the speaker’s words',()=>{
  const {cashier}=office();
  for(const say of ['Leah’s birthday is in the diary.', 'Leah is coming to the café at the weekend.',
    'I saw Leah at the shop this morning.', 'Ask Leah about the printer. She’s great at her job.',
    'Leah is great at her job.', 'Leah is meeting me at the pier.']){
    assert.equal(directions(ctx,cashier,'What do you reckon?',{say,ai:true}),undefined,say);
  }
  assert.equal(directions(ctx,cashier,'Where is Leah?',{say:'I’d rather not say.',ai:true}),undefined);
});

test('uncertain identity remains uncertain and a full name disambiguates colleagues',()=>{
  const {cashier,target,answer}=office();
  cashier.rel.clear();
  assert.match(directions(ctx,cashier,'Any ideas?',{...answer(),ai:true}),/not sure who/);
  const other={...target,name:'Leah Smith',id:'other'};
  ctx.npcs.list.push(other);
  for(const m of [target,other])cashier.rel.set(m.id,{kind:'colleague'});
  assert.match(directions(ctx,cashier,'Where is Leah?'),/Which/);
  assert.match(directions(ctx,cashier,'Where is Leah Moss?'),/^Leah Moss is sitting at the desk/);
});

test('correct the direction in natural referrals and preserve the reason and unrelated details',()=>{
  const {cashier}=office();
  for(const say of ['Go and speak to Leah, who’s over by the printer.', 'Ask Leah — she’s by the printer.',
    'Try Leah. She’s at the printer.', 'Try Leah, who is standing near the printer.',
    "Speak to Leah, you'll find her by the printer."]){
    const line=directions(ctx,cashier,'Can you help?',{say,ai:true});
    assert.match(line,/Leah.*sitting at the desk/);
    assert.doesNotMatch(line,/printer/);
  }
  const say='We open at nine. Leah can help with an invoice. You’ll find her by the printer. We close at five.';
  const reply=directions(ctx,cashier,'What time do you close?',{say,ai:true});
  assert.match(reply,/^We open at nine. Leah can help with an invoice. Leah is sitting at the desk.* We close at five\.$/);
});

test('the same caller can point to an occupied café table, never to a claimed one across the village',()=>{
  const {cashier,target}=office();
  const tables=ctx.furniture.inPlace('cafe').filter(f=>f.kind==='table');
  const chair=ctx.furniture.seats.find(s=>s.place==='cafe'&&tables.some(f=>Math.hypot(f.x-s.x,f.z-s.z)<1.6));
  target.position={...chair};target.at='cafe';
  assert.match(directions(ctx,cashier,'Where is Leah?'),/can’t see/);
  cashier.position={...chair,x:chair.x+.85};cashier.at='cafe';
  assert.match(directions(ctx,cashier,'Where is Leah?'),/sitting at the table/);
});
