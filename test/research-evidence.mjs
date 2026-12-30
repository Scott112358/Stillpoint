import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { parcels } from '../src/core/woodland.js';
import { songbird, playgroundBird } from '../src/core/songbird.js';
import { Land } from '../src/town/land.js';
import { Awareness } from '../src/town/awareness.js';
import { makeU } from '../src/town/util.js';
import { append } from '../src/town/research-journal.js';
import { discover, observe, readResearch, canRead, publishResearch, canPublish, habitatRisk,
  researchTitle } from '../src/town/research-evidence.js';
import { init } from '../src/library/index.js';
import { options } from '../src/town/research-plan.js';

const p=parcels[0];
function world(){
  const n={id:'sam',name:'Sam',age:34,role:'townsfolk',jobKey:'retired',plan:[],life:{},traits:[],
    at:p.id,position:{...p.gate},settled:true,yaw:Math.PI,rel:new Map()};
  const time={day:1,hour:10,daylight:1,simDt:2,worldSeconds:36000,clockString:()=>'10:00'};
  const desk={x:4,z:4},bounds={minX:0,minZ:0,maxX:10,maxZ:10};
  const ctx={time,layout,debug:{},bus:new EventEmitter(),player:{position:{x:200,z:200}},
    rng:{fork:()=>()=>.6},world:{weather:'clear',interiors:{library:{bounds,anchors:{computers:[desk],counter:desk,shelves:[]}}},
      isIndoors:(x,z)=>x>0&&x<10&&z>0&&z<10?'library':null},
    npcs:{list:[n],get:id=>id===n.id?n:null},minds:{add(){}},town:{society:{state:{variant:11}}},
    lives:{service:()=>({open:true})}};
  ctx.awareness=new Awareness(ctx);
  const land=ctx.town.land=new Land({U:makeU(ctx)});
  const advance=(seconds=86400)=>{
    time.worldSeconds+=seconds;time.day=Math.floor(time.worldSeconds/86400)+1;
    time.hour=(time.worldSeconds%86400)/3600;
  };
  const enter=(tag='reading')=>{
    n.position={...desk};n.inside=true;n.at='library';n.animMode='sit';
    n.goalBlock={kind:'leisure',act:'research',place:'library',tag};
    n.spot={...desk,tag,place:'library',kind:'seat'};
  };
  return {ctx,n,land,advance,enter};
}
function record(ctx,f){
  const {note,...meta}=f;
  const s={...meta,notes:[],keys:[],interest:25,expertise:0,readings:0,publications:0,visits:0,days:0};
  assert.ok(append(ctx,s,note));
  return s;
}
const first=(ctx,n)=>discover(ctx,n).find(x=>x.id==='songbird/'+p.id);

test('a seeded living bird at one actual gate, with visibility, regrowth and time checks',()=>{
  const {ctx,n,land,advance}=world();
  const b=songbird(ctx,p),f=first(ctx,n);
  assert.equal(f.note.species,b.species);
  assert.equal(f.note.version,b.mode);
  assert.equal(researchTitle(ctx,f),f.title);
  assert.equal(researchTitle(ctx,{...f,title:'Private message'}),undefined);
  const s=record(ctx,f);
  assert.equal(observe(ctx,n,s),undefined);
  advance();
  const next=observe(ctx,n,s);
  assert.equal(next.species,b.species);
  assert.notEqual(next.event,s.origin.event);
  assert.ok(append(ctx,s,next));assert.equal(s.visits,2);
  for(const key of ['hold','paused']){
    ctx.time[key]=true;assert.deepEqual(discover(ctx,n),[]);ctx.time[key]=false;
  }
  n.position={x:400,z:400};assert.equal(first(ctx,n),undefined);
  n.position={...p.gate};ctx.world.weather='storm';assert.equal(first(ctx,n),undefined);
  ctx.world.weather='clear';ctx.time.daylight=0;assert.equal(first(ctx,n),undefined);
  ctx.time.daylight=1;
  const lot=land.get(p.id);lot.use='forestry';
  for(const t of p.trees)lot.cuts[t.index]={planted:ctx.time.day};
  assert.equal(songbird(ctx,p),undefined);assert.equal(first(ctx,n),undefined);
  advance(14*86400);assert.equal(first(ctx,n).note.species,b.species);
  const awareness=ctx.awareness;ctx.awareness={sense:()=>null};
  assert.equal(first(ctx,n),undefined);ctx.awareness=awareness;
  lot.stage='building';lot.use='school';assert.equal(first(ctx,n),undefined);
});

test('a notice needs a previously observed habitat and the same parcel, use, date and line of sight',()=>{
  const {ctx,n,land}=world();
  const s=record(ctx,first(ctx,n));
  land.s.pending={id:'wood_3',day:1,use:'sawmill'};
  assert.equal(observe(ctx,n,s),undefined);
  Object.assign(land.s.pending,{id:p.id,use:'reserve'});
  assert.equal(observe(ctx,n,s),undefined);
  land.s.pending.use='sawmill';
  n.position={...parcels[2].gate};assert.equal(observe(ctx,n,s),undefined);
  n.position={...p.gate};
  const a=observe(ctx,n,s);
  assert.ok(a.threat);assert.match(a.text,/Elder Bank.*sawmill.*could/);
  assert.ok(append(ctx,s,a));assert.equal(habitatRisk(ctx,s),true);
  assert.equal(observe(ctx,n,s),undefined);
  assert.equal(habitatRisk(ctx,structuredClone(s)),true);
  land.s.pending.id='wood_3';assert.equal(habitatRisk(ctx,s),false);
  const end=observe(ctx,n,s);assert.equal(end.threat,false);assert.ok(append(ctx,s,end));
  assert.equal(habitatRisk(ctx,s),false);
});

test('a pupil can watch the real lunchtime robin without a new trip or contact',()=>{
  const {ctx,n}=world();
  ctx.world.interiors.school={spots:[{tag:'playground',group:4,play:{x:20,z:20}}]};
  const b=playgroundBird(ctx);
  Object.assign(n,{age:8,position:{...b.position},inside:true,at:'school',goalBlock:{act:'lunch'},spot:{tag:'playground'}});
  assert.equal(discover(ctx,n)[0].title,'The robin in the playground');
  n.goalBlock.act='lesson';assert.equal(discover(ctx,n).length,0);
  n.goalBlock.act='lunch';n.age=4;assert.equal(discover(ctx,n).length,0);
  n.age=9;n.position={x:220,z:200};assert.equal(discover(ctx,n).length,0);
});

test('real circulation, page history, computer time, publication and a reload never award a second submission',async t=>{
  const {ctx,n,enter,advance}=world(),s=record(ctx,first(ctx,n));
  const L=await init(ctx);t.after(()=>L.dropPending());
  assert.equal(readResearch(ctx,n,s),undefined);assert.equal(canPublish(ctx,n,s),false);
  advance();append(ctx,s,observe(ctx,n,s));
  enter();L.update();advance(1200);L.update();
  assert.equal(L.notebook(n.id).length,0);
  assert.equal(canRead(ctx,n,s),true);
  ctx.lives.service=()=>({open:false});assert.equal(readResearch(ctx,n,s),undefined);
  ctx.lives.service=()=>({open:true});
  assert.equal(L.loans.issue(n.id).ok,true);
  assert.equal(L.loans.borrow(n.id,'ref_field_birds').ok,true);
  const alternate=readResearch(ctx,n,s);
  assert.equal(alternate.book,'ref_forest_planning');
  assert.equal(L.loans.giveBack(n.id).ok,true);
  const a=readResearch(ctx,n,s);
  assert.equal(a.book,'ref_field_birds');assert.equal(a.page,0);
  assert.ok(append(ctx,s,a));assert.equal(L.get(a.book).readers[n.id],2);
  assert.equal(readResearch(ctx,n,s),undefined);assert.equal(L.notebook(n.id).length,0);
  assert.equal(canPublish(ctx,n,s),true);
  for(const change of [x=>x.origin.private=true,x=>x.study.private=true,x=>x.title='My household records']){
    const suspect=structuredClone(s);change(suspect);assert.equal(canPublish(ctx,n,suspect),false);
  }
  assert.equal(publishResearch(ctx,n,s),undefined);
  enter('computer');L.update();advance(300);L.update();
  assert.equal(L.isAware(n.id),true);
  assert.equal(publishResearch(ctx,n,s),undefined);
  advance(900);L.update();assert.equal(L.computerReady(n),true);
  const sent=publishResearch(ctx,n,s);assert.equal(sent.mode,'submitted');
  assert.ok(append(ctx,s,sent));assert.equal(publishResearch(ctx,n,s),undefined);
  assert.ok(!discover(ctx,n,[s]).some(c=>c.note.mode==='published'));
  await L.settled();
  const book=L.get(sent.book);
  assert.equal(book.authorId,n.id);assert.match(book.pages[1],/Day 1.*Day 2/s);
  assert.match(book.pages[0],/2 different days.*same individual/);
  assert.match(book.pages.at(-1),/Five Minutes by the Gate.*page 1/);
  assert.equal(L.byAuthor(n.id).length,1);
  const saved=L.serialize();L.load(saved);
  const restored=structuredClone(s);
  const pub=discover(ctx,n,[restored]).find(c=>c.note.mode==='published');
  assert.ok(pub);assert.ok(append(ctx,restored,pub.note));
  assert.equal(restored.publications,1);
  assert.ok(!discover(ctx,n,[restored]).some(c=>c.note.mode==='published'));
  assert.equal(publishResearch(ctx,n,restored),undefined);
});

test('actual local landmarks, prices, equipment, civic notices and sky all have matched studies',async t=>{
  const {ctx,n,enter}=world(),L=await init(ctx);t.after(()=>L.dropPending());
  const all=[];
  function take(topic){
    const f=discover(ctx,n).find(row=>row.topic===topic);
    assert.ok(f,topic);
    assert.equal(researchTitle(ctx,f),f.title);
    all.push(record(ctx,f));
  }
  n.position={...layout.place('church').entrance};take('architecture');
  ctx.world.sunElevation=30;ctx.world.sunDir={x:0,y:.5,z:-.86};
  n.at='park';n.position={...layout.place('park').center};take('astronomy');
  ctx.world.weather='fog';assert.equal(discover(ctx,n).some(f=>f.topic==='astronomy'),false);
  ctx.town.rural={vehicles:()=>[{kind:'tractor',...n.position,moving:true}]};take('machinery');
  enter();take('history');
  const room=ctx.world.isIndoors;
  n.at='townhall';ctx.world.isIndoors=()=>n.at;
  ctx.town.election={current:()=>({phase:'polling',pollDay:1})};take('politics');
  n.at='bakery';
  ctx.econ={isOpen:()=>true,shops:{bakery:{title:'Rise Bakery',player:true,items:[['bread']]}},
    goods:{bread:{name:'Bread'}},price:()=>1.5};
  ctx.minds.knowledge={list:()=>[{source:'self',mode:'seen',kind:'inspection',item:'bread',place:'bakery',
    t:ctx.time.worldSeconds,event:'check/bakery/bread/55'}]};
  take('economics');assert.equal(all.at(-1).origin.lead,'check/bakery/bread/55');
  ctx.world.isIndoors=room;enter();
  const books=all.map(s=>readResearch(ctx,n,s)?.book);
  assert.deepEqual(books,['ref_field_facades','ref_field_sky','ref_recipe_sow','ref_story_seats','ref_village_mayor','ref_village_prices']);
});

test('planning requires awareness of the Press, failed submission can be retried, pending work cannot',async t=>{
  const {ctx,n,enter,advance}=world(),s=record(ctx,first(ctx,n));
  const L=await init(ctx);t.after(()=>L.dropPending());
  advance();append(ctx,s,observe(ctx,n,s));enter();L.update();
  assert.ok(append(ctx,s,readResearch(ctx,n,s)));
  const choices=()=>options(ctx,n,s,200).map(c=>c.action);
  assert.ok(!choices().includes('publish'));
  advance(1200);L.update();assert.equal(L.stats().presence.rolls,1);
  enter('computer');L.update();advance(1200);L.update();
  assert.equal(L.isAware(n.id),true);
  assert.ok(choices().includes('publish'));
  const offer=L.offerCopy;
  L.offerCopy=()=>Promise.resolve({ok:false,why:'server error'});
  assert.ok(append(ctx,s,publishResearch(ctx,n,s)));
  const restored=structuredClone(s);
  assert.equal(canPublish(ctx,n,s),false);
  await Promise.resolve();discover(ctx,n,[s]);
  assert.equal(s.submission.failed,true);assert.ok(canPublish(ctx,n,s));
  assert.equal(restored.submission.failed,undefined);
  advance(650);discover(ctx,n,[restored]);
  assert.equal(restored.submission.failed,true);
  const pending=L.pending;
  L.pending=()=>[{id:restored.submission.book}];
  assert.equal(canPublish(ctx,n,restored),false);
  L.pending=pending;L.offerCopy=offer;
  assert.ok(append(ctx,s,publishResearch(ctx,n,s)));
  await L.settled();
  assert.ok(discover(ctx,n,[s]).some(c=>c.note.mode==='published'));
  assert.equal(L.byAuthor(n.id).length,1);
});

test('a councillor may weigh a personally observed habitat in the actual vote, without a veto',async()=>{
  const {village}=await import('./joint-fixture.mjs');
  const {hash}=await import('../src/town/util.js');
  const {ctx,list,time,ledger}=village(),T=ctx.town;
  const n=list[1],cash=ledger.audit().grand;
  T.U=makeU(ctx);T.rural={s:{}};
  T.election={board:()=>({term:1,members:list.slice(1).map(a=>({id:a.id}))})};
  const L=T.land=new Land(T);ctx.awareness=new Awareness(ctx);
  Object.assign(n,{inside:false,at:p.id,position:p.gate});
  const s=record(ctx,first(ctx,n));
  T.agency={of:id=>id===n.id?{research:[s]}:undefined};
  assert.ok(L.propose(p.id,list[0],'sawmill'));
  assert.ok(append(ctx,s,observe(ctx,n,s)));
  time(2);
  const options=[];
  ctx.econ.decide=rows=>options.push(rows);
  function result(low,high){
    for(let seed=0;seed<2000;seed++){
      const roll=hash([2,p.id,n.id,seed])%100;
      if(roll<low||roll>=high)continue;
      L.s.seed=seed;delete L.s.pending.asked;L.vote();
      const rows=options.at(-1);
      assert.equal(rows.find(r=>r.n===list[2]).details.ownHabitatStudy,undefined);
      return rows.find(r=>r.n===n);
    }
    assert.fail('No vote in expected band');
  }
  const informed=result(60,70);
  assert.equal(informed.fallback,'no');
  assert.deepEqual(informed.details.ownHabitatStudy,{topic:'birds',observedDay:1,noticeDay:1});
  assert.equal(result(0,60).fallback,'yes');
  s.origin.private=true;
  const unaware=result(60,70);
  assert.equal(unaware.details.ownHabitatStudy,undefined);assert.equal(unaware.fallback,'yes');
  assert.equal(ledger.audit().grand,cash);assert.equal(ledger.audit().drift,0);
});

test('architectural returns need another observable feature, not a new date on the same sketch',()=>{
  const {ctx,n,advance}=world();
  ctx.world.isIndoors=()=> 'station';
  Object.assign(n,{at:'station',inside:true,position:{x:20,z:20},yaw:0});
  ctx.world.interiors.station={spots:[]};
  const first=discover(ctx,n).find(f=>f.topic==='architecture');
  const s=record(ctx,first);advance();
  assert.equal(observe(ctx,n,s),undefined);
  const seats=ctx.world.interiors.station.spots;
  seats.push({x:20,z:30,kind:'seat'},{x:21,z:30,kind:'seat'});
  assert.equal(observe(ctx,n,s),undefined);
  for(const a of seats)a.z=22;
  const detail=observe(ctx,n,s);
  assert.match(detail.text,/two visible seats.*1\.0 metres/);
  append(ctx,s,detail);advance();
  assert.equal(observe(ctx,n,s),undefined);
});
