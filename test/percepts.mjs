import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeRng } from '../src/core/rng.js';
import { Minds } from '../src/minds/index.js';
import { observations } from '../src/minds/observations.js';
import { ordinaryMemory } from '../src/minds/accounts.js';
import { wireEncounters } from '../src/minds/encounters.js';
import { interview, spoken, stillCurrent } from '../src/npc/interview.js';
import { personalEvidence, personalPlans } from '../src/town/personal-evidence.js';
import { weatherHistory } from '../src/npc/rain-experience.js';
import { Reactions } from '../src/npc/reactions.js';
import { Chat } from '../src/town/chat.js';
import { Rumours } from '../src/minds/rumours.js';
import { readers } from '../src/minds/community.js';
import { Gossip } from '../src/minds/gossip.js';
import { Social } from '../src/npc/social.js';

function scene(){
  const list=['Amy','Ben','Cal','Deb'].map((id,x)=>({id,first:id,name:id,age:26,traits:[],memory:[],life:{},
    persona:{},rel:new Map(),position:{x,z:1},relationshipWithPlayer:10}));
  const ctx={time:{worldSeconds:36000,day:1,hour:10},rng:makeRng(753),bus:new EventEmitter(),
    npcs:{list,get:id=>list.find(n=>n.id===id)},world:{weather:'rain'},
    awareness:{sense:n=>({Amy:'seen',Ben:'glimpse',Cal:'heard'})[n.id]}};
  const M=new Minds(ctx);ctx.minds=M.makeApi();
  const K=ctx.minds.knowledge,O=observations(M),[a,b,c,d]=list;
  return {ctx,K,O,M,a,b,c,d};
}
const card={event:'bell',topic:'bells',kind:'culture',version:'peal',text:'A bell rang nearby.'};

test('exposure distinguishes a view, glimpse, sound and no opportunity. Fast-forward cannot manufacture a sighting',()=>{
  const {O,K,M,ctx,a,b,c,d}=scene(),target={x:0,z:0};
  const make=()=>({...card,about:['player']});
  ctx.time.paused=true;
  assert.equal(O.near(target,{},make).length,0);
  ctx.time.paused=false;
  M.vclock={t:36000,day:1};
  assert.equal(O.near(target,{},make).length,0);M.vclock=null;
  assert.equal(O.near(target,{hearing:6},make).length,3);
  const first=n=>K.list(n.id)[0];
  assert.equal(first(a).partial,undefined);assert.deepEqual(first(a).about,['player']);
  assert.equal(first(b).partial,true);assert.deepEqual(first(b).about,[]);
  assert.equal(first(c).mode,'heard');assert.equal(first(c).source,'self');
  assert.equal(first(d),undefined);
  assert.equal(O.near(target,{},make).length,0);
  assert.equal(O.record({...a},{...card,event:'old-life'}),null);
});

test('a direct update can bypass the sampling interval. An old report cannot undo it',()=>{
  const {O,K,a,b}=scene();
  const original=O.record(a,card,{key:'short'});
  O.record(b,card,{key:'short'});
  assert.equal(O.record(b,{...card,event:'similar'},{key:'short'}),null);
  O.record(b,{...card,version:'silent',corrects:'peal',text:'The bell stopped.'},{key:'short'});
  K.tell(a.id,b.id,original);
  assert.deepEqual(K.list(b.id).filter(m=>!m.corrected).map(m=>m.version),['silent']);
});

test('personal check-in sends only a pre-written safe summary to the intended listener, with no identifying keys',async()=>{
  const {O,K,a,ctx,b}=scene();
  const privateCard=O.record(a,{...card,event:'family/Rae',topic:'family',version:'admitted',private:true,
    text:'Rae is in Ward 6.',reaction:'Worried about Rae.',about:['Rae'],summary:'Things are tough at home.'});
  const prompts=[];
  ctx.brain={online:true,ask:async req=>{prompts.push(req);return {json:{choice:'summary',text:'I rewrite your words.'}};}};
  assert.deepEqual(personalEvidence(ctx,a),[]);
  assert.equal(K.tell(a.id,b.id,privateCard,{disclose:true}),null);
  assert.equal((await interview(ctx,a,'What have you noticed lately?')).statement,undefined);
  const out=await interview(ctx,a,'How are things with you?');
  assert.equal(out.say,'Things are tough at home.');assert.ok(stillCurrent(ctx,out));
  assert.equal(K.list('player').length,0);spoken(ctx,out);
  const reply=K.list('player')[0];assert.equal(reply.private,true);assert.equal(reply.source,a.id);
  assert.equal(reply.text,out.say);
  assert.doesNotMatch(JSON.stringify([prompts,reply]),/Rae|family|Ward|admitted|Worried/);
  assert.equal(K.tell('player',b.id,reply),null);
  assert.equal(K.tell('player',b.id,reply,{disclose:true}),null);
  const again=await interview(ctx,a,'How do you know?');spoken(ctx,again);
  assert.equal(K.list('player').length,1);
  for(const kind of ['health','hospital','money','gift','career','family','text'])assert.equal(ordinaryMemory({kind}),false);
});

function story(){
  const all=scene(),{a,b,c,d,M,ctx}=all;
  a.workPlace='bakery';
  ctx.layout={place:id=>({id,name:id})};
  ctx.debug={npc:{sys:{list:[a,b,c,d],byId:new Map(),placeName:id=>id}}};
  M.rnd=()=>0;M.rep={};M.gossip=new Gossip(M);M.rumours=new Rumours(M);
  const r=M.rumours.start({starter:b.id,key:'closing',place:'bakery',force:true});
  return {...all,r};
}

test('an explicit challenge about the right business can stop panic buying without teaching the hidden cause',()=>{
  const {M,b,c,r}=story(),R=M.rumours;
  for(const line of ['I asked for bread','The pier isn’t closing.','Isn’t the bakery closing?',
    'The bakery is busy but the pier isn’t closing.'])assert.equal(R.hearPlayer(b,line).debunked,false);
  R.hearPlayer(c,'Rise Bakery isn’t closing.');
  assert.equal(R.facts(c.id).length,0);assert.equal(M.file(c.id).mems.length,0);
  assert.ok(R.acts.some(a=>a.who===b.id));
  assert.equal(R.hearPlayer(b,'Rise Bakery isn’t closing.').debunked,true);
  assert.ok(!R.acts.some(a=>a.who===b.id));assert.ok(r.doubters.has(b.id));
  assert.ok(!r.knows.has(b.id));assert.ok(!M.file(b.id).heard.has(r.truthSid));
  assert.doesNotMatch(JSON.stringify(M.file(b.id).mems),/run out of stock/);
});

test('a correction before speech stops stale gossip. After speech it cannot rewrite the listener’s memory',()=>{
  for(const spokenFirst of [false,true]){
    const {M,a,b,c,r}=story();
    c.rel.set(b.id,{kind:'friend',aff:80,fam:.9});
    M.gossip.pick=()=>M.file(b.id).mems.find(row=>row.sid===r.sid);
    const news=M.gossip.prepare(b.id,c.id),line=[b,news.tell],chat={a:b,b:c,news,newsLine:line};
    let said=null;
    const say=()=>Social.prototype.say.call({endChat(){},sys:{say:(who,text)=>said=text}},chat,line);
    if(spokenFirst)say();
    M.rumours.correct(b.id,r,a.id,true);
    if(!spokenFirst)say();
    const receipt=M.gossip.share(b.id,c.id,{memory:news});
    if(!spokenFirst){assert.equal(said,null);assert.equal(receipt,null);}
    else {assert.equal(said,news.tell);assert.equal(receipt.sid,r.sid);}
    assert.ok(!M.file(c.id).heard.has(r.truthSid));
  }
});

test('changing trust before delivery can prevent disclosure. A refusal teaches nothing',async()=>{
  const {O,K,a,ctx}=scene();
  O.record(a,{...card,private:true,summary:'What a day.'});
  const out=await interview(ctx,a,'How are things with you?');
  a.relationshipWithPlayer=-30;
  assert.equal(stillCurrent(ctx,out),false);
  const quiet=await interview(ctx,a,'How are things with you?');
  assert.ok(quiet.statement.reply.withheld);spoken(ctx,quiet);
  assert.equal(K.told(a.id)[0].withheld,true);assert.equal(K.list('player').length,0);
});

test('music heard personally can suggest practice. A retelling conveys neither the wish nor the reaction',()=>{
  const {O,K,a,b,ctx}=scene(),plans=n=>{
    const rows=[];
    personalPlans(ctx,n,{}, {age:26,health:90,day:1,available:{nearby:[]}},
      personalEvidence(ctx,n),(...p)=>rows.push(p[5][0]));
    return rows;
  };
  const direct=O.record(a,{...card,intent:'music',reaction:'I want to practise.',mode:'heard'});
  K.tell(a.id,b.id,direct);
  assert.deepEqual(plans(a),[{kind:'practise',subject:'music'}]);
  assert.deepEqual(plans(b),[]);assert.equal(K.list(b.id)[0].reaction,undefined);
});

test('private and second-hand weather notes never become personal rain experience. A pending journey is not shelter',async()=>{
  const {ctx,O,K,a,b,c}=scene(),cloud={...card,event:'flash',topic:'weather',version:'lightning',text:'Lightning lit up the sky.'};
  const direct=O.record(a,cloud);K.tell(a.id,b.id,direct);O.record(c,{...cloud,private:true});
  assert.match(weatherHistory(ctx,a).recent_weather_experience,/lightning/);
  assert.deepEqual(weatherHistory(ctx,b),{});assert.deepEqual(weatherHistory(ctx,c),{});
  const lines=[];
  const sys={ctx,rnd:()=>.4,list:ctx.npcs.list,decisions:{record:(...p)=>lines.push(p[5].line)},
    placeName:()=> 'the café',choices:{ask:async()=>({key:'shelter',src:'jev'})}};
  const rain=new Reactions(sys);a.plan=[{s:0,e:24,kind:'leisure',place:'park'}];
  await rain.askRain(a,'rain',{shelter:'try the café',carry_on:'go on'},'carry_on','cafe',false);
  assert.match(lines[0],/Decided to try/);
  const reached=()=>K.list(a.id).find(r=>r.version==='sheltered');
  a.at='cafe';ctx.bus.emit('npc:arrived',{npc:a,place:'cafe'});await Promise.resolve();assert.ok(!reached());
  ctx.bus.emit('npc:arrived',{npc:a,place:'cafe'});a.inside=true;await Promise.resolve();
  assert.equal(reached().place,'cafe');
});

test('a reported crash, the impact itself and the noise are three separate things',()=>{
  const {ctx,K,M,a,b,c,d}=scene();
  wireEncounters(M);
  ctx.bus.emit('player:crash',{impact:9,x:0,z:0});
  const [eye]=K.list(a.id),[glimpse]=K.list(b.id),[noise]=K.list(c.id);
  assert.equal(eye.topic,'traffic');assert.equal(glimpse.partial,true);
  assert.equal(noise.mode,'heard');assert.doesNotMatch(noise.text,/vehicle|pedestrian|driver/);
  assert.equal(K.list(d.id).length,0);K.tell(a.id,d.id,eye);
  assert.equal(K.list(d.id)[0].source,a.id);
});

test('an umbrella is no evidence of lightning, a harvest of a tractor, or an operation of an appointment',async()=>{
  const {O,a,ctx,K}=scene();
  for(const [topic,version,text,question] of [
    ['weather','umbrella','An umbrella went up in the rain.','Did you see any lightning?'],
    ['farming','harvest','The harvest came in.','Did you see the tractor?'],
    ['care','operation','There was an operation.','Did you hear about the care appointment?']
  ]){
    O.record(a,{...card,topic,event:topic,version,text});
    const result=await interview(ctx,a,question);
    assert.ok(result.interview);assert.equal(result.statement,undefined);
    assert.match(result.say,/can’t tell/);
  }
  assert.match((await interview(ctx,a,'What did you see at the farm?')).say,/harvest/);
  assert.deepEqual(K.list('player'),[]);
});

test('public notices become available when posted. Admission, causes, helpers and eyewitnesses are not invented',()=>{
  const {ctx}=scene();
  const T={U:{ctx,npc:ctx.npcs.get,now:()=>ctx.time.worldSeconds,day:()=>1,hour:()=>10,name:id=>id,placeName:id=>id},
    R:()=>.95,recentNews:[]};
  const chat=new Chat(T);
  for(const kind of ['admitted','fire','fireOut','bus','closed'])chat.news(kind,{placeId:'bakery'},1);
  assert.equal(T.recentNews.length,0);
  assert.equal(chat.queue.length,4);
  ctx.time.worldSeconds+=1000;chat.tick();
  assert.equal(T.recentNews.length,4);assert.equal(chat.list().length,4);
  assert.ok(chat.list().every(m=>m.from==='council'));
  assert.doesNotMatch(JSON.stringify(chat.list()),/ambulance|driver|fire crew|saw|no staff|engine|twenty minutes/i);
});

test('a rumour and a public bulletin can reach available members only, with news identified as a report',async()=>{
  const {ctx,M,a,b,c,d,K}=scene();
  const ids=[a.id,b.id,c.id];
  ctx.town={chat:{members:()=>ids.map(id=>({id}))}};
  ctx.phones={has:id=>id!==c.id};
  b.animMode='sleep';
  assert.deepEqual(readers(M),[a]);
  const r=new Rumours(M);M.rnd=()=>0;
  const given={id:'r1',state:'spreading',knows:new Map(),doubters:new Set(),believers:new Set()};
  r.items=[given];
  const to=[];r.believe=id=>to.push(id);
  r.onChat({msg:{kind:'rumour',from:'player',rid:'r1'}});
  assert.deepEqual(to,[a.id]);
  wireEncounters(M);
  for(let id=1;id<=200;id++)ctx.bus.emit('town:chat',{msg:{from:'council',ref:{news:'bus'},id,
    text:'An interruption to the number 7 service was reported.'}});
  assert.equal(K.list(a.id).length,1);
  const row=K.list(a.id)[0];assert.equal(row.mode,'heard');assert.equal(row.source,'council');
  assert.match((await interview(ctx,a,'Did you hear about the bus?')).say,/community chat/);
  for(const other of [b,c,d])assert.deepEqual(K.list(other.id),[]);
});
