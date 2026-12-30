import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TimeSystem } from '../src/core/time.js';
import * as layout from '../src/core/layout.js';
import { bus } from '../src/core/events.js';
import { BrainService } from '../src/core/brain.js';
import { createSettings } from '../src/player/settings.js';
import { init as wellbeing } from '../src/wellbeing/index.js';
import { init as pursuits } from '../src/pursuits/index.js';
import { absence, catchUp } from '../src/ui/away-simulation.js';
import { createSave } from '../src/ui/save.js';
import { browserSlots } from '../src/ui/browser-slots.js';

const stamp = '2026-12-22T10:00:00.000Z';
const after = minutes => Date.parse(stamp) + minutes * 60000;
function game() {
  const time = new TimeSystem({ startHour: 23.75 });
  const save = { awayHours: 24, savedAt: stamp, time: time.serialize() };
  const brain = new BrainService();
  brain.provider = 'sample';
  const calls = [], modals = new Set();
  const ctx = {
    time, bus, brain, layout, settings: { get: () => 24 },
    player: { position: { x: 0, z: 0 }, stats: {} },
    ui: { pushModal: m => modals.add(m), popModal: m => modals.delete(m) },
    npcs: { list: [], resync: () => calls.push('sync') },
    life: { attachDogTo: () => ({}) }, world: {},
    lives: { runSchedules: run => run(seconds => calls.push(seconds)) },
    generations: { update: () => calls.push('family') },
    econ: { update: () => calls.push('economy') },
    town: { update: () => calls.push('town') },
    minds: { update: () => calls.push('minds') },
    phones: { update: () => calls.push('phones') },
  };
  return { ctx, save, calls, modals };
}

test('disabled by default, needs consent at both ends, honours the smaller cap', () => {
  const { save } = game();
  assert.equal(createSettings().get('awayHours'), 0);
  for (const n of [0, undefined, -1, 99999, '6']) {
    assert.equal(absence(save, n, after(300)), null);
    assert.equal(absence({ ...save, awayHours: n }, 24, after(300)), null);
  }
  for (const savedAt of [undefined, null, 'bad', '1', new Date(after(500)).toISOString()]) {
    assert.equal(absence({ ...save, savedAt }, 24, after(300)), null);
  }
  assert.equal(absence(save, 6, after(0.99)), null);
  assert.deepEqual(absence(save, 6, after(400)), { minutes: 360, capped: true });
  assert.deepEqual(absence({ ...save, awayHours: 6 }, 24, after(400)), { minutes: 360, capped: true });
  assert.deepEqual(absence(save, 24, after(1e6)), { minutes: 1440, capped: true });
});

test('crosses midnight with real clock events, local decisions, bounded news and no player or dog debt', async () => {
  const { ctx, save, calls, modals } = game();
  ctx.wellbeing = wellbeing(ctx);
  ctx.pursuits = pursuits(ctx);
  ctx.pursuits.load({ dog: { index: 0, food: 65, water: 55, exercise: 70, bond: 55 } });
  const dog = ctx.pursuits.serialize().dog, before = ctx.wellbeing.status();
  const pending = [];
  let days = 0;
  const off = bus.on('time:day', () => days++);
  ctx.town.update = dt => {
    assert.equal(ctx.catchingUp, true);
    assert.equal(ctx.brain.online, false);
    assert.ok(modals.has('catchUp'));
    calls.push(dt);
    pending.push(ctx.brain.ask({ tier: 'chat' }), ctx.brain.decide({ state: {}, questions: {} }));
    bus.emit('agency:record', { type: 'step', name: 'Rob', text: 'Not finished' });
    bus.emit('agency:record', { type: 'group', name: 'Jo', text: 'Started a choir' });
    bus.emit('diary:changed', { what: 'add', item: { w: 2, text: 'Shop closed' } });
  };
  try {
    const report = catchUp(ctx, save, after(23.9), () => 0);
    assert.equal(report.minutes, 23);
    assert.deepEqual(report.news, ['Jo · Started a choir', 'Shop closed']);
    assert.equal(ctx.time.worldSeconds, save.time.worldSeconds + 23 * 60);
    assert.equal(ctx.time.driftSeconds, 0);
    assert.equal(days, 1);
    assert.deepEqual(calls, ['sync', 600, 'family', 'economy', 30, 'minds', 'phones',
      600, 'family', 'economy', 30, 'minds', 'phones', 180, 'family', 'economy', 9, 'minds', 'phones', 'sync']);
    assert.deepEqual(await Promise.all(pending), Array(6).fill(null));
    assert.equal(ctx.brain.stats.requests, 0);
    assert.equal(ctx.brain.online, true);
    assert.equal(ctx.time.worldDt, 0);
    assert.equal(modals.size, 0);
    ctx.wellbeing.update(); ctx.pursuits.update(0);
    assert.deepEqual(ctx.wellbeing.status(), before);
    assert.deepEqual(ctx.pursuits.serialize().dog, dog);
    ctx.time.update(180); ctx.wellbeing.update(); ctx.pursuits.update(180);
    assert.ok(ctx.wellbeing.status().water < before.water);
    assert.ok(ctx.pursuits.serialize().dog.water < dog.water);
  } finally { off(); }
});

test('paused saves, live holds and re-entry never consume time', () => {
  const { ctx, save, calls } = game();
  const run = () => catchUp(ctx, save, after(60), () => 0);
  save.time.paused = true;
  assert.equal(run(), null);
  save.time.paused = false;
  ctx.time.holdBy('away');
  assert.equal(run(), null);
  ctx.time.holdBy('away', false);
  assert.deepEqual(calls, []);
  assert.equal(run().minutes, 60);
  const end = ctx.time.worldSeconds;
  assert.equal(run(), null);
  ctx.time.load(save.time);
  assert.equal(run().minutes, 60);
  assert.equal(ctx.time.worldSeconds, end);
});

test('device budget ends on a complete step and cleanup also runs on failure', () => {
  const { ctx, save, modals } = game();
  let clock = 0;
  const report = catchUp(ctx, save, after(400), () => clock += 1201);
  assert.equal(report.minutes, 10);
  assert.match(report.reason, /early/);
  ctx.time.load(save.time);
  ctx.brain.fastForward = true;
  ctx.econ.update = () => { throw Error('failed step'); };
  assert.throws(() => catchUp(ctx, save, after(45)), /failed step/);
  assert.equal(ctx.catchingUp, false);
  assert.equal(ctx.brain.fastForward, true);
  assert.equal(modals.size, 0);
  assert.equal(ctx.time.simDt, 0);
  for (const key of ['diary:changed', 'agency:record']) assert.equal(bus.h.get(key).size, 0);
});

test('loading rebuilds plans offline and leaves both original slots alone until the next save', async t => {
  const { ctx } = game(), { ui, time, brain } = ctx;
  const slots = new Map(), notes = [];
  // Keep the real persistence layers out of the test, including the local fallback.
  for (const [key, value] of Object.entries({
    location: { protocol: 'file:' }, localStorage: { getItem: () => null, removeItem() {} },
    document: { createElement: () => ({}), querySelector: () => null },
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  t.mock.method(globalThis, 'setInterval', () => 0);
  t.mock.method(globalThis, 'setTimeout', () => 0);
  t.mock.method(browserSlots, 'list', async () => Array.from(slots.values(), s => s.meta));
  t.mock.method(browserSlots, 'write', async (key, meta, json) => slots.set(key, { meta, json }));
  t.mock.method(browserSlots, 'read', async key => slots.get(key).json);
  ctx.qp = (_, fallback) => fallback;
  ctx.ready = ui.gameStarted = true;
  ui.toast = () => {};
  ui.addNote = text => notes.push(text);
  const online = [];
  ctx.lives.load = () => online.push(brain.online);
  ctx.lives.serialize = () => ({ v: 1 });
  createSave(ctx, ui, { appendChild() {} });
  assert.ok(await ui.save('1'));
  const slot = slots.get('1'), saved = JSON.parse(slot.json);
  assert.equal(saved.awayHours, 24);
  saved.savedAt = new Date(Date.now() - 120 * 60000).toISOString();
  slot.json = JSON.stringify(saved);
  const baseline = structuredClone(slots);
  const closeMenu = bus.on('game:loaded', () => time.holdBy('panel:saves', false));
  t.after(closeMenu);
  time.holdBy('panel:saves');
  assert.ok(await ui.loadGame('1'));
  assert.equal(ui.pendingReturn.minutes, 120);
  assert.equal(notes.length, 1);
  assert.equal(time.worldSeconds, saved.time.worldSeconds + 7200);
  assert.equal(brain.online, true);
  assert.equal(await ui.autosave('timer'), false);
  assert.deepEqual(slots, baseline);
  ctx.settings.get = () => 0;
  assert.ok(await ui.loadGame('1'));
  assert.equal(ui.pendingReturn, null);
  assert.equal(time.worldSeconds, saved.time.worldSeconds);
  assert.deepEqual(online, [false, true]);
  assert.equal(await ui.autosave('timer'), false);
  assert.deepEqual(slots, baseline);
});
