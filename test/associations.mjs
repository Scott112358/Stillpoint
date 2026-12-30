import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Ledger } from '../src/econ/ledger.js';
import { Associations } from '../src/town/associations.js';
import { Society } from '../src/town/society.js';
import { Attend } from '../src/town/attend.js';
import { Gatherings } from '../src/town/gatherings.js';
import { makeU } from '../src/town/util.js';

const found={kind:'found',name:'Sea Glass',purpose:'Count the colours on the tide line',tradition:'Bring a pebble',person:'B',every:4,fund:'hospice'};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
  const list=['A','B','C','Clerk','Kid'].map(id=>({
    id,first:id,name:id,age:id==='Kid'?12:25,role:'townsfolk',plan:[],position:{x:0,z:0},
    life:{today:{},hobbies:['fishing']},needs:{social:.2},rel:new Map(),persona:{social:'extrovert'}
  }));
  const [a,b,c,clerk]=list;
  for(const p of list)for(const q of list)if(p!==q)p.rel.set(q.id,{aff:60});
  Object.assign(clerk,{jobKey:'clerk',at:'townhall'});
  const trace=[],mem=[],texts=[],time={day:1,hour:10,worldSeconds:36000};
  const ctx={bus:new EventEmitter(),npcs:{list,get:id=>list.find(n=>n.id===id)},time,
    phones:{contacts:()=>[a,b,c,list[4]],call:async()=>({answered:true}),
      text:async(from,to,text,meta)=>{texts.push({from,to,text,meta});return {read:true};}},
    lives:{staff:()=>[clerk]},minds:{add:(id,e)=>mem.push({id,...e})}};
  const ledger=new Ledger(ctx);
  for(const n of list)ledger.open(n.id,'npc',n.name,100);
  for(const id of ['council','hospiceshop'])ledger.open(id,'org',id,0);
  ledger.seal();
  ctx.econ={account:id=>({balance:ledger.balance(id),kind:ledger.acc.get(id)?.kind}),
    pay:(...args)=>ledger.pay(...args)};
  const T=ctx.town={U:makeU(ctx),R:()=>.1};
  T.attend=new Attend(T);
  T.gatherings=new Gatherings(T);
  T.society=new Society(T);
  const h=T.society.hall, A=new Associations(ctx,(id,text)=>trace.push({id,text}));
  const at=(day,hour)=>Object.assign(time,{day,hour,worldSeconds:T.U.at(day,hour)});
  return {ctx,a,b,c,h,A,trace,mem,texts,ledger,at};
}

test('only delivered invitations can be accepted, refusals stand and a founder cannot enrol anyone',async()=>{
  const {A,a,b,c,ctx}=fixture();
  for(const person of ['A','Kid','player','unknown'])assert.equal(A.check(a,{...found,person}),null);
  assert.equal(A.check(a,{...found,purpose:'<script>'}),null);
  assert.equal(A.run(a,{...found,members:['B'],balance:300}).status,'done');
  const [{id,members,balance}]=A.list();
  assert.deepEqual(members,['A']);
  assert.equal(balance,0);
  assert.equal(A.run(b,{kind:'join',group:id}).status,'failed');
  await flush();
  assert.equal(A.options(b)[0].invited,true);
  assert.equal(A.run(b,{kind:'decline',group:id}).status,'done');
  assert.equal(A.run(a,{kind:'invite',person:'B',group:'mine'}).status,'failed');
  ctx.phones.text=async()=>({read:false});
  A.run(a,{kind:'invite',person:'C',group:'mine'});
  await flush();
  assert.deepEqual(A.options(c),[]);
});

test('local founders use shared interests, pending decisions survive a save, invitations do not imply beliefs',async()=>{
  const {A,a,b,at,ctx}=fixture();
  let idea;
  for(let d=1;d<90 && !idea;d++) {at(d,10);idea=A.suggest(a);}
  assert.match(idea.purpose,/fishing/);
  assert.equal(A.run(a,idea).status,'done');
  await flush();
  A.load(A.serialize());
  at(ctx.time.day,13);
  A.tick();
  assert.deepEqual(A.list()[0].members,['A','B']);
  A.load();
  A.run(a,found);
  await flush();
  at(ctx.time.day,16);
  A.tick();
  assert.deepEqual(A.list()[0].members,['A']);
  assert.deepEqual(A.options(b),[]);
});

test('only real members pay, succession preserves funds and closing settles the ledger',async()=>{
  const {A,a,b,c,ledger}=fixture();
  A.run(a,found);
  await flush();
  const [{id}]=A.list();
  const give={kind:'contribute',group:id,amount:4.27};
  assert.equal(A.run(c,give).status,'failed');
  for(const amount of [0,-2,NaN,Infinity,1.234,80,'2'])assert.equal(A.check(a,{...give,amount}),null);
  A.run(b,{kind:'join',group:id});
  assert.equal(A.run(a,give).status,'done');
  assert.equal(A.run(a,give).status,'failed');
  assert.equal(ledger.balance('A'),95.73);
  const saved=A.serialize(), econ=ledger.serialize();
  A.run(a,{kind:'leave',group:id});
  assert.equal(A.list()[0].leader,'B');
  assert.equal(A.list()[0].balance,4.27);
  A.run(b,{kind:'leave',group:id});
  assert.equal(A.list().length,0);
  assert.equal(ledger.balance('council'),4.27);
  ledger.load(econ);
  A.load(saved);
  a.life.dead=true;
  A.tick();
  assert.equal(A.list()[0].leader,'B');
  assert.equal(A.list()[0].balance,4.27);
  assert.equal(ledger.audit().drift,0);
});

test('real hall booking and witnessed meeting, one expenditure, repeat booking, no spending on a no-show',async()=>{
  const {A,a,b,h,mem,ledger,at}=fixture();
  A.run(a,found);
  await flush();
  const [{id}]=A.list();
  A.run(b,{kind:'join',group:id});
  A.run(a,{kind:'contribute',group:'mine',amount:5});
  A.tick();
  await flush();
  h.tick();
  const {day,start}=A.list()[0].booking;
  assert.equal(A.list()[0].meetings,0);
  at(day,start-.4);
  h.tick();
  for(const n of [a,b])Object.assign(n,{at:'townhall',inside:true,settled:true,spot:{tag:'ceremony'},
    goalBlock:n.plan.find(p=>p.tag==='ceremony')});
  at(day,start+.1);
  h.tick();
  A.tick();
  assert.equal(A.list()[0].meetings,1);
  assert.equal(A.run(a,{kind:'convene',group:id}).status,'failed');
  at(day,start+1);
  h.tick();
  A.tick();
  A.load(A.serialize());
  A.tick();
  assert.equal(A.list()[0].meetings,1);
  assert.equal(A.list()[0].next,day+4);
  assert.equal(A.list()[0].spent,5);
  assert.equal(ledger.balance('hospiceshop'),5);
  assert.equal(mem.filter(m=>m.text.includes('Bring a pebble')).length,2);
  A.run(b,{kind:'contribute',group:id,amount:1});
  at(day+4,11);
  A.tick();
  await flush();
  const next=A.list()[0].booking;
  assert.ok(next);
  at(next.day,next.start+1);
  h.tick();
  A.tick();
  assert.equal(A.list()[0].meetings,1);
  assert.equal(A.list()[0].balance,1);
  assert.equal(ledger.audit().drift,0);
});

test('only the invitee can accept a novel proposal. A late answer cannot override a refusal or cross a reload',async()=>{
  const {A,a,b,at,ctx}=fixture();
  let decide;
  ctx.life={jev:{available:true}};
  ctx.npcs.choose=(n,kind,q)=>{
    assert.equal(n,b);
    assert.equal(kind,'membership');
    assert.equal(q.state.purpose,found.purpose);
    return new Promise(resolve=>{decide=resolve;});
  };
  A.run(a,found);
  await flush();
  const [{id}]=A.list();
  const saved=A.serialize();
  A.run(b,{kind:'decline',group:id});
  A.load(saved);
  decide({key:'join'});
  await flush();
  at(1,13);
  A.tick();
  assert.deepEqual(A.list()[0].members,['A']);
  A.load();
  A.run(a,found);
  await flush();
  decide({key:'join'});
  await flush();
  at(1,16);
  A.tick();
  assert.deepEqual(A.list()[0].members,['A','B']);
});

test('a resident’s own decision about membership takes precedence over the automatic reply',async()=>{
  const {A,a,b,at,ctx}=fixture();
  let idea;
  for(let d=1;d<90&&!idea;d++){at(d,10);idea=A.suggest(a);}
  A.run(a,idea);
  await flush();
  const [{id}]=A.list();
  const step={kind:'decline',group:id};
  const plan={status:'active',index:0,steps:[step]};
  ctx.town.agency={of:person=>person===b.id?{plan}:undefined};
  at(ctx.time.day,13);
  A.tick();
  assert.deepEqual(A.list()[0].members,['A']);
  assert.equal(A.run(b,step).status,'done');
  assert.equal(A.run(b,{kind:'join',group:id}).status,'failed');
});

test('a request to convene remains pending until a real Hall booking exists',async()=>{
  const {A,a,b,ctx,at,h}=fixture();
  A.run(a,found);
  await flush();
  const [{id}]=A.list();
  A.run(b,{kind:'join',group:id});
  const step={kind:'convene',group:id};
  at(1,20);
  assert.equal(A.run(a,step).status,'wait');
  assert.equal(h.calendar().length,0);
  at(2,10);
  assert.equal(A.run(a,step).status,'wait');
  await flush();
  const [booking]=h.calendar();
  assert.equal(booking.circle,id);
  A.load(A.serialize());
  const outcome=A.run(a,step);
  assert.equal(outcome.status,'done');
  assert.ok(outcome.text.includes(h.when(booking)));
  assert.equal(h.calendar().length,1);
  assert.equal(A.list()[0].meetings,0);
});

test('changing a tentative refusal to an explicit yes before sending it is the invitee’s choice',async()=>{
  const {A,a,b,at,ctx}=fixture();
  A.run(a,found);
  await flush();
  const [{id}]=A.list();
  const plan={index:0,status:'active',steps:[{kind:'decline',group:id}]};
  ctx.town.agency={of:person=>person===b.id?{plan}:undefined};
  at(1,13);
  A.tick();
  assert.equal(A.options(b)[0].invited,true);
  plan.steps=[{kind:'join',group:id}];
  A.load(A.serialize());
  A.tick();
  assert.deepEqual(A.list()[0].members,['A']);
  assert.equal(A.run(b,plan.steps[0]).status,'done');
  assert.deepEqual(A.list()[0].members,['A','B']);
  assert.equal(A.run(b,{kind:'leave',group:id}).status,'done');
  assert.deepEqual(A.list()[0].members,['A']);
});
