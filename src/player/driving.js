import { villageText } from '../core/village-name.js';
// Driving and riding: get into a parked car (or your own), drive it with arcade physics, ride the bus.
// The car is part of the world, so it freezes with the world: while paused you can sit in it or get out, never drive.
// Hooked from player/index.js (one early-return line in update). The pixel view frames the car itself.
import { createDriveFeel } from './drivefeel.js';
import { free } from './clearance.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const TOP = { hatch: 13.4, estate: 13, van: 12, taxi: 13.4, police: 14, ambulance: 12.5, bus: 9 };
const OI = ['Oi!', 'Watch it!', 'Steady on!', 'Eyes open, love!', 'Do you mind?'];

export function createDriving(ctx, player, { rig, input, needs, root, ground }) {
  const { time, bus, layout: L } = ctx;
  const P = player.position;
  const st = { v: null, steer: 0, exitPending: false, rolling: new Set(), pausedToast: false, ctlToast: false, crashT: 0, crashToast: false,
    gPrev: [0, 0, 0, 0], bump: 0, oiT: new Map(), nearT: 0 };
  player.driving = null; player.riding = null;
  const toast = (t, o = {}) => ctx.ui?.toast?.(t, o);
  const life = () => ctx.life;
  const feel = createDriveFeel(ctx, player, input);

  // ── enter / exit ─────────────────────────────────────────────────────────
  player.enterVehicle = (v, opts = {}) => {
    if (!v || player.driving || player.riding || player.state === 'down' || player.resting) return null;
    if (player.carrying) { toast('Put that down first.', { secs: 2.5 }); return null; }
    if (player.sitting) player.stand(true);
    const lf = life(); if (!lf) return null;
    player.vx = player.vz = player.vy = 0; root.visible = false;
    if (v.kind === 'train' || v.isBus || v.kind === 'bus' || opts.ambulance || opts.taxi) {
      const h = { kind: opts.ambulance ? 'ambulance' : 'bus', vehicle: v, object3D: v.object3D, from: opts.stop?.id ?? null, to: null, get x() { return v.x; }, get z() { return v.z; }, get yaw() { return v.yaw; } };
      if (v.kind === 'train') h.kind = 'train';
      if (opts.taxi) h.kind = 'taxi';
      player.riding = h; player.state = 'ride'; ctx.audio?.play('open');
      bus.emit('player:enterVehicle', { vehicle: v, riding: true, ambulance: !!opts.ambulance, taxi: !!opts.taxi });
      return h;
    }
    // F enters a borrowed car while time is paused. Only a new press can exit.
    input.pressed.delete('KeyF');
    if (st.rolling.has(v)) st.rolling.delete(v); else { v.vx = 0; v.vz = 0; v.speed = 0; }
    if (v.catOn && typeof v.catOn === 'object') v.catOn.t = 0; // the cat on the roof hops down
    v.dynamic = true; v.driven = true; lf.solid && (lf.solid.staticDirty = true); lf.traffic.free.setDriven(v);
    st.v = v; st.steer = 0; st.exitPending = false; player.driving = v; player.state = 'drive';
    for (let i = 0; i < 4; i++) st.gPrev[i] = v.y || 0;
    ctx.audio?.play('close');
    if (!st.ctlToast) { st.ctlToast = true; toast('W / S drive and brake · A / D steer · Space handbrake · E get out', { secs: 6, icon: '🚗' }); }
    if (!v.own && !v.toldKeys) { v.toldKeys = true; toast(villageText('The keys are in it. Merrowby is that sort of town.'), { secs: 4 }); }
    bus.emit('player:enterVehicle', { vehicle: v, riding: false });
    return v;
  };

  function freeSpot(x, z) {
    const y=ground(x,z);
    if(y<=-.3||Math.abs(z)>=1e4||ctx.world?.blocked?.(x,z,.4))return false;
    // Public transport already picked a clear platform or kerb. A driver
    // chooses a door here, so include the people and animals beside it.
    return player.driving?free(ctx,x,z,y):!life()?.solid?.overlaps(x,z,.4);
  }
  function placeOnFoot(x, z, rotY) {
    P.set(x, ground(x, z), z); player.rotY = rotY; root.rotation.y = rotY; root.position.copy(P); root.visible = true;
    player.vx = player.vz = player.vy = 0; player.grounded = true; player.state = 'idle'; player._lookGoal = null;
    rig.snapBehind(rotY); rig.focusInit = false;
  }
  // A spot beside vehicle v: kerb side first (UK: the left), then the other side, then the ends.
  function besideVehicle(v, requireClear = false) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), off = v.wid / 2 + 0.6;
    const lx = c, lz = -s, onRoad = (x, z) => ground(x, z) < 0.05 && L.isOnRoad(x, z);
    const leftKerb = !onRoad(v.x + lx * (off + 1.2), v.z + lz * (off + 1.2)), rightKerb = !onRoad(v.x - lx * (off + 1.2), v.z - lz * (off + 1.2));
    const sides = rightKerb && !leftKerb ? [-1, 1] : [1, -1];
    const along = v.kind === 'bus' ? [v.half - 1.6, 0, -2] : [0.3, -0.5, 1.0];
    for (const sd of sides) for (const a of along) {
      const x = v.x + lx * off * sd + s * a, z = v.z + lz * off * sd + c * a;
      if (freeSpot(x, z)) return { x, z };
    }
    for (const sd of [1, -1]) { const x = v.x + s * sd * (v.half + 0.8), z = v.z + c * sd * (v.half + 0.8); if (freeSpot(x, z)) return { x, z }; }
    if (!requireClear) return { x: v.x + lx * off, z: v.z + lz * off };
  }
  player.exitVehicle = (opts = {}) => {
    if (player.driving) {
      const v = player.driving; const spot = besideVehicle(v, !opts.instant);
      if (!spot) {
        st.exitPending = false;
        toast('No room to get out here. Move the car and try again.');
        return false;
      }
      player.driving = null; st.v = null; st.exitPending = false; v.driven = false; life()?.traffic?.free?.setDriven(null);
      if (Math.abs(v.speed) > 0.3 && !opts.instant) st.rolling.add(v); else park(v);
      life()?.traffic?.free?.render(v);
      placeOnFoot(spot.x, spot.z, v.yaw); ctx.audio?.play('close');
      bus.emit('player:exitVehicle', { vehicle: v });
      return true;
    }
    if (player.riding) {
      const h = player.riding, b = h.vehicle; player.riding = null; h.release?.();
      let x, z, rot = b.yaw;
      if (opts.stop) { x = opts.stop.x; z = opts.stop.z; if (!freeSpot(x, z)) { const p = besideVehicle(b); x = p.x; z = p.z; } }
      else { const p = besideVehicle(b); x = p.x; z = p.z; }
      placeOnFoot(x, z, rot); ctx.audio?.play('stand');
      bus.emit('player:exitVehicle', { vehicle: b, riding: true, stop: opts.stop?.id ?? null });
      return true;
    }
    return false;
  };
  function park(v) { v.speed = 0; v.vx = v.vz = 0; v.dynamic = false; v.braking = false; if (v.catOn === true) v.catOn = null; const lf = life(); if (lf?.solid) lf.solid.staticDirty = true; }
  const requestExit = () => {
    const v = player.driving; if (!v) return;
    if (time.simDt === 0 || Math.abs(v.speed) < 1.2) player.exitVehicle(); else st.exitPending = true;
  };
  // teleports and loads always get you out first
  const tp = player.teleport;
  player.teleport = (...a) => { if (player.driving) player.exitVehicle({ instant: true }); if (player.riding) player.exitVehicle(); return tp(...a); };

  // ── the "you are in a vehicle" interactable: always wins while you are in one ──
  ctx.interact.register({
    id: 'player_vehicle', kind: 'vehicle', radius: 3, height: 1.9, priority: 100,
    getPosition: (o) => (player.driving || player.riding ? o.copy(P) : o.set(1e9, 0, 1e9)),
    actions: () => {
      if (player.driving) return [{ key: 'E', label: st.exitPending ? 'Stopping…' : 'Get out', run: requestExit }];
      if (player.riding?.kind === 'ambulance') return [{ key: 'E', label: 'Ambulance to St Agnes · Get out', run: () => player.exitVehicle() }];
      if (player.riding?.kind === 'train') return life().train.riderActions();
      if (player.riding?.endEarly) return [{ key:'E',label:'Stop taxi at next safe kerb',run:player.riding.endEarly }];
      if (player.riding?.kind === 'taxi') return [{ key: 'E', label: 'Finish taxi ride', run: () => player.exitVehicle({stop:player.riding.destination}) }];
      if (player.riding) return life()?.bus?.riderActions?.() ?? [{ key: 'E', label: 'Get off', run: () => player.exitVehicle() }];
      return [];
    },
  });

  // ── physics ──────────────────────────────────────────────────────────────
  const circ = [0, 0, 0];
  // Observer rates can advance seconds in one frame. Keep tyre, suspension
  // and body contacts on the same time step as an ordinary drive.
  function advance(v,dt,thr,steer,hand,driven) {
    const count=Math.ceil(dt/.05);
    for(let i=0;i<count;i++)step(v,dt/count,thr,steer,hand,driven);
  }
  function step(v, dt, thr, steerIn, hand, driven) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), wb = v.wb || 2.4, top = TOP[v.model] || 13;
    let vx = v.vx || 0, vz = v.vz || 0;
    let vf = vx * s + vz * c, vl = vx * c - vz * s;
    let a;
    if (thr > 0.1) a = vf < -0.4 ? 9 * thr : 3.9 * thr * (1 - clamp(vf / top, 0, 1.2) ** 2);
    else if (thr < -0.1) a = vf > 0.4 ? -9 * -thr : -2.7 * -thr * (1 - clamp(-vf / 5, 0, 1.2) ** 2);
    else a = -Math.sign(vf) * Math.min(Math.abs(vf) / dt, 0.7 + 0.004 * vf * vf + (driven ? 0 : 5));
    if (hand) a += -Math.sign(vf) * Math.min(Math.abs(vf) / dt, 6.5);
    const before = vf; vf += a * dt;
    if (thr < -0.1 && before > 0.4 && vf < 0) vf = 0; if (thr > 0.1 && before < -0.4 && vf > 0) vf = 0;
    const va = Math.abs(vf);
    const maxS = Math.min(0.6, Math.atan(9.5 * wb / Math.max(va * va, 1)));
    st.steer = driven ? damp(st.steer, -steerIn * maxS, 7, dt) : st.steer;
    let yr = vf * Math.tan(driven ? st.steer : 0) / wb;
    // grip: lateral acceleration is limited (less in the wet), so asking for too much at speed understeers and squeals
    const wea = ctx.world?.weather, aLat = wea === 'rain' || wea === 'storm' ? 6.2 : 8.4, yrMax = aLat / Math.max(va, 2.5);
    let under = 0; if (!hand && Math.abs(yr) > yrMax) { under = Math.abs(yr) / yrMax - 1; yr = Math.sign(yr) * yrMax * (1 + Math.min(under, 1) * 0.12); }
    // weight transfer: braking loads the nose (sharper turn-in), hard acceleration lightens it
    yr *= 1 + clamp(-(v.accel || 0) * 0.022, -0.1, 0.14);
    if (hand && va > 3) yr *= 1.32; // handbrake: the rear lets go a little (a gentle, catchable drift)
    v.yaw += yr * dt;
    vl *= Math.exp(-(hand ? 2.8 : 11 - Math.min(under, 1) * 3) * dt);
    v.slip = clamp(Math.abs(vl) / 3.2 + under * 0.8, 0, 1.2);
    if (hand && va > 4 && Math.abs(yr) > 0.5 && !v.skid) { v.skid = true; } else if (!hand) v.skid = false;
    const c2 = Math.cos(v.yaw), s2 = Math.sin(v.yaw);
    vx = s2 * vf + c2 * vl; vz = c2 * vf - s2 * vl;
    let nx = v.x + vx * dt, nz = v.z + vz * dt;
    // collisions: three circles along the body against buildings, vehicles and people
    const r = v.wid / 2 + 0.02, k = Math.max(0, v.half - r); circ[0] = k; circ[1] = 0; circ[2] = -k;
    let impact = 0; const lf = life(), w = ctx.world, npcs = ctx.npcs?.list;
    for (let pass = 0; pass < 3; pass++) {
      let bx = 0, bz = 0, bd = 0;
      for (const off of circ) {
        const px = nx + s2 * off, pz = nz + c2 * off;
        const test = (qx, qz) => { const dx = qx - px, dz = qz - pz, d = dx * dx + dz * dz; if (d > bd) { bd = d; bx = dx; bz = dz; } };
        if (w?.collide) { const q = w.collide(px, pz, r); test(q.x, q.z); }
        const b = lf?.solid?.push(px, pz, r, v); if (b) test(b.x, b.z);
        if (npcs) for (let i = 0; i < npcs.length; i++) {
          const n = npcs[i], np = n.position; if (!np || n.hidden || n.inVehicle || n.object3D?.visible === false) continue;
          const dx = px - np.x, dz = pz - np.z; if (Math.abs(dx) > r + 0.4 || Math.abs(dz) > r + 0.4) continue;
          const d = Math.hypot(dx, dz); if (d < r + 0.34 && d > 1e-4 && Math.abs(np.y - (v.y || 0)) < 1.5) test(px + dx / d * (r + 0.34 - d), pz + dz / d * (r + 0.34 - d));
        }
      }
      if (bd < 1e-8) break;
      const d = Math.sqrt(bd), nnx = bx / d, nnz = bz / d; nx += bx; nz += bz;
      const vn = vx * nnx + vz * nnz; if (vn < 0) { impact = Math.max(impact, -vn); vx -= nnx * vn * 1.15; vz -= nnz * vn * 1.15; }
    }
    // sea, bounds and anything that is not ground (pier edges, harbour): stop dead
    const B = L.BOUNDS; nx = clamp(nx, B.x0 + 4, B.x1 - 4); nz = clamp(nz, B.z0 + 4, B.z1 - 4);
    const tr = v.track ?? 0.82, zf = v.half * 0.62;
    const wx = [tr, -tr, tr, -tr], wz = [zf, zf, -zf, -zf], g = [0, 0, 0, 0]; let bad = false;
    for (let i = 0; i < 4; i++) { const gx = nx + c2 * wx[i] + s2 * wz[i], gz = nz - s2 * wx[i] + c2 * wz[i]; g[i] = ground(gx, gz); if (g[i] < -0.3 || g[i] - (v.y || 0) > 0.55 || gz > L.SEA_Z - 0.3) bad = true; }
    if (bad) { impact = Math.max(impact, Math.hypot(vx, vz)); nx = v.x; nz = v.z; vx *= -0.1; vz *= -0.1; for (let i = 0; i < 4; i++) g[i] = st.gPrev[i]; }
    v.x = nx; v.z = nz; v.vx = vx; v.vz = vz;
    vf = vx * s2 + vz * c2;
    // kerbs: a little bump and a little speed lost
    let rise = 0; for (let i = 0; i < 4; i++) { rise = Math.max(rise, g[i] - st.gPrev[i]); st.gPrev[i] = g[i]; }
    if (rise > 0.07 && Math.abs(vf) > 1) { st.bump = 0.07; v.vx *= 0.93; v.vz *= 0.93; if (driven) { rig.addShake(0.07, 0.15); ctx.audio?.play('land'); } }
    st.bump = damp(st.bump, 0, 10, dt);
    const gy = (g[0] + g[1] + g[2] + g[3]) / 4;
    v.y = damp(v.y || 0, gy, 18, dt) + st.bump * 0.4;
    const pg = -Math.atan(((g[0] + g[1]) - (g[2] + g[3])) / 2 / (2 * zf)), rg = Math.atan(((g[0] + g[2]) - (g[1] + g[3])) / 2 / (2 * tr));
    v.accel = damp(v.accel || 0, a, 8, dt);
    const pt = pg + clamp(-v.accel * 0.014, -0.06, 0.06), rt = rg + clamp(yr * vf * 0.0075, -0.085, 0.085);
    v.pitchV = (v.pitchV || 0) + ((pt - (v.pitch || 0)) * 95 - (v.pitchV || 0) * 11) * dt; v.pitch = (v.pitch || 0) + v.pitchV * dt;
    v.rollV = (v.rollV || 0) + ((rt - (v.roll || 0)) * 70 - (v.rollV || 0) * 9.5) * dt; v.roll = (v.roll || 0) + v.rollV * dt;
    v.spin = (v.spin || 0) + vf * dt / (v.R || 0.32); v.steer = driven ? st.steer : 0;
    v.speed = Math.abs(vf); v.braking = (thr < -0.1 && vf > 0.3) || hand || (!driven && v.speed > 0.2); v.ind = 0;
    if (impact > 2 && driven) {
      rig.addShake(clamp(impact * 0.07, 0.15, 0.9), 0.35); ctx.audio?.play('thud');
      if (impact > 6 && !st.crashToast) { st.crashToast = true; toast('Crunch. The car will live. Your pride is another matter.', { kind: 'warn', secs: 3.5 }); }
      bus.emit('player:crash', { impact, vehicle: v, x: v.x, z: v.z });
    }
    return impact;
  }

  // people on crossings step out of the way (or, if they cannot, the car simply stops on them: see step())
  function shoo(v, dt) {
    const npcs = ctx.npcs?.list; if (!npcs || v.speed < 0.8) return;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), fwd = (v.vx || 0) * s + (v.vz || 0) * c, dir = Math.sign(fwd) || 1;
    const reach = v.half + 1.5 + v.speed * 0.8, now = performance.now();
    for (const n of npcs) {
      const np = n.position; if (!np || n.hidden || n.inVehicle || n.anchored || n.carried || n.object3D?.visible === false) continue;
      const dx = np.x - v.x, dz = np.z - v.z; if (dx * dx + dz * dz > (reach + 3) ** 2) continue;
      const lz = (dx * s + dz * c) * dir, lx = dx * c - dz * s;
      if (lz < v.half - 0.4 || lz > reach || Math.abs(lx) > v.wid / 2 + 0.7) continue;
      const side = Math.sign(lx) || (n.id?.length & 1 ? 1 : -1), k = 3.2 * dt;
      const tx = np.x + c * side * k, tz = np.z - s * side * k;
      if (!ctx.world?.blocked?.(tx, tz, 0.3)) { np.x = tx; np.z = tz; n._dirty = true; }
      if ((st.oiT.get(n) || 0) < now && v.speed > 2.5) { st.oiT.set(n, now + 9000); try { n.say?.(OI[(Math.random() * OI.length) | 0], 2.2); } catch {} }
    }
  }

  // ── per frame ─────────────────────────────────────────────────────────────
  const drive = {
    get active() { return !!(player.driving || player.riding); },
    update(dt) {
      const sdt = time.simDt, lf = life();
      for (const v of st.rolling) {
        if (sdt > 0) advance(v, sdt, 0, 0, false, false);
        lf?.traffic?.free?.render(v);
        if (v.speed < 0.15) { st.rolling.delete(v); park(v); }
      }
      if (player.driving) driveFrame(dt, sdt);
      else if (player.riding) rideFrame();
      else return false;
      needs.tick(time.hold ? 0 : time.paused ? dt * time.timeScale : time.worldDt, true);
      return true;
    },
    serialize() { return { car: life()?.traffic?.free?.serialize?.() ?? null, inCar: !!player.driving?.own,
      borrowed: life()?.traffic?.free?.borrowed?.(), drivingId: player.driving?.id }; },
  };
  function driveFrame(dt, sdt) {
    const v = st.v, en = player.controlsEnabled;
    const ax = en ? input.axes() : { x: 0, y: 0 };
    const hand = en && input.keys.has('Space');
    if (en && input.pressed.has('KeyF')) { requestExit(); if (!player.driving) return; }
    if (sdt > 0) {
      let thr = ax.y, steerIn = ax.x;
      if (st.exitPending) { thr = v.speed > 0.4 ? -Math.sign((v.vx || 0) * Math.sin(v.yaw) + (v.vz || 0) * Math.cos(v.yaw)) : 0; steerIn = 0; }
      advance(v, sdt, thr, steerIn, hand || st.exitPending, true);
      shoo(v, sdt);
      if (st.exitPending && v.speed < 0.4 && player.exitVehicle()) return;
    } else if (time.paused && (Math.abs(ax.y) > 0.3 || Math.abs(ax.x) > 0.3) && !st.pausedToast) {
      st.pausedToast = true;
      toast('Your car is part of the stopped moment too. Nothing turns, nothing rolls. Get out and walk, or let time go.', { kind: 'warn', secs: 5.5, icon: '⏸' });
    }
    feel.frame(v, dt, sdt, en ? ax : null);
    life()?.traffic?.free?.render(v);
    P.set(v.x, (v.y || 0) + 0.1, v.z); player.rotY = v.yaw; root.position.copy(P); root.rotation.y = v.yaw; root.visible = false;
    player.speed = v.speed; player.moving = v.speed > 0.4; player.state = 'drive';
    player.forward.set(Math.sin(v.yaw), 0, Math.cos(v.yaw));
  }
  function rideFrame() {
    player.riding.checkArrival?.();
    if (!player.riding) return;
    const b = player.riding.vehicle;
    P.set(b.x, 0.6, b.z); player.rotY = b.yaw; root.position.copy(P); root.visible = false;
    player.speed = b.speed || 0; player.moving = player.speed > 0.4; player.state = 'ride';
    player.forward.set(Math.sin(b.yaw), 0, Math.cos(b.yaw));
  }

  // ── save / load (wraps whatever serialize/load the player module has) ────
  const ser = player.serialize, ld = player.load;
  // LIFE restores route passengers. Older scripted rides supply a landing point.
  if (ser) player.serialize = () => ({ ...ser(), ...player.riding?.destination, vehicles: drive.serialize() });
  if (ld) player.load = (s) => {
    ld(s);
    const vs = s?.vehicles, free = life()?.traffic?.free; if (!vs || !free) return;
    st.rolling.clear();
    free.restoreBorrowed?.(vs.borrowed);
    free.load(vs.car);
    if (vs.inCar && free.own) player.enterVehicle(free.own);
    else if (vs.drivingId) {
      const car = life().traffic.parked.find(v=>v.id===vs.drivingId);
      if (car) player.enterVehicle(car);
    }
  };
  ctx.debug.drive = {
    state: () => { const v = player.driving; return { driving: !!v, riding: !!player.riding, to: player.riding?.to ?? null, x: v ? +v.x.toFixed(2) : +P.x.toFixed(2), z: v ? +v.z.toFixed(2) : +P.z.toFixed(2), yaw: v ? +v.yaw.toFixed(2) : +player.rotY.toFixed(2), speed: v ? +v.speed.toFixed(2) : +(player.speed || 0).toFixed(2), visible: root.visible, rolling: st.rolling.size }; },
    enterOwn: () => player.enterVehicle(life()?.traffic?.free?.own),
    exit: () => player.exitVehicle(),
    // run the real car physics for `secs` of sim time at 30 Hz with fixed inputs (headless tests are ~4 fps)
    sim(secs, thr = 0, steer = 0, hand = false) {
      const v = player.driving; if (!v) return null; let maxImpact = 0;
      for (let t = 0; t < secs; t += 1 / 30) { maxImpact = Math.max(maxImpact, step(v, 1 / 30, thr, steer, hand, true)); shoo(v, 1 / 30); }
      life()?.traffic?.free?.render(v); P.set(v.x, (v.y || 0) + 0.1, v.z);
      return { ...ctx.debug.drive.state(), maxImpact: +maxImpact.toFixed(2) };
    },
  };
  return drive;
}
