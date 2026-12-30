import assert from 'node:assert/strict';
import { init } from '../src/wellbeing/index.js';
import * as layout from '../src/core/layout.js';
import { createInventory, createNeeds } from '../src/player/needs.js';
import { EventEmitter } from 'node:events';
import { Food } from '../src/lives/food.js';
const bus = new EventEmitter();
const player = { position: { x: 0, z: 0 }, teleport(x,z) { this.position = { x,z }; }, lockControls() {}, unlockControls() {} };
const npc = { id: 'a', age: 33, first: 'Rob', life: { health: 1, today: {} }, needs: { hunger: 0.4, stress: 0.1 },
  position: { x: 1, z: 1 }, relationshipWithPlayer: 0, say() { this.noticed = true; } };
const nurse = { id: 'b', first: 'Jo', jobKey: 'nurse' }, doctor = { id: 'c', first: 'Li', jobKey: 'doctor' };
const time = { worldSeconds: 0, livedSeconds: 0, paused: false, hour: 12 };
const ctx = {
  layout, bus, player, time, npcs: { list: [npc], get: id => id === npc.id && npc },
  lives: {
    staff: () => [nurse, doctor], service: () => ({ quality: 1, waitMinutes: 25 }),
    mortality(n,dead) { n.life.dead = dead; n.life.health = dead ? 0 : 0.58; },
    crisis(n) { n.life.hospital = {}; }, divert() {},
  },
  ui: { showChoice: () => 'care' },
};
const W = ctx.wellbeing = init(ctx);
{
  const food = new Food({ctx,econ:()=>({consume:()=>true})});
  const diner = {id:'diner',age:42,needs:{hunger:0.01},life:{health:1}};
  const start = W.status(diner).nutrition;
  food.meal(diner,'lunch','home',0.2);
  assert.equal(W.status(diner).nutrition, start+20);
  assert.equal(diner.needs.hunger,0);
  W.npcTick(diner,.1);
  assert.equal(W.status(diner).nutrition,start+20);
}
const needs = createNeeds(ctx, player);
player.stats = needs.stats; player.inventory = createInventory(ctx, player);
const advance = seconds => { time.livedSeconds += seconds; if (!time.paused) time.worldSeconds += seconds; W.update(); };
{
  const stats={...player.stats}, before=W.status(player);
  ctx.observer={rate:50};
  for(let i=0;i<100;i++){needs.tick(3600,false);advance(3600);}
  ctx.observer.rate=1;
  advance(0);
  assert.deepEqual(player.stats,stats);
  assert.deepEqual(W.status(player),before);
  delete ctx.observer;
}
time.paused = true; advance(3600);
assert.ok(W.status(player).water < 82); assert.equal(W.status(npc).water, 82);
time.paused = false;
player.inventory.add('water'); player.inventory.use('water'); assert.equal(W.status(player).water, 100);
for (let i = 0; i < 65; i++) {
  advance(3600);
  if (i % 8 === 0) bus.emit('player:eat', { item: { id: 'water' } });
  if (i % 6 === 0) bus.emit('player:eat', { item: { id: 'bread', food: 30 } });
}
assert.ok(W.status(player).smelly && npc.noticed);
bus.emit('activity:shower', {}); assert.equal(W.status(player).cleanliness, 100);
const before = W.status(player).weight;
for (let k = 0; k < 4; k++) bus.emit('player:eat', { item: { id: 'pie', food: 55 } });
assert.ok(W.status(player).weight > before);
const snapshot = W.serialize();
W.injure(player, 1); assert.ok(W.status(player).dead);
advance(125); assert.equal(W.status(player).health, 58);
W.load(snapshot); assert.equal(W.status(player).deaths, 0);
W.injure(npc, 0.65, 'injury');
W.npcTick(npc, 0.1); assert.equal(W.status(npc).care, 'Awaiting triage');
advance(301); W.npcTick(npc, 0.1); assert.equal(W.status(npc).care, 'Waiting for surgery');
advance(1201); W.npcTick(npc, 0.1); assert.equal(W.status(npc).care, 'In surgery');
advance(3601); W.npcTick(npc, 0.1); assert.equal(W.status(npc).care, 'Recovering on the ward');
assert.equal(npc.life.hospital.surgeon, doctor.id);
W.injure(npc, 1); assert.ok(npc.life.dead);
advance(12 * 3600); assert.ok(!npc.life.dead && W.status(npc).deaths === 1);
W.injure(player, 0.1); player.inventory.add({ id: 'plasters' }); player.inventory.use('plasters');
assert.ok(!player.inventory.has('plasters'));
await W.clinic(); assert.equal(W.status(player).care, 'Waiting for triage');
advance(1200); assert.equal(W.status(player).care, 'Being examined');
advance(601); advance(301); advance(181);
assert.equal(W.status(player).care, '');
player.position = { x: 0, z: 0 };
const job = { id: 'unit1', service: 'ambulance', at: { x: 0, z: 0 }, v: { model: 'ambulance' } };
ctx.phones = { dispatch: () => ({ jobs: [job] }) };
player.enterVehicle = (v, opts) => (player.riding = opts.ambulance && { kind: 'ambulance', vehicle: v });
player.teleport = (x,z) => { player.position = { x,z }; player.riding = null; bus.emit('player:exitVehicle', {}); };
W.injure(player, 0.61, 'Collision');
assert.equal(W.status(player).care, 'Awaiting ambulance');
bus.emit('phones:dispatch', { ...job, stage: 'onscene' });
assert.equal(player.riding.vehicle, job.v);
assert.equal(job.patient, 'player');
assert.equal(W.status(player).care, 'In the ambulance');
bus.emit('phones:dispatch', { ...job, stage: 'handover' });
assert.equal(player.riding, null);
assert.equal(W.status(player).care, 'Waiting for triage');
assert.deepEqual(player.position, layout.place('hospital').entrance);
console.log('Wellbeing tests passed');
