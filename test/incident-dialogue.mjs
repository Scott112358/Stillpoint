import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Awareness} from '../src/town/awareness.js';
import {Emergency} from '../src/phones/emergency.js';
import {sceneFor, emergencyFor} from '../src/npc/scene.js';
import {talk, offlineReply} from '../src/npc/dialogue.js';

function scene(){
  const list=['Alice','Ben','Cara'].map((id,x)=>({id,name:id+' Hill',age:30,first:id,life:{},
    position:{x:x*2,z:0},nav:{},look:{},persona:{},needs:{},rel:new Map(),relationshipWithPlayer:0}));
  const [n,b,c]=list,byId=new Map(list.map(n=>[n.id,n])),jobs=[],walls=[],fires=[];
  const ctx={time:{day:1,hour:12,worldSeconds:43200},bus:new EventEmitter(),qp:(k,d)=>d,
    world:{nearColliders:()=>walls},layout:{PLACES:[],OUTDOOR_PLACES:[],RESIDENCES:[]},
    life:{dispatch:{jobs,fx:{fires},request(o){
      const j={...o,id:'job'+jobs.length,stage:'queued'};jobs.push(j);return j;
    }}},ui:{openDialogue(){}},npcs:{list,get:id=>byId.get(id)}};
  ctx.awareness=new Awareness(ctx);
  const people={list,npc:ctx.npcs.get,name:id=>id,first:id=>id,show(){},remember(){},contacts:()=>[]};
  const em=new Emergency(ctx,people,{text(){}},()=>{});
  ctx.phones={emergency:em};
  const sys={ctx,byId,list,say(){},rnd:()=>.5,social:{endChat(){},remember(){}},placeName:()=> 'Bakery',
    resumeConversationRoute(){}};
  const incident=em.incident({kind:'collapse',npc:b.id});
  return {ctx,sys,em,incident,jobs,walls,fires,n,b,c};
}

test('hearing, recognising someone and seeing enough to ask for help are distinct',()=>{
  const {sys,n,b,walls,incident,ctx}=scene();
  assert.match(sceneFor(sys,n),/Someone is down/);
  assert.equal(emergencyFor(sys,n,'ambulance').inc,incident);
  assert.equal(emergencyFor(sys,n,'police'),null);
  n.rel.set(b.id,{aff:10});
  assert.match(sceneFor(sys,n),/Ben Hill/);
  walls.push({minX:.8,maxX:1.1,minZ:-2,maxZ:2,h:3});
  assert.match(sceneFor(sys,n),/noise/);
  assert.doesNotMatch(sceneFor(sys,n),/Ben|down|ambulance|999/);
  assert.equal(emergencyFor(sys,n),null);
  ctx.time.worldSeconds+=30;
  assert.equal(sceneFor(sys,n),'');
  walls.length=0;n.inside=true;n.at='bank';b.inside=true;b.at='cafe';
  assert.equal(sceneFor(sys,n),'');
  assert.equal(emergencyFor(sys,n),null);
  n.inside=b.inside=false;n.yaw=-Math.PI/2;
  ctx.minds={knowledge:{list:()=>[{mode:'seen',t:incident.t,about:[b.id]}]}};
  assert.equal(emergencyFor(sys,n).inc,incident);
});

test('dispatching to one casualty leaves the next visible patient eligible for help',async()=>{
  const {sys,ctx,n,b,c,jobs,em,incident}=scene();
  const next=em.incident({kind:'collapse',npc:c.id});
  em.call999('player',{incident,service:'ambulance'});
  assert.doesNotMatch(sceneFor(sys,n),/call has been made/);
  assert.equal(emergencyFor(sys,n,'ambulance').inc,next);
  const mind={ctx,sys,enrich(){},reply:(n,text)=>offlineReply(mind,n,text)};
  const chat=talk(mind,n,{greeting:'Hello'});
  await chat.onPlayerSay('Ring an ambulance!');
  assert.deepEqual(jobs.map(j=>j.patient),[b.id,c.id]);
  assert.equal(jobs[1].caller,n.id);
  assert.match(sceneFor(sys,n),/call has been made for an ambulance/);
  b.position.x=50;
  assert.equal(emergencyFor(sys,n,'ambulance').knownCall,true);
  await chat.onPlayerSay('Ring an ambulance!');
  assert.equal(jobs.length,2);
  assert.equal(n.relationshipWithPlayer,0);
  chat.close();
});

test('a police call does not recreate a past crime and a nearby fire does not disclose its address through walls',()=>{
  const {sys,em,incident,n,fires,jobs}=scene();
  incident.closed=true;
  em.call999('player',{kind:'theft',service:'police',at:{x:2,z:0}});
  assert.equal(sceneFor(sys,n),'');
  assert.equal(emergencyFor(sys,n),null);
  jobs[0].stage='onscene';jobs[0].v={x:2,z:0};
  assert.match(sceneFor(sys,n),/police/);
  assert.doesNotMatch(sceneFor(sys,n),/theft/);
  fires.push({x:4,z:0,placeId:'bakery',kind:'building'});
  assert.match(sceneFor(sys,n),/Bakery/);
  assert.equal(emergencyFor(sys,n,'fire').fire,fires[0]);
  n.inside=true;n.at='bank';
  assert.match(sceneFor(sys,n),/smoke/);
  assert.doesNotMatch(sceneFor(sys,n),/Bakery|police/);
  assert.equal(emergencyFor(sys,n,'fire'),null);
});
