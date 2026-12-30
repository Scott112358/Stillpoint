import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Knowledge } from '../src/minds/knowledge.js';
import { MindFile } from '../src/minds/store.js';
import { Awareness } from '../src/town/awareness.js';
import { makeU } from '../src/town/util.js';
import { Streets } from '../src/town/streets.js';
import { observations } from '../src/town/reflection-evidence.js';
import { personalEvidence,personalPlans } from '../src/town/personal-evidence.js';
import { checkStep,runAction } from '../src/town/agency-actions.js';
import { init } from '../src/justice/index.js';
import { Emergency } from '../src/phones/emergency.js';
import { People } from '../src/phones/people.js';

function scene(){
  const people=[],files=new Map(),balances=new Map([['outside',100]]),walls=[],calls=[],log=[];
  const ctx={time:{day:1,hour:11,worldSeconds:39600},rng:{fork:()=>()=>0},bus:new EventEmitter(),
    world:{nearColliders:()=>walls},layout:{place:id=>({name:id})},
    npcs:{list:people,get:id=>people.find(n=>n.id===id)},
    trade:{contents:()=>[{id:'tea',name:'tea',qty:1}],take:()=>true},
    phones:{call:(...a)=>calls.push(a),has:()=>true},
    econ:{account:id=>({balance:balances.get(id)}),pay(a,b,amount){
      if(balances.get(a)<amount)return 0;
      balances.set(a,balances.get(a)-amount);balances.set(b,balances.get(b)+amount);return amount;
    }}};
  const add=(id,z)=>{
    const n={id,position:{x:0,z},name:id,first:id,role:'townsfolk',age:30,jobKey:'baker',life:{},
      needs:{energy:1},at:'park',home:id,plan:[],rel:new Map(),traits:[],yaw:Math.PI,
      say(text){this.spoke=text;},setOverride(o){this.override=o;}};
    files.set(id,new MindFile(id,id));balances.set(id,90);
    if(id!=='player')people.push(n);return n;
  };
  ctx.player=add('player',-1);
  const v=add('Fran',0),eye=add('Erin',2),part=add('Pete',7),ear=add('Hope',13),far=add('Sam',20);
  const K=new Knowledge({npc:ctx.npcs.get,file:id=>files.get(id),relCount:()=>0,closeness:()=>.4,
    now:()=>({t:ctx.time.worldSeconds,day:1})});
  ctx.minds={knowledge:K.api};
  const A=ctx.awareness=new Awareness(ctx);
  const J=ctx.justice=init(ctx);
  const d={id:'q',name:'street',homes:[v.id],residents:[v.id]};
  const T=ctx.town={U:makeU(ctx),districts:{plots:new Map([[v.id,{x:0,z:0}]]),list:()=>[d],forHome:h=>d.homes.includes(h)?d:null},
    agency:{record:(...args)=>log.push(args)}};
  const S=T.streets=new Streets(T);
  const step=dt=>{ctx.time.worldSeconds+=dt;J.update();};
  const rows=n=>K.list(n.id,{event:'case-1'});
  return {A,ctx,K,J,S,v,eye,part,ear,far,walls,calls,balances,step,add,rows,log};
}

test('one theft gives distinct, limited accounts. Police receive only a willing eyewitness report',()=>{
  const {ctx,J,v,eye,part,ear,far,step,rows,calls,add}=scene();
  const officer=add('Officer',40);officer.jobKey='police';officer.goalBlock={kind:'work',place:'police'};
  assert.ok(J.steal(v,'tea').ok);
  assert.deepEqual(J.cases()[0].witnesses,[eye.id]);
  assert.deepEqual([v,eye,part,ear,far,officer].map(n=>rows(n)[0]?.version),
    ['identified','identified','glimpse','shout',undefined,undefined]);
  for(const n of [part,ear]){
    assert.deepEqual(rows(n)[0].about,[]);
    assert.doesNotMatch(JSON.stringify(rows(n)),/theft|Fran|tea|player|stranger/);
    assert.deepEqual(observations({ctx},n,0,50000),{});
  }
  assert.equal(observations({ctx},eye,0,50000).safety[0].root,'case-1');
  step(45);
  assert.equal(calls.length,1);assert.equal(calls[0][0],eye.id);
  const report=rows(officer)[0];
  assert.equal(report.channel,'police');assert.equal(report.mode,'heard');
  assert.equal(report.source,eye.id);assert.deepEqual(report.about,['player']);
  assert.doesNotMatch(report.text,/tea|Fran/);
  assert.equal(J.status().fine,0);
  step(10);assert.equal(rows(officer).length,1);
});

test('an independent account can change a reluctant witness’s mind. Hearsay alone cannot report or fine',()=>{
  const {ctx,K,J,v,eye,far,step,rows,calls}=scene();
  eye.relationshipWithPlayer=76;eye.traits=['anxious'];
  assert.ok(J.steal(v,'tea').ok);
  v.life.hospital=true;
  K.tell(eye.id,far.id,rows(eye)[0]);
  far.jobKey='police';far.goalBlock={kind:'work',place:'police'};far.position.z=1;
  step(50);
  assert.equal(calls.length,0);assert.equal(J.status().fine,0);assert.equal(rows(far)[0].mode,'heard');
  assert.equal(J.cases()[0].status,'witnessed');
  K.tell(v.id,eye.id,rows(v)[0]);
  assert.ok(rows(eye).find(a=>a.mode==='seen').corroborated);
  far.position.z=50;
  J.load(J.serialize());step(301);assert.equal(calls.length,1);assert.equal(calls[0][0],eye.id);
});

test('a theft behind the victim or in stopped time leaves only missing property with no invented culprit',()=>{
  for(const paused of [false,true]){
    const {ctx,J,v,eye,step,rows,calls}=scene();
    ctx.time.paused=paused;v.yaw=0;eye.position.z=20;
    assert.ok(J.steal(v,'tea').ok);
    if(paused)assert.equal(rows(v).length,0);
    ctx.time.paused=false;step(1000);
    assert.equal(J.cases()[0].status,'unidentified');assert.equal(calls.length,0);
    assert.equal(rows(v)[0].version,'missing');assert.deepEqual(rows(v)[0].about,[v.id]);
    assert.equal(J.recollection(v,'theft'),null);
    assert.equal(J.surrender().ok,false);assert.equal(J.status().fine,0);
  }
});

test('a witness recognises a friend. An unknown face cannot be named in a retelling',()=>{
  const {ctx,J,K,eye,v,part,rows,add,step}=scene();
  ctx.player.position.z=40;
  const other=add('Neighbour',3);eye.needs.money=.05;eye.rel.set(v.id,{aff:-2});
  part.position.z=4;part.rel.set(eye.id,{aff:46});v.yaw=0;
  step(1);
  assert.equal(J.cases()[0].offender,eye.id);
  assert.match(rows(part)[0].text,/Erin/);
  assert.doesNotMatch(rows(other)[0].text,/Erin|Fran/);
  const heard=K.tell(other.id,part.id,rows(other)[0]);assert.deepEqual(heard.about,[]);
  ctx.player.position.z=1;
  assert.equal(J.report('case-1').ok,false,'arriving late does not grant eyewitness status');
});

test('attention, time, floor, visibility, walls and a real indoor address gate perception and calls',()=>{
  const {ctx,A,v,eye,walls}=scene(),sense=()=>A.sense(eye,v,{hearing:15});
  assert.equal(sense(),'seen');eye.yaw=0;assert.equal(sense(),'heard');eye.yaw=Math.PI;
  ctx.time.hold=true;assert.equal(sense(),null);ctx.time.hold=false;
  for(const flag of ['onBus','driving','hidden','carried','despawned','departed']){
    eye[flag]=true;assert.equal(sense(),null);eye[flag]=false;
  }
  eye.plan=[{s:10,e:12,kind:'sleep'}];assert.equal(sense(),null);eye.plan=[];
  v.inside=true;assert.equal(sense(),null);eye.inside=true;assert.equal(sense(),'seen');
  v.position.y=3;assert.equal(sense(),null);v.position.y=0;
  walls.push({minX:-1,maxX:1,minZ:.8,maxZ:1.2,h:3});assert.equal(sense(),'heard');
  eye.position.z=6;assert.equal(sense(),null);
  v.inside=false;eye.inside=false;
  const em=new Emergency(ctx,new People(ctx),{},()=>{});
  const eligible=()=>em._witnesses({npc:v.id,kind:'fall',at:v.position,id:'test'}).some(w=>w.n===eye);
  assert.equal(eligible(),false);walls.length=0;assert.equal(eligible(),true);
});

test('asking nearby can yield testimony, only if the two actually meet and the witness consents',()=>{
  const {ctx,J,v,eye,part,rows,walls}=scene();part.traits=['nosy'];
  J.steal(v,'tea');part.position.z=4;
  const s=checkStep(ctx,part,{kind:'compare',person:eye.id,event:'case-1'});assert.ok(s);
  walls.push({minX:-1,maxX:1,minZ:2.8,maxZ:3.2,h:3});
  assert.equal(runAction(ctx,part,s).status,'failed');assert.equal(rows(part).length,1);
  walls.length=0;assert.equal(runAction(ctx,part,s).status,'done');
  assert.ok(rows(part).some(a=>a.version==='identified'&&a.mode==='heard'&&a.source===eye.id));
  assert.equal(J.cases()[0].witnesses.includes(part.id),false);
});

test('one window inspires divergent goals. Repair rechecks residence, funding, duties and the actual pane',()=>{
  const {ctx,S,K,v,eye,part,ear,far,balances}=scene();
  v.inside=true;v.at=v.home;v.hidden=true;eye.traits=['anxious'];part.life.hobbies=['painting'];
  ear.position.z=3;ear.jobKey='joiner';
  const item=S.add(v.home,'crack',null,0,'world');
  const view=n=>K.list(n.id,{event:item.id});
  assert.deepEqual([v,eye,part,ear,far].map(n=>view(n)[0]?.intent),['repair','avoid','sketch','offer',undefined]);
  const plans=[];
  personalPlans(ctx,part,{}, {age:30,health:95,day:1,available:{}},personalEvidence(ctx,part),(...p)=>plans.push(p));
  assert.equal(plans[0][5][0].subject,'sketching');
  const s=checkStep(ctx,v,{kind:'street',choice:'crack'});assert.equal(s.target,item.id);
  assert.equal(checkStep(ctx,eye,s),null);
  v.inside=false;assert.equal(runAction(ctx,v,s).status,'failed');v.inside=true;
  v.plan=[{s:10,e:13,kind:'work'}];assert.equal(runAction(ctx,v,s).status,'failed');v.plan=[];
  balances.set(v.id,17);assert.equal(runAction(ctx,v,s).status,'failed');balances.set(v.id,90);
  assert.equal(balances.get('outside'),100);far.position.z=20;
  eye.position.z=30;
  S.remove(item);assert.ok(view(v).find(m=>m.version==='present').corrected);
  assert.match(view(v)[0].text,/has been repaired/);
  assert.deepEqual(view(eye).map(m=>[m.version,m.corrected]),[['present',false]]);
  assert.equal(view(far).length,0);
  const next=S.add(v.home,'crack',null,0,'world');
  assert.equal(runAction(ctx,v,s).status,'failed');assert.ok(S.get(next.id));
  assert.equal(runAction(ctx,v,{kind:'street',choice:'crack'}).status,'done');
  assert.equal(balances.get(v.id),72);assert.equal(balances.get('outside'),118);
  assert.equal(S.get(next.id),undefined);
});
