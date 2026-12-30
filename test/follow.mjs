import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import * as layout from '../src/core/layout.js';
import {makeRng} from '../src/core/rng.js';
import {init} from '../src/world/index.js';
import {NpcSystem} from '../src/npc/index.js';
import {Routine} from '../src/npc/routine.js';
import {Walker} from '../src/npc/walker.js';
import {Arc} from '../src/story/arc.js';
import {directReply,exchange,recallChat} from '../src/npc/conversation.js';
import {recordGift} from '../src/npc/visit.js';

const ctx={layout,bus:new EventEmitter(),debug:{},time:{hour:12,worldSeconds:44000},npcs:{list:[]},
  interact:{register(){}},qp:(k,d)=>d,rng:makeRng(42),quality:'low'};
ctx.world=await init(ctx);
const door=ctx.world.doorOf('cafe');
const seats=ctx.world.interiors.cafe.spots.filter(s=>s.kind==='seat'&&!s.outdoor&&s.table);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function outing(role='story'){
  const start={x:door.x+3.8,z:door.z+2,y:0};
  ctx.player={position:{...start}};
  const n={id:role==='story'?'nell':'jen',role,position:{...start},look:{},nav:{},walkSpeed:1.3,runSpeed:3.2,
    yaw:0,memory:[],persona:{},traits:[],life:{},metPlayer:0,relationshipWithPlayer:5};
  const sys=Object.assign(Object.create(NpcSystem.prototype),{
    ctx,rnd:()=>.5,list:[n],byId:new Map([[n.id,n]]),social:{endChat(){}},reactions:{resetRain(){}},
    walker:new Walker(ctx),hazard:{closed:()=>false}
  });
  sys.routine=new Routine(sys);
  ctx.npcs=sys._api();
  const story={ctx,nell:{isReal:true,handle:n,position:n.position,walkTo(){assert.fail('story took back control');}},
    carry:{},quests:{isActive:id=>id==='nell_cafe'}};
  const arc=new Arc(story);
  function run(seconds){
    for(let i=0;i<seconds*20;i++){
      if(role==='story')arc.placeNell();
      sys.walker.processQueue();
      if(i%5===0&&!n.talkingToPlayer)sys.routine.think(n);
      if(sys.walker.step(n,.05,0))sys._arrived(n);
      ctx.time.worldSeconds+=1;
    }
  }
  const ask=()=>sys.setOverride(n,{type:'follow',target:'player',dist:2,activity:'tea',place:'cafe',until:ctx.time.worldSeconds+10800});
  const enter=()=>{
    ctx.player.position={...seats[0]};ctx.player.sitting=seats[0];
    ctx.world.playerIndoors='cafe';
    assert.equal(ctx.world.isIndoors(seats[0].x,seats[0].z),'cafe');
  };
  return {n,sys,run,ask,enter,arc};
}

for(const role of ['story','townsfolk'])test(role+' follows through the café door and sits beside the player, including after reload',()=>{
  const {n,sys,run,ask,enter,arc}=outing(role);
  assert.ok(!ctx.world.isIndoors(n.position.x,n.position.z));
  n.talkingToPlayer=true;
  const start={...n.position};
  ask();enter();run(1);
  assert.deepEqual(n.position,start);
  n.talkingToPlayer=false;
  sys.resumeConversationRoute(n,false);
  run(20);
  assert.equal(n.at,'cafe');
  assert.ok(n.inside&&n.settled&&!n.hidden);
  assert.equal(n.animMode,'sit');
  assert.equal(n.override.arrived,'cafe');
  assert.equal(n.storyGesture,'cup');
  assert.ok(distance(n.position,ctx.player.position)>.6&&distance(n.position,ctx.player.position)<2);
  if(role==='story')assert.equal(arc.pendingScene(),'cafe');
  n.conversation={topic:'tea'};
  const saved=JSON.parse(JSON.stringify(ctx.npcs.serialize()));
  sys.setOverride(n,null);
  ctx.npcs.load(saved);
  run(3);
  assert.equal(n.conversation.topic,'tea');
  assert.ok(n.inside&&n.settled&&n.at==='cafe');
  ctx.player.sitting=null;ctx.player.position={x:door.x+6,z:door.z+3};ctx.world.playerIndoors=null;
  run(20);
  assert.ok(!n.inside&&!n.spot);
  assert.equal(sys.routine.spotUse.get('cafe').size,0);
  assert.ok(distance(n.position,ctx.player.position)<2.6);
  sys.setOverride(n,null);
  assert.ok(!n.override&&!n.nav.dest);
});

test('follow expires and cannot displace an evacuation or carry override',()=>{
  const {sys,n,ask}=outing();
  ask();
  ctx.time.worldSeconds=n.override.until;
  sys.routine.think(n);
  assert.equal(n.override,null);
  ask();
  sys.setOverride(n,{type:'goTo',hazard:true,x:0,z:0});
  ask();
  assert.ok(n.override.hazard);
  sys.setOverride(n,{type:'idle',carried:true});
  ask();
  assert.ok(n.override.carried);
});

test('a busy room stays usable when all seats are claimed and the player crosses to another table',()=>{
  const {n,sys,enter,ask,run}=outing();
  const held=new Set(ctx.world.interiors.cafe.spots.map((_,i)=>i));
  const count=held.size;
  sys.routine.spotUse.set('cafe',held);
  ask();enter();run(20);
  assert.ok(n.inside&&n.settled&&!n.hidden);
  assert.equal(n.spot.kind,'stand');
  assert.ok(distance(n.position,ctx.player.position)<2.4);
  ctx.player.position={...seats.at(-1)};
  ctx.player.sitting=null;run(20);
  assert.ok(n.settled&&distance(n.position,ctx.player.position)<2.4);
  assert.equal(held.size,count);
});

test('a player who immediately changes their mind leaves no stale route or seat claim',()=>{
  const {n,sys,enter,ask,run}=outing();
  ask();enter();run(4);
  n.talkingToPlayer=true;
  sys.setOverride(n,null);
  n.talkingToPlayer=false;
  sys.resumeConversationRoute(n,false);
  assert.ok(!n.override&&!n.nav.dest);
  assert.ok(!n.speed);
  assert.equal(sys.routine.spotUse.get('cafe')?.size,0);
});

test('a saved table survives a trip to the till, a reload, rejoining and saying goodbye',()=>{
  const {n,sys,enter,run}=outing();
  const say=(text,out=directReply(ctx,n,text))=>{
    n.talkingToPlayer=true;
    exchange(ctx,n,text,out,task=>sys.setOverride(n,task));
    n.talkingToPlayer=false;
    sys.resumeConversationRoute(n,false);
  };
  say("Let's go inside for tea.",{say:'Yes, lead the way.'});
  enter();ctx.player.sitting=null;
  run(16);
  say("Go sit at a table and I'll bring some teas over.");
  const till=ctx.world.interiors.cafe.spots.find(s=>s.tag==='queue');
  ctx.player.position={...till};
  run(18);
  assert.equal(n.animMode,'sit');
  assert.ok(n.spot.table&&n.settled);
  const chair=n.spot.i;
  const saved=JSON.parse(JSON.stringify(ctx.npcs.serialize()));
  ctx.npcs.load(saved);
  run(6);
  assert.equal(n.spot.i,chair);
  assert.equal(n.animMode,'sit');
  const opposite=seats.find(s=>distance(s,n.spot)>.7&&distance(s,n.spot)<2);
  ctx.player.position={...opposite};ctx.player.sitting=opposite;
  run(4);
  recordGift(ctx,n,'tea',1);
  assert.equal(n.conversation.outing.received.item,'tea');
  assert.doesNotMatch(recallChat(ctx,n).greeting,/still up for|still on for/i);
  say("I've just given it to you.");
  assert.equal(n.spot.i,chair);
  say("The tea was nice and I have to go.");
  assert.equal(n.override,null);
  assert.equal(n.conversation.ended,true);
  ctx.player.sitting=null;ctx.player.position={x:door.x+6,z:door.z+3};ctx.world.playerIndoors=null;
  run(8);
  assert.equal(n.spot.i,chair);
  assert.equal(n.animMode,'sit');
});
