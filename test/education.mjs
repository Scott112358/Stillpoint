import assert from 'node:assert/strict';
import { Education } from '../src/econ/education.js';
import { Recruitment } from '../src/econ/recruitment.js';
import { Businesses } from '../src/econ/business.js';
import { Ledger } from '../src/econ/ledger.js';
import { Payroll } from '../src/econ/payroll.js';

const person=(id,jobKey)=>({id,name:id,jobKey,age:31,role:'townsfolk',life:{health:.95,today:{}},plan:[]});
function village(){
  const learner=person('learner','jobless'),mentor=person('mentor','nurse'),librarian=person('librarian','librarian');
  learner.lifeStory={interest:'care'};
  const people=[learner,mentor,librarian],clock={day:1,hour:8,clockString:()=>''};
  const ctx={time:clock,lives:{
    changeTrade:(n,k)=>n.jobKey=k,staff:()=>[mentor],service:()=>({open:true}),
    divert(id,slot){assert.equal(id,learner.id);learner.block={act:slot.reason,place:slot.place};return true;},
    currentBlock:n=>n.block,scheduledAt:(n,p)=>n.block?.place===p
  }};
  const E={clock,ctx,ledger:new Ledger(ctx),npcList:()=>people,npc:id=>people.find(n=>n.id===id),
    households:{of:()=>({})},emit:()=>{}};
  E.payroll=new Payroll(E);E.trade=new Businesses(E);E.recruitment=new Recruitment(E);
  const R=E.education=new Education(E);
  E.ledger.open('council','org','Council',1000);E.ledger.open('hospital','org','Hospital',5000);
  for(const n of people)E.ledger.open(n.id,'npc',n.name,10);
  E.ledger.seal(people.length);
  mentor.block={kind:'work',place:'hospital',s:7.5,e:19.5};mentor.plan=[mentor.block];
  const tick=(d,h)=>{clock.day=d;clock.hour=h;return R.hour(h);};
  function enrol(){
    assert.ok(R.sponsor('nurse'));assert.ok(!R.sponsor('nurse'));
    tick(1,8);tick(1,17);assert.ok(R.studying(learner.id));
  }
  return {R,E,ctx,learner,mentor,people,tick,enrol};
}

{
  const {R,E,learner,mentor,tick,enrol}=village();
  const grand=E.ledger.audit().grand;
  const option=R.options().find(v=>v.job==='nurse');
  assert.equal(option.eligible,1);assert.equal(option.fee,120);
  enrol();assert.equal(R.view()[0].source,'local');
  assert.equal(E.ledger.balance('council'),1000);
  tick(2,9);learner.block.place='cafe';tick(2,11);
  assert.equal(R.view()[0].lessons,0);
  learner.plan=[{kind:'school',s:9,e:16}];tick(3,9);tick(3,11);
  learner.plan=[{kind:'home',s:10,e:12,act:'childcare'}];tick(4,9);tick(4,11);
  learner.plan=[];learner.life.today.pickup=[{s:11}];tick(5,9);tick(5,11);
  assert.equal(R.view()[0].lessons,0);delete learner.life.today.pickup;
  for(const day of [6,7]){
    tick(day,9);tick(day,11);tick(day,11);R.load(R.save());
  }
  assert.equal(R.view()[0].lessons,2);assert.equal(R.view()[0].paid,40);
  assert.equal(E.ledger.balance('learner'),50);assert.equal(E.ledger.balance('council'),960);
  tick(8,9);mentor.block.place='cafe';tick(8,11);mentor.block.place='hospital';
  assert.equal(R.view()[0].placements,0);
  tick(9,9);E.ledger.pay('council','outside',960,'other spending');tick(9,11);
  assert.equal(R.view()[0].paid,40);E.ledger.pay('outside','council',960,'grant');
  for(const day of [10,11,12,13]){
    assert.ok(!R.qualified(learner.id,'nurse'));
    tick(day,9);tick(day,11);tick(day,11);
  }
  R.load(R.save());assert.ok(R.qualified(learner.id,'nurse'));
  assert.ok(!R.qualified(learner.id,'nurseNight'));
  assert.equal(E.ledger.balance('learner'),130);assert.equal(E.ledger.balance('council'),880);
  assert.equal(learner.jobKey,'jobless');assert.equal(R.view()[0].status,'qualified');
  assert.ok(R.reserved(learner.id));assert.equal(R.studying(learner.id),false);
  assert.match(R.fact(learner.id),/Qualified for nurse/);
  E.ledger.pay('hospital','outside',5000,'other spending');tick(13,17);
  assert.equal(learner.jobKey,'jobless');
  E.ledger.pay('outside','hospital',5000,'grant');tick(14,8);
  assert.equal(learner.jobKey,'nurse');assert.equal(R.view().find(p=>p.sponsored).status,'hired');
  assert.equal(R.reserved(learner.id),false);
  assert.equal(E.ledger.audit().grand,grand);assert.equal(E.ledger.audit().drift,0);
}
{
  const {R,E,learner,mentor,people}=village();
  learner.jobKey='office';
  assert.ok(!R.sponsor('nurse'));
  for(let i=0;i<E.recruitment.target('office');i++)people.push(person('office'+i,'office'));
  assert.ok(!R.options().some(v=>v.job==='nurse'),'a weekday-only mentor clashes with office hours');
  mentor.rotaOff=2; // on duty at the weekend
  assert.ok(R.options().some(v=>v.job==='nurse'));
  E.ledger.pay('council','outside',900,'other spending');
  assert.ok(!R.sponsor('nurse'));
}
{
  const {R,E,learner,tick,enrol,ctx}=village();
  enrol();
  for(let day=2;day<=7;day++){tick(day,9);tick(day,11);}
  E.market={state:{},living:{rate:()=>17}};
  ctx.brain={online:true,ask:async()=>({json:{choices:[{row:0,pick:'pass',reason:'hours'}]}})};
  await tick(7,17);
  ctx.brain.online=false;
  tick(8,8);
  assert.equal(learner.jobKey,'jobless');
  assert.equal(R.view()[0].hireSource,'ai');
  assert.equal(R.view()[0].status,'qualified');
  assert.ok(E.recruitment.eligible(learner,'nurse'));
}
{
  const {R,E,learner,tick}=village();
  learner.age=20;learner.jobKey='student';
  E.ledger.pay('hospital','outside',5000,'other spending');
  tick(2,8);
  assert.equal(R.view()[0].sponsored,false);assert.equal(R.view()[0].fee,0);
  assert.equal(R.view()[0].job,'nurse');
  assert.ok(!R.sponsor('nurse'));
  tick(2,17);assert.ok(R.studying(learner.id));
  learner.plan=[{s:10,e:15,kind:'work',place:'library'}];
  for(let day=3;day<=8;day++){
    const before=learner.block;
    tick(day,9);tick(day,11);assert.equal(learner.block,before,'college time left intact');
    tick(day,14);tick(day,16);
    assert.equal(learner.block.place,day<=4?'library':'hospital');
  }
  assert.ok(R.qualified(learner.id,'nurse'));
  assert.equal(E.ledger.balance(learner.id),10);assert.equal(E.ledger.balance('council'),1000);
  E.ledger.pay('outside','hospital',5000,'grant');tick(8,17);
  assert.equal(learner.jobKey,'student');
}
for(const reason of ['load','decline','spent','ill']){
  const {R,E,ctx,tick,learner}=village();
  assert.ok(R.sponsor('nurse'));tick(1,8);
  let respond;
  E.market={state:{},living:{rate:()=>17}};
  ctx.brain={online:true,ask:()=>new Promise(resolve=>{respond=resolve;})};
  const pending=tick(1,17);
  if(reason==='load')R.load(R.save());
  if(reason==='spent')E.ledger.pay('council','outside',950,'other spending');
  if(reason==='ill')learner.life.today.sick=true;
  respond({json:{choices:[{row:0,pick:reason==='decline'?'pass':'apply',reason:'family'}]}});
  await pending;
  assert.ok(!R.studying(learner.id));assert.equal(R.view()[0].declined,Number(reason==='decline'));
  assert.equal(E.ledger.balance(learner.id),10);
}
console.log('Apprenticeships, student choice, supervision, bursaries and qualifications passed.');

{
  const {R,E,learner,mentor,tick,enrol}=village();
  enrol();const until=R.view()[0].until;
  assert.match(R.fact(mentor.id),/Mentor.*learner/);
  assert.equal(R.fact('librarian'),'');
  learner.life.today.sick=true;
  tick(2,9);tick(2,12);R.load(R.save());tick(2,12);
  assert.equal(R.view()[0].until,until+1);
  assert.match(R.fact(learner.id),/On leave/);
  learner.life.today={caring:'child'};
  for(let day=3;day<=20;day++)tick(day,12);
  assert.equal(R.view()[0].until,until+14);
  assert.equal(E.ledger.balance('council'),1000);
  assert.equal(R.view()[0].paid,0);
  learner.life.today={};
  tick(21,9);tick(21,11);
  assert.equal(R.view()[0].paid,20);
  assert.equal(E.ledger.audit().drift,0);
}

{
  const {R,E,learner,tick,enrol}=village();
  enrol();
  assert.equal(R.subject(learner.id),'nurse');
  for(let day=2;day<=7;day++){tick(day,9);tick(day,11);}
  assert.ok(R.qualified(learner.id,'nurse'));
  assert.equal(R.subject(learner.id),undefined);
  learner.life.today={sick:true};
  for(let d=8;d<=20;d++){tick(d,12);tick(d,12);R.load(R.save());}
  assert.ok(R.reserved(learner.id));
  tick(22,12);
  assert.equal(R.reserved(learner.id),false);
  assert.equal(E.ledger.balance(learner.id),130);
  assert.equal(E.ledger.audit().drift,0);
}

