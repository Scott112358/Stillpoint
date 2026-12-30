import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import { Minds } from '../src/minds/index.js';
import { Rumours } from '../src/minds/rumours.js';
import { Gossip } from '../src/minds/gossip.js';
import { CAP, MindFile, fromDisk } from '../src/minds/store.js';
import { medicalAccounts, wireEvents } from '../src/minds/events.js';
import { localReport } from '../src/npc/interview.js';
import { watchCounters } from '../src/npc/shop-observations.js';

const incident={event:'case-1',topic:'theft',kind:'crime',version:'identified',mode:'seen',
  text:'A stranger took a scarf.',about:['Cat','Dan'],valence:-.7,place:'pier'};
function setup(){
  const list=['Alf','Bea','Cat','Dan','Eli'].map(id=>({id,name:id,first:id,life:{},memory:[],age:35,
    rel:new Map(),relationshipWithPlayer:0,position:{x:1,z:0},persona:{},traits:['chatty']}));
  const [A,B,C,D,E]=list;
  B.rel.set(A.id,{aff:60,kind:'friend',fam:.85});
  const handlers={},bus={on:(k,f)=>(handlers[k]??=[]).push(f),emit:(k,e)=>handlers[k]?.forEach(f=>f(e))};
  const time={day:1,worldSeconds:3600,hour:1};
  const M=new Minds({bus,time,rng:makeRng(581),npcs:{list,get:id=>list.find(n=>n.id===id)}});
  M.rep={};M.rumours=new Rumours(M);M.gossip=new Gossip(M);M.fixations={load(){},save(){},of(){},pickFor(){}};
  M.behave={pending:[],grudges:new Map(),left:new Map()};
  M.persist={enabled:false,write:async()=>0,reset:async()=>{}};
  const api=M.makeApi();
  for(const n of list)M.file(n.id);
  return {A,B,C,D,E,M,K:api.knowledge,api,time};
}
test('a refusal, a lie, private knowledge and personally discovering the discrepancy stay separate',()=>{
  const {K,B}=setup();
  const secret=K.record('Alf',{...incident,private:true,version:'involved',reaction:'Protect Dan',intent:'hide'});
  assert.equal(K.tell('Alf','Cat',secret),null);
  K.tell('Alf','Cat',secret,{withheld:true,quote:'No comment.'});
  assert.deepEqual(K.list('Cat'),[]);
  assert.equal(K.told('Alf','Cat')[0].withheld,true);
  const denial={lie:true,version:'denied',text:'Nothing happened.',reason:'protect',quote:'Not a thing.'};
  const report=K.tell('Alf','Bea',secret,denial);
  assert.equal(report.quote,denial.quote);
  assert.equal(report.kind,'event');
  assert.equal(report.topic,'event');
  assert.deepEqual(K.list('Bea',{topic:'theft'}),[]);
  for(const k of ['lie','reason','private','reaction','intent','place'])assert.equal(report[k],undefined);
  assert.deepEqual(report.about,[]);
  assert.deepEqual(report.chain,['Alf']);
  assert.equal(K.list('Alf')[0].version,'involved');
  assert.equal(K.tell('Alf','Bea',secret,denial),null);
  const eye=K.record('Bea',incident);
  assert.equal(eye.conflict,true);
  assert.equal(K.doubts('Bea','Alf'),true);
  assert.equal(B.rel.get('Alf').aff,57);
  assert.equal(K.told('Alf','Bea')[0].challenged,false);
  K.tell('Alf','Bea',secret,{...denial,quote:'Really, nothing.'});
  assert.equal(B.rel.get('Alf').aff,57);
  K.tell('Bea','Alf',eye,{quote:'I saw the theft.'});
  assert.equal(K.told('Alf','Bea')[0].challenged,true);
  assert.equal(K.doubts('Alf','Bea'),false);
  K.tell('Alf','Bea',secret,{version:'withdrawn',text:'I take it back.',corrects:'denied',partial:true});
  const current=K.list('Bea');
  assert.ok(current.find(a=>a.version==='denied').corrected);
  assert.ok(current.every(a=>!a.conflict));
  assert.equal(current[0].version,'identified');
  assert.equal(K.list('Alf')[0].private,true);
});

test('hearsay depends on trust, a returning story is one source and independent support counts',()=>{
  const {K,time}=setup();
  const root=K.record('Alf',{...incident,sharedAbout:['Dan']});
  const left=K.tell('Alf','Bea',root);
  const right=K.tell('Alf','Cat',root);
  assert.ok(left.confidence>right.confidence);
  assert.deepEqual(left.about,['Dan']);
  const heard=K.tell('Bea','Dan',left);
  assert.deepEqual(heard.chain,['Bea','Alf']);
  assert.equal(K.tell('Cat','Dan',right),null);
  assert.equal(K.list('Dan').length,1);
  assert.equal(K.list('Dan')[0].confidence,heard.confidence);
  assert.equal(K.tell('Dan','Alf',heard),null);
  assert.equal(K.list('Alf').length,1);
  K.tell('Eli','Dan',K.record('Eli',incident));
  const again=K.list('Dan').find(a=>a.source==='Bea');
  assert.ok(again.corroborated&&again.confidence>heard.confidence);
  time.worldSeconds+=86400*28;
  assert.ok(K.list('Dan')[0].confidence<.1);
  assert.ok(K.list('Alf')[0].confidence>.5);
});

test('typed memory is linked locally and labelled, never leaked to generic recall, snippets or gossip',()=>{
  const {K,M,api,A}=setup();
  const a=K.record('Alf',{...incident,private:true});
  a.about.push('Eli');a.text='mangled';
  assert.deepEqual(K.list('Alf')[0].about,incident.about);
  assert.equal(K.list('Alf')[0].text,incident.text);
  assert.deepEqual(A.memory,[]);
  assert.deepEqual(api.recall('Alf',{accounts:true}),[]);
  assert.equal(M.gossip.share('Alf','Bea',{memory:a}),null);
  assert.equal(api.graph('Cat').count,0);
  assert.ok(api.graph('Bea').nodes.every(n=>!n.text.includes('scarf')));
  M.add('Alf',{kind:'shop',about:['pier'],text:'The kiosk at the pier.'});
  const g=api.graph('Alf','account/case-1/identified/Alf');
  assert.match(g.nodes[0].text,/Saw/);
  assert.ok(g.nodes[0].why.includes('Private'));
  assert.ok(g.edges.some(e=>e.via.includes('pier')));
});

test('slot saves preserve typed accounts, player reports and outward speech, including historical records of the dead',async()=>{
  const {K,api,M,A}=setup();
  K.tell('Alf','player',K.record('Alf',incident),{channel:'phone',quote:'I saw the scarf.'});
  const slotA=JSON.parse(JSON.stringify(api.serialize()));
  const d=slotA.files.Alf;
  assert.equal(d.meta.lines,JSON.stringify(d,null,1).split('\n').length);
  assert.deepEqual(fromDisk(d,new MindFile('Alf','Alf')).accounts,M.file('Alf').accounts);
  const old={...slotA,v:1};delete old.playerAccounts;
  api.load(old);
  for(const id of ['Alf','player'])assert.deepEqual(K.list(id),[]);
  assert.deepEqual(K.told('Alf'),[]);
  K.record('Bea',incident);
  api.load(slotA);
  assert.deepEqual(K.list('Bea'),[]);
  assert.equal(K.list('player')[0].source,'Alf');
  assert.equal(K.told('Alf','player')[0].channel,'phone');
  A.life.dead=true;
  assert.equal(K.list('Alf').length,1);
  assert.equal(K.tell('Alf','Bea',K.list('Alf')[0]),null);
  assert.equal(K.record('Alf',{...incident,event:'later'}),null);
  await M.newGame();
  for(const id of ['Alf','player'])assert.deepEqual(K.list(id),[]);
});

test('incomplete observations complement a full one. Private identity and cause require evidence',()=>{
  const {K,M,A,B,C,D,E}=setup();
  M.ctx.debug={npc:{sys:{list:[A,B,C,D,E],byId:new Map(),nearestPlaceTo:()=>null}}};
  M.ctx.awareness={sense:n=>({Bea:'seen',Cat:'heard',Dan:'glimpse'})[n.id]||null};
  medicalAccounts(M,A.id,'fall',A.position,'near the pier');
  const [eye]=K.list('Bea'),[noise]=K.list('Cat'),[part]=K.list('Dan');
  assert.ok(eye.private);assert.match(eye.text,/Alf fell/);
  assert.equal(noise.mode,'heard');assert.equal(part.partial,true);
  assert.doesNotMatch(noise.text+part.text,/Alf|fell/);
  assert.deepEqual(K.list('Eli'),[]);
  K.tell('Bea','Cat',eye,{disclose:true});
  assert.equal(K.list('Cat').length,2);
  assert.ok(K.list('Cat').every(a=>!a.conflict&&!a.corroborated));
});

test('hundreds of minor readings, gossip and compaction preserve a serious observation within bounded storage',()=>{
  const {K,M}=setup();
  const a=K.record('Alf',incident);
  K.tell('Alf','Bea',a,{lie:true,version:'denied',text:'Nothing here.'});
  for(let i=0;i<550;i++){
    M.knowledge.rememberShare('Alf','Cat',{sid:'s'+i,kind:'event'},'Ordinary gossip','street');
    K.record('Alf',{event:'sale'+i,kind:'stock',topic:'shop',version:'available',mode:'seen',text:'Milk in stock.'});
    M.add('Alf',{text:'Routine '+i,key:'routine/'+i,kind:'routine'});
  }
  const f=M.file('Alf'),d=M.disk(f);
  assert.ok(f.compactions>0);
  assert.equal(f.accounts.length,20);assert.equal(f.told.length,14);
  assert.equal(K.list('Alf',{event:incident.event}).length,1);
  assert.equal(K.told('Alf','Bea')[0].lie,true);
  assert.equal(d.meta.lines,JSON.stringify(d,null,1).split('\n').length);
  assert.ok(d.meta.lines<=CAP);
  assert.ok(d.gists.every(s=>!s.includes('scarf')));
});

test('changing street conditions are an update, not a false report or a breach of trust',()=>{
  const {K,B}=setup();
  const crack={event:'street1',kind:'street',topic:'crack',text:'There was a crack.',version:'present',mode:'seen'};
  K.tell('Alf','Bea',K.record('Alf',crack));
  K.record('Bea',{...crack,text:'The glass was replaced.',version:'resolved',corrects:'present'});
  assert.ok(K.list('Bea').find(a=>a.version==='present').corrected);
  assert.equal(K.doubts('Bea','Alf'),false);
  assert.equal(B.rel.get('Alf').aff,60);
  const older=K.tell('Cat','Bea',K.record('Cat',crack));
  assert.ok(older.corrected);
  assert.deepEqual(K.list('Bea').filter(a=>!a.corrected).map(a=>a.version),['resolved']);
});

test('repeated words restore the conversational topic without renewing evidence or leaking buyer information',()=>{
  const {K,time}=setup();
  const a=K.record('Alf',incident);
  const b=K.record('Alf',{event:'till1',topic:'shop',kind:'stock',role:'counter',buyer:'Bea',
    version:'available',text:'There were apples.',mode:'seen'});
  const heard=K.tell('Alf','player',a,{quote:'A scarf went missing.'});
  K.tell('Alf','player',b,{quote:'We had apples.'});
  assert.equal(K.told('Alf','player')[0].event,b.event);
  const sale=K.list('player',{event:b.event})[0];
  assert.equal(sale.buyer,undefined);
  assert.equal(sale.role,undefined);
  time.worldSeconds+=600;
  K.tell('Alf','player',a,{quote:'A scarf went missing.',channel:'call'});
  assert.equal(K.told('Alf','player')[0].event,incident.event);
  assert.equal(K.told('Alf','player')[0].channel,'call');
  assert.equal(K.list('player',{event:incident.event})[0].t,heard.t);
  assert.equal(K.list('player').length,2);
});

test('only staff at work infer a short shift, without learning the private reason',()=>{
  const {M,K,A,B,C}=setup();
  wireEvents(M);
  B.at='bakery';C.at='home';
  M.ctx.lives={staff:()=>[B.id,C.id]};
  M.ctx.bus.emit('lives:absent',{npc:A.id,placeId:'bakery',reason:'Looking after a sick child'});
  const a=K.list(B.id)[0];
  assert.equal(a.mode,'inferred');
  assert.equal(a.intent,'check');
  assert.doesNotMatch(JSON.stringify(a),/sick|child/);
  assert.deepEqual(K.list(C.id),[]);
  assert.deepEqual(M.links.recall(B.id),[]);
});

function gossip(){
  const all=setup(),{M,A,B,C}=all;
  A.workPlace='bakery';
  M.ctx.debug={npc:{sys:{list:[A,B,C],byId:new Map(),placeName:id=>id}}};
  M.ctx.layout={place:id=>({id,name:id})};
  M.rnd=()=>0;
  const r=M.rumours.start({starter:B.id,key:'closing',place:'bakery',force:true});
  return {...all,r};
}
test('unrelated gossip cannot correct a belief. The correction itself has to travel',()=>{
  const {r,M,K,A,B}=gossip();
  const m=M.add(A.id,{text:'I went for a walk.',kind:'event'});
  M.gossip.share(A.id,B.id,{memory:m});
  assert.ok(r.believers.has(B.id));
  const answer=M.rumours.encounter(A,B);
  assert.equal(answer.sid,r.truthSid);
  assert.ok(!r.believers.has(B.id));
  assert.equal(r.knows.get(B.id).by,A.id);
  const replacement=M.file(B.id).mems.find(m=>m.sid===r.truthSid);
  assert.deepEqual(replacement.heardFrom,[A.id]);
  assert.equal(K.told(A.id,B.id)[0].version,'correction');
});

test('time can wear out a rumour without conferring privileged knowledge',()=>{
  const {r,M,B,time}=gossip();
  time.day+=8;
  M.rumours.onHour();
  assert.equal(r.believers.size,0);
  assert.equal(r.knows.has(B.id),false);
  assert.equal(M.file(B.id).mems.some(m=>m.text.includes(r.truth)),false);
  assert.equal(M.file(B.id).mems.find(m=>m.sid===r.sid).drift,'resolved');
  assert.equal(M.gossip.pick(B.id,'Cat'),null);
});

test('a genuine off-camera conversation respects privacy, refusal, physical proximity and source',()=>{
  const {M,K,A,B,C,D}=setup(),ctx=M.ctx;
  ctx.minds={knowledge:K};
  ctx.awareness={canSee:()=>false};
  A.at=B.at=C.at=D.at='pier';
  const say=(n,b)=>localReport(ctx,n,b,'pier');
  A.traits=['chatty'];
  K.record(A.id,incident);
  assert.equal(say(A,B),false);
  assert.deepEqual(K.list(B.id),[]);
  ctx.awareness.canSee=()=>true;
  B.goalBlock={kind:'sleep'};
  assert.equal(say(A,B),false);
  B.goalBlock=null;
  assert.ok(say(A,B));
  assert.equal(K.list(B.id)[0].source,A.id);
  assert.equal(K.list(B.id)[0].channel,'gossip');
  assert.equal(K.told(A.id,B.id)[0].quote,K.list(B.id)[0].quote);
  K.record(C.id,{...incident,private:true});
  assert.equal(say(C,D),false);
  K.record(D.id,{...incident,event:'another',about:['Cat','Alf']});
  D.rel.set(C.id,{aff:70,kind:'partner'});
  assert.equal(say(D,B),false);
  assert.deepEqual(K.told(D.id,B.id),[]);
});

test('ordinary till chatter cannot fill the day with every item from every basket',()=>{
  const {M,K,A,time}=setup(),ctx=M.ctx;
  ctx.minds={knowledge:K};ctx.time.clockString=()=>String(time.worldSeconds);
  ctx.econ={atCounter:()=>[A],shops:{shop:{title:'Corner Shop'}}};
  A.at='shop';A.inside=true;
  watchCounters(ctx);
  for(let i=0;i<120;i++){
    time.worldSeconds+=60;
    ctx.bus.emit('econ:sale',{placeId:'shop',item:'goods'+i,buyer:'Cat'});
  }
  assert.equal(K.list(A.id).length,1);
  ctx.bus.emit('econ:soldOut',{placeId:'shop',item:'water',npc:'Dan'});
  ctx.bus.emit('econ:sale',{placeId:'shop',item:'milk',buyer:'player'});
  assert.equal(K.list(A.id).length,3);
  assert.ok(K.list(A.id).some(a=>a.buyer==='player'));
});
