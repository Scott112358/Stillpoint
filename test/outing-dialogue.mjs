import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { Mind } from '../src/npc/mind.js';
import { EventEmitter } from 'node:events';
import { createInventory } from '../src/player/needs.js';
import { SceneRunner } from '../src/story/scenes.js';
import { exchange, recallChat, offlineOuting } from '../src/npc/conversation.js';

const request='lets go inside and grab the tea shall we?';
const yes="Go on then, let's get in before the queue gets silly.";
function village(){
  const n={id:'nell',name:'Nell',age:27,position:{...layout.place('cafe').entrance},look:{top:'#eeeeee'},
    persona:{traits:[]},nav:{},metPlayer:0,relationshipWithPlayer:0,
    setOverride(task){n.override=task;}};
  const calls=[],answers=[];
  const ctx={layout,world:{},time:{worldSeconds:43980,hour:12.22,clockString:()=>'12:13'},
    bus:new EventEmitter(),brain:{online:true,async ask(opts){calls.push(opts);return {json:answers.shift()};}},
    ui:{openDialogue(opts){this.opts=opts;this.dialogueNpc=opts.npc;},closeDialogue(){this.opts.onClose();}}};
  const sys={ctx,list:[n],rnd:()=>.5,say(){},social:{remember(){},endChat(){}},
    setOverride:(_,task)=>n.setOverride(task),resumeConversationRoute(){}};
  const mind=new Mind(sys);
  mind.enrich=()=>{};mind.worldState=()=>'';mind.ask=(_,opts)=>ctx.brain.ask(opts);
  const scenes=new SceneRunner({ctx,flags:{},bus:ctx.bus,uiReal:true,log(){}});
  const open=()=>scenes.open({id:'nell_cafe',actor:{handle:n},script:{opening:'Hello!',beats:[]},minExchanges:4});
  const deliver=(player,say,fields={})=>exchange(ctx,n,player,{say,...fields},n.setOverride);
  return {ctx,n,mind,calls,answers,open,scenes,deliver};
}

test('video dialogue at Kettle & Crumb transfers from the story to normal chat without replay',async()=>{
  const {ctx,n,mind,calls,answers,open,scenes}=village();
  open();
  answers.push({text:'Your tea is hot.'},{text:yes});
  await scenes.say('im sorry im late for the tea');
  await scenes.say(request);
  assert.equal(n.override.place,'cafe');
  assert.equal(n.override.activity,'tea');
  scenes.close();
  assert.equal(n.talkingToPlayer,false);
  n.conversation=JSON.parse(JSON.stringify(n.conversation));
  ctx.time.worldSeconds+=80;
  const chat=mind.talk(n);
  assert.match(ctx.ui.opts.greeting,/tea/);
  answers.push({say:"Yes, I'm just behind you."});
  await chat.onPlayerSay('Are you coming in?');
  assert.match(calls.at(-1).system,/brief break/);
  assert.ok(calls.at(-1).messages.some(x=>x.content===request));
  assert.ok(calls.at(-1).messages.some(x=>x.content===yes));
  assert.equal(n.transcript.filter(x=>x.role==='user').length,1);
  chat.close();
  Object.assign(n,{inside:true,at:'cafe',settled:true});
  ctx.world.playerIndoors='cafe';
  const reopened=open();
  assert.equal(reopened.exchanges,2);
  assert.match(ctx.ui.opts.greeting,/Here we are/);
  scenes.close();
});

test('an interrupted conversation can resume today, a departure is history on later days',async()=>{
  const {ctx,n,mind,answers,calls}=village();
  answers.push({say:'The red notebook is mine.'},{say:'Yes, the red one.'},{say:'Hello again.'});
  const chat=mind.talk(n);
  await chat.onPlayerSay('Whose notebook is this?');
  chat.close();
  ctx.time.worldSeconds+=120;
  const next=mind.talk(n);
  await next.onPlayerSay('This one?');
  assert.ok(calls.at(-1).messages.some(m=>m.content==='The red notebook is mine.'));
  next.close();
  ctx.time.worldSeconds+=86400;
  assert.match(recallChat(ctx,n).greeting,/yesterday/);
  ctx.time.worldSeconds+=86400;
  const later=mind.talk(n);
  await later.onPlayerSay('Hello');
  assert.match(calls.at(-1).system,/2 day\(s\) ago.*left the conversation unfinished/);
  assert.equal(n.conversation.turns.length,1);
  later.close();
});

test('an agreed purpose survives follow me and cancellation releases the walker',()=>{
  const {ctx,n,deliver}=village();
  deliver("Let's go to the park and play chess",'Sounds good.');
  assert.equal(n.override.place,'park');
  deliver('Follow me','Lead the way.',{action:'follow_player'});
  assert.equal(n.override.place,'park');
  assert.equal(n.override.activity,'chess');
  assert.equal(offlineOuting(ctx,n,'Stop following me').action,'stop_follow');
  deliver('Stop following me','Okay.');
  assert.equal(n.override,null);
  assert.equal(recallChat(ctx,n).recent,false);
});

test('declines, future plans and late answers never set a follow override',async()=>{
  const {ctx,n,deliver,open,scenes}=village();
  deliver(request,"Sorry, I can't right now.",{action:'follow_player'});
  deliver('Shall we go to the library tomorrow?','Yes.');
  deliver('Shall we go to the pier?','Yes.',{plan:{do:'meet',time:'16:00'}});
  assert.equal(n.override,undefined);
  let done;
  ctx.brain.ask=()=>new Promise(resolve=>done=resolve);
  open();
  const late=scenes.say(request);
  scenes.close();
  done({json:{text:yes}});
  await late;
  assert.equal(n.override,undefined);
  assert.equal(n.conversation.turns.length,3);
});

test('offline Nell can accept a new invitation with no follow command',async()=>{
  const {ctx,n,open,scenes}=village();
  ctx.brain.online=false;
  open();
  await scenes.say(request);
  scenes.close();
  assert.equal(n.override.place,'cafe');
  assert.equal(n.override.activity,'tea');
  assert.match(offlineOuting(ctx,n,'Do you remember our plan?').say,/Kettle & Crumb.*tea/);
});

test('story gift, repeat and recollection are one transfer across both dialogue paths',async()=>{
  const {ctx,n,mind,answers,calls,open,scenes,deliver}=village();
  deliver(request,yes);
  Object.assign(n,{pocket:[],settled:true,inside:true,at:'cafe',animMode:'sit',spot:{kind:'seat',table:true,i:2}});
  ctx.world.playerIndoors='cafe';
  ctx.player={position:{...n.position},sitting:{...n.position}};
  ctx.npcs={list:[n]};
  ctx.player.inventory=createInventory(ctx,ctx.player);
  ctx.player.inventory.add('tea',2);
  open();
  await scenes.say("Here is the tea");
  assert.equal(n.conversation.outing.received.item,'tea');
  scenes.close();
  const chat=mind.talk(n);
  for(const words of ["I've just given you the tea","Ive just given it to you","thanks for the tea","here’s the tea"]){
    await chat.onPlayerSay(words);
    assert.equal(n.pocket.length,1);
    assert.equal(ctx.player.inventory.count('tea'),1);
  }
  assert.equal(calls.length,0);
  answers.push({say:"Are we still on for tea?",action:'follow_player'});
  const response=await chat.onPlayerSay("How's your day?");
  assert.match(calls.at(-1).system,/Already received 1 × tea/);
  assert.doesNotMatch(response.text,/still on for/i);
  assert.equal(n.override.wait.seat,2);
  const plans=[{state:'met'},{state:'agreed'}];
  ctx.phones={plans:{openFor:()=>plans.filter(r=>!r.result),describe:r=>r.state,finish:(r,result)=>r.result=result}};
  await chat.onPlayerSay('The tea was nice and I have to go.');
  assert.equal(plans[0].result,'met');
  assert.equal(plans[1].result,undefined);
  assert.equal(n.override,null);
  chat.close();
  assert.equal(recallChat(ctx,n).recent,false);
  ctx.time.worldSeconds+=86400;
  const reunion=mind.talk(n);
  assert.match(ctx.ui.opts.greeting,/again/);
  answers.push({say:"I'm not sure. Did we meet somewhere?",action:'follow_player'});
  assert.match((await reunion.onPlayerSay('What did we get up to yesterday?')).text,/Kettle & Crumb.*tea/);
  answers.push({say:"Yesterday? I gave you a takeaway tea at Kettle & Crumb."});
  assert.match((await reunion.onPlayerSay('Who gave who the tea yesterday?')).text,/You brought me the tea/);
  assert.match(calls.at(-1).system,/player brought YOU the tea/);
  assert.equal(n.override,null);
  reunion.close();
});

test('an errand is a pause, an explicit invitation lets the companion leave again',()=>{
  const {n,ctx,deliver}=village();
  deliver(request,yes);
  n.inside=true;n.at='cafe';
  const words="Wait here, I have to go to the till. I'll be right back.";
  const wait=offlineOuting(ctx,n,words);
  deliver(words,wait.say,wait);
  assert.ok(n.override.wait);
  deliver("Let's head to the park for a walk.","Yes, lead the way.");
  assert.equal(n.override.place,'park');
  assert.equal(n.override.wait,undefined);
});

test('table requests work in natural phrasing and a failed handover is never remembered as a drink',async()=>{
  const {n,ctx,deliver,mind,answers,calls}=village();
  deliver(request,yes);
  n.inside=true;n.at='cafe';n.settled=true;n.pocket=[];
  ctx.world.playerIndoors='cafe';
  ctx.player={position:{...n.position}};
  ctx.player.inventory=createInventory(ctx,ctx.player);
  ctx.npcs={list:[n]};
  for(const line of ['Would you mind nabbing us a table while I nip up to the till?',
    'Could you grab us a table?', 'Would you mind finding a seat?']){
    assert.ok(offlineOuting(ctx,n,line).wait,line);
  }
  for(const line of ['Did you grab a table earlier?', 'Should I take a seat?', 'Don’t grab us a table.']){
    assert.equal(offlineOuting(ctx,n,line)?.wait,undefined,line);
  }
  const chat=mind.talk(n);
  assert.match((await chat.onPlayerSay("Here's the tea.")).text,/haven’t got/);
  assert.match((await chat.onPlayerSay("Did I give you your tea?")).text,/haven't had/);
  answers.push({say:"It's lovely, but I'm not complaining. Don't let yours go cold.",remember:"A lovely cup of tea."});
  assert.match((await chat.onPlayerSay("Is your tea all right?")).text,/haven't had/);
  assert.match(calls.at(-1).system,/received NOTHING/);
  await chat.onPlayerSay("I'd better get going.");
  chat.close();
  assert.equal(n.conversation.ended,true);
  assert.equal(n.conversation.visit.received,null);
  assert.equal(n.override,null);
  ctx.time.worldSeconds+=86400;
  answers.push({say:'Yesterday we had a cuppa together.',action:'follow_player'});
  const reunion=mind.talk(n);
  assert.match((await reunion.onPlayerSay('What did we do yesterday?')).text,/didn’t get a drink/);
  assert.equal(n.override,null);
  reunion.close();
});

test('an aside about the player is not a refusal, and recalling a plan leaves the seat alone',()=>{
  const {n,deliver}=village();
  deliver(request,"Oh, go on then, you can't have a conversation without a cuppa.");
  assert.equal(n.override.place,'cafe');
  const follow=n.override;
  deliver('What did we agree to do together?', 'Tea at the café.', {action:'follow_player'});
  assert.equal(n.override,follow);
  const other=village();
  other.deliver(request,"I'd love to, but I can't go today.",{action:'follow_player'});
  assert.equal(other.n.override,undefined);
});

test('only an accepted immediate invitation starts a walk',()=>{
  const {ctx,n,deliver}=village();
  assert.equal(offlineOuting(ctx,n,'Shall we talk about your work?'),undefined);
  deliver('What shall we do?','Fancy a walk to the pier?');
  assert.equal(n.override,undefined);
  deliver('Yeah, sounds good!','Lead the way.');
  assert.equal(n.override.place,'pier');
  assert.equal(n.override.activity,'walk');
  assert.equal(recallChat(ctx,n).recent,true);
  ctx.time.worldSeconds+=86400;
  assert.equal(recallChat(ctx,n).outing,null);
  assert.equal(recallChat(ctx,n).recent,false);
});

test('an accepted invitation cannot promise to spend the companion’s money',async()=>{
  const {n,open,scenes,answers}=village();
  open();
  answers.push({text:"Oh, go on then. I'll buy you a cuppa, mind.",action:'follow_player'});
  const answer=await scenes.say('Fancy popping inside Kettle & Crumb for a cuppa with me now?');
  assert.doesNotMatch(answer.text,/buy you/);
  assert.equal(n.override.place,'cafe');
  scenes.close();
});

test('inside means the actual café doorway even when the model names the next quest venue',async()=>{
  for(const story of [true,false]){
    const {n,mind,calls,answers,open,scenes}=village();
    const wrong="Yes, come on, The Stopped Clock's three doors down and they do a proper pot.";
    answers.push({text:wrong,say:wrong,action:'follow_player',outing:{place:'pub',activity:'pint'}});
    const question="I'm sorry I'm late for the tea, Nell. Lets go inside and grab the tea shall we?";
    const chat=story?open():mind.talk(n);
    const result=story?await scenes.say(question):await chat.onPlayerSay(question);
    assert.match(calls[0].system,/You are outside.*Closest public door is Kettle & Crumb.*inside Kettle & Crumb/);
    assert.doesNotMatch(result.text,/Stopped Clock/);
    assert.equal(n.override.place,'cafe');
    assert.equal(n.override.activity,'tea');
    if(story)scenes.close();else chat.close();
  }
});
