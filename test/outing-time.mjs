import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import * as layout from '../src/core/layout.js';
import {Mind} from '../src/npc/mind.js';
import {exchange,groundReply,offlineOuting} from '../src/npc/conversation.js';
import {recordGift} from '../src/npc/visit.js';
import {freeUntil} from '../src/npc/free-time.js';

const ask='Come with me to the park';
const yes={say:"Yes! I'll come with you. Lead the way.",action:'follow_player',remember:'I left work.'};
const work={kind:'work',s:8,e:12,place:'cafe'};
const lunch={kind:'eat',act:'lunch',s:12,e:13,place:'cafe'};
const shift={...work,s:13,e:17};
function scene(hour=10){
  const n={id:'pat',name:'Pat',age:27,position:{...layout.place('cafe').entrance},look:{top:'#aaa'},
    persona:{traits:[]},nav:{},memory:[],metPlayer:1,relationshipWithPlayer:40,life:{},
    plan:[work,lunch,shift,{kind:'leisure',s:17,e:22,place:'park'}]};
  const ctx={layout,world:{},time:{worldSeconds:hour*3600,hour,clockString:()=>''},
    bus:new EventEmitter(),brain:{online:true},ui:{openDialogue(){}}};
  const events=[],memories=[];
  ctx.bus.on('npc:planChanged',e=>events.push(e));
  const sys={ctx,list:[n],placeName:id=>id,rnd:()=>.5,say(){},social:{remember:(_,line)=>memories.push(line),endChat(){}},
    setOverride:(_,o)=>n.override=o,resumeConversationRoute(){}};
  const mind=new Mind(sys);
  mind.enrich=()=>{};mind.worldState=()=>'';
  const chat=mind.talk(n,{greeting:'Hello'});
  const say=async(line,response)=>{
    mind.ask=async()=>({json:{...response}});
    return (await chat.onPlayerSay(line)).text;
  };
  return {ctx,n,chat,events,memories,say};
}

test('an on-shift reply cannot empty the counter or store a false departure',async()=>{
  const {ctx,n,say,chat,memories}=scene();
  assert.match(offlineOuting(ctx,n,ask).say,/shift/);
  assert.match(await say(ask,yes),/shift.*12:00/);
  assert.match(JSON.parse(n.transcript.at(-1).content).say,/shift/);
  assert(!exchange(ctx,n,ask,yes,()=>assert.fail('abandoned shift')));
  chat.close();
  assert(!n.override);assert(!memories.some(m=>/left work/.test(m)));
});

test('lunch is a real break even if the last goal was work, and the next shift is kept',()=>{
  const {ctx,n}=scene(12.1);n.goalBlock=work;
  assert(exchange(ctx,n,ask,yes,o=>n.override=o));
  assert.equal(n.override.until,13*3600);
  recordGift(ctx,n,'tea',1);
  assert(exchange(ctx,n,'Follow me',yes,o=>n.override=o));
  assert.equal(n.conversation.outing.received.item,'tea');
});

test('a generated plan change uses free time and cannot displace a shift, visit or emergency',async()=>{
  for(const hour of [10,17.1]){
    const {ctx,n,say,events}=scene(hour),plan=n.plan;
    assert.equal(freeUntil(ctx,n,hour,hour+1),undefined);
    await say('What about a walk?',{say:"I'll go for a walk in the park.",action:'change_plan:park'});
    if(hour===10){assert.equal(n.plan,plan);assert.deepEqual(events,[])}
    else{assert.notEqual(n.plan,plan);assert.equal(events.length,1)}
  }
});

test('an adult refusal, existing commitments and the usual school and pub rules all take precedence',()=>{
  const {ctx,n}=scene(17.1);
  const deny=()=>{
    const o={...yes};o.say=groundReply(ctx,n,ask,o);
    assert.equal(o.action,null);assert.equal(o.remember,null);
    assert(!exchange(ctx,n,ask,o,()=>assert.fail('accepted')));
  };
  n.life.today={caring:true};deny();
  n.life.today={};n.override={type:'visit'};deny();n.override=null;
  n.life.today={};n.age=9;deny();
  n.age=16;
  assert(!exchange(ctx,n,'Come with me to the pub',yes,()=>assert.fail('pub')));
  assert(exchange(ctx,n,ask,yes,()=>{}));
  assert(!exchange(ctx,n,ask,{...yes,say:"Sorry, I'm busy."},()=>assert.fail('refusal')));
});
