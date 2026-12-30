import assert from 'node:assert/strict';
import { createMotion } from '../src/ui/audio/motion.js';
import { westLane } from '../src/pixel/countryside.js';

const car = { x: 1, z: 2, speed: 7, id: 'cab' };
const bus = { ...car, id: 'bus', model: 'bus' };
const unit = { ...car, id: 'unit', emergency: true, speed: 0 };
const traffic = {
  vehicles: [car, bus, unit, { ...car, active: false }, { ...car, broken: true },
    { ...car, parked: true }, { ...car, x: 100 }],
  sirens: [unit], parked: [{ ...car }],
};
const train = { x: 20, z: 30, speed: 14, group: { visible: true } };
const fleet = [{ ...car, kind: 'tractor', moving: true }, { ...bus, kind: 'van', moving: true }];
const dog = { id: 'pup', x: 3, z: 4, moving: true, speed: 3 };
const ctx = {
  life: { traffic, train, pets: { dogs: [dog] } }, player: {},
  town: { rural: { vehicles: () => fleet } },
  pixel: { uniforms: { uSimTime: { value: 0 } } },
};
const scan = createMotion(ctx);
function sample(x = 0, z = 0, dt = 0.13) {
  const sounds = {};
  scan({ x, z, room: null }, (key, clip, x, z, options) => {
    assert(!sounds[key], key);
    assert(options.level > 0 && options.level <= 1 && options.radius > 0);
    sounds[key] = { clip, x, z, ...options };
  }, dt);
  return sounds;
}
const first = sample();
assert.deepEqual(Object.values(first).map(o => o.clip).sort(),
  ['bus', 'car', 'diesel', 'dog', 'siren', 'tractor', 'train']);
assert(first['bark-pup'].once);
assert(!sample(0, 0, 9)['bark-pup']);
dog.moving = false;
sample();
dog.petT = 3;
assert(sample()['bark-pup']);
assert(!sample()['bark-pup']);

traffic.sirens.length = 0;
bus.speed = 0;
train.group.visible = false;
fleet[0].moving = false;
fleet[1].broken = true;
car.x = 8;
car.speed = 14;
const next = sample();
assert.deepEqual(Object.keys(next), ['road-cab']);
assert.equal(next['road-cab'].x, 8);
assert(next['road-cab'].rate > first['road-cab'].rate);
train.group.visible = true;
train.speed = 0;
ctx.player.driving = car;
car.speed = -5;
assert.deepEqual(Object.keys(sample()), ['player-engine']);
ctx.player.driving = null;
car.speed = 0;
assert.deepEqual(sample(), {});

// Verify that each animal sound follows a rendered sprite as the clock advances.
const sprites = [];
const draw = westLane(ctx, {
  asset: key => key,
  draw: (key, frame, x, y, z) => sprites.push({ key, x, z }),
});
for (const sim of [0, 17, 128.2]) {
  ctx.pixel.uniforms.uSimTime.value = sim;
  sprites.length = 0;
  draw(sim, -236, 20, 40, 40);
  const animals = Object.values(sample(-236, 20));
  assert.deepEqual(animals.map(o => o.clip).sort(), ['cow', 'hens', 'sheep']);
  for (const { clip, x, z } of animals) {
    assert(sprites.some(s => s.key.startsWith('west:' + (clip === 'hens' ? 'hen' : clip))
      && Math.hypot(s.x - x, s.z - z) < 1e-6), clip);
  }
}
console.log('PASS moving traffic, dispatch, player car, rail, farm fleet, dog cues and West Lane sprites');
