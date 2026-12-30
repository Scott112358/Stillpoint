import { motor, revs, reversing } from './motors.js';

const empty = [];
const near = (p, x, z, r) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r;

// Follow one central animal per group in pixel/countryside.js. These sprites
// have no independent simulation objects. The test compares their draw calls.
const stock = [
  ['sheep', 5, -238.5, 4.2, 36, 0.31],
  ['cow', 14, -233, 17, 41, 0.33],
  ['hens', 18, -236, 38, 28, 0.29],
];

export function createMotion(ctx) {
  const excited = new WeakSet();
  let barkDelay = 0;
  return (listener, emit, dt) => {
    const life = ctx.life, traffic = life?.traffic, car = ctx.player?.driving;
    // A borrowed vehicle keeps parked=true. Only the driving reference
    // identifies the running engine. Observer still hears it from outside.
    const driving=car && !car.broken && !ctx.observer?.active;
    if (car && !car.broken) {
      const {clip,pitch,tone}=motor(car);
      const rate=ctx.audio?.engineRate??revs(car.speed,reversing(car));
      emit('player-engine',clip,car.x,car.z,{
        room:null,level:driving ? .61+.36*(rate-.76):.27,radius:32,
        rate:pitch*rate,tone,driver:!!driving,
      });
    }

    for (const v of traffic?.vehicles ?? empty) {
      if (v === car || v.driven || v.active === false || v.parked || v.broken) continue;
      const speed = Math.abs(v.speed||0), bus = v.isBus || v.model === 'bus';
      const radius = bus ? 47 : 32;
      if ((!v.active && speed<=.25) || !near(listener, v.x, v.z, radius)) continue;
      const load = Math.min(1, speed / 14);
      const {clip,pitch,tone}=motor(v,bus?'bus':v.model);
      const rate=clip==='car'||bus ? .81+.32*load:revs(speed,reversing(v));
      emit('road-' + v.id,clip,v.x,v.z,{
        room:null,level:((bus ? .24:.12)+.2*load)*(driving ? .58:1),radius,rate:pitch*rate,tone,
      });
    }

    // Dispatch can silence a unit while its emergency flag is still set.
    for (const v of traffic?.sirens ?? empty) {
      if (v.active === false || v.broken || v.parked || !near(listener, v.x, v.z, 99)) continue;
      emit('siren-' + v.id, 'siren', v.x, v.z, { room: null, level: 0.44, radius: 99 });
    }

    const train = life?.train;
    if (train?.group?.visible && train.speed > 0.25 && near(listener, train.x, train.z, 88)) {
      const load = Math.min(1, train.speed / 24);
      emit('rail', 'train', train.x, train.z, {
        room: null, level: 0.24 + 0.32 * load, radius: 88, rate: 0.72 + 0.36 * load,
      });
    }

    const rural = ctx.town?.rural;
    for (const v of rural?.vehicles?.() ?? empty) {
      const tractor = v.kind === 'tractor', radius = tractor ? 55 : 34;
      if (v===car || v.driven || !v.moving || v.broken || !near(listener, v.x, v.z, radius)) continue;
      const {clip,pitch,tone}=motor(v,v.kind);
      emit('fleet-' + v.id,clip,v.x,v.z,{
        room:null,level:(tractor ? .45:.3)*(driving ? .58:1),radius,rate:pitch*(tractor?1:.92),tone,
      });
    }
    if (rural && near(listener, -236, 19, 64)) {
      const sim = ctx.pixel?.uniforms?.uSimTime?.value ?? 0;
      for (const [clip, index, a, b, radius, level] of stock) {
        const hen = clip === 'hens', t = sim * (hen ? 0.93 : 0.35) + index * 17;
        const x = a + Math.sin(t) * (hen ? 1.5 : 1.8);
        const z = b + Math.sin(t * 0.62) * (hen ? 1.1 : 1.7);
        if (near(listener, x, z, radius)) emit('stock-' + clip, clip, x, z, { room: null, level, radius });
      }
    }

    // One bark on becoming excited, even if a run lasts several seconds.
    barkDelay = Math.max(0, barkDelay - dt);
    for (const dog of life?.pets?.dogs ?? empty) {
      if (dog.hidden || dog.carried || !(dog.petT > 0 || (dog.moving && dog.speed > 2.2))) {
        excited.delete(dog);
        continue;
      }
      if (excited.has(dog)) continue;
      excited.add(dog);
      if (barkDelay || !near(listener, dog.x, dog.z, 29)) continue;
      emit('bark-' + dog.id, 'dog', dog.x, dog.z, { room: null, level: 0.35, radius: 29, once: true });
      barkDelay = 6;
    }
  };
}
