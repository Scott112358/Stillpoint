import assert from 'node:assert/strict';
import { makeU } from '../src/town/util.js';
import { Ledger } from '../src/econ/ledger.js';
import { productionState, stock, take } from '../src/rural/production.js';
import { orders } from '../src/rural/orders.js';
import { developmentTypes, developmentOptions, develop, tickDevelopment, inheritDevelopment } from '../src/rural/development.js';

const list=['Alice','Ben','Cara','Dan','Eva','Frank','Gwen'].map(name=>({
  name,id:name,age:39,role:'townsfolk',persona:{want:'Grow strawberries in my own garden'}
}));
const [a,b,c,d]=list;
const ctx={time:{day:1,worldSeconds:0},npcs:{list,get:id=>list.find(n=>n.id===id)}};
const L=new Ledger(ctx);
for(const n of list)L.open(n.id,'npc',n.name,650);
L.open('council','org','Council');
L.open('plot1','business','Site');
L.seal();
const log=[];
const R={
  ctx,U:makeU(ctx),s:{plots:{},production:productionState(),demand:{farmshop:{}},loads:[],contracts:[],
    missed:{strawberries:6},since:{},failed:{},trust:{},policy:{},seq:0,totals:{imports:0}},
  balance:id=>L.balance(id),pay:(from,to,amount,reason)=>L.pay(from,to,amount,reason)===amount,
  stock:(site,item)=>stock(R,site,item),take:(site,item,q)=>take(R,site,item,q),
  need:(site,item,q)=>(R.s.demand[site]??={})[item]=q,
  name:id=>id,note:text=>log.push(text),sites:()=>[]
};
function next(){
  ctx.time.day++;
  ctx.time.worldSeconds+=86400;
  tickDevelopment(R);
  assert.equal(L.audit().drift,0);
}
const action=(n,prefix)=>developmentOptions(R,n).find(x=>x.id.startsWith(prefix))?.id;
const propose=()=>action(a,'propose:plot1:greenhouse');
const spec=developmentTypes.greenhouse;
assert.equal(developmentOptions(R,a).length,7);
assert.deepEqual(developmentOptions(R,{...a,age:12}),[]);
assert.ok(develop(R,a,propose()));
assert.equal(R.balance(a.id),590);
assert.equal(propose(),undefined);
assert.equal(action(b,'invest'),undefined);
next();
assert.equal(R.s.plots.plot1.votes.length,5);
assert.equal(R.s.plots.plot1.approved,2);
const stale=action(b,'invest');
assert.ok(develop(R,b,stale));
assert.equal(develop(R,b,stale),null);
assert.equal(R.balance('council'),0);
while(ctx.time.day<9)next();
assert.equal(R.balance('plot1'),0);
assert.equal(R.balance(a.id),650);
assert.equal(R.balance(b.id),650);
assert.ok(propose());

// No independent voters. A lone applicant cannot authorise the purchase.
ctx.npcs.list=[a];
assert.ok(develop(R,a,propose()));
next();
assert.equal(R.s.plots.plot1,undefined);
assert.equal(R.balance(a.id),650);
ctx.npcs.list=list;
assert.ok(develop(R,a,propose(),'model'));
next();
assert.equal(develop(R,b,stale),null);
for(const n of [b,c])assert.ok(develop(R,n,action(n,'invest')));
const site='plot1';
assert.equal(R.s.plots[site].stage,'building');
assert.equal(R.balance('council'),spec.fee);
assert.deepEqual(R.s.demand[site],spec.materials);
assert.equal(action(d,'build'),undefined);

// Exercise the actual depot, delayed cargo, batch records and exact cash settlement.
for(let hour=0;hour<=10;hour++){
  orders(R);
  ctx.time.worldSeconds+=3600;
}
assert.equal(R.s.totals.imports,3);
const old=action(d,'build');
assert.ok(old);
assert.ok(develop(R,d,old));
assert.ok(develop(R,c,action(c,'build')));
assert.equal(action(d,'build'),undefined);
R.s=JSON.parse(JSON.stringify(R.s));
next();
assert.equal(develop(R,d,old),null);
for(const n of [a,b])assert.ok(develop(R,n,action(n,'build')));
const p=R.s.plots[site];
assert.equal(p.stage,'open');
assert.equal(R.balance(d.id),658);
assert.equal(p.jobs.length,spec.shifts);
for(const item of Object.keys(spec.materials))assert.equal(R.stock(site,item),0);
assert.equal(p.float,L.bal(site));
next();
assert.equal(p.dividends,undefined);

// A co-owner inherits a stake without losing a penny or duplicating shares.
inheritDevelopment(R,a.id,b.id);
assert.equal(p.lead,b.id);
assert.equal(p.shares.length,2);
assert.equal(p.shares.reduce((t,h)=>t+h.pence,0),p.target*100);
const before=[L.bal(b.id),L.bal(c.id)];
assert.ok(R.pay(d.id,site,21.11,'customer purchase'));
next();
assert.equal(p.dividends,1055);
assert.equal(L.bal(b.id)-before[0]+L.bal(c.id)-before[1],1055);
assert.equal(L.bal(site),p.float+1056);
inheritDevelopment(R,b.id);
assert.equal(p.lead,c.id);
inheritDevelopment(R,c.id);
assert.equal(p.lead,'council');
const council=L.bal('council');
next();
assert.equal(L.bal('council')-council,528);
assert.equal(L.audit().drift,0);
assert.ok(log.some(t=>t.includes('refused')));
console.log('PASS planning, vote, refunds, purchases, deliveries, shifts, dividends, inheritance and ledger');
