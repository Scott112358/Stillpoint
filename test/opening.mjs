import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuestTrack } from '../src/ui/quests.js';
import { questLabel, sameDestination } from '../src/ui/waypoint.js';
import { Prologue } from '../src/story/prologue.js';

function opening(){
  const player={promptTarget:null,acts:[]}, ctx={player,time:{paused:true},layout:{PROLOGUE:{crossingPoint:{z:0}},LANE_OFF:0,isOnRoad:(_,z)=>Math.abs(z)<2}};
  const p=new Prologue({ctx,carry:{held:null},bus:{on(){}},quests:{step(){}},narrator:{say(){}},nell:{position:{x:0,z:0},distToPlayer:()=>1}});
  p.phase='frozen';p.step=1;
  return {p,ctx,player};
}

test('first rescue only asks for F when the displayed action can lift the right person',()=>{
  const {p,player}=opening();
  player.promptTarget={id:'other'};player.acts=[{key:'F'}];p.tutorial();
  assert.equal(p.step,1);assert.match(p.hint,/WALK UP TO HER/);
  player.promptTarget.id='story_prologue_nell';player.acts=[{key:'E'}];p.tutorial();
  assert.equal(p.step,1);
  player.acts.push({key:'F'});p.tutorial();
  assert.equal(p.step,2);assert.match(p.hint,/F TO MOVE/);
  player.promptTarget=null;
  assert.match(p.hint,/WALK UP/);
  p.story.carry.held={name:'her'};
  assert.match(p.hint,/F TO PUT HER DOWN/);
});

test('an unsafe drop retains the rescue instructions until she is off the road',()=>{
  const {p,ctx}=opening();
  ctx.keys={label:key=>({moveUp:'Z',moveLeft:'Q',moveDown:'S',moveRight:'D'})[key]};
  p.step=2;p.checkSafe(true);
  assert.equal(p.step,2);assert.match(p.hint,/ZQSD/);assert.equal(p.refusesPlay(),true);
  p.story.nell.position.z=4;p.checkSafe(true);
  assert.equal(p.step,3);assert.equal(p.hint,'');assert.equal(p.refusesPlay(),false);
});

test('Q does not drop a passenger on the road during the rescue',()=>{
  const {p}=opening();
  const held=p.story.carry.held={name:'her'};
  assert.equal(p.refusesPlay(),true);
  assert.equal(p.story.carry.held,held);
});

test('the quest distinguishes the front door, Nell outside and a meeting indoors',()=>{
  const person={position:{x:2,z:4}},ctx={world:{playerIndoors:'cafe'},npcs:{get:()=>person}};
  const q={id:'nell_cafe',title:'Kettle & Crumb',marker:{x:2,z:3}};
  assert.equal(questLabel(ctx,q),'Nell · outside');
  person.position.z=140;
  assert.equal(questLabel(ctx,q),'Front entrance');
  person.inside=true;person.at='cafe';
  assert.equal(questLabel(ctx,q),q.title);
  ctx.world.playerIndoors='pub';
  assert.equal(questLabel(ctx,q),q.title);
  person.at=null;person.inside=false;person.position.z=3;
  assert.equal(questLabel(ctx,{...q,id:'nell_pub'}),'Nell · outside');
});

test('a followed quest and its seen badge survive a reload without leaking to another village',()=>{
  const rows=['one','two'].map(id=>({id,state:'active'}));
  const ui={quests:()=>rows},api=createQuestTrack({bus:{on(){},emit(){}}},ui);
  ui.setTrackedQuest('two');ui.markQuestsSeen();
  const save={choice:api.serialize(),seen:[...api.seen]};
  api.load(null);
  assert.equal(ui.questUnseen(),2);assert.equal(ui.trackedQuest().id,'one');
  rows.push({id:'three',state:'active'});
  api.load(save.choice,save.seen);
  assert.equal(ui.trackedQuest().id,'two');assert.equal(ui.questUnseen(),1);
  api.load('two');
  assert.equal(ui.questUnseen(),3);assert.equal(ui.trackedQuest().id,'two');
});

test('a tracked destination and its map pin share just one label until the quest changes',()=>{
  const q={title:'The Stopped Clock',id:'nell_pub',marker:{x:-98,z:1}};
  const wp={x:-105,z:0,id:'pub',name:q.title};
  assert.equal(sameDestination(q,wp),true);
  assert.equal(sameDestination(q,{...wp,id:'shop',name:'Tea room'}),false);
  assert.equal(sameDestination(null,wp),false);
  assert.equal(sameDestination(q,{...wp,x:-150}),false);
});

test('the story tracker distinguishes a timed pub meeting from an open invitation',()=>{
  const plan={kind:'meet',place:{id:'pub'},state:'agreed',at:19*3600};
  const q={id:'nell_pub',state:'active',steps:[{text:'Evenings from six'}]};
  const ui={quests:()=>[q]};
  const ctx={bus:{on(){},emit(){}},time:{worldSeconds:7*3600},phones:{plans:{openFor:()=>[plan]}}};
  createQuestTrack(ctx,ui);
  assert.match(ui.questStep(q),/19:00/);
  plan.state='met';
  assert.match(ui.questStep(q),/^Talk to Nell/);
  plan.place.id='pier';
  assert.equal(ui.questStep(q),'Evenings from six');
});
