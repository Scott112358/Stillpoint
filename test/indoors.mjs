// Run with node test/indoors.mjs
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { buildActs, Rhythm } from '../src/lives/rhythm.js';
import { indoorActivity, indoorTimings } from '../src/lives/indoors.js';

const house = layout.RESIDENCES[0].id;
const ctx = { time: { worldSeconds: 0 }, layout, npcs: { list: [] } };
const at = hour => { ctx.time.worldSeconds = hour * 3600; };
const people = ctx.npcs.list;
const S = {
  ctx, now: () => ctx.time.worldSeconds, hour: () => ctx.time.worldSeconds / 3600, day: () => 1,
  hash: () => 1, wd: () => 0, worksToday: () => true, rngFor: () => makeRng(444),
  byId: new Map(), homes: new Map([[house, people]]), clock: () => String(S.hour()), emit() {},
  home: { cookFor: () => people[0], homeDinner: () => true, hasGarden: () => false, tidy: () => 0.7 },
};
const rhythm = new Rhythm(S);
const person = id => {
  const n = {
    id, first: id, age: 38, jobKey: 'teacher', inside: true, at: house, hidden: true, home: house,
    needs: { stress: 0.6, energy: 0.8, social: 0.3 },
    life: { today: {}, hobbies: [], reader: 1, wash: 'shower-am', timeline: [] },
    plan: [
      { kind: 'sleep', s: 0, e: 7, place: house },
      { kind: 'home', s: 7, e: 8.25, act: 'morning', place: house },
      { kind: 'work', s: 8.25, e: 16, place: 'school' },
      { kind: 'home', s: 16, e: 17.9, place: house },
      { kind: 'home', s: 17.9, e: 19.1, act: 'dinner', place: house },
      { kind: 'home', s: 19.1, e: 22, act: 'bedtime', place: house },
      { kind: 'sleep', s: 22, e: 24, place: house },
    ],
  };
  people.push(n); S.byId.set(id, n);
  return n;
};
const ana = person('Ana'), ben = person('Ben');
for (const n of people) n.life.acts = buildActs(S, n);
function expect(n, hour, kind, activity) {
  at(hour);
  const detail = indoorActivity(ctx, n);
  assert.equal(detail.kind, kind, JSON.stringify(detail));
  assert.equal(detail.activity, activity, JSON.stringify(detail));
  assert.equal(rhythm.activity(n).activity, detail.label);
  assert.ok(detail.start <= hour && detail.end > hour);
}
expect(ana, 6.5, 'bed', 'sleep');
expect(ana, 7.1, 'toilet', 'toilet');
expect(ben, 7.1, 'chair', 'rest');
expect(ana, 7.22, 'wash', 'shower');
ana.inside = false;
expect(ben, 7.22, 'wash', 'shower');
assert.equal(indoorActivity(ctx, ana), null);
assert.equal(rhythm.activity(ana).activity, 'heading home');
ana.inside = true;
expect(ana, 18.1, 'cook', 'cooking');
expect(ben, 18.1, 'table', 'chores');
expect(ana, 18.6, 'table', 'eating');
assert.equal(indoorActivity(ctx, ana).label, 'having dinner with Ben');
ben.doorScene = { role: 'host' };
assert.equal(indoorActivity(ctx, ben), null);
assert.equal(indoorActivity(ctx, ana).label, 'having dinner');
ben.doorScene = null;
expect(ben, 19, 'sink', 'washingUp');
assert.ok(ben.life.acts.some(a => a.chore && a.s < 19 && a.e > 19));
expect(ana, 22.1, 'bed', 'reading');
rhythm.step(ana);
const before = structuredClone(ana);
for (let i = 0; i < 20; i++) indoorActivity(ctx, ana);
assert.deepEqual(ana, before);
at(22.2); rhythm.step(ana);
assert.ok(ana.needs.stress < before.needs.stress);
expect(ana, 23.1, 'bed', 'sleep');
ana.life.acts = indoorTimings(S, ana, [{ s: 16, e: 17, act: 'relaxing' }]);
expect(ana, 16.2, 'desk', 'working');
assert.ok(!rhythm.activity(ana).onShift);
rhythm.step(ana); at(16.3); rhythm.step(ana);
assert.ok(ana.needs.energy < before.needs.energy);

ana.plan = [{ s: 0, e: 24, place: house, kind: 'home', act: 'hosting', guests: ['Ben'], meal: 'tea' }];
ben.home = layout.FLATS[0].id;
ben.plan = [{ s: 0, e: 24, place: house, kind: 'visit', act: 'guest', host: 'Ana', meal: 'tea' }];
ana.life.acts = [{ s: 0, e: 24, act: 'having Ben round for a cup of tea' }];
ben.life.acts = [{ s: 0, e: 24, act: 'round at Ana’s for a cup of tea' }];
ben.inside = false; ben.at = null;
assert.equal(indoorActivity(ctx, ana).activity, 'relaxing');
assert.equal(indoorActivity(ctx, ben), null);
ben.inside = true; ben.at = house;
expect(ana, 16.4, 'table', 'socialising');
expect(ben, 16.4, 'table', 'socialising');
rhythm.step(ana); at(16.5); rhythm.step(ana);
assert.ok(ana.needs.social > before.needs.social);
ben.onBus = true;
assert.equal(indoorActivity(ctx, ben), null);
S.ff = true;
assert.equal(rhythm.activity(ben).activity, 'having tea with Ana');
console.log('Indoor routines passed');
