// Cats and dogs: wanderers with personality, car-roof perchers, dogs on leads, pet / follow / carry support.
import * as THREE from 'three';
import { makeCarryHandle } from './carry.js';
import { clamp, damp, dampAngle, angDiff, TAU, dist2 } from './util.js';
import { PetRoutes, petRadius } from './pet-route.js';
import { installPetMood } from './petmood.js';
import { yieldAtHome } from '../animals/home-yield.js';

// body proportions (metres at scale 1): hip height and joint offsets, read by the pose and carry code
const CAT = { legLen: 0.2, shoulder: [0.062, -0.015, 0.27], hip: [0.062, -0.015, 0.0], neck: [0, 0.035, 0.31], tail: [0, 0.03, -0.15], hipH: 0.215 };
const DOG = { legLen: 0.31, shoulder: [0.085, -0.03, 0.34], hip: [0.085, -0.03, 0.0], neck: [0, 0.1, 0.4], tail: [0, 0.07, -0.21], hipH: 0.345 };
function goal(a, x, z, speed) { const g = a.goalObj; g.x = x; g.z = z; g.speed = speed; a.goal = g; }
const CAT_NAMES = [['Marmalade', 0xd9843a, 0.8, 0.3], ['Soot', 0x2b2c31, 0.35, 0.6], ['Biscuit', 0xcdb08a, 0.9, 0.2], ['Pebble', 0x8b8f96, 0.5, 0.5], ['Tilly', 0xece7df, 0.7, 0.4], ['Smudge', 0x6a4a36, 0.25, 0.7], ['Duchess', 0xb7b2aa, 0.55, 0.9], ['Ginger Nut', 0xe09a4a, 0.95, 0.1]];
const DOG_SPECS = [['Hazel', 0xd8a85c, 1.0], ['Wilf', 0x24262b, 1.12], ['Pickle', 0xb5b8be, 0.62], ['Mabel', 0x6b4630, 0.95], ['Dougal', 0x8a6a45, 0.7], ['Nelly', 0xe9dcc3, 0.85], ['Gus', 0xd8a85c, 0.6], ['Bramble', 0x4a3a30, 1.05]];
// pose table: bodyY(frac of hipH), bodyPitch, headPitch, tailPitch, front world leg angle, hind world angle, legScale F, H
const POSE = {
  stand: { by: 1, bp: 0, hp: 0.05, tp: 0.25, lf: 0, lh: 0, sf: 1, sh: 1 },
  sit: { by: 0.5, bp: -0.72, hp: 0.65, tp: -0.1, lf: 0, lh: -1.3, sf: 1.2, sh: 0.8 },
  groom: { by: 0.5, bp: -0.72, hp: 1.15, tp: -0.2, lf: 0, lh: -1.3, sf: 1.2, sh: 0.8 },
  loaf: { by: 0.45, bp: 0, hp: 0.35, tp: 0.0, lf: 0, lh: 0, sf: 0.08, sh: 0.08 },
  lie: { by: 0.42, bp: 0, hp: -0.15, tp: 0.05, lf: -1.45, lh: 0, sf: 0.55, sh: 0.2 },
  sniff: { by: 0.95, bp: 0.15, hp: 0.95, tp: 0.35, lf: 0, lh: 0, sf: 1, sh: 1 },
  crouch: { by: 0.62, bp: 0.12, hp: 0.1, tp: 0.0, lf: 0, lh: 0, sf: 0.72, sh: 0.72 },
  carried: { by: 0.55, bp: -0.35, hp: 0.2, tp: -0.5, lf: 0.0, lh: 0.2, sf: 0.9, sh: 0.9 },
  air: { by: 1, bp: -0.45, hp: 0.0, tp: 0.5, lf: -0.9, lh: 0.8, sf: 1, sh: 1 },
};

export class Pets {
  constructor(ctx, parent, env) {
    this.ctx = ctx; this.env = env; this.rnd = ctx.rng.fork(733); this.T = 0;
    this.nextId = 0; this.routes = new PetRoutes(ctx);
    this.cats = []; this.dogs = []; this.all = []; this.camPos = ctx.camera.position;
    installPetMood(this, ctx); // Jev: cat stroke acceptance, dog interest (prefetched as you approach)
    this.catSp = { N: 10, used: 0 }; this.dogSp = { N: 20, used: 0 }; // the census can reserve additional places for owned dogs
    this.leads = [];
    this.pPrev = { x: 0, z: 0 }; this.pSpeed = 0; this.pVel = { x: 0, z: 0 };
    this._spawnCats(); this._spawnStrayDogs();
    for (const a of this.all) { Object.assign(a.cur, POSE[a.pose] || POSE.stand); this._write(a); }
  }

  // ───────────────────────────── creation ─────────────────────────────
  _free(x, z, r = 0.6) {
    const w = this.ctx.world; if (!w?.collide) return !this.ctx.layout.isOnRoad(x, z);
    const c = w.collide(x, z, r); return Math.hypot(c.x - x, c.z - z) < 0.05 && !this.ctx.layout.isOnRoad(x, z);
  }
  _openSpot(cx, cz, rad, onPavement = true) {
    for (let k = 0; k < 40; k++) {
      const a = this.rnd() * TAU, r = Math.sqrt(this.rnd()) * rad; const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (this._free(x, z) && (!onPavement || true)) return { x, z };
    }
    return null;
  }
  _newAnimal(kind, name, tint, size, sp) {
    const a = { id: `${kind}_${this.nextId++}`, kind, name, tint, scale: size, sp, idx: sp.used++, x: 0, y: 0, z: 0, yaw: this.rnd() * TAU, speed: 0, ph: this.rnd() * 6, t: 0, state: 'idle', pose: 'stand',
      cur: { by: 1, bp: 0, hp: 0, tp: 0, lf: 0, lh: 0, sf: 1, sh: 1 }, headYaw: 0, tailYaw: 0, tailRate: 1, wag: 0.1, tx: 0, tz: 0, position: new THREE.Vector3(), friendship: 0, followT: 0, carried: false, perch: null, jump: null, bold: 0.5, lazy: 0.4, owner: null,
      petT: 0, fleeT: 0, home: { x: 0, z: 0 }, look: null, lookT: 0, yTarget: 0, groundY: 0, small: size < 0.75 || kind === 'cat', moving: false, hold: null, goalObj: { x: 0, z: 0, speed: 0 } };
    this.all.push(a); return a;
  }
  _spawnCats() {
    const L = this.ctx.layout, rnd = this.rnd; const homes = [];
    // spread over the town: some near the high street, park, residential rows, a couple by the marina
    const picks = [['highstreet', 1], ['pubrow', 1], ['commercial', 1], ['residential', 3], ['park', 1], ['waterfront', 1]];
    for (const [type, n] of picks) { const cells = []; for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) if (L.blockType(i, j) === type) cells.push([i, j]); for (let k = 0; k < n && cells.length; k++) { const [i, j] = cells.splice(Math.floor(rnd() * cells.length), 1)[0]; const b = L.blockRect(i, j); homes.push({ x: (b.x0 + b.x1) / 2 + (rnd() - 0.5) * 40, z: (b.z0 + b.z1) / 2 + (rnd() - 0.5) * 30, type }); } }
    CAT_NAMES.forEach(([name, tint, bold, lazy], i) => {
      const h = homes[i % homes.length]; const a = this._newAnimal('cat', name, tint, 0.92 + rnd() * 0.16, this.catSp); a.bold = bold; a.lazy = lazy; a.home = h;
      const p = this._openSpot(h.x, h.z, 28) || { x: h.x, z: h.z }; a.x = p.x; a.z = p.z; a.y = this._ground(a.x, a.z); a.state = 'idle'; a.t = rnd() * 4; a.pose = 'sit'; this.cats.push(a);
    });
  }
  _spawnStrayDogs() {
    const L = this.ctx.layout, rnd = this.rnd; const pk = L.OUTDOOR_PLACES.find((p) => p.id === 'park').center, sq = L.OUTDOOR_PLACES.find((p) => p.id === 'square').center;
    const homes = [{ x: pk.x - 18, z: pk.z + 20 }, { x: sq.x + 40, z: sq.z + 10 }, { x: 0, z: 150 }, { x: -170, z: 40 }];
    for (let i = 0; i < 4; i++) {
      const [name, tint, size] = DOG_SPECS[i]; const a = this._newAnimal('dog', name, tint, size, this.dogSp); a.home = homes[i]; a.bold = 0.4 + rnd() * 0.5; a.lazy = 0.3 + rnd() * 0.5;
      const p = this._openSpot(a.home.x, a.home.z, 14) || a.home; a.x = p.x; a.z = p.z; a.y = this._ground(a.x, a.z); a.state = 'idle'; a.pose = 'stand'; a.stray = true; this.dogs.push(a);
    }
  }
  attachDogTo(npc, opts = {}) {
    if (!npc) return null; if (npc.__dog) return npc.__dog;
    const idx = 4 + this.dogs.filter((d) => d.owner).length; const spec = DOG_SPECS[(opts.spec ?? idx) % DOG_SPECS.length];
    if (this.dogSp.used >= this.dogSp.N) return null;
    const a = this._newAnimal('dog', opts.name || spec[0], opts.tint ?? spec[1], opts.size ?? spec[2], this.dogSp); a.owner = npc; a.leash = true; a.bold = 0.7; npc.__dog = a;
    const p = npc.position || npc.object3D?.position; if (p) { const q = this.routes.beside(a,p); a.x = q.x; a.z = q.z; a.y = this._ground(a.x, a.z); a.ownerPrev = { x: p.x, z: p.z, hx: 0, hz: 1 }; }
    a.leadIdx = this.leads.length; this.leads.push(a); this.dogs.push(a); this._write(a); return a;
  }
  _ground(x, z) { const w = this.ctx.world; return w?.groundHeight ? w.groundHeight(x, z) : 0; }

  // ───────────────────────────── per-frame ─────────────────────────────
  update(dt, realDt) {
    const pl = this.ctx.player?.position;
    if (pl) { this.pVel.x = (pl.x - this.pPrev.x); this.pVel.z = (pl.z - this.pPrev.z); if (dt > 0) { this.pSpeed = damp(this.pSpeed, Math.hypot(this.pVel.x, this.pVel.z) / dt, 8, dt); } this.pPrev.x = pl.x; this.pPrev.z = pl.z; }
    // carried animals follow the player even while the world is frozen
    for (const a of this.all) if (a.carried) this._carry(a);
    if (dt <= 0) return;
    this.T += dt;
    if ((this._moodT = (this._moodT || 0) - dt) <= 0) { this._moodT = 0.5; this.moodTick?.(); }
    const cam = this.camPos;
    for (const a of this.all) {
      if (a.carried || a.pursuitInactive) continue;
      const far = dist2(a.x, a.z, cam.x, cam.z) > 160 * 160;
      if (far && !a.owner) { a.farT = (a.farT || 0) + dt; if (a.farT < 0.25) continue; dt = dt; }
      const step = far ? (a.farT || dt) : dt; a.farT = 0;
      if (yieldAtHome(this.ctx,a,step)) { this._animate(a,step); this._write(a); continue; }
      if (a.kind === 'cat') this._thinkCat(a, step); else this._thinkDog(a, step);
      const intent=a.careIntent,pl=a.careThreat||this.ctx.player?.position;
      if(pl&&intent&&intent!=='idle'&&!a.jump&&!a.hidden&&a.state!=='flee'){
        const dx=pl.x-a.x,dz=pl.z-a.z,d=Math.hypot(dx,dz)||1;
        const owner=a.owner?.position,tethered=owner&&a.owner!==this.ctx.player;
        if(!tethered||Math.hypot(owner.x-a.x,owner.z-a.z)<1.8){
          a.look=pl;
          if(intent==='flee')goal(a,a.x-4*dx/d,a.z-4*dz/d,3.9);
          else if(intent==='approach'&&d>1.1)goal(a,pl.x-dx/d,pl.z-dz/d,1.55);
          else {a.goal=null;a.pose=intent==='stay'?'sit':'stand';a.yaw=dampAngle(a.yaw,Math.atan2(dx,dz),6,step);}
        }
      }
      this._move(a, step); this._animate(a, step); this._write(a);
    }
  }

  // ── cat brain ─────────────────────────────────────────────────────
  _thinkCat(a, dt) {
    const rnd = this.rnd, pl = this.ctx.player?.position; a.t -= dt; a.moving = false; a.goal = null;
    const dp = pl ? Math.hypot(pl.x - a.x, pl.z - a.z) : 99;
    if (a.petT > 0) { a.petT -= dt; a.pose = 'sit'; a.tailTarget = 0.7; a.look = pl; a.wag = 0.06; a.tailRate = 3; a.purr = true; if (a.petT <= 0) { a.purr = false; a.t = 0; a.state = a.friendship >= 1 && a.bold > 0.45 ? 'follow' : 'idle'; if (a.state === 'follow') a.followT = 35 + a.friendship * 10; } return; }
    if (a.jump) return;
    // startle: sprinting at a cat, or something big and fast nearby
    if (a.state !== 'flee' && dp < 4.5 && this.pSpeed > 4.2 && a.state !== 'perched') { a.state = 'flee'; a.fleeT = 1.6 + rnd(); const ang = Math.atan2(a.x - pl.x, a.z - pl.z) + (rnd() - 0.5) * 0.8; a.tx = a.x + Math.sin(ang) * 7; a.tz = a.z + Math.cos(ang) * 7; }
    switch (a.state) {
      case 'flee': {
        a.fleeT -= dt; goal(a, a.tx, a.tz, 4.2); if (a.fleeT <= 0) { a.state = 'idle'; a.t = 1; }
        break;
      }
      case 'follow': {
        a.followT -= dt; if (!pl || a.followT <= 0) { a.state = 'idle'; a.t = 2; break; }
        const f = this.ctx.player.forward; const bx = pl.x - (f?.x || 0) * 2.6 + Math.sin(a.idx * 2) * 1.0, bz = pl.z - (f?.z || 0) * 2.6 + Math.cos(a.idx * 2) * 1.0;
        const d = Math.hypot(bx - a.x, bz - a.z);
        if (d > 2.2) goal(a, bx, bz, clamp(d * 0.7, 0.8, 3.6)); else { a.pose = 'sit'; a.look = pl; }
        break;
      }
      case 'walk': {
        goal(a, a.tx, a.tz, a.run ? 2.2 : 0.8 + a.bold * 0.3);
        if (Math.hypot(a.tx - a.x, a.tz - a.z) < 0.35) {
          if (a.toPerch) { this._startJump(a, a.toPerch.x, a.toPerch.y, a.toPerch.z, 0.62); a.perch = a.toPerch; a.toPerch = null; a.state = 'perched'; a.t = 25 + rnd() * 60; a.pose = 'sit'; }
          else { a.state = 'idle'; a.t = 2 + rnd() * 6; a.pose = rnd() < 0.5 ? 'sit' : 'stand'; }
        }
        break;
      }
      case 'perched': {
        a.pose = a.sub || 'sit'; a.perchBusy = true;
        if (a.t <= 0) { const q = a.perch; if (q.car) q.car.catOn = null; a.perch = null; a.state = 'idle'; a.t = 1; this._startJump(a, q.x + (rnd() - 0.5) * 1.5, 0, q.z + 1.6 * (rnd() < 0.5 ? -1 : 1), 0.5); a.y = q.y; }
        else if (a.subT === undefined || (a.subT -= dt) <= 0) { const r = rnd(); a.sub = r < 0.5 ? 'sit' : r < 0.75 ? 'groom' : 'loaf'; a.subT = 4 + rnd() * 10; }
        break;
      }
      default: { // idle behaviours
        if (a.state !== 'idle') a.state = 'idle';
        const sub = a.sub || 'sit';
        a.pose = sub === 'walkpose' ? 'sit' : sub;
        if (dp < 7 && dp > 1.6 && a.bold > 0.55 && this.pSpeed < 1.2 && a.pose !== 'loaf') { a.look = pl; if (a.bold > 0.8 && dp > 2.4 && !a.shy) { goal(a, pl.x, pl.z, 0.9); a.pose = 'stand'; } }
        else if (dp < 6) a.look = pl; else a.look = null;
        if (a.t <= 0) {
          const r = rnd();
          if (r < 0.30) { a.sub = 'sit'; a.t = 3 + rnd() * 8; }
          else if (r < 0.50) { a.sub = 'groom'; a.t = 4 + rnd() * 7; }
          else if (r < 0.50 + 0.18 * (0.5 + a.lazy)) { a.sub = 'loaf'; a.t = 10 + rnd() * 25; }
          else {
            const car = (r > 0.9 && this.env.parked) ? this._nearbyCar(a) : null;
            if (car) { const roof = { car, x: car.x + Math.sin(car.yaw) * (rnd() - 0.5) * 1.2, z: car.z + Math.cos(car.yaw) * (rnd() - 0.5) * 1.2, y: this._roofY(car) }; const side = { x: car.x + Math.cos(car.yaw) * 1.6, z: car.z - Math.sin(car.yaw) * 1.6 }; a.toPerch = roof; a.tx = side.x; a.tz = side.z; a.state = 'walk'; }
            else { const p = this._openSpot(a.x, a.z, 11); if (p && Math.hypot(p.x - a.home.x, p.z - a.home.z) < 38) { a.tx = p.x; a.tz = p.z; a.state = 'walk'; a.run = false; a.sub = 'sit'; } else { a.t = 2; } }
          }
        }
      }
    }
  }
  _roofY(car) { return car.model === 'van' ? 2.12 : car.model === 'taxi' ? 1.75 : car.model === 'estate' ? 1.55 : 1.47; }
  _nearbyCar(a) {
    let best = null, bd = 22 * 22; for (const c of this.env.parked()) { const d = dist2(a.x, a.z, c.x, c.z); if (d < bd && !c.catOn) { bd = d; best = c; } } return best;
  }
  _startJump(a, x, y, z, dur) {
    const gy = y || this._ground(x, z);
    a.jump = { t: 0, dur, x0: a.x, y0: a.y, z0: a.z, x1: x, y1: gy, z1: z }; a.yaw = Math.atan2(x - a.x, z - a.z);
  }

  // ── dog brain ─────────────────────────────────────────────────────
  _thinkDog(a, dt) {
    const rnd = this.rnd, pl = this.ctx.player?.position; a.t -= dt; a.moving = false; a.goal = null; a.look = null;
    const dp = pl ? Math.hypot(pl.x - a.x, pl.z - a.z) : 99;
    if (a.petT > 0) { a.petT -= dt; a.pose = 'sit'; a.look = pl; a.wag = 0.9; a.tailRate = 14; if (a.petT <= 0) { a.t = 0; if (a.stray && a.friendship >= 1) { a.state = 'follow'; a.followT = 40 + a.friendship * 12; } } return; }
    if (a.owner) {
      this._thinkWalker(a, dt, dp);
      if (a.owner === this.ctx.player) {
        a.wag = 0.2 + a.friendship * 0.007;
        a.tailRate = 4 + a.friendship * 0.07;
      }
      return;
    }
    a.wag = 0.25; a.tailRate = 6;
    switch (a.state) {
      case 'follow': {
        a.followT -= dt; if (!pl || a.followT <= 0) { a.state = 'idle'; a.t = 2; break; }
        const f = this.ctx.player.forward; const bx = pl.x - (f?.x || 0) * 1.8 + Math.sin(a.idx) * 0.8, bz = pl.z - (f?.z || 0) * 1.8 + Math.cos(a.idx) * 0.8; const d = Math.hypot(bx - a.x, bz - a.z);
        a.wag = 0.7; a.tailRate = 11; if (d > 1.5) goal(a, bx, bz, clamp(d * 0.9, 0.9, 5.2)); else { a.pose = 'sit'; a.look = pl; }
        break;
      }
      case 'walk': {
        goal(a, a.tx, a.tz, a.run ? 3.4 : 1.2); if (Math.hypot(a.tx - a.x, a.tz - a.z) < 0.5) { const r = rnd(); a.state = r < 0.5 ? 'sniff' : r < 0.8 ? 'idle' : 'idle'; a.t = 2 + rnd() * 4; a.sub = r < 0.5 ? 'sniff' : r < 0.9 ? 'sit' : 'lie'; }
        break;
      }
      default: {
        a.state = a.state === 'sniff' ? 'sniff' : 'idle'; a.pose = a.sub === 'lie' ? 'lie' : a.sub === 'sit' ? 'sit' : a.sub === 'sniff' ? 'sniff' : 'stand';
        const w = this.dogWants?.(a, dp); // Jev's read of how interested this dog is (null: personality default)
        if (w === true || (w == null && dp < 9 && this.pSpeed < 1.5 && a.bold > 0.45 && dp > 1.5)) { a.look = pl; a.wag = 0.7; a.tailRate = 11; goal(a, pl.x, pl.z, w ? 2.2 : 1.6); a.pose = 'stand'; }
        else if (dp < 10 && w !== false) a.look = pl;
        if (a.t <= 0) { const p = this._openSpot(a.x, a.z, 16); if (p && Math.hypot(p.x - a.home.x, p.z - a.home.z) < 30) { a.tx = p.x; a.tz = p.z; a.state = 'walk'; a.run = rnd() < 0.2; } else a.t = 2; }
      }
    }
  }
  _thinkWalker(a, dt, dp) {
    const o = a.owner, op = o.position || o.object3D?.position; const hidden = o.object3D?.visible === false;
    a.wag = 0.35; a.tailRate = 7;
    if (!op) return;
    const pv = a.ownerPrev; const dx = op.x - pv.x, dz = op.z - pv.z; const ospd = dt > 0 ? Math.hypot(dx, dz) / dt : 0; a.ospd = damp(a.ospd || 0, Math.min(ospd, 8), 6, dt);
    if (a.ospd > 0.25) { pv.hx = damp(pv.hx, dx / (Math.hypot(dx, dz) || 1), 8, dt); pv.hz = damp(pv.hz, dz / (Math.hypot(dx, dz) || 1), 8, dt); }
    pv.x = op.x; pv.z = op.z;
    const dOwner = Math.hypot(op.x - a.x, op.z - a.z);
    if (dOwner > 28) { const q = this.routes.beside(a,op); this.routes.reset(a); a.x = q.x; a.z = q.z; a.y = this._ground(a.x, a.z); return; }
    if (hidden) { a.pose = dOwner < 8 ? 'sit' : 'stand'; a.look = this.lastDoorLook; return; }
    const hl = Math.hypot(pv.hx, pv.hz) || 1; const fx = pv.hx / hl, fz = pv.hz / hl;
    if (a.ospd > 0.35) {
      // trot just ahead-left of the owner, nose forward
      const tx = op.x + fx * 1.3 - fz * 0.9, tz = op.z + fz * 1.3 + fx * 0.9; const d = Math.hypot(tx - a.x, tz - a.z);
      goal(a, tx, tz, clamp(d * 1.6 + a.ospd * 0.85, 0.4, 6.2)); a.sniffT = 0;
    } else {
      // owner standing: sniff about on the lead
      a.sniffT = (a.sniffT || 0) - dt;
      if (a.sniffT <= 0) { const ang = this.rnd() * TAU, r = 0.6 + this.rnd() * 1.4; const p = this.routes.sniff(a,op,ang,r); a.tx = p.x; a.tz = p.z; a.sniffT = 2 + this.rnd() * 4; a.sub = this.rnd() < 0.5 ? 'sniff' : 'sit'; }
      const d = Math.hypot(a.tx - a.x, a.tz - a.z);
      if (d > 0.3) goal(a, a.tx, a.tz, 0.9); else a.pose = a.sub === 'sit' ? 'sit' : 'sniff';
      if (d <= 0.3 && dp < 4) a.look = this.ctx.player?.position;
    }
    // A taut lead pulls towards the owner along a clear route, never through a counter.
    if (dOwner > 2.6) goal(a, op.x, op.z, clamp(dOwner * 1.6, 2.2, 7));
  }

  // ── locomotion + pose ─────────────────────────────────────────────
  _move(a, dt) {
    const g = a.goal; const w = this.ctx.world;
    if (a.jump) {
      const j = a.jump; j.t += dt; const u = clamp(j.t / j.dur, 0, 1); const e = u * u * (3 - 2 * u);
      a.x = j.x0 + (j.x1 - j.x0) * u; a.z = j.z0 + (j.z1 - j.z0) * u; a.y = j.y0 + (j.y1 - j.y0) * e + Math.sin(u * Math.PI) * (0.3 + Math.abs(j.y1 - j.y0) * 0.5);
      a.pose = 'air'; a.moving = false; if (u >= 1) { a.jump = null; a.y = j.y1; if (a.perch?.car) a.perch.car.catOn = a; } return;
    }
    if (a.perch) { return; }
    a.speed = 0; a.moving = false;
    if (g) {
      const target = this.routes.target(a,g,dt);
      if (!target) return;
      const dx = target.x - a.x, dz = target.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.06) {
        const want = Math.atan2(dx, dz); a.yaw = dampAngle(a.yaw, want, a.kind === 'cat' ? 7 : 6, dt);
        const align = Math.max(0, Math.cos(angDiff(a.yaw, want)));
        const travel = Math.min(g.speed * align * dt, d);
        // Distant pets update less frequently. Sweep even a long tick in small steps.
        const count = Math.max(1, Math.ceil(travel / .12));
        let nx = a.x, nz = a.z;
        for (let i=0;i<count;i++) {
          nx += dx/d * travel/count; nz += dz/d * travel/count;
          if (w?.collide) { const c = w.collide(nx,nz,petRadius(a)); nx = c.x; nz = c.z; }
          const pl=this.ctx.player?.position;
          if(pl&&Math.abs(pl.y-a.y)<1.2&&Math.hypot(nx-pl.x,nz-pl.z)<.86&&
            Math.hypot(nx-pl.x,nz-pl.z)<Math.hypot(a.x-pl.x,a.z-pl.z)){nx=a.x;nz=a.z;break;}
        }
        const onRoad = this.ctx.layout.isOnRoad(nx, nz);
        if (onRoad && !a.owner && a.state !== 'follow' && !this.ctx.layout.isOnRoad(a.x, a.z)) { a.speed = 0; a.state = 'idle'; a.t = 1; a.goal = null; a.moving = false; return; }
        const actual = Math.hypot(nx-a.x,nz-a.z);
        a.speed = Math.min(actual,travel)/Math.max(dt,.001);
        a.x = nx; a.z = nz; a.moving = a.speed > .05;
        this.routes.progress(a,dt,travel,actual);
      }
    } else this.routes.reset(a);
    const gy = this._ground(a.x, a.z); a.y = damp(a.y, gy, 18, dt);
  }
  _animate(a, dt) {
    const P = a.kind === 'cat' ? CAT : DOG; const cur = a.cur; let pose = a.moving ? 'stand' : (POSE[a.pose] ? a.pose : 'stand');
    if (a.pose === 'air') pose = 'air';
    const T = POSE[pose]; const k = 9;
    cur.by = damp(cur.by, T.by, k, dt); cur.bp = damp(cur.bp, T.bp, k, dt); cur.hp = damp(cur.hp, T.hp, k, dt); cur.tp = damp(cur.tp, a.tailTarget ?? T.tp, k, dt);
    cur.lf = damp(cur.lf, T.lf, k, dt); cur.lh = damp(cur.lh, T.lh, k, dt); cur.sf = damp(cur.sf, T.sf, k, dt); cur.sh = damp(cur.sh, T.sh, k, dt);
    a.tailTarget = undefined;
    // head tracks a look target
    let hy = 0;
    if (a.look) { const lx = a.look.x - a.x, lz = a.look.z - a.z; hy = clamp(angDiff(a.yaw, Math.atan2(lx, lz)), -1.0, 1.0); }
    a.headYaw = damp(a.headYaw, hy, 7, dt);
    const stride = a.kind === 'cat' ? 0.5 : 0.85;
    if (a.moving) a.ph += (a.speed / stride) * TAU * dt * (a.speed > 2.6 ? 0.55 : 1); a.tw = (a.tw || 0) + dt * (a.tailRate || 4);
    a.wagA = damp(a.wagA ?? 0.1, a.wag ?? 0.1, 6, dt);
    a.tailYaw = Math.sin(a.tw) * a.wagA * (a.kind === 'dog' ? 1.1 : 0.55);
    a.hPulse = (a.hPulse || 0) + dt;
  }
  // the pixel view reads x/y/z/yaw/pose/speed; position mirrors x/y/z for older readers
  _write(a) { a.position.set(a.x, a.y, a.z); }

  // ───────────────────────────── player interaction ─────────────────────────────
  pet(a) {
    if (a.carried) return; a.petT = a.kind === 'cat' ? 4.2 : 3.4; a.friendship += 1; a.state = 'idle'; a.goal = null;
    const pl = this.ctx.player?.position; if (pl) a.yaw = Math.atan2(pl.x - a.x, pl.z - a.z);
    this.ctx.bus.emit('life:pet', { animal: a, kind: a.kind, name: a.name, friendship: a.friendship });
  }
  pickUp(a) {
    if (a.carried || !a.small) return null;
    const pl = this.ctx.player; if (!pl) return null;
    const handle = makeCarryHandle(a, `${a.name}`, (x) => this._finishDrop(x));
    a.carried = true; a.hold = handle; a.holdGrace = 8; a.pose = 'carried'; Object.assign(a.cur, { by: POSE.carried.by, bp: POSE.carried.bp, hp: POSE.carried.hp, tp: POSE.carried.tp, sf: 0.9, sh: 0.9, lf: 0, lh: 0.2 }); a.moving = false;
    if (a.perch) { if (a.perch.car) a.perch.car.catOn = null; a.perch = null; } a.jump = null; a.state = 'idle';
    const p = pl.position, f = pl.forward || { x: 0, z: -1 };
    handle.setPosition(p.x + f.x * 0.55, (p.y || 0) + 0.95, p.z + f.z * 0.55); this._write(a);
    this.ctx.bus.emit('life:pickup', { animal: a });
    // the player module carries whatever an action returns; make sure it happens even if a caller ignores the return value
    setTimeout(() => { if (a.carried && pl.carrying !== handle && typeof pl.carry === 'function') pl.carry(handle); }, 40);
    return handle;
  }
  drop(a) { // forced release (e.g. time resumes): go through the player so it clears its own state
    if (!a.carried) return; const pl = this.ctx.player;
    if (pl && pl.carrying === a.hold && typeof pl.drop === 'function') pl.drop(); else this._finishDrop(a);
  }
  _finishDrop(a) {
    if (!a.carried) return; a.carried = false; a.hold = null;
    a.y = this._ground(a.x, a.z); a.state = 'idle'; a.t = 1.5; a.pose = 'stand'; a.goal = null; a.petT = 0; a.sub = 'sit';
    const w = this.ctx.world; if (w?.collide) { const c = w.collide(a.x, a.z, 0.25); a.x = c.x; a.z = c.z; }
    this._write(a); this.ctx.bus.emit('life:drop', { animal: a });
  }
  _carry(a) {
    const pl = this.ctx.player; if (!pl) return;
    if (pl.carrying !== a.hold) { if (a.holdGrace > 0) { a.holdGrace--; return; } this._finishDrop(a); return; }
    a.pose = 'carried'; this._write(a);
  }
}
