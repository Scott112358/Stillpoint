import { test } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/pursuits/index.js';
import { Ledger } from '../src/econ/ledger.js';
import { Emergency } from '../src/phones/emergency.js';
import { boardWatch, followEngine, standDown } from '../src/life/fire-watch.js';
import { Routine } from '../src/npc/routine.js';
import * as layout from '../src/core/layout.js';
import { Care } from '../src/lives/care.js';
import { installPublicDesks } from '../src/activities/public-desks.js';
import { schoolSpot } from '../src/npc/school.js';
import { hoursOf, shopOpen } from '../src/econ/catalog.js';

test('school and office close for the weekend, and school closes at 16:15',()=>{
  for (const id of ['school','office']) {
    assert.equal(shopOpen(hoursOf(id),11,0),true);
    for (const day of [5,6])assert.equal(shopOpen(hoursOf(id),11,day),false);
  }
  assert.equal(shopOpen(hoursOf('school'),16.25,2),false);
});

test('reception offers anonymous work only when the visitor has no class or the teacher is away',async()=>{
  const staff={id:'teacher',name:'Elin',jobKey:'teacher',at:'school',inside:true,settled:true,
    goalBlock:{kind:'work',place:'school'},spot:{room:'A'}};
  const pos={id:1,kind:'counter',x:0,z:0},items=[],rows=[],notices=[];
  const ctx={time:{hour:10,day:1},player:{position:pos},npcs:{list:[staff]},
    world:{isIndoors:()=> 'school',interiors:{school:{furniture:[pos]}}},
    econ:{inHours:()=>true},ui:{showChoice:async v=>{rows.push(v);return null;}}};
  installPublicDesks({ctx,state:{},free:()=>true,say:msg=>notices.push(msg),reg:d=>items.push(d)});
  const run=()=>items[0].acts()[0].run();
  await run();
  assert.ok(!rows[0].options.some(x=>x.value==='help'));
  staff.hidden=true;await run();assert.match(notices.pop(),/No teacher/);
  ctx.econ.inHours=()=>false;await run();assert.match(notices.pop(),/closed/);
  ctx.time.paused=true;await run();assert.match(notices.pop(),/time run/);
});

test('a friend or collector can draw a pupil to their group, without reusing occupied spots',()=>{
  const friend={spot:{group:2,place:'school'}};
  const R={sys:{byId:new Map([['mate',friend]])},rng:()=>.1};
  const spots=[{group:1},{group:2},{group:2}];
  const child={friends:[{id:'mate'}]};
  assert.equal(schoolSpot(R,child,spots,[0,2],'playground'),2);
  assert.equal(schoolSpot(R,child,spots,[0],'playground'),0);
});

test('a planned pickup cannot collect remotely, and siblings walk together to their own home',()=>{
  const carer={id:'gran',age:60,home:'other',inside:true,at:'other',settled:false,life:{today:{}}};
  const kids=['sam','lou'].map(id=>({id,first:id,age:7,home:'family',inside:true,settled:true,at:'school',
    life:{today:{collected:'gran'}}}));
  const S={byId:new Map([carer,...kids].map(n=>[n.id,n])),log(){},hour:()=>15.25,
    blockNow:()=>({act:'waiting'}),replan:(n,s,e,kind,place,extra)=>n.plan={kind,place,s,e,...extra}};
  const care=new Care(S);for(const n of kids)care.pickups.set(n.id,carer.id);
  care.atGate(kids[0]);
  assert.equal(kids[0].life.today.pickedUp,undefined);
  carer.at='school';
  care.atGate(kids[0]);
  assert.equal(kids[0].life.today.pickedUp,undefined);
  carer.settled=true;
  care.atGate(kids[0]);
  assert.equal(care.pickups.size,0);
  assert.equal(carer.plan.kind,'visit');
  for(const n of [carer,...kids]){
    assert.equal(n.plan.place,'family');
    assert.deepEqual(n.plan.escort,{leader:'gran',children:['sam','lou']});
  }
  assert.equal(care.collected(carer,'lou'),false);
});

test('the bell changes the school block at noon and 12:45, never one lesson early',()=>{
  const morning={s:8.92,e:12,kind:'school',place:'school',tag:'desk'};
  const lunch={...morning,tag:'playground',s:12,e:12.75};
  const afternoon={...morning,s:12.75,e:15.2};
  const n={id:'child',position:{x:1,z:1},goalBlock:morning,plan:[morning,lunch,afternoon],
    goal:{kind:'spot',block:morning},inside:true,at:'school',settled:true};
  const ctx={layout,time:{hour:10,worldSeconds:36000},world:{weather:'clear'}};
  const R=new Routine({ctx,rnd:()=>.5});
  const calls=[];
  R.reseat=(_,block)=>calls.push(block.tag);
  for (const hour of [10,11.99,12,12.3,12.74,12.75,14]){
    ctx.time.hour=hour;
    R.think(n);
    assert.equal(n.goalBlock,hour<12?morning:hour<12.75?lunch:afternoon);
  }
  assert.deepEqual(calls,['playground','desk']);
});

function office(balance=120){
  const p={position:{x:0,z:0},stats:{money:42.5,energy:80,hunger:90,mood:55},addMoney(v){this.stats.money+=v;}};
  const when={day:1,hour:10,worldSeconds:36000,clockString:()=> '10:00'};
  const employee={inside:true,settled:true,spot:{kind:'counter'}};
  const choices=[], prompts=[];
  let room='office',open=true;
  const ctx={player:p,time:when,layout,world:{isIndoors:()=>room,doorOf:()=>p.position,playerIndoors:'office'},
    staffing:{present:()=>[employee],ring:()=>({})},
    ui:{toast(){},showChoice:async({options})=>{
      prompts.push(options);
      const v=choices.shift();
      if(v!==undefined)assert.ok(options.some(o=>o.value===v));
      return v;
    },waitUntil:async t=>{when.worldSeconds=t;when.hour=t/3600;return {reached:true};}}};
  const ledger=new Ledger(ctx);
  ledger.open('office','org','Calder & Finch',balance);
  ledger.seal(1);
  ctx.econ={pay:ledger.pay.bind(ledger),account:id=>({balance:ledger.balance(id)}),hiring:()=>true,inHours:()=>open};
  const game=init(ctx);
  return {ledger,game,employee,p,prompts,choose:async(...v)=>{choices.push(...v);await game.office();assert.equal(choices.length,0);},
    close:()=>{open=false;},leave:()=>{room=null;}};
}
test('office work debits the employer, transfers tax, and cannot pay twice after reloading',async()=>{
  const {ledger,game,choose,p}=office();
  const outside=ledger.outside;
  await choose('work',1,0);
  assert.equal(ledger.balance('office'),103);
  assert.equal(ledger.outside-outside,306);
  assert.equal(+p.stats.money.toFixed(2),56.44);
  assert.equal(ledger.audit().drift,0);
  const save=game.serialize();game.load(null);game.load(save);
  await choose('work');
  assert.equal(ledger.balance('office'),103);
  assert.equal(ledger.audit().drift,0);
});
test('no office shift after hours, from outside, without a supervisor or without a funded hour',async()=>{
  for(const block of ['close','leave','away','insolvent']){
    const s=office(block==='insolvent'?16:100);
    if(block==='away')s.employee.hidden=true;
    else s[block]?.();
    await s.choose();
    assert.ok(!s.prompts.some(list=>list.some(o=>o.value==='work')));
    assert.equal(s.game.serialize().work.job,null);
    assert.equal(s.ledger.audit().drift,0);
  }
});

test('a second explicit fire report cannot mobilise the same incident twice',()=>{
  const E=new Emergency({time:{},layout},{name:()=> 'Caller'},null,()=>{});
  const incident={id:'inc1',services:['fire'],called:['fire']};
  assert.equal(E.call999('player',{service:'fire',incident}).duplicate,true);
  assert.equal(E.stats.calls,0);
});
test('only the duty watch goes out and travels in the engine, and a new override wins',()=>{
  const crew=[1,2,3,4].map(id=>({id,at:'firestation',goalBlock:{place:'firestation',kind:'work'},
    jobKey:'firefighter',inside:true,position:{},setOverride(task){this.override=task;this.hidden=!!task;}}));
  crew[0].life={today:{off:true}};
  const ctx={npcs:{list:crew,get:id=>crew[id-1]},world:{doorOf:()=>({x:8,z:11})}};
  const job={v:{id:'engine',x:3,z:1}};
  boardWatch(ctx,job,2);
  assert.deepEqual(job.fireCrew,[2,3]);
  job.v.x=13;
  followEngine(ctx,job);
  assert.equal(crew[1].position.x,13);
  crew[2].setOverride({type:'hide',hospital:true});
  standDown(ctx,job);
  assert.equal(crew[1].override,null);
  assert.equal(crew[1].hidden,false);
  assert.equal(crew[1].position.z,11);
  assert.equal(crew[2].override.hospital,true);
});
