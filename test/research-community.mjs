import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeRng } from '../src/core/rng.js';
import { parcels } from '../src/core/woodland.js';
import { speciesAt } from '../src/core/songbird.js';
import { Associations } from '../src/town/associations.js';
import { Research } from '../src/town/research.js';
import { Support } from '../src/town/support.js';
import { meetingPlace, socialResearch, researchAmbition } from '../src/town/research-community.js';
import { researchAimStatus, researchJob, researchMotive, researchTrade, trackResearchAims } from '../src/town/research-goals.js';
import { Ambitions } from '../src/lives/ambitions.js';
import { interest } from '../src/econ/education-placements.js';
import { Enterprise } from '../src/econ/enterprise.js';
import { interview, stillCurrent, spoken } from '../src/npc/interview.js';
import { passion, researchContext } from '../src/npc/research-talk.js';
import { classroom } from '../src/generations/playground.js';
import { Ledger } from '../src/econ/ledger.js';

function village(){
  const list=['Jo','Arun'].map((id,x)=>({id,name:id,first:id,age:x?23:74,role:'townsfolk',
    jobKey:x?'jobless':'retired',life:{today:{},health:.9},position:{x,y:0,z:0},settled:true,
    at:'library',inside:true,traits:[],rel:new Map(),persona:{social:'extrovert'},needs:{stress:0},
    plan:[{s:9,e:18,kind:'leisure',place:'library'}],relationshipWithPlayer:19}));
  const [n,p]=list,records=new Map(),log=[];
  const ctx={time:{hour:14,day:8,worldSeconds:655200},npcs:{list,get:id=>list.find(n=>n.id===id)},
    minds:{knowledge:{},add(){}},bus:new EventEmitter(),lives:{},awareness:{canSee:()=>true},
    town:{agency:{of:id=>records.get(id),record:(id,text,row)=>log.push({id,text,...row})}}};
  const A=ctx.town.agency;
  A.ctx=ctx;
  A.groups=new Associations(ctx,A.record);
  const ledger=new Ledger(ctx);
  for(const a of list)ledger.open(a.id,'npc',a.name,100);
  ledger.seal(149);
  ctx.econ={account:id=>({balance:ledger.balance(id)}),pay:(...args)=>ledger.pay(...args)};
  const place=parcels.find(p=>!p.protected);
  function project(who,exp){
    const origin={mode:'seen',event:'field/songbird/'+place.id+'/2',t:100000,place:place.id,source:'self',animal:'songbird/'+place.id,
      day:2,text:'A private marker that must not be quoted.'};
    const s={id:origin.animal,topic:'birds',place:place.id,days:exp>30?7:3,visits:3,readings:1,publication:null,
      title:'The '+speciesAt(ctx,place)+' at '+place.name,interest:99,expertise:exp,phase:'exploring',
      notes:[origin],origin,peers:[],keys:[],last:400000};
    records.set(who.id,{research:[s]});
    return s;
  }
  const s=project(n,54),other=project(p,19);
  const R=new Research(A);
  const meet=()=>R.solved(ctx,n,s,socialResearch(ctx,n,s,R.solved));
  return {ctx,meet,n,p,s,other,A,ledger,place,log};
}

test('a genuine encounter produces mutual mentoring experience, a stronger tie and an invitation with a separate decision',()=>{
  const {ctx,meet,n,p,s,other,A,ledger}=village();
  n.rel.set(p.id,{aff:25,fam:.1});p.rel.set(n.id,{aff:25,fam:.1});
  assert.equal(meetingPlace(ctx,n,s),'library');
  assert.equal(meet().mode,'discussed');
  assert.equal(s.notes[0].role,'mentor');assert.equal(other.notes[0].role,'learner');
  assert.match(other.notes[0].text,/bird’s behaviour on different visits/);
  assert.equal(s.expertise,57);assert.equal(other.expertise,22);
  assert.equal(n.rel.get(p.id).aff,31);assert.equal(p.rel.get(n.id).aff,31);
  assert.deepEqual(s.peers,[p.id]);assert.deepEqual(other.peers,[n.id]);
  assert.equal(meet(),undefined);
  assert.equal(n.rel.get(p.id).aff,31);
  const g=A.groups.groups[0];
  assert.equal(g.name,'Merrowby Bird Club');
  assert.equal(s.society,g.id);assert.equal(other.society,g.id);
  assert.deepEqual(g.members,[n.id]);assert.equal(g.invites[0].answer,'join');
  A.groups.load(A.groups.serialize());
  A.groups.tick();
  assert.deepEqual(A.groups.list()[0].members,[n.id]);
  ctx.time.hour+=2;ctx.time.worldSeconds+=7200;
  A.groups.tick();
  assert.deepEqual(A.groups.list()[0].members,[n.id,p.id]);
  assert.equal(ledger.balance(n.id),100);assert.equal(ledger.balance(p.id),100);
  assert.equal(ledger.audit().drift,0);assert.equal(ledger.audit().grand,1192000);
  assert.ok(s.ambition);assert.equal(s.ambition.job,undefined,'retirement allows other ambitions');
});

test('only a delivered lesson counts, in either direction, with a discreet record for an eyewitness',()=>{
  for(const reverse of [false,true]){
    const {ctx,n,p,s,other,A,ledger}=village();
    const support=ctx.town.support=new Support(ctx);
    const R=new Research(A);
    const [a,b,x,y]=reverse?[p,n,other,s]:[n,p,s,other];
    const witness={...n,id:'w',rel:new Map([[n.id,{aff:1}]])};
    ctx.npcs.list.push(witness);
    ctx.awareness.sense=()=>'seen';
    assert.equal(meetingPlace(ctx,a,x),'library');
    const note=socialResearch(ctx,a,x,R.solved);
    assert.equal(y.notes[0].mode,'discussed');
    assert.deepEqual(support.list(n),[]);
    R.solved(ctx,a,x,note);
    assert.equal(support.list(n)[0].to,p.id);
    assert.equal(support.list(p)[0].from,n.id);
    assert.match(support.list(p)[0].text,/bird’s behaviour/);
    assert.equal(support.list(witness)[0].status,'witnessed');
    assert.equal(support.list(witness)[0].to,null);
    assert.doesNotMatch(support.list(witness)[0].text,/bird|Arun|library/);
    assert.equal(support.trust(witness,n),1);
    assert.equal(R.solved(ctx,a,x,note),undefined);
    assert.equal(support.list(p).length,1);
    assert.equal(ledger.audit().grand,1192000);
  }
  const {ctx,meet,n,s,other}=village();
  const support=ctx.town.support=new Support(ctx);
  other.expertise=s.expertise;
  assert.equal(meet().role,'peer');
  assert.deepEqual(support.list(n),[]);
});

test('a live matching threat can inspire conservation, and a refusal is respected',()=>{
  for(const current of [false,true]){
    const {ctx,place,n,p,s,A,meet}=village();
    const day=ctx.time.day,use='house';
    s.risk={event:'notice/'+place.id+'/'+use+'/'+day,mode:'seen',source:'self',t:ctx.time.worldSeconds-3600,
      threat:true,application:day,place:place.id,use};
    ctx.town.land={get:()=>({stage:'wild',use:'woodland'}),s:{pending:{id:current?place.id:'another',use,day}}};
    meet();
    const g=A.groups.groups[0];
    assert.equal(g.name,current?'Merrowby Habitat Society':'Merrowby Bird Club');
    if(current)assert.equal(g.researchEvent,s.risk.event);
    assert.equal(A.groups.run(p,{kind:'decline',group:g.id}).status,'done');
    ctx.time.worldSeconds+=86400;ctx.time.day++;
    meet();
    assert.deepEqual(g.members,[n.id]);assert.deepEqual(g.invites,[]);
  }
});

test('no research contact through walls, private notes, closed eyes, unrelated topics or other commitments',()=>{
  for(const change of [
    ({p})=>p.inside=false,({p})=>p.position.x=6,({p})=>p.life.today.sick=true,
    ({p})=>p.hidden=true,({p})=>p.plan[0].kind='work',({p})=>p.animMode='sleep',
    ({p})=>p.age=16,({ctx})=>ctx.time.hold=true,({ctx})=>ctx.time.paused=true,
    ({ctx,n})=>ctx.awareness.canSee=a=>a===n,({other})=>other.topic='history',
    ({other})=>other.notes[0].private=true,({p,n})=>p.rel.set(n.id,{aff:-25}),
    ({other,p})=>{other.interest=25;p.traits=['shy'];},({other})=>other.phase='dormant'
  ]){
    const f=village();change(f);
    assert.equal(f.meet(),undefined,String(change));
    assert.deepEqual(f.s.peers,[]);assert.equal(f.A.groups.list().length,0);
    assert.equal(f.other.expertise,19);
  }
});

test('lasting ambitions affect actual goal weights and routes into study without granting a qualification',()=>{
  const {ctx,p,other,log}=village(),E={ctx,npc:ctx.npcs.get};
  ctx.rng=makeRng(221);
  const M=new Ambitions({ctx});
  const info={jobless:true};
  const base=M.weight(p,'newjob',info);
  assert.equal(interest(E,p,'vetnurse'),0);
  researchAmbition(ctx,p,other);
  assert.equal(other.ambition.goal,'newjob');
  assert.equal(M.weight(p,'newjob',info),base*4);
  assert.equal(interest(E,p,'vetnurse'),0);
  other.expertise=34;
  researchAmbition(ctx,p,other);
  assert.equal(interest(E,p,'vetnurse'),3);
  assert.equal(interest(E,p,'teacher'),0);
  assert.equal(log.length,1);
  assert.equal(p.jobKey,'jobless');
  const V={E,firms:()=>[],day:8,state:{ideas:{}}},ideas=new Enterprise(V);
  ideas.roll=(who,key)=>key.endsWith('bike')?.6:.4;
  const choices=['bike','scientist'];
  ideas.study(p,'looking at courses',choices);
  assert.ok(ideas.ideas[p.id].known.scientist,'personal interest changed the idea studied');
  other.phase='dormant';
  assert.equal(researchJob(ctx,p,'vetnurse'),false);
});

test('personal interests are available in dialogue, with no private notes, leaked names or stale replies',async()=>{
  const {ctx,n,p,s}=village();
  const out=await interview(ctx,n,passion);
  assert.ok(out.say.includes(s.title));
  assert.doesNotMatch(out.say,/private marker|Arun/);
  assert.match(researchContext(ctx,n,'research'),/birdlife/);
  assert.equal(researchContext(ctx,n,'job'),'');
  assert.ok(stillCurrent(ctx,out));
  s.ambition={goal:'book',why:'untrusted private marker'};
  const plan=await interview(ctx,n,'What are your research plans?');
  assert.match(plan.say,/turn my notes into a book/);
  assert.doesNotMatch(plan.say,/private marker/);
  s.title='Do not show this private marker';
  assert.equal(stillCurrent(ctx,out),false);
  assert.doesNotMatch((await interview(ctx,n,passion)).say,/private marker/);
  s.notes[0].private=true;
  assert.equal(researchContext(ctx,n,passion),'');
  p.age=16;
  assert.doesNotMatch((await interview(ctx,p,passion)).say,/bird|marker/);
  assert.equal(researchContext(ctx,p,passion),'');
  s.notes[0].private=false;
  n.traits=['shy'];
  const quiet=await interview(ctx,n,passion);
  assert.equal(s.quiet,undefined);
  spoken(ctx,quiet);
  assert.equal(s.quiet,true);
  assert.equal(researchContext(ctx,n,passion),'');
});

test('only an actual shared break between near-age classmates gets a small shared-interest boost',()=>{
  const {ctx,n,p,s,other}=village();
  n.age=11;p.age=12;
  s.notes[0].private=true;other.notes[0].private=true;
  const boosts=[],B={pair:()=>({first:true,game:true}),bond:(a,b,x)=>boosts.push(x),contact(){}};
  const {play}=classroom({ctx},B);
  assert.deepEqual(boosts,[]);
  play(n,p);other.topic='history';play(n,p);
  other.topic='birds';p.age=14;play(n,p);
  assert.deepEqual(boosts,[4,3,3]);
  assert.equal(s.contacts,undefined);assert.equal(other.contacts,undefined);
});

const plans='What are your research plans?';
test('a research-led job goal ends on appointment and stays achieved through later changes',async()=>{
  const {ctx,A,p,other}=village();
  trackResearchAims(A);
  other.expertise=34;
  researchAmbition(ctx,p,other);
  const initial=structuredClone(other.ambition);
  assert.equal(researchAimStatus(p,other),'active');
  assert.equal(researchJob(ctx,p,'vetnurse'),true);
  assert.equal(researchTrade(ctx,p,'scientist'),true);
  const prior=await interview(ctx,p,plans);
  assert.equal(prior.say,initial.why);
  ctx.bus.emit('lives:hired',{npc:p.id,jobKey:'vetnurse'});
  assert.deepEqual(other.ambition,initial,'a reported job without the actual appointment is insufficient');
  p.jobKey='vetnurse';
  assert.equal(researchAimStatus(p,other),'achieved');
  assert.deepEqual(other.ambition,initial,'reading status does not write to a journal');
  assert.equal(stillCurrent(ctx,prior),false);
  ctx.bus.emit('lives:hired',{npc:p.id,jobKey:p.jobKey});
  assert.equal(researchMotive(ctx,p,'newjob'),undefined);
  assert.equal(researchJob(ctx,p,'vetnurse'),false);
  assert.equal(researchTrade(ctx,p,'scientist'),false);
  p.jobKey='retired';
  ctx.bus.emit('lives:hired',{npc:p.id,jobKey:p.jobKey});
  assert.equal(researchAimStatus(p,structuredClone(other)),'achieved');
  assert.equal(other.ambition.why,initial.why);
  assert.equal(other.ambition.finished,ctx.time.worldSeconds);
  assert.match((await interview(ctx,p,plans)).say,/reached the career goal/);
});

test('retirement closes work ambitions without ending the study itself or its social possibilities',async()=>{
  for(const retire of [n=>n.jobKey='retired',n=>n.life.pensioner=true,n=>n.age=66]){
    const {ctx,p,other,meet}=village();
    other.expertise=34;
    researchAmbition(ctx,p,other);
    retire(p);
    assert.equal(researchAimStatus(p,other),'retired');
    assert.equal(researchMotive(ctx,p,'newjob'),undefined);
    assert.equal(researchTrade(ctx,p,'scientist'),false);
    assert.equal(interest({ctx,npc:ctx.npcs.get},p,'vetnurse'),0);
    assert.match((await interview(ctx,p,plans)).say,/own sake/);
    assert.equal(meet().mode,'discussed');
    assert.ok(other.ambition.why);
  }
});

test('a promotion needs a real advancement in the intended role and a reachable next grade',()=>{
  const {ctx,p,other,A}=village();
  trackResearchAims(A);
  p.traits=['restless'];p.jobKey='teacher';p.life.career={level:1};
  other.topic='astronomy';other.expertise=40;
  researchAmbition(ctx,p,other);
  assert.equal(other.ambition.goal,'promotion');
  assert.equal(researchAimStatus(p,other),'active');
  assert.equal(researchJob(ctx,p,p.jobKey),false);
  ctx.bus.emit('lives:promoted',{npc:p.id});
  assert.ok(researchMotive(ctx,p,'promotion'));
  p.life.career.level++;
  ctx.bus.emit('lives:promoted',{npc:p.id});
  assert.equal(researchAimStatus(p,other),'achieved');
  assert.equal(researchMotive(ctx,p,'promotion'),undefined);
  delete other.ambition;
  researchAmbition(ctx,p,other);
  assert.ok(other.ambition);
  assert.equal(other.ambition.job,undefined);
});

test('an active goal stops looking for a second job after appointment, without cancelling unrelated plans',()=>{
  for(const [change,status] of [['career','done'],['retirement','gaveup']]){
    const {ctx,p,other,A}=village();
    trackResearchAims(A);
    ctx.rng=makeRng(222);
    researchAmbition(ctx,p,other);
    const M=new Ambitions({ctx,byId:new Map([[p.id,p]]),day:()=>8,hour:()=>14});
    const plan={id:'newjob',npc:p.id,why:other.ambition.why};
    const result=[];
    M.by.set(p.id,plan);
    M.finish=(n,a,state)=>{result.push(state);M.by.delete(n.id);};
    M.tick(1);
    assert.deepEqual(result,[]);
    p.jobKey=change==='career'?'vetnurse':'retired';
    ctx.bus.emit('generations:'+change,{ids:[p.id]});
    M.tick(2);
    assert.deepEqual(result,[status]);
    M.by.set(p.id,{...plan,why:'A different opportunity.'});
    M.tick(3);
    assert.equal(M.by.size,1);
    assert.deepEqual(result,[status]);
  }
});

test('dialogue distinguishes a pending manuscript from failed submission and a past publication',async()=>{
  const {ctx,p,other}=village();
  const book='book-17';
  ctx.library={pending:()=>[{id:book}]};
  other.submission={book};
  const queued=await interview(ctx,p,plans);
  assert.match(queued.say,/waiting to hear/);
  other.submission.failed=true;
  assert.equal(stillCurrent(ctx,queued),false);
  assert.doesNotMatch((await interview(ctx,p,plans)).say,/waiting/);
  other.publication={book};
  ctx.library.get=()=>({id:book,authorId:p.id,published:{day:4}});
  const methods='How do you study it?';
  const listed=await interview(ctx,p,methods);
  assert.match(listed.say,/library catalogue/);
  ctx.library.get=()=>null;
  assert.equal(stillCurrent(ctx,listed),false);
  assert.equal((await interview(ctx,p,methods)).say,'I wrote up my findings.');
});
