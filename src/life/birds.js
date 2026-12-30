// Birds: gull flocks (boids), perching gulls, pigeons pecking and scattering, ducks on the pond, crumbs.
import * as THREE from 'three';
import { clamp, damp, dampAngle, angDiff, TAU, dist2, nightOf } from './util.js';
import { makeCarryHandle } from './carry.js';

const GULL_N = 46, PIGEON_N = 16;

export class Birds {
  constructor(ctx, parent, env) {
    this.ctx = ctx; this.env = env; this.rnd = ctx.rng.fork(515); this.T = 0;
    this.animals = []; this.crumbs = []; this.camPos = ctx.camera.position;
    // per-kind slot counters: a bird's idx staggers its sprite animation phase in the pixel view
    this.gullSp = { N: GULL_N, used: 0 }; this.pigeonSp = { N: PIGEON_N, used: 0 }; this.drakeN = 0; this.henN = 0;
    this.gulls = []; this.pigeons = []; this.ducks = []; this.perches = []; this.flocks = [[], [], [], []];
    // Speed samples must not keep former residents alive after a roster change.
    this.threats = new WeakMap(); this.threatT = 0; this.playerKey = {};
    this.sceneInit();
  }

  // ───────────────────────────── setup ─────────────────────────────
  sceneInit() {
    const L = this.ctx.layout, rnd = this.rnd, world = this.ctx.world;
    // perches: promenade railings and lamp-post tops (the world may publish its own)
    const wp = world?.perches?.gull || world?.gullPerches;
    if (wp && wp.length) for (const p of wp) this.perches.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw ?? p.rotY ?? 0, taken: null });
    else {
      const pier = (x) => Math.abs(x + 45) < 9;
      for (let x = L.PROMENADE.x0 + 30; x < L.PROMENADE.x1 - 30; x += 9 + rnd() * 10) if (!pier(x)) this.perches.push({ x, y: 1.25, z: L.SEA_Z - 0.35, yaw: Math.PI * 0.5 + (rnd() - 0.5) * 1.4, taken: null });
      // promenade lamp posts (the world publishes them as {x,z,y,h})
      for (const l of world?.lamps || []) if (Math.abs(l.z - (L.SEA_Z - 0.7)) < 1.3 && l.h >= 4 && rnd() < 0.5) this.perches.push({ x: l.x, y: l.y + (l.h < 4.6 ? 4.64 : l.h + 0.33), z: l.z, yaw: rnd() * TAU, taken: null, lamp: true });
      if (!world?.lamps) for (let x = L.PROMENADE.x0 + 50; x < L.PROMENADE.x1 - 40; x += 36) this.perches.push({ x: x + 6, y: 4.5, z: L.SEA_Z - 4.5, yaw: rnd() * TAU, taken: null });
    }
    // gulls: three flocks + perchers
    const plan = [[0, 22], [1, 8], [2, 6], [3, 10]];
    let gi = 0;
    for (const [flock, n] of plan) for (let k = 0; k < n; k++) {
      const b = this._newBird('gull', gi++, this.gullSp);
      b.flock = flock; b.scale = 0.95 + rnd() * 0.22; b.ox = (rnd() - 0.5) * 34; b.oz = (rnd() - 0.5) * 34; b.oy = (rnd() - 0.5) * 9; b.gT = rnd() * 3; b.glide = rnd() < 0.5;
      b.flapPh = rnd() * TAU; b.flapAmp = 1; b.wing = 0; b.wing2 = 0; b.fold = 0; b.restT = 30 + rnd() * 120; b.yaw = rnd() * TAU; b.mode = 'fly';
      if (flock === 3) {
        const pr = this.perches.filter((p) => !p.taken); const p = pr[Math.floor(rnd() * pr.length)];
        if (p) { p.taken = b; b.perch = p; b.mode = 'perch'; b.x = p.x; b.y = p.y + 0.21 * b.scale; b.z = p.z; b.yaw = p.yaw; b.fold = 1; b.flapAmp = 0; }
      } else {
        const A = this._anchor(flock, 0); b.x = A.x + b.ox; b.y = A.y + b.oy; b.z = A.z + b.oz; const sp = 7 + rnd() * 2; b.vx = Math.sin(b.yaw) * sp; b.vz = Math.cos(b.yaw) * sp; b.vy = 0;
      }
      this.flocks[flock].push(b); this.gulls.push(b);
    }
    this._initPigeons(); this._initDucks();
    for (const b of this.animals) this._write(b);
  }
  _newBird(kind, id, sp) {
    const idx = sp ? sp.used++ : 0;
    const b = { id: `${kind}_${id}`, kind, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, scale: 1, sp, idx, mode: 'perch', t: 0, flock: 0, fold: 0, wing: 0, wing2: 0, flapPh: 0, flapAmp: 0, position: new THREE.Vector3(), tint: 0xffffff };
    this.animals.push(b); return b;
  }
  _anchor(f, t) {
    // returns scratch {x,y,z}
    const a = this._A || (this._A = { x: 0, y: 0, z: 0 }); const L = this.ctx.layout;
    if (f === 0) { a.x = 10 + 175 * Math.sin(0.034 * t + 0.6); a.z = L.SEA_Z + 4 + 36 * Math.sin(0.071 * t + 1); a.y = 14 + 5 * Math.sin(0.05 * t); }
    else if (f === 1) { a.x = -20 + 250 * Math.sin(0.05 * t + 2.2); a.z = L.SEA_Z - 14 + 16 * Math.sin(0.11 * t); a.y = 9 + 2.5 * Math.sin(0.13 * t); }
    else if (f === 2) { const bp = this.env.fishingBoat?.(); a.x = (bp ? bp.x : 120) + 14 * Math.sin(0.4 * t); a.z = (bp ? bp.z : 390) + 14 * Math.cos(0.4 * t); a.y = 8 + 2 * Math.sin(0.3 * t); }
    else { const c = this.pigeonC; a.x = c.x + 12 * Math.sin(0.45 * t); a.z = c.z + 12 * Math.cos(0.45 * t); a.y = 8 + 2 * Math.sin(0.2 * t); }
    return a;
  }
  _initPigeons() {
    const L = this.ctx.layout, w = this.ctx.world, rnd = this.rnd;
    // find open ground in Clock Square (the layout centre sits inside the town hall footprint)
    const sq = L.OUTDOOR_PLACES.find((p) => p.id === 'square'); const br = L.blockRect(...sq.block);
    let best = { x: sq.center.x, z: sq.center.z, score: -1 };
    if (w?.pigeonSpot) best = { ...w.pigeonSpot, score: 99 };
    else for (let x = br.x0 + 12; x < br.x1 - 10; x += 4) for (let z = br.z0 + 10; z < br.z1 - 10; z += 4) {
      let sc = 30; for (const c of w?.colliders || []) { const dx = Math.max(c.minX - x, 0, x - c.maxX), dz = Math.max(c.minZ - z, 0, z - c.maxZ); sc = Math.min(sc, Math.hypot(dx, dz)); }
      sc -= Math.hypot(x - (br.x0 + br.x1) / 2, z) * 0.02; if (sc > best.score) best = { x, z, score: sc };
    }
    this.pigeonC = { x: best.x, z: best.z, r: Math.min(10, Math.max(4, best.score - 1.5)) };
    for (let i = 0; i < PIGEON_N; i++) {
      const b = this._newBird('pigeon', i, this.pigeonSp); const a = rnd() * TAU, r = Math.sqrt(rnd()) * this.pigeonC.r;
      b.x = this.pigeonC.x + Math.cos(a) * r; b.z = this.pigeonC.z + Math.sin(a) * r; b.y = this._ground(b.x, b.z) + 0.155; b.yaw = rnd() * TAU; b.mode = 'peck'; b.t = rnd() * 3; b.fold = 1;
      b.scale = 0.9 + rnd() * 0.2; b.ph = rnd() * TAU; b.pr = 5 + rnd() * 4; b.tint = [0xb7bcc6, 0x8e95a3, 0xd6d6d2, 0x6c7380, 0xa99a8c, 0x9aa4b3][i % 6]; b.tx = b.x; b.tz = b.z; b.vx = b.vy = b.vz = 0; b.flapAmp = 0; b.flapPh = rnd() * 6;
      this.pigeons.push(b);
    }
  }
  _initDucks() {
    const L = this.ctx.layout, w = this.ctx.world, rnd = this.rnd;
    const park = L.OUTDOOR_PLACES.find((p) => p.id === 'park');
    const pd = w?.pond; this.pond = pd ? { x: pd.x, z: pd.z, rx: pd.rx ?? pd.r ?? 10, rz: pd.rz ?? pd.r ?? 10, y: pd.y ?? 0.08 } : { x: park.center.x, z: park.center.z + 4, rx: 11, rz: 8, y: 0.1 };
    const mkDuck = (drake, i, size = 1, tint = 0xffffff) => {
      const b = this._newBird('duck', i, null); b.drake = drake; b.idx = drake ? this.drakeN++ : this.henN++; b.scale = size;
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.7; b.x = this.pond.x + Math.cos(a) * this.pond.rx * r; b.z = this.pond.z + Math.sin(a) * this.pond.rz * r; b.y = this.pond.y; b.yaw = rnd() * TAU; b.mode = 'swim'; b.t = rnd() * 6; b.speed = 0.3 + rnd() * 0.3; b.tx = b.x; b.tz = b.z; b.ph = rnd() * 6; b.pitchT = 0; b.fold = 1;
      b.tint = tint; this.ducks.push(b); return b;
    };
    for (let i = 0; i < 4; i++) mkDuck(true, i); const hens = []; for (let i = 0; i < 4; i++) hens.push(mkDuck(false, 10 + i, 1, 0xa88457));
    // ducklings follow the first hen
    let prev = hens[0]; for (let i = 0; i < 3; i++) { const d = mkDuck(false, 20 + i, 0.38, 0xf0d26a); d.leader = prev; d.follow = true; d.x = prev.x - 0.5 * (i + 1); d.z = prev.z; prev = d; }
    this.hens = hens;
  }
  _ground(x, z) { const w = this.ctx.world; return w?.groundHeight ? w.groundHeight(x, z) : 0; }

  // ───────────────────────────── feeding ─────────────────────────────
  dropCrumbs(x, z, onWater) {
    const y = onWater ? (this.pond?.y ?? 0.1) + 0.02 : this._ground(x, z) + 0.02;
    for (let i = 0; i < 7; i++) {
      const c = this.crumbs.find((k) => k.t <= 0) || (this.crumbs.length < 40 ? (this.crumbs[this.crumbs.length] = { x: 0, y: 0, z: 0, t: 0, water: false }) : null); if (!c) break;
      c.x = x + (this.rnd() - 0.5) * 1.6; c.z = z + (this.rnd() - 0.5) * 1.6; c.y = y; c.t = 28; c.water = onWater;
    }
  }
  _nearestCrumb(x, z, r, water) {
    let best = null, bd = r * r;
    for (const c of this.crumbs) { if (c.t <= 0 || c.water !== water) continue; const d = dist2(x, z, c.x, c.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  // ───────────────────────────── update ─────────────────────────────
  update(dt, realDt = dt) {
    for (const b of this.animals) if (b.carried) this._carryBird(b);
    if (dt <= 0) return;
    this.T += dt; const T = this.T;
    this._threats(dt);
    this._updateGulls(dt, T);
    this._updatePigeons(dt, T);
    this._updateDucks(dt, T);
    for (const c of this.crumbs) if (c.t > 0) c.t -= dt;
  }

  _threats(dt) {
    // sample fast-moving people near the square / promenade at ~6 Hz
    this.threatT -= dt; if (this.threatT > 0) return; this.threatT = 0.16;
    const list = this.threatList || (this.threatList = []); list.length = 0;
    const pl = this.ctx.player?.position;
    const consider = (key, p, isPlayer) => {
      let rec = this.threats.get(key); if (!rec) { rec = { x: p.x, z: p.z, speed: 0 }; this.threats.set(key, rec); }
      const sp = Math.hypot(p.x - rec.x, p.z - rec.z) / 0.16; rec.x = p.x; rec.z = p.z; rec.speed = damp(rec.speed, Math.min(sp, 14), 12, 0.16);
      list.push(rec); void isPlayer;
    };
    if (pl) consider(this.playerKey, pl, true);
    const pets = this.env.pets?.(); // running cats and dogs flush pigeons too
    if (pets) for (const a of pets.all) if (a.moving && a.speed > 1.5 && Math.abs(a.x - this.pigeonC.x) < 20 && Math.abs(a.z - this.pigeonC.z) < 20) consider(a, a);
    const npcs = this.ctx.npcs?.list;
    if (npcs) {
      const c = this.pigeonC;
      for (let i = 0; i < npcs.length; i++) { const h = npcs[i]; const p = h.position || h.object3D?.position; if (!p) continue; if (Math.abs(p.x - c.x) < 30 && Math.abs(p.z - c.z) < 30) consider(h, p); else if (Math.abs(p.z - this.ctx.layout.SEA_Z) < 16) consider(h, p); }
    }
  }
  _startle(b, fromX, fromZ, delay = 0) {
    if (b.mode === 'fly' || b.mode === 'takeoff') return;
    b.startleT = delay; b.fromX = fromX; b.fromZ = fromZ; b.mode = b.kind === 'pigeon' ? 'startle' : 'startle';
  }

  // ── gulls ─────────────────────────────────────────────────────────
  _updateGulls(dt, T) {
    const rnd = this.rnd, cam = this.camPos;
    const ax = this._ax || (this._ax = [0, 0, 0, 0]), ay = this._ay || (this._ay = [0, 0, 0, 0]), az = this._az || (this._az = [0, 0, 0, 0]);
    for (let f = 0; f < 4; f++) { const a = this._anchor(f, T); ax[f] = a.x; ay[f] = a.y; az[f] = a.z; }
    const f3 = this._f3 || (this._f3 = []); f3.length = 0; for (const q of this.flocks[3]) if (q.mode === 'fly') f3.push(q);
    for (let f = 0; f < 3; f++) {
      const fl = this.flocks[f];
      for (let i = 0; i < fl.length; i++) this._flyBoid(fl[i], fl, dt, T, ax[f], ay[f], az[f]);
    }
    const pl = this.ctx.player?.position;
    for (const b of this.flocks[3]) {
      if (b.carried) continue;
      if (b.mode === 'perch') {
        b.restT -= dt;
        let scare = false; if (b.startleT !== undefined) { b.startleT -= dt; if (b.startleT <= 0) scare = true; }
        if (pl) { const d2 = dist2(b.x, b.z, pl.x, pl.z); const ps = this.threats.get(this.playerKey)?.speed || 0; if (d2 < 2.2 * 2.2 || (d2 < 6 * 6 && ps > 2.6 && Math.abs(pl.y - b.y) < 6)) { b.restT = 0; scare = true; } }
        if (b.restT <= 0 || scare) this._gullTakeoff(b, scare);
        else { b.flapAmp = 0; b.pitch = damp(b.pitch, 0, 6, dt); b.roll = 0; b.preenT = (b.preenT || 0) - dt; if (b.preenT <= 0) { b.preenT = 3 + rnd() * 8; b.look = (rnd() - 0.5) * 1.2; } b.yaw += angDiff(b.yaw, (b.perch?.yaw ?? b.yaw) + b.look) * Math.min(1, dt * 1.5); this._write(b); }
      } else if (b.mode === 'fly') {
        b.flyT -= dt; this._flyBoid(b, f3, dt, T, ax[1] + b.ox * 0.4, ay[1] + 2, az[1] + b.oz * 0.4);
        if (b.flyT <= 0) this._gullChoosePerch(b);
      } else if (b.mode === 'land') this._gullLand(b, dt, T);
    }
  }
  _gullTakeoff(b, scared) {
    const rnd = this.rnd; if (b.perch) { b.perch.taken = null; b.lastPerch = b.perch; b.perch = null; }
    b.mode = 'fly'; b.flyT = 14 + rnd() * 36; b.restT = 50 + rnd() * 140; b.startleT = undefined; b.fold = 1; b.flapAmp = 1;
    const a = rnd() * TAU; b.vx = Math.sin(a) * 3; b.vz = Math.cos(a) * 3 + 1.5; b.vy = 4.5; b.y += 0.2; b.ox = (rnd() - 0.5) * 24; b.oz = (rnd() - 0.5) * 24;
    if (scared) this.ctx.bus.emit('life:scatter', { kind: 'gull', x: b.x, z: b.z });
    // neighbours get spooked too
    for (const o of this.flocks[3]) if (o !== b && o.mode === 'perch' && dist2(o.x, o.z, b.x, b.z) < 36 && rnd() < 0.55) o.startleT = 0.1 + rnd() * 0.6;
  }
  _gullChoosePerch(b) {
    const free = this.perches.filter((p) => !p.taken); if (!free.length) { b.flyT = 8; return; }
    // prefer a perch not too far away, in front of the bird
    let best = null, bs = 1e9; for (let k = 0; k < 6; k++) { const p = free[Math.floor(this.rnd() * free.length)]; const sc = dist2(p.x, p.z, b.x, b.z) + (p === b.lastPerch ? 4000 : 0); if (sc < bs) { bs = sc; best = p; } }
    best.taken = b; b.perch = best; b.mode = 'land'; b.landT = 0;
  }
  _gullLand(b, dt, T) {
    const p = b.perch; const tx = p.x, ty = p.y + 0.21 * b.scale, tz = p.z;
    const dx = tx - b.x, dz = tz - b.z, dy = ty - b.y, dh = Math.hypot(dx, dz); const d3 = Math.hypot(dh, dy);
    b.landT += dt;
    // approach: aim a little above until close, then settle
    const aimY = dh > 7 ? ty + Math.min(4, dh * 0.3) : ty;
    const sp = clamp(dh * 0.85 + 0.8, 1.4, 7.5);
    const ux = dx / (dh || 1), uz = dz / (dh || 1);
    b.vx = damp(b.vx, ux * sp, 2.8, dt); b.vz = damp(b.vz, uz * sp, 2.8, dt); b.vy = damp(b.vy, clamp((aimY - b.y) * 1.6, -4, 4), 3, dt);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    b.yaw = dampAngle(b.yaw, dh > 0.6 ? Math.atan2(b.vx, b.vz) : p.yaw, 7, dt);
    b.pitch = damp(b.pitch, dh < 4 ? -0.35 : 0.0, 4, dt); b.roll = damp(b.roll, 0, 5, dt);
    b.flapAmp = 1; b.flapPh += dt * (dh < 5 ? 19 : 14); b.fold = damp(b.fold, dh < 1.2 ? 0.9 : 0, 6, dt);
    this._wings(b, dt);
    if (d3 < 0.16 || b.landT > 40) { b.mode = 'perch'; b.x = tx; b.y = ty; b.z = tz; b.fold = 1; b.pitch = 0; b.roll = 0; b.vx = b.vy = b.vz = 0; b.restT = 40 + this.rnd() * 160; b.look = 0; }
    this._write(b);
  }
  _flyBoid(b, flock, dt, T, tx, ty, tz) {
    const rnd = this.rnd;
    let cx = 0, cy = 0, cz = 0, avx = 0, avz = 0, sx = 0, sz = 0, sy = 0, n = 0;
    for (let j = 0; j < flock.length; j++) {
      const o = flock[j]; if (o === b) continue; const dx = o.x - b.x, dz = o.z - b.z, dy = o.y - b.y; const d2 = dx * dx + dz * dz + dy * dy;
      if (d2 > 144) continue; n++; cx += o.x; cy += o.y; cz += o.z; avx += o.vx; avz += o.vz;
      if (d2 < 9) { const k = 1 / (d2 + 0.3); sx -= dx * k; sz -= dz * k; sy -= dy * k; }
    }
    const spd0 = Math.hypot(b.vx, b.vz);
    // seek personal slot around the flock anchor
    const gx = tx + b.ox - b.x, gz = tz + b.oz - b.z, gy = ty + b.oy - b.y; const gd = Math.hypot(gx, gz) || 1;
    let ax = (gx / gd) * Math.min(gd * 0.25, 5) * 0.9, az = (gz / gd) * Math.min(gd * 0.25, 5) * 0.9;
    if (n) { ax += (cx / n - b.x) * 0.06 + (avx / n - b.vx) * 0.5; az += (cz / n - b.z) * 0.06 + (avz / n - b.vz) * 0.5; }
    ax += sx * 9; az += sz * 9;
    // keep moving: a circling bias so a lone bird never hovers
    const vmin = b.mode === 'fly' && b.flock === 3 ? 5.5 : 6.2, vmax = 9.6;
    b.vx += ax * dt; b.vz += az * dt; let sp = Math.hypot(b.vx, b.vz);
    if (sp < vmin) { const k = vmin / (sp || 1); if (sp < 0.01) { b.vx = Math.sin(b.yaw) * vmin; b.vz = Math.cos(b.yaw) * vmin; } else { b.vx *= k; b.vz *= k; } sp = vmin; } else if (sp > vmax) { b.vx *= vmax / sp; b.vz *= vmax / sp; sp = vmax; }
    const wob = Math.sin(T * 0.7 + b.idx * 1.7) * 0.6;
    const vyT = clamp((gy + sy * 3) * 0.5 + wob, -3, 3.4);
    b.vy = damp(b.vy, vyT, 1.6, dt);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const yawT = Math.atan2(b.vx, b.vz), prev = b.yaw; b.yaw = dampAngle(b.yaw, yawT, 5, dt);
    const yr = angDiff(prev, b.yaw) / Math.max(dt, 1e-3);
    b.roll = damp(b.roll, clamp(-yr * 0.55, -0.85, 0.85), 4, dt);
    b.pitch = damp(b.pitch, clamp(-b.vy / Math.max(sp, 1) * 0.9, -0.5, 0.5), 5, dt);
    // flap / glide bouts
    b.gT -= dt; if (b.gT <= 0) { b.glide = !b.glide; b.gT = b.glide ? 1.6 + rnd() * 3.2 : 1.0 + rnd() * 2.2; }
    const needFlap = b.vy > 1.2 || sp < 6.0 || b.fold > 0.2; const ampT = needFlap || !b.glide ? 1 : 0.04;
    b.flapAmp = damp(b.flapAmp, ampT, 3, dt); b.flapPh += dt * (13 + (needFlap ? 6 : 0) + (b.idx % 5) * 0.4);
    b.fold = damp(b.fold, 0, 5, dt);
    this._wings(b, dt); void spd0;
    this._write(b);
  }
  _wings(b, dt) {
    const a = b.flapAmp, ph = b.flapPh;
    b.wing = 0.1 + a * 0.62 * Math.sin(ph) + (1 - a) * 0.03;
    b.wing2 = -0.05 + a * (0.38 * Math.sin(ph - 1.0) + 0.1 * Math.sin(ph) - 0.05) - (1 - a) * 0.1; void dt;
  }

  // ── pigeons ───────────────────────────────────────────────────────
  _updatePigeons(dt, T) {
    const rnd = this.rnd, c = this.pigeonC; const list = this.threatList || [];
    // threats
    for (let k = 0; k < list.length; k++) {
      const th = list[k]; if (Math.abs(th.x - c.x) > c.r + 12 || Math.abs(th.z - c.z) > c.r + 12) continue;
      for (const b of this.pigeons) {
        if (b.mode === 'fly' || b.mode === 'startle') continue; const d2 = dist2(b.x, b.z, th.x, th.z);
        if (d2 < 1.9 * 1.9 || (d2 < 5.2 * 5.2 && th.speed > 3.0)) { this._startle(b, th.x, th.z, rnd() * 0.18); this.ctx.bus.emit('life:scatter', { kind: 'pigeon', x: b.x, z: b.z }); }
      }
    }
    let cr = null; const pf = this._pf || (this._pf = []); pf.length = 0; for (const q of this.pigeons) if (q.mode === 'fly') pf.push(q);
    for (const b of this.pigeons) {
      if (b.carried) continue;
      switch (b.mode) {
        case 'startle': {
          b.startleT -= dt; b.pitch = damp(b.pitch, -0.2, 14, dt); if (b.startleT > 0) break;
          const a = Math.atan2(b.x - b.fromX, b.z - b.fromZ) + (rnd() - 0.5) * 1.6; b.mode = 'fly'; b.fold = 1; b.vx = Math.sin(a) * 3.5; b.vz = Math.cos(a) * 3.5; b.vy = 4 + rnd() * 2; b.flyT = 8 + rnd() * 10; b.flapAmp = 1; b.y += 0.1;
          for (const o of this.pigeons) if (o !== b && o.mode !== 'fly' && o.mode !== 'startle' && dist2(o.x, o.z, b.x, b.z) < 16 && rnd() < 0.65) this._startle(o, b.x, b.z, 0.05 + rnd() * 0.25);
          break;
        }
        case 'fly': {
          b.flyT -= dt;
          this._pigeonFly(b, pf, dt, T);
          if (b.flyT <= 0) { b.mode = 'land'; const a = rnd() * TAU, r = Math.sqrt(rnd()) * c.r; b.tx = c.x + Math.cos(a) * r; b.tz = c.z + Math.sin(a) * r; }
          break;
        }
        case 'land': {
          const ty = this._ground(b.tx, b.tz) + 0.155; const dx = b.tx - b.x, dz = b.tz - b.z, dh = Math.hypot(dx, dz);
          const sp = clamp(dh * 0.8 + 0.8, 1.2, 6.5); b.vx = damp(b.vx, dx / (dh || 1) * sp, 3, dt); b.vz = damp(b.vz, dz / (dh || 1) * sp, 3, dt); b.vy = damp(b.vy, clamp((ty + (dh > 5 ? 2 : 0) - b.y) * 1.8, -4, 3), 3, dt);
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.yaw = dampAngle(b.yaw, Math.atan2(b.vx, b.vz), 6, dt);
          b.pitch = damp(b.pitch, dh < 3 ? -0.3 : 0, 4, dt); b.roll = damp(b.roll, 0, 4, dt);
          b.flapAmp = 1; b.flapPh += dt * 30; b.fold = damp(b.fold, dh < 1 ? 0.8 : 0, 6, dt); this._wings(b, dt);
          if (dh < 0.2 && Math.abs(b.y - ty) < 0.12) { b.mode = 'look'; b.t = 0.6 + rnd(); b.fold = 1; b.pitch = 0; b.roll = 0; b.vx = b.vy = b.vz = 0; b.y = ty; }
          this._write(b); break;
        }
        default: {
          // ground life: peck, walk, look
          b.t -= dt;
          if (!cr || cr.t <= 0) cr = this._nearestCrumb(c.x, c.z, 40, false);
          const gy = this._ground(b.x, b.z) + 0.155; b.y = damp(b.y, gy, 12, dt); b.fold = 1; b.flapAmp = 0;
          const target = cr ? this._nearestCrumb(b.x, b.z, 14, false) : null;
          if (target) { const dx = target.x - b.x, dz = target.z - b.z, dh = Math.hypot(dx, dz); if (dh < 0.18) {
            target.t = 0; b.mode = 'peck'; b.t = 0.8;
            this.ctx.animalCare?.meal(this.ctx.animalCare.find(b),'bread');
          } else { b.mode = 'walk'; b.tx = target.x; b.tz = target.z; b.t = 1; } }
          if (b.mode === 'peck') {
            b.ph += dt * (8 + (b.idx % 3)); const s = Math.sin(b.ph); b.pitch = damp(b.pitch, s > 0.1 ? 0.75 : 0.05, 16, dt);
            if (b.t <= 0) { b.mode = rnd() < 0.55 ? 'walk' : rnd() < 0.5 ? 'look' : 'peck'; b.t = 1 + rnd() * 3; if (b.mode === 'walk') { const a = rnd() * TAU, r = 0.8 + rnd() * 2.2; b.tx = clamp(b.x + Math.cos(a) * r, c.x - c.r, c.x + c.r); b.tz = clamp(b.z + Math.sin(a) * r, c.z - c.r, c.z + c.r); } }
          } else if (b.mode === 'look') {
            b.pitch = damp(b.pitch, -0.08, 8, dt); b.yaw += Math.sin(T * 2.3 + b.idx) * dt * 0.8;
            if (b.t <= 0) { b.mode = 'peck'; b.t = 1 + rnd() * 3; }
          } else if (b.mode === 'walk') {
            const dx = b.tx - b.x, dz = b.tz - b.z, dh = Math.hypot(dx, dz); const spd = target ? 1.5 : 0.55;
            b.yaw = dampAngle(b.yaw, Math.atan2(dx, dz), 9, dt); b.ph += dt * (9 + spd * 4); b.pitch = Math.sin(b.ph) * 0.1 - 0.02; b.y = gy + Math.abs(Math.sin(b.ph)) * 0.012;
            const st = Math.min(dh, spd * dt); b.x += dx / (dh || 1) * st; b.z += dz / (dh || 1) * st;
            if (dh < 0.12 || b.t <= -3) { b.mode = 'peck'; b.t = 1 + rnd() * 2.5; }
            else if (b.t <= 0 && !target) { b.mode = 'peck'; b.t = 1 + rnd() * 2; }
          }
          this._write(b);
        }
      }
    }
  }
  _pigeonFly(b, flock, dt, T) {
    const c = this.pigeonC, a = this._anchor(3, T);
    b.ox = Math.cos(b.idx * 1.3) * 9; b.oz = Math.sin(b.idx * 1.3) * 9; b.oy = (b.idx % 4) - 1.5;
    this._flyBoid(b, flock, dt, T, a.x, a.y, a.z); b.flapAmp = 1; b.flapPh += dt * 11; this._wings(b, dt); this._write(b); void c;
  }

  // ── ducks ─────────────────────────────────────────────────────────
  _updateDucks(dt, T) {
    const P = this.pond, rnd = this.rnd;
    for (const b of this.ducks) {
      if (b.carried) continue;
      b.t -= dt;
      if (b.follow) {
        const l = b.leader; const dx = l.x - b.x, dz = l.z - b.z, d = Math.hypot(dx, dz), want = 0.55;
        const sp = clamp((d - want) * 1.6, 0, 1.2); b.yaw = dampAngle(b.yaw, Math.atan2(dx, dz), 5, dt);
        b.x += dx / (d || 1) * sp * dt; b.z += dz / (d || 1) * sp * dt; b.ph += dt * (3 + sp * 5);
        b.pitch = damp(b.pitch, 0, 6, dt); b.roll = Math.sin(b.ph) * 0.06; b.y = P.y + 0.01 + Math.sin(b.ph * 0.7) * 0.01;
        this._writeDuck(b); continue;
      }
      let crumb = this._nearestCrumb(b.x, b.z, 13, true);
      if (crumb) { b.mode = 'swim'; b.tx = crumb.x; b.tz = crumb.z; b.t = 1; b.speed = 0.95; if (Math.hypot(crumb.x - b.x, crumb.z - b.z) < 0.3) {
        crumb.t = 0; b.mode = 'dabble'; b.t = 0.9; b.pitchT = 0.85;
        this.ctx.animalCare?.meal(this.ctx.animalCare.find(b),'bread');
      } }
      if (b.mode === 'swim') {
        if (b.t <= 0 || Math.hypot(b.tx - b.x, b.tz - b.z) < 0.5) {
          const a = rnd() * TAU, r = 0.25 + Math.sqrt(rnd()) * 0.65; b.tx = P.x + Math.cos(a) * P.rx * r; b.tz = P.z + Math.sin(a) * P.rz * r; b.t = 3 + rnd() * 8; b.speed = 0.25 + rnd() * 0.45;
          const r2 = rnd(); if (r2 < 0.2) { b.mode = 'dabble'; b.t = 2.4; b.pitchT = 0.95; } else if (r2 < 0.3) { b.mode = 'idle'; b.t = 3 + rnd() * 4; }
        }
        const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz) || 1;
        b.yaw = dampAngle(b.yaw, Math.atan2(dx, dz), 2.2, dt);
        const sp = b.speed * Math.max(0.25, Math.cos(angDiff(b.yaw, Math.atan2(dx, dz)))); b.x += Math.sin(b.yaw) * sp * dt; b.z += Math.cos(b.yaw) * sp * dt;
        b.ph += dt * (2 + sp * 4);
        b.pitch = damp(b.pitch, 0, 5, dt);
      } else if (b.mode === 'dabble') {
        b.pitch = damp(b.pitch, b.pitchT, 5, dt); b.ph += dt * 6;
        if (b.t <= 0) { b.mode = 'swim'; b.t = 0.5; }
      } else { b.pitch = damp(b.pitch, 0, 5, dt); b.yaw += Math.sin(T * 0.8 + b.idx) * dt * 0.15; b.ph += dt * 1.5; if (b.t <= 0) { b.mode = 'swim'; b.t = 0.2; } }
      // keep inside the pond
      const ex = (b.x - P.x) / (P.rx * 0.92), ez = (b.z - P.z) / (P.rz * 0.92), e = ex * ex + ez * ez;
      if (e > 1) { const k = 1 / Math.sqrt(e); b.x = P.x + (b.x - P.x) * k; b.z = P.z + (b.z - P.z) * k; }
      b.roll = Math.sin(b.ph) * 0.045; b.y = P.y + 0.012 + Math.sin(b.ph * 0.9) * 0.012 - (b.mode === 'dabble' ? 0.02 : 0);
      this._writeDuck(b);
    }
  }
  _writeDuck(b) { b.position.set(b.x, b.y, b.z); }

  // ── carrying (paused only: pick up something small and hold it) ───
  pickUp(b) {
    if (b.carried) return null; const pl = this.ctx.player; if (!pl) return null;
    const handle = makeCarryHandle(b, `the ${b.kind}`, (x) => this._finishDrop(x)); handle.dropLabel = `Put the ${b.kind} down`;
    if (b.perch) { b.perch.taken = null; b.perch = null; }
    b.carried = true; b.hold = handle; b.holdGrace = 8; b.prevMode = b.mode; b.mode = 'carried'; b.fold = 1; b.pitch = 0.2; b.roll = 0; b.vx = b.vy = b.vz = 0;
    const p = pl.position, f = pl.forward || { x: 0, z: -1 }; handle.setPosition(p.x + f.x * 0.55, (p.y || 0) + 1.05, p.z + f.z * 0.55);
    this._write(b);
    this.ctx.bus.emit('life:pickup', { animal: b });
    setTimeout(() => { if (b.carried && pl.carrying !== handle && typeof pl.carry === 'function') pl.carry(handle); }, 40);
    return handle;
  }
  _carryBird(b) {
    const pl = this.ctx.player; if (!pl) return; if (pl.carrying !== b.hold) { if (b.holdGrace > 0) { b.holdGrace--; return; } this._finishDrop(b); return; }
    b.fold = 1; b.pitch = 0.2; this._write(b);
  }
  drop(b) { if (!b.carried) return; const pl = this.ctx.player; if (pl && pl.carrying === b.hold && typeof pl.drop === 'function') pl.drop(); else this._finishDrop(b); }
  _finishDrop(b) {
    if (!b.carried) return; b.carried = false; b.hold = null;
    const rnd = this.rnd; const a = rnd() * TAU;
    if (b.kind === 'duck') { const P = this.pond; if (Math.hypot(b.x - P.x, b.z - P.z) > Math.max(P.rx, P.rz) + 1) { const an = Math.atan2(b.z - P.z, b.x - P.x); b.x = P.x + Math.cos(an) * P.rx * 0.6; b.z = P.z + Math.sin(an) * P.rz * 0.6; } b.y = P.y; b.pitch = 0; b.mode = 'swim'; b.t = 1; this._writeDuck(b); }
    else { b.mode = 'fly'; b.flyT = b.kind === 'pigeon' ? 7 : 14; b.vx = Math.sin(a) * 3.5; b.vz = Math.cos(a) * 3.5; b.vy = 4.5; b.flapAmp = 1; b.fold = 1; if (b.kind === 'gull') { b.flock = 3; b.restT = 40 + rnd() * 100; } }
    this.ctx.bus.emit('life:drop', { animal: b });
  }
  releaseAll() { for (const b of this.animals) if (b.carried) this.drop(b); }

  // ── shared write: the pixel view reads x/y/z/yaw/mode; position mirrors x/y/z for older readers ──
  _write(b) { b.position.set(b.x, b.y, b.z); }
}
