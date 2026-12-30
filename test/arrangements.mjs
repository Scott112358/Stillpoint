import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import * as layout from '../src/core/layout.js';
import {closeChat,directReply,exchange,offlineOuting,groundReply,recallChat} from '../src/npc/conversation.js';
import {talk} from '../src/npc/dialogue.js';
import {meetingHistory} from '../src/npc/arrangements.js';
import {offlineArrange,settle,remoteReply,planPrompt} from '../src/npc/promises-talk.js';
import {SceneRunner} from '../src/story/scenes.js';
import {Arc} from '../src/story/arc.js';
import {Plans} from '../src/phones/plans.js';
import {recordGift} from '../src/npc/visit.js';
import {saveFollow,loadFollow} from '../src/npc/follow.js';
import {PhoneChat} from '../src/phones/chat.js';
import {People} from '../src/phones/people.js';
import {CLOSED} from '../src/npc/schedule.js';
import {Network} from '../src/phones/core.js';

const hour=3600;
function town(story=false){
  const n={id:story?'nell':'sam',name:story?'Nell Ashby':'Sam Hart',first:story?'Nell':'Sam',
    role:story?'story':'townsfolk',age:27,relationshipWithPlayer:38,metPlayer:1,
    position:{...layout.place('cafe').entrance},traits:['kind'],persona:{traits:['kind']},
    plan:story?null:[{s:0,e:16,kind:'work'},{s:16,e:24,kind:'home'}],
    setOverride(task){this.override=task;}};
  const ctx={layout,bus:new EventEmitter(),world:{weather:'clear'},brain:{online:false},
    time:{day:1,worldSeconds:12*hour,hour:12,worldDt:1,clockString:()=>'12:00'},
    ui:{openDialogue(o){this.dlg=o},closeDialogue(){this.dlg.onClose()}},player:{position:{...n.position}},
    npcs:{list:[n],get:id=>id===n.id?n:null,setOverride:(_,task)=>n.setOverride(task)}};
  const mind=ctx.npcMind={ctx,sys:{ctx,list:[n],placeName:id=>id,social:{remember(){}},resumeConversationRoute(){}},
    online:()=>false,offlineSmallTalk:()=>({say:'Sorry?'})};
  const P=new People(ctx),lines=[],net={text:(id,to,line)=>lines.push(line)},log=()=>{};
  const plans=new Plans(ctx,P,net,log);
  ctx.phones={plans};
  function say(line){
    const out=offlineArrange(mind,n,line,'face');
    if(out)settle(mind,n,line,out,'face');
    return out?.say;
  }
  return {ctx,n,mind,plans,say,P,net,log,lines};
}

test('a speaker can ask about a meeting, decline a change, or change the time without duplicating it',()=>{
  const {n,plans,say}=town();
  say('Can we meet at the pier at 6pm?');
  const old=plans.openFor(n.id)[0];
  assert.equal(old.at,18*hour);
  assert.match(say('Where are we meeting?'),/pier/i);
  assert.match(say('What time did we agree to meet?'),/18:00/);
  say('Please do not cancel our plans.');
  assert.deepEqual(plans.openFor(n.id),[old]);
  say('Could we make it 2pm instead?');
  assert.equal(n._arr.offer.at,16.5*hour);
  say('No thanks, keep the original time.');
  assert.equal(n._arr,null);
  assert.deepEqual(plans.openFor(n.id),[old]);
  say('Could we make it 7pm instead?');
  const updated=plans.openFor(n.id);
  assert.equal(updated.length,1);
  assert.equal(updated[0].at,19*hour);
  assert.equal(updated[0].place.id,'pier');
  say('Cancel our plans please.');
  assert.equal(plans.openFor(n.id).length,0);
});

test('agreement is checked against current commitments again, including a counteroffer',()=>{
  const {n,plans,say}=town();
  say('Can we meet in the park at 2pm?');
  assert.equal(n._arr.offer.at,16.5*hour);
  n.plan[0].e=n.plan[1].s=18;
  assert.match(say('OK'),/shift|work/);
  assert.equal(plans.openFor(n.id).length,0);
  assert.equal(n._arr.offer.at,18.5*hour);
  say('Yes');
  assert.equal(plans.openFor(n.id)[0].at,18.5*hour);
});

test('an action label alone cannot take an uninvited resident away',()=>{
  const {ctx,n}=town(true);
  for(const text of ['How was your day?','I thought you would come with me yesterday.',
    'If we had more time we could walk together.',"Please don't come with me.",'Can you follow me at 6pm?']){
    exchange(ctx,n,text,{say:'Sure.',action:'follow_player'},task=>n.setOverride(task));
    assert.notEqual(n.override?.type,'follow',text);
  }
  const invitation='Come with me to the park';
  const out=offlineOuting(ctx,n,invitation);
  exchange(ctx,n,invitation,out,task=>n.setOverride(task));
  assert.equal(n.override.type,'follow');
});

test('a clear spoken revision to a story appointment survives a missing plan field',async()=>{
  const {ctx,n,plans,say}=town(true);
  say('Can we meet at the pier at 6pm?');
  const story={ctx,flags:{},bus:ctx.bus,uiReal:true,log(){},carry:{},nell:{handle:n,isReal:true,position:n.position}};
  const scenes=new SceneRunner(story);
  scenes.open({id:'nell_cafe',actor:story.nell,script:{opening:'Hello',beats:[{text:'Nice weather.'}]},minExchanges:3});
  let text="Seven works too, and it gives me a bit more time to finish my cup of tea. I'll head off at about quarter past six, so I'll see you at Merrowby Pier at seven.";
  ctx.brain={online:true,ask:async()=>({text})};
  assert.equal((await scenes.say('Could we make it 7pm instead?')).text,text);
  assert.deepEqual(plans.openFor(n.id).map(r=>[r.at,r.place.id]),[[19*hour,'pier']]);
  text="I'm busy, but I'll see you at the pier as planned.";
  await scenes.say('Could we make it 8pm instead?');
  assert.deepEqual(plans.openFor(n.id).map(r=>r.at),[19*hour]);
});

test('the proposed hour takes priority over the reason for changing it, even without a plan field',()=>{
  const {ctx,n,plans,say,mind}=town(true);
  ctx.time.worldSeconds=7*hour+58*60;ctx.time.hour=ctx.time.worldSeconds/hour;
  say('Want to meet me at the pier at 6pm today to see my sketch?');
  const request="Sorry, I forgot I'm seeing my nan at six. Could we do 7 instead?";
  assert.equal(plans.openFor(n.id)[0].at,18*hour);
  assert.match(planPrompt(mind,n,request,'face'),/THEY ARE ASKING YOU: .*Pier .*\(19:00\)/);
  for(const response of ["I'm busy at seven, sorry.",'Seven works for me tomorrow.',
    "Seven works for me usually, but I can't tonight.",'Seven at the park works for me.',
    'Seven works for me at the park.','Seven works for me, but only if I can get away.',
    'Seven works for me. Merrowby Pier at 20:00 today.', 'Seven works for you?']){
    settle(mind,n,request,{ai:true,say:response},'face');
    assert.deepEqual(plans.openFor(n.id).map(r=>r.at),[18*hour],response);
  }
  const response="Oh, no bother, your nan comes first. Seven works for me, I'm free then. So Merrowby Pier at 19:00 today, and I'll bring my sketchbook so you can see what I've been up to.";
  assert.equal(settle(mind,n,request,{ai:true,say:response},'face'),null);
  assert.deepEqual(plans.openFor(n.id).map(r=>[r.at,r.place.id]),[[19*hour,'pier']]);
  assert.match(say('Remind me, when and where are we meeting?'),/Pier at 19:00 today/);
});

test('an unrelated reminder and leaving at 18:20 do not contradict accepting 19:00',()=>{
  for(const response of [
    "Oh, of course, don't skip your nan. Seven at the pier works for me. I'm free then, so I'll set off around twenty past six.",
    "Seven at the pier works for me. I'll set off at 18:20.",
  ]){
    const {n,plans,say,mind}=town(true);
    say('Can we meet at the pier at 6pm?');
    const request="Sorry, I forgot I'm seeing my nan at six. Could we do 7 instead?";
    assert.equal(settle(mind,n,request,{ai:true,say:response},'face'),null);
    assert.deepEqual(plans.openFor(n.id).map(r=>[r.at,r.place.id]),[[19*hour,'pier']]);
  }
});

test('a short correction keeps the agreed day and venue unless the question changes them',()=>{
  const {n,plans,say}=town(true);
  say('Can we meet at the pier at 6pm tomorrow?');
  say('I need to be at the park at six, can we do seven instead?');
  assert.deepEqual(plans.openFor(n.id).map(r=>[r.at,r.place.id]),[[43*hour,'pier']]);
  say('Could we do 8am or 9am instead?');
  assert.deepEqual(plans.openFor(n.id).map(r=>[r.at,r.place.id]),[[43*hour,'pier']]);
});

test('a personal aside with an acceptance does not turn a real invitation into an errand',()=>{
  const {ctx,n,plans,mind}=town();
  ctx.commitments={active:()=>null};
  const when={do:'meet',place:'park',time:'18:30',day:'today'};
  const invite='Could we meet at Mill Pond Park at 2pm today?';
  settle(mind,n,invite,{ai:true,say:"Two o'clock? I'm on shift then, so I can't do that one, sorry. Could you do half six tonight instead? I'll be at Mill Pond Park then.",offer:when},'face');
  assert.equal(n._arr.offer.at,18.5*hour);
  const accept='Yes, that works for me.';
  const response="Brilliant, half six at Mill Pond Park then. I'll bring the banana, you're not getting the last of it, though.";
  const out={say:response,plan:when,ai:true};
  assert.equal(groundReply(ctx,n,accept,out),response);
  assert.equal(settle(mind,n,accept,out,'face'),null);
  assert.deepEqual(plans.openFor(n.id).map(r=>[r.at,r.place.id]),[[18.5*hour,'park']]);
  assert.equal(n._arr,null);
  const change={say:'Yes, see you at two!',remember:'See them at two.',plan:{...when,time:'14:00'},ai:true};
  const reply=settle(mind,n,'Could we make it 2pm instead?',change,'face');
  assert.match(reply,/shift|work/);
  assert.doesNotMatch(reply,/see you at two/i);
  assert.equal(change.remember,null);
  assert.deepEqual(plans.openFor(n.id).map(r=>r.at),[18.5*hour]);
});

test('story dialogue books the same real plan as ordinary talk and releases the script for the walk',async()=>{
  const {ctx,n,plans,P}=town(true);
  const story={ctx,flags:{},bus:ctx.bus,uiReal:true,log(){},carry:{},
    nell:{handle:n,isReal:true,position:n.position,walkTo(){assert.fail('interrupted a meeting')}}};
  const scenes=new SceneRunner(story);
  scenes.open({id:'nell_cafe',actor:story.nell,script:{opening:'Hello',beats:[{text:'Nice weather.'}]},minExchanges:3});
  await scenes.say('Can we meet at the pier at 6pm?');
  const agreed=plans.openFor(n.id)[0];
  assert.equal(agreed.place.id,'pier');
  assert.equal(agreed.at,18*hour);
  assert.match((await scenes.say('What time did we agree to meet?')).text,/18:00/);
  scenes.close();
  assert.equal(P.has('nell'),true);
  plans.depart(agreed,n);
  Arc.prototype.placeNell.call({story,ctx});
  assert.equal(n.override.plan,agreed.id);
});

test('an ended call cannot create a meeting when an answer arrives late',async()=>{
  const {ctx,n,mind,plans}=town();
  let resolve,active=true;
  Object.assign(mind,{online:()=>true,worldState:()=>'',ask:()=>new Promise(done=>resolve=done)});
  const call=remoteReply(mind,n,[{role:'user',content:'Can we meet at the pier at 6pm?'}],'call',{current:()=>active});
  active=false;
  resolve({json:{say:'Yes.',rel:5,plan:{do:'meet',place:'pier',time:'18:00'}}});
  await call;
  assert.equal(plans.recs.length,0);
  assert.equal(n.relationshipWithPlayer,38);
});

test('saving during typing delivers the existing reply once without asking for the action twice',async()=>{
  const {ctx,n,mind,P,net,log,lines}=town();
  const me={threads:new Map([[n.id,{msgs:[{who:'me',text:'Could you bring me a sandwich?'}]}]])};
  const chat=new PhoneChat(ctx,P,net,me,log);
  let acted=0;
  P.show=()=>{};
  mind.remote=()=>({say:'I have one spare, here.',count:++acted});
  chat.restore([{id:n.id,readIn:30}]);
  ctx.time.worldSeconds+=31;chat.update();await Promise.resolve();
  assert.equal(acted,1);
  const saved=JSON.parse(JSON.stringify(chat.pending()));
  chat.reset();chat.restore(saved);
  for(let i=0;i<3;i++){ctx.time.worldSeconds+=300;chat.update();await Promise.resolve();}
  assert.equal(acted,1);
  assert.deepEqual(lines,['I have one spare, here.']);
});

function atPub(){
  const setup=town(true),{n,ctx,plans,say}=setup;
  const routine=ctx.npcMind.sys.routine={spotUse:new Map(),releaseSpot(n){this.spotUse.get(n.spot?.place)?.delete(n.spot?.i);n.spot=null;}};
  ctx.npcs.setOverride=(id,o)=>{
    routine.releaseSpot(n);n.override=o;
    if(o?.at)Object.assign(n.position,o.at);
    n.animMode=o?.type==='sit'?'sit':'idle';
  };
  ctx.world.interiors={pub:{spots:[
    {x:0,z:1,kind:'seat',rotY:0,table:true},
    {x:0,z:2.6,kind:'seat',rotY:Math.PI,table:true},
    {x:0,z:0,kind:'counter',tag:'staff'},
    {x:0,z:4,kind:'stand'},
  ]}};
  say('Can we meet at the pub at 6pm?');
  const r=plans.recs[0];ctx.time.worldSeconds=r.at;ctx.time.hour=18;
  plans.depart(r,n);
  ctx.player.position={x:0,z:0};
  return {...setup,r,routine};
}

test('a table meeting cannot happen across a closed window or while the resident is walking in',()=>{
  const {ctx,n,r,plans,routine}=atPub();
  plans.arrive(r,n);
  assert.equal(r.state,'waiting');assert.equal(r.entering,true);
  assert.equal(routine.spotUse.get('pub').size,1);
  r._ov.done=true;plans.step(r);
  assert.equal(r.state,'waiting');assert.equal(n.animMode,'sit');
  ctx.world.playerIndoors='pub';plans.step(r);
  assert.equal(r.state,'met');
  r.received={item:'sandwich',qty:1,at:ctx.time.worldSeconds};
  const score=n.relationshipWithPlayer;
  const saved=JSON.parse(JSON.stringify(plans.serialize()));
  plans.load(saved);
  const restored=plans.recs[0];
  assert.equal(restored.state,'met');
  assert.equal(restored.received.item,'sandwich');
  assert.equal(restored.seat.i,r.seat.i);
  assert.equal(plans.stats.met,1);assert.equal(score,n.relationshipWithPlayer);
  plans.finish(restored,'met');
  assert.equal(routine.spotUse.get('pub').size,0);assert.equal(n.override,null);
});

for(const full of [false,true])test('a '+(full?'standing':'seated')+' meeting can turn into an agreed walk without losing the gift or spot',()=>{
  const {ctx,n,r,plans,routine}=atPub();
  if(full)for(const i of [0,1])ctx.npcs.list.push({spot:{i,place:'pub'},position:ctx.world.interiors.pub.spots[i]});
  const ask='Come with me to the park',yes={say:'Yes. Lead the way.',action:'follow_player'};
  const agree=()=>exchange(ctx,n,ask,yes,o=>n.setOverride(o));
  plans.arrive(r,n);r._ov.done=true;plans.step(r);
  assert(!agree(),'not while waiting');
  ctx.world.playerIndoors='pub';plans.step(r);
  recordGift(ctx,n,'sandwich',1);
  plans.load(JSON.parse(JSON.stringify(plans.serialize())));
  const current=plans.recs[0],held=n.override;
  assert.equal(current.state,'met');assert.equal(held.type,full?'idle':'sit');
  n.override={...held};
  assert(!agree(),'a stale task with the same identifier must not count');
  n.override=held;
  assert(!exchange(ctx,n,ask,{...yes,say:"Sorry, I'm busy."},()=>assert.fail()));
  n.plan=[{kind:'work',s:18,e:20}];assert(!agree());
  assert.equal(current.state,'met');assert.equal(routine.spotUse.get('pub').size,1);
  n.plan=[{kind:'home',s:18,e:19},{kind:'work',s:19,e:21}];
  assert.match(offlineOuting(ctx,n,ask).say,/Lead the way/);
  assert(agree());assert.equal(n.override.until,19*hour);
  assert.equal(plans.recs.length,0);assert.equal(current.result,'met');
  assert.equal(routine.spotUse.get('pub').size,0);
  const data=JSON.parse(JSON.stringify({follow:saveFollow(n),conversation:n.conversation,plans:plans.serialize()}));
  n.conversation=data.conversation;n.override=null;
  plans.load(data.plans);
  loadFollow({ctx,routine:{leave(){}},setOverride:(_,o)=>n.setOverride(o)},n,data.follow);
  assert.equal(n.override.type,'follow');assert.equal(plans.stats.met,1);
  assert.equal(recallChat(ctx,n).outing.received.item,'sandwich');assert.equal(plans.recs.length,0);
});

test('a full pub offers a standing spot and closure releases it without blaming the player',()=>{
  const {ctx,n,r,plans,routine}=atPub();
  for(const i of [0,1])ctx.npcs.list.push({spot:{i,place:'pub'},position:ctx.world.interiors.pub.spots[i]});
  plans.arrive(r,n);
  assert.equal(r.seat.kind,'stand');
  CLOSED.add('pub');
  try{plans.step(r)}finally{CLOSED.delete('pub')}
  assert.equal(r.result,'cancelled');assert.equal(n.override,null);
  assert.equal(routine.spotUse.get('pub').size,0);
  assert.equal(plans.stats.stoodUp,0);
});

test('someone who does not show up forfeits the meeting and cannot keep their companion waiting forever',()=>{
  const {ctx,n,r,plans,routine}=atPub();
  plans.arrive(r,n);r._ov.done=true;plans.step(r);
  ctx.time.worldSeconds=r.at+r.patience+1;
  plans.step(r);
  assert.equal(r.result,'stoodup');assert.equal(n.override,null);
  assert.equal(plans.stats.stoodUp,1);assert.equal(routine.spotUse.get('pub').size,0);
});

test('an unavailable driver and a sleeping resident do not answer a social call',async()=>{
  const {ctx,n,P,log}=town(true);
  const network=new Network(ctx,P,log);
  n.driving=true;
  assert.equal((await network.call('player',n.id)).answered,false);
  n.driving=false;
  ctx.time.hour=2;
  assert.equal((await network.call('player',n.id)).answered,false);
});

test('a new shift delays departure and extra work can cancel it without blaming the player',()=>{
  const {ctx,n,say,plans}=town();
  say('Meet me at the pier at 6pm');
  const r=plans.recs[0];
  ctx.time.worldSeconds=r.leaveAt+10;
  ctx.time.hour=ctx.time.worldSeconds/hour;
  n.plan[0].e=n.plan[1].s=17.99;
  plans.step(r);
  assert.equal(r.state,'agreed');
  assert.equal(n.override,undefined);
  n.plan[0].e=n.plan[1].s=20;
  plans.step(r);
  assert.equal(r.result,'cancelled');assert.equal(plans.stats.stoodUp,0);
});

test('a warning gives actual extra time and avoids a second penalty when they arrive',()=>{
  const {ctx,n,r,plans}=atPub();
  plans.arrive(r,n);r._ov.done=true;plans.step(r);
  const patience=r.patience;
  plans.life.runningLate(r,n);
  assert.equal(r.patience,patience+15*60);
  ctx.time.worldSeconds=r.at+patience+20;
  plans.step(r);assert.equal(r.state,'waiting');
  ctx.world.playerIndoors='pub';plans.step(r);
  assert.equal(r.state,'met');assert.equal(plans.stats.stoodUp,0);
});

test('the resident can propose another place, but repeating a booking needs no further agreement',()=>{
  const {n,mind,plans,say}=town();
  say('Can we meet at the pier at 6pm?');
  const plan=plans.openFor(n.id)[0];
  const keep={ai:true,say:"I can't do two o'clock, I'm on shift. Six at the pier is still on.",
    offer:{do:'meet',place:'pier',time:'18:00'}};
  assert.equal(settle(mind,n,'Could we make it 2pm instead?',keep,'face'),null);
  assert.equal(keep.offer,null);
  assert.equal(n._arr,null);
  const propose={ai:true,say:'Meet at the park instead?',plan:{do:'meet',place:'park',time:'19:00'}};
  assert.match(settle(mind,n,'Could we make it 7pm instead?',propose,'face'),/park.*19:00/i);
  assert.deepEqual(plans.openFor(n.id),[plan]);
  assert.equal(n._arr.offer.place.id,'park');
  say('Yes, that works for me.');
  assert.deepEqual(plans.openFor(n.id).map(r=>[r.at,r.place.id]),[[19*hour,'park']]);
});

test('a pub invitation is not a booking, but a specific follow-up can become one',()=>{
  for(const request of ['Does 7 work?', 'See you there at 7','Can we do 19:00?']){
    const {ctx,n,plans,say}=town(true);
    say(request);
    assert.equal(plans.openFor(n.id).length,0);
    ctx.story={quests:[{id:'nell_pub',state:'active'}]};
    assert.match(say('Where is The Stopped Clock?'),/west of Mill Pond Park/i);
    assert.match(say('When can I meet you at the pub?'),/six.*exact time/i);
    say("I can't see you there at 7");
    assert.equal(plans.openFor(n.id).length,0);
    const answer=say(request);
    const records=plans.openFor(n.id);
    assert.equal(records.length,1,answer);
    assert.equal(records[0].place.id,'pub');
    assert.equal(records[0].at,19*hour);
    assert.match(say('When can I meet you at the pub?'),/19:00/);
    say('Does 8 work?');
    assert.equal(plans.openFor(n.id)[0].at,19*hour);
  }
});

test('Nell does not displace an existing plan with an ambiguous pub time',()=>{
  const {ctx,n,plans,say}=town(true);
  say('Can we meet at the pier at 6pm?');
  ctx.story={quests:[{id:'nell_pub',state:'active'}]};
  say('Does 7 work?');
  assert.match(say('Where are we meeting?'),/pier.*18:00/i);
  assert.equal(plans.openFor(n.id).length,1);
});

test('calling off a pub meeting also defers the story invitation across a reload until a new booking',()=>{
  const {ctx,n,plans,say}=town(true);
  ctx.story={quests:[{id:'nell_pub',state:'active'}]};
  say('Does 7 work?');
  say('Cancel our plans please.');
  assert.equal(plans.past.at(-1).result,'playerCancelled');
  plans.load(JSON.parse(JSON.stringify(plans.serialize())));
  assert.match(say('When can I meet you at the pub?'),/called tonight off/i);
  say('Does 8 work?');
  assert.equal(plans.openFor(n.id).length,0);
  say('Could we meet at the pub at 8pm?');
  assert.match(say('Where are we meeting?'),/20:00/);
});

test('a clear agreement to call off our meeting takes effect once across channels',()=>{
  for(const channel of ['text','call','face']){
    const {n,mind,plans,say}=town();
    say('Can we meet at the pier at 6pm?');
    const first=plans.openFor(n.id)[0];
    assert.match(say("Please don't call off our meeting."),/18:00/);
    assert.deepEqual(plans.openFor(n.id),[first]);
    settle(mind,n,'Shall we call off our meeting?',{ai:true,say:'Yes, let’s call it off.',plan:{do:'cancel'}},channel);
    assert.equal(first.result,'playerCancelled');
    assert.equal(plans.stats.playerCancelled,1);
    assert.equal(plans.openFor(n.id).length,0);
    assert.equal(n._arr,null);
  }
});

test('a resident asking why without agreeing cannot silently cancel a proposed change',()=>{
  const {n,mind,plans,say}=town();
  say('Can we meet at the pier at 6pm?');
  const [first]=plans.openFor(n.id);
  const out={ai:true,say:"Call it off? Why, what's happened?",plan:{do:'cancel'},remember:'We cancelled.'};
  settle(mind,n,'Shall we call off our meeting?',out,'face');
  assert.deepEqual(plans.openFor(n.id),[first]);
  assert.equal(out.plan,null);
  assert.equal(out.remember,null);
  settle(mind,n,'Please call off our meeting.',{ai:true,say:'Alright, no worries.'},'text');
  assert.equal(first.result,'playerCancelled');
});

test('an old agreement does not become a new journal entry on closing after a cancellation',async()=>{
  const {n,mind,plans,ctx}=town();
  n.look={top:'#ccc'};n.nav={};
  const notes=[];
  Object.assign(mind.sys,{rnd:()=>.5,say(){},social:{endChat(){},remember:(_,text)=>notes.push(text)}});
  const answers=[{say:'Yes, see you there.',plan:{do:'meet',place:'park',time:'19:00'},remember:'We agreed to meet at seven.'},
    {say:"Fair enough, it's off then. Just don't forget my book.",plan:{do:'cancel'}}];
  mind.enrich=()=>{};
  mind.reply=async(n,line)=>{
    const out={ai:true,...answers.shift()};
    n.transcript.push({role:'user',content:line});
    out.say=settle(mind,n,line,out,'face')||out.say;
    return out;
  };
  const chat=talk(mind,n,{greeting:'Hello'});
  await chat.onPlayerSay('Could we meet in the park at 7pm?');
  const cancelled=await chat.onPlayerSay('Please call off our meeting.');
  assert.match(cancelled.text,/book/);
  chat.close();
  assert.equal(plans.past[0].result,'playerCancelled');
  assert.doesNotMatch(notes.join(' '),/We agreed/);
  assert.match(meetingHistory(ctx,n),/19:00, they called it off/);
  assert.equal(n.conversation.turns.length,2);
});

test('questions about old meetings or cancelled orders leave the current booking alone',()=>{
  const {ctx,n,mind,say,plans}=town();
  say('Can we meet at the pier at 6pm?');
  const [first]=plans.openFor(n.id);
  for(const line of ['Both orders. Which did we cancel and which did you serve?', 'Where did we actually meet earlier?']){
    assert.equal(directReply(ctx,n,line),undefined);
    assert.equal(say(line),undefined);
    const out={ai:true,say:'Did we?',plan:{do:'cancel'}};
    settle(mind,n,line,out,'face');
    assert.equal(out.plan,null);
    assert.equal(n._arr,null);
    assert.deepEqual(plans.openFor(n.id),[first]);
  }
});

test('the latest booking supersedes a cancellation, including hidden offers and conflicting arrival times',async()=>{
  const {ctx,n,mind,say,plans}=town();
  say('Can we meet in the park at 7pm?');
  say('Cancel our plans.');
  const offer=settle(mind,n,'Did that change?',{ai:true,say:'Fancy trying another day?',
    offer:{do:'meet',place:'park',time:'19:00',day:'tomorrow'}},'face');
  assert.match(offer,/19:00 tomorrow/);
  assert.equal(plans.openFor(n.id).length,0);
  const next={ai:true,say:"Eight tonight? I'll be there about quarter past seven.",remember:'Arrive at quarter past seven.',
    plan:{do:'meet',place:'park',time:'20:00'}};
  const fixed=settle(mind,n,'Could we meet in Mill Pond Park at 8pm?',next,'face');
  assert.match(fixed,/20:00 today/);
  assert.equal(next.remember,null);
  assert.equal(n._arr,null);
  const text='What did we decide about the park? I thought we called it off.';
  const reply=await remoteReply(mind,n,[{role:'user',content:text}],'text');
  assert.match(reply.say,/20:00 today/);
  assert.deepEqual(plans.openFor(n.id).map(r=>r.at),[20*hour]);
  assert.equal(plans.past[0].result,'playerCancelled');
  assert.equal(directReply(ctx,n,'What did we decide about the colour?'),undefined);
});

test('meeting up as planned or texting back supersedes an earlier break in conversation',()=>{
  const {ctx,n,say,plans}=town();
  const line='Can we meet at the pier at 6pm?';
  exchange(ctx,n,line,{say:say(line),arrangement:true},()=>{});
  closeChat(ctx,n,'player');
  ctx.time.worldSeconds+=2*hour;
  n.phoneExchange={at:ctx.time.worldSeconds,channel:'text',player:'See you there!',reply:'Yes.'};
  assert.doesNotMatch(recallChat(ctx,n).greeting,/disappeared/i);
  const [r]=plans.openFor(n.id);
  ctx.time.worldSeconds=r.at;
  r.state='met';
  const current=recallChat(ctx,n);
  assert.match(current.greeting,/good to see you/i);
  assert.doesNotMatch(current.prompt,/unfinished/i);
  const reminder='Please do not cancel our plans.';
  exchange(ctx,n,reminder,directReply(ctx,n,reminder),()=>{});
  assert.equal(r.state,'met');
  assert.equal(n.conversation.ended,false);
});

test('a nearby emergency defers just the appointment and leaves the venue open',()=>{
  const {ctx,n,say,plans,lines}=town(true);
  ctx.story={quests:[{id:'nell_pub',state:'active'}]};
  say('Does 7 work?');
  const r=plans.openFor(n.id)[0];
  const fire={placeId:'bakery',out:false,x:r.place.x+32,z:r.place.z};
  ctx.life={dispatch:{fx:{closed:id=>id==='bakery',fires:[fire]}}};
  ctx.time.worldSeconds=18.99*hour;ctx.time.hour=18.99;plans.step(r);
  assert.equal(r.result,'cancelled');assert.equal(r.cancelReason,'nearby');
  assert.match(lines.at(-1),/fire near The Stopped Clock/);
  assert.equal(CLOSED.has('pub'),false);
  assert.match(say('When can I meet you at the pub?'),/another evening/);
  const saved=JSON.parse(JSON.stringify(plans.serialize()));
  plans.load(saved);
  assert.match(say('When can I meet you at the pub?'),/another evening/);
  ctx.time.worldSeconds+=24*hour;
  assert.match(say('When can I meet you at the pub?'),/exact time/);
});

test('fire at the meeting place, a closed shop and an evacuee have separate explanations',()=>{
  const {ctx,n,say,plans}=town(true);
  say('Meet me at the pub at 7pm');
  const r=plans.openFor(n.id)[0];
  const fire={placeId:'pub',out:false,x:r.place.x,z:r.place.z};
  const fx={closed:()=>true,fires:[fire]};
  ctx.life={dispatch:{fx}};
  assert.equal(plans.life.cantGo(r,n),'fire');
  fire.out=true;assert.equal(plans.life.cantGo(r,n),'closed');
  fx.closed=()=>false;n.hazard={place:'cafe'};
  assert.equal(plans.life.cantGo(r,n),'emergency');
  n.hazard=null;fire.out=false;fire.placeId='bakery';fire.x+=65;
  assert.equal(plans.life.cantGo(r,n),null);
});
