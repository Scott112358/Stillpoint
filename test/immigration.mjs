import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/generations/index.js';
import { birthday, emptyKin, welcome } from '../src/generations/roster.js';
import { Recruitment } from '../src/econ/recruitment.js';
import { Ledger } from '../src/econ/ledger.js';
import { SAVINGS, WAGES } from '../src/econ/catalog.js';
import { JOBS } from '../src/npc/jobs.js';

function village(size=119){
  const list=[],time={day:1,hour:10},get=id=>list.find(n=>n.id===id);
  function spawn(s){
    const n={role:'townsfolk',kin:emptyKin(),life:{health:1},friends:[],rel:new Map(),look:{},
      persona:{name:s.id,first:s.id,traits:[]},...s};
    n.name=n.persona.name;n.job=JOBS[n.jobKey].label;
    list.push(n);return n;
  }
  for(let i=0;i<size;i++)spawn({id:'p'+i,home:'h'+i,age:34,sex:'f',jobKey:'office'});
  const ctx={time,layout:{FLATS:[{id:'empty'}]},rng:makeRng(132),
    bus:{on(){},emit(){}},lives:{refreshRoster(){},transition(n,k){n.jobKey=k;}},
    npcs:{list,get,spawn,despawn:id=>list.splice(list.indexOf(get(id)),1),replan(){}}};
  const ledger=new Ledger(ctx);
  ledger.open('hospital','org','Hospital',5000);
  ledger.open('council','org','Council',5000);
  const E={ctx,ledger,clock:time,npc:get,npcList:()=>list,trade:{hiring:()=>true,debt:()=>0},
    payroll:{rate:job=>WAGES[job][0]}};
  ctx.econ={recruitment:new Recruitment(E).api(),account:id=>({balance:ledger.balance(id)}),
    pay:(...args)=>ledger.pay(...args),refreshRoster(){
      for(const n of list)ledger.open(n.id,'npc',n.name,SAVINGS[n.jobKey]??100);
    }};
  ctx.econ.refreshRoster();ledger.seal(size);
  const G=init(ctx),I=G.immigration;
  return {G,I,ctx,time,list,ledger};
}

test('opt-in preserves every penny and the 120-person save, including Nell',()=>{
  const {G,I,ledger}=village(),before=ledger.serialize(),old=G.serialize();
  assert.equal(I.capacity().occupied,120);
  assert.equal(I.invite('doctor'),false);
  assert.equal(I.expand(),true);
  assert.equal(I.expand(),false);
  assert.equal(I.capacity().max,150);
  assert.equal(I.capacity().available,30);
  const expanded=G.serialize();
  G.load(old,ledger.capacity);
  assert.equal(I.capacity().max,120);
  G.load(expanded,ledger.capacity);
  assert.equal(I.capacity().max,150);
  assert.deepEqual(ledger.serialize(),before);
});

test('council advert, refusal and qualified arrival with a single fee and finite savings',async()=>{
  const {G,I,ctx,time,ledger}=village(3);
  I.expand();
  const before=ledger.audit();
  assert.ok(I.invite('doctor'));
  assert.equal(ledger.balance('council'),4970);
  assert.equal(ledger.balance('outside'),before.outside+30);
  assert.equal(I.invite('doctor'),false);
  assert.equal(welcome(G),false);
  ctx.brain={online:true,ask:async()=>({json:{pick:'decline',reason:'ties'}})};
  time.day++;await I.update();
  assert.equal(I.view()[0].declined,1);
  assert.equal(G.occupied(),3);
  G.load(G.serialize(),ledger.capacity);
  ctx.brain.ask=async()=>({json:{pick:'move',reason:'pay'}});
  time.day++;await I.update();
  const a=I.view()[0],n=G.get(a.id);
  assert.equal(a.hires,1);assert.equal(a.applicants,2);
  assert.equal(n.home,'empty');assert.equal(n.jobKey,'doctor');
  assert.ok(n.age>=28&&n.age<=62);
  assert.equal(ledger.balance(n.id),SAVINGS.doctor);
  assert.equal(ledger.balance('outside'),before.outside+30-SAVINGS.doctor);
  assert.equal(ledger.balance('council'),4970);
  assert.equal(ledger.audit().grand,before.grand);assert.equal(ledger.audit().drift,0);
  assert.equal(G.cap,149);assert.equal(ledger.capacity,3);
  assert.equal(G.occupied(),4);
  assert.equal(I.invite('doctor'),false);
});

test('stale replies cannot hire after reload, local hire or loss of funding',async()=>{
  for(const change of ['reload','hire','funds']){
    const {G,I,ctx,time,ledger,list}=village(2);
    I.expand();assert.ok(I.invite('doctor'));
    let reply;
    ctx.brain={online:true,ask:()=>new Promise(resolve=>reply=resolve)};
    time.day++;const request=I.update();
    if(change==='reload')G.load(G.serialize(),ledger.capacity);
    if(change==='hire')list[0].jobKey='doctor';
    if(change==='funds')ledger.pay('hospital','outside',5000);
    reply({json:{pick:'move',reason:'home'}});await request;
    assert.equal(G.occupied(),2);assert.equal(I.view()[0].hires,0);
    assert.equal(I.view()[0].active,change==='reload');
    assert.equal(ledger.audit().drift,0);
  }
});

test('no advert without budget, a place and a safe home, including child reservations',()=>{
  const {G,I,ledger,list}=village(2);
  G.cap=4;
  G.s.young.push({home:'empty'});
  G.s.expecting.push({parents:['p0']});
  assert.equal(I.capacity().reserved,2);assert.equal(I.options().length,0);
  G.cap++;
  list[1].kin.children.push('child');
  assert.equal(I.options().length,0);
  G.s.young=[];
  ledger.pay('council','outside',4971);
  assert.equal(I.invite('doctor'),false);
  assert.equal(ledger.balance('council'),29);
});

test('local choices allow voluntary sharing and protect existing households',()=>{
  const {G,I,time,list}=village(8);
  G.homes=G.homes.filter(h=>h!=='empty');
  I.expand();assert.ok(I.invite('doctor'));
  for(let i=0;i<8;i++){time.day++;I.update();}
  const a=I.view()[0];
  assert.equal(a.source,'local');assert.equal(a.hires,1);
  const n=G.get(a.id),host=G.get(n.kin.flatmates[0]);
  assert.equal(host.home,n.home);assert.deepEqual(host.kin.flatmates,[n.id]);
  assert.equal(list.length,9);
});

test('college leavers retain ongoing training and cannot take restricted jobs on birthdays',()=>{
  const {G,ctx,list}=village(3);
  ctx.econ.studying=id=>id==='p0';
  ctx.econ.qualified=(id,job)=>id==='p2'&&job==='police';
  ctx.econ.requiresTraining=job=>job!=='shopassist';
  for(const n of list){n.jobKey='student';n.age=21;birthday(G,n,20);}
  assert.equal(list[0].jobKey,'jobless');assert.equal(list[1].jobKey,'shopassist');
  assert.equal(list[2].jobKey,'jobless');
});

test('advert expires without another fee if all seven people decline',async()=>{
  const {I,ctx,time,ledger}=village(2);
  I.expand();
  ctx.econ.education={view:()=>[{job:'doctor',active:true}]};
  assert.equal(I.invite('doctor'),false);
  ctx.econ.education={view:()=>[],affordable:()=>false};
  assert.equal(I.invite('doctor'),false);
  delete ctx.econ.education;
  assert.ok(I.invite('doctor'));
  ctx.brain={online:true,ask:async()=>({json:{pick:'decline',reason:'hours'}})};
  for(let i=0;i<8;i++){time.day++;await I.update();await I.update();}
  const report=I.view()[0];
  assert.equal(report.declined,7);
  assert.equal(report.hires,0);
  assert.equal(report.active,false);
  assert.equal(ledger.balance('council'),4970);
  assert.equal(ledger.audit().drift,0);
});

test('a child reservation made before the applicant replies blocks the move',async()=>{
  const {I,G,ctx,time}=village(2);
  G.cap=3;
  assert.ok(I.invite('doctor'));
  let reply;
  ctx.brain={online:true,ask:()=>new Promise(resolve=>reply=resolve)};
  time.day++;const request=I.update();
  G.s.expecting.push({parents:['p0']});
  reply({json:{pick:'move',reason:'pay'}});await request;
  assert.equal(G.occupied(),G.cap);
  assert.equal(G.people().length,2);
  assert.equal(I.view()[0].hires,0);
});
