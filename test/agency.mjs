import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { Agency } from '../src/town/agency.js';
import { contextText } from '../src/town/agency-projects.js';
import { DAY } from '../src/town/util.js';

const proposal={aim:'Publish a bird atlas of Merrowby',goal:'Make an illustrated field guide for the allotments',motive:'My neighbours love the robins.',
  obstacle:'It is hard to find a quiet corner.',tomorrow:'Write a caption for each sketch.',notes:[1,99],
  steps:[{kind:'practise',subject:'sketching',since:0},{kind:'practise',subject:'writing'}]};

function village(size=1,ask){
  const list=Array.from({length:size},(_,i)=>({name:'Resident '+i,id:'p'+i,role:'townsfolk',age:30,
    life:{health:1,happy:.65,hobbies:['reading']},home:'cottage',inside:true,settled:true,at:'cottage',
    rel:new Map(),distCam:i*400,plan:[],needs:{stress:.6},pocket:[]}));
  const notes=[],events=[],bus=new EventEmitter();
  bus.on('agency:record',e=>events.push(e));
  const ctx={bus,time:{day:1,hour:8,worldSeconds:28800},brain:{online:!!ask,ask},
    npcs:{list,get:id=>list.find(n=>n.id===id)},layout:{place:id=>id?{name:id}:null},
    minds:{add:(id,m)=>notes.push(m),recall:id=>[{key:id+'/bird',kind:'event',text:'A robin visited the allotments.',day:1},
      {key:'other',kind:'message',text:'I saw a poster.'}]},town:{}};
  const a=ctx.town.agency=new Agency(ctx);
  const advance=(steps=1)=>{
    for(let i=0;i<steps;i++){
      const t=ctx.time;
      t.worldSeconds+=600;
      t.hour=t.worldSeconds%DAY/3600;
      t.day=Math.floor(t.worldSeconds/DAY)+1;
      a.tick();
    }
  };
  return {a,ctx,advance,notes,events,list};
}

test('a gym workout needs twenty settled minutes inside and is available at the next review',async()=>{
  let facts;
  const {a,list,advance,notes}=village(1,q=>{
    facts=JSON.parse(q.messages[0].content);
    return {json:{...proposal,steps:[{kind:'practise',subject:'exercise'}]}};
  });
  const n=list[0];n.at='gym';n.inside=false;
  a.tick();await Promise.resolve();advance(3);
  const r=a.of(n.id);
  assert.deepEqual(r.skills,{});assert.equal(notes.length,0);
  n.inside=true;advance(2);n.settled=false;advance();
  n.settled=true;advance(2);assert.deepEqual(r.skills,{});
  advance();assert.deepEqual(r.skills,{exercise:1});
  assert.match(notes[0].text,/twenty minutes on exercise at gym/);
  a.review(n,true);
  assert.equal(facts.practice.exercise,1);
  assert.ok(facts.recent.includes(notes[0].text));
});

test('even the furthest residents get a daily review, without a provider or a camera',()=>{
  for(const size of [119,150]){
    const {a,ctx,advance,list}=village(size);
    list.push({id:'story',role:'story'});
    advance(84);
    assert.equal(a.people.size,size);
    assert.ok([...a.people.values()].every(r=>r.reviewed===1&&r.plan?.source==='local'));
    assert.equal(a.counters.calls,0);
    list[0].despawned=true;
    advance(144);
    assert.equal(ctx.time.day,2);
    assert.ok(!a.of('p0'));
    assert.ok([...a.people.values()].every(r=>r.reviewed===2));
  }
});

test('model turns rotate across days and are capped even if replies are immediate',async()=>{
  const seen=new Set();
  const {a,advance}=village(119,req=>{
    const facts=JSON.parse(req.messages[0].content);
    seen.add(facts.name);
    return {json:proposal};
  });
  for(let i=0;i<221;i++){advance();await Promise.resolve();}
  assert.equal(a.counters.calls,18);
  assert.equal(a.counters.model,36);
  assert.equal(seen.size,36);
});

test('original multi-step goal, cited memories, interrupted practice and save continuity',async()=>{
  let request;
  const {a,ctx,advance,notes,events,list}=village(1,q=>{request=q;return {json:proposal};});
  a.tick();
  await Promise.resolve();
  assert.equal(request.tier,'ambient');
  assert.equal(a.of('p0').plan,undefined);
  ctx.time.hold=true;a.tick();assert.equal(events.length,0);
  ctx.time.hold=false;advance();
  const r=a.of('p0');
  assert.equal(r.plan.goal,proposal.goal);
  assert.equal(r.plan.source,'model');
  assert.deepEqual(r.plan.evidence.map(m=>m.id),['p0/bird']);
  assert.equal(r.plan.index,0);
  assert.equal(notes.length,0);
  list[0].talkingToPlayer=true;advance(2);
  list[0].talkingToPlayer=false;advance(2);
  assert.equal(r.plan.index,0);
  advance();assert.equal(r.plan.index,1);
  const save=JSON.parse(JSON.stringify(a.serialize()));
  a.load(save);advance(3);
  assert.equal(a.of('p0').plan.status,'done');
  assert.equal(a.of('p0').project.aim,proposal.aim);
  assert.equal(a.of('p0').project.completed,1);
  assert.match(a.of('p0').project.history[0].text,/writing/);
  assert.deepEqual(a.of('p0').skills,{sketching:1,writing:1});
  assert.equal(save.people[0][1].plan.index,1);
  assert.equal(notes.length,1);
  assert.equal(events.at(-1).link,r.plan.link);
  assert.equal(events.at(-1).source,'model');
});

test('stale answers cannot cross a load or attach to another resident',async()=>{
  let answer;
  const {a,ctx,advance,events}=village(1,()=>new Promise(ok=>answer=ok));
  a.tick();
  a.load();
  answer({json:proposal});await Promise.resolve();
  ctx.time.paused=true;advance();assert.equal(events.length,0);
  ctx.time.paused=false;advance();
  ctx.npcs.list[0]={...ctx.npcs.list[0]};
  answer({json:proposal});await Promise.resolve();advance();
  assert.equal(a.counters.model,0);
  assert.equal(events.length,0);
});

test('invalid, unavailable and interrupted model turns yield clearly local decisions',async()=>{
  for(const reply of [null,{json:{...proposal,steps:[{kind:'createMoney'}]}},{json:{...proposal,steps:Array(6).fill(proposal.steps[0])}}]){
    const {a,advance}=village(1,()=>reply);
    a.tick();await Promise.resolve();advance();
    assert.equal(a.of('p0').plan.source,'local');
    assert.ok(a.of('p0').plan.reason);
    assert.equal(a.counters.model,0);
  }
  const {a,ctx,advance}=village(4,()=>assert.fail('no provider call during time away'));
  ctx.catchingUp=true;advance(2);
  assert.equal(a.counters.calls,0);
  assert.equal(a.counters.local,4);
});

test('the busiest prompts fit a single server message without corrupting the JSON or source data',()=>{
  const available={places:['park'],purchases:Array(24).fill({place:'shop',item:'water',amount:2})};
  const data={name:'Jill',contacts:Array(28).fill({name:'Nora',id:'friend'}),groups:Array(26).fill({purpose:'A'.repeat(150)}),
    recent:['B'.repeat(180)],evidence:[{text:'a note'}],available};
  const text=contextText(data);
  assert.ok(text.length<=6000);
  assert.equal(JSON.parse(text).evidence[0].text,'a note');
  assert.equal(available.purchases.length,24);
});

test('a shared act is traceable from its recipient without claiming the recipient made the plan',async()=>{
  const {a,list,ctx,advance}=village(2,()=>({json:{...proposal,steps:[{kind:'talk',person:'p1',text:'Have you seen the robins?'}]}}));
  list[0].position={x:0,z:0};list[1].position={x:1,z:0};
  a.review(list[0],true);
  await Promise.resolve();advance();
  const event=a.of('p1').log.find(e=>e.type==='effect');
  assert.equal(event.link,a.of('p0').plan.link);
  assert.equal(event.person,'p0');
  assert.equal(event.source,'model');
  assert.equal(ctx.time.day,1);
});

test('a missed conversation can lead to a phone message without turning interest into consent',async()=>{
  const {a,list,ctx,advance}=village(2,()=>({json:{...proposal,steps:[
    {kind:'talk',person:'p1',text:'Would you help illustrate the field guide?'}]}}));
  const sent=[];
  ctx.phones={has:()=>true,contacts:()=>[list[1]],text:async(from,to,text)=>{sent.push(text);return {read:true};}};
  list[0].position={x:0,z:0};list[1].position={x:100,z:0};
  a.review(list[0],true);
  await Promise.resolve();advance();
  const r=a.of('p0');
  assert.equal(r.plan.status,'failed');
  ctx.brain.online=false;
  advance(6);
  assert.equal(r.plan.source,'local');
  assert.equal(r.plan.steps[0].kind,'text');
  advance();await Promise.resolve();await Promise.resolve();advance();
  assert.deepEqual(sent,['Would you help illustrate the field guide?']);
  assert.equal(r.plan.status,'done');
  assert.match(r.log[0].text,/read my message/);
});

test('a change of health interrupts a project, prompts a new review and keeps the original reason',async()=>{
  const {a,ctx,advance,list}=village(1,()=>({json:proposal}));
  a.tick();await Promise.resolve();advance();
  list[0].life.health=.35;advance();
  const r=a.of('p0');
  assert.equal(r.plan.status,'failed');
  assert.match(r.plan.block,/health/);
  ctx.brain.online=false;
  advance(5);assert.equal(r.reviews,1);
  advance();assert.equal(r.reviews,2);
  assert.equal(r.prior.goal,proposal.goal);
  assert.equal(r.plan.source,'local');
  assert.equal(r.prior.source,'model');
  assert.equal(r.project.aim,proposal.aim);
  assert.equal(r.project.setbacks,1);
  assert.notEqual(r.plan.goal,r.prior.goal);
});

test('reloading within one decision interval grants no extra reviews or actions',()=>{
  const {a,ctx,advance}=village(8);
  a.tick();
  const before=a.serialize();
  ctx.time.worldSeconds+=120;
  ctx.time.hour=ctx.time.worldSeconds/3600;
  for(let i=0;i<2;i++){
    a.load(a.serialize());a.tick();
    assert.deepEqual(a.serialize(),before);
  }
  advance();
  assert.equal(a.counters.local,before.counters.local+2);
});

test('taking the bus or driving during an agreed trip is neither arrival nor a failed plan',async()=>{
  for(const mode of ['onBus','driving']){
    const {a,list:[n],ctx,advance}=village(1,()=>({json:{...proposal,
      steps:[{kind:'travel',place:'park'},{kind:'practise',subject:'sketching'}]}}));
    ctx.lives={divert:(_,{from,until,place,reason,kind})=>{
      n.plan=[{s:from,e:until,place,kind,act:reason}];return true;
    }};
    a.tick();await Promise.resolve();advance();
    n.goalBlock=n.plan[0];
    Object.assign(n,{[mode]:true,hidden:true,inside:false,settled:false,at:null});
    a.load(a.serialize());advance(2);
    const r=a.of(n.id);
    assert.equal(r.plan.status,'active');assert.equal(r.plan.index,0);
    assert.equal(r.skills.sketching,undefined);
    Object.assign(n,{[mode]:false,hidden:false,settled:true,at:'park'});
    advance();assert.equal(r.plan.index,1);
    advance(3);assert.equal(r.skills.sketching,1);
    assert.equal(r.plan.status,'done');
  }
});

test('the founder’s next group action belongs to their original ambition after saving',async()=>{
  const {a,list:[n],advance}=village(1,()=>({json:{...proposal,steps:[
    {kind:'found',name:'Bird Club',purpose:'Share a sketch a day'}]}}));
  a.tick();await Promise.resolve();advance();
  const [g]=a.groups.list();
  a.load(a.serialize());
  const r=a.of(n.id);
  assert.equal(r.plan.steps[0].group,g.id);
  assert.equal(r.log[0].group,g.id);
  r.reviews++;
  a.propose(n,r,{goal:'Leave the club',steps:[a.check(n,{kind:'leave',group:g.id})]},'local');
  advance();
  assert.equal(a.groups.list().length,0);
  assert.equal(r.project.completed,2);
  assert.match(r.project.history[0].text,/Left Bird Club/);
});
