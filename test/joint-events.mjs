import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { tickEvents, eventOptions, startEvent, resumeEvents } from '../src/town/joint-events.js';
import { Attend } from '../src/town/attend.js';
import { Gatherings } from '../src/town/gatherings.js';
import { DAY } from '../src/town/util.js';

function festival(){
  const {board:B,ctx,list,memories}=village(),U=B.U;
  const T=ctx.town.T={U};
  T.attend=new Attend(T);
  ctx.town.gatherings=new Gatherings(T);
  ctx.lives.stub=true; // exercise Attend's ordinary schedule patch
  const p={id:'kit',type:'festival',stage:'ready',shares:[{id:'Jo'},{id:'Sam'}],log:[],uses:0,due:[]};
  B.rows.push(p);
  const [host,guest]=list;
  U.bond(host.id,guest.id,45);
  const arrive=n=>Object.assign(n,{at:'square',position:{...U.placePos('square')},inside:false});
  arrive(host);
  const choices=()=>eventOptions(B,p,host);
  const start=id=>startEvent(B,p,host,choices().find(o=>o.id===id),'model').status;
  const step=(day,hour)=>{
    Object.assign(ctx.time,{day,hour,worldSeconds:(day-1)*DAY+hour*3600});
    tickEvents(B);
  };
  return {B,p,host,guest,list,ctx,choices,start,step,memories,arrive};
}

{
  const {B,p,guest,choices,step,ctx,start}=festival();
  const ids=()=>choices().map(o=>o.id);
  assert(ids().includes('fair')&&!ids().includes('market'));
  assert.equal(eventOptions(B,p,B.U.npc('Al')).length,0);
  p.stage='repair';assert.deepEqual(choices(),[]);p.stage='ready';
  step(3,15);assert(!ids().includes('fair'));
  step(10,19);assert(ids().includes('market'));
  step(17,17);assert(!ids().includes('market'));
  step(18,10);assert(!ids().includes('market')&&!ids().includes('fair'));
  guest.life.dead=true;assert.equal(start('surprise-Sam'),'failed');
  ctx.world.weather='storm';assert.deepEqual(choices(),[]);
}

{
  const {B,p,host,guest,list,ctx,choices,start,step,memories,arrive}=festival();
  const before=list.map(n=>B.U.balance(n.id));
  assert.equal(start('surprise-Sam'),'done');
  assert.deepEqual(choices(),[]);
  assert.equal(start('party'),'failed');
  step(1,17.5);
  assert(host.plan.some(b=>b.act==='town:festival'));
  assert(!memories.some(([id,text])=>id==='Sam'&&/surprise/i.test(text)));
  assert.deepEqual(p.event.arrived,[]);
  // Rebuilding today's schedule on load must restore the journey once.
  p.event=JSON.parse(JSON.stringify(p.event));guest.plan=[];
  step(1,17.75);assert.equal(guest.plan.length,1);
  step(1,18);assert.deepEqual(p.event.arrived,[]);
  arrive(guest);guest.onBus=true;
  step(1,18.17);assert.deepEqual(p.event.arrived,[]);
  guest.onBus=false;guest.needs={social:.4};
  step(1,18.33);step(1,18.5);
  assert.equal(B.U.aff(host.id,guest.id),49);
  assert(guest.needs.social>.4);
  assert.deepEqual(p.event.arrived,['Jo','Sam']);
  assert(memories.some(([id,text])=>id==='Sam'&&/Surprise party/.test(text)));
  const count=memories.length,restored=[];
  ctx.lives.divert=(id,b)=>{assert.equal(b.reason,'town:festival');assert.equal(b.until,19);return true;};
  ctx.npcs.resumeGathering=ids=>restored.push(...ids);
  resumeEvents(B);
  assert.deepEqual(restored,['Jo','Sam']);
  guest.life.hospital={};
  resumeEvents(B);
  assert.deepEqual(restored,['Jo','Sam','Jo']);
  delete guest.life.hospital;
  assert.equal(memories.length,count);
  assert.equal(B.U.aff(host.id,guest.id),49);
  step(1,19);step(1,20);
  resumeEvents(B);assert.equal(restored.length,3);
  assert.equal(p.event,undefined);assert.equal(p.uses,1);
  assert.equal(p.events.length,1);assert(p.events[0].success);
  assert.deepEqual(list.map(n=>B.U.balance(n.id)),before);
  assert.deepEqual(choices(),[]);
  assert.equal(ctx.time.day,1);
}

{
  const {B,p,guest,list,ctx,start,step,arrive}=festival();
  step(1,21);
  const news=[];
  ctx.bus.on('town:news',e=>news.push(e.text));
  assert.equal(start('theatre'),'done');
  assert.equal(p.event.day,2);
  assert.equal(news.length,1);
  list[2].plan=[{s:18.5,e:19.5,kind:'errand'}];
  list[3].age=16;
  step(2,18.5);
  assert.deepEqual(p.event.guests,['Jo','Sam']);
  arrive(guest);
  step(2,19);
  assert.deepEqual(p.event.arrived,['Jo','Sam']);
  ctx.world.weather='storm';
  step(2,19.5);
  assert.equal(p.uses,1);
  assert.equal(news.length,2);
  assert.match(p.events[0].text,/The Last Ferry.+2 attended.+weather/);
  assert.equal(B.U.aff('Jo','Sam'),47);
}

for(const conflict of ['weather','work','hall','refusal','clash','missed','skip']){
  const {B,p,guest,start,step,ctx,arrive}=festival();
  p.events=Array.from({length:12},()=>({day:0}));
  if(conflict==='refusal'){
    B.U.bond('Sam','Jo',-29);
    guest.needs={stress:1};guest.persona={social:'introvert'};
  }
  assert.equal(start('surprise-Sam'),'done');
  if(conflict==='weather')ctx.world.weather='rain';
  if(conflict==='work')guest.plan=[{kind:'work',s:17,e:20}];
  if(conflict==='hall')ctx.town.T.society={reserved:id=>id==='Sam'};
  if(conflict==='clash')ctx.town.T.projects={cur:{venue:'square',dayOf:1,start:18,dur:2}};
  if(conflict!=='skip'){
    step(1,17.5);
    if(conflict==='missed'){
      arrive(guest);guest.position.x+=50;step(1,18);
      assert.deepEqual(p.event.arrived,[]);
    }else assert.equal(p.event,undefined,conflict);
  }
  step(5,10);
  assert.equal(p.uses,0);assert.equal(p.events.length,12);assert.equal(p.events[0].success,false);
  assert(!p.events[0].text.includes('Sam'));
  assert(!guest.plan.some(b=>b.act==='town:festival')||conflict==='missed');
}
console.log('PASS seasonal events, surprise, real attendance, reload, conflicts, weather, expiry and balances');
