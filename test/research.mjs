import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Agency } from '../src/town/agency.js';
import { affinity, append, begin, fade } from '../src/town/research-journal.js';
import { available, reserve, progress, release } from '../src/town/research-plan.js';
import { DAY, hash } from '../src/town/util.js';
import { patchPlan } from '../src/npc/schedule.js';

function village(){
  const n={id:'npc_1',name:'Beth Owens',age:28,role:'townsfolk',position:{x:1,z:1},at:'park',
    life:{health:1},traits:['bookish','kind'],rel:new Map(),needs:{energy:.8},settled:true,
    plan:[{s:0,e:14,place:'park',kind:'leisure'},{s:14,e:20,place:'bakery',kind:'work'},
      {s:20,e:24,place:'flat',kind:'sleep'}]};
  const time={day:1,worldSeconds:36000,hour:10,daylight:1};
  const trips=[],reads=[];
  const ctx={time,bus:new EventEmitter(),town:{},layout:{placePos:()=>({x:3,z:1})},
    world:{interiors:{school:{spots:[{tag:'playground',group:4,play:{x:1,z:1}}]}},isIndoors:()=>null},
    npcs:{get:id=>id===n.id?n:null,list:[n]},awareness:{sense:()=>'seen'},
    minds:{knowledge:{list:()=>[]}},lives:{divert(id,b){
      n.plan=patchPlan(n.plan,b.from,b.until,b.kind,b.place,{act:b.reason,tag:b.tag});
      trips.push(b);return true;
    }}};
  const book={permanent:true,id:'ref_field_birds',title:'Birds',pages:['A robin may return to the same territory.']};
  ctx.library={get:id=>id===book.id?book:null,loans:{open:()=>true,due:()=>false,canRead:()=>true},
    read(who,id,page){reads.push({who,id,page});return {id,page,text:book.pages[page]};},pending:()=>[],archived:()=>[]};
  const agency=ctx.town.agency=new Agency(ctx);
  const advance=seconds=>{
    time.worldSeconds+=seconds;time.day=1+Math.floor(time.worldSeconds/DAY);
    time.hour=time.worldSeconds%DAY/3600;
  };
  const person=()=>agency.person(n.id);
  const tick=()=>agency.research.tick(n,person(),hash(n.id+'/research')%3);
  return {n,ctx,time,advance,person,tick,agency,trips,reads};
}

function bird(place='park',day=1){
  const id='songbird/'+place;
  return {title:'Robins',id,topic:'birds',place,
    note:{event:'field/'+id+'/'+day,text:'A robin at the gate.',source:'self',mode:'seen',place}};
}
function start(v,c=bird()){
  const {ctx,n,person,agency}=v;
  const r=person();
  const s=begin(ctx,n,r,c);
  assert.ok(s);
  assert.ok(agency.research.solved(ctx,n,s,c.note));
  return s;
}

test('private school experience and learning survive birthdays without assigning adult actions',()=>{
  const {n,ctx,advance,person,tick,agency,trips,reads,time}=village();
  n.age=5;n.at='school';n.inside=true;n.spot={tag:'playground'};n.goalBlock={act:'lunch'};
  n.plan=[{s:0,e:24,kind:'school',place:'school'}];
  advance(7200);
  tick();
  const a=person().research?.[0];
  assert.equal(a?.id,'songbird/school');assert.equal(a.origin.age,5);assert.ok(a.origin.private);
  const origin={...a.origin};
  assert.equal(a.visits,1);
  tick();assert.equal(a.visits,1);
  n.age=13;advance(DAY*100);
  n.at='library';n.spot={tag:'reading'};n.goalBlock={};n.plan=[{s:0,e:24,kind:'leisure',place:'library'}];
  ctx.world.isIndoors=()=>n.inside?'library':null;
  tick();assert.equal(a.phase,'dormant');
  advance(600);tick();assert.equal(reads.length,0);
  n.inside=false;advance(600);tick();assert.equal(reads.length,0);
  n.inside=true;advance(600);tick();advance(600);tick();advance(600);tick();
  assert.equal(reads.length,1);assert.ok(a.study.private);assert.equal(a.study.age,13);
  assert.equal(a.resumed,time.worldSeconds);assert.equal(a.readings,1);
  assert.equal(a.days,2);assert.equal(a.expertise,15);assert.equal(a.ambition,undefined);
  assert.equal(trips.length,0);assert.equal(a.peers.length,0);
  agency.load(JSON.parse(JSON.stringify(agency.serialize())));
  n.age=18;advance(DAY*100);tick();
  const grown=person().research.find(s=>s.id===a.id);
  assert.deepEqual(grown.origin,origin);assert.equal(grown.expertise,15);
  assert.equal(grown.phase,'dormant');assert.equal(grown.readings,1);
  assert.equal(agency.research.solved(ctx,n,grown,{event:'fresh-study',mode:'read',source:'ref_field_birds',
    text:'I compared a new entry to my childhood note.'}).age,18);
  assert.notEqual(grown.phase,'dormant');assert.equal(grown.days,3);
  assert.equal(grown.origin.private,true);assert.equal(grown.notes[0].private,undefined);
  assert.equal(trips.length,0);
});

test('a claim alone cannot start research, a personal enquiry can motivate it',()=>{
  const {ctx,n,person}=village(),c=bird();
  const r=person(),score=affinity(n,r,c).score;
  c.note.lead='check/one';
  r.inquiry={result:{event:'check/one'}};
  assert.ok(affinity(n,r,c).score>score);
  c.note.mode='heard';assert.equal(begin(ctx,n,r,c),undefined);
  c.note.mode='seen';c.note.private=true;assert.equal(begin(ctx,n,r,c),undefined);
  assert.equal(r.research,undefined);
});

test('notes turn over without forgetting the source, expertise, study, risk or publication',()=>{
  const v=village(),s=start(v),{ctx,advance}=v;
  const reading={event:'read-one',mode:'read',source:'book',text:'One page.'};
  append(ctx,s,reading);
  append(ctx,s,{mode:'published',event:'library/book',text:'Shelved.',book:'book'});
  append(ctx,s,{mode:'seen',event:'notice',text:'A proposal.',threat:true});
  const xp=s.expertise;
  for(let i=0;i<18;i++){
    advance(DAY);
    append(ctx,s,{mode:'heard',event:'hear/'+i,text:'An inconclusive report.'});
  }
  assert.equal(s.notes.length,10);assert.equal(s.origin.event,bird().note.event);
  assert.equal(s.publication.book,'book');assert.equal(s.study.event,'read-one');assert.ok(s.risk.threat);
  assert.equal(append(ctx,s,reading),undefined);
  assert.equal(append(ctx,s,bird().note),undefined);
  assert.equal(s.expertise,xp);assert.equal(s.days,1);
  for(let i=0;i<100;i++){advance(DAY);append(ctx,s,{...bird('park',i+2).note,version:'distinct-'+i});}
  assert.ok(s.keys.length<=80);assert.ok(s.expertise<=100);assert.equal(s.phase,'expert');
  advance(600*DAY);fade(s,ctx.time.worldSeconds);
  assert.equal(s.phase,'dormant');assert.equal(s.expertise,100);
  assert.equal(append(ctx,s,reading),undefined);
});

test('returning to the same foraging robin adds visits, not mastery',()=>{
  const v=village(),s=start(v);
  for(let i=2;i<=30;i++){
    v.advance(DAY);
    append(v.ctx,s,bird('park',i).note);
  }
  assert.equal(s.visits,30);assert.equal(s.days,30);assert.equal(s.expertise,18);
  assert.equal(s.phase,'exploring');
});

test('research reservations fit free time, respect protected activities and restore only unused time',()=>{
  const v=village(),s=start(v),{ctx,n,trips,advance}=v;
  const c={place:'library',action:'study'};
  const original=n.plan.map(b=>({...b}));
  for(const key of ['caring','sick','patient']){
    n.life.today={[key]:true};
    assert.equal(available(ctx,n),0);
  }
  n.life.today={};
  for(const place of ['school','home','hospital','vet'])assert.ok(!reserve(ctx,n,s,{...c,place},'local'));
  n.plan[0].act='hosting';
  assert.ok(!reserve(ctx,n,s,c,'local'));delete n.plan[0].act;
  ctx.layout.placePos=()=>({x:2000,z:0});
  assert.ok(!reserve(ctx,n,s,c,'local'));
  ctx.layout.placePos=()=>({x:10,z:1});
  assert.ok(reserve(ctx,n,s,c,'local'));assert.equal(trips.length,1);
  assert.deepEqual(n.plan.at(-1),original.at(-1));
  assert.deepEqual(n.plan.find(b=>b.kind==='work'),original[1]);
  n.plan=patchPlan(n.plan,10.1,10.3,'work','cafe');advance(600);
  v.tick();
  assert.equal(s.plan.status,'interrupted');assert.equal(s.readings,0);
  assert.equal(n.plan.find(b=>b.s===10.1).place,'cafe');
  assert.equal(n.plan.find(b=>b.s<=10.5&&b.e>10.5).place,'park');
});

test('a study session requires continuous physical presence, no growth during a suspended slot',()=>{
  const v=village(),s=start(v),{ctx,n,advance,agency,reads}=v;
  assert.ok(reserve(ctx,n,s,{action:'study',place:'library'},'local'));
  n.at='library';n.inside=true;
  advance(600);assert.equal(progress(ctx,n,s.plan),undefined);
  assert.equal(s.plan.since,undefined);
  ctx.world.isIndoors=()=>'library';
  advance(600);v.tick();assert.ok(s.plan.since);
  agency.load(agency.serialize());
  advance(DAY);v.tick();
  const saved=v.person().research[0];
  assert.equal(saved.plan.status,'interrupted');assert.equal(saved.readings,0);
  assert.deepEqual(reads,[]);assert.equal(saved.expertise,6);
});

test('a library bus journey remains in progress until arrival, never credited as study',()=>{
  const v=village(),s=start(v),{ctx,n,advance,reads}=v;
  assert.ok(reserve(ctx,n,s,{action:'study',place:'library'},'local'));
  n.goal={place:'library',block:n.plan.find(b=>b.act==='research')};
  n.onBus=true;n.hidden=true;
  advance(600);v.tick();
  assert.equal(s.plan.status,'travelling');assert.equal(s.plan.since,undefined);
  n.onBus=false;n.hidden=false;n.at='library';n.inside=true;
  ctx.world.isIndoors=()=>'library';
  advance(600);v.tick();assert.equal(s.plan.status,'working');
  advance(600);v.tick();assert.equal(reads.length,0);
  advance(600);v.tick();assert.equal(s.plan.status,'done');assert.equal(reads.length,1);
});

test('a phone gesture does not cancel the journey and occupied minutes cannot become study credit',()=>{
  const v=village(),s=start(v),{ctx,n,advance,reads}=v;
  assert.ok(reserve(ctx,n,s,{action:'study',place:'library'},'local'));
  n.onPhone=true;
  advance(600);v.tick();assert.equal(s.plan.status,'travelling');
  n.onPhone=false;n.at='library';n.inside=true;ctx.world.isIndoors=()=>'library';
  advance(600);v.tick();assert.ok(s.plan.since);
  n.onPhone=true;advance(600);v.tick();assert.equal(s.plan.since,undefined);
  n.onPhone=false;advance(600);v.tick();assert.equal(reads.length,0);
  advance(600);v.tick();assert.equal(reads.length,0);
  advance(600);v.tick();assert.equal(s.plan.status,'interrupted');
  assert.equal(s.plan.code,'short');assert.equal(reads.length,0);
});

test('an interrupted young reader returns to the same subject on an existing visit after a load',()=>{
  const v=village(),{ctx,n,advance,person,agency,tick,reads,trips}=v;
  const s=start(v);n.age=12;n.at='library';n.inside=true;
  n.plan=[{s:0,e:24,kind:'leisure',place:'library'}];
  ctx.world.isIndoors=()=>'library';
  tick();advance(600);tick();n.inside=false;advance(600);tick();
  assert.ok(s.bookmark.private);assert.equal(s.readings,0);
  // Another readable subject becomes first in the ordinary list.
  const other={...structuredClone(s),id:'songbird/school',bookmark:undefined};
  person().research.unshift(other);
  agency.load(JSON.parse(JSON.stringify(agency.serialize())));
  advance(DAY);n.age=13;n.inside=true;
  tick();advance(600);tick();assert.equal(reads.length,0);
  advance(600);tick();
  const saved=person().research.find(a=>a.id===s.id);
  assert.equal(reads.length,1);assert.equal(saved.study.private,true);
  assert.equal(saved.bookmark.finished,saved.study.t);
  assert.equal(person().research[0].readings,0);
  assert.equal(trips.length,0);assert.equal(person().setbacks,undefined);
});

test('catch-up releases a booked retry without awarding a page or leaving a phantom trip',()=>{
  const v=village(),s=start(v),{ctx,n,advance,reads,agency,person}=v;
  assert.ok(reserve(ctx,n,s,{action:'study',place:'library'},'local'));
  n.plan=patchPlan(n.plan,10.1,10.3,'work','cafe');advance(600);v.tick();
  const P=agency.persistence,row=P.pending(n,s.plan.obstacle);
  advance(2400);
  const choices=P.options(n,row);
  assert.ok(choices.some(x=>x.action==='retry'));
  P.apply(n,row,choices,{key:'retry'});
  assert.equal(row.state,'started');
  ctx.catchingUp=true;advance(600);
  v.tick();
  assert.equal(row.state,'waiting');assert.equal(row.attempts,1);
  assert.equal(row.code,'away');assert.equal(s.plan.status,'interrupted');
  assert.equal(reads.length,0);assert.equal(person().setbacks.length,1);
});

test('a real choice call can reserve time, but a returned answer cannot outrank work or cross saves',async()=>{
  for(const scenario of ['plan','work','reload','late']){
    const v=village(),s=start(v),{ctx,n,advance,agency,trips}=v;
    const R=agency.research;
    let reply;
    ctx.life={jev:{available:true}};
    ctx.npcs.choose=(who,kind,q)=>{
      assert.equal(who,n);assert.equal(kind,'research');assert.ok(q.options.defer);
      assert.equal(q.state.subject,s.title);
      return new Promise(resolve=>{reply=resolve;});
    };
    R.choose(n,v.person(),s,[{action:'study',place:'library',cost:60,reason:'Look up birds.'}],120);
    assert.equal(trips.length,0);assert.equal(agency.counters.researchCalls,1);
    if(scenario==='work')n.plan[0].kind='work';
    if(scenario==='reload')agency.load(agency.serialize());
    advance(scenario==='late'?1250:600);
    reply({key:'study',src:'jev',conf:.73});await Promise.resolve();
    v.tick();
    if(scenario==='plan'){
      assert.equal(trips.length,1);assert.equal(s.plan.source,'jev');assert.equal(s.plan.confidence,.73);
      assert.equal(s.plan.status,'travelling');
    }else assert.equal(trips.length,0);
    assert.equal(s.readings,0);
  }
});
