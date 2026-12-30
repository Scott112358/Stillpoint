import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Agency } from '../src/town/agency.js';
import { workRoute } from '../src/town/persistence-work.js';
import { decide, interruption } from '../src/town/persistence-choice.js';
import { DAY } from '../src/town/util.js';

function village(){
  const time={worldSeconds:9*3600,day:1,hour:9};
  const n={id:'p',age:41,life:{health:1},role:'townsfolk',traits:['careful'],needs:{energy:.8},
    plan:[{s:0,e:13,kind:'leisure',place:'library'},{s:13,e:17,kind:'work',place:'bakery'}]};
  const calls=[],effects=[],events=[];
  const ctx={time,npcs:{get:id=>id===n.id?n:null,list:[n]},bus:new EventEmitter(),town:{}};
  ctx.bus.on('town:persistence',x=>events.push(x.item));
  const A=ctx.town.agency=new Agency(ctx),P=A.persistence,r=A.person(n.id);
  const offer={key:'1',action:'retry',label:'Try the afternoon session'};
  const handler={
    options:()=>[offer],attempt(_ctx,who,row,a){effects.push({id:who.id,action:a});return {state:'started',text:'Booked.'};}
  };
  workRoute(ctx,'training',handler);
  const open=(id='c',importance=4)=>P.setback(n,{domain:'training',id,goal:'Study for work',
    reason:'Private details of missed study.',code:'lesson',importance,data:{private:'secret'}});
  function tick(seconds=600){
    time.worldSeconds+=seconds;time.hour=time.worldSeconds/3600%24;time.day=1+Math.floor(time.worldSeconds/DAY);
    return A.persistence.tick(n,A.person(n.id));
  }
  function model(){
    ctx.life={jev:{available:true}};
    ctx.npcs.choose=(n,kind,q)=>new Promise(resolve=>calls.push({kind,q,resolve}));
  }
  return {ctx,A,P,n,time,r,handler,open,offer,calls,effects,tick,model,events};
}
test('a decision is neither a booking nor an attendance receipt, and a duplicate cannot award twice',async()=>{
  const {ctx,n,P,open,effects,tick,calls,model,events}=village();
  model();
  const row=open();
  assert.equal(open(),undefined);
  tick(1800);
  assert.equal(calls.length,1);
  assert.doesNotMatch(JSON.stringify(calls[0].q),/secret|Private details/);
  calls[0].resolve({key:'retry',src:'jev',conf:.8});
  await Promise.resolve();
  ctx.time.hold=true;tick(1);assert.equal(effects.length,0);
  ctx.time.hold=false;tick(2);assert.equal(effects.length,1);
  assert.equal(row.state,'started');assert.equal(row.confidence,.8);
  tick(3600);assert.equal(effects.length,1);
  P.resolve(n,row.id,'Attended the session.');
  P.resolve(n,row.id,'Duplicate');
  assert.equal(events.filter(x=>x.state==='done').length,1);
  assert.equal(P.pending(n,row.id),undefined);
});
test('a late reply cannot override care, switch opportunity or follow a loaded slot',async()=>{
  for(const cause of ['care','target','slot','age','late','death']){
    const {A,n,r,open,effects,tick,calls,model,handler,offer}=village();
    model();open();tick(1800);
    if(cause==='care')n.life.today={caring:true};
    if(cause==='target')handler.options=()=>[{...offer,key:'another'}];
    if(cause==='slot')A.load();
    if(cause==='age')n.age=12;
    if(cause==='death')n.life.dead=true;
    calls[0].resolve({key:'retry',src:'jev'});await Promise.resolve();
    tick(cause==='late'?1201:600);
    assert.equal(effects.length,0,cause);assert.equal(r.setbacks[0].attempts,0);
  }
});
test('overlapping intentions choose one feasible opportunity, protect work and respect the bounded history',async()=>{
  const {A,P,r,n,open,tick,model,calls,effects}=village();
  model();
  const low=open('low',1),high=open('high',5);
  tick(1800);assert.equal(calls.length,1);
  calls[0].resolve({key:'retry',src:'jev'});await Promise.resolve();
  tick(600);assert.equal(high.state,'started');assert.equal(low.state,'waiting');
  tick(600);assert.equal(calls.length,1);
  tick(4*3600);assert.equal(calls.length,1);
  for(let i=0;i<25;i++){open('trial'+i);P.drop(n,'trial'+i,'Ended.');}
  assert.equal(r.setbacks.length,8);assert.equal(P.pending(n,'high'),high);
  A.load(JSON.parse(JSON.stringify(A.serialize())));
  assert.equal(A.persistence.pending(n,'high').attempts,1);
  tick(4*DAY);assert.equal(effects.length,1);assert.equal(A.persistence.pending(n,'high'),undefined);
});
test('prior experience influences a later decision, tired residents can rest, deferrals end',()=>{
  const {ctx,P,r,n,open,tick,offer}=village();
  const a=open('a',2),initial=decide(ctx,n,r,a,[offer]);
  const b=open('b');b.action='retry';b.attempts=1;P.resolve(n,b.id,'Done.');
  const revised=decide(ctx,n,r,a,[offer]);
  assert.equal(revised.state.earlier_success,'retry');
  assert.ok(revised.state.determination>initial.state.determination);
  n.needs.energy=.24;assert.equal(decide(ctx,n,r,a,[offer]).fallback,'rest');
  tick(1800);assert.equal(a.action,'rest');assert.equal(a.attempts,0);
  n.plan=[{s:0,e:24,kind:'home'}];
  tick(14400);tick(21600);assert.equal(a.state,'dropped');
});
test('repeated blocked attempts terminate even if no other action ever becomes available',async()=>{
  const {open,calls,tick,model,handler,n}=village();
  model();n.plan=[{s:0,e:24,kind:'home'}];
  handler.attempt=()=>({state:'blocked',text:'Full.'});
  const row=open();
  for(let i=0;i<5;i++){
    tick(10800);
    calls.at(-1)?.resolve({key:'retry',src:'jev'});await Promise.resolve();tick(1);
  }
  assert.equal(row.state,'dropped');assert.equal(row.attempts,4);assert.equal(calls.length,4);
  assert.ok(row.history.length<=10);
});
test('interruption reasons distinguish duty, transit, time on site, care and voluntary contact',()=>{
  const {ctx,n,time}=village(),p={until:time.worldSeconds};
  const code=()=>interruption(ctx,n,p,'research')[0];
  assert.equal(code(),'journey');p.since=1;assert.equal(code(),'short');
  n.onBus=true;assert.equal(code(),'transit');
  n.chatWith='peer';assert.equal(code(),'conversation');
  time.hour=14;assert.equal(code(),'work');
  n.life.today={caring:true};assert.equal(code(),'care');
});
test('hunger does not mandate rest ahead of a call for groceries, even when a walk would be unsafe',()=>{
  const {ctx,n,P,r,tick}=village();
  n.home='home';n.at=n.home;n.inside=true;n.life.today={caring:true};n.needs.hunger=.95;
  const help={action:'help',key:'friend',label:'Ask a friend'};
  ctx.lives={groceryOptions:()=>[help,{action:'retry',label:'Leave the house to shop'}],
    groceryTry:()=>({state:'started',text:'I asked for help.'})};
  const row=P.setback(n,{id:'food',domain:'groceries',importance:5,goal:'Get food',reason:'No food left.'});
  assert.deepEqual(P.options(n,row),[help]);
  assert.equal(decide(ctx,n,r,row,[help]).fallback,'help');
  tick(1800);assert.equal(row.state,'started');assert.equal(row.action,'help');
  assert.equal(n.life.today.caring,true);
});
test('an overdue receipt cannot turn a lapsed case into a success',()=>{
  const {time,n,P,open}=village();
  const row=open();time.worldSeconds=row.until+1;
  P.resolve(n,row.id,'The result arrived late.');
  assert.equal(row.state,'expired');assert.equal(P.pending(n,row.id),undefined);
});
