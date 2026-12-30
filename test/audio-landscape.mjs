import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import { TimeSystem } from '../src/core/time.js';
import { makeWeather } from '../src/world/weather.js';
import { createLandscape } from '../src/ui/audio/landscape.js';

const tree = { x: 6, z: 3 }, gull = { x: 10, z: -2 };
const ctx = {
  bus, time: new TimeSystem(), rng: { fork: () => () => 0.5 },
  world: { W: { trees: [tree], water: [{ kind: 'ellipse', x: 1, z: 2 }, { kind: 'disc', x: 12, z: 5 }] } },
  layout: { SEA_Z: 150 }, life: { birds: { gulls: [gull, { x: 1, z: 1, carried: true }] } },
};
const weather = makeWeather(ctx);
ctx.world.weatherState = weather.st;
const collect = createLandscape(ctx);
function hear(x = 0, z = 0, room = null) {
  const sounds = {}, keys = new Set();
  collect({ x, z, room }, (key, clip, sx, sz, opts) => {
    assert(!keys.has(key) && !sounds[clip]);
    keys.add(key);
    assert(opts.level > 0 && opts.level <= 1);
    assert.equal(opts.room, null);
    assert(Math.hypot(x - sx, z - sz) < opts.radius);
    sounds[clip] = { x: sx, z: sz, ...opts };
  }, 0.13);
  return sounds;
}

const morning = hear();
assert.equal(morning.birds.x, tree.x);
assert.equal(morning.gulls.x, gull.x);
assert.equal(morning.water.x, 12);
assert(!morning.surf && !morning.crickets && !morning.rain);
gull.x = 23;
assert.equal(hear().gulls.x, 23);
const coast = hear(54, 135);
assert.equal(coast.surf.z, 150);
assert.equal(coast.surf.x, 54);
assert(!coast.gulls && !coast.water && !coast.birds);
assert(hear(6, 3).wind.level > hear(0, -60).wind.level);
ctx.time.worldSeconds = 12 * 3600;
assert(hear().birds.level < morning.birds.level);
ctx.time.worldSeconds = 22 * 3600;
assert(hear().crickets && !hear().birds && !hear().gulls);
ctx.time.worldSeconds += 12 * 86400;
assert(!hear().crickets);

ctx.time.worldSeconds = 8 * 3600;
weather.setWeather('storm', 1);
assert(!hear().rain);
weather.update(0.05);
const shower = hear(0, 0, 'house');
assert(shower.rain.wide && shower.birds.level < morning.birds.level);
weather.update(1);
const storm = hear();
assert(storm.rain.level > shower.rain.level);
assert(!storm.birds && !storm.gulls && !storm.thunder);
weather.update(7);
assert(hear().thunder.once);
assert(!hear().thunder);
weather.update(13);
collect.reset();
assert(!hear().thunder);
console.log('PASS landscape audio');
