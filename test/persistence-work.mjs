import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Agency } from '../src/town/agency.js';
import { Businesses } from '../src/econ/business.js';
import { Recruitment } from '../src/econ/recruitment.js';
import { Ventures } from '../src/econ/ventures.js';
import { Ledger } from '../src/econ/ledger.js';
import { Ambitions } from '../src/lives/ambitions.js';
import { makeRng } from '../src/core/rng.js';
import { village } from './joint-fixture.mjs';
import { registerShifts } from '../src/town/shift-retries.js';

function setup(){
  const list=['Jo','Al'].map((id,i)=>({id,name:id,first:id,role:'townsfolk',age:33,
    jobKey:i?'banker':'jobless',plan:[{s:0,e:24,kind:'leisure',place:'park'}],rel:new Map(),
    at:'park',needs:{},life:{health:1,today:{}},home:id+'home',traits:[]}));
  const [n,b]=list;
  const time={day:3,hour:12,worldSeconds:216000,wd:2,clockString:()=>''};
  const set=h=>{time.hour=h;time.worldSeconds=172800+3600*h;};
  const ctx={time,bus:new EventEmitter(),rng:makeRng(31),town:{},npcs:{list,get:id=>list.find(p=>p.id===id)},
    lives:{service:()=>({open:true}),currentBlock:p=>p.plan.find(b=>b.s<=time.hour&&b.e>time.hour),
      scheduledAt:(p,place)=>p.at===place,
      divert(id,o){
        const p=ctx.npcs.get(id);
        p.plan=[{kind:'leisure',s:0,e:o.from},{s:o.from,e:o.until,kind:o.kind,place:o.place,act:o.reason},
          {kind:'leisure',s:o.until,e:24}];return true;
      },changeTrade:(p,k)=>p.jobKey=k}};
  const A=ctx.town.agency=new Agency(ctx);
  const L=new Ledger(ctx);
  L.open(n.id,'npc',n.name,70);L.open('bank','business','Bank',1000);L.open(b.id,'npc',b.name,200);L.seal(149);
  const E={ctx,clock:time,ledger:L,npc:ctx.npcs.get,npcList:()=>list,households:{of:()=>({})},
    market:{afford:p=>({cash:L.balance(p.id),buffer:20})},payroll:{claims:[]},emit(){}};
  E.trade=new Businesses(E);E.recruitment=new Recruitment(E);
  return {n,b,E,L,ctx,A,W:E.trade.work,P:A.persistence,set};
}
const choose=(P,n,row,key)=>{
  const options=P.options(n,row);
  assert.ok(options.some(a=>a.action===key),JSON.stringify(options));
  P.apply(n,row,options,{key,src:'local'});
};

test('a missed morning lesson can move round a commitment, survives a load and counts once only on attendance',()=>{
  const {n,W,A,set,ctx}=setup();
  const a=W.state.seekers[n.id]={course:'office',lessons:1,day:1,booked:3};
  set(11);W.hour(11);set(12);
  assert.equal(a.lessons,1);
  A.load(A.serialize());
  const P=A.persistence,row=P.pending(n,a.trainingIssue);
  assert.ok(row);
  const before=P.options(n,row);
  assert.deepEqual(before.map(x=>x.action),['retry','adapt']);
  n.life.today.pickup=[{s:13.25}];
  P.apply(n,row,before,{key:'retry'});
  assert.equal(a.makeup,undefined);
  assert.equal(row.state,'waiting');
  ctx.time.paused=true;assert.deepEqual(P.options(n,row),[]);
  ctx.time.paused=false;
  choose(P,n,row,'adapt');
  assert.equal(a.makeup.from,14.5);
  assert.equal(a.lessons,1);
  assert.equal(row.state,'started');
  n.at='library';n.inside=true;n.settled=true;
  set(15);W.hour(15);W.hour(15);
  assert.equal(a.lessons,1,'the first check cannot qualify anyone');
  for(let m=0;m<90;m++){
    set(15+m/60);
    n.settled=m!==41;
    W.attendance();W.attendance();
    assert.equal(row.state,'started');
    assert.equal(a.lessons,1);
  }
  assert.equal(a.makeup.minutes,90);
  set(16.5);W.attendance();W.attendance();
  assert.equal(a.lessons,2);assert.equal(row.state,'done');
  assert.equal(n.jobKey,'jobless','a course is not an appointment');
});

test('a second missed lesson on the same day returns to waiting without awarding a credit',()=>{
  const {n,W,P,set,ctx}=setup();
  const a=W.state.seekers[n.id]={course:'office',lessons:0,day:1,booked:3};
  set(11);W.hour(11);set(12);
  const row=P.pending(n,a.trainingIssue);
  choose(P,n,row,'adapt');
  n.at='library';n.inside=false;
  ctx.lives.scheduledAt=(p,place)=>p.inside&&p.at===place;
  set(15);W.hour(15);W.attendance();W.attendance();
  assert.equal(row.state,'waiting');
  assert.equal(a.lessons,0);
  assert.equal(row.attempts,1);
  assert.deepEqual(P.options(n,row),[]);
});

test('late arrival, leaving early, a broken booking, absence or a clock jump cannot earn study',()=>{
  for(const cause of ['late','left','replanned','ff','offline','jump','unsettled']){
    const {n,W,P,set,ctx}=setup();
    const a=W.state.seekers[n.id]={course:'office',lessons:0,day:1,booked:3};
    set(11);W.hour(11);set(12);
    const row=P.pending(n,a.trainingIssue);
    choose(P,n,row,'retry');
    n.at='library';n.inside=true;n.settled=cause!=='unsettled';
    ctx.lives.scheduledAt=()=>true;
    for(let m=0;m<=90;m++){
      set(13.5+m/60);
      if(cause==='jump'&&m>2&&m<89)continue;
      if(cause==='late')n.inside=m>=10;
      if(cause==='left'&&m===89)n.inside=false;
      if(cause==='replanned'&&m===75)n.plan[1].act='reading';
      ctx.lives.inFastForward=()=>cause==='ff'&&m===60;
      ctx.catchingUp=cause==='offline'&&m===90;
      W.attendance();
    }
    assert.equal(a.lessons,0,cause);
    assert.equal(row.state,'waiting',cause);
  }
});

test('fast-forward timetable attendance alone never passes an ordinary morning check',()=>{
  const {n,W,set,ctx}=setup();
  const a=W.state.seekers[n.id]={course:'office',lessons:0,day:1};
  set(9);W.hour(9);
  ctx.lives.scheduledAt=()=>true;
  ctx.lives.inFastForward=()=>true;
  set(11);W.hour(11);
  assert.equal(a.lessons,0);
});

test('a rescheduled lesson survives a mid-session reload and 50-second Observer frames',()=>{
  const {n,W,P,A,set,ctx}=setup();
  const a=W.state.seekers[n.id]={course:'office',lessons:0,day:1,booked:3};
  set(11);W.hour(11);set(12);
  choose(P,n,P.pending(n,a.trainingIssue),'retry');
  n.at='library';n.inside=true;n.settled=true;
  for(let seconds=3;seconds<5400;seconds+=50){
    set(13.5+seconds/3600);
    W.attendance();
    if(seconds===2703){
      assert.equal(a.makeup.minutes,46);
      W.load(W.state);A.load(A.serialize());
      W.attendance();
      assert.equal(W.state.seekers[n.id].makeup.minutes,46);
    }
  }
  const saved=W.state.seekers[n.id],row=A.persistence.pending(n,saved.trainingIssue);
  assert.equal(saved.lessons,0);
  assert.equal(saved.makeup.minutes,90);
  set(15+3/3600);
  ctx.time.paused=true;W.attendance();
  assert.equal(saved.lessons,0);
  ctx.time.paused=false;W.attendance();W.attendance();
  assert.equal(saved.lessons,1);
  assert.equal(row.state,'done');
});

test('a deferred class keeps its choice next morning and a late slot cannot overrun its deadline',()=>{
  const {n,W,P,set,ctx}=setup();
  const a=W.state.seekers[n.id]={course:'office',lessons:0,day:1,booked:3};
  set(11);W.hour(11);set(12);
  const row=P.pending(n,a.trainingIssue);
  row.next=3*86400+12*3600;
  row.until=3*86400+16*3600;
  Object.assign(ctx.time,{day:4,hour:9,worldSeconds:3*86400+9*3600});
  W.hour(9);
  assert.equal(a.booked,3);
  assert.equal(row.state,'waiting');
  Object.assign(ctx.time,{hour:12,worldSeconds:row.next});
  assert.deepEqual(P.options(n,row).map(o=>o.action),['retry']);
  row.until=3*86400+15*3600;
  assert.deepEqual(P.options(n,row),[]);
});

test('an expired advert only preserves the original lessons for the original trade',()=>{
  for(const action of ['retry','adapt']){
    const {n,E,W,P}=setup();
    const a=W.state.seekers[n.id]={course:'office',lessons:1,adDay:1,day:1};
    E.recruitment.ads.push({job:'office',day:1,closed:true});
    W.daily(3);
    const row=P.pending(n,a.searchIssue);
    assert.equal(a.course,undefined);
    choose(P,n,row,action);
    assert.equal(a.lessons,action==='retry'?1:0);
    assert.equal(a.course==='office',action==='retry');
    assert.equal(row.state,'done');
    assert.equal(n.jobKey,'jobless');
  }
});

test('a declined loan leads to an affordable smaller venture without another request or a duplicate charge',async()=>{
  const {ctx,E,P,L,n}=setup();
  const V=E.ventures=new Ventures(E);
  V.people.roll=()=>.99;
  V.people.learn(n,'gardener','the library');V.people.learn(n,'dogwalker','reading');
  V.state.ideas[n.id].known.dogwalker.day=1;
  const q=V.capital.quote(n,'gardener');
  assert.equal(q.backer.id,'bank');
  await V.capital.request(n,'gardener',q);
  const row=P.pending(n,V.state.ideas[n.id].fundingIssue);
  assert.ok(row);assert.equal(V.capital.quote(n,'gardener'),undefined);
  assert.equal(V.capital.open(n,'gardener',q),undefined,'a stale quote cannot override a refusal');
  const before=L.audit();
  choose(P,n,row,'adapt');
  const firm=V.firms()[0];
  assert.equal(firm.kind,'dogwalker');
  assert.equal(L.balance(n.id),48);
  assert.equal(L.balance('bank'),1000);
  assert.equal(L.balance(firm.id),12.32);
  assert.equal(+(L.audit().outside-before.outside).toFixed(2),9.68);
  assert.deepEqual(P.options(n,row),[]);
  assert.equal(L.audit().grand,1192000);assert.equal(L.audit().drift,0);
  assert.equal(row.state,'done');
});

test('a blocked joint repair needs a fresh shift, travel and the full half hour before paying',()=>{
  const {ctx,list:[n],ledger,board,run,fund,time}=village();
  const A=ctx.town.agency=new Agency(ctx);
  A.joint=board;
  registerShifts(board);
  const p=fund();
  const before=ledger.balance(n.id),pot=ledger.balance(p.id);
  n.plan=[{s:0,e:24,kind:'leisure',place:'library'}];
  ctx.econ.inHours=()=>false;
  const step={kind:'restore',project:p.id};
  assert.equal(run(0,step).status,'failed');
  const r=A.of(n.id),row=r.setbacks[0];
  assert.deepEqual(A.persistence.options(n,row),[]);
  ctx.econ.inHours=()=>true;
  time(2);
  choose(A.persistence,n,row,'retry');
  assert.equal(ledger.balance(n.id),before);
  for(let slot=0;slot<=3;slot++){
    time(2,10+slot/6);
    A.act(n,r);
    if(slot<3)assert.equal(ledger.balance(n.id),before);
  }
  assert.equal(row.state,'done');
  assert.equal(p.jobs.length,1);
  assert.equal(ledger.balance(n.id),before+9);assert.equal(ledger.balance(p.id),pot-9);
  assert.equal(ledger.audit().drift,0);
});

test('an interrupted personal ambition can switch from the gym to a run without giving free progress',()=>{
  const {n,ctx,P,set}=setup();
  const S={ctx,econ:()=>ctx.econ,day:()=>3,wd:()=>2,hour:()=>ctx.time.hour,rngFor:()=>()=>.8,
    byId:new Map([[n.id,n]]),replan(p,s,e,kind,place,extra){p.plan=[{s,e,kind,place,...extra}];}};
  const M=new Ambitions(S),A={id:'fit',started:1,npc:n.id,step:0,cnt:0,log:[],sessions:0,will:.6,
    missed:0,streak:0,data:{},sess:{k:'gym',day:3,placed:true,done:true}};
  M.by.set(n.id,A);
  M.missedOne(n,A,A.sess);
  const row=ctx.town.agency.of(n.id).setbacks[0];
  choose(P,n,row,'adapt');
  assert.equal(A.sess.k,'run');assert.equal(A.cnt,0);
  n.at=A.sess.place;
  M.act.begin=()=>{};M.act.during=()=>{};M.act.effect=()=>{};
  for(let i=0;i<7;i++){set(A.sess.s+i/6);M.tick(i+1);}
  assert.equal(A.cnt,1);
  assert.equal(row.state,'done');
});
