// node test/routines.mjs
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { Routine } from '../src/npc/routine.js';
import { Walker } from '../src/npc/walker.js';
import { BusRides } from '../src/npc/bus.js';
import { Social } from '../src/npc/social.js';
import { Traffic } from '../src/life/traffic.js';
import { chooseGesture } from '../src/npc/needs.js';
import { announceArrival, circuit, morningWalks, rainBreak, setCompanion, watchShopping } from '../src/npc/everyday.js';

function system() {
  const events = new Map();
  const bus = { on(k, cb) { events.set(k, cb); }, emit(k, data) { events.get(k)?.(data); } };
  const ctx = { bus, layout, world: { weather: 'clear' }, rng: makeRng(913), time: { day: 1, hour: 9, worldSeconds: 32400 } };
  const home = layout.RESIDENCES[0].id;
  const list = ['a', 'b'].map((id, i) => ({
    id, first: id, age: 70, home, position: { x: -60 + i, z: 127 }, nav: {}, yaw: 0, walkSpeed: 1 + i * 0.45,
    look: {}, rig: { setProp() {} }, traits: [], persona: {}, needs: { social: 0.5 }, memory: [], rel: new Map(),
    chatCool: 0, greetCool: 0, say() {}, remember(text) { this.memory.push(text); },
    plan: [{ s: 0, e: 7, kind: 'sleep', place: home }, { s: 7, e: 8, kind: 'home', place: home, act: 'morning' },
      { s: 8, e: 10, kind: 'leisure', place: 'park' }, { s: 10, e: 24, kind: 'work', place: 'pub' }],
  }));
  const sys = { ctx, list, byId: new Map(list.map(n => [n.id, n])), walker: new Walker(ctx), rnd: () => 0.1,
    infoFor: () => ({ hour: 9, weather: 'clear' }), distToPlayer: () => 50, thinkDt: 0.6 };
  sys.routine = new Routine(sys);
  return sys;
}

// The same resident and weather can support a casual stop outside or a
// booked indoor task. Test the door choice without granting attendance.
for (const act of [undefined, 'research', 'inquiry', 'vocational training', 'errand/3']) {
  const sys = system(), n = sys.list[0], R = sys.routine;
  n.at = 'library';
  n.goal = {place:'library', enter:true, block:{kind:'leisure',act}};
  R.rng = () => 0;
  R.claimFront = n => (n.frontSpot={x:1,z:2});
  R.claimSpot = () => ({x:3,z:4});
  sys.walker.go = () => {};
  R.arrive(n);
  assert.equal(n.goal.kind, act ? 'spot' : 'front');
  assert.equal(n.inside, !!act);
}

// A new visit can split an afternoon at home. Only a genuine early
// departure for the return leg should suppress the outward journey.
for(const returning of [false,true]){
  const sys=system(),n=sys.list[0],R=sys.routine;
  const home={kind:'home',place:n.home,s:8,e:19};
  const visit={kind:'visit',place:sys.ctx.layout.RESIDENCES[1].id,s:9,e:10,act:'bringing groceries'};
  const back={...home,s:10};
  n.plan=[{...home,e:9},visit,back];
  n.at=n.home;n.goalBlock=returning?{...back}:home;
  n.life={foodDrop:{home:visit.place}};
  let chosen;
  R.setGoal=(n,b)=>{chosen=b;};
  R.think(n);
  assert.equal(chosen,returning?undefined:visit);
}

{
  const s = system(), [a, b] = s.list;
  a.kin = { partner: b.id }; b.kin = { partner: a.id }; a.dogOwner = true;
  morningWalks(s);
  for (const n of s.list) {
    const block = n.plan.find(p => p.circuit);
    assert.equal(block.act, 'walking the dog');
    assert.equal(n.plan.at(-1).s, 10);
    assert.ok(n.plan.every((p, i) => i === 0 || n.plan[i - 1].e === p.s));
    n.goal = { kind: 'roam', block };
    s.routine.nextRoam(n);
  }
  assert.deepEqual(a.nav.dest, b.nav.dest);
  assert.deepEqual(a.goal.route, circuit(layout, a.home));
  for (const home of [...layout.RESIDENCES, ...layout.FLATS]) assert.ok(circuit(layout, home.id).length >= 2, home.id);
  for (const n of s.list) {
    setCompanion(s, n);
    s.walker.go(n, -50, 127, { direct: true });
  }
  for (const n of s.list) s.walker.step(n, 0.1, 0);
  assert.equal(a.speed, 1); assert.equal(b.speed, 1);
  b.position.x += 2;
  s.walker.step(b, 0.1, 0); assert.ok(b.speed < a.speed);
  a.override = { type: 'stand' };
  s.walker.step(b, 0.1, 0); assert.equal(b.speed, b.walkSpeed);
}
{
  const s = system(), [a, b] = s.list, social = new Social(s);
  for (const n of s.list) {
    n.goal = { kind: 'place', place: n.id };
    s.walker.go(n, -50, 127, { direct: true }); n.speed = 1;
  }
  social.bond(a, b, 45, 'friend');
  b.position.x = -55;
  social.scan(s.list, 1);
  assert.equal(a.gestureTemp.g, 'wave'); assert.ok(!a.chatWith);
  b.position.x = -58;
  social.scan(s.list, 1);
  assert.equal(a.chatWith, b); assert.equal(a.nav.dest, null);
  assert.ok(a.chat.lines.length >= 2);
  const chats = [];
  s.ctx.bus.on('npc:chat', e => chats.push(e));
  social.endChat(a);
  assert.equal(chats.length, 0);
  assert.deepEqual(a.nav.dest, { x: -50, z: 127 }); assert.equal(a.chatWith, null);
  s.say = () => {};
  social.startChat(a, b);
  social.updateChats(6); social.updateChats(6);
  social.endChat(a);
  assert.equal(chats[0].lines.length, 2);
}
{
  const s = system(), box = { minX: -1.45, maxX: 1.45, minZ: -1.45, maxZ: 1.45 };
  s.ctx.glass = { box }; s.ctx.world.nearColliders = () => [box];
  const fix = s.walker.fix;
  const route = fix.refine(-6, 0, [{ x: 0, z: 0 }, { x: 6, z: 0 }]);
  assert.ok(route.length > 1);
  assert.ok(route.every(p => Math.abs(p.x) > 1.45 || Math.abs(p.z) > 1.45));
  assert.equal(route.at(-1).x, 6);
}
{
  const s = system(), [n] = s.list;
  s.ctx.world.weather = 'rain';
  n.goalBlock = { kind: 'browse' }; n.goal = { kind: 'roam', block: n.goalBlock };
  s.walker.go(n, -20, 127);
  assert.ok(rainBreak(s.routine, n));
  const spot = n.frontSpot;
  assert.equal(spot.taken, n);
  n.position = { ...n.nav.dest }; s.routine.settleAtSpot(n);
  rainBreak(s.routine, n); assert.ok(n.sheltering);
  s.ctx.world.weather = 'clear'; rainBreak(s.routine, n);
  assert.equal(spot.taken, null); assert.ok(!n.sheltering);
  assert.deepEqual(n.nav.dest, { x: -20, z: 127 });
}
{
  const s = system(), [a, b] = s.list, R = s.routine;
  s.ctx.world.interiors = { pub: { spots: [1, 2, 8].map(x => ({ x, z: 1, kind: 'seat', table: true })) } };
  const usual = R.claimSpot(a, 'pub', 'seat').i;
  R.releaseSpot(a); s.rnd = () => 0.99;
  assert.equal(R.claimSpot(a, 'pub', 'seat').i, usual);
  R.releaseSpot(a); s.ctx.player = { sitting: { x: 1, z: 1 } };
  assert.equal(R.claimSpot(a, 'pub', 'seat').i, 1); assert.equal(a.pubSeat, usual);
  s.ctx.world.benches = [{ x: 5, z: 1 }, { x: 25, z: 1 }];
  const c = { x: 5, z: 1 }, seat = R.claimBench(a, c);
  s.rnd = () => 0;
  assert.ok(Math.abs(R.claimBench(b, c).x - seat.x) < 0.7);
}
{
  const s = system(), [a] = s.list;
  watchShopping(s); a.at = 'cornershop'; a.goalBlock = { kind: 'shop' };
  const sale = { buyer: a.id, placeId: a.at, qty: 1 };
  s.ctx.bus.emit('econ:sale', { ...sale, qty: 0 });
  chooseGesture(s, a); assert.ok(!a.carryingBag);
  s.ctx.bus.emit('econ:sale', sale);
  s.ctx.time.worldSeconds += 7200;
  chooseGesture(s, a); assert.ok(a.carryingBag);
  a.inside = true; a.at = a.home;
  chooseGesture(s, a); assert.ok(!a.shopping && !a.carryingBag);
  const b = s.list[1]; b.at = 'cornershop'; b.goalBlock = { kind: 'shop' };
  s.ctx.bus.on('npc:arrived', () => s.ctx.bus.emit('econ:sale', sale));
  announceArrival(s, b, 'cornershop');
  assert.ok(b.shopping && !a.shopping && !s.currentVisitor);
}
{
  const s = system(), [early, late] = s.list, rides = new BusRides(s);
  const from = layout.BUS_STOPS[0], bus = { dwellT: 7 }, final = { x: 30, z: -40 };
  for (const n of s.list) {
    n.position = { x: from.x + 4, z: from.z };
    n.goal = { kind: 'bus', from, final, place: 'pub', block: { kind: 'pub' } };
    s.walker.go(n, from.x, from.z);
  }
  s.ctx.bus.emit('life:busArrived', { stopId: from.id, bus });
  rides.arrive(early); assert.ok(early.onBus);
  s.ctx.bus.emit('life:busDeparted', { stopId: from.id, bus });
  assert.equal(late.goal.kind, 'place'); assert.deepEqual(late.nav.dest, final);
  assert.equal(late.memory.length, 1); assert.ok(!late.onBus);
  assert.equal(early.memory.length, 0);
}
{
  const drive = lateral => {
    const traffic = Object.assign(Object.create(Traffic.prototype), {
      hzN: 1, hzPeds: 1, hz: [8, lateral], _ovUpdate: () => Infinity, _yieldStep: () => Infinity,
      _junctionUnblock() {}, _nearMiss() {}, _advance() {},
      _pointAhead(v, d, point) { point.x = d; point.z = 0; },
    });
    const car = { speed: 10, vScale: 1, path: { kind: 'lane', len: 90, limit: 13, vehicles: [] },
      s: 0, half: 2, A: 2, accel: 0 };
    traffic._step(car, 0.1); return car.speed;
  };
  assert.ok(drive(2.4) < 10 && drive(5) > 10);
}
console.log('Everyday routines passed');
