import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { init } from '../src/library/index.js';
import { editions } from '../src/library/catalogue.js';
import { learning } from '../src/town/market-learning.js';
import { CAT_IDS, MAX_BOOKS, MAX_PAGES } from '../src/library/categories.js';
import { JOBS } from '../src/npc/jobs.js';
import { TRADES } from '../src/econ/trades.js';
import { interest } from '../src/econ/education-placements.js';
import { Enterprise } from '../src/econ/enterprise.js';
import { recipes } from '../src/rural/recipes.js';
import { equipment } from '../src/town/joint-assets.js';
import { Agency } from '../src/town/agency.js';
import { promptFor,readProposal,situation } from '../src/town/agency-ideas.js';
import * as layout from '../src/core/layout.js';

async function fixture(t){
  const time={simDt:2,day:1,hour:10,worldSeconds:36000,clockString:()=>'10:00'};
  const bounds={minX:0,minZ:0,maxX:10,maxZ:10},counter={x:4,z:4};
  const n={name:'Sam',id:'sam',age:29,role:'townsfolk',position:{x:5,z:5},jobKey:'jobless',
    traits:['bookish'],life:{hobbies:['gardening']},at:'library',home:'flat',settled:true,inside:true,plan:[],rel:new Map()};
  const calls=[],memory=[];
  const ctx={time,town:{},layout,debug:{},bus:new EventEmitter(),player:{position:{...counter},name:'Jan'},
    rng:{fork:()=>()=>.6},world:{interiors:{library:{bounds,anchors:{computers:[counter],counter,shelves:[]}}}},
    npcs:{list:[n],get:id=>id===n.id?n:null},minds:{add:(id,m)=>memory.push(m)},
    lives:{service:()=>({open:true}),divert:(id,o)=>{calls.push(o);return true;}}};
  const L=await init(ctx),desk=L.loans;
  t.after(()=>L.dropPending());
  const V={E:{ctx,npc:ctx.npcs.get},state:{ideas:{}},day:1,firms:()=>[]};
  const business=new Enterprise(V);
  const advance=()=>{time.worldSeconds+=600;time.hour+=1/6;};
  const agency=ctx.town.agency=new Agency(ctx);
  return {L,ctx,n,desk,advance,agency,calls,memory,business,internal:ctx.debug.library.L};
}

test('Local culture and trade volumes are discoverable by the same subject at the desk and in the A to Z',async t=>{
  const {L,n,ctx}=await fixture(t);
  const terms={memory:'shared memories',rota:'volunteering',heirlooms:'possessions',antiques:'charity shop',
    pitch:'Covered Market',arcade:'arcade',handover:'business sale',feedback:'customer feedback',
    experiment:'flavour',design:'packaging',pricing:'pricing',ads:'advertising',trends:'consumer culture'};
  const index=L.get(L.index).links.flat();
  for(const [key,query] of Object.entries(terms)){
    const id='ref_culture_'+key,b=L.get(id);
    assert.ok(index.includes(id)&&b.pages.length>=3&&b.pages.length<=6,query);
    assert.equal(L.search(query)[0].id,id,query);
    assert.equal(L.shortlist(n,query)[0].title,b.title,query);
  }
  assert.ok(!Object.values(learning(ctx,n)).some(Boolean));
});

test('A trader can choose a book, borrow, resume after saving and take away only the method actually studied',async t=>{
  const {L,n,ctx,internal,desk}=await fixture(t);
  ctx.generations={s:{people:{sam:{born:10}}}};
  n.life.hobbies=[];
  ctx.town.market={of:who=>who===n?{business:'preserves'}:null};
  const visit={};
  internal.presence.npcReads(n,visit);
  const id=desk.status(n.id).loan.book,b=L.get(id);
  assert.ok(b.skill&&visit.book===id);
  assert.equal(L.read('player',id),null);
  L.read(n.id,id,b.pages.length-1);
  assert.equal(learning(ctx,n)[b.skill],false);
  L.read(n.id,id,0);
  const mid=L.serialize();
  L.load(mid);
  for(let i=1;i<b.pages.length;i++)assert.ok(L.read(n.id,id,i));
  assert.deepEqual(Object.keys(learning(ctx,n)).filter(k=>learning(ctx,n)[k]),[b.skill]);
  assert.ok(desk.giveBack(n.id).ok);
  const done=L.serialize();
  L.load(mid);assert.equal(learning(ctx,n)[b.skill],false);
  L.load(done);assert.equal(learning(ctx,n.id)[b.skill],true);
  ctx.generations.s.people.sam.born++;
  assert.equal(learning(ctx,n)[b.skill],false);
});

test('A neighbour’s title alone confers no expertise. A player and NPC each need their own complete reading',async t=>{
  const {L,n,ctx,internal}=await fixture(t);
  const local=await internal.publish({title:'Customer feedback and pricing',author:'Jo',category:'hobbies',
    pages:['Ask the customer about the price before changing the recipe.']});
  L.read(n.id,local.book.id);
  assert.ok(!Object.values(learning(ctx,n)).some(Boolean));
  for(const skill of ['experiment','feedback','pricing','design','ads']){
    const id='ref_culture_'+skill;
    for(const who of [n.id,'player']){
      for(let i=0;i<L.get(id).pages.length;i++){
        assert.equal(learning(ctx,who)[skill],false);
        assert.ok(L.read(who,id,i));
      }
      assert.equal(learning(ctx,who)[skill],true);
    }
  }
});

test('A unique readable edition covers each occupation, enterprise, production recipe and shared asset',()=>{
  for(const [key,source] of Object.entries({job:JOBS,trade:TRADES,recipe:recipes,project:equipment})){
    assert.deepEqual(editions.map(b=>b[key]).filter(Boolean).sort(),Object.keys(source).sort(),key);
  }
  assert.deepEqual([...new Set(editions.map(b=>b.category))].sort(),[...CAT_IDS].sort());
  const actions=new Set(editions.flatMap(b=>b.actions||[]));
  for(const action of 'read travel buy talk text give sell apply hire book found invite join decline leave contribute convene launch back withdraw restore operate offerShare counter acceptShare declineShare expand vote enrol'.split(' '))assert.ok(actions.has(action),action);
  for(const s of 'music writing reading sketching exercise study gardening'.split(' '))assert.ok(editions.some(b=>b.subject===s));
  for(const k of ['key','title'])assert.equal(new Set(editions.map(b=>b[k].toLowerCase())).size,editions.length);
  for(const b of editions){
    assert.ok(b.lesson&&b.blurb&&b.author&&b.tags.length,b.key);
    assert.ok(b.pages.length>=2&&b.pages.length<=MAX_PAGES&&b.pages.every(p=>p.trim().length>50),b.key);
    assert.doesNotMatch(b.pages.join(' '),/\b(undefined|NaN|\[object Object\]|ChatGPT)\b/i);
  }
});

test('Subjects cross shelves and the A to Z follows local publication, loans and archiving',async t=>{
  const {L,ctx,desk,internal}=await fixture(t);
  assert.equal(L.count(),editions.length+1);
  assert.equal(L.search('science fiction').length,2);
  for(const [query,key] of Object.entries({'sci-fi':'story_orbit',economy:'village_money',election:'village_mayor',maths:'village_sums',baking:'job_baker',farming:'recipe_sow','starting a business':'village_company','community events':'project_festival'}))
    assert.ok(L.search(query).slice(0,12).some(b=>b.id==='ref_'+key),query);
  for(const [query,key] of Object.entries({school:'village_school',elections:'village_mayor',sowing:'recipe_sow','taxi driver':'trade_taxi','publish a book':'village_press'}))
    assert.equal(L.search(query)[0].id,'ref_'+key,query);
  assert.ok(L.related('ref_recipe_sow').length);
  assert.ok(desk.issue().ok);assert.ok(!desk.borrow('player',L.index).ok);
  const out=await L.publishAtComputer({title:'New Routes to Bridgemere',text:'The lilac wheelbarrow made three trips to the greenhouse in the rain.',category:'local'});
  assert.ok(out.ok);
  const id=out.book.id;
  assert.equal(L.search('wheelbarrow')[0].id,id);
  assert.ok(L.get(L.index).links.flat().includes(id));
  assert.ok(desk.borrow('player',id).ok);assert.equal(L.search('Bridgemere')[0].due,8);
  assert.ok(desk.giveBack().ok);await internal.store.archive(id);
  assert.ok(!L.get(L.index).links.flat().includes(id));assert.equal(L.search('Bridgemere').length,0);
  for(let i=0;i<MAX_BOOKS;i++)assert.ok((await internal.store.save({...out.book,title:'Notebook '+i,id:'b'+i})).ok);
  assert.equal(L.count(),L.max);assert.equal(internal.store.full,true);
  assert.deepEqual(L.get(L.index).links.flat().sort(),L.books().filter(b=>!b.desk).map(b=>b.id).sort());
  assert.ok(L.get(L.index).pages.length<=MAX_PAGES);
  assert.ok(internal.curate.weakest().every(c=>!c.b.permanent));
  assert.equal(ctx.library,L);
});

test('One copy, ordered progress and save-local knowledge. A title alone cannot teach a trade',async t=>{
  const {n,L,desk,business,memory}=await fixture(t);
  const id='ref_trade_developer',before=L.serialize();
  assert.ok(desk.issue(n.id).ok&&desk.borrow(n.id,id).ok);
  assert.equal(L.read('player',id),null);
  L.read(n.id,id,1);
  assert.equal(L.notebook(n.id).length,0);assert.equal(business.ideas[n.id],undefined);
  L.read(n.id,id,0);const midway=L.serialize();
  assert.equal(business.ideas[n.id],undefined);
  L.load(midway);assert.equal(desk.status(n.id).loan.book,id);
  const last=L.get(id).pages.length-1;
  assert.ok(last>=2&&last<=5);
  for(let p=1;p<last;p++){
    L.read(n.id,id,p);
    assert.equal(business.ideas[n.id],undefined);
    assert.equal(L.notebook(n.id).length,0);
  }
  L.read(n.id,id,last);L.read(n.id,id,last);
  assert.deepEqual(Object.keys(business.ideas[n.id].known),['developer']);
  assert.equal(memory.filter(m=>m.kind==='library_study').length,1);
  assert.equal(L.evidence(n.id,'developer')[0].id,'book/'+id);
  assert.equal(L.get(id).reads,1);
  assert.ok(!JSON.stringify(L.serialize()).includes(L.get(id).pages[0]));
  L.load(before);assert.equal(L.get(id).reads,0);assert.equal(L.notebook(n.id).length,0);
  assert.equal(L.get(id).pages.length,5);assert.ok(desk.canRead('player',id));
});

test('Research uses actual travel, time, a consenting reader and an available copy, then informs planning',async t=>{
  const {n,L,ctx,desk,advance,agency,calls}=await fixture(t);
  const s=agency.check(n,{kind:'read',topic:'sci-fi',book:'ref_job_baker',since:-10000});
  assert.equal(s.book,undefined);assert.equal(s.since,undefined);
  n.at='street';n.inside=false;n.position.x=12;
  assert.equal(L.enquire(n,s).status,'wait');assert.equal(calls[0].place,'library');
  assert.equal(L.notebook(n.id).length,0);n.at='library';n.inside=true;
  advance();assert.equal(L.enquire(n,s).status,'wait');
  assert.ok(L.search('sci-fi').some(b=>b.id===s.book));
  desk.issue();assert.ok(desk.borrow('player',s.book).ok);
  advance();assert.equal(L.enquire(n,s).status,'failed');assert.equal(L.notebook(n.id).length,0);
  const step=agency.check(n,{kind:'read',topic:'sci-fi'});
  assert.equal(L.enquire(n,step).status,'wait');assert.notEqual(step.book,s.book);
  for(let i=0;i<L.get(step.book).pages.length;i++){
    advance();assert.equal(L.enquire(n,step).status,i+1===L.get(step.book).pages.length?'done':'wait');
  }
  const note=L.notebook(n.id)[0];assert.equal(note.id,step.book);
  const facts=situation(ctx,n,agency.person(n.id),agency.groups,agency.joint).facts;
  assert.ok(JSON.parse(promptFor(facts).messages[0].content).evidence.some(m=>m.text.includes(note.title)));
});

test('Local writing is attributed and a recently finished manual can influence a real opportunity',async t=>{
  const {L,n,internal,business}=await fixture(t);
  const out=await internal.publish({title:'A ferry in the orchard',author:'Jo',category:'fiction',pages:['I thought I saw a purple ferry between the pear trees.']});
  L.read(n.id,out.book.id);
  assert.match(L.notebook(n.id)[0].lesson,/purple ferry/);
  assert.match(L.evidence(n.id,'ferry')[0].text,/by Jo/);
  assert.equal(business.ideas[n.id],undefined);
  const manual=await internal.publish({title:'My first month as a plumber',author:'Jo',category:'hobbies',
    pages:['A bill for fittings is a cost to count before quoting for the work.','I lost money on the first job because I forgot the trip back for a tap.']});
  assert.equal(L.recommend(n.id,'plumber')[0].id,manual.book.id);
  L.read(n.id,manual.book.id,0);
  assert.equal(business.ideas[n.id],undefined);
  L.read(n.id,manual.book.id,1);
  assert.deepEqual(Object.keys(business.ideas[n.id].known),['plumber']);
  assert.match(L.notebook(n.id)[0].lesson,/fittings/);
  const id='ref_recipe_sow',task=[{kind:'supply',choice:'tractor/farm/sow'}];
  assert.equal(L.influence(n.id,task),undefined);
  for(let p=0;p<L.get(id).pages.length;p++)L.read(n.id,id,p);
  assert.equal(L.influence(n.id,task).id,'book/'+id);
  assert.equal(L.influence(n.id,[{kind:'supply',choice:'drive/depot'}]),undefined);
  assert.equal(business.ideas[n.id]?.known?.developer,undefined);
});

test('The same one-line index reaches the decision maker. A chosen copy cannot silently change',async t=>{
  const {L,n,desk,agency,ctx,advance}=await fixture(t);
  const title='Seven Mornings to the Poll';
  n.persona={want:title};n.life.hobbies=[];
  const context=situation(ctx,n,agency.person(n.id),agency.groups,agency.joint);
  const sent=JSON.parse(promptFor(context.facts).messages[0].content);
  assert.equal(sent.readingList[0].title,title);
  assert.equal(sent.readingList[0].about,L.overview('ref_village_mayor'));
  assert.ok(sent.readingList.length<=3);
  assert.equal(sent.evidence.length,0);
  const book=L.get('ref_village_mayor');
  assert.ok(!JSON.stringify(sent).includes(book.takeaways[1]));
  const plan=entry=>readProposal({goal:'Read about the poll',motive:'Stand in the next one',
    tomorrow:'Ask the clerk',obstacle:'May be on loan',steps:[{kind:'read',entry}]},context,s=>agency.check(n,s));
  assert.equal(plan(99),undefined);
  const step=plan(1).steps[0];
  assert.equal(step.edition,book.id);
  assert.ok(desk.issue().ok&&desk.borrow('player',book.id).ok);
  assert.equal(L.enquire(n,step).status,'failed');
  assert.equal(L.notebook(n.id).length,0);
  assert.ok(desk.giveBack().ok);
  assert.equal(L.enquire(n,step).status,'wait');
  assert.equal(step.book,book.id);
  assert.equal(book.pages.length,6);
  for(let i=0;i<6;i++){
    advance();const r=L.enquire(n,step);
    assert.equal(r.status,i===5?'done':'wait');
    if(i<5)assert.equal(L.evidence(n.id,'election').length,0);
    if(i===3)L.load(L.serialize());
  }
  const saved=L.serialize();
  assert.deepEqual(L.notebook(n.id)[0].takeaways,book.takeaways);
  L.load(saved);
  for(const [i,cue] of ['policy proposals','hustings','most votes'].entries())
    assert.ok(L.evidence(n.id,cue)[0].text.includes(book.takeaways[i]));
  n.persona.want='hustings';
  const result=situation(ctx,n,agency.person(n.id),agency.groups,agency.joint);
  assert.ok(JSON.parse(promptFor(result.facts).messages[0].content).evidence[0].text.includes(book.takeaways[1]));
  // The original shorter edition never taught these extra facts.
  delete saved.state.reading[n.id].notes[0].takeaways;
  L.load(saved);
  assert.ok(!L.evidence(n.id,'hustings')[0].text.includes(book.takeaways[1]));
  assert.equal(L.recommend(n.id,title)[0].id,book.id);
  for(let p=0;p<book.pages.length-1;p++)L.read(n.id,book.id,p);
  assert.equal(L.notebook(n.id)[0].takeaways,undefined);
  L.read(n.id,book.id,book.pages.length-1);
  assert.equal(L.notebook(n.id).length,1);
  assert.deepEqual(L.notebook(n.id)[0].takeaways,book.takeaways);
});

test('All entry summaries are single lines and local authors can supply their own',async t=>{
  const {L,desk,n}=await fixture(t);
  assert.ok(desk.issue().ok);
  const blurb='Account of a shift in the rain.\nWritten by the night team.';
  L.saveManuscript({title:'Headlights',blurb,category:'local',text:'The road to West Lane.'});
  assert.equal(L.manuscript().blurb,blurb);
  const result=await L.publishAtComputer(L.manuscript());assert.ok(result.ok);
  const local=result.book.id;
  const directory=L.get(L.index);
  assert.equal(L.overview(local),'Account of a shift in the rain. Written by the night team.');
  assert.equal(L.shortlist(n,'Headlights')[0].about,L.overview(local));
  for(const [page,ids] of directory.links.entries())for(const id of ids){
    const s=L.overview(id);
    assert.ok(s&&s.length<=160&&!/[\n\r]/.test(s),id);
    assert.ok(directory.pages[page].includes(s),id);
  }
  const expanded=editions.filter(b=>b.takeaways?.length);
  assert.ok(expanded.length>=200);
  for(const b of expanded){
    assert.ok(b.pages.length>=3&&b.pages.length<=6,b.key);
    assert.ok(b.takeaways.length<=3&&b.takeaways.every(s=>typeof s==='string'&&s.trim()&&s.length<=190),b.key);
  }
});

test('After an archive, a reader can recall the later pages of a neighbour’s book and old notes still work',async t=>{
  const {L,n,internal}=await fixture(t);
  const pub=await internal.publish({title:'Three Mornings',author:'Jo',category:'biography',
    pages:['We met at the same blue door every morning at half past five.','By six the shop would smell of brown bread.',
      'The broken bicycle was how I first came to meet the baker.']});
  const b=pub.book;
  for(let p=0;p<b.pages.length;p++)L.read(n.id,b.id,p);
  await internal.store.archive(b.id);
  assert.equal(L.get(b.id),null);
  const data=L.serialize();L.load(data);
  assert.match(L.evidence(n.id,'bicycle')[0].text,/by Jo.*broken bicycle/);
  delete data.state.reading[n.id].notes[0].takeaways;
  L.load(data);
  assert.match(L.evidence(n.id,'bicycle')[0].text,/blue door/);
  assert.doesNotMatch(L.evidence(n.id,'bicycle')[0].text,/broken bicycle/);
});

test('finishing a nursing book can prompt study, without granting credit for another watch',async t=>{
  const {L,ctx,n,desk}=await fixture(t),id='ref_job_nurse';
  const E={ctx,npc:ctx.npcs.get};
  assert.ok(desk.issue(n.id).ok&&desk.borrow(n.id,id).ok);
  const before=interest(E,n,'nurse');
  L.read(n.id,id,0);
  assert.equal(L.occupation(n.id,'nurse'),undefined);
  assert.equal(interest(E,n,'nurse'),before);
  for(let p=1;p<L.get(id).pages.length;p++)L.read(n.id,id,p);
  L.load(L.serialize());
  assert.equal(L.occupation(n.id,'nurse').title,L.get(id).title);
  assert.ok(interest(E,n,'nurse')>before);
  assert.equal(L.occupation(n.id,'nurseNight'),undefined);
  assert.equal(n.jobKey,'jobless');
});

