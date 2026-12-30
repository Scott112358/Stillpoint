import { bus } from '../src/core/events.js';
import { Council } from '../src/town/council.js';
import { Policy } from '../src/town/policy.js';
import { Rural } from '../src/rural/index.js';
import { orders } from '../src/rural/orders.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ledger } from '../src/econ/ledger.js';
import { HOME_ALTERATIONS } from '../src/core/layout.js';
import { Housing } from '../src/town/housing.js';
import { makeU } from '../src/town/util.js';

function village(kind){
  const alteration=HOME_ALTERATIONS.find(x=>x.kind===kind);
  const applicant={id:'a',name:'Alex',home:alteration?.parent||'old',age:30};
  const list=[applicant,{id:'b',name:'Barbara',home:'second',age:27},{id:'c',name:'Chris',home:'third',age:31},{id:'d',name:'Dawn',home:'third',age:75,jobKey:'retired'}];
  for(const n of list)Object.assign(n,{role:'townsfolk',life:{health:1},plan:[],traits:[]});
  const get=id=>list.find(n=>n.id===id);
  const time={day:1,hour:8},ctx={time,npcs:{list,get}};
  const L=new Ledger(ctx),stock={},titles=[];
  L.open('bank','org','Bank',5000);
  L.open('council','public','Council',4000);
  L.open('housing','org','Yard');
  for(const n of list)L.open(n.id,'npc',n.name,n===applicant?3200:100);
  L.seal(8);
  const cap={homes:2,available:0,shares:0,reserved:0};
  const decisions={opposed:false,size:kind==='extension'?4:2,price:1500};
  ctx.generations={immigration:{capacity:()=>cap},moves:{saving:()=>300,busy:()=>false},occupancy:()=>decisions.size};
  ctx.econ={account:id=>({balance:L.balance(id)}),pay:L.pay.bind(L),
    mortgages:{price:()=>decisions.price,quote:h=>({owner:alteration?.parent===h?'a':'bank',overdue:0}),
      commission:(...args)=>titles.push(args)},
    decide:cases=>{
      for(const c of cases){
        const pick=c.options.wait?Object.keys(c.options).find(k=>k.startsWith(kind+'_')):
          c.options.support?(decisions.opposed?'object':'support'):c.options.appeal?'appeal':'build';
        assert.ok(c.options[pick],c.question+' '+pick);
        c.apply(pick,'ai','homes');
      }
    }};
  ctx.lives={divert(id,o){get(id).block={act:o.reason,place:o.place};return true;},
    currentBlock:n=>n.block,scheduledAt:(n,h)=>n.block.place===h};
  const U=makeU(ctx),T={election:{board:()=>({members:[{id:'a'}]})},
    rural:{stock:(_,k)=>stock[k]||0,need:(_,k,q)=>stock[k]=q,take(_,k,q){stock[k]-=q;}}};
  const O={U,T,C:{publish(){}},state:{cooldown:{}}},p=new Housing(O);
  const step=(day,h=8)=>{time.day=day;time.hour=h;p.tick(h);};
  const plan=()=>p.plan({workforce:{capacity:cap},now:{cash:L.balance('council'),publicBudget:80}});
  return {ctx,p,O,L,step,plan,decisions,applicant,titles,cap};
}

for(const kind of ['self','private','social','retirement','extension','split']){
  test(kind+' receives a commission only after actual shifts with all capital and change accounted for',()=>{
    const {p,O,L,step,plan,titles}=village(kind);
    step(1);
    const a=p.state.petition,site=p.site(a.site);
    assert.equal(a.kind,kind);
    assert.ok(p.planning(site.parent||site.home));
    if(site.parent)assert.equal(p.bedLimit(site.parent),kind==='split'?3:undefined);
    step(2);
    const m=plan();
    assert.equal(p.enact(m),true);
    assert.equal(p.enact(m),false);
    const {budget,shifts}=p.state.build;
    assert.equal(L.balance('housing'),budget);
    assert.equal(L.balance('a'),3200-(a.owner?budget+a.land:0));
    assert.equal(L.balance('council'),4000+a.land-a.fee);
    assert.equal(L.balance('bank'),5000);
    L.pay('housing','outside',30.01,'materials');
    for(let i=0;i<shifts;i++){
      assert.equal(titles.length,0);
      step(i+3);step(i+3,11);
      O.state=structuredClone(O.state);
    }
    assert.equal(p.stage(site.id),4);
    assert.deepEqual(titles,[[site.home,kind,a.owner]]);
    assert.equal(p.planning(site.home),false);
    assert.equal(p.tenure(site.home).kind,kind);
    if(site.parent){
      assert.equal(p.bedLimit(site.parent),site.beds);
      assert.deepEqual(p.alterations(site.parent),[]);
    }
    const cost=shifts*18+30.01;
    assert.equal(L.balance('housing'),0);
    assert.equal(L.balance('council'),4000+a.land-(a.fee?cost:0));
    const people=['a','b','c'].reduce((v,k)=>v+L.bal(k),0);
    assert.equal(people,340000+shifts*1800-(a.owner?Math.round((cost+a.land)*100):0));
    if(kind==='self')assert.ok(p.state.finished[site.id].people.includes('a'));
    assert.equal(L.audit().drift,0);
  });
}

test('recheck a pending child, cash, and land price before exchanging any money',()=>{
  for(const kind of ['split','private','self']){
    const {p,L,step,plan,decisions}=village(kind);
    step(1);step(2);
    const m=plan();
    if(kind==='split')decisions.size=4;
    if(kind==='private')L.pay('a','outside',3000,'goods');
    if(kind==='self')decisions.price+=10;
    assert.equal(p.enact(m),false);
    assert.equal(L.balance('housing'),0);
    assert.equal(L.balance('council'),4000);
    assert.equal(L.audit().drift,0);
  }
});

test('the bank receives an abandoned title and the spare change when the investor dies',()=>{
  const {p,L,step,plan,applicant,titles}=village('private');
  step(1);step(2);
  assert.ok(p.enact(plan()));
  const {budget,shifts}=p.state.build;
  applicant.life.dead=true;
  for(let i=0;i<shifts;i++){step(3+i);step(3+i,11);}
  assert.equal(titles.length,1);
  assert.equal(titles[0][2],undefined);
  assert.equal(L.balance('bank'),5000+budget-shifts*18);
  assert.equal(L.audit().drift,0);
});

test('a contested plan cannot bypass consultation and an appeal restricts evening work',()=>{
  const {p,step,plan,decisions}=village('social');
  decisions.opposed=true;
  step(1);step(2);
  assert.equal(plan(),undefined);
  const a=p.state.petition;
  assert.equal(a.comments.length,2);
  a.revised=true;
  const m=plan();
  assert.ok(p.support({id:'b'},m,{facts:{solidarity:0}})<0);
  p.rejected({...m,result:'Did not pass'});
  assert.equal(plan(),undefined);
  decisions.opposed=false;
  step(3);
  assert.equal(p.state.petition.appeal,true);
  assert.ok(p.state.petition.comments.every(c=>c.pick==='support'));
  step(4);
  assert.ok(p.enact(plan()));
  step(5,17);
  assert.equal(p.state.build.shift,undefined);
  step(6,8);step(6,11);
  assert.equal(p.state.build.work,1);
});

test('an elected board approves a fully funded scheme, buys materials and pays the crew after a reload',()=>{
  const {ctx,L,titles}=village('private');
  ctx.bus=new bus.constructor();
  const T={U:makeU(ctx),chat:{later(){}},projects:{hist:[]},election:{
    board:()=>({term:1,members:ctx.npcs.list.map(({id,name})=>({id,name,platform:[]}))})
  }};
  const {econ,time}=ctx;
  econ.recruitment={vacancies:()=>[],view:()=>[]};
  econ.economicReport=()=>({day:time.day,cash:L.balance('council'),publicWorkers:2,publicBudget:100,
    publicDebt:0,owed:0,arrears:0,households:10,absentFood:0,struggling:0,flowDay:null,flow:0,index:100,drift:0});
  Object.assign(ctx.generations.immigration,{options:()=>[],view:()=>[]});
  T.policy=new Policy(T);
  T.rural=new Rural(ctx);
  const C=T.council=new Council(T),O=C.office,P=O.planning;
  const tick=(day,hour)=>{
    Object.assign(time,{day,hour,worldSeconds:(day-1)*86400+hour*3600});
    O.tick();
    orders(T.rural);
  };
  tick(1,8);tick(2,9);
  const m=O.state.motion;
  assert.equal(m.kind,'private');
  assert.equal(m.votes.find(v=>v.id==='a').vote,'abstain');
  tick(3,9);
  assert.equal(O.state.records[0].result,'Passed');
  assert.ok(P.state.build);
  const {shifts,budget}=P.state.build;
  for(let h=10;h<=22;h++)tick(3,h);
  assert.ok(L.balance('housing')<budget&&L.balance('housing')>=18*shifts);
  C.load(C.state);T.rural.load(T.rural.serialize());
  for(let day=4;day<=3+shifts;day++){tick(day,8);tick(day,11);}
  assert.equal(P.stage(m.site),4);
  assert.equal(titles.length,1);
  assert.equal(L.balance('housing'),0);
  assert.equal(L.audit().drift,0);
});

test('the council waits for a revised offer, and a stale reply cannot change a reloaded petition',()=>{
  const {p,ctx,step,plan,O,decisions}=village('private');
  decisions.opposed=true;
  step(1);
  let reply;
  ctx.econ.decide=([d])=>{reply=d;};
  step(3);
  assert.ok(reply.options.revise);
  assert.equal(plan(),undefined);
  O.state=structuredClone(O.state);
  reply.apply('withdraw','ai','cost');
  assert.ok(p.state.petition);
  step(4);
  reply.apply('keep','ai','homes');
  assert.equal(plan().kind,'private');
});

test('a failed site transfer returns the building budget and leaves no job in progress',()=>{
  const {ctx,p,L,step,plan}=village('self');
  step(1);step(2);
  const original=ctx.econ.pay;
  ctx.econ.pay=(from,to,...args)=>to==='council'?0:original(from,to,...args);
  assert.equal(p.enact(plan()),false);
  assert.equal(p.state.build,undefined);
  assert.equal(L.balance('a'),3200);
  assert.equal(L.balance('housing'),0);
  assert.equal(L.balance('council'),4000);
  assert.equal(L.audit().drift,0);
});
