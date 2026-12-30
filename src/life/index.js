// LIFE module: traffic, transport and animals for Merrowby. See NOTES-life.md for the contract details.
import * as THREE from 'three';
import { Signals } from './signals.js';
import { Traffic } from './traffic.js';
import { Birds } from './birds.js';
import { Pets } from './pets.js';
import { Train } from './rail.js';
import { Boats } from './boats.js';
import { registerInteractions } from './interactions.js';
import { Solid } from './solid.js';
import { setupTram } from './rail-ride.js';
import { setupBusRides } from './busride.js';
import { JevService } from './jev.js';
import { AnimalJev } from '../animals/jev.js';
import { EcologyJev } from '../animals/ecology-jev.js';
import { Raids } from '../animals/raids.js';
import { makeAnimals } from '../animals/index.js';
import { AnimalCare } from './animal-care.js';
import { RoadTrips } from './road-trips.js';
import { Dispatch } from './dispatch.js'; // PHONES (round 4): 999 dispatch, fire engine, fire fx
import { clearAmbulances, restoreAmbulances, saveAmbulances, clearPatrols, restorePatrols, savePatrols } from './ambulance-saves.js';

export async function init(ctx) {
  const root = new THREE.Group(); root.name = 'LIFE'; ctx.scene.add(root); // plain nodes only (vehicles, train, planes)
  const rnd = ctx.rng.fork(31);

  const jev = new JevService(ctx); // cheap typed decisions (TypeSafe Jev) shared with the npc module
  const traffic = new Traffic(ctx, root, null); traffic.jev = jev;
  const signals = new Signals(ctx, traffic.G, rnd); traffic.signals = signals;
  const warm = +ctx.qp('lifewarm', 25);
  for (let t = 0; t < warm; t += 0.1) { signals.update(0.1); traffic.update(0.1); }

  const boats = new Boats(ctx);
  let pets = null;
  const birds = new Birds(ctx, root, { fishingBoat: () => boats.fishingPos(), pets: () => pets });
  pets = new Pets(ctx, root, { parked: () => traffic.parked });
  const train = new Train(ctx, root);
  const solid = new Solid(traffic, train); traffic.solid = solid; solid.update(0, true);
  const dispatch = new Dispatch(ctx, traffic); // PHONES

  // stable, live lists for other modules
  const vehicles = []; const animals = [];
  const rebuild = () => { vehicles.length = 0; for (const v of traffic.vehicles) vehicles.push(v); vehicles.push(train.vehicle); };
  for (const a of birds.animals) animals.push(a); for (const a of pets.all) animals.push(a);

  // Ownership records stay with the household. Only the live lead changes hands.
  const walks = new Map();
  function returnDogs(all = false) {
    for (const [dog, walk] of walks) {
      if (!all && ctx.time.day === walk.day && ctx.time.hour < walk.until &&
        !dog.owner.life?.dead && !dog.owner.life?.hospital && !dog.owner.despawned) continue;
      dog.owner = walk.owner;
      walks.delete(dog);
    }
  }
  function restoreAnimals(saved) {
    ctx.animalJev.reset();
    ctx.ecologyJev.load(saved?.fieldLog);
    ctx.raids.load(saved?.raids);
    ctx.animalCare.load(saved?.care);
    ctx.animals.load(saved?.animals);
  }
  ctx.bus.on('game:loaded', ({ data } = {}) => {
    returnDogs(true);
    clearAmbulances(dispatch);
    clearPatrols(dispatch);
    train.load(data?.life?.train);
    life.bus.load(data?.life?.bus,data?.life?.busCredit);
    life.roadTrips.load(data?.life?.roads);
    restoreAnimals(data?.life);
    restoreAmbulances(dispatch,data?.life?.ambulances);
    restorePatrols(dispatch,data?.life?.police);
    rebuild(); solid.update(0,true);
    // Plans and staff are back. Reapply closures without replaying the story or witness memories.
    dispatch.fx.restore(data?.life?.fires);
  });
  ctx.bus.on('game:start', e => { returnDogs(true); if (!e?.continued) { train.load(null); life.roadTrips.load(); restoreAnimals(); } });

  const life = {
    root, traffic, solid, dispatch, birds, pets, train, boats, jev,
    serialize: () => ({ fires: dispatch.fx.serialize(), ambulances:saveAmbulances(dispatch), police:savePatrols(dispatch),
      train: train.serialize(), bus:life.bus.save(), busCredit:life.bus.credit, roads:life.roadTrips.save(),
      animals:ctx.animals.serialize(), care:ctx.animalCare.serialize(),
      raids:ctx.raids.serialize(), fieldLog:ctx.ecologyJev.serialize() }),
    signals: signals.list, signalCtl: signals, vehicles, parked: traffic.parked, animals,
    pedestrianCanCross: (id, axis) => signals.pedestrianCanCross(id, axis),
    vehicleAt(x, z, r = 2) {
      const v = traffic.vehicleAt(x, z, r); if (v) return v;
      const dx = x-train.x, dz = z-train.z, c = Math.cos(train.yaw), s = Math.sin(train.yaw);
      if (Math.abs(dx*c-dz*s) < r + train.vehicle.wid/2 && Math.abs(dx*s+dz*c) < r + train.vehicle.half) return train.vehicle;
      return null;
    },
    spawnVehicle(kind, o = {}) {
      if (kind === 'train') { train.arrive(o.dir ?? 1); return train.vehicle; }
      if (kind === 'plane') return null;
      const v = traffic.spawn(kind, o); rebuild(); return v;
    },
    spawnAnimal(kind, o = {}) {
      if (kind === 'cat' || kind === 'dog') {
        const sp = kind === 'cat' ? pets.catSp : pets.dogSp; if (sp.used >= sp.N) return null;
        const a = pets._newAnimal(kind, o.name || (kind === 'cat' ? 'Stray' : 'Mutt'), o.tint ?? (kind === 'cat' ? 0xb7b2aa : 0xd8a85c), o.size ?? 1, sp);
        a.x = o.x ?? ctx.player?.position?.x ?? 0; a.z = o.z ?? ctx.player?.position?.z ?? 0; a.y = pets._ground(a.x, a.z); a.home = { x: a.x, z: a.z }; a.stray = kind === 'dog'; (kind === 'cat' ? pets.cats : pets.dogs).push(a);
        animals.push(a); pets._write(a); return a;
      }
      const list = kind === 'pigeon' ? birds.pigeons : kind === 'duck' ? birds.ducks : birds.gulls; const b = list[0]; if (!b) return null;
      if (o.x != null) { b.x = o.x; b.z = o.z; if (o.y != null) b.y = o.y; }
      return b;
    },
    attachDogTo(npc, o) { const d = pets.attachDogTo(npc, o); if (d && !animals.includes(d)) animals.push(d); return d; },
    reserveDogs(count) {
      // Owned dogs, including the player's, must still fit after a slot change.
      pets.dogSp.N = Math.max(20, count + pets.dogs.filter(d => !d.owner || d.owner.role !== 'townsfolk').length + 4);
    },
    restoreDogs(roster) {
      returnDogs(true);
      // Drop only the previous village's leads. Keep strays and the player's companion.
      for (const dog of [...pets.leads]) {
        if (dog.owner?.role !== 'townsfolk') continue;
        dog.owner.__dog = null;
        dog.hidden = dog.pursuitInactive = true;
        for (const list of [animals, pets.all, pets.leads, pets.dogs]) {
          const i = list.indexOf(dog);
          if (i >= 0) list.splice(i, 1);
        }
        pets.dogSp.used--;
      }
      pets.leads.forEach((d,i) => { d.leadIdx = i; });
      const owners = roster.filter(s => s.dogOwner || s.dog);
      life.reserveDogs(owners.length);
      for (const s of owners) life.attachDogTo(ctx.npcs.get(s.id), s.dog);
    },
    walkDog(dog, walker, until) {
      if (!dog?.owner || walks.has(dog)) return;
      walks.set(dog, { owner: dog.owner, day: ctx.time.day, until });
      dog.owner = walker;
    },
    getBus: () => traffic.bus,
    // Push a circle out of every vehicle footprint (moving, parked, bus, player's car, tram throughout its run).
    // Returns a shared {x, z, nx, nz, v, depth} (copy it if you keep it) or null if nothing overlaps.
    // tx,tz (optional) = where the walker is heading: it then slides around the vehicle toward that side.
    blockers(x, z, r = 0.35, tx, tz) { if (solid.staticDirty) solid.rebuildStatic(); return solid.push(x, z, r, null, tx, tz); },
    // The nearest parked car the player may take (footprint within r), or null.
    driveable(x, z, r = 2.5) {
      let best = null, bd = r;
      for (const v of traffic.parked) {
        if (v.active === false || v.driven || v.home) continue;
        const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw);
        const d = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - v.wid / 2), Math.max(0, Math.abs(dx * s + dz * c) - v.half));
        if (d < bd) { bd = d; best = v; }
      }
      return best;
    },
    get playerCar() { return traffic.free.own; },
    renderCar: (v) => traffic.free.render(v),
    simMul: Math.max(1, +ctx.qp('lifespeed', 1) || 1),
    scriptBus(o) { const h = traffic.scriptBus(o); rebuild(); return h; },
    dispatchEmergency(kind = 'police') { const v = kind === 'ambulance' ? traffic.ambulance : traffic.police; traffic.startEmergency(v); return v; },
    get sirens() { return traffic.sirens; },
    update(dt, c) {
      const sdt = c.time.simDt;
      const sub = sdt > 0 ? Math.max(1, Math.round(life.simMul)) : 1; // debug: ?lifespeed=N runs traffic N times faster
      const pf = c.perf?.on ? c.perf : null; let t = pf ? performance.now() : 0; // perf: life.* sub-steps (core/perf.js)
      for (let k = 0; k < sub; k++) { signals.update(sdt * (1 + 0.3 * (1 - Math.exp(-(c.time.driftYears || 0) / 4)))); traffic.update(sdt); }
      if(sdt>0)life.bus.duty?.move();
      life.bus.residents?.move();
      life.roadTrips.update(sdt * sub);
      if (pf) t = pf.lap('life.traffic', t);
      solid.update(sdt * sub); dispatch.update(sdt * sub); if (pf) t = pf.lap('life.solid', t);
      birds.update(sdt, dt); if (pf) t = pf.lap('life.birds', t);
      if (walks.size) returnDogs();
      pets.update(sdt, dt); if (pf) t = pf.lap('life.pets', t);
      ctx.ecologyJev.tick();
      ctx.animalJev.begin(sdt);
      ctx.animals.update(sdt);
      ctx.animalJev.flush();
      ctx.animalCare.update(sdt);
      if(sdt>0)ctx.raids.update(sdt);
      if (pf) t = pf.lap('life.animals', t);
      train.update(sdt); boats.update(sdt); if (pf) pf.lap('life.trains+air+boats', t);
      if (traffic.listDirty) { rebuild(); traffic.listDirty = false; }
      if (!life._dogsDone && c.npcs?.list?.length > 4) autoDogs(c);
    },
  };
  ctx.life = life;
  life.roadTrips = new RoadTrips(ctx);
  ctx.animalJev = new AnimalJev(ctx);
  ctx.animalCare = new AnimalCare(ctx);
  ctx.ecologyJev = new EcologyJev(ctx);
  ctx.raids = new Raids(ctx);
  ctx.animals = makeAnimals(ctx);
  rebuild();

  // a few townsfolk walk dogs on leads unless the NPC module attaches its own
  const nAuto = +ctx.qp('dogs', 3);
  function autoDogs(c) {
    life._dogsDone = true; const r = ctx.rng.fork(404); let n = 0;
    const cand = c.npcs.list.filter((h) => !h.__dog && (h.age == null || (h.age >= 24 && h.age <= 75))); r.shuffle(cand);
    for (const h of cand) { if (n >= nAuto) break; if (life.attachDogTo(h)) n++; }
  }
  ctx.bus.on('time:play', () => { birds.releaseAll(); for (const a of pets.all) if (a.carried) pets.drop(a); });
  setupTram(ctx,train);
  life.bus = setupBusRides(ctx, life, traffic);
  registerInteractions(ctx, life);

  // test hooks (dormant unless called)
  ctx.debug.life = {
    step(sec) { for (let t = 0; t < sec; t += 0.05) { signals.update(0.05); traffic.update(0.05); birds.update(0.05, 0.05); pets.update(0.05, 0.05); train.update(0.05); boats.update(0.05); } rebuild(); },
    stepTraffic(sec) { for (let t = 0; t < sec; t += 0.05) { signals.update(0.05); traffic.update(0.05); } },
    // signals + traffic + solid for `sec` sim seconds; with laneId, also the closest any car over the centre
    // line of that lane got to oncoming traffic (bumper gap, metres)
    run(sec, laneId) {
      const ln = laneId && traffic.G.laneById.get(laneId); let ahead = Infinity, side = Infinity, atA = null, atS = null;
      for (let t = 0; t < sec; t += 0.05) {
        signals.update(0.05); traffic.update(0.05); solid.update(0.05);
        if (ln) for (const u of ln.vehicles) {
          if (u.isProxy || (u.lat || 0) < 1.2) continue; // only cars that are out towards the centre line
          for (const o of ln.opp.vehicles) {
            if (o.isProxy) continue; const q = ln.len - o.s, dl = q - u.s;
            if (dl - o.half - u.half > 0) { const g = dl - o.half - u.half; if (g < ahead) { ahead = g; atA = { id: u.id, lat: +u.lat.toFixed(2), oncoming: o.id, oncomingSpeed: +o.speed.toFixed(1), t: +traffic.T.toFixed(1) }; } }
            else if (dl + o.half + u.half > 0) { const c = (6 - (o.lat || 0)) - o.wid / 2 - (u.lat + u.wid / 2); if (c < side) { side = c; atS = { id: u.id, lat: +u.lat.toFixed(2), oncoming: o.id, t: +traffic.T.toFixed(1) }; } }
          }
        }
      }
      rebuild(); return { minGapAhead: Number.isFinite(ahead) ? +ahead.toFixed(1) : null, atA, minSideClearance: Number.isFinite(side) ? +side.toFixed(2) : null, atS };
    },
    audit(sec) {
      const stuck = new Map(), out = { overlaps: 0, overlapSamples: [], maxStuck: 0, stuckWho: null };
      for (let t = 0, n = 0; t < sec; t += 0.05, n++) {
        signals.update(0.05); traffic.update(0.05); solid.update(0.05); if (n % 10) continue;
        const vs = traffic.vehicles;
        for (let i = 0; i < vs.length; i++) {
          const a = vs[i]; if (!a.path) continue;
          const k = stuck.get(a.id) || 0;
          if (a.speed < 0.15 && a.dwellT <= 0 && a.reason !== 'ped' && !a.broken) { stuck.set(a.id, k + 0.5); if (k + 0.5 > out.maxStuck) { out.maxStuck = k + 0.5; out.stuckWho = { id: a.id, model: a.model, path: a.path.id, s: +a.s.toFixed(1), reason: a.reason, x: +a.x.toFixed(0), z: +a.z.toFixed(0) }; } } else stuck.set(a.id, 0);
          for (let j = i + 1; j < vs.length; j++) { const b = vs[j]; if (!b.path) continue; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 1.9) { out.overlaps++; if (out.overlapSamples.length < 6) out.overlapSamples.push({ a: a.id + ':' + a.path.id, b: b.id + ':' + b.path.id, d: +d.toFixed(2), t: +t.toFixed(0) }); } }
        }
      }
      rebuild(); return out;
    },
    stats() { const m = traffic.vehicles.filter((v) => v.speed > 0.5).length; return { active: traffic.vehicles.length, moving: m, parked: traffic.parked.length, animals: animals.length, signals: signals.list.length, drawCalls: ctx.stats?.drawCalls ?? 0 }; },
    signalStates() { return signals.list.slice(0, 6).map((c) => ({ id: c.id, ns: c.ns, ew: c.ew, ped: c.ped, phase: c.name, rem: +c.remaining.toFixed(1) })); },
    train: (dir) => train.arrive(dir), siren: (k) => life.dispatchEmergency(k),
    gull: () => birds.gulls.slice(0, 3).map((g) => ({ x: +g.x.toFixed(0), y: +g.y.toFixed(0), z: +g.z.toFixed(0), mode: g.mode })),
    vehicle: (id) => traffic.pool.find((v) => v.id === id),
    // round 3: getting round obstacles
    ov: () => { const o = traffic.ovStats; return { started: o.started, squeezes: o.squeezes, done: o.done, aborted: o.aborted, abortWhy: o.abortWhy, backups: o.backups, uturns: o.uturns, uturnsDone: o.uturnsDone, reroutes: o.reroutes, breakdowns: o.breakdowns, removed: o.removed, refused: o.refused, drivers: traffic.drivers.stats }; },
    ovLog: (n = 20) => traffic.ovStats.log.slice(-n),
    petMood: () => ({ ...pets.moodStats, cats: pets.cats.map((a) => ({ name: a.name, strokeP: a.strokeP, pending: !!a.moodPending })), dogs: pets.dogs.map((a) => ({ name: a.name, interest: a.interest ?? null })) }),
    breakdown: (id) => traffic.breakDown(id ? traffic.pool.find((v) => v.id === id) : traffic.vehicles.find((v) => !v.isBus && !v.emergency && v.path?.kind === 'lane' && v.s > 14 && v.path.stopS - v.s > 30)),
    lane: (id) => { const ln = traffic.G.laneById.get(id); return ln && ln.vehicles.map((u) => ({ id: u.id, proxy: !!u.isProxy, s: +u.s.toFixed(1), lat: +(u.lat || 0).toFixed(2), speed: +(u.speed || 0).toFixed(1), ov: u.ov?.phase || null, reason: u.reason || null })); },
    near: (x, z, r = 40) => traffic.vehicles.filter((v) => Math.hypot(v.x - x, v.z - z) < r).map((v) => ({ id: v.id, model: v.model, lane: v.path?.id, s: +v.s.toFixed(1), lat: +(v.lat || 0).toFixed(2), speed: +v.speed.toFixed(1), ov: v.ov?.phase || null, reason: v.reason, x: +v.x.toFixed(1), z: +v.z.toFixed(1) })),
    pigeonC: () => birds.pigeonC, pond: () => birds.pond, busState: () => { const b = traffic.bus; return b && { x: +b.x.toFixed(1), z: +b.z.toFixed(1), speed: +b.speed.toFixed(2), dwell: +b.dwellT.toFixed(1), path: b.path.id, routeI: b.routeI }; },
  };
  return life;
}
