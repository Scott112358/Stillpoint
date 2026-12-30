import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { AnimalCare } from '../src/life/animal-care.js';
import { Pets } from '../src/life/pets.js';
import { AnimalJev } from '../src/animals/jev.js';
import { createInventory } from '../src/player/needs.js';
import { contactPose } from '../src/pixel/art/animal-contact.js';
import { catParts, dogParts } from '../src/pixel/art/animals-ground.js';

function setup(kind='dog',distance=5){
  const player={position:{x:0,y:0,z:0},speed:0,forward:{x:1,z:0}},messages=[];
  const ctx={time:{worldSeconds:500},bus:new EventEmitter(),player,ui:{toast:text=>messages.push(text)},
    layout:{isOnRoad:()=>false,NX:1,NZ:1,blockType:()=> 'park',blockRect:()=>({x0:50,z0:50,x1:80,z1:80}),
      OUTDOOR_PLACES:['park','square'].map(id=>({id,center:{x:80,z:30}}))},world:{},
    rng:{fork:()=>()=>.34},camera:{position:player.position}};
  const pets=new Pets(ctx,null,{parked:()=>[]});ctx.life={pets};
  const raw=kind==='cat'?pets.cats[0]:pets.dogs[1];
  Object.assign(raw,{x:distance,z:0,y:0,bold:.4,state:'idle',t:99});
  pets.all=[raw];
  const a={raw,id:raw.id,species:kind,name:raw.name,position:raw,radius:.31};
  ctx.animals={list:[a],get:id=>id===a.id?a:null};
  const bag=player.inventory=createInventory(ctx,player);
  const care=ctx.animalCare=new AnimalCare(ctx);
  const step=(n=1)=>{while(n--){
    const dt=.05;
    ctx.time.worldSeconds+=1;
    pets.update(dt,dt);
    const res=care.observe(a,dt);
    a.intent=raw.careIntent=res.intent;
    care.update(dt);
  }};
  return {ctx,player,care,a,bag,raw,step,messages};
}
test('a relaxed dog notices a first-frame wait, comes to hand by its own feet and accepts a stroke',()=>{
  const {ctx,player,care,a,raw,step,bag}=setup();
  assert.equal(raw.name,'Wilf');
  care.record(a).trust=.57;
  const wait=care.actions(a).find(t=>t.key==='E');
  assert.equal(wait.run(),true);
  care.update(0);
  assert.equal(care.invitation.animal,a);
  assert.equal(care.visit(a).invited,true);
  assert.equal(care.invitation.elapsed,0);
  step(7);wait.run();step(7);
  assert.equal(care.info(a).intent,'approach');
  assert.ok(care.info(a).trust>.57);
  for(let i=0;i<80;i++){
    const last=raw.x;
    step();assert.ok(Math.abs(last-raw.x)<=.078);
  }
  assert.ok(raw.x>=.86&&raw.x<=1.16);
  assert.deepEqual(player.position,{x:0,y:0,z:0});
  const e=care.actions(a).find(t=>t.key==='E');
  assert.match(e.label,/Pet Wilf/);assert.ok(e.run());assert.equal(care.gesture.kind,'pet');
  assert.equal(e.run(),false);
  const pose=contactPose(care.gesture);
  step(7);assert.notDeepEqual(pose,contactPose(care.gesture));
  step(42);assert.equal(care.gesture,null);
  bag.add('eggs',2);assert.ok(care.feed(a,'eggs'));assert.equal(care.gesture.food,'eggs');
  care.update(0);assert.equal(care.gesture.elapsed,0);
  assert.equal(care.feed(a,'eggs'),false);assert.equal(bag.count('eggs'),1);
  ctx.time.paused=true;care.update(0);assert.equal(care.gesture,null);
});
test('no progress from tapping, breaking eye contact, changing levels, crowds or a lost target',()=>{
  for(const interrupt of [
    ({player})=>player.position.z=1,({player})=>player.forward.x=-1,
    ({ctx})=>ctx.world.playerIndoors='shop',({ctx})=>ctx.observer={active:true},
    ({ctx})=>ctx.time.hold=true,({ctx})=>ctx.player.driving=true,
    ({ctx})=>ctx.ui.modalOpen=true,({care})=>care.acting({key:'E',label:'Read'}),
    ({ctx})=>ctx.animals.get=()=>null,({ctx})=>ctx.awareness={canSee:()=>false},
    ({ctx})=>ctx.voyage={active:true},({raw})=>{raw.carried=true;raw.holdGrace=8;}]){
    const env=setup(),{a,care,step}=env;
    const base=care.info(a).trust;
    for(let i=0;i<8;i++)care.watch(a);
    step(4);interrupt(env);step();
    assert.equal(care.info(a).trust,base);
    assert.equal(care.invitation.animal,null,String(interrupt));
  }
});
test('unowned pets and cats react, traffic, a lead, a real road boundary and a refusal stay in charge',()=>{
  const {raw,care,a,ctx,step,messages}=setup('cat');
  assert.ok(care.watch(a));step(35);assert.ok(raw.x<5);
  ctx.layout.isOnRoad=x=>x<3;
  step(100);
  assert.ok(raw.x>=3);assert.match(messages.at(-1),/closer/);
  assert.equal(care.invitation.animal,null);
  const lead=setup();lead.a.owner='owner';lead.care.watch(lead.a);lead.step(32);
  assert.match(lead.messages.at(-1),/owner/);assert.equal(lead.raw.x,5);
  const decline=setup();
  decline.ctx.animalJev={latest:()=>({source:'jev',intent:'watch'})};
  decline.care.watch(decline.a);decline.step(30);
  assert.equal(decline.care.info(decline.a).trust,.44);
  assert.equal(decline.raw.x,5);
  const danger=setup();danger.care.watch(danger.a);danger.step(30);
  danger.a.intent='flee';danger.care.update(.05);
  assert.equal(danger.care.invitation.animal,null);
});
test('a save never resumes unfinished physical contact and feeding and stroking have distinct poses',()=>{
  const {care,a,step}=setup('dog',1.1);
  assert.ok(care.pet(a));step();
  care.load(care.serialize());assert.equal(care.gesture,null);
  assert.equal(care.pet(a),false);
  const spec={size:1,coat:'#655443'};
  for(const parts of [dogParts,catParts]){
    assert.notDeepEqual(parts(spec,'feed',0),parts(spec,'pet',0));
    assert.notDeepEqual(parts(spec,'feed',.25),parts(spec,'feed',.75));
    assert.notDeepEqual(parts(spec,'pet',.25),parts(spec,'pet',.75));
  }
});
test('changing actions clears the invitation and indirect meals do not drag the player into a gesture',()=>{
  const {care,a,step,raw,player}=setup();
  care.record(a).trust=.75;
  care.watch(a);step(16);
  player.promptTarget={id:'till'};step(1);
  assert.equal(care.invitation.animal,a);
  care.acting({key:'E',label:'Buy'});step(1);
  const x=raw.x;
  step(16);
  assert.equal(care.invitation.animal,null);
  assert.notEqual(care.info(a).intent,'approach');
  assert.equal(raw.x,x);
  care.meal(a,'eggs');
  assert.equal(care.gesture,null);
});
test('a pending Jev answer cannot override a later decision or spend another portion',async()=>{
  const {ctx,care,a,bag}=setup('dog',2.05);
  let respond;
  ctx.life.jev={available:true,ask:()=>new Promise(resolve=>respond=resolve)};
  const jev=ctx.animalJev=new AnimalJev(ctx,()=>40);
  bag.add('eggs',2);
  jev.begin(.05);jev.choose(a,care.info(a));jev.flush();
  assert.ok(care.feed(a,'eggs'));
  respond({response:{choice:'approach'}});await Promise.resolve();
  jev.begin(.05);assert.equal(jev.choose(a,care.info(a)),'stay');
  assert.equal(jev.stats.discarded,1);assert.equal(jev.stats.applied,0);
  const second=care.actions(a).find(t=>t.key==='F');
  assert.equal(second.label,'Already fed');assert.equal(second.run(),false);
  assert.equal(bag.count('eggs'),1);
  assert.equal(care.info(a).last,'accepted boiled farm eggs');
});
