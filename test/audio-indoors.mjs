import assert from 'node:assert/strict';
import { createIndoors } from '../src/ui/audio/indoors.js';

const origin = { x: 0, z: 0 };
let reload;
const ctx = {
  bus: { on(event, fn) { if (event === 'game:loaded') reload = fn; } },
  time: { worldSeconds: 100 }, rooms: { position: n => n.view },
  npcs: { list: [] }, player: { position: origin },
  world: { doorOf: () => origin, playerIndoors: null },
};
const scan = createIndoors(ctx);
function read() {
  ctx.time.worldSeconds += 2.6;
  const out = [];
  scan({ ...origin, room: ctx.world.playerIndoors }, (key, clip, x, z, opts) => {
    assert.ok(Number.isFinite(x + z) && opts.radius > 0 && opts.level > 0 && opts.level <= 1);
    out.push({ key, clip, x, z, ...opts });
  }, 0.13);
  return out;
}
const clips = () => read().map(v => v.clip);
const n = { id: 'a', inside: true, at: 'flat', hidden: true, position: origin,
  view: { activity: 'walk', x: 3, z: -4 } };
ctx.npcs.list.push(n);
assert.deepEqual(clips(), ['steps']);
n.view.activity = 'rest';
assert.deepEqual(clips(), []);
n.view.activity = 'shower';
const [shower] = read();
assert.deepEqual([shower.clip, shower.x, shower.z, shower.room], ['shower', 3, -4, 'flat']);
assert.equal(read()[0].key, shower.key);
n.view.activity = 'cooking';
assert.deepEqual(clips(), ['cooking']);
n.view.label = 'plating up the takeaway';
assert.deepEqual(clips(), ['dishes']);
n.view.activity = 'washingUp';
assert.deepEqual(clips(), ['dishes']);
n.view.activity = 'sleep';
assert.deepEqual(clips(), []);
n.view = null;
n.inside = false;
assert.equal(read()[0].once, true);
assert.deepEqual(clips(), []);
ctx.time.worldSeconds += 3600;
n.inside = true;
assert.deepEqual(clips(), []);
scan.reset();
n.inside = false;
assert.deepEqual(clips(), []);
ctx.world.playerIndoors = 'home';
assert.deepEqual(clips(), ['door']);
ctx.time.paused = true;
ctx.world.playerIndoors = null;
assert.deepEqual(clips(), []);
ctx.time.paused = false;
assert.deepEqual(clips(), []);
ctx.world.playerIndoors = 'pub';
reload();
assert.deepEqual(clips(), []);
ctx.player.position = { x: 60, z: 0 };
assert.deepEqual(clips(), []);
ctx.player.position = origin;
ctx.world.playerIndoors = null;
assert.deepEqual(clips(), []);

const p = { x: 1, z: 2 };
ctx.activities = { state: {}, spots: { home: { showerHead: p, hob: p, basin: p, sink: p, kettle: p } } };
for (const [action, clip] of Object.entries({ shower: 'shower', cook: 'cooking', wash: 'water', washup: 'dishes', tea: 'kettle' })) {
  ctx.activities.current = action;
  const [source] = read();
  assert.deepEqual([source.clip, source.room, source.x, source.z], [clip, 'home', 1, 2]);
}
ctx.activities.state = { kettle: 'hot', kettleAt: ctx.time.worldSeconds };
assert.deepEqual(clips(), []);
ctx.activities.current = null;
ctx.activities.state.kettle = 'waiting';
assert.deepEqual(clips(), ['kettle']);
ctx.activities = null;

const list = ctx.npcs.list = Array.from({ length: 4 }, (_, i) => ({
  id: String(i), at: 'pub', inside: true, settled: true, position: { x: i, z: 0 },
}));
const [crowd] = read();
assert.deepEqual([crowd.clip, crowd.room, crowd.x], ['crowd', 'pub', 1.5]);
list[3].hidden = true;
assert.deepEqual(clips(), []);
list[3].hidden = false;
list[3].position.x = 80;
assert.deepEqual(clips(), []);
const worker = list[0];
worker.at = 'office';
worker.spot = { tag: 'office' };
worker.goalBlock = { kind: 'work', place: 'office' };
assert.deepEqual(clips(), ['typing']);
worker.settled = false;
worker.speed = 1;
assert.deepEqual(clips(), ['steps']);
worker.speed = 0;
assert.deepEqual(clips(), []);
Object.assign(worker, { at: 'chippy', jobKey: 'fryer', settled: true, spot: { kind: 'counter' } });
worker.goalBlock.place = 'chippy';
assert.deepEqual(clips(), ['cooking']);
worker.life = { dead: true };
assert.deepEqual(clips(), []);
console.log('Indoor sound collector tests passed');
