import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { init } from '../src/library/index.js';
import { makeNews } from '../src/activities/news.js';
import { createSave } from '../src/ui/save.js';
import { browserSlots } from '../src/ui/browser-slots.js';
import { Acts } from '../src/lives/ambitions-act.js';
import { BOOK_TITLES } from '../src/lives/ambitions-data.js';
import { Mind } from '../src/npc/mind.js';
import { finishingLibraryVisit, libraryTime } from '../src/library/visits.js';

async function reader(t) {
  const time={day:1,hour:11,worldSeconds:39600,clockString:()=> '11:00',serialize(){return {day:this.day}}};
  const pos={x:5,z:5};
  const ctx={time,bus:new EventEmitter(),debug:{},rng:{fork:()=>()=>0.2},
    world:{interiors:{library:{anchors:{computers:[pos]},bounds:{minX:0,maxX:10,minZ:0,maxZ:10}}}},
    player:{position:pos},npcs:{list:[],get:()=>null}};
  const lib=await init(ctx), L=ctx.debug.library.L;
  t.after(()=>lib.dropPending());
  assert.ok(lib.loans.issue().ok);
  return {ctx,lib,L};
}
const draft={title:'The ferry',category:'fiction',text:'I saw the ferry sail out. '.repeat(40)};
test('a library journey survives a random leisure change but never blocks duties, care or an urgent meal',()=>{
  const t={hour:16.1}, mind={ctx:{time:t},sys:{rnd:()=>.2},stats:{plans:0}};
  const visit={s:16,e:16.8,place:'library',kind:'leisure',act:'publishing my book'};
  const n={id:'jo',age:50,needs:{social:.1,hunger:.2,stress:.2},plan:[visit]};
  Mind.prototype.nudgeOffline.call(mind,n);
  assert.deepEqual(n.plan,[visit]);assert.ok(!libraryTime(n,16.8,17));
  assert.ok(finishingLibraryVisit(visit,{kind:'stroll'}));
  for(const kind of ['patient','errand','school','work','visit','sleep','eat'])
    assert.ok(!finishingLibraryVisit(visit,{kind}));
  assert.ok(!finishingLibraryVisit(visit,{kind:'home',act:'care'}));
  assert.ok(!finishingLibraryVisit({...visit,act:undefined},{kind:'stroll'}));
  n.needs.hunger=.92;Mind.prototype.nudgeOffline.call(mind,n);
  assert.ok(n.plan.some(b=>b.kind==='eat'));
  n.needs.hunger=.2;n.plan=[{...visit,act:undefined}];Mind.prototype.nudgeOffline.call(mind,n);
  assert.ok(n.plan.some(b=>b.kind==='pub'));
});
test('loading an older browser slot rewinds publications, borrowers and archive history together',async t=>{
  const {lib,L}=await reader(t);
  await L.store.save({id:'seed_pier',title:'The pier',seed:true,author:'A',pages:['An old pier.']});
  lib.saveManuscript(draft);
  const first=lib.serialize();
  const {book}=await lib.publishAtComputer(draft);
  assert.ok(lib.loans.borrow('player',book.id).ok);
  lib.read('player',book.id,1);
  await L.store.archive('seed_pier');
  const second=lib.serialize();
  lib.load(first);
  assert.equal(lib.get('seed_pier').title,'The pier');
  assert.equal(lib.archived().length,0);
  assert.ok(!lib.get(book.id));
  assert.equal(lib.manuscript().title,draft.title);
  assert.equal(lib.loans.status().loan,null);
  lib.load(second);
  assert.equal(lib.archived()[0].title,'The pier');
  assert.equal(lib.loans.status().loan.page,1);
  assert.equal(lib.get(book.id).pages.length,2);
  assert.equal(lib.get(book.id).readers.player,1);
  assert.ok(lib.loans.giveBack().ok);
  lib.load(second);
  assert.equal(lib.loans.status().loan.book,book.id);
  lib.load({state:{}}); // pre-snapshot saves retain the available shelf
  assert.ok(lib.get(book.id));
  assert.equal(lib.loans.status().loan,null);
});

test('if the server declines a save, the browser slot carries the shelf at the same instant as the loan',async t=>{
  const {ctx,lib,L}=await reader(t),ui={};
  const {book}=await lib.publishAtComputer(draft);
  assert.ok(lib.loans.borrow('player',book.id).ok);
  L.store.server=true;
  const slots=new Map();
  for(const [key,value] of Object.entries({
    location:{protocol:'http:'},localStorage:{getItem:()=>null,removeItem(){}},
    document:{createElement:()=>({}),querySelector:()=>null}
  })){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>descriptor?Object.defineProperty(globalThis,key,descriptor):delete globalThis[key]);
  }
  t.mock.method(globalThis,'setInterval',()=>0);
  t.mock.method(globalThis,'setTimeout',()=>0);
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    calls.push([url,JSON.parse(body)]);
    L.store.books.clear();
    return {ok:false};
  });
  t.mock.method(browserSlots,'write',async(id,meta,data)=>slots.set(id,JSON.parse(data)));
  ctx.settings={get:()=>0}; ctx.qp=(_,fallback)=>fallback;
  createSave(ctx,ui,{appendChild(){}});
  assert.equal(await ui.save('1'),'this browser');
  assert.equal(calls[0][1].snap.library,true);
  assert.equal(calls[0][1].library.shelf,undefined);
  assert.equal(slots.get('1').snap,undefined);
  lib.load(slots.get('1').library);
  assert.equal(lib.get(lib.loans.status().loan.book).title,draft.title);
  assert.equal(lib.onServer(),false);
  assert.equal(lib.canRestoreServer(),true);
  assert.ok((await lib.publishAtComputer({...draft,title:'Second ferry'})).ok);
  assert.equal(calls.length,1);
  assert.equal(lib.serialize().shelf.books.length,2);
});

test('completed notebooks require a real visit, awareness, valid card and twenty seated minutes before one copy appears',async t=>{
  const {ctx,lib,L}=await reader(t);
  const resident=id=>({id,name:id+' Jones',age:36,life:{},position:{x:40,z:40},
    plan:[{s:0,e:24,kind:'home'}],goalBlock:{kind:'home'},home:id+'-home'});
  const author=resident('Mali'), readerB=resident('Tom');
  ctx.npcs.list=[author,readerB];ctx.npcs.get=id=>ctx.npcs.list.find(n=>n.id===id);
  const outcome=[],published=[],trips=[];
  ctx.bus.on('library:studied',e=>outcome.push(e));
  ctx.bus.on('library:published',e=>published.push(e));
  ctx.lives={divert:(id,block)=>{trips.push({id,...block});return true}};
  const actions=new Acts({S:{ctx}});
  const goal={data:{pages:39},sessions:8};
  assert.equal(actions.finishBook(author,goal),'done');
  assert.ok(BOOK_TITLES.includes(goal.data.title));
  assert.equal(lib.awaitingSubmission(author.id),goal.data.title);
  assert.ok(lib.offerManuscript(author.id,{...goal.data,sessions:8}));
  assert.equal(Object.keys(L.state.manuscripts).length,1);
  lib.load(lib.serialize());
  function tick(seconds){
    ctx.time.simDt=2;ctx.time.worldSeconds+=seconds;ctx.time.hour=ctx.time.worldSeconds/3600;
    lib.update();
  }
  author.plan[0].kind='work';tick(2);assert.equal(trips.length,0);
  author.plan[0].kind='home';tick(901);
  assert.equal(trips[0].place,'library');
  assert.equal(trips[0].tag,'computer');
  tick(100);assert.equal(lib.byAuthor(author.id).length,0);
  Object.assign(author,{at:'library',inside:true,settled:true,goalBlock:{kind:'leisure'},
    spot:{x:5,z:5,kind:'seat',tag:'computer',place:'library'}});
  tick(1);tick(250);tick(949);
  assert.equal(lib.isAware(author.id),true);
  assert.equal(lib.byAuthor(author.id).length,0);
  tick(1);await new Promise(r=>setImmediate(r));tick(60);
  assert.equal(lib.awaitingSubmission(author.id),undefined);
  assert.equal(lib.loans.status(author.id).valid,true);
  assert.equal(published.length,1);
  const b=lib.byAuthor(author.id)[0];
  assert.equal(b.title,goal.data.title);
  assert.match(lib.get(b.id).pages.at(-1),/39 handwritten pages/);
  assert.ok(lib.offerManuscript(author.id,{...goal.data,sessions:8}));
  assert.equal(lib.awaitingSubmission(author.id),undefined);
  Object.assign(readerB,{at:'library',inside:true,settled:true});
  assert.ok(lib.loans.issue(readerB.id).ok);
  assert.ok(lib.loans.borrow(readerB.id,b.id).ok);
  assert.equal(lib.read('player',b.id),null);
  assert.equal(lib.loans.borrow('player',b.id).ok,false);
  readerB.at=readerB.home;tick(1);tick(300);
  assert.equal(lib.notebook(readerB.id).length,0);
  lib.load(lib.serialize());tick(300);tick(300);tick(300);
  assert.equal(lib.notebook(readerB.id)[0].title,b.title);
  assert.equal(lib.notebook(readerB.id)[0].author,author.name);
  assert.equal(outcome.filter(e=>e.reader===readerB.id).length,1);
  assert.equal(lib.loans.giveBack(readerB.id).ok,false);
  readerB.at='library';assert.ok(lib.loans.giveBack(readerB.id).ok);
  assert.ok(lib.loans.borrow('player',b.id).ok);
});
test('an unfinished draft stays private after a time jump',async t=>{
  const {ctx,lib,L}=await reader(t);
  L.state.drafts.a={authorId:'a',id:'unfinished',title:'Just a start',started:1,target:8,pages:['First','Second','Third']};
  ctx.time.day=26;ctx.bus.emit('time:day',{day:26});
  await lib.settled();assert.equal(lib.drafts().length,1);assert.ok(!lib.get('unfinished'));
});
test('an interrupted staff decision retains the author’s work and does not evict a second title',async t=>{
  const {ctx,lib,L}=await reader(t);
  const staff={id:'staff',at:'home',first:'Jan',name:'Jan',jobKey:'librarian'};
  ctx.npcs={list:[staff],get:id=>id==='staff'?staff:null};
  ctx.lives={staff:()=>[staff]};
  const old={id:'old',title:'My crossing',category:'fiction',author:'Anna',authorId:'player',published:{day:1},pages:['The only copy.']};
  for(let i=0;i<100;i++)await L.store.save({...old,id:'old'+i,title:'A crossing '+i,published:{day:i?9:1}});
  ctx.time.day=9;
  const incoming={...old,id:'new',title:'A longer voyage'};
  L.curate.request(incoming);assert.equal(L.curate.active,null);assert.equal(lib.pending().length,1);
  staff.at='library';ctx.time.worldSeconds+=500;L.curate.tick();assert.ok(L.curate.active);
  let done;ctx.brain={decide:()=>new Promise(r=>done=r)};
  const pending=L.curate.resolve();
  L.curate.tick();assert.equal(L.curate.active,null);assert.equal(lib.pending().length,1);
  const saved=lib.serialize();
  lib.beginLoad();lib.load(saved);lib.endLoad();
  done(null);await pending;
  assert.ok(lib.get('old0'));assert.ok(!lib.get('new'));assert.equal(lib.pending().length,1);
  ctx.brain=null;L.curate.tick();await L.curate.resolve();
  assert.ok(lib.get('new'));assert.equal(lib.pending().length,0);assert.equal(lib.archived().length,1);
  const after=lib.serialize();lib.load(after);assert.equal(lib.reference('old0').pages[0],old.pages[0]);
  assert.ok(!lib.loans.borrow('player','old0').ok);
  ctx.player.position={x:22,z:5};assert.ok(!lib.reference('old0'));
});
test('a rejected archive leaves the original title readable and no false archival record', async t=>{
  const {lib,L}=await reader(t);
  const {book}=await lib.publishAtComputer(draft);
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;L.store.server=false;});
  globalThis.fetch=async()=>({ok:false,status:503});
  L.store.server=true;
  assert.equal(await L.store.archive(book.id),false);
  assert.equal(lib.get(book.id).title,draft.title);
  assert.equal(lib.referenceList().length,0);
  assert.equal(lib.archived().length,0);
});
test('a delayed response cannot publish after a writer leaves or incorporate private memories',async t=>{
  const {lib,L,ctx}=await reader(t);
  const npc={id:'jo',name:'Jo',age:41,job:'fisher',persona:{want:'writing a sea story',worry:'private worries',backstory:'private family history'},
    traits:['bookish'],position:{x:5,z:5},inside:true,at:'library',settled:true,hidden:true,
    spot:{x:5,z:5,place:'library',tag:'computer',kind:'seat'},memory:[{text:'A private conversation'}]};
  ctx.npcs={list:[npc],get:id=>id===npc.id?npc:null};
  ctx.town={rural:{s:{log:[{actor:npc.id,text:'Private delivery details'}]}}};
  L.state.aware[npc.id]={via:'poster'};assert.ok(lib.loans.issue(npc.id).ok);
  let done;
  ctx.brain={online:true,decide:async()=>({answers:{write:{noul:1}}}),ask:()=>new Promise(r=>done=r)};
  const task=L.press.session(npc);
  await new Promise(r=>setImmediate(r));
  assert.doesNotMatch(JSON.stringify(L.press.lastPrompt),/private/i);
  assert.match(L.press.lastPrompt.system,/writing a sea story/);
  npc.at='home';npc.spot=null;
  done({text:'TITLE: Home before high tide\nBLURB: A trip\n===\n'+'The waves filled the harbour. '.repeat(25)+'THE END'});
  assert.equal(await task,'left the computer');
  assert.equal(lib.byAuthor(npc.id).length,0);
});
