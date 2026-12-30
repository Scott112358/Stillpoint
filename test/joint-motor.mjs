import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { SHOPS } from '../src/econ/catalog.js';
import { shift } from '../src/town/joint-work.js';
import { motorAssets, motorOptions, finishMotor, tickMotor } from '../src/town/joint-motor.js';

function setup(type){
  const fixture=village(),{ctx,list,board,ledger,supply}=fixture,n=list[0];
  const p={type,id:'partnership-1',title:'Salt & Steel',stage:'ready',shares:[{id:n.id}]};
  ledger.open(p.id,'misc',p.title);
  board.rows.push(p);
  const d=motorAssets[type];
  assert.ok(ctx.layout.place(d.site));
  assert.ok(d.tasks.length>=2);
  assert.equal(d.lessons.length,3);
  assert.equal(d.mode,'motor');
  Object.assign(ctx.econ,{shops:SHOPS,stock:supply.stockOf.bind(supply),isOpen:()=>true});
  Object.assign(n,{at:d.site,inside:type==='van'});
  const options=()=>motorOptions(board,p,n);
  const run=(choice,driver=n)=>finishMotor(board,p,driver,choice,'local');
  return {...fixture,p,n,options,run};
}

function walk(m,x){
  Object.assign(m,{at:null,inside:false,settled:false,nav:{path:[{x,z:0}]},
    goal:{kind:'place',place:'library',x,z:0},
    teleport(x,z){this.position={x,z};this.nav.path=null;}});
}

{
  const {ctx,p,n,board,ledger,options,run,list,memories}=setup('car');
  const ride=options().find(o=>o.id==='lift');
  const [,walker,busy,child]=list;
  walk(walker,220);walk(busy,500);walk(child,560);
  child.age=14;busy.onBus=true;
  const vehicle={activations:1},lane={id:'test',to:'end',vehicles:[],sample:()=>({x:10,z:1})};
  ctx.life={dispatch:{laneFor:()=>({lane,s:12})},spawnVehicle(kind,spec){
    assert.equal(kind,'car');assert.equal(spec.model,'estate');return vehicle;
  }};
  const result=run(ride);
  assert.equal(result.status,'done');assert.equal(result.paid,undefined);
  assert.equal(walker.driving.taxi,n.id);
  assert.equal(walker.driving.until,ctx.time.worldSeconds+120+220/9);
  assert.equal(walker.hidden,true);assert.equal(walker.position.x,220);
  assert.equal(busy.driving,undefined);assert.equal(child.driving,undefined);
  assert.equal(ledger.balance(walker.id),1000);assert.equal(ledger.balance(p.id),0);
  assert.equal(board.U.aff(walker.id,n.id),1);assert.ok(memories.some(([id])=>id===walker.id));
  assert.equal(board.serialize().rows[0].lastRun.to,'library');
  assert.ok(vehicle.moment.includes(p.title));assert.equal(vehicle.dest,'end');
  tickMotor(board);assert.equal(vehicle.dest,'end');
  ctx.time.worldSeconds+=600;
  tickMotor(board);assert.equal(vehicle.moment,null);assert.equal(vehicle.dest,null);
}

{
  const {ctx,n,options,run,list}=setup('car');
  const [ride,coast]=options();
  walk(list[1],400);list[1].driving={until:40000};
  assert.match(run(ride).text,/Nobody needed/);
  assert.deepEqual(list[1].driving,{until:40000});
  assert.equal(run(ride).status,'failed');
  ctx.time.day++;ctx.time.worldSeconds+=86400;
  assert.equal(run(coast).status,'failed');
  n.at='promenade';n.needs={stress:.04};
  ctx.world.weather='storm';
  assert.equal(run(coast).status,'failed');
  ctx.world.weather='clear';
  const before=n.life.happy;
  assert.equal(run(coast).status,'done');
  assert.ok(n.life.happy>before);assert.equal(n.needs.stress,0);
}

{
  const {ctx,board,options,run}=setup('van');
  const lane={id:'test',to:'end',vehicles:[],sample:()=>({x:1,z:1})};
  const vehicle={activations:1};
  ctx.life={dispatch:{laneFor:()=>({lane,s:12})},spawnVehicle(kind,spec){
    assert.equal(kind,'van');assert.equal(spec.model,'van');return vehicle;
  }};
  const result=run(options()[0]);
  assert.equal(result.status,'done');
  assert.equal(result.paid,2.15);
  vehicle.activations++;
  ctx.time.worldSeconds+=600;
  tickMotor(board);assert.equal(vehicle.dest,'end');
}

{
  const {ctx,p,n,ledger,options,run,supply,list}=setup('van');
  const item=supply.item('cornershop','bread'),order=options().find(o=>o.id==='cornershop-bread');
  assert.ok(order);
  assert.ok(options().length<=5);
  assert.equal(run({id:'cornershop-fuel'}).status,'failed');
  assert.equal(run(order,list[1]).status,'failed');
  ctx.econ.isOpen=id=>id!=='cornershop';
  assert.equal(run(order).status,'failed');
  ctx.econ.isOpen=()=>true;
  item.stock=item.cap;
  assert.equal(run(order).status,'failed');
  item.stock=0;
  assert.equal(ledger.balance(p.id),0);assert.equal(p.lastRun,undefined);
  p.upgrade={day:1};p.ties=[{id:n.id,skill:2}];
  const result=run({...order,qty:1000,price:1000});
  assert.equal(result.status,'done');assert.equal(item.stock,16);
  assert.equal(result.paid,11.44);assert.equal(ledger.balance(p.id),11.44);
  assert.equal(ledger.balance('cornershop'),488.56);assert.equal(ledger.audit().drift,0);
  assert.equal(p.lastRun.to,'cornershop');
}

{
  const {ledger,supply,options,run,p}=setup('van');
  const order=options().find(o=>o.id==='cornershop-bread');
  const item=supply.item('cornershop','bread');
  item.stock=0;
  ledger.pay('cornershop','outside',449,'other costs');
  assert.equal(run(order).status,'failed');
  assert.equal(item.stock,0);assert.equal(ledger.balance(p.id),0);
  assert.equal(ledger.audit().drift,0);
}
// Two different restorers and three investors. Only a complete half-hour
// earns the van a receipt. The car leaves members' accounts unchanged.
for(const type of ['car','van']){
  const {board,run,work,list,ctx,ledger,time}=village();
  const d=motorAssets[type];
  for(const n of list)Object.assign(n,{at:d.site,inside:type==='van'});
  assert.equal(run(0,{kind:'launch',lot:'lot-'+type,title:'Sea air',amount:120}).status,'done');
  const p=board.rows[0];
  assert.equal(run(1,{kind:'back',project:p.id,amount:120}).status,'done');
  assert.equal(run(2,{kind:'back',project:p.id,amount:d.price+d.tasks.length*9-240}).status,'done');
  for(let i=0;i<d.tasks.length;i++)work(p,i%2,i+2);
  assert.equal(p.stage,'ready');
  const step={kind:'operate',project:p.id,choice:type==='car'?'lift':'cornershop-bread'};
  const plan={link:'drive',source:'local'};
  const balance=()=>p.shares.reduce((sum,s)=>sum+ledger.bal(s.id),0);
  const before=balance();
  for(let i=0;i<=3;i++){
    time(8,10+i/6);
    assert.equal(balance(),before);
    assert.equal(shift(board,p,list[0],step,plan).status,i===3?'done':'wait');
  }
  assert.equal(p.lastRun.day,ctx.time.day);
  assert.equal(p.sales,type==='van'?1:0);
  assert.equal(p.uses||0,type==='car'?1:0);
  assert.equal(balance()-before,type==='van'?215:0);
  assert.equal(ledger.balance(p.id),0);assert.equal(ledger.audit().drift,0);
}
console.log('Joint motor projects passed');
