import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Land } from '../src/town/land.js';
import { dayWork, tend } from '../src/town/land-work.js';
import { makeU } from '../src/town/util.js';
import { manage } from '../src/town/land-steward.js';
import { terms, account } from '../src/town/land-use.js';
import { parcels } from '../src/core/woodland.js';
import { Rural } from '../src/rural/index.js';
import { put } from '../src/rural/batches.js';
import { regrow } from '../src/rural/forestry.js';
import { Mortgages } from '../src/econ/mortgages.js';
import { init } from '../src/generations/index.js';
import { emptyKin } from '../src/generations/roster.js';
import { populate } from '../src/npc/population.js';
import { makeRng } from '../src/core/rng.js';
import { SAVINGS } from '../src/econ/catalog.js';
import { Ledger } from '../src/econ/ledger.js';
import { decide } from '../src/econ/decisions.js';
import { shortlist } from '../src/town/land-use.js';

const parcel=parcels[0], id=parcel.id, site=account(id);
function setup(t){
  const v=village(), {ctx,list,ledger,time}=v;
  const total=ledger.audit().grand;
  t.after(()=>{
    assert.equal(ledger.audit().grand,total);
    assert.equal(ledger.audit().drift,0);
    assert.ok([...ledger.acc.values()].every(a=>a.p>=0));
  });
  for(const n of list){
    Object.assign(n,{home:'old'+n.id,first:n.name,kin:emptyKin(),look:{},jobKey:'builder'});
    n.life.today={};
  }
  for(const key of ['bank','power','council'])ledger.open(key,'public',key,2500);
  ledger.pay('bank','Jo',700,'fixture');
  const U=makeU(ctx),T=ctx.town;
  const members=list.slice(1).map(n=>({id:n.id}));
  T.U=U; T.election={board:()=>({term:1,members})};
  const R=T.rural=new Rural(ctx);
  const L=T.land=new Land(T);
  T.council={tenure:h=>L.home(h),bedLimit:h=>L.home(h)?4:5};
  const E={ctx,ledger,npc:U.npc,market:{living:{state:{homes:{}},record(){}}},
    clock:ctx.time,households:{get(){}},homeName:h=>h};
  const decide=rows=>{for(const r of rows)r.apply(r.options.agree?'agree':'yes','local','jobs');};
  Object.assign(ctx.econ,{mortgages:new Mortgages(E),decide,landAccount:id=>ledger.open(account(id),'rural',id),
    refreshRoster(){},bill:()=>({rent:18,arrears:0}),rent:()=>18});
  ctx.npcs.replan=()=>{};
  ctx.lives={
    refreshRoster(){},
    currentBlock:n=>U.blockAt(n,U.hour()),
    divert:(id,b)=>{
      U.npc(id).plan=[{s:b.from,e:b.until,act:b.reason,kind:b.kind,place:b.place}];return true;
    }
  };
  const jo=list[0],a=L.get(id);
  function grant(use){
    assert.ok(L.propose(id,jo,use));
    time(2,8); L.vote();
    assert.equal(a.use,use);assert.equal(a.owner,['school','wind','reserve','power'].includes(use)?'council':jo.id);
  }
  function shift(day,arrive=true){
    for(const n of list)n.plan=[]; // Daily routines are rebuilt each dawn.
    time(day,8);dayWork(L,8);
    assert.ok(a.shift,'booked');
    const worker=U.npc(a.shift.id);
    worker.position=arrive?parcel.gate:{x:0,z:0};
    const paid=ledger.balance(worker.id),cash=ledger.balance(site);
    time(day,11);dayWork(L,11);dayWork(L,11);
    const refund=a.stage==='open'&&worker.id===a.owner?cash-18-ledger.balance(site):0;
    assert.equal(ledger.balance(worker.id),paid+(arrive?18:0)+refund);
    if(a.stage!=='open')assert.equal(ledger.balance(site),cash-(arrive?18:0));
  }
  function finish(){
    for(const [k,v] of Object.entries(a.materials))assert.ok(put(R,id,k,v,'test delivery'));
    for(let i=0;i<a.shifts;i++)shift(i+3);
    assert.equal(a.stage,'open');
    for(const k of Object.keys(a.materials))assert.equal(R.stock(id,k),0);
  }
  return {...v,L,R,U,jo,grant,finish,shift,a,members,decide};
}

test('an early application waits through the first poll and can be heard the next morning',t=>{
  const {L,ctx,time,jo,members,ledger}=setup(t);
  const cash=ledger.balance('Jo'),council=ledger.balance('council');
  ctx.town.election.board=()=>({term:'',since:0,members:[]});
  time(2,8);assert.ok(L.propose(id,jo,'forestry'));
  for(let day=3;day<=10;day++){time(day,8);L.vote();}
  assert.equal(L.deadline(L.s.pending),11);
  assert.equal(ledger.balance('Jo'),cash);
  assert.equal(ledger.balance('council'),council);
  assert.ok(!ledger.hasAccount(site));
  L.load(L.s);
  ctx.town.election.board=()=>({term:1,since:10,members});
  time(11,8);L.vote();
  assert.equal(L.s.pending,undefined);
  assert.equal(L.get(id).stage,'building');
  const {fee,capital}=terms(parcel,'forestry');
  assert.equal(ledger.balance(site),capital);
  assert.equal(ledger.balance('Jo'),cash-fee-capital);
  assert.equal(ledger.balance('council'),council+fee);
});

test('a failed first election cannot keep land pending forever and later applications retain seven days',t=>{
  const {L,ctx,time,jo,ledger}=setup(t);
  const cash=ledger.balance('Jo');
  ctx.town.election.board=()=>({term:'',since:0,members:[]});
  for(const [start,last] of [[2,11],[12,19]]){
    time(start,8);assert.ok(L.propose(id,jo,'forestry'));
    time(last,8);L.vote();assert.ok(L.s.pending);
    time(last+1,8);L.vote();assert.equal(L.s.pending,undefined);
    assert.match(L.s.history[0].text,/expired without a quorum/);
    assert.equal(ledger.balance('Jo'),cash);assert.equal(L.get(id).stage,'wild');
  }
});

test('woodland ballots give each member their own pledges, the same site facts and an independent vote',t=>{
  const {L,R,ctx,time,jo,members,U}=setup(t);
  const rows=[];
  R.s.missed={timber:3,planks:1,fish:0};
  ctx.town.policy={label:id=>'Pledge '+id};
  for(const [i,m] of members.entries()){
    m.platform=['policy'+i];
    U.npc(m.id).persona={want:'goal'+i};
  }
  ctx.econ.decide=cases=>rows.push(...cases);
  assert.ok(L.propose(id,jo,'forestry'));
  time(2,8);L.vote();
  assert.equal(rows.length,members.length);
  for(const [i,row] of rows.entries()){
    const d=row.details;
    assert.equal(d.voter.aim,'goal'+i);
    assert.equal(d.voter.name,U.name(members[i].id));
    assert.deepEqual(d.pledges,['Pledge policy'+i]);
    assert.deepEqual(d.recentSupplyGaps,['timber','planks']);
    assert.equal(d.effects.forestry.setupShiftsAt18Pounds,1);
    assert.match(d.effects.forestry.trees,/Replant before the next cut/);
    assert.equal(d.protectedWoods,9);
    assert.equal(d.publicWoods,30);
  }
  for(const [i,row] of rows.entries())row.apply(i?'yes':'no','ai',i?'jobs':'wildlife');
  assert.deepEqual(L.s.history[0].votes.map(v=>[v.id,v.pick,v.reason]),members.map((m,i)=>[m.id,i?'yes':'no',i?'jobs':'wildlife']));
});

test('council cannot sell reserves, charge after a reload or count a vote twice',t=>{
  const {L,jo,time,ctx,ledger,members}=setup(t);
  const cash=ledger.balance('Jo');
  assert.equal(L.propose(parcels.find(p=>p.protected).id,jo,'factory'),false);
  assert.ok(L.propose(id,jo,'factory'));
  const rows=[];ctx.econ.decide=cases=>rows.push(...cases);
  time(2);L.vote();const yes=r=>r.apply('yes','local','jobs');
  rows.forEach(()=>yes(rows[0]));
  assert.ok(L.s.pending);
  members.pop();rows.slice(1).forEach(yes);
  assert.ok(L.s.pending);
  time(3);L.vote();
  const snapshot=structuredClone(L.s);L.load(snapshot);
  rows.forEach(yes);
  assert.equal(ledger.balance('Jo'),cash);
  assert.equal(L.get(id).stage,'wild');
  time(4);rows.length=0;L.vote();
  ledger.pay('Jo','outside',cash,'spent elsewhere');
  rows.forEach(yes);
  assert.equal(L.get(id).stage,'wild');assert.equal(ledger.balance(site),0);
  L.load();assert.equal(L.s.pending,undefined);assert.equal(L.s.history.length,0);
});

test('construction needs materials and pays an attending worker once, with all surplus returned',t=>{
  const {L,a,grant,R,shift,ledger,time}=setup(t);
  const {fee,capital}=terms(parcel,'sawmill');
  grant('sawmill');
  assert.equal(ledger.balance('Jo'),1700-fee-capital);
  assert.equal(ledger.balance('council'),2500+fee);
  assert.equal(ledger.balance(site),capital);
  time(3,8);dayWork(L,8);assert.equal(a.shift,undefined);
  for(const [k,v] of Object.entries(a.materials))assert.ok(put(R,id,k,v,'local'));
  assert.equal(R.pay(id,'outside',25,'delivered materials'),true);
  shift(4,false);assert.equal(a.work,0);
  for(let i=0;i<a.shifts;i++)shift(i+5);
  assert.equal(a.stage,'open');assert.equal(R.type(id),'sawmill');
  assert.equal(ledger.balance(site),80);
  assert.equal(R.stock(id,'tools'),0);
  const snapshot=structuredClone(L.s);L.load(snapshot);
  assert.equal(L.get(id).work,a.shifts);
  assert.equal(ledger.balance(site),80);
});

test('a resting grove waits for regrowth and deliveries, then returns stock and every penny',t=>{
  const {L,R,a,time,grant,finish,ctx,ledger}=setup(t);
  grant('forestry');finish();
  put(R,id,'timber',4,'managed wood');
  a.cuts[0]={day:7,planted:8};
  ctx.econ.decide=rows=>rows[0].apply('rest','local','wildlife');
  time(17);manage(L,a);assert.equal(a.resting,true);
  time(21);regrow(R,id);manage(L,a);assert.equal(a.use,'forestry');
  R.s.loads.push({from:id});time(22);regrow(R,id);manage(L,a);
  assert.equal(a.use,'forestry');R.s.loads.length=0;
  const before=ledger.balance('Jo');manage(L,a);
  assert.equal(a.use,'reserve');assert.equal(a.owner,'council');
  assert.equal(ledger.balance(site),0);assert.equal(ledger.balance('Jo'),before+80);
  assert.equal(R.stock('woodland','timber'),4);
  assert.equal(R.stock(id,'timber'),0);assert.equal(L.propose(id,ctx.npcs.get('Jo'),'house'),false);
});

for(const use of ['school','wind'])test(use+' needs attendance and has a real operating budget',t=>{
  const {L,a,time,grant,finish,list,ledger,U,memories}=setup(t);
  list[3].age=13;
  grant(use);finish();
  const from=use==='school'?'council':'power',cash=ledger.balance(from);
  const h=use==='school'?15:9;
  for(const n of list)n.plan=[];
  time(12,h);tend(L,h);assert.ok(a.shift);
  const worker=U.npc(a.shift.id);worker.position=parcel.gate;
  if(a.shift.guest)U.npc(a.shift.guest).position=parcel.gate;
  time(12,h+3);dayWork(L,h+3);
  assert.equal(ledger.balance(from),cash-8);
  if(use==='school'){
    assert.equal(a.students,1);assert.ok(memories.some(([who,m])=>who==='Tess'&&m.includes('replanted')));
  }else{
    assert.equal(L.powerFactor(),.97);time(14);assert.equal(L.powerFactor(),1);
  }
});

test('a new cottage gives its buyer a deed and a choice to move without another purchase',t=>{
  const {L,a,grant,finish,ctx,jo,ledger,time}=setup(t);
  const G=ctx.generations=init(ctx);
  grant('house');assert.ok(!G.availableHomes().includes(id));
  finish();assert.equal(L.home(id).kind,'self');
  assert.ok(G.availableHomes().includes(id));assert.equal(G.beds(id),4);
  assert.equal(ctx.econ.mortgages.quote(id).owner,jo.id);
  const balance=ledger.balance(jo.id);
  time(12,11);G.moves.update();
  assert.equal(jo.home,a.id);
  assert.equal(ledger.balance(jo.id),balance);
});

test('a generated village can afford a variety of applications and a stale reply cannot apply',t=>{
  const {L,ctx,list,time}=setup(t);
  const ledger=new Ledger(ctx);
  ctx.econ.account=id=>({balance:ledger.balance(id)});
  ctx.econ.pay=ledger.pay.bind(ledger);
  ledger.open('council','public','Council',60000);
  const rng=makeRng(1987);
  const residents=populate(rng.fork(1001),80,ctx.layout).map((spec,i)=>({
    ...spec,id:'applicant'+i,name:spec.first,role:'townsfolk',life:{health:1}
  }));
  for(const n of residents){
    ledger.open(n.id,'npc',n.name,Math.round((SAVINGS[n.jobKey]??300)*(.4+rng()*1.6)));
  }
  ledger.seal(residents.length);
  t.after(()=>assert.equal(ledger.audit().drift,0));
  list.splice(0,list.length,...residents);
  const offered=new Set(),privateBuyers=new Set();
  time(2,8);
  for(const n of list.filter(n=>n.age>=18)){
    for(const c of shortlist(L,n,parcel).choices){
      offered.add(c.k);
      if(!c.publicUse){
        assert.ok(ledger.balance(n.id)>=c.fee+c.capital+135);
        privateBuyers.add(n.id);
      }
    }
  }
  assert.ok(privateBuyers.size>=10);
  assert.ok(offered.size>=10);
  let request;
  ctx.econ.decide=rows=>{request=rows[0];};L.solicit();
  time(3);request.apply(Object.keys(request.options)[1],'local','demand');
  assert.equal(L.s.pending,undefined);
  ctx.econ.decide=rows=>decide({ctx},rows);
  for(let day=5;day<20&&!L.s.pending;day+=3){time(day,8);L.solicit();}
  assert.ok(L.s.pending);
  assert.ok(!parcels.find(p=>p.id===L.s.pending.id).protected);
});

test('a public walk booked before permission can never earn construction wages',t=>{
  const {L,a,grant,ledger,time,list}=setup(t);
  const n=list[1],act='town:Walk the public footpath';
  a.shift={day:2,check:11,id:n.id,act};
  n.plan=[{s:9,e:12,act,place:id}];n.position=parcel.gate;
  grant('forestry');time(2,11);dayWork(L,11);
  assert.equal(a.work,0);assert.equal(a.stage,'building');
  assert.equal(ledger.balance(site),terms(parcel,'forestry').capital);
});
