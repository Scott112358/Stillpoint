import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as L from '../src/core/layout.js';
import { makeU } from '../src/town/util.js';
import { Gatherings } from '../src/town/gatherings.js';
import { Society } from '../src/town/society.js';
import { init as initTown } from '../src/town/index.js';
import { makeRng } from '../src/core/rng.js';
import { Attend } from '../src/town/attend.js';
import { Supply } from '../src/econ/supply.js';
import { Services } from '../src/lives/services.js';
import { ambitionsApi } from '../src/lives/ambitions-api.js';

function village() {
  const list = ['A', 'B', 'C', 'D', 'E'].map(id => ({ id, name: id, first: id, age: 28, role: 'townsfolk', home: 'home' + id,
    plan: [], rel: new Map(), kin: { partner: null, parents: [] }, needs: { social: 0.2 }, life: { hobbies: ['fishing'] }, position: { x: 0, z: 0 } }));
  const events = [], mem = [], signs = new Map(), time = { day: 1, hour: 9, worldSeconds: 32400 };
  const bus = new EventEmitter(), world = { weather: 'clear' };
  const ctx = { bus, layout: L, time, world, npcs: { list, get: id => list.find(n => n.id === id) },
    diary: { add: e => events.push(e) }, minds: { add: (id, e) => mem.push([id, e]) } };
  const T = ctx.town = { U: makeU(ctx), R: () => 0.1, props: {
    add(k, type, opt, at) { signs.set(k, { type, at }); return true; },
    free: (x, z) => ({ x, z }), front: id => L.placePos(id), remove: k => signs.delete(k),
    removePrefix(prefix) { for (const k of signs.keys()) if (k.startsWith(prefix)) signs.delete(k); },
  } };
  T.attend = new Attend(T);
  const g = T.gatherings = new Gatherings(T), s = T.society = new Society(T);
  function at(day, h) {
    if (day !== time.day) for (const n of list) { n.plan = []; n.at = null; }
    time.day = day; time.hour = h; time.worldSeconds = T.U.at(day, h);
    g.tick(); s.tick();
  }
  function arrive(id, place) {
    const n = ctx.npcs.get(id);
    n.at = place; n.position = { ...L.placePos(place) };
  }
  function reload() {
    const copy = JSON.parse(JSON.stringify({ g: g.serialize(), s: s.serialize() }));
    for (const n of list) n.plan = [];
    s.load(); g.load(); g.load(copy.g); s.load(copy.s);
  }
  return { g, s, ctx, T, list, events, mem, signs, at, arrive, reload };
}

test('rain moves the outing, only guests who read the message get the new venue', async () => {
  const { at, ctx, g, list: [a, b, c], reload, arrive, s } = village();
  g.meet(a, b); at(1, 9.5); g.meet(b, c);
  ctx.phones = { text: async (_, to) => ({ read: to === b.id }) };
  ctx.world.weather = 'rain'; at(1, 10.6); await Promise.resolve();
  assert.equal(g.plan.place, 'pub'); assert.match(g.fact(b.id), /darts/);
  assert.match(g.fact(c.id), /fishing/); assert.doesNotMatch(g.fact(c.id), /darts/);
  at(1, 11.6); reload(); at(1, 11.7);
  assert.equal(a.plan[0].place, 'pub'); assert.equal(c.plan[0].place, 'pier');
  arrive('A', 'pub'); arrive('B', 'pub'); arrive('C', 'pier'); at(1, 12); at(1, 14);
  assert.deepEqual(g.last.guests.filter(x => x.arrived).map(g => g.id), ['A', 'B']);
  assert.ok(g.last.guests[2].missedAt); assert.equal(s.summary().clubs.length, 0);
});

test('host falls ill and cancels, an unread message does not magically reach the guest', async () => {
  const { at, g, list: [a, b], ctx, s } = village();
  g.meet(a, b);
  a.life.today = { sick: true };
  ctx.phones = { text: async () => ({ read: false }) };
  at(1, 10.6); await Promise.resolve();
  assert.ok(g.plan.cancelled); assert.match(g.fact('A'), /Called off/); assert.doesNotMatch(g.fact('B'), /Called off/);
  at(1, 11.6); assert.equal(a.plan.length, 0); assert.equal(b.plan[0].place, 'pier');
  at(1, 14); assert.equal(s.summary().clubs.length, 0);
});

test('real encounters produce a club, repeated shared sessions create one visible improvement', () => {
  const { at, g, list: [a, b], arrive, s, signs, reload, T } = village();
  g.meet(a, b); at(1, 11.5);
  arrive('A', 'pier'); arrive('B', 'pier'); at(1, 12); at(1, 14);
  assert.deepEqual(s.summary().clubs[0].members, ['A', 'B']);
  for (const d of [8, 15, 22]) {
    at(d, 8); at(d, 18.1);
    assert.equal(a.plan[0].act, 'town:outing');
    arrive('A', 'pier'); at(d, 18.5); at(d, 18.8);
    assert.equal(s.summary().clubs[0].meetings, (d - 8) / 7);
    arrive('B', 'pier'); at(d, 19); at(d, 19.2); at(d, 19.5); at(d, 21);
  }
  assert.equal(s.summary().clubs[0].meetings, 3); assert.equal(T.U.aff('A', 'B'), 12);
  assert.equal(s.summary().improvements.length, 1);
  reload(); assert.equal(signs.get('soc:work:pier').type, 'lights');
  assert.equal(T.U.aff('A', 'B'), 12); assert.equal(s.summary().history.filter(h => h.kind === 'meeting').length, 3);
  assert.ok(s.person('B').clubs.includes('Pier Anglers'));
});

test('work, illness and player plans prevent sessions. A no-show cannot get married', () => {
  const { at, s, list: [a, b], arrive, ctx, T } = village();
  T.U.bond('A', 'B', 35); s.meetings.court('A', 'B');
  at(4, 6); b.plan.push({ kind: 'work', s: 7, e: 22 }); at(4, 8);
  assert.equal(s.summary().sessions.length, 0);
  a.life.today = { sick: true }; at(5, 8); assert.equal(s.summary().sessions.length, 0);
  a.life.today = {}; ctx.phones = { plans: { openFor: id => id === 'A' ? [{}] : [] } };
  at(6, 8); assert.equal(s.summary().sessions.length, 0);
  ctx.phones = null;
  for (const d of [7, 11, 18]) {
    at(d, 8); at(d, 18); arrive('A', d === 18 ? 'square' : 'park');
    if (d !== 18) arrive('B', 'park');
    at(d, 18.5); at(d, 18.8); at(d, 21);
  }
  assert.equal(s.person('B').stage, 'engaged'); assert.equal(b.kin.partner, null);
});

test('after dates and a real ceremony both partners and their bonds survive a reload', () => {
  const { s, at, arrive, T, list: [a, b], reload, ctx, signs } = village();
  T.U.bond('A', 'B', 32);
  a.kin.parents = ['C']; b.kin.parents = ['C'];
  s.meetings.court('A', 'B'); assert.equal(s.summary().couples.length, 0);
  b.kin.parents = [];
  a.life.sweetheart = 'B'; b.life.sweetheart = 'A';
  ctx.bus.emit('lives:couple', { a: 'A', b: 'B' });
  for (const d of [4, 8, 15]) {
    at(d, 8); at(d, 18);
    if (d === 15) assert.equal(signs.get('soc:pair1').type, 'bunting');
    for (const n of [a, b]) arrive(n.id, d === 15 ? 'square' : 'park');
    at(d, 18.5); at(d, 18.7); at(d, 21);
  }
  reload();
  assert.equal(s.person('A').stage, 'married'); assert.equal(a.kin.partner, 'B');
  assert.equal(b.kin.partner, 'A'); assert.equal(a.rel.get('B').kind, 'partner');
  assert.equal(s.summary().history.filter(h => h.kind === 'wedding').length, 1);
  ctx.bus.emit('game:start', {}); assert.equal(a.kin.partner, null); assert.equal(s.summary().couples.length, 0);
});

test('financial distress closes real service and stock APIs briefly, protected essentials stay available', () => {
  const { s, at, ctx, signs, reload } = village();
  ctx.econ = { shops: { cafe: {}, supermarket: {} } };
  const supply = new Supply({ ctx });
  const services = new Services({ ctx, econ: () => ctx.econ });
  const trouble = placeId => ctx.bus.emit('econ:struggling', { placeId, how: 'none' });
  at(2, 10); trouble('cafe'); trouble('supermarket'); reload();
  assert.equal(s.isClosed('supermarket'), false);
  assert.equal(services.hoursOpen('cafe', 10, 1), false);
  assert.equal(supply.isOpen('cafe', 10, 1), false);
  assert.ok(signs.has('soc:shop:cafe'));
  at(4, 10); assert.equal(services.hoursOpen('cafe', 10, 3), true);
  assert.equal(supply.isOpen('cafe', 10, 3), true); assert.equal(signs.size, 0);
  assert.equal(s.summary().history[0].kind, 'reopening');
});

test('nightly reflection respects pause, updates ambition once, remembers circles and rivals', () => {
  const { s, at, T, list, ctx, reload } = village();
  const ambition = { id: 'fit', title: 'run a race', today: { done: true } };
  const by = new Map([['A', { id: 'fit', will: 0.5 }]]);
  ctx.lives = { ambitions: { of: id => id === 'A' ? ambition : null, reflect: ambitionsApi({ by }).reflect } };
  T.U.bond('A', 'B', 40); T.U.bond('A', 'C', -20);
  ctx.time.paused = true; at(1, 22); assert.equal(s.person('A').reflection, '');
  ctx.time.paused = false; at(1, 22.1); at(1, 23);
  assert.equal(by.get('A').will, 0.535); assert.equal(list[0].relationshipWithPlayer, undefined);
  reload(); assert.equal(s.person('A').goal, 'run a race');
  assert.deepEqual(s.person('A').circle, ['B']); assert.deepEqual(s.person('A').rivals, ['C']);
  assert.ok(s.interest(list[0], 'B') > s.interest(list[0], 'C'));
});

test('at most two optional reviews, late decisions from another save are ignored', async () => {
  const { ctx, s, at, reload } = village();
  ctx.life = { jev: { available: true } };
  const callbacks = [];
  ctx.lives = { ambitions: { of: () => ({ id: 'fit', title: 'run a race', stuck: 'rain' }) } };
  ctx.npcs.choose = () => new Promise(res => callbacks.push(res));
  at(1, 22); at(1, 22.5); assert.equal(callbacks.length, 2);
  reload(); callbacks.forEach(res => res({ src: 'jev', key: 'project' })); await Promise.resolve();
  at(1, 23); assert.ok(ctx.npcs.list.every(n => s.person(n.id).focus === 'company'));
});

test('interrupted updates do not count. An actual conversation corrects the guest’s plan', () => {
  const { list: [a, b, c], at, g, ctx } = village();
  g.meet(a, b); ctx.world.weather = 'rain'; at(1, 10.5);
  const offer = g.offer(a, b);
  assert.match(offer[1], /Change of plan/); assert.match(g.fact(b.id), /fishing/);
  assert.equal(g.offer(a, c), undefined);
  assert.ok(g.spoken(a, b, offer[2])); assert.match(g.fact('B'), /darts/);
  assert.equal(g.fact('C'), ''); assert.equal(g.plan.guests.length, 2);
});

test('warm conversations on distinct days can lead to dating. The same couple cannot double-book', () => {
  const { list: [a, , c], ctx, T, at, s, g } = village();
  T.U.bond('A', 'C', 40);
  for (const d of [1, 2, 3]) {
    at(d, 10);
    for (let i = 0; i < 5; i++) ctx.bus.emit('npc:chat', { a, b: c, lines: ['Hello', 'Hi'] });
    assert.equal(s.summary().couples.length, 0);
  }
  at(4, 8); assert.equal(s.person('A').stage, 'dating'); assert.equal(s.person('C').partner, 'A');
  at(7, 8); const m = s.summary().sessions[0];
  assert.equal(g.free('A', m.start - 0.5, m.start + 0.25), false);
  assert.equal(g.free('B', m.start - 0.5, m.start + 0.25), true);
});

test('real town wiring preserves legacy UI snapshots and avoids duplicating full village saves', async () => {
  const { ctx } = village();
  ctx.bus = new EventEmitter(); ctx.ui = { serializeUi: () => ({ name: 'player' }) }; ctx.rng = makeRng(11); ctx.debug = {};
  ctx.town = await initTown(ctx);
  const [a, b] = ctx.npcs.list;
  ctx.town.gatherings.meet(a, b);
  assert.match(ctx.town.promptFacts('B'), /fishing/);
  assert.doesNotMatch(ctx.town.promptFacts('D'), /fishing/);
  const ui = JSON.parse(JSON.stringify(ctx.ui.serializeUi()));
  assert.ok(ui.town.society); assert.deepEqual(ctx.ui.serializeUi({ separateTown: true }), { name: 'player' });
  ctx.bus.emit('game:start', { continued: false });
  assert.equal(ctx.town.gatherings.plan, null);
  ctx.bus.emit('game:loaded', { data: { ui } });
  assert.equal(ctx.town.gatherings.plan.host, 'A');
  ctx.bus.emit('lives:hired', { npc: 'B', placeId: 'pub' });
  assert.equal(ctx.town.society.summary().history[0].kind, 'job');
});
