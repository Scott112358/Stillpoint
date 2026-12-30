import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Knowledge } from '../src/minds/knowledge.js';
import { MindFile } from '../src/minds/store.js';
import { askAround, interview, spoken, stillCurrent, streetReport } from '../src/npc/interview.js';
import { options, willReport } from '../src/npc/disclosure.js';
import { watchCounters } from '../src/npc/shop-observations.js';
import { Social } from '../src/npc/social.js';
import { PhoneChat } from '../src/phones/chat.js';
import { remoteReply } from '../src/npc/promises-talk.js';
import { talk } from '../src/npc/dialogue.js';

function village(){
  const list=['Nia','Mark','Anne','Tom'].map((first,x)=>({
    first,name:first+' Jones',id:first,traits:[],age:40,persona:{},life:{},metPlayer:0,
    position:{x,y:0,z:0},nav:{},look:{},rel:new Map(),relationshipWithPlayer:0,
    needs:{social:.4},memory:[]
  }));
  const ctx={time:{worldSeconds:54000,day:1,hour:15,worldDt:1,clockString:()=> '15:00'},
    npcs:{get:id=>list.find(n=>n.id===id),list},bus:new EventEmitter(),
    ui:{openDialogue(o){this.dialogueNpc=o.npc;this.finish=o.onClose;},closeDialogue(){this.finish();}}};
  const files=new Map(list.map(n=>[n.id,new MindFile(n.id,n.name)]));
  const M={file:id=>files.get(id),relCount:()=>0,npc:ctx.npcs.get,closeness:()=>0,
    now:()=>({t:ctx.time.worldSeconds,day:1})};
  const k=new Knowledge(M).api;
  ctx.minds={knowledge:k};
  const lines=[];
  const sys={ctx,rnd:()=>.5,infoFor:()=>({placeName:'square'}),distToPlayer:()=>22,
    mind:{canAmbient:()=>false},say:(n,line)=>lines.push([n.id,line]),
    resumeConversationRoute(){},walker:{stop(){},fix:{clear:()=>true}}};
  const social=sys.social=new Social(sys);
  const [n,b,c,d]=list;
  const crime={event:'c1',kind:'crime',topic:'theft',mode:'seen',version:'identified',place:'park',
    text:'Tom Jones took something from Anne Jones in the park.',about:[d.id,c.id],confidence:.96};
  const ask=async(text,person=n)=>{
    const answer=await interview(ctx,person,text);
    assert.ok(answer&&stillCurrent(ctx,answer),text);
    spoken(ctx,answer);return answer.say;
  };
  return {ctx,k,n,b,c,d,crime,ask,sys,social,lines};
}

test('loyalty can motivate a denial without replacing the observation or revealing protected names',async()=>{
  const {k,n,b,c,d,crime,ctx,ask}=village();
  n.traits=['proud'];n.rel.set(d.id,{kind:'partner',aff:70});
  const a=k.record(n.id,crime);
  assert.equal(willReport(ctx,n,a),false);
  assert.equal(willReport(ctx,c,a),true);
  assert.equal(willReport(ctx,n,{...a,topic:'assault'}),true);
  assert.equal(willReport(ctx,n,{...a,mode:'heard'}),false);
  const deny=await ask('Did you see the theft?');
  assert.match(deny,/Nothing happened/);
  assert.equal(await ask('How do you know?'),deny);
  assert.equal(await ask('I saw it myself.'),deny,'unsupported claim cannot force confession');
  assert.equal(k.told(n.id).length,1);
  assert.equal(k.told(n.id)[0].lie,true);
  assert.equal(k.list(n.id)[0].text,crime.text);
  assert.doesNotMatch(JSON.stringify(k.list('player')),/Tom|Anne|loyal|friend|lie|partner/);
  assert.deepEqual(k.list(b.id),[]);
  k.record('player',crime);
  assert.equal(k.told(n.id)[0].challenged,false);
  assert.match(await ask('I saw it myself.'),/take that back.*Tom/);
  assert.ok(k.list('player').find(r=>r.version==='denied').corrected);
  assert.equal(n.relationshipWithPlayer,0);
  assert.deepEqual(k.told(n.id,b.id),[]);
});

test('private memory is neither hinted at nor exposed by a live answer, challenge or retraction',async()=>{
  const {k,n,crime,ctx,ask}=village();
  k.record(n.id,{...crime,version:'involved',private:true,text:'PRIVATE: I took the wallet.'});
  assert.match(await ask(askAround),/can’t tell/);
  const calls=[];
  ctx.brain={online:true,ask:async req=>{calls.push(req);return {json:{choice:'deny',say:'PRIVATE: I did it.'}};}};
  const line=await ask('What happened in the theft?');
  assert.match(line,/Nothing happened/);
  assert.equal(calls.length,1);
  assert.doesNotMatch(JSON.stringify(calls),/PRIVATE|wallet|Tom|Anne/);
  k.record('player',crime);
  assert.match(await ask('I was there.'),/take that back/);
  assert.ok(k.list('player').find(r=>r.version==='denied').corrected);
  assert.doesNotMatch(JSON.stringify(k.list('player').filter(a=>a.mode==='heard')),/wallet|PRIVATE|Tom|Anne/);
});

test('a correction reaches a former listener only after a fresh spoken line',async()=>{
  const {k,n,b,ctx}=village();
  const v={event:'street1',kind:'street',topic:'crack',mode:'seen',version:'present',text:'A pane was broken.'};
  k.record(n.id,v);
  const line=streetReport(ctx,n,b,false);
  assert.deepEqual(k.list(b.id),[]);
  spoken(ctx,line[2].report);
  assert.equal(k.list(b.id)[0].version,'present');
  k.record(n.id,{...v,version:'resolved',corrects:'present',text:'The pane was replaced.'});
  assert.equal(stillCurrent(ctx,line[2].report),false);
  const fix=streetReport(ctx,n,b,false);
  assert.match(fix[1],/correct what I said/);
  assert.equal(k.list(b.id)[0].corrected,false);
  spoken(ctx,fix[2].report);
  assert.equal(k.list(b.id).find(x=>x.version==='present').corrected,true);
  assert.equal(streetReport(ctx,n,b,false),undefined);
});

test('private refusal goes only to the speaker, no named hearsay, no assumptions about unrelated matters',async()=>{
  const {k,n,b,ctx,ask,crime}=village();
  k.record(n.id,crime);
  k.tell(n.id,b.id,k.list(n.id)[0],{quote:crime.text});
  const answer=await ask('What do you know about the theft?',b);
  assert.match(answer,/Nia Jones told me/);
  assert.doesNotMatch(answer,/Tom|Anne/);
  assert.deepEqual(k.list('player'),[]);
  assert.equal(k.told(b.id,'player')[0].withheld,true);
  assert.equal(interview(ctx,b,'Are you sure about our meeting?'),undefined);
  assert.equal(interview(ctx,n,'Can you hear me?'),undefined);
  assert.match(await ask('Did you see an assault?'),/can’t tell/);
});

test('a genuine street exchange reaches the person still there after the greeting',()=>{
  const {k,n,b,social,sys,lines}=village();
  k.record(n.id,{event:'street2',topic:'litter',version:'present',mode:'seen',text:'Rubbish by the park.'});
  social.startChat(n,b);social.updateChats(3);social.endChat(n);
  assert.deepEqual(k.list(b.id),[]);
  social.startChat(n,b);sys.walker.fix.clear=()=>false;
  social.updateChats(5);social.updateChats(8);social.endChat(n);
  assert.deepEqual(k.list(b.id),[]);
  sys.walker.fix.clear=()=>true;
  social.startChat(n,b);social.updateChats(5);social.updateChats(8);
  assert.equal(k.list(b.id)[0].quote,lines.at(-1)[1]);
  assert.equal(k.told(n.id,b.id).length,1);
});

test('a counter worker can discuss a real sale with no private basket, changing availability or frozen gossip',async()=>{
  const {k,ctx,n,b,ask}=village();
  Object.assign(n,{at:'shop',inside:true});
  ctx.econ={atCounter:()=>[n,b],shops:{shop:{title:'Corner Shop'}}};
  watchCounters(ctx);
  const e={placeId:'shop',item:'water',buyer:'player',price:1.5,qty:9};
  ctx.time.paused=true;ctx.bus.emit('econ:sale',e);
  assert.deepEqual(k.list(n.id),[]);
  ctx.time.paused=false;ctx.time.hold=true;
  ctx.bus.emit('econ:sale',e);ctx.bus.emit('econ:sale',e);
  assert.deepEqual(k.list(b.id),[]);
  assert.equal(k.list(n.id).length,1);
  const line=await ask('What did you see at the till?');
  assert.match(line,/I served you myself. We had water at 15:00/);
  const publicLine=streetReport(ctx,n,b,false);
  assert.match(publicLine[1],/I was on the till at Corner Shop/);
  assert.doesNotMatch(publicLine[1],/served you/);
  spoken(ctx,publicLine[2].report);
  assert.equal(k.list(b.id)[0].buyer,undefined);
  assert.equal(k.list(b.id)[0].role,undefined);
  assert.doesNotMatch(line,/9|player|1.5/);
  ctx.bus.emit('econ:soldOut',e);
  assert.ok(k.list(n.id).every(a=>!a.conflict));
});

test('closing a dialogue before a live decision discards both account and relationship effects',async()=>{
  const {ctx,k,n,sys}=village();
  k.record(n.id,{event:'e',topic:'shop',version:'available',mode:'seen',text:'There was milk.'});
  let answer;
  ctx.brain={online:true,ask:()=>new Promise(r=>{answer=r;})};
  const chat=talk({ctx,sys,enrich(){}},n,{greeting:'Hello'});
  const result=chat.onPlayerSay(askAround);
  chat.close();
  answer({json:{choice:'share'}});
  await result;
  assert.equal(n.relationshipWithPlayer,0);
  assert.deepEqual(k.told(n.id),[]);
  assert.deepEqual(k.list('player'),[]);
});

test('the speaker addresses a recognised player, using a name only after a safe introduction',async()=>{
  const {k,n,b,c,ctx,crime,ask}=village();
  const a=k.record(n.id,{...crime,about:['player',c.id],text:'The visitor took something from Anne Jones.'});
  n.metPlayer=5;
  assert.match(await ask('Did you see the theft?'),/You took something/);
  assert.match(options(ctx,n,b.id,a)[0].quote,/The visitor took/);
  n.conversation={turns:[{player:'My name is Niall.'}]};
  assert.match(options(ctx,n,b.id,a)[0].quote,/introduced themselves as Niall/);
  n.conversation.turns=[{player:'Call me <b>John</b>'}];
  assert.doesNotMatch(options(ctx,n,b.id,a)[0].quote,/John|<b>/);
});

test('a direct contradiction costs trust once, prompts a real challenge, and reaches the original teller',()=>{
  const {k,n,b,d,social,crime}=village();
  n.rel.set(d.id,{kind:'family',aff:72});
  n.rel.set(b.id,{aff:4,fam:.1});
  b.rel.set(n.id,{aff:4,fam:.1});
  n.traits=['proud'];
  k.record(n.id,crime);
  k.record(b.id,crime);
  function chat(x,y){
    social.startChat(x,y);
    const c=x.chat;
    social.updateChats(5);social.updateChats(8);social.endChat(x);
    return c.spoken.at(-1).text;
  }
  assert.match(chat(n,b),/Nothing happened/);
  assert.equal(b.rel.get(n.id).aff,1);
  assert.equal(k.told(n.id,b.id)[0].challenged,false);
  assert.match(chat(b,n),/Hang on.*saw it myself/);
  assert.equal(k.told(n.id,b.id)[0].challenged,true);
  assert.match(chat(n,b),/take that back/);
  assert.ok(k.list(b.id).find(x=>x.version==='denied').corrected);
  assert.equal(b.rel.get(n.id).aff,1);
});

function phone(ctx,n){
  const messages=[],threads=new Map([[n.id,{msgs:[]}]]);
  ctx.npcMind={remote:(...args)=>remoteReply({ctx},...args)};
  const people={npc:ctx.npcs.get,has:()=>true,atWork:()=>false,asleep:()=>false,show(){}};
  const chat=new PhoneChat(ctx,people,{text:(from,to,text,meta)=>messages.push({from,to,text,meta})},
    {thread:id=>threads.get(id),threads},()=>{});
  const tick=async()=>{ctx.time.worldSeconds+=400;chat.update();await new Promise(r=>setImmediate(r));};
  return {chat,messages,tick};
}

test('a queued text survives reload, reaches the player once and keeps the source across a call',async()=>{
  const {ctx,k,n,b}=village();
  const a=k.record(b.id,{event:'lamp',topic:'lamps',mode:'seen',version:'lit',text:'The lights were on.'});
  k.tell(b.id,n.id,a,{quote:'The lights were on.'});
  const {chat,messages,tick}=phone(ctx,n);
  chat.send(n.id,askAround);
  await tick();
  const jobs=structuredClone(chat.pending());
  assert.equal(jobs[0].statement.source,b.id);
  assert.deepEqual(k.list('player'),[]);
  chat.reset();chat.restore(jobs);
  await tick();await tick();
  assert.equal(messages.length,1);
  assert.equal(messages[0].meta.account,true);
  assert.match(messages[0].text,/Mark Jones told me/);
  assert.equal(k.told(n.id,'player')[0].channel,'text');
  assert.deepEqual(k.list('player')[0].chain,[n.id,b.id]);
  chat.startCall(n.id);chat.call.state='live';
  assert.match(await chat.sayOnCall('How do you know?'),/Mark Jones told me/);
  chat.hangUp();
  assert.equal(k.told(n.id,'player').length,1);
  assert.equal(n.relationshipWithPlayer,0);
});

test('a dropped call and a stale message do not transfer a superseded story',async()=>{
  const {ctx,k,n}=village();
  const event={event:'pane',kind:'street',topic:'crack',mode:'seen',version:'present',text:'A broken window.'};
  k.record(n.id,event);
  const {chat,messages,tick}=phone(ctx,n);
  chat.startCall(n.id);chat.call.state='live';
  const call=chat.sayOnCall(askAround);
  chat.hangUp();assert.equal(await call,null);
  chat.send(n.id,askAround);await tick();
  k.record(n.id,{...event,version:'resolved',corrects:'present',text:'The window was replaced.'});
  await tick();
  assert.doesNotMatch(messages[0].text,/broken/);
  assert.deepEqual(k.list('player'),[]);
  assert.deepEqual(k.told(n.id,'player'),[]);
  assert.equal(n.relationshipWithPlayer,0);
});
