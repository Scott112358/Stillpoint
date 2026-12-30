import { QuestBook } from '../src/story/quests.js';
import { SIDE } from '../src/story/data/quests.js';
import { Emergency } from '../src/phones/emergency.js';
import { whereText } from '../src/phones/texts.js';
import { makeWork, workState } from '../src/pursuits/work.js';
import { mark } from '../src/ui/ledger-pages.js';
import { matchPlace } from '../src/npc/places-vocab.js';
import { initShops } from '../src/core/shops.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_VILLAGE, setVillageName, villageName, villageText, villageDraft, villageInitial, villageHTML } from '../src/core/village-name.js';
import { Catalogue } from '../src/library/catalogue.js';
import { slotLine } from '../src/ui/saves-page.js';
import { BrainService } from '../src/core/brain.js';

test('village names count graphemes and keep non-Latin writing, punctuation and joiners', () => {
  for (const raw of [undefined,null,78,'  ','\u200b\u200d','\u202e\0','\ud800']) {
    assert.equal(villageDraft(raw).name,DEFAULT_VILLAGE);
  }
  const family='👩🏿‍🌾';
  assert.deepEqual(villageDraft(family.repeat(32)), {name:family.repeat(32),count:32,trimmed:false});
  assert.deepEqual(villageDraft(family.repeat(33)), {name:family.repeat(32),count:32,trimmed:true});
  assert.equal(villageDraft('   梅の森    &   Cwm Dw\u0302r ').name,'梅の森 & Cwm Dŵr');
  assert.equal(villageDraft('بورسعيد').name,'بورسعيد');
  assert.equal(villageDraft('a'.repeat(10000)).trimmed,true);
});

test('interpolate once in authored text, and escape HTML at the output only', () => {
  const name='New Merrowby $& <木> "A"';
  setVillageName(name);
  assert.equal(villageText('Merrowby Library'),name+' Library');
  assert.equal(villageHTML(),'New Merrowby $&amp; &lt;木&gt; &quot;A&quot;');
  assert.equal(villageName(),name);
  assert.match(slotLine({meta:{villageName:'Wen',day:3,weekday:'Wed',clock:'17:10'}}).game,/^Wen · Day 3/);
  assert.match(slotLine({worldSeconds:0}).game,/^Merrowby · Day 1/);
});

test('reference editions follow the active slot, leaving user-authored books alone', () => {
  const written = {id:'by_me',title:'From Merrowby',author:'Merrowby',category:'local',pages:['A day in Merrowby.']};
  const library = {state:{},store:{version:1,count:1,list:()=>[written],get:()=>written}};
  setVillageName('Rhos');
  const catalogue = new Catalogue(library);
  assert.equal(catalogue.get('desk_index').title,'The Rhos Index');
  assert.ok([...catalogue.bound.values()].some(b=>b.pages.some(p=>p.includes('Rhos'))));
  assert.equal(catalogue.get('by_me').title,'From Merrowby');
  assert.equal(catalogue.get('by_me').pages[0],'A day in Merrowby.');
  setVillageName(undefined);
  catalogue.reset();
  assert.equal(catalogue.get('desk_index').title,'The Merrowby Index');
});

test('village names are quoted user data, with no changes to earlier messages or instructions', async t => {
  const name='New "Merrowby" <木>';
  setVillageName(name);
  const brain = new BrainService({mode:'offline'});
  // No server. Inspect the request locally before any transport can run.
  const messages = [{role:'user',content:'I went to Merrowby.'}];
  let body;
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    body=JSON.parse(options.body);
    return {ok:true,json:async()=>({text:'Test'})};
  });
  brain.provider='server';
  await brain._run({system:'A village called Merrowby.',messages});
  assert.ok(!body.system.includes(name));
  assert.equal(JSON.parse(body.messages[0].content).villageDisplayName,name);
  assert.deepEqual(body.messages.slice(1),messages);
  assert.equal(messages[0].content,'I went to Merrowby.');
  setVillageName(undefined);
});

test('counter registered before choosing a village follows the active slot and keeps the original ID', () => {
  let counter;
  setVillageName();
  const ctx = { player:{inventory:{}, spend(){}, position:{x:1,z:1}}, time:{paused:false},
    layout:{place:()=>null}, world:{doorOf:id=>id==='newsagent'?{x:1,z:1}:null},
    staffing:{desk:()=>({state:'closed'})}, interact:{register(c){counter=c}} };
  initShops(ctx);
  assert.equal(counter.id,'shop_newsagent');
  const village='👩🏿‍🌾: New Merrowby $& {school}';
  setVillageName(village);
  assert.equal(villageInitial(),'👩🏿‍🌾');
  assert.equal(counter.actions(ctx)[0].label,'Closed · '+village+' News');
  const original = {id:'library',name:'Merrowby Library'};
  ctx.layout.ALL_PLACES=[original];
  assert.equal(matchPlace(ctx,'at '+village+' Library').id,'library');
  assert.equal(matchPlace(ctx,'at Merrowby Library').id,'library');
  assert.equal(original.name,'Merrowby Library');
  setVillageName();
  assert.equal(counter.actions(ctx)[0].label,'Closed · Merrowby News');
});


test('quest notifications, phone messages, vacancies and weekly spending use the active village once', async t => {
  t.after(() => setVillageName());
  const library = {name:'Merrowby Library', entrance:{x:1,z:2}};
  const layout = {PLACES:[library], OUTDOOR_PLACES:[], place:id=>id==='library'?library:{name:id}};
  const notices = [], messages = [];
  const ctx = {layout,time:{worldSeconds:1},ui:{notify:(_,line)=>notices.push(line)}};
  const quests = new QuestBook({ctx,bus:{emit(){}}});
  const emergency = new Emergency(ctx,{}, {text:(_,to,line)=>messages.push(line)});
  const work = workState();
  work.courses.push('librarian');
  let hint;
  const jobs = makeWork({ctx,state:{work},pick:(title,_,opts)=>{
    if(title==='Work') return 'apply';
    hint=opts.find(o=>o.value==='librarian').hint;
  }});
  for (const name of ['New Merrowby: <木> $&', 'Rhos']) {
    setVillageName(name);
    assert.equal(whereText(layout,1,2),'outside '+name+' Library');
    emergency.arrived({caller:'player'});
    assert.ok(messages.at(-1).startsWith(name+' Control:'));
    await jobs.menu();
    assert.ok(hint.startsWith(name+' Library · '));
    quests.define({id:name,...SIDE.bank});
    quests.start(name);
    quests.complete(name);
    assert.deepEqual(notices.slice(-2),['New quest: '+name+' Savings',name+' Savings']);
    assert.equal(quests.get(name).title,'Merrowby Savings');
    const el={querySelector:()=>null};
    mark({player:{week:1,share:0.1,balance:0,total:1,wages:[{title:name+' News',hours:1,spend:1}],items:[],reactions:[],spend:[]}},el);
    assert.ok(el.innerHTML.includes('Your custom at <b>'+villageHTML()+' News</b>'));
    assert.ok(el.innerHTML.includes('of everything '+villageHTML()+'’s tills took'));
  }
});
