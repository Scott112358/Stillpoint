import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/generations/index.js';
import { maternity } from '../src/generations/family.js';
import { emptyKin, homePlaces } from '../src/generations/roster.js';
import { Ledger } from '../src/econ/ledger.js';
import { Mortgages } from '../src/econ/mortgages.js';
import { decide } from '../src/econ/decisions.js';
import { Households } from '../src/econ/households.js';
import { refreshHomes } from '../src/econ/removals.js';

function village({friend=false,family=false,roll=1,own=true}={}){
  const list=[],get=id=>list.find(n=>n.id===id);
  function spawn(id,home,age=30){
    const n={id,name:id,first:id,home,age,role:'townsfolk',jobKey:'office',life:{health:1,today:{}},
      look:{},persona:{name:id,first:id,traits:[]},kin:emptyKin(),friends:[],rel:new Map()};
    list.push(n);return n;
  }
  const a=spawn('Ada','old'),b=spawn('Ben','host');
  if(friend){a.friends.push(b);b.friends.push(a);}
  if(family){a.kin.parents.push(b.id);b.kin.children.push(a.id);}
  const time={day:2,hour:10},plans=[];
  const ctx={time,layout:{FLATS:[{id:'rental'}],HOUSING_SITES:[{id:'build',home:'new',beds:2}]},
    bus:{on(){},emit(){}},npcs:{get,list,replan(id){plans.push([id,get(id).home]);}},lives:{refreshRoster(){}}};
  const ledger=new Ledger(ctx);
  ledger.open('bank','org','Bank',3000);
  ledger.open(a.id,'npc',a.name,2);
  ledger.open(b.id,'npc',b.name,300);
  ledger.seal(6);
  const homes=own?{old:{price:1000,owner:a.id,mortgage:{principal:40001,fees:2,late:100,step:400}}}:{};
  const E={ctx,ledger,clock:time,npc:get,homeName:id=>id,market:{state:{},living:{state:{homes},record(){}}}};
  const H=E.households=new Households(E);
  refreshHomes(H,list);
  const mortgages=new Mortgages(E);
  ctx.econ={mortgages,refreshRoster:()=>refreshHomes(H,list),account:id=>({balance:ledger.balance(id)}),
    payRate:()=>12,rent:()=>23,bill:id=>({total:30,arrears:H.get(id)?.arrears||0}),decide:cases=>decide(E,cases)};
  const G=ctx.generations=init(ctx);
  const seed=G.seed;
  G.seed=k=>k.startsWith('move:old:')?roll:k.startsWith('move:')?1:k.startsWith('consent:')?0:seed(k);
  return {a,b,G,ctx,ledger,time,mortgages,spawn,plans,H};
}
function delayed(ctx){
  let resolve;
  ctx.brain={online:true,ask:()=>new Promise(r=>resolve=r)};
  return (...picks)=>resolve({json:{choices:picks.map((pick,row)=>({row,pick,reason:'bills'}))}});
}

test('owner sells into a rental with the whole family and exact penny settlement',()=>{
  const {a,G,ledger,mortgages,spawn,plans,H}=village();
  const p=spawn('Pat','old'),child=spawn('Flo','old',12);
  a.kin.partner=p.id;p.kin.partner=a.id;child.kin.parents=[a.id,p.id];
  G.s.young.push({id:'baby',home:'old',guardian:a.id,parents:[a.id,p.id]});
  G.s.expecting.push({mother:a.id,parents:[a.id,p.id]});
  G.sync();
  Object.assign(H.get('old'),{arrears:9.17,debts:[['power',917]],wear:{Ada:.3}});
  H.get('old').pantry.food=13;
  const before=ledger.audit();
  G.moves.update();
  assert.equal(homePlaces(G).get('rental'),5);
  assert.equal(H.get('old'),null);
  assert.equal(H.of(a.id).pantry.food,13);
  assert.equal(H.of(a.id).wear.Ada,.3);
  assert.deepEqual(H.of(a.id).debts,[['power',917]]);
  assert.deepEqual(plans,[['Ada','rental'],['Pat','rental'],['Flo','rental']]);
  assert.equal(a.jobKey,'office');
  assert.equal(mortgages.quote('old').owner,'bank');
  assert.equal(ledger.balance('bank'),2400.03);
  assert.equal(ledger.balance(a.id),601.97);
  assert.equal(ledger.audit().grand,before.grand);assert.equal(ledger.audit().drift,0);
  assert.equal(G.moves.view().history[0].kind,'rent');
  assert.match(G.moves.fact(a.id),/Previous address was old/);
});

test('sale before a week with a friend reserves the next rental through reload',()=>{
  const {a,b,G,ledger,time,H}=village({friend:true,roll:2});
  Object.assign(H.get('old'),{arrears:9.17,debts:[['power',917]]});
  H.get('host').arrears=1.31;
  G.moves.update();
  assert.equal(a.home,b.home);
  assert.equal(H.of(a.id).pantry.food,8);
  assert.equal(H.of(b.id).arrears,10.48);
  assert.equal(G.moves.reserved('rental'),true);
  assert.deepEqual(b.kin.flatmates,[a.id]);
  assert.equal(G.immigration.room().home,'old');
  const saved=G.serialize();G.load(saved);
  assert.equal(G.moves.view().stays[0].until,9);
  assert.equal(G.moves.busy(b.home),true);
  time.day=9;G.moves.update();
  assert.equal(a.home,'rental');assert.deepEqual(b.kin.flatmates,[]);
  assert.equal(H.of(a.id).pantry.food+H.of(b.id).pantry.food,8);
  for(const [id,pence] of [['power',917],['outside',131]]){
    const due=n=>new Map(H.of(n.id).debts).get(id);
    assert.equal(due(a)+due(b),pence);
  }
  assert.equal(G.moves.reserved('rental'),false);
  assert.equal(ledger.audit().drift,0);
});

test('moving changes the route home without wiping a booked work placement',()=>{
  const {a,G,ctx}=village();
  const shift={kind:'work',place:'hospital',act:'placement',s:9,e:16};
  a.goalBlock={kind:'home',place:'old',s:16,e:22};
  a.plan=[shift,a.goalBlock,{kind:'sleep',place:'old',s:22,e:24}];
  let refreshed;
  ctx.lives.planned=n=>refreshed=n.id;
  G.moves.update();
  assert.equal(refreshed,a.id);assert.equal(a.plan[0],shift);
  assert.equal(a.goalBlock.place,'old');
  assert.deepEqual(a.plan.map(b=>b.place),['hospital','rental','rental']);
});

test('a tenant can stay with family and return without giving up the old address',()=>{
  const {a,b,G,time}=village({family:true,roll:2,own:false});
  G.moves.update();
  assert.equal(a.home,b.home);assert.equal(G.moves.reserved('old'),true);
  assert.deepEqual(a.kin.flatmates,[]);
  assert.equal(G.immigration.room().home,'rental');
  time.day+=7;G.moves.update();
  assert.equal(a.home,'old');assert.deepEqual(a.kin.parents,[b.id]);
});

test('partners return together with a child who joined the family during the visit',()=>{
  const {a,b,G,time,spawn}=village({family:true,roll:2,own:false});
  const p=spawn('Pat','old');
  a.kin.partner=p.id;p.kin.partner=a.id;
  const adoption={parents:[a.id,p.id],progress:.75,visits:[]};
  G.s.expecting.push(adoption);
  G.sync();G.moves.update();
  assert.equal(a.home,b.home);assert.equal(p.home,b.home);
  time.hour=20;
  maternity(G,adoption);
  const child=G.s.young[0];
  assert.equal(child.home,b.home);assert.ok(G.moves.guest(child.id));
  time.day+=7;G.moves.update();
  assert.equal(a.home,'old');assert.equal(p.home,'old');
  assert.equal(child.home,'old');assert.equal(homePlaces(G).get('old'),3);
});

test('permanent family share requires both adults, survives loading and releases the old home',async()=>{
  const {a,b,G,ctx}=village({family:true,roll:5});
  const reply=delayed(ctx),result=G.moves.update();
  reply('agree','agree');await result;
  assert.equal(a.home,b.home);assert.equal(G.moves.view().history[0].source,'ai');
  G.load(G.serialize());
  assert.equal(G.moves.busy(b.home),false);assert.equal(G.immigration.room().home,'old');
});

test('refusals, stale votes and a lender short of funds leave title and address untouched',async()=>{
  for(const change of ['decline','job','reload','day','baby','funds','friend','host']){
    const {a,b,G,ctx,time,ledger,mortgages}=village({friend:true,roll:2});
    const reply=delayed(ctx),result=G.moves.update();
    assert.ok(G.moves.view().pending);
    if(change==='job')a.jobKey='jobless';
    if(change==='reload')G.load(G.serialize());
    if(change==='day')time.day++;
    if(change==='baby')G.s.expecting.push({parents:[a.id],mother:a.id});
    if(change==='funds')ledger.pay('bank','outside',2900,'test');
    if(change==='friend')b.friends=[];
    if(change==='host')G.s.young.push({id:'baby',home:b.home,parents:[b.id]});
    reply('agree',change==='decline'?'decline':'agree');await result;
    assert.equal(a.home,'old',change);assert.equal(mortgages.quote('old').owner,a.id);
    assert.equal(ledger.balance(a.id),2);assert.equal(ledger.audit().drift,0);
  }
});

test('an unfinished flat and a flat too small for a pregnancy are unavailable',()=>{
  const {a,G,ctx,spawn}=village();
  G.homes=G.homes.filter(h=>h!=='rental');
  ctx.town={council:{stage:()=>3}};
  assert.equal(G.immigration.capacity().homes,0);
  ctx.town.council.stage=()=>4;
  assert.equal(G.immigration.capacity().homes,1);
  spawn('Jo','old',4);
  G.s.expecting.push({parents:[a.id],mother:a.id});
  G.moves.update();
  assert.equal(a.home,'old');
  G.s.expecting=[];
  ctx.time.day++;
  G.moves.update();
  assert.equal(a.home,'new');assert.equal(homePlaces(G).get('new'),2);
  assert.equal(G.immigration.room().home,'old');
});

test('an employed adult may leave home without carrying off a parent’s deed or pantry',()=>{
  const {a,G,ctx,ledger,spawn,H,mortgages,plans}=village({roll:5});
  mortgages.state.homes.old={owner:a.id,price:1000};
  ledger.pay('outside',a.id,200,'opening savings');
  const p=spawn('Pat','old',23);
  p.kin.parents=[a.id];a.kin.children=[p.id];
  ledger.open(p.id,'npc',p.name,300);
  G.sync();
  ctx.econ.payRate=()=>0;
  // The adult child has savings but no paid job yet.
  G.moves.update();assert.equal(p.home,'old');
  ctx.econ.payRate=()=>12;
  ctx.time.day++;
  G.moves.update();
  assert.equal(p.home,'rental');
  assert.equal(a.home,'old');assert.equal(mortgages.quote('old').owner,a.id);
  assert.deepEqual(plans,[[p.id,'rental']]);
  assert.equal(H.of(a.id).pantry.food,2);assert.equal(H.of(p.id).pantry.food,2);
  assert.equal(ledger.audit().drift,0);
});
