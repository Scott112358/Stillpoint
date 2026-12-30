import assert from 'node:assert/strict';
import { invite, recordCover } from '../src/econ/relief.js';
import { Recruitment } from '../src/econ/recruitment.js';
import { Businesses } from '../src/econ/business.js';
import { Ledger } from '../src/econ/ledger.js';
import { Payroll } from '../src/econ/payroll.js';

const person=(id,jobKey='jobless')=>({id,name:id,jobKey,role:'townsfolk',age:31,plan:[],life:{health:.95,today:{}}});
function village(...list){
  const events=[],memories=[],clock={day:1,hour:8,clockString:()=>''};
  const ctx={time:clock,minds:{add:(id,m)=>memories.push(m.text)},lives:{
    changeTrade(n,k){n.jobKey=k;},
    service:()=>({open:true}),divert:()=>true,currentBlock:()=>({act:'vocational training'}),scheduledAt:()=>true
  }};
  const E={ctx,clock,events,memories,npcList:()=>list,npc:id=>list.find(n=>n.id===id),stats:{wages:0},
    emit:(type,payload)=>events.push({type,...payload}),households:{of:()=>({})},ledger:new Ledger(ctx)};
  E.payroll=new Payroll(E);
  E.trade=new Businesses(E);
  E.recruitment=new Recruitment(E);
  E.ledger.open('cafe','business','Cafe',500);
  E.ledger.open('hospital','org','Hospital',3000);
  E.ledger.open('office','org','Office',1200);
  for(const n of list)E.ledger.open(n.id,'npc',n.name,20);
  E.ledger.seal(list.length);
  return E;
}
{
  const n=person('npc_0'),E=village(n,person('staff','barista')),r=E.recruitment;
  const initial=E.ledger.audit();
  const post=r.vacancies().find(v=>v.job==='barista');
  assert.equal(post.needed,2);
  assert.equal(post.filled,1);
  assert.equal(post.eligible,1);
  assert.equal(post.rate,E.payroll.rate('barista'));
  assert.equal(r.vacancies().find(v=>v.job==='nurseNight').needed,4);
  r.hour(8);
  assert.equal(E.memories.length,0);
  assert.ok(r.advertise('barista',7));
  assert.ok(!r.advertise('barista',5));
  r.hour(8);
  assert.equal(r.view()[0].applicants,1);
  assert.ok(E.events.some(e=>e.kind==='vacancy'&&e.text.includes('£11.50')));
  assert.match(E.memories[0],/applied/);
  assert.equal(n.jobKey,'jobless');
  const work=E.trade.work;
  work.hour(9);
  E.ctx.lives.scheduledAt=()=>false;
  work.hour(11);
  assert.equal(work.state.seekers[n.id].lessons,0);
  E.ctx.lives.scheduledAt=()=>true;
  for(const day of [2,3]){
    E.clock.day=day;
    work.daily(day);r.hour(8);work.hour(9);work.hour(11);work.hour(11);r.hour(11);
    if(day===2){
      assert.equal(work.state.seekers[n.id].lessons,1);
      assert.equal(n.jobKey,'jobless');
      r.load(r.save());E.trade.load(E.trade.save());
    }
  }
  assert.equal(n.jobKey,'barista');
  assert.ok([3,4].includes(n.rotaOff),'the two baristas should cover the whole week');
  assert.equal(r.view()[0].hires,1);
  assert.equal(r.view()[0].active,false);
  assert.ok(!r.advertise('barista',6));
  assert.deepEqual(E.ledger.audit(),initial);
  assert.equal(E.payroll.wage(n.id,2),23);
  assert.equal(E.ledger.balance('cafe'),477);
  assert.ok(E.ledger.balance(n.id)>20);
  assert.equal(E.ledger.audit().drift,0);
}
{
  const n=person('npc_7'),E=village(n),r=E.recruitment;
  r.advertise('barista',7);r.hour(8);r.hour(16);
  assert.equal(r.view()[0].declined,1);
  assert.equal(r.view()[0].applicants,0);
  assert.equal(n.jobKey,'jobless');
  assert.equal(E.trade.work.state.seekers[n.id],undefined);
  assert.match(E.memories[0],/against/);
}
{
  const n=person('npc_0'),E=village(n),r=E.recruitment;
  assert.ok(r.advertise('nurse',7));r.hour(8);
  assert.equal(n.jobKey,'jobless');
  E.trade.work.state.seekers[n.id]={job:'nurse',day:1,lessons:0};
  r.hour(16);
  assert.equal(n.jobKey,'nurse');
  assert.equal(r.view()[0].hires,1);
}
{
  const n=person('npc_0'),E=village(n),r=E.recruitment;
  for(const changes of [{age:17},{age:67},{departed:true},{despawned:true},{jobKey:'student'},
    {life:{health:1,dead:true}},{life:{health:1,shift:{}}},{life:{health:1,today:{caring:'kid'}}},
    {life:{health:1,today:{pickup:[{s:14.8}]}}},{life:{health:1,hospital:true}},{plan:[{s:9,e:12,kind:'visit'}]}]){
    Object.assign(n,person(n.id),{departed:false,despawned:false},changes);
    assert.equal(r.vacancies().find(v=>v.job==='barista').eligible,0);
  }
  E.trade.firms.cafe.stage='short';
  assert.ok(!r.advertise('barista',7));
  E.trade.firms.cafe.stage='open';
  E.ledger.pay('cafe','outside',450,'supplier');
  assert.ok(!r.advertise('barista',7));
  E.ledger.pay('outside','cafe',450,'sales');
  E.payroll.claims=[{payer:'cafe',pence:200}];
  assert.ok(!r.advertise('barista',7));
  assert.ok(!r.advertise('landlord',7));
  assert.ok(!r.advertise('office',99));
}
for(const reason of ['load','departed','frozen','changed','decline']){
  const n=person('npc_0'),E=village(n),r=E.recruitment;
  let reply;
  E.market={state:{},living:{rate:()=>11.50}};
  E.ctx.brain={online:true,ask:()=>new Promise(resolve=>{reply=resolve;})};
  r.advertise('barista',4);
  const pending=r.hour(8);
  if(reason==='load')r.load(r.save());
  if(reason==='departed')E.npcList().pop();
  if(reason==='frozen')E.trade.firms.cafe.stage='short';
  if(reason==='changed')n.jobKey='teacher';
  reply({json:{choices:[{row:0,pick:reason==='decline'?'pass':'apply',reason:'hours'}]}});
  await pending;
  assert.equal(r.view()[0].applicants,0);
  assert.equal(r.view()[0].declined,Number(reason==='decline'));
  assert.equal(E.trade.work.state.seekers[n.id],undefined);
}
for(const reason of ['expired','filled','frozen']){
  const n=person('npc_0'),others=[person('a','barista')],E=village(n,...others),r=E.recruitment;
  r.advertise('barista',4);r.hour(8);
  E.trade.work.state.seekers[n.id].lessons=2;
  E.clock.day=reason==='expired'?5:2;
  if(reason==='filled')E.npcList().push(person('b','barista'));
  if(reason==='frozen')E.trade.firms.cafe.stage='short';
  E.trade.work.daily(E.clock.day);r.hour(11);
  assert.equal(n.jobKey,'jobless');
  assert.equal(r.view()[0].hires,0);
  assert.equal(r.view()[0].active,false);
}
{
  const n=person('day','nurse'),other=person('other','nurseNight'),E=village(n,other),R=E.recruitment;
  n.rotaOff=4;
  const opening=E.ledger.audit(),before=E.ledger.balance('hospital');
  const scheduled=[];
  E.ctx.lives.divert=(id,slot)=>{scheduled.push({id,...slot});return true;};
  assert.ok(R.advertise('nurse',7,true));const ad=R.ads[0];
  assert.equal(invite(R,ad,[other]),undefined);
  n.life.today.caring=true;assert.equal(invite(R,ad,[n]),undefined);n.life.today.caring=false;
  n.plan=[{kind:'visit',s:9,e:20}];assert.equal(invite(R,ad,[n]),undefined);
  n.plan=[{kind:'home',s:8,e:15}];
  const offer=invite(R,ad,[n]);assert.ok(offer);
  n.life.today.sick=true;offer.apply('cover','ai');assert.equal(scheduled.length,0);
  n.life.today.sick=false;invite(R,ad,[n]).apply('cover','ai');
  assert.deepEqual(scheduled,[{id:n.id,place:'hospital',kind:'work',from:10,until:14,reason:'covering'}]);
  assert.equal(E.ledger.balance('hospital'),before);
  assert.equal(R.view()[0].volunteers,1);assert.equal(R.view()[0].hours,0);
  E.clock.hour=12;const interrupted={npc:n.id,placeId:'hospital',hours:1.75};
  recordCover(R,interrupted);recordCover(R,interrupted);
  E.payroll.wage(n.id,interrupted.hours);
  R.load(R.save());
  assert.equal(R.view()[0].hours,1.75);
  assert.equal(E.ledger.balance('hospital'),before-1.75*E.payroll.rate('nurse'));
  assert.equal(E.ledger.audit().grand,opening.grand);assert.equal(E.ledger.audit().drift,0);
  assert.equal(invite(R,R.ads[0],[n]),undefined);
}
console.log('Recruitment, training, relief, refusal, expiry and payroll passed.');
