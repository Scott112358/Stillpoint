import test from 'node:test';
import assert from 'node:assert/strict';
import { choose,matches } from './walkers/purchases.cjs';
import { tables,selectTable,chairPrompt,companionMeal } from './walkers/outing.cjs';
import { InteractRegistry } from '../src/core/interact.js';
import {bus} from '../src/core/events.js';
import {setup} from './walkers/day.cjs';
import {outingWindow} from '../src/npc/outing-time.js';

test('the café fixture releases its own wait on greeting, never a live duty or another meeting',async t=>{
  t.after(()=>{delete globalThis.g});
  const n={id:'friend',age:42,role:'townsfolk',plan:[],setOverride(task){this.override=task?{...task}:null}};
  const time={hour:11.5,worldSeconds:41400};
  globalThis.g={time,bus,player:{teleport(){}},npcs:{list:[n]},world:{
    interiors:{cafe:{door:{x:1,z:1}}},blocked:()=>false,isIndoors:()=>null}};
  const run=()=>setup({scenario:'lunch',seed:1,read:(fn,a)=>fn(a),note(){},check:assert.ok,wait(){}});
  await run();
  const first=n.override;
  bus.emit('ui:dialogueOpen',{npc:{id:n.id}});
  assert.equal(n.override,first);
  n.plan.push({kind:'work',s:11,e:13});
  bus.emit('ui:dialogueOpen',{npc:n});
  assert.equal(n.override,null);
  assert.match(outingWindow(g,n,'cafe').reason,/shift/);
  n.plan=[];
  await run();
  n.setOverride({type:'idle',plan:'phone-meeting'});
  const second=n.override;
  bus.emit('ui:dialogueOpen',{npc:n});
  assert.equal(n.override,second);
  assert(outingWindow(g,n,'cafe').reason);
});

test('the friend can keep food, but missing or duplicated portions fail',()=>{
  const before={pocket:1},after={pocket:2,receipt:{at:100}};
  assert.equal(companionMeal(before,after),'kept for later');
  assert.equal(companionMeal(before,{...after,finished:300}),'unaccounted');
  assert.equal(companionMeal(before,{...after,pocket:1,finished:300}),'finished');
  assert.equal(companionMeal(before,{...after,pocket:1,finished:50}),'unaccounted');
});

test('the shopper respects live price, quantity, availability and preferences',()=>{
  const preference=['sandwich','cake'];
  const food=[{id:'sandwich',stock:2,price:450},{id:'cake',stock:3,price:340}];
  assert.equal(choose(food,preference,2,900),food[0]);
  assert.equal(choose(food,preference,2,899),food[1]);
  assert.equal(choose(food,preference,2,679),undefined);
  food[0].stock=1;
  assert.equal(choose(food,preference,2,1000),food[1]);
  food[1].soldOut=true;
  assert.equal(choose(food,preference,2,1000),undefined);
});

test('a payment must credit this till, conserve the whole ledger and transfer one item',()=>{
  const a={wallet:4250,till:180000,total:66400000,expected:66400000,stock:4,count:1};
  const b={...a,wallet:3800,till:180450,stock:3,count:2};
  assert(matches(a,b,450));
  for(const k of Object.keys(b))assert.equal(matches(a,{...b,[k]:b[k]-1},450),false,k);
  assert.equal(matches(a,b,451),false);
});

test('a free facing pair wins over neighbouring chairs facing away, or occupied seats',()=>{
  const chairs=[0,1.5,3,4.5].map((z,i)=>({z,x:0,rotY:i%2?Math.PI:0}));
  const origin={x:0,z:-2};
  assert.equal(tables(chairs,[],origin)[0].seat,chairs[0]);
  assert.equal(tables(chairs,[chairs[0]],origin)[0].seat,chairs[3]);
  assert.equal(tables(chairs,[chairs[0],chairs[3]],origin).length,0);
});

test('join the companion across a table, replan when another customer claims the other chair',()=>{
  const seats=[0,1.5,3,4.5].map((z,i)=>({z,x:0,rotY:i%2?Math.PI:0}));
  const state={seats,position:{x:.9,z:0},claims:[{...seats[0],id:'friend'}]};
  assert.equal(selectTable(state,'friend').seat,seats[1]);
  state.claims.push({...seats[1],id:'other'});
  assert.equal(selectTable(state,'friend').seat,seats[3]);
  state.claims.push({...seats[3],id:'third'});
  assert.equal(selectTable(state,'friend'),undefined);
});

test('the rendered café approach can select Talk before the final step to Sit',async()=>{
  const seat={x:-65,z:117.25,id:'player_bench_3'},opposite={x:-65,z:115.75,id:'friend'};
  const p={x:-65.89574,z:117.02541,y:.15},forward={x:.93518,z:.35416};
  const reg=new InteractRegistry();
  for(const target of [seat,opposite])reg.register({
    id:target.id,getPosition:v=>v.set(target.x,.15,target.z),
    get priority(){return target===opposite?0:Math.abs(p.x-seat.x)<.8&&Math.abs(p.z-seat.z)<.8?2:-1;},
    actions:()=>[{key:'E',label:target===seat?'Sit':'Talk to Olwen'}]
  });
  const steps=[];
  const t={friend:opposite,nav:{walk(){},face(){}},wait(){},note(){},check:assert.ok,
    hold(key){assert.equal(key,'d');p.x=-65.65;},
    read(fn,arg){
      if(arg===seat)return [{x:-65.94,z:117.25}];
      const entry=reg.nearest({},p,forward);
      steps.push(entry.item.id);
      return {...p,target:entry.item.id,action:entry.actions[0].label};
    }};
  assert(await chairPrompt(t,{seat,opposite}));
  assert.deepEqual(steps,['friend','friend',seat.id]);
  steps.length=0;
  t.nav.face=assert.fail;
  assert(await chairPrompt(t,{seat,opposite}));
  assert.deepEqual(steps,[seat.id]);
  t.read=(fn,arg)=>arg===seat?[seat,opposite]:{...p,target:seat.id,action:'Sit',claimed:'other'};
  assert.equal(await chairPrompt(t,{seat,opposite}),false);
});
