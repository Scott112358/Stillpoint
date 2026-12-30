// Airliners at Merrowby Airport (life/air.js planes) in the pixel view. Each plane gets one of three liveries
// (by index) and each (livery, heading) sprite is painted the first time a plane shows it (16 headings), so a parked
// plane costs one sprite and only the headings taxiing actually uses are ever painted. Point lights from the
// painter's per-heading light list are drawn as small emissive dots on sim time: steady red/green nav and white tail
// lights, a red beacon once the engines run, white double-flash strobes on the runway and in the air, taxi and
// landing lights after dark. Parked planes get a stair truck, a baggage tug with carts and cones. Never writes gameplay state. ?art=0 falls back to the skin's placeholder.
import { paintAirlinerFrame, paintPlaneLight } from './art/aircraft.js';
import { paintGSE } from './art/aircraft-gse.js';

const DIRS = 16, TAU = Math.PI * 2, DZ = 0.5, EVICT_S = 20; // lights sort DZ m in front of their plane
const RUNWAY = new Set(['lineup', 'takeoff', 'approach', 'rollout']);
// ground equipment around a parked plane (stand-relative metres; the planes park nose west, port side south)
const GSE = [['stairs', -10.15, 5.3], ['tug', 4.4, -4.2], ['cart', 7.0, -4.2], ['cart', 9.6, -4.2], ['cone', -16.4, 0], ['cone', 16.2, 0.4], ['cone', 5.2, 15.4], ['cone', 5.2, -15.4]];

export function makePlanes(ctx, S, skin) {
  let failed = false;
  // plane art lives on its own evictable atlas pages (owner 'planes'), freed once no plane has been near the view
  // for EVICT_S seconds (the airport is far from town), and repainted on the next visit (~3 sprites for the stands)
  let lastNear = -1e9, held = false;
  const frameAsset = (liv, d) => { held = true; return S.asset(`plane:${liv}:${d}`, () => { const f = skin.pool?.take(`plane:${liv}:${d}`, true) || paintAirlinerFrame(liv, d, DIRS); return { ...f, meta: { art: true, lights: f.lights } }; }, 'planes'); };
  const lightAsset = (k) => S.asset(`planelight:${k}`, () => paintPlaneLight(k));
  // perf: paint the heading a plane shows and its neighbours (the ones a turn reaches next) in the paint worker
  // before they are needed (skin.pool, paintpool.js); frameAsset() still paints on the spot if one is missing
  const headingOf = (p) => { const an = ((Math.atan2(Math.sin(p.yaw), -Math.cos(p.yaw)) % TAU) + TAU) % TAU; return Math.round((an / TAU) * DIRS) % DIRS; };
  function prefetch(p, i, dist) {
    const pool = skin.pool; if (!pool || failed || !skin.useArt) return;
    const d0 = headingOf(p), liv = i % 3, span = p.state === 'parked' ? 0 : 2;
    for (let k = -span; k <= span; k++) {
      const d = (d0 + k + DIRS) % DIRS, key = `plane:${liv}:${d}`;
      if (S.has(key) || pool.has(key)) continue;
      pool.request(key, 'plane', { liv, dir: d, dirs: DIRS }, dist + Math.abs(k) * 5, (f) => { if (!S.has(key)) { held = true; S.asset(key, () => ({ ...f, meta: { art: true, lights: f.lights } }), 'planes'); } });
    }
  }

  // draw one plane; returns false if it fell back to the placeholder
  function draw(p, i, sim) {
    const y = Math.min(30, p.alt || 0);
    const an = ((Math.atan2(Math.sin(p.yaw), -Math.cos(p.yaw)) % TAU) + TAU) % TAU, d = Math.round((an / TAU) * DIRS) % DIRS;
    let a = null;
    if (skin.useArt && !failed) try { a = frameAsset(i % 3, d); } catch (e) { failed = true; console.warn('[pixel] airliner painter failed (placeholder used):', e.message); }
    if (!a) { const v = skin.vehicle('plane', null, 'plane', 30, 4), f = skin.vehicleFrame(v, p.yaw, sim, false); S.draw(v, f.frame, p.x, y, p.z, { flip: f.flip, glow: 1 }); return false; }
    S.draw(a, 0, p.x, y, p.z, { glow: 1 });
    const night = ctx.pixel?.uniforms?.uNight?.value ?? 0, ph = (p.phase ?? i) * 0.37, st = p.state;
    const run = st !== 'parked' && st !== 'gone', onRwy = RUNWAY.has(st);
    const sp = (sim + ph) % 1.1, strobe = sp < 0.07 || (sp > 0.17 && sp < 0.24), beacon = (sim * 0.8 + ph * 2.7) % 1.4 < 0.14;
    for (const l of a.meta.lights) {
      if (!l.vis) continue;
      const k = l.k;
      const on = k === 'red' || k === 'green' || k === 'tail' ? true
        : k === 'strobe' ? onRwy && strobe
        : k === 'beacon' ? run && beacon
        : k === 'taxi' ? night > 0.2 && run && y < 40
        : k === 'land' ? night > 0.2 && onRwy && y < 300 : false;
      if (on) S.draw(lightAsset(k), 0, p.x + l.dx / 16, y + (DZ * 16 - l.dy) / 12, p.z + DZ, { bias: -0.02, glow: 1 });
    }
    return true;
  }
  // stair truck, baggage tug and carts, cones: shown while a plane is parked, dithered in after it arrives
  // and out a few seconds before it leaves (sim time, so they hold still in the pause)
  const parkedAt = [], wasParked = [];
  function equipment(p, i, sim) {
    if (p.state !== 'parked' || !p.stand) return;
    const alpha = Math.max(0, Math.min(1, (sim - parkedAt[i] - 4) / 3, (p.t - 3) / 3)); if (alpha <= 0) return;
    for (const [k, dx, dz] of GSE) S.draw(S.asset(`gse:${k}`, () => paintGSE(k), 'planes'), 0, p.stand.x + dx, 0, p.stand.z + dz, { alpha, glow: 1 });
  }
  // every plane near the view (actors.js passes its cull test); returns how many were drawn
  function drawAll(list, near, sim) {
    let n = 0; const now = performance.now() / 1000;
    (list || []).forEach((p, i) => { const pk = p.state === 'parked'; if (pk && wasParked[i] === false) parkedAt[i] = sim; if (wasParked[i] === undefined) parkedAt[i] = -1e9; wasParked[i] = pk; });
    (list || []).forEach((p, i) => { if (p.object3D?.visible === false) return; if (near(p.x, p.z, 260)) prefetch(p, i, near(p.x, p.z, 40) ? 0 : 60); if (!near(p.x, p.z, 40)) return; if (draw(p, i, sim)) equipment(p, i, sim); n++; });
    if (n) lastNear = now; else if (held && now - lastNear > EVICT_S) { S.evict('planes'); held = false; }
    return n;
  }
  return { draw, drawAll };
}
