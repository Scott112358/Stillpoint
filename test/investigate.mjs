import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeRng } from '../src/core/rng.js';
import { place } from '../src/core/layout.js';
import { Awareness } from '../src/town/awareness.js';
import { SHOPS,GOODS } from '../src/econ/catalog.js';
import { Minds } from '../src/minds/index.js';
import { Rumours } from '../src/minds/rumours.js';
import { leads,investigate,rumourAccounts } from '../src/minds/investigate.js';
import { encodeAccounts,decodeAccounts } from '../src/minds/accounts.js';
import { Curiosity } from '../src/town/curiosity.js';
import { question } from '../src/town/inquiry-motives.js';
import { hash,makeU } from '../src/town/util.js';
import { NEWS } from '../src/town/lines-chat.js';

const bakery={topic:'shop',kind:'stock',event:'till:bakery:bread:540:soldout',version:'soldout',
  text:'Rise Bakery had run out of bread at 09:00.',place:'bakery'};
function setup(){
  const list=['Amy','Ben','Cal','Dee'].map((id,x)=>({id,name:id,first:id,age:29,traits:[],memory:[],life:{},
    role:'townsfolk',persona:{},rel:new Map(),position:{x,z:0},inside:true,settled:true,at:'bakery'}));
  const [a,b,c,d]=list;
  b.workPlace='bakery';
  const sys={list,byId:new Map(list.map(n=>[n.id,n])),placeName:id=>SHOPS[id]?.title||id};
  const ctx={time:{worldSeconds:36000,hour:10,day:1},bus:new EventEmitter(),rng:makeRng(789),
    npcs:{list,get:id=>sys.byId.get(id)},world:{weather:'rain'},debug:{npc:{sys}},
    layout:{placePos:()=>({x:0,z:0}),place:id=>({name:sys.placeName(id)}),BUS_STOPS:[{id:'central',name:'Central',x:2,z:0}]},
    econ:{shops:SHOPS,goods:GOODS,isOpen:()=>true,price:()=>1.25,stock:()=>785,
      buy:()=>assert.fail('An inspection must not spend money.')}};
  const M=new Minds(ctx);
  M.rep={};M.rumours=new Rumours(M);M.rnd=()=>.5;
  ctx.minds=M.makeApi();ctx.awareness=new Awareness(ctx);
  const K=ctx.minds.knowledge;
  const seed=(fields={})=>K.record(a.id,{...bakery,mode:'heard',source:c.id,...fields});
  function plan(m,method='look',target){
    const l=leads(ctx,a,m).find(l=>l.method===method&&l.target===target);
    assert.ok(l,'Missing '+method+' route');
    return {...l,started:ctx.time.worldSeconds,event:m.event,origin:m.chain.at(-1)||a.id,version:m.version};
  }
  return {ctx,M,K,a,b,c,d,seed,plan,check:j=>investigate(ctx,a,j)};
}

test('stale room flags cannot read a shelf from outside',()=>{
  const {ctx,seed,plan,check}=setup();
  const j=plan(seed());
  ctx.world.isIndoors=()=>null;
  assert.equal(check(j).state,'unknown');
});

test('real council offer and shortage wording identifies Tidemark using its public name',()=>{
  const {ctx,seed,plan}=setup();
  for(const version of ['advert','shortage']){
    const {text}=NEWS[version]({kind:'offer',placeId:'supermarket',item:'bread'},
      {place:id=>makeU(ctx).placeName(id),item:id=>String(GOODS[id]?.name||id).toLowerCase()});
    const lead=plan(seed({kind:'bulletin',event:'bulletin/'+version,version,text,place:undefined,source:'council'}));
    assert.equal(lead.place,'supermarket');assert.match(lead.question,/bread/);
  }
});

test('a price does not settle a bakery rumour. A later question can reach a worker',()=>{
  const {ctx,M,K,a,b}=setup(),r={};
  a.plan=[{s:0,e:24,kind:'leisure',place:'bakery'}];a.traits=['careful'];
  const claim=M.rumours.start({key:'bakery',place:'bakery',starter:a.id,force:true});
  const c=new Curiosity({ctx}),event='rumour/'+claim.id;
  c.tick(a,r,hash(a.id+'/inquiry')%12);
  const j=r.inquiry;
  assert.equal(j.initial.state,'observed');assert.equal(j.followup,'ask');
  assert.equal(j.status,'deferred');assert.ok(claim.believers.has(a.id));
  c.tick(a,r,61);
  assert.equal(j.attempts,1);
  ctx.time.worldSeconds+=600;ctx.time.hour+=1/6;
  c.tick(a,r,61);
  assert.equal(j.attempts,2);assert.equal(j.method,'ask');
  assert.equal(j.status,'resolved');assert.equal(j.result.version,'correction');
  assert.equal(j.result.source,b.id);assert.ok(!claim.believers.has(a.id));
  assert.equal(K.list(a.id,{event})[0].mode,'heard');
  assert.ok(j.initial.t<j.finished);
});

test('the second question can fit in a diverted visit without a second journey',()=>{
  const {ctx,M,a}=setup(),r={};
  const c=new Curiosity({ctx});
  a.plan=[{kind:'leisure',place:'park',s:0,e:24}];a.traits=['careful'];
  a.at='park';a.inside=false;
  let journeys=0;
  ctx.lives={divert:(id,b)=>{
    journeys++;
    a.plan=[{s:b.from,e:b.until,kind:'leisure',place:b.place,act:b.reason,nudged:true}];
    return true;
  }};
  const story=M.rumours.start({key:'bakery',place:'bakery',starter:a.id,force:true});
  c.tick(a,r,hash(a.id+'/inquiry')%12);
  assert.equal(r.inquiry.status,'travelling');
  a.at='bakery';a.inside=true;
  ctx.time.hour+=1/6;ctx.time.worldSeconds+=600;c.tick(a,r,61);
  assert.equal(r.inquiry.initial.state,'observed');assert.ok(story.believers.has(a.id));
  ctx.time.hour+=1/6;ctx.time.worldSeconds+=600;c.tick(a,r,62);
  assert.equal(r.inquiry.result.version,'correction');
  assert.equal(journeys,1);
});

test('hearing a fresh account permits a follow-up while together, without extra confidence for an echo',()=>{
  const {ctx,a,b,K}=setup(),r={};
  const c=new Curiosity({ctx,person:()=>r});
  a.traits=['careful'];a.plan=[{kind:'leisure',place:'bakery',s:0,e:24}];
  const first=K.record(b.id,{...bakery,mode:'seen'});
  const heard=K.tell(b.id,a.id,first,{channel:'gossip',quote:'There was no bread left.'});
  const before=K.list(a.id)[0].confidence;
  c.conversation(a,b);
  assert.equal(r.inquiry.method,'ask');assert.equal(r.inquiry.target,b.id);
  assert.equal(r.inquiry.event,heard.event);
  assert.equal(K.list(a.id).length,1);assert.equal(K.list(a.id)[0].confidence,before);
});

test('a shelf check is new evidence, cannot prove an earlier shortage and saves only public details',()=>{
  const {ctx,M,K,a,b,c,seed,plan,check}=setup();
  const claim=seed(),j=plan(claim);
  assert.doesNotMatch(JSON.stringify(j),/785|1\.25/);
  const r=check(j);
  assert.equal(r.state,'observed');assert.equal(r.mode,'seen');assert.equal(r.available,true);
  assert.equal(r.price,1.25);assert.equal(r.item,'bread');assert.notEqual(r.event,claim.event);
  assert.equal(K.list(a.id,{event:claim.event})[0].corrected,false);
  assert.doesNotMatch(JSON.stringify(r),/785/);
  const rows=encodeAccounts(M.file(a.id));
  decodeAccounts(M.file(a.id),rows);
  const read=K.list(a.id,{event:r.event})[0];
  assert.equal(read.price,1.25);assert.equal(read.available,true);
  assert.equal(leads(ctx,a,read).length,0);
  const retelling=K.tell(a.id,b.id,read);
  assert.equal(retelling.price,undefined);
  assert.equal(retelling.mode,'heard');
  assert.equal(K.list(c.id).length,0);
  ctx.time.worldSeconds+=60;
  ctx.econ.price=()=>1.35;ctx.econ.stock=()=>0;
  const next=check(j);
  assert.equal(next.available,false);assert.equal(next.previousPrice,1.25);
  assert.match(next.reason,/£1.25/);
});

test('no stock lookup from outside, when closed, or after a correction, pause, move or stale lead',()=>{
  const {ctx,a,seed,plan,check,K}=setup();
  const claim=seed(),j=plan(claim);
  ctx.econ.stock=ctx.econ.price=()=>assert.fail('No shelf in sight.');
  a.inside=false;
  assert.equal(check(j).version,'open');
  ctx.time.worldSeconds+=20;
  ctx.econ.isOpen=()=>false;
  assert.equal(check(j).version,'closed');
  a.position.x=200;
  assert.equal(check(j).state,'unknown');
  a.position.x=0;ctx.time.paused=true;
  assert.equal(check(j).state,'unknown');
  ctx.time.paused=false;ctx.time.worldSeconds+=3*86400;
  assert.equal(check(j).state,'outdated');
  ctx.time.worldSeconds=36100;
  K.record(a.id,{...bakery,version:'error',mode:'seen',corrects:'soldout'});
  assert.equal(check(j).state,'outdated');
});

test('questioning a visible staff member can corroborate a report, but the resident only heard it',()=>{
  const {K,a,b,seed,plan,check}=setup();
  const j=plan(seed(),'ask');
  K.record(b.id,{...bakery,mode:'seen'});
  const result=check(j);
  assert.equal(result.state,'confirmed');assert.equal(result.mode,'heard');assert.equal(result.source,b.id);
  assert.ok(K.list(a.id).every(m=>m.corroborated&&m.mode==='heard'));
  assert.equal(K.told(b.id,a.id)[0].quote,result.answer);
});

test('an echo cannot add confidence or resolve a dispute, a correction changes real memory',()=>{
  const {K,a,b,c,seed,plan,check}=setup();
  const original=seed(),j=plan(original,'ask');
  K.record(b.id,{...bakery,mode:'heard',source:c.id});
  assert.equal(check(j).state,'unknown');
  assert.equal(K.list(a.id).length,1);
  assert.equal(K.list(a.id)[0].confidence,original.confidence);
  K.record(c.id,{...bakery,mode:'seen',version:'wrongShop',text:'It was a different shop.',corrects:'soldout'});
  const result=check(plan(original,'ask',c.id));
  assert.equal(result.state,'conflict');assert.match(result.answer,/different shop/);
  assert.ok(K.list(a.id).find(x=>x.version==='soldout').corrected);
});

test('a refusal, privacy, a different room or a wall never grants an account',()=>{
  const {ctx,K,a,b,seed,plan,check}=setup();
  const m=seed(),j=plan(m,'ask');
  const secret=K.record(b.id,{...bakery,text:'A secret',private:true,mode:'seen'});
  assert.deepEqual(leads(ctx,b,secret),[]);
  assert.equal(check(j).state,'unknown');
  b.traits=['shy'];
  assert.equal(check(j).state,'declined');
  b.at='cafe';assert.notEqual(check(j).source,b.id);
  b.at='bakery';ctx.world.blocked=()=>true;
  assert.equal(check(j).source,undefined);
  assert.equal(K.list(a.id).length,1);
  assert.deepEqual(K.told(b.id),[]);
});

test('bakery rumour is corrected by a knowledgeable worker in person, never by the current price',()=>{
  const {ctx,M,K,a,b,c,plan,check}=setup();
  const r=M.rumours.start({key:'bakery',place:'bakery',starter:a.id,force:true});
  const claim=rumourAccounts(ctx,a)[0];
  assert.equal(r.believers.has(a.id),true);
  assert.deepEqual(rumourAccounts(ctx,c),[]);
  assert.doesNotMatch(JSON.stringify(claim),/oven/);
  const ask=plan(claim,'ask');
  assert.equal(check(plan(claim)).state,'observed');
  assert.equal(r.believers.has(a.id),true);
  b.life.hospital=true;
  assert.equal(check(ask).state,'unknown');
  assert.equal(K.told(b.id).length,0);
  b.life.hospital=false;
  const result=check(ask);
  assert.equal(result.state,'conflict');assert.equal(result.source,b.id);assert.equal(result.mode,'heard');
  assert.match(result.answer,/new oven/);
  assert.equal(r.believers.has(a.id),false);
  assert.equal(r.knows.get(a.id).by,b.id);assert.equal(r.knows.get(a.id).sure,false);
  assert.equal(M.rumours.acts.some(x=>x.who===a.id),false);
  assert.equal(K.list(c.id).length,0);
  assert.deepEqual(rumourAccounts(ctx,a),[]);
  assert.equal(check(ask).state,'outdated');
});

test('an empty stop is not a cancellation, a ripe field is not proof of who harvested it',()=>{
  const {ctx,a,seed,plan,check}=setup();
  a.inside=false;
  const bus=seed({event:'bus/1',topic:'bus',kind:'transport',place:'central',version:'waited',text:'The wait was long.'});
  const j=plan(bus);
  ctx.life={bus:{atStop:()=>false}};
  assert.equal(check(j).version,'empty');
  ctx.life.bus.atStop=()=>true;
  ctx.time.worldSeconds+=60;
  assert.equal(check(j).version,'arrived');
  ctx.town={rural:{sites:()=>[{id:'farm'}],location:()=>({x:2,z:0}),type:()=> 'farm',phase:()=>3,name:()=> 'Mill Fields'}};
  const plot=seed({event:'crop/1',topic:'farming',kind:'rural',place:'farm',version:'harvest',text:'The harvest came in.'});
  const crop=check(plan(plot));
  assert.equal(crop.version,'crop3');assert.match(crop.text,/ripe/);
  assert.doesNotMatch(crop.text,/harvest|Amy|Ben/);
});

test('a direct purchase leads to discovering a substitute, never an unsupported pump or a solvency claim',()=>{
  const {ctx,seed,plan,a,check}=setup();
  const m=seed({mode:'seen',role:'customer',version:'available',event:'till:bakery:bread:600:available',
    text:'Rise Bakery had bread.'});
  const job=plan(m);
  assert.match(job.question,/pastry.*Rise Bakery/);
  const found=check(job);
  assert.equal(found.item,'pastry');
  assert.doesNotMatch(JSON.stringify(found),/struggl|profit|solven|bankrupt|closing/i);
  const fuel=seed({mode:'seen',role:'customer',version:'available',event:'till:marina:fuel:600:available',
    text:'The marina had fuel.',place:'marina'});
  assert.deepEqual(leads(ctx,a,fuel),[]);
});

test('a second shop worker can decline, then correct the exact closing story. An echo has no standing',()=>{
  const {ctx,M,K,a,b,c,d,plan,check}=setup();
  for(const p of ctx.npcs.list)p.at='cornershop';
  b.workPlace='cornershop';
  const r=M.rumours.start({key:'closing',place:'cornershop',starter:c.id,force:true});
  M.rumours.believe(a.id,r,c.id,'gossip',true);
  M.rumours.believe(d.id,r,c.id,'gossip',true);
  const m=rumourAccounts(ctx,a)[0];
  assert.equal(check(plan(m,'ask',c.id)).state,'unknown');
  assert.deepEqual(K.list(a.id),[]);
  const j=plan(m,'ask');
  b.traits=['careful'];
  assert.equal(check(j).state,'declined');
  assert.equal(r.believers.has(a.id),true);
  b.traits=[];
  assert.equal(check(j).state,'conflict');
  assert.equal(r.believers.has(a.id),false);
  assert.equal(r.believers.has(d.id),true);
  assert.equal(K.list(a.id)[0].source,b.id);
  assert.equal(K.list(a.id)[0].corroborated,false);
  assert.equal(check(j).state,'outdated');
});

test('a player denial prompts a check but cannot supply the staff explanation',()=>{
  const {ctx,M,K,a,b,plan,check}=setup();
  const r=M.rumours.start({key:'bakery',place:'bakery',starter:a.id,force:true});
  M.rnd=()=>0;
  assert.ok(M.rumours.hearPlayer(a,'Rise Bakery bread is not frozen.').debunked);
  assert.equal(r.knows.has(a.id),false);
  assert.deepEqual(K.list(a.id),[]);
  const [m]=rumourAccounts(ctx,a);
  assert.doesNotMatch(m.text,/oven/);
  assert.equal(check(plan(m,'ask')).source,b.id);
  assert.equal(r.knows.get(a.id).by,b.id);
  assert.equal(r.knows.get(a.id).sure,false);
});

test('the integrated curiosity check keeps the original worker as the source of the correction',()=>{
  const {M,ctx,a,b,K}=setup();
  const r=M.rumours.start({key:'bakery',place:'bakery',starter:a.id,force:true});
  const {job,choices}=question(ctx,a,{});
  const jobAtCounter={...job,...choices.find(l=>l.method==='ask'),attempts:1};
  const outcomes=[];
  ctx.bus.on('town:inquiry',e=>outcomes.push(e.result));
  const curiosity=new Curiosity({ctx});
  curiosity.check(a,jobAtCounter);
  assert.equal(outcomes[0].state,'conflict');
  assert.equal(outcomes[0].answer,K.told(b.id,a.id)[0].quote);
  assert.equal(K.list(a.id,{event:'rumour/'+r.id})[0].source,b.id);
  curiosity.check(a,jobAtCounter);
  assert.equal(outcomes.length,1);
});

test('a repair is checked from the public pavement, never inferred from absence or through a wall',()=>{
  const {ctx,a,K,seed,plan,check}=setup();
  a.inside=false;
  const districts={plots:new Map([['home1',{x:2,z:0}]])};
  const issue={id:'pane1',home:'home1',kind:'crack'};
  const s={cleared:[],items:[]};
  const U={ctx,placeName:()=> 'Beach Road'};
  ctx.town={T:{districts,streets:{U,s,T:{districts}}}};
  const m=seed({event:'pane1',topic:'crack',kind:'street',place:'home1',version:'present',text:'A broken pane.'});
  const j=plan(m);
  assert.equal(j.place,undefined);assert.equal(j.local,true);
  assert.equal(check(j).state,'unknown');
  s.cleared=[issue];
  ctx.world.blocked=()=>true;
  assert.equal(check(j).state,'unknown');
  ctx.world.blocked=()=>false;
  assert.equal(check(j).version,'resolved');
  assert.ok(K.list(a.id).find(m=>m.version==='present').corrected);
});

test('questions to witnesses use the public marina and gym names, not the pump or front desk',()=>{
  const {ctx,seed,plan}=setup();
  ctx.layout.place=place;
  for(const [site,topic,version] of [['marina','farming','fish'],['gym','exercise','session']]){
    const card=seed({event:site,place:site,topic,kind:'event',version,source:'self',mode:'seen',text:'Activity nearby.'});
    const lead=plan(card,'ask');
    assert.ok(lead.question.includes(place(site).name));
    assert.doesNotMatch(lead.question,/fuel|front desk/i);
  }
});

test('a town hall visit discloses public event timing only, and weather requires a step outside',()=>{
  const {ctx,a,seed,plan,check}=setup();
  a.at='townhall';
  ctx.town={election:{current:()=>({phase:'campaign',pollDay:9,voted:['Private voter']})},
    projects:{current:()=>({venue:'townhall',venueName:'Town Hall',title:'Summer fair',stage:'day',present:1,
      startsAt:35600,endsAt:37000,helpers:['Private volunteer']})}};
  const election=seed({event:'e',kind:'civic',topic:'election',place:'townhall',version:'hustings'});
  const notice=check(plan(election));
  assert.match(notice.text,/day 9/);assert.doesNotMatch(JSON.stringify(notice),/Private/);
  ctx.town.election.current=()=>({phase:'polling',pollDay:9});
  assert.equal(check(plan(election)).version,'polling');
  const meeting=seed({event:'m',kind:'civic',topic:'project',place:'townhall',version:'meeting'});
  const fair=check(plan(meeting));
  assert.match(fair.text,/Summer fair/);assert.doesNotMatch(JSON.stringify(fair),/Private/);
  assert.match(fair.text,/scheduled/);assert.doesNotMatch(fair.text,/under way/);
  const flash=seed({event:'f',kind:'event',topic:'weather',place:null,version:'lightning'});
  assert.equal(leads(ctx,a,flash).some(l=>l.method==='look'),false);
  a.inside=false;
  const rain=check(plan(flash));
  assert.equal(rain.version,'rain');assert.notEqual(rain.event,'f');
});
