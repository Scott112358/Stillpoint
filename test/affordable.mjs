import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import { Council } from '../src/town/council.js';
import { Policy } from '../src/town/policy.js';
import { makeU } from '../src/town/util.js';
import { householdImpact, housing } from '../src/econ/civic.js';

function village(){
  const people=['a','b','c','d'].map((id,i)=>({id,name:id,age:21+i,role:'townsfolk',home:'flat'+i,life:{}}));
  const d={id:'quay',name:'Quay',pressure:.6,rentFactor:1.1,affordability:.4,solidarity:.7,
    homes:people.map(n=>n.home),residents:people.map(n=>n.id)};
  const decisions={housingCampaign:'open',housingSignature:'sign',budgetAgenda:'plan0',economicVote:'yes'};
  const calls=[];
  const ctx={bus:new bus.constructor(),time:{},life:{jev:{available:true}},npcs:{list:people,get:id=>people.find(n=>n.id===id),
    choose:async (id,kind,request)=>{
      calls.push({id,kind,request});
      return {key:decisions[kind],src:'jev'};
    }}};
  const report={cash:5000,publicBudget:100,publicWorkers:2,publicDebt:0,households:4,arrears:0,absentFood:0};
  ctx.econ={mortgages:{view:()=>[],quote:()=>({owner:'bank',deposit:250})},account:()=>({balance:20}),civic:()=>({rent:14,days:2}),
    recruitment:{vacancies:()=>[],view:()=>[]},economicReport:()=>({...report,day:ctx.time.day})};
  const board={term:'poll',members:['a','b','player'].map(id=>({id,name:id,platform:[]}))};
  const T={U:makeU(ctx),chat:{later(){}},projects:{},election:{board:()=>board}};
  T.policy=new Policy(T);
  const C=T.council=new Council(T),A=C.affordable;
  ctx.town={policy:T.policy,districts:{list:()=>[d],forHome:id=>d.homes.includes(id)?
    {...d,bankRentFactor:d.rentFactor*(A.view(d.id)?.stage==='relief'?.85:1)}:undefined}};
  const step=async(day,hour=10)=>{
    Object.assign(ctx.time,{day,hour,worldSeconds:T.U.at(day,hour)});
    C.office.tick();
    await new Promise(resolve=>setImmediate(resolve));
    return A.view(d.id);
  };
  return {d,ctx,A,C,decisions,calls,step,report};
}
test('a local campaign takes signatures, a council vote, a temporary bank discount and a measured review',async()=>{
  const {step,A,C,calls,ctx}=village();
  assert.equal((await step(1)).stage,'petition');
  assert.equal(calls[0].request.state.belowDeposit,true);
  assert.equal(A.sign('elsewhere'),false);
  assert.equal(A.sign('quay'),true);
  assert.equal(A.sign('quay'),false);
  C.load(C.state);
  assert.equal((await step(2)).signers.length,4);
  assert.equal((await step(4,12)).stage,'submitted');
  assert.equal(A.sign('quay'),false);
  const motion=C.office.view().motion;
  assert.equal(motion.route,'affordable');
  assert.equal(C.office.vote(motion.id,'no'),true);
  const h={id:'flat1',adults:1,members:['b']};
  const E={ctx,npc:ctx.npcs.get,market:{living:{state:{},landlord:()=>null}},emit:(k,e)=>ctx.bus.emit(k,e)};
  const normal=housing(E,h).rent;
  assert.equal((await step(5,9)).until,12);
  C.load(C.state);
  assert.equal(housing(E,h).rent,Math.round(normal*85)/100);
  householdImpact(E,h);
  E.market.living.landlord=()=>({id:'d',home:'flat3'});
  assert.equal(housing(E,h).rent,normal);
  householdImpact(E,h);
  E.market.living.landlord=()=>null;
  ctx.bus.emit('econ:impact',{sim:true,pid:'affordable',home:h.id,amount:80});
  ctx.bus.emit('econ:impact',{pid:'affordable',home:'elsewhere',amount:30});
  assert.equal((await step(11)).stage,'relief');
  assert.equal((await step(12,0)).stage,'relief');
  assert.equal(await step(12,9),null);
  assert.equal(housing(E,h).rent,normal);
  const result=C.office.view().records[0];
  assert.equal(result.savedPence,Math.round(normal*100)-Math.round(normal*85));
  assert.equal(result.score,1);
  assert.match(result.outcome,/1 bank rental/);
  assert.ok(C.recordScore('d','a')>0);
});
test('no automatic petition, signatures or approval, and no stale measure after a change of circumstances',async()=>{
  for(const change of ['low','private','decline','unsigned','rejected','improved','urgent','ignored']){
    const {step,d,ctx,decisions,C,report}=village();
    if(change==='low')Object.assign(d,{pressure:.1,rentFactor:1});
    if(change==='private')ctx.econ.mortgages.quote=()=>({owner:'b'});
    if(change==='decline')decisions.housingCampaign='pass';
    if(change==='unsigned')decisions.housingSignature='pass';
    if(change==='rejected')decisions.economicVote='no';
    if(change==='ignored')decisions.budgetAgenda='hold';
    if(['low','private','decline'].includes(change)){
      assert.equal(await step(1),null,change);continue;
    }
    await step(1);await step(2);
    if(change==='urgent')report.publicDebt=500;
    const v=await step(4,12);
    if(change==='unsigned'){assert.equal(v,null);continue;}
    assert.equal(v.stage,'submitted');
    if(change==='urgent'){assert.equal(C.office.view().motion.rule,'publicPay:cut');continue;}
    if(change==='ignored'){assert.equal(await step(15),null);continue;}
    if(change==='improved')Object.assign(d,{pressure:.1,rentFactor:1});
    assert.equal(await step(5),null);
    assert.equal(C.office.view().records[0].result,change==='rejected'?'Did not pass':'Lapsed as conditions changed');
  }
});
test('local decisions can organise a petition, recruit support and reach a vote without model calls',async()=>{
  const {ctx,step,C,calls}=village();
  ctx.life.jev.available=false;
  for(let day=1;day<=45;day++){
    await step(day,10);
    await step(day,13);
  }
  assert.equal(calls.length,0);
  assert.ok(C.office.view().records.some(m=>m.route==='affordable'));
});

test('a vote opened on the last petition day survives overnight and a reload',async()=>{
  const {step,C,decisions}=village();
  decisions.budgetAgenda='hold';
  assert.equal((await step(1)).modelSigners,1);
  assert.equal((await step(2)).modelSigners,3);
  assert.equal((await step(4,12)).close,14);
  decisions.budgetAgenda='plan0';
  await step(14);
  assert.equal(C.affordable.view('quay').voting,15);
  C.load(structuredClone(C.state));
  await step(15,8);
  assert.equal((await step(15,9)).stage,'relief');
  assert.equal(C.office.view().records[0].passed,true);
});

test('midnight billing applies the relief exactly seven times, including across a save',async()=>{
  const {step,C,ctx}=village();
  await step(1);await step(2);await step(4,12);
  const E={ctx,npc:ctx.npcs.get,market:{living:{landlord:()=>null,state:{}}},emit:(k,e)=>ctx.bus.emit(k,e)};
  const h={id:'flat1',adults:1,members:['b']};
  await step(5,0);
  const normal=housing(E,h).rent;
  await step(5,9);
  const saved=Math.round(normal*100)-Math.round(normal*85);
  for(let day=6;day<=12;day++){
    if(day===8)C.load(structuredClone(C.state));
    await step(day,0);
    assert.equal(housing(E,h).rent,(Math.round(normal*100)-saved)/100);
    householdImpact(E,h);
  }
  await step(12,9);
  assert.equal(C.office.view().records[0].savedPence,7*saved);
  assert.equal(housing(E,h).rent,normal);
  await step(13,0);
  assert.equal(housing(E,h).rent,normal);
});
