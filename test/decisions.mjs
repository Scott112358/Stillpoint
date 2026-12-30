import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Mind } from '../src/npc/mind.js';
import { NpcDecide } from '../src/npc/decide.js';
import { Behave } from '../src/minds/behave.js';
import { Social } from '../src/npc/social.js';

const atHome=(s=0,e=24)=>({s,e,kind:'home',place:'flat'});
function scene(){
  const ctx={bus:new EventEmitter(),time:{hour:12,worldSeconds:43200,day:1,clockString:()=> '12:00'},
    life:{jev:{available:true,ask:async()=>({next:{choice:'park'},go:{noul:1}})}},brain:{online:true}};
  const n={id:'ava',name:'Ava Reed',first:'Ava',home:'flat',at:'flat',settled:true,inside:true,
    age:32,needs:{hunger:.9,social:.5,energy:.5,stress:.1,money:.4},traits:[],plan:[atHome()],persona:{},memory:[]};
  const s={id:'kit',first:'Kit',home:'house',at:'office',settled:true,inside:true,age:32,plan:[atHome()]};
  const sys={ctx,list:[n,s],placeName:id=>id,rnd:()=>0,social:{label:()=> 'friend',bond:()=>{M.bonds++}}};
  const M={sys,ctx,rnd:()=>0,npc:id=>sys.list.find(p=>p.id===id),stats:{visits:0},note(){},links:{recall:()=>[]},
    bonds:0,mems:[],add(id,m){this.mems.push({id,...m})},now:()=>({hour:ctx.time.hour,t:ctx.time.worldSeconds})};
  const b=new Behave(M);
  sys.mind=new Mind(sys);sys.decide=new NpcDecide(sys);
  const ask=()=>{b.pending.push({who:n.id,to:s.id,t:43100,c:.7,why:'Kit had a fall.'});b.runPending(false)};
  return {ctx,n,s,b,M,sys,ask};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('a late Jev reply or fallback cannot replan the newly loaded slot',async()=>{
  for(const answer of [{next:{choice:'park'}},null]){
    const {ctx,n,sys}=scene();
    ctx.life.jev.ask=async()=>answer;
    sys.decide.activities([n]);
    ctx.bus.emit('game:loaded');
    await settle();
    assert.deepEqual(n.plan,[atHome()]);assert.equal(n.lastNudge,undefined);
    assert.equal(sys.decide.stats.activityChanged,0);
  }
});
test('a slow LLM plan cannot overwrite a new appointment or a restored day',async()=>{
  for(const change of ['appointment','load']){
    const {ctx,n,sys}=scene();
    sys.mind.ask=async()=>({json:{change:true,kind:'leisure',place:'park',hours:2}});
    const result=sys.mind.nudgeAI(n);
    if(change==='appointment')n._promise={};else ctx.bus.emit('game:loaded');
    await result;assert.deepEqual(n.plan,[atHome()]);assert.equal(n.lastNudge,undefined);
  }
});
test('free-time changes fit around duties and respect the options actually offered',async()=>{
  for(const decision of ['jev','llm','local','visit']){
    const {sys,n,ask}=scene();
    const work={s:13,e:18,kind:'work',place:'office'};
    n.plan=[atHome(0,13),work,atHome(18)];
    sys.mind.ask=async()=>({json:{change:true,kind:'leisure',place:'park',hours:2}});
    if(decision==='jev')sys.decide.activities([n]);
    if(decision==='llm')await sys.mind.nudgeAI(n);
    if(decision==='local')sys.mind.nudgeOffline(n);
    if(decision==='visit')ask();
    await settle();
    assert.deepEqual(n.plan.find(b=>b.kind==='work'),{s:13,e:18,kind:'work',place:'office'},decision);
    assert.ok(n.plan.some(b=>b.nudged&&b.e<=13),decision);
  }
  const {ctx,n,sys}=scene();n.age=16;n.needs.hunger=.1;
  ctx.life.jev.ask=async()=>({next:{choice:'pub'}});
  sys.decide.activities([n]);await settle();
  assert.equal(sys.decide.stats.activityJev,0);
  assert.equal(n.plan.some(b=>b.place==='pub'),false);
});
test('a missed call records an attempt only for the visitor. A real visit rewards both once',async()=>{
  for(const present of [false,true]){
    const {n,s,b,M,ask,ctx}=scene();ask();await settle();
    assert.equal(n._visitFor,s.id);
    if(present)s.at=s.home;
    ctx.time.hour=12.3;ctx.time.worldSeconds+=1080;
    n.at=s.home;n.inside=false;n.settled=false;ctx.bus.emit('npc:arrived',{npc:n,place:s.home});b.runPending(false);
    assert.equal(M.bonds,0);
    n.inside=true;n.settled=true;b.runPending(false);
    assert.equal(M.bonds,present?1:0);assert.equal(M.mems.length,present?2:1);
    if(!present){assert.equal(M.mems[0].id,n.id);assert.doesNotMatch(M.mems[0].text,/glad|came round/i)}
    s.at=s.home;ctx.bus.emit('npc:arrived',{npc:n,place:s.home});b.runPending(false);
    assert.equal(M.bonds,present?1:0);
  }
});
test('news about someone in the same household waits for both to be home',()=>{
  const {n,s,b,M,ask}=scene();s.home=n.home;ask();
  assert.equal(M.bonds,0);assert.equal(b.pending.length,1);
  s.at=s.home;b.runPending(false);b.runPending(false);
  assert.equal(M.bonds,1);assert.equal(M.mems.length,2);
});
test('a superseded visit decision cannot splice another request or start a journey',async()=>{
  const {n,b,ask}=scene();ask();
  const other={who:'x',to:'y'};b.pending.splice(0,1,other);await settle();
  assert.deepEqual(b.pending,[other]);assert.deepEqual(n.plan,[atHome()]);
});

test('only a spoken story reaches the listener. Greeting, refusal and restoration keep it private',async()=>{
  for(const mode of ['interrupt','decline','discard','left','offline','live','verbatim','nothing','contradiction']){
    const {ctx,sys,n:a,s:b}=scene(),sent=[],words=[];
    const story={text:'A brass telescope turned up at Mill Pond Park this morning',kind:'event'};
    ctx.minds={add(){},recall:()=>[],closeness:()=>.5,pickShare:()=>mode==='nothing'?null:story,
      share:(from,to,o)=>sent.push([from,to,o?.memory?.text])};
    Object.assign(sys,{infoFor:()=>({placeName:'square',hour:12}),walker:{stop(){}},distToPlayer:()=>20,
      say:(n,line)=>words.push(line)});
    for(const n of [a,b])Object.assign(n,{inside:false,at:'square',position:{x:0,z:0},rel:new Map(),traits:[],needs:{social:.5},persona:{}});
    const social=sys.social=new Social(sys);
    sys.mind.canAmbient=()=>mode!=='offline';
    sys.mind.ask=async()=>({json:{share:mode==='verbatim'?undefined:['live','interrupt','discard','left'].includes(mode),
      lines:mode==='contradiction'?[['A',story.text]]:['verbatim','live'].includes(mode)?
        [['A',story.text],['B','Who told us?'],['A','Dunno. Just heard it from someone at the counter.'],['B','Bet it was a dare.']]:[['B','Lovely weather.'],['A','It is.']]}});
    social.startChat(a,b);await settle();
    social.updateChats(1);
    if(mode==='left')b.position.x=13;
    if(mode==='interrupt')social.endChat(a);
    if(mode==='discard'){social.updateChats(10);social.discardChats()}
    for(let i=0;i<6;i++)social.updateChats(10);
    if(['offline','live','verbatim'].includes(mode)){
      assert.deepEqual(sent,[[a.id,b.id,story.text]],mode);
      assert.equal(words.filter(line=>line.includes('brass telescope')).length,1);
      if(mode==='live'){
        assert.ok(words.includes('Who told us?'));assert.ok(words.includes('Bet it was a dare.'));
        assert.ok(words.includes('Dunno.'));assert.doesNotMatch(words.join(' '),/counter/);
      }
    }else{
      assert.deepEqual(sent,[],mode);
      if(mode!=='discard')assert.doesNotMatch(words.join(' '),/brass telescope/);
    }
    assert.equal(a.chat,null);assert.equal(b.chat,null);
  }
});
