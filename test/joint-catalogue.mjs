import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { SHOPS } from '../src/econ/catalog.js';
import { budget,equipment } from '../src/town/joint-assets.js';
import { uses } from '../src/town/joint-uses.js';
import { workshops } from '../src/town/joint-workshops.js';
import { jointIdeas } from '../src/town/joint-ideas.js';
import { contextText } from '../src/town/agency-projects.js';
import { projectScene } from '../src/town/joint-scene.js';
import { OUTDOOR } from '../src/town/util.js';

function restore(type){
  const v=village(),{board,run,ledger,ctx,list,work,supply}=v,d=equipment[type];
  for(const buyer of Object.keys(SHOPS))ledger.open(buyer,'business',buyer,500);
  Object.assign(ctx.econ,{shops:SHOPS,isOpen:()=>true,stock:supply.stockOf.bind(supply)});
  for(const n of list){n.at=d.site;n.inside=!OUTDOOR.has(d.site);}
  const total=budget({price:d.price,type});
  const lot=board.catalogue().find(x=>x.type===type).id;
  const amount=Math.min(120,Math.floor(total/2));
  assert.equal(run(0,{kind:'launch',lot,title:'Made together',amount}).status,'done',type);
  const p=board.rows[0];
  for(let i=1,left=total-amount;left>0;i++){
    const cash=Math.min(left,120);
    assert.equal(run(i,{kind:'back',project:p.id,amount:cash}).status,'done');
    left-=cash;
  }
  assert.equal(p.stage,'repair');
  d.tasks.forEach((_,i)=>work(p,i%2,2+i));
  assert.equal(p.stage,'ready');assert.equal(ledger.balance(p.id),0);
  const operate=(choice,day=9)=>{
    const s={kind:'operate',project:p.id,choice};
    for(let i=0;i<4;i++){v.time(day,10+i/6);assert.equal(run(0,s).status,i===3?'done':'wait',type);}
  };
  return {...v,p,operate};
}

test('all new kits can be financed and restored, including the smallest, with no missing skill levels',()=>{
  for(const [type,d] of Object.entries(equipment)){
    if(!d.mode)continue;
    const {ctx,p,ledger}=restore(type);
    assert.ok(ctx.layout.place(d.site),d.site);
    assert.equal(d.lessons.length,3);
    assert.equal(p.jobs.length,d.tasks.length);
    assert.equal(ledger.audit().drift,0);
  }
});

test('old listings survive catalogue additions and the rotating shortlist surfaces new ideas',()=>{
  const {board,list,time}=village();
  const old=board.catalogue().filter(l=>!equipment[l.type].mode);
  old[1].relist=9;
  const saved={lots:old,rows:[]};
  board.load(saved);
  const lots=board.catalogue();
  assert.deepEqual(lots.slice(0,old.length),old);
  assert.equal(new Set(lots.map(l=>l.type)).size,Object.keys(equipment).length);
  assert.equal(new Set(lots.map(l=>l.id)).size,lots.length);
  const n=list[0];
  n.persona.want='to organise a community party';
  const offers=new Set();
  for(let i=1;i<22;i++){
    time(i);
    const rows=board.options(n).lots;
    assert.equal(rows.length,5);
    for(const r of rows){assert.ok(r.max<=r.target*.7);offers.add(r.lot);}
  }
  assert.ok(offers.size>10);
  assert.ok(offers.has('lot-festival'));
  assert.deepEqual(saved.lots,old);
});

test('a low cost local appeal respects the 70% limit and asks someone else to help',()=>{
  const {board,list}=village(),n=list[1],lot=board.catalogue().find(l=>l.type==='litterpick');
  n.persona.want='to clear up litter';
  const f={day:1,health:100,available:{contacts:[]},contacts:[],shared:board.options(n)};
  const steps=[];
  for(let seed=1;seed<100;seed++)
    jointIdeas(board,n,{}, {facts:f,seed,evidence:[]},(...args)=>steps.push(args[5][0]));
  const action=steps.find(s=>s.lot===lot.id);
  assert.ok(action&&board.check(n,action));
  assert.equal(action.amount,Math.floor(.7*budget(lot)));
});

test('a workshop fills only a real shop order and accounts for every penny',()=>{
  for(const [type,d] of Object.entries(workshops)){
    if(!d.orders)continue;
    const {p,ledger,board,supply,list,time,operate}=restore(type);
    time(9);
    for(const [buyer,item] of d.orders)supply.item(buyer,item).stock=0;
    const choices=uses(board,p,list[0]);
    assert.equal(choices.length,d.orders.length);
    const {id,buyer,item}=choices[0];
    const before=ledger.balance(buyer);
    assert.equal(board.check(list[0],{kind:'operate',project:p.id,choice:'cash/anything'}),null);
    assert.equal(board.check(list[0],{kind:'operate',project:p.id}),null);
    operate(id);
    assert.ok(supply.stockOf(buyer,item)>0);
    assert.equal(Math.round((before-ledger.balance(buyer))*100),p.revenue);
    assert.equal(p.distributed,p.revenue);
    assert.equal(ledger.audit().drift,0);
    time(10);
    for(const [b,i] of d.orders)supply.item(b,i).stock=supply.item(b,i).cap;
    assert.deepEqual(uses(board,p,list[0]),[]);
  }
});

test('only available listeners remember a genuine radio appeal and nobody is charged',()=>{
  const {p,ledger,board,run,list,time,operate,memories}=restore('radio');
  time(8);
  assert.equal(run(1,{kind:'launch',lot:'lot-oven',amount:50,title:'Bakers club'}).status,'done');
  const appeal=board.rows[0],cash=ledger.balance(appeal.id);
  list[2].plan=[{kind:'work',s:8,e:15}];
  operate(appeal.id);
  assert.deepEqual(appeal.air.ids,['Tess']);
  assert.ok(memories.some(([id,m])=>id==='Tess'&&m.includes('Bakers club')));
  assert.equal(board.options(list[3]).projects.find(q=>q.project===appeal.id).heard,true);
  assert.equal(ledger.balance(appeal.id),cash);
  assert.equal(p.uses,1);assert.equal(p.sales,0);
  assert.equal(ledger.audit().drift,0);
  time(12);
  assert.ok(!board.options(list[3]).projects.find(q=>q.project===appeal.id).heard);
});

test('large planning contexts keep real action ids and fit the server limit',()=>{
  const {p,board,list,time}=restore('festival');time(9);
  const f={shared:board.options(list[0]),available:{places:[],contacts:[],balance:500},recent:['x'.repeat(5500)]};
  const row=f.shared.projects[0];assert.equal(row.project,p.id);
  f.shared.projects=Array.from({length:8},()=>structuredClone(row));
  const out=contextText(f);
  assert.ok(out.length<6000);
  const choice=JSON.parse(out).shared.projects[0].choices[0].id;
  assert.ok(board.check(list[0],{kind:'operate',project:p.id,choice}));
});

test('the stage appears for the actual event and litter sprites track clean-ups without duplicating on refresh',()=>{
  const {board,ctx,time}=village(),sprites=new Map();
  ctx.town.T={props:{S:{},free:(x,z)=>({x,z}),add:(key,kind)=>sprites.set(key,kind),remove:key=>sprites.delete(key),
    removePrefix:pre=>{for(const k of sprites.keys())if(k.startsWith(pre))sprites.delete(k);}}};
  time(2);
  const count=sprites.size;
  assert.ok(count>0);
  projectScene(board);assert.equal(sprites.size,count);
  board.care.litter.park--;projectScene(board);assert.equal(sprites.size,count-1);
  board.rows.push({event:{kind:'market',id:'market',day:2,site:'square',start:10,end:11,guests:['Jo','Sam']}});
  projectScene(board);assert.ok([...sprites.values()].includes('stage'));
  assert.equal([...sprites.values()].filter(x=>x==='stall').length,4);
  board.rows=[];projectScene(board);assert.equal(sprites.size,count-1);
});
