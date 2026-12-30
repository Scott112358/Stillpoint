import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import { Households } from '../src/econ/households.js';
import { Payroll } from '../src/econ/payroll.js';
import { Ledger } from '../src/econ/ledger.js';
import { economicReport } from '../src/econ/economic-report.js';
import { workplacePay } from '../src/econ/civic.js';
import { Council } from '../src/town/council.js';
import { Projects } from '../src/town/projects.js';
import { Policy } from '../src/town/policy.js';
import { makeU } from '../src/town/util.js';
import { briefing } from '../src/town/economic-agenda.js';

function village(){
  const people=['a','b','c'].map(id=>({id,name:id,role:'townsfolk',age:33,traits:[],life:{}}));
  const ctx={time:{clockString:()=>'10:00'},bus:new bus.constructor(),npcs:{list:people,get:id=>people.find(n=>n.id===id)}};
  const date=(day,hour=10)=>Object.assign(ctx.time,{day,hour,worldSeconds:(day-1)*86400+hour*3600});
  date(11);
  const L=new Ledger(ctx);
  L.open('council','public','Council',4000);L.open('townfund','public','Appeals');L.seal(10);
  const report={publicWorkers:2,publicBudget:100,publicDebt:0,owed:0,arrears:0,households:10,
    absentFood:0,struggling:0,flowDay:null,flow:0,index:100,drift:0};
  const jobs=[],ads=[];
  ctx.econ={account:id=>({balance:L.balance(id)}),pay:L.pay.bind(L),civic:n=>n.facts||{},
    economicReport:()=>({...report,day:ctx.time.day,cash:L.balance('council')}),
    recruitment:{vacancies:()=>jobs,view:()=>ads,advertise(job,until){
      ads.push({job,day:ctx.time.day,until,active:true,applicants:0,hires:0});return true;
    }}};
  const board={term:'poll1',since:10,members:['a','player','b'].map(id=>({id,name:id,votes:4,platform:[]}))};
  const T={U:makeU(ctx),R:()=>.35,projects:{hist:[]},chat:{ids:people.map(n=>n.id),later(){}},election:{board:()=>board}};
  T.policy=new Policy(T);T.council=new Council(T);
  const C=T.council,O=C.office;
  const step=(day,hour)=>{date(day,hour);O.tick();return O.view();};
  const hire=()=>jobs.push({job:'cleaner',label:'cleaner',rate:11.5,shift:'morning',needed:2,filled:0,missing:2,eligible:3,training:true});
  return {C,O,T,ctx,L,people,report,board,jobs,ads,step,hire};
}
test('monitor without elected quorum, do nothing in a healthy village, pause on drift and bound the series',()=>{
  const {report,step,board,O}=village();
  assert.equal(step(11).motion,null);
  report.publicDebt=80;board.term='';
  assert.equal(step(12).motion,null);
  board.term='poll2';const members=board.members.splice(1);
  assert.equal(step(13).motion,null);
  board.members.push(...members);report.drift=1;
  assert.match(step(14).alerts[0],/suspended/);
  for(let d=15;d<=103;d++)step(d);
  const v=O.view();assert.equal(v.history.length,84);assert.equal(v.records.length,0);
  v.history[0].day=-1;assert.equal(O.view().history[0].day,20);
  assert.equal(briefing({...report,flowDay:8,flow:69},[5,6,7].map(flowDay=>({flowDay,flow:100}))).slow,true);
});
test('one vote per elected seat, no duplicate enactment on reload, measured follow-up affects electoral record',()=>{
  const {C,O,step,hire,ads}=village();hire();
  const {motion}=step(11);assert.equal(motion.job,'cleaner');assert.equal(motion.canVote,true);
  assert.equal(O.vote(motion.id,'both'),false);assert.equal(O.vote(motion.id+1,'yes'),false);
  assert.equal(O.vote(motion.id,'yes'),true);assert.equal(O.vote(motion.id,'no'),false);
  C.load(C.state);assert.equal(step(12,8).motion.canVote,false);assert.equal(ads.length,0);
  assert.equal(step(12,9).records[0].result,'Passed');assert.equal(ads[0].until,17);
  C.load(C.state);step(12,10);assert.equal(ads.length,1);
  Object.assign(ads[0],{active:false,applicants:2,hires:1});
  assert.match(step(19).records[0].outcome,/2 applied and 1 joined/);
  assert.ok(C.recordScore('a','player')>0);
});
test('do not spend or recruit on a stale mandate, including a changed seat or a filled job',()=>{
  for(const change of ['seat','vacancy','audit']){
    const {O,step,board,hire,ads,jobs,report}=village();hire();
    const {motion}=step(11);O.vote(motion.id,'yes');
    if(change==='seat')board.members[0].id='c';
    if(change==='vacancy')jobs.length=0;
    if(change==='audit')report.drift=1;
    assert.notEqual(step(12).records[0].result,'Passed');
    assert.equal(ads.length,0);assert.equal(O.vote(motion.id,'yes'),false);
  }
});
test('protect unpaid shifts, low rates and private wages, restore the workplace agreement after seven days',()=>{
  const {T,ctx,step,report,O}=village();report.publicDebt=20;
  const E={ctx};ctx.town=T;
  const {motion}=step(11);assert.equal(motion.rule,'publicPay:cut');O.vote(motion.id,'yes');
  assert.equal(step(12).active[0].until,18);
  assert.equal(workplacePay(E,'police',10),18.90);
  assert.equal(workplacePay(E,'cleaner'),11.50);
  assert.equal(workplacePay(E,'librarian'),12.50);assert.equal(workplacePay(E,'doctor'),38);
  report.publicDebt=0;
  step(18);assert.equal(T.policy.get('publicPay'),'cut');
  step(19,0);assert.equal(workplacePay(E,'police',10),19.80);
  assert.equal(T.policy.get('publicPay'),'normal');
});
test('an eight-hour £14 shift carries a £5.60 supplement into both the worker’s memory and review',()=>{
  const {T,ctx,L,people,step,report,O,C}=village();
  ctx.town=T;report.index=114;
  const worker=people[0];worker.jobKey='clerk';worker.facts={publicWorker:true};
  const {motion}=step(11);assert.equal(motion.rule,'publicPay:raise');
  O.vote(motion.id,'yes');step(12);
  const E={ctx,ledger:L,npc:()=>worker,stats:{wages:0},emit:(key,event)=>ctx.bus.emit(key,event)};
  E.market={living:{state:{terms:{}},agreed:job=>workplacePay(E,job),rate:job=>workplacePay(E,job)}};
  const payroll=new Payroll(E);L.open(worker.id,'npc',worker.name,0);
  assert.equal(payroll.wage(worker.id,8),117.60);
  assert.equal(L.balance('council'),3882.40);assert.equal(L.audit().drift,0);
  assert.equal(C.priorities.record(worker)[0].value,5.60);
  assert.equal(O.view().records[0].payPence,560);
  assert.match(step(19).records[0].outcome,/£5\.60 more/);
  assert.equal(payroll.wage(worker.id,8),112);assert.equal(L.audit().drift,0);
});
test('an early repeal and superseding rate survive the original expiry',()=>{
  const {T,report,step,O}=village();report.owed=600;
  const {motion}=step(11);O.vote(motion.id,'yes');step(12);
  assert.equal(T.policy.get('rates'),'cut');
  T.policy.set('rates','normal','petition');T.policy.set('rates','raise','mayor');
  assert.equal(step(19).active.length,0);assert.equal(T.policy.get('rates'),'raise');
});
test('a real community drive takes £45 once from council to town fund and reports attendance',()=>{
  const {T,report,step,O,L}=village();report.absentFood=4;
  const projects=T.projects=new Projects(T);
  projects.pickRole=()=> 'a';projects.emit=()=>{};
  const {motion}=step(11);O.vote(motion.id,'yes');
  const {records}=step(12);
  assert.equal(projects.cur.template,'foodbank');assert.equal(projects.cur.donors.council,45);
  assert.equal(L.balance('townfund'),45);assert.equal(L.balance('council'),3955);assert.equal(L.audit().drift,0);
  projects.hist.push({id:records[0].project,present:9,raised:105});projects.cur=null;
  assert.match(step(19).records[0].outcome,/9 attended/);
});
test('ignore stale model replies after load, respect a refusal and count a missing player as an abstention',async()=>{
  const {C,O,ctx,step,hire,ads}=village();hire();
  const replies=[];
  ctx.life={jev:{available:true}};ctx.npcs.choose=()=>new Promise(done=>replies.push(key=>done({key,src:'jev'})));
  step(11);C.load(C.state);step(11);
  replies.shift()('plan0');await Promise.resolve();assert.equal(O.view().motion,null);
  replies.shift()('plan0');await Promise.resolve();
  assert.equal(replies.length,2);
  replies.shift()('yes');replies.shift()('no');await Promise.resolve();
  const {records:[r]}=step(12);
  assert.deepEqual(r.votes.map(v=>v.vote),['yes','abstain','no']);
  assert.equal(r.votes[0].source,'model');assert.equal(r.result,'Did not pass');assert.equal(ads.length,0);
});
test('one penny in household arrears survives saving and a split repayment leaves no phantom debt',()=>{
  const {ctx,L,people}=village();
  const E={ledger:L,ctx,npc:id=>people.find(n=>n.id===id),stats:{arrears:0},emit(){}};
  const homes=new Households(E),h={id:'street',members:['a','b'],adults:2,arrears:0,tank:0};
  homes.map.set(h.id,h);
  homes.bill=()=>({power:0,rent:0,councilTax:.31});
  L.open('a','npc','A',.2);L.open('b','npc','B',.1);
  homes.charge(h);
  assert.equal(h.arrears,.01);assert.equal(homes.serialize()[0].a,.01);
  const save=homes.serialize();delete h.debts;homes.load(save);
  assert.deepEqual(h.debts,[['council',1]]);
  L.pay('outside','a',.2);L.pay('outside','b',.12);
  homes.charge(h);
  assert.equal(h.arrears,0);assert.equal(homes.serialize()[0].a,0);
  assert.equal(L.balance('council'),4000.62);assert.equal(L.audit().drift,0);
});
test('arrears follow the original payees, keep the £20 daily limit, and accept older balances',()=>{
  const {ctx,L,people}=village();
  const E={ledger:L,ctx,npc:id=>people.find(n=>n.id===id),stats:{arrears:0},emit(){}};
  const homes=new Households(E),h={id:'home',members:['a'],adults:1,arrears:2};
  L.open('power','public','Power');L.open('a','npc','A',0);
  homes.bill=()=>({power:9,rent:3,councilTax:11});
  homes.charge(h);
  assert.equal(h.arrears,25);
  homes.bill=()=>({power:0,rent:0,councilTax:0});
  L.pay('outside','a',26);
  const reserve=L.balance('outside');
  homes.charge(h);
  assert.equal(L.balance('outside'),reserve+5);assert.equal(L.balance('power'),9);
  assert.equal(L.balance('council'),4006);assert.equal(h.arrears,5);
  homes.charge(h);assert.equal(h.arrears,0);assert.equal(L.balance('council'),4011);
  assert.equal(L.balance('a'),1);assert.equal(L.audit().drift,0);
});
test('daily gross turnover excludes opening balances and refused payments, survives reload, and separates wage claims',()=>{
  const {L,ctx}=village();
  L.pay('council','townfund',12.31,'wages');L.pay('townfund','council',80,'back pay',{partial:true});
  L.pay('townfund','council',329,'wages');L.pay('council','townfund',5.02,'grant');
  const saved=L.serialize();L.pay('council','townfund',7);L.load(saved);L.rollDay(10);
  const E={ledger:L,ctx,trade:{firms:{}},market:{living:{index:()=>100}},npcList:()=>[],
    households:{map:new Map()},payroll:{claims:[{payer:'council',pence:107}]}};
  const r=economicReport(E);
  assert.equal(r.flowDay,10);assert.equal(r.flow,29.64);assert.equal(r.wages,24.62);
  assert.equal(r.owed,1.07);assert.equal(r.publicDebt,1.07);assert.equal(r.drift,0);
  delete L.history.at(-1).transfers;assert.equal(economicReport(E).flowDay,null);
});

test('the council waits for a funded apprenticeship to end before taking credit for a hire',()=>{
  const {jobs,O,step,ctx}=village(),courses=[];
  jobs.push({job:'nurse',place:'hospital',label:'nurse',needed:2,filled:1,missing:1,eligible:0,rate:17});
  ctx.econ.education={options:()=>[{...jobs[0],eligible:2,affordable:true,fee:120,duration:6}],
    sponsor(job){courses.push({job,day:ctx.time.day,active:true,sponsored:true,student:'Jill'});return true;},view:()=>courses};
  const {motion}=step(11);assert.equal(motion.route,'study');
  O.vote(motion.id,'yes');
  assert.equal(step(12).records[0].result,'Passed');
  assert.equal(courses.length,1);jobs.length=0;
  assert.equal(step(19).records[0].outcome,undefined);
  Object.assign(courses[0],{status:'qualified',active:false,awaiting:true,lessons:2,placements:4,paid:120});
  assert.equal(step(20).records[0].outcome,undefined);
  courses[0].awaiting=false;
  assert.equal(step(25).records[0].score,0);
  courses[0].status='hired';
  const result=step(26).records[0];
  assert.match(result.outcome,/Jill qualified and took the job.*6 sessions.*£120/);
  assert.equal(result.score,1);
});
test('an immigration vote lapses if the last place is reserved before the vote closes',()=>{
  const {jobs,O,step,ctx}=village();
  jobs.push({job:'nurse',place:'hospital',label:'nurse',needed:2,filled:1,missing:1,eligible:0,rate:17});
  let available=1;
  ctx.generations={immigration:{capacity:()=>({available,homes:1}),options:()=>[{...jobs[0],fee:30}],
    invite(){assert.fail('no advert without a place');},view:()=>[]}};
  const {motion}=step(11);assert.equal(motion.route,'arrival');
  O.vote(motion.id,'yes');available=0;
  assert.match(step(12).records[0].result,/Lapsed/);
});

function planningVillage(){
  const v=village(),{ctx,T,L,people}=v;
  for(const n of people){
    n.home='old';n.life={health:1,today:{}};n.plan=[];L.open(n.id,'npc',n.name);
  }
  const goods={},need={};
  L.open('bank','org','Bank',5000);
  const cap={homes:0,available:4,shares:0,reserved:1};
  ctx.generations={immigration:{capacity:()=>cap,view:()=>[],options:()=>[]}};
  ctx.econ.decide=cases=>{
    for(const c of cases)c.apply(c.options.east1?'east1':c.options.support?'support':c.options.build?'build':c.fallback,'local','homes');
  };
  let here=true;
  ctx.lives={divert(id,o){const n=people.find(x=>x.id===id);n.block={place:o.place,act:o.reason};return true;},
    currentBlock:n=>n.block,scheduledAt:(n,site)=>here&&n.block?.place===site};
  T.rural={need:(id,k,q)=>need[k]=q,stock:(id,k)=>goods[k]||0,take(id,k,q){assert.ok(goods[k]>=q);goods[k]-=q;}};
  const p=v.O.planning;
  return {...v,p,cap,goods,need,attendance:value=>here=value};
}

test('a resident proposal needs two votes, a budget, materials and six actual paid visits before a cottage opens',()=>{
  const {step,p,people,O,C,goods,need,L,attendance}=planningVillage();
  assert.equal(step(11).housing.land.petition.site,'east1');
  const m=step(12).motion;assert.equal(m.route,'housing');
  O.vote(m.id,'yes');const passed=step(13);
  assert.equal(passed.records[0].passed,true);
  assert.equal(p.stage('east1'),1);
  assert.equal(L.balance('council'),3950);assert.equal(L.balance('bank'),4850);
  assert.equal(L.balance('housing'),200);
  step(13,13);step(13,16);assert.equal(p.state.build.work,0);
  Object.assign(goods,need);L.pay('housing','outside',70,'materials test');
  attendance(false);step(14,8);step(14,11);
  assert.equal(p.state.build.work,0);
  attendance(true);
  for(let d=15;d<=20;d++){
    step(d,8);step(d,11);step(d,11);
    if(d===17){C.load(structuredClone(C.state));assert.equal(p.stage('east1'),2);}
  }
  assert.equal(p.stage('east1'),4);
  assert.equal(L.balance('housing'),0);assert.equal(p.state.finished.east1.cost,178);
  assert.equal(people.reduce((s,n)=>s+L.balance(n.id),0),108);
  assert.ok(Object.values(goods).every(v=>!v));
  assert.equal(L.audit().drift,0);
});
test('changed housing need before the vote closes prevents a duplicate or needless grant',()=>{
  const {step,cap,O,L}=planningVillage();
  step(11);const m=step(12).motion;O.vote(m.id,'yes');cap.homes=3;
  assert.match(step(13).records[0].result,/Lapsed/);
  assert.equal(L.balance('housing'),0);assert.equal(L.balance('council'),4000);
});

test('objections let an applicant revise a plan and trigger a fresh consultation',()=>{
  const {step,p,ctx}=planningVillage();
  step(11);
  p.state.petition.comments=[{pick:'object',reason:'green space'},{pick:'object',reason:'green space'}];
  ctx.econ.decide=cases=>{
    for(const c of cases)c.apply(c.options.revise?'revise':'support','ai','green');
  };
  const proposal=step(13,8).housing.land.petition;
  assert.equal(proposal.revised,true);
  assert.equal(p.site(proposal.site).kind,'flat');
  assert.equal(proposal.comments.length,0);
  assert.equal(step(14,9).motion.fee,30);
});
