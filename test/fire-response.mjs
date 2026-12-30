import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { FireFx } from '../src/life/firefx.js';
import { Hazards } from '../src/npc/hazard.js';
import { Services } from '../src/lives/services.js';
import { CLOSED, blockAt, patchPlan } from '../src/npc/schedule.js';

const bakery = { id: 'bakery', x: 0, z: 0, w: 14, d: 12, entrance: { x: 0, z: 7 } };
const ctx = { bus: new EventEmitter(), rng: { fork: () => () => 0.5 },
  layout: { place: id => id === 'bakery' ? bakery : null },
  time: { hour: 10, worldSeconds: 36000, weekday: 'Mon', day: 1, timeScale: 20 } };
const fx = new FireFx(ctx);
let calls = 0;
ctx.life = { dispatch: { fx, request: () => calls++ } };
const shift = () => [{ s: 0, e: 24, place: 'bakery', kind: 'work' }];
const worker = { id: 'ollie', jobKey: 'bakeshop', workPlace: 'bakery', home: 'house', age: 25,
  plan: shift(), inside: true, at: 'bakery', position: { x: 0, z: 0 }, talkingToPlayer: true,
  life: { today: {}, health: 1 } };
const timers = [];
const sys = { list: [worker], ctx, placeName: () => 'Rise Bakery', rnd: () => 0.5,
  routine: { doorOf: () => bakery.entrance, leave: n => { n.inside = false; n.at = null; } },
  walker: { fix: { clear: () => true } }, later: (_, fn) => timers.push(fn),
  interruptConversation: n => n.talkingToPlayer = false,
  setOverride(n, o) { this.routine.leave(n); n.override = o; } };
const hazard = new Hazards(sys);
const services = new Services({ ctx, list: sys.list, ff: true, hour: () => ctx.time.hour,
  replan: (n, s, e, kind, place, extra) => { n.plan = patchPlan(n.plan, s, e, kind, place, extra); },
  log() {}, remember() {}, emit() {}, rng: () => 0.5,
  wd: () => 0, now: () => ctx.time.worldSeconds, econ: () => null,
  blockNow: n => blockAt(n.plan, ctx.time.hour) });
services.index();
services.dirty = false;
assert.equal(services.service('bakery').open, true);
fx.start(0, 0, { placeId: 'bakery' });
assert.equal(worker.talkingToPlayer, false);
assert.equal(services.service('bakery').open, false);
assert.equal(ctx.staffing.desk('bakery').reason, 'fire');
assert.equal(ctx.staffing.ring('bakery').coming, null);
services.desk.coverPlace('bakery');
assert.equal(blockAt(worker.plan, 16).place, 'house');
while (timers.length) timers.shift()();
assert.equal(worker.override.hazard, true);
assert.ok(worker.override.z > bakery.entrance.z + 10);
assert.equal(worker.hazard.role, 'staff');
fx.update(10);
const live = JSON.parse(JSON.stringify(fx.serialize()));
fx.reset();
assert.equal(CLOSED.size, 0);
fx.restore(live);
assert.equal(calls, 1);
assert.equal(fx.fires[0].age, 10);
assert.equal(hazard.closed('bakery'), true);
fx.hose(fx.fires[0], bakery.entrance);
fx.update(31);
assert.equal(worker.workFire.outAt, ctx.time.worldSeconds);
assert.equal(fx.fires.length, 0);
const damage = JSON.parse(JSON.stringify(fx.serialize()));
fx.reset();
worker.plan = shift();
worker.at = 'bakery';
worker.inside = true;
fx.restore(damage);
assert.equal(worker.inside, false);
assert.equal(worker.workFire.at, 36000);
assert.equal(calls, 1);
assert.equal(fx.closures.get('bakery').fire.out, true);
assert.equal(ctx.staffing.desk('bakery').reason, 'fire');
ctx.time.hour = 14;
ctx.time.worldSeconds += 14399;
fx.update(1);
assert.ok(CLOSED.has('bakery'));
ctx.time.worldSeconds++;
fx.update(1);
assert.equal(hazard.closed('bakery'), false);
services.desk.coverPlace('bakery');
assert.equal(services.desk.stats.covers, 1);
ctx.time.hour += 0.05;
assert.equal(ctx.staffing.desk('bakery').state, 'staffed');
fx.reset();
fx.restore(damage);
assert.equal(CLOSED.size, 0);
assert.equal(worker.workFire, null);
console.log('Fire evacuation, staffing, save/load and reopening passed');
