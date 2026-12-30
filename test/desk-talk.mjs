import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addDeskTalk} from '../src/player/desk-talk.js';
import {InteractRegistry} from '../src/core/interact.js';
import {Actions} from '../src/npc/actions.js';
import {recallChat} from '../src/npc/conversation.js';
import {settle} from '../src/npc/promises-talk.js';
import * as layout from '../src/core/layout.js';

function counter(){
  const staff={id:'worker',first:'Owen',position:{x:0,y:0,z:1.95},look:{},at:'office',inside:true,settled:true,goalBlock:{kind:'work'}};
  const ctx={player:{position:{x:0,z:0,y:0},forward:{x:0,z:1}},time:{paused:false},
    world:{isIndoors:(x,z)=>z<2.2?'office':null},interact:new InteractRegistry(),npcs:{list:[staff]}};
  const calls=[],block={minX:-1,maxX:1,minZ:.98,maxZ:1,h:.85};
  ctx.world.nearColliders=()=>[block];
  new Actions({ctx,mind:{talk:n=>calls.push(n.id)}}).register(staff);
  const desk=(id='public_office_4',extra=[])=>{
    const actions=[{key:'E',label:'Use counter',run:()=>calls.push('counter')},...extra];
    addDeskTalk(ctx,{id},actions);
    return actions;
  };
  return {ctx,staff,calls,block,desk};
}

test('public desks keep their service and can reach on-duty staff across a low counter',()=>{
  for(const id of ['public_school_1','public_office_3','public_firestation_7','rail_station_9','hall_calendar_1',
    'police_enquiries_2','library_desk','shop_pub','econ_bank']){
    const {desk,calls}=counter();
    const acts=desk(id);
    assert.deepEqual(acts.map(a=>[a.key,a.label]),[['E','Use counter'],['F','Talk to Owen']]);
    acts[0].run();acts[1].run();
    assert.deepEqual(calls,['counter','worker']);
  }
});

test('a staffed till keeps the regular gift option only for the visible recipient',async()=>{
  const {ctx,desk,staff}=counter();
  let choices=0;
  ctx.ui={showChoice:async()=>{choices++;return null;}};
  ctx.player.inventory={list:()=>[{id:'bread',name:'Bread',qty:1}]};
  const acts=desk('shop_cafe');
  assert.deepEqual(acts.map(a=>a.key),['E','F','G']);
  assert.equal(acts[2].deskSpeaker,staff);
  assert.equal(acts[2].label,'Give Owen an item');
  await acts[2].run();
  assert.equal(choices,1);
  staff.hidden=true;
  await acts[2].run();
  assert.equal(choices,1);
});
test('a blocked, unavailable or distant worker cannot answer at the desk',()=>{
  const {ctx,staff,calls,block,desk}=counter();
  const stale=desk()[1];
  block.h=2.4;
  assert.equal(desk().length,1);
  stale.run();
  block.h=.85;
  for(const position of [{z:1.9,y:3},{z:2.3,y:0},{z:3,y:0},{z:-1,y:0}]){
    Object.assign(staff.position,position);
    assert.equal(desk().length,1);
  }
  Object.assign(staff.position,{z:1.95,y:0});
  ctx.time.paused=true;
  assert.equal(desk().length,1);
  ctx.time.paused=false;
  staff.goalBlock.kind='home';
  stale.run();
  assert.equal(desk().length,1);
  assert.deepEqual(calls,[]);
});

test('timed tasks and existing secondary actions are never displaced by a conversation',()=>{
  const {desk,ctx}=counter();
  const voucher={key:'F',label:'Redeem voucher'};
  for(const id of ['shop_pub','lives:aande','wellbeing:desk','library_computer_1']){
    const acts=desk(id,[voucher]);
    assert.deepEqual(acts.slice(1),[voucher]);
  }
  assert.equal(desk('act_phonebox_1').length,1);
  ctx.player.carrying={};
  assert.equal(desk().length,1);
});

test('immediate return after a farewell recognises only the resident who answered',()=>{
  const {ctx,staff}=counter();
  ctx.time.worldSeconds=44000;
  staff.conversation={at:43900,ended:true,turns:[{player:'Bye',reply:'See you.'}]};
  assert.equal(recallChat(ctx,staff).greeting,'Hello again.');
  staff.relationshipWithPlayer=45;
  assert.match(recallChat(ctx,staff).greeting,/lovely/i);
  assert.equal(recallChat(ctx,{id:'someone_else'}),null);
  ctx.time.worldSeconds=43000;
  assert.equal(recallChat(ctx,staff),null);
});

test('shift and departure questions allow ordinary rounding without replacing the 20:00 booking',()=>{
  const {ctx,staff}=counter();
  Object.assign(ctx,{layout,time:{worldSeconds:46800,hour:13}});
  const r={id:'one',kind:'meet',state:'agreed',at:72000,leaveAt:69000,place:{id:'park',name:'Mill Pond Park'}};
  ctx.phones={plans:{openFor:()=>[r]}};
  staff.plan=[{s:8,e:18.05,kind:'work'}];
  const mind={ctx,sys:{list:[staff]}};
  const out={ai:true,say:'Shift finishes at 18:00, out the door about quarter past seven. See you at eight.',
    plan:{do:'meet',place:'park',time:'20:00'}};
  assert.equal(settle(mind,staff,'What time will you finish work? When will you set off?',out,'text'),null);
  assert.equal(out.plan,null);
  const wrong={ai:true,say:"I'm stood here in work till half three, then home for my tea.",remember:'Off at half three.'};
  assert.match(settle(mind,staff,'Are you travelling far?',wrong,'text'),/18:03.*around 19:10.*20:00/);
  assert.equal(wrong.remember,null);
  assert.equal(r.at,72000);
});
