import assert from 'node:assert/strict';
import test from 'node:test';
import { village } from './joint-fixture.mjs';
import { InteractRegistry } from '../src/core/interact.js';
import { country } from '../src/core/countryside.js';
import { parcels } from '../src/core/woodland.js';
import { Rural } from '../src/rural/index.js';
import { playerShift } from '../src/rural/counter.js';
import { checkHerd, livestock } from '../src/rural/husbandry.js';
import { put } from '../src/rural/production.js';
import { orders } from '../src/rural/orders.js';
import { waiting } from '../src/rural/consignments.js';

function villageYard(){
  const v=village(),{ctx,board}=v;
  ctx.interact=new InteractRegistry();
  ctx.player={position:{x:0,y:0,z:0},stats:{money:0},addMoney(value){this.stats.money+=value;}};
  ctx.town.agency={joint:board,of:()=>null};
  ctx.town.land=new Map([['wood_1',{stage:'open',use:'dairy'}]]);
  ctx.npcs.workCab=()=>{};
  const R=ctx.town.rural=new Rural(ctx);
  R.begin();
  async function act(key,value){
    const b=R.yard.get(key),p=ctx.player.position;
    Object.assign(p,{x:b.x,z:b.z+b.hl+.5});
    ctx.player.forward={x:0,z:-1};
    const result=ctx.interact.nearest(ctx,p,ctx.player.forward);
    assert.equal(result.item.id,'rural_yard',key);
    let shown;
    ctx.ui={showChoice:async panel=>{
      shown=panel;
      assert.ok(panel.options.some(o=>o.value===value),JSON.stringify(panel));
      return value;
    }};
    await result.actions[0].run();
    assert.ok(shown);
  }
  return {...v,R,act};
}

test('West Lane solids track grazing, working farms, the full fleet and rotated vehicles across loads',()=>{
  const {R,ctx}=villageYard(),y=R.yard;
  const animal=y.get('meadow0');
  ctx.pixel={uniforms:{uSimTime:{value:3}}};
  assert.notEqual(animal.x,y.get('meadow0').x);
  for(const id of ['meadow0','meadow12','meadow16','wood_1_0','park0','park1','tractor','implement','van1','van2','van3','van4']){
    const b=y.get(id),p={x:b.x,z:b.z};
    assert.ok(y.blocked(p.x,p.z,.35),id);
    y.collide(p,.35);y.separate(p,.35,()=>false);
    assert.ok(!y.blocked(p.x,p.z,.35),id);
  }
  for(const gate of [...Object.values(country),...parcels.map(p=>p.gate),{x:-206,z:30},{x:-235,z:-73.7}]){
    const p={...gate};
    y.collide(p,.35);y.separate(p,.35,()=>false);
    assert.ok(Math.hypot(gate.x-p.x,gate.z-p.z)<2.9&&!y.blocked(p.x,p.z,.35),gate.name);
  }
  const data=R.serialize();
  data.transport.vans[0].pose={x:-220,z:0,yaw:Math.PI/2};
  R.load(data);
  assert.ok(y.blocked(-222,0));
  assert.ok(!y.blocked(-220,2));
});

test('A real sheep prompt spends a ration, restores welfare and pays once, leaving the ledger balanced',async()=>{
  const {R,time,ledger,act}=villageYard();
  checkHerd(R,'pasture','pasture');
  R.s.production.herds.pasture.health=37;
  put(R,'pasture','wheat',1,'farm');
  const before=R.stock('pasture','wheat'),balance=R.balance('pasture'),grand=ledger.audit().grand;
  await act('meadow0','shift/pasture_feed');
  time(1,10.5);playerShift(R);playerShift(R);
  assert.equal(livestock(R,'pasture').welfare,77);
  assert.equal(R.stock('pasture','wheat'),before-1);
  assert.equal(R.balance('pasture'),balance-4);
  assert.equal(ledger.balance('player'),4);
  assert.equal(ledger.audit().grand,grand);
});

test('Barn requests leave crew in control. Field work cancels on walking away and completed harvest goes to real van orders',async()=>{
  const {R,ctx,act,time}=villageYard();
  await act('tractor','tractor/farm/harvest');
  assert.equal(R.s.transport.fieldRequest.op,'harvest');
  assert.equal(R.s.transport.tractor.mode,'parked');
  await act('park0','shift/harvest');
  ctx.player.position.x+=5;
  playerShift(R);
  assert.equal(R.phase('farm'),3);
  await act('park0','shift/harvest');
  time(1,10.5);playerShift(R);
  assert.equal(R.phase('farm'),0);
  assert.ok(R.stock('farm','wheat')>=16);
  orders(R);
  const load=R.s.loads.find(waiting);
  assert.ok(load);
  await act('van1','priority/'+load.id);
  assert.ok(load.priorityUntil>R.U.now());
  assert.ok(waiting(load));
});
