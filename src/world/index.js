// WORLD — Merrowby's plan and state: builds the town as data (colliders, floor heights, interiors and
// furniture, ground and marking triangles, lamps, trees, benches, water, rail, pier, marina, airport) and
// drives time of day (sun, lamps, night), weather and the pause ease. The pixel view (src/pixel/) draws it all.
import * as THREE from 'three';
import { Mesher } from './mesher.js';
import { U } from './materials.js';
import { buildGround, buildMarkings } from './ground.js';
import { buildCountry } from './countryside.js';
import { buildWoodland } from './woodland.js';
import { makeDevelopmentWorld } from './developments.js';
import { buildBlocks } from './blocks.js';
import { buildPlaces } from './places.js';
import { buildLandmarks } from './landmarks.js';
import { buildOutdoor } from './outdoor.js';
import { buildStreet } from './props.js';
import { plantVillage } from './gardens.js';
import { buildTrees } from './foliage.js';
import { buildDressing } from './dressing.js';
import { makeCollision } from './collide.js';
import { finishFurniture } from './furniture.js';
import { buildYards } from './yards.js';
import { makeSky } from './sky.js';
import { makeWeather } from './weather.js';
import { Terrarium } from '../core/terrarium.js';
import { makeHomeView } from './homeview.js';
import { makeHomeLife } from './homelife.js';
import { makeCat } from './cat.js';
import { ICONS, TYPES } from './places2.js';
import { buildFireStation } from './firestation.js'; // PHONES (round 4)

// UI and canvas text (map labels, bubbles) use the web fonts: give them a moment to load before the town starts.
async function waitFonts(ms = 1500) {
  try {
    if (!document.fonts) return;
    await Promise.race([Promise.all(['600 48px Fraunces', '500 40px Inter'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, ms))]);
  } catch {}
}

export async function init(ctx) {
  const { layout: L, quality, bus, time } = ctx;
  const t0 = performance.now();
  // gm: ground triangles (with a surface id per vertex), dm: markings and decals. pixel/groundmap.js and
  // pixel/ground.js bake both into the ground tilemap. Everything else is plain data.
  const W = {
    ctx, L, rng: ctx.rng.fork(1001), low: quality === 'low',
    gm: new Mesher({ surf: 1 }), dm: new Mesher(),
    colliders: [], furniture: [], heights: [], interiors: {}, reserved: [], holes: {}, surfaces: {}, blockSurf: {}, trees: [], lamps: [], lampAt: [], lampSpots: [],
    aBoards: [], chimTops: [], benchSpots: [], benchSeats: [], beacons: [], festoons: [], bulbs: [], sleepers: [], bollards: [], water: [], landmarks: {}, parking: [], hedges: [], railRuns: [],
  };
  const fontsReady = waitFonts(1200); // overlap web fonts with geometry and collision setup
  for (const p of L.PLACES) W.reserved.push({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2 });

  // ── build the town (the order matters: later builders read earlier colliders, reserved lots and the rng) ──
  const steps = [['places', buildPlaces], ['landmarks', buildLandmarks], ['firestation', buildFireStation], ['outdoor', buildOutdoor], ['blocks', buildBlocks], ['markings', buildMarkings]];
  for (const [n, fn] of steps) { try { fn(W); } catch (e) { console.error(`[world] build ${n} failed`, e); } }
  W.coll = makeCollision(L, W.colliders, W.heights);
  try { buildYards(W); } catch (e) { console.error('[world] yards failed', e); }
  W.coll.rebuild();
  try { buildStreet(W); } catch (e) { console.error('[world] street failed', e); }
  try { buildDressing(W); } catch (e) { console.error('[world] dressing failed', e); }
  buildCountry(W);
  try { buildGround(W); } catch (e) { console.error('[world] ground failed', e); }
  try { finishFurniture(W); } catch (e) { console.error('[world] furniture failed', e); } // after every builder: places, seats, query API
  try { plantVillage(W); buildTrees(W); } catch (e) { console.error('[world] trees failed', e); } // trunk colliders, tree pits
  buildWoodland(W);
  W.coll.rebuild();
  await fontsReady;
  // ── the player's home: inside / storey state, Mr Miggles, things to do ──
  let homeView = null, cat = null, homeLife = null;
  try { homeView = makeHomeView(ctx, W); cat = makeCat(ctx, W); if (cat && homeView) cat.bindView(homeView); homeLife = makeHomeLife(ctx, W, homeView, cat); } catch (e) { console.error('[world] home failed', e); }

  // ── sun, weather ──
  const sky = makeSky();
  const weather = makeWeather(ctx);
  ctx.glass = new Terrarium(ctx);
  const wq = ctx.qp('weather', null); if (wq) { weather.setWeather(wq, 0.01); Object.assign(weather.st, weather.st.target); if (weather.st.rain > 0.25) weather.st.wet = 1; }

  // ── state ──
  let pauseLin = time.paused ? 1 : 0, lampsOn = false, lampK = 0, autoWeather = !wq, first = true, lastNow = performance.now(), lastClock;
  const wrng = ctx.rng.fork(313);
  bus.on('time:hour', () => {
    if (!autoWeather) return;
    if (wrng() < 0.07) { const r = wrng(); weather.setWeather(r < 0.55 ? 'clear' : r < 0.78 ? 'rain' : r < 0.93 ? 'fog' : 'storm', 90); }
  });
  const ease = (x) => x * x * (3 - 2 * x);

  function update(dt) {
    developments.update();
    const simDt = time.simDt, hour = time.hour;
    // pause ease in wall-clock time (independent of frame rate / dt clamping): the pixel view's pause look follows it
    const now = performance.now(); const rdt = Math.min(0.5, (now - lastNow) / 1000); lastNow = now;
    pauseLin = time.paused ? Math.min(1, pauseLin + rdt / 0.6) : Math.max(0, pauseLin - rdt / 0.35);
    api.pauseFx = ease(pauseLin);
    ctx.glass.update();
    weather.update(simDt);
    sky.update(hour);
    const ws = weather.st;
    U.uWet.value = ws.wet;
    // street lamps (with hysteresis) and night
    const elev = sky.S.elev;
    const want = elev < (lampsOn ? 5 : 2.5) || (ws.overcast > 0.8 && elev < 10) || (ws.fog > 0.7 && elev < 14);
    if (want !== lampsOn) { lampsOn = want; api.lampsOn = lampsOn; bus.emit('world:lamps', { on: lampsOn }); }
    lampK = THREE.MathUtils.clamp(lampK + (lampsOn ? 1 : -1) * simDt * 0.5, 0, 1);
    if (first || Math.abs(time.worldSeconds-lastClock)>300) lampK = lampsOn ? 1 : 0;
    lastClock=time.worldSeconds;
    U.uLamps.value = lampK;
    const nightK = THREE.MathUtils.clamp((6 - elev) / 10, 0, 1) + ws.overcast * 0.15 * THREE.MathUtils.clamp((20 - elev) / 20, 0, 1);
    U.uNight.value = Math.min(1, nightK);
    first = false;
    syncPlayerRoom(dt);
    if (cat) cat.update(dt); if (homeLife) homeLife.update(dt);
  }

  // ── collision / floors / indoors, with the multi-storey home folded in ──
  const baseCollide = W.coll.collide, H = W.house;
  function collide(x, z, r = 0.35, out, y) {
    let res = baseCollide(x, z, r);
    const h = H ? H.collide(res.x, res.z, r, y) : null; if (h) res = baseCollide(h.x, h.z, r);
    ctx.glass.pushOut(res, r);
    developments.collide(res, r);
    const yard=ctx.town?.rural?.yard;
    if(yard?.collide(res,r)){
      res=baseCollide(res.x,res.z,r);
      developments.collide(res,r);
      yard.separate(res,r,blocked);
    }
    if (out) { out.x = res.x; out.z = res.z; return out; } return res;
  }
  const blocked = (x, z, r = 0, ignoreAnimal) => ctx.glass.blocked(x,z,r) || W.coll.blocked(x, z, r) ||
    developments.blocked(x,z,r) || !!(H && H.blocked(x, z, r)) || !!ctx.town?.rural?.yard?.blocked(x,z,r,ignoreAnimal);
  const groundHeight = (x, z, y) => { const g = H ? H.ground(x, z, y) : undefined; return g !== undefined ? g : W.coll.groundHeight(x, z); };
  function isIndoors(x, z, y) {
    if (homeView && homeView.isInside(x, z, y)) return 'home';
    for (const id in W.interiors) {
      if (id === 'home') continue;
      const room = W.interiors[id], b = room.bounds;
      if (x <= b.minX || x >= b.maxX || z <= b.minZ || z >= b.maxZ) continue;
      if (!room.footprint || room.footprint.some(a => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ)) return id;
    }
    return null;
  }
  const meta = Object.fromEntries([...L.PLACES, W.farmShop, ...W.westRooms, ...(W.extraPlaces || []), ...(W.stationRooms || [])].map((p) => [p.id, p]));
  const enterables = Object.keys(W.interiors).filter(id=>!W.interiors[id].internal).map((id) => ({ id, name: meta[id]?.name || id, type: TYPES[id] || meta[id]?.type || 'shop', door: { x: W.interiors[id].door.x, z: W.interiors[id].door.z }, icon: ICONS[id] || '🚪', center: { ...W.interiors[id].center }, till: W.interiors[id].till || null }));
  // Player runs after world, before the cutaway, prompts and HUD. Refresh
  // on movement in that same frame, retaining the slow poll for new builds.
  let indoorT = 0, lastX, lastY, lastZ;
  function syncPlayerRoom(dt=0) {
    const p=ctx.player?.position;
    if(!p)return;
    indoorT-=dt;
    if(indoorT>0 && p.x===lastX && p.y===lastY && p.z===lastZ)return;
    lastX=p.x;lastY=p.y;lastZ=p.z;indoorT=.25;
    homeView?.update();
    const id=isIndoors(p.x,p.z,p.y);
    if(id===api.playerIndoors)return;
    api.playerIndoors=id;
    bus.emit('world:indoors',{place:id,name:id ? (enterables.find(e=>e.id===id)?.name||id) : null});
  }
  ctx.furniture = W.furnitureApi || null;
  const api = {
    update,
    W, // the town plan the pixel view draws from (ground/marking triangles, lamps, trees, hedges, festoons...)
    colliders: W.colliders,
    collide,
    blocked,
    nearColliders(x,z,r,out) {
      const list = W.coll.near(x,z,r,out), b = ctx.glass.box;
      if (b && b.minX <= x+r && b.maxX >= x-r && b.minZ <= z+r && b.maxZ >= z-r) list.push(b);
      return list;
    },
    groundHeight,
    isIndoors, enterables, playerIndoors: null, syncPlayerRoom,
    homeSpots: H ? H.homeSpots : null,
    furniture: W.furnitureApi || null, // furniture.js registry (also ctx.furniture): list, seats, inPlace(id), near(x,z,r), at(x,z), seatsNear(x,z,r)
    home: { view: homeView, life: homeLife, cat, house: H },
    interiors: W.interiors,
    doorOf(id) { const it = W.interiors[id]; if (it) return { x: it.door.x, z: it.door.z }; const p = L.placePos(id); return p ? { x: p.x, z: p.z } : null; },
    setWeather(kind, secs = 20) { autoWeather = false; weather.setWeather(kind, secs); },
    get weather() { return weather.st.kind; },
    get weatherState() { return weather.st; },
    set autoWeather(v) { autoWeather = !!v; }, get autoWeather() { return autoWeather; },
    get sunDir() { return sky.S.sunDir; }, get moonDir() { return sky.S.moonDir; }, get sunElevation() { return sky.S.elev; }, get isNight() { return sky.S.night > 0.3; },
    lampsOn: false, pauseFx: 0,
    benches: W.benchSeats, lamps: W.lamps, parking: W.parking, pond: W.pond, pier: W.pier, marina: W.marina, rail: W.rail, airport: W.airport, landmarks: W.landmarks,
    uniforms: U,
    perches: { gull: [
      ...W.lamps.filter((l) => l.r === 8 && l.h < 4.5).map((l) => ({ x: l.x, y: l.y + 4.62, z: l.z, yaw: 0 })),
      ...Array.from({ length: Math.floor((L.PROMENADE.x1 - L.PROMENADE.x0) / 6.8) }, (_, i) => ({ x: L.PROMENADE.x0 + 4 + i * 6.8, y: L.KERB_H + 1.12, z: L.SEA_Z - 0.35, yaw: 0 })).filter((p) => p.x < -52 || p.x > -38),
      ...W.chimTops.filter((c, i) => c.z > 150 && i % 3 === 0).slice(0, 40),
      ...(W.pier ? Array.from({ length: 2 * Math.floor(L.PIER_LENGTH / 12) }, (_, i) => ({ x: i % 2 ? W.pier.x0 + 0.1 : W.pier.x1 - 0.1, y: W.pier.deckY + 1.12, z: W.pier.z0 + 12 + Math.floor(i / 2) * 12, yaw: Math.PI / 2 })) : []),
    ] },
  };
  const developments = makeDevelopmentWorld(ctx, W, enterables);
  ctx.debug.world = {
    setWeather: (k, s = 0.01) => { api.setWeather(k, s); Object.assign(weather.st, weather.st.target); weather.st.wet = weather.st.rain > 0.25 ? 1 : 0; first = true; },
    // jump the clock to hour h (same day) and snap the lamps, for screenshot runs
    setHour: (h) => { time.worldSeconds = Math.floor(time.worldSeconds / 86400) * 86400 + h * 3600; first = true; return time.clockString(); },
    stats: () => ({ colliders: W.colliders.length, trees: W.trees.length, lamps: W.lamps.length, furniture: W.furniture.length, groundTris: W.gm.count / 3, markingTris: W.dm.count / 3 }),
    W,
    // home helpers: teleport to a room ('hall'|'living'|'kitchen'|'stairs'|'landing'|'bedroom'|'bathroom'), run an action
    homeTp: (room) => homeTp(room),
    act: (id, key = 'E') => { const it = ctx.interact.items.get(id); if (!it) return `no ${id}`; const a = it.actions(ctx).find((x) => x.key === key); if (!a) return `no ${key} on ${id}: ${it.actions(ctx).map((x) => x.key + ' ' + x.label).join(', ')}`; a.run(ctx); return a.label; },
    doorCheck: () => doorCheck(),
    // test helper: resolves after n more frames have actually been drawn (the pixel view counts them)
    sync: (n = 2) => new Promise((res) => { const rn = () => ctx.debug.pixel?.renders?.() ?? ctx.stats.frame; const r0 = rn(); const chk = () => (rn() >= r0 + n ? res(`rendered ${rn()}`) : setTimeout(chk, 100)); chk(); }),
  };
  function homeTp(room) {
    if (!H || !ctx.player) return 'no home';
    const R = { hall: [2.6, 0, 5.4, Math.PI], living: [-0.2, 0, 2.4, 0], kitchen: [-0.6, 0, -0.4, Math.PI], stairs: [2.6, 0, 3.6, Math.PI], landing: [2.4, 2.8, -1.1, 0], bedroom: [0.2, 2.8, 3.8, -Math.PI / 2], bathroom: [1.0, 2.8, -2.6, Math.PI], door: [2.6, 0, 8.2, Math.PI] }[room];
    if (!R) return 'rooms: hall living kitchen stairs landing bedroom bathroom door';
    const q = H.F.p(R[0], R[1], R[2]); ctx.player.position.y = q[1]; ctx.player.teleport(q[0], q[2], R[3]);
    return { room, x: +q[0].toFixed(2), y: +ctx.player.position.y.toFixed(2), z: +q[2].toFixed(2) };
  }
  // walk from 2.5 m outside each enterable door to 2.5 m inside, through collision only
  function doorCheck() {
    const out = {};
    for (const e of enterables) {
      const it = W.interiors[e.id]; const cx = it.center.x, cz = it.center.z; let dx = e.door.x - cx, dz = e.door.z - cz;
      if (e.id === 'home') { const p = H.F.p(2.6, 0, 1); dx = e.door.x - p[0]; dz = e.door.z - p[2]; }
      const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      // snap the direction to the door's axis
      if (Math.abs(dx) > Math.abs(dz)) { dx = Math.sign(dx); dz = 0; } else { dz = Math.sign(dz); dx = 0; }
      let x = e.door.x + dx * 1.5, z = e.door.z + dz * 1.5; const tx = e.door.x - dx * 4.2, tz = e.door.z - dz * 4.2;
      for (let i = 0; i < 120; i++) { const ddx = tx - x, ddz = tz - z, d = Math.hypot(ddx, ddz); if (d < 0.1) break; const st = Math.min(0.15, d); const r = collide(x + ddx / d * st, z + ddz / d * st, 0.4, undefined, groundHeight(x, z)); x = r.x; z = r.z; }
      const miss = Math.hypot(tx - x, tz - z); out[e.id] = miss < 0.5 ? 'ok' : `stuck ${miss.toFixed(2)}m short at ${x.toFixed(1)},${z.toFixed(1)}`;
    }
    return out;
  }
  console.log(`[world] built in ${Math.round(performance.now() - t0)} ms: ${W.colliders.length} colliders, ${W.trees.length} trees, ${W.lamps.length} lamps, ${W.furniture.length} furniture`);
  return api;
}
