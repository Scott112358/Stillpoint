// Fire state for emergency dispatch (PHONES, round 4) and the story's bakery fire: a fire burns, the crew's hose
// douses it and it dies down (intensity, water, out/outT, smoke puffs). Advanced on SIM time only: a frozen fire
// stays as it is. State only: the pixel view reads `fires` (and the extra fields below) to draw flames and smoke.
// Fields per fire (all kept; later additions marked +): slot, x, z, y, size, intensity 0..1, water {x,y,z}|null, out,
// outT, seed, puffs[{age,x,z,y}], smokeT, id, douse; + placeId (the building it is in, or null), + kind
// ('building'|'open'), + story (story event id or null), + rect {minX,maxX,minZ,maxZ} (that building's footprint),
// + door {x,z}, + age (sim s burning), + burnOut (sim s before it dies down by itself with no crew), + startedAt (game s).
// A burning building is CLOSED (a hazard): `closed(placeId)` while it burns and for `reopenAfter` game seconds after
// it is out; NPC routines, plans and pathing avoid it (npc/hazard.js), so LIVES/ECON see it shut. Bus: `life:fire
// {state:'start'|'out'|'reopen', placeId, x, z, id, story}`.
const MAXF = 3, SM = 16;

export class FireFx {
  constructor(ctx) { this.ctx = ctx; this.fires = []; this.T = 0; this.rnd = ctx.rng.fork(5150); this.closures = new Map(); }
  // Keep the incident, not the particle pool, crew or vehicle references.
  serialize() {
    return [...this.closures.values()].map(({ fire: f, until }) => {
      const { placeId, x, z, size, id, story, age, intensity, burnOut, reopenAfter, startedAt, out, outAt, outT } = f;
      return { placeId, x, z, size, id, story, age, intensity, burnOut, reopenAfter, startedAt, out, outAt, outT, until: out ? until : null };
    });
  }
  reset() {
    const dispatch = this.ctx.life?.dispatch;
    for (const job of dispatch?.jobs || []) if (job.fire || job.service === 'fire') {
      dispatch._release(job);
      job.stage = 'done';
    }
    this.closures.clear();
    this.fires.length = 0;
    this.ctx.bus.emit('life:fireReset');
  }
  restore(records) {
    if (!Array.isArray(records)) return;
    const now = this.ctx.time.worldSeconds;
    for (const r of records) {
      const pl = this.ctx.layout.place(r?.placeId);
      if (!pl || !Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
      // An extinguished building no longer needs a live fire slot.
      if (r.out) {
        if (!(r.until > now)) continue;
        const f = { ...r, kind: 'building', door: pl.entrance, outAt: r.outAt ?? r.until - r.reopenAfter };
        this.closures.set(pl.id, { fire: f, until: r.until });
        this.emit('start', f, pl.id, true);
      } else {
        const fire = this.start(r.x, r.z, { ...r, restored: true });
        if (fire) this.ctx.life?.dispatch?.request?.({ service: 'fire', at: fire, fire, reason: 'fire' });
      }
    }
  }
  // A new fire at (x,z) (base height y), size ~1 (a room) to 2 (a shopfront). Returns a handle.
  // o: { y, size, id, placeId, story, burnOut (sim s), reopenAfter (game s) }
  start(x, z, o = {}) {
    let slot = -1; for (let i = 0; i < MAXF; i++) if (!this.fires.some((f) => f.slot === i)) { slot = i; break; }
    if (slot < 0) return null;
    const f = { slot, x, z, y: o.y ?? 0.15, size: o.size ?? 1.2, intensity: 1, water: null, out: false, seed: this.rnd() * 100, puffs: [], smokeT: 0, id: o.id || `fire_${slot}_${Math.round(x)}_${Math.round(z)}` };
    for (let k = 0; k < SM; k++) f.puffs.push({ age: k * (6 / SM), x: 0, z: 0, y: 0 });
    const pl = o.placeId !== undefined ? (o.placeId ? this.ctx.layout?.place?.(o.placeId) : null) : this.placeAt(x, z);
    f.placeId = pl?.id || null; f.kind = f.placeId ? 'building' : 'open'; f.story = o.story || null; f.age = 0;
    f.burnOut = o.burnOut ?? 900; f.reopenAfter = o.reopenAfter ?? 4 * 3600; f.startedAt = this.ctx.time?.worldSeconds ?? 0;
    if (pl) { f.rect = { minX: pl.x - pl.w / 2, maxX: pl.x + pl.w / 2, minZ: pl.z - pl.d / 2, maxZ: pl.z + pl.d / 2 }; f.door = pl.entrance ? { x: pl.entrance.x, z: pl.entrance.z } : null; }
    this.fires.push(f);
    if (f.placeId) this.closures.set(f.placeId, { fire: f, until: Infinity });
    if (o.restored) Object.assign(f, { age: o.age, intensity: o.intensity, startedAt: o.startedAt });
    this.emit('start', f, f.placeId, !!o.restored);
    return f;
  }
  // the building whose footprint holds (x,z), or whose door is within 6 m
  placeAt(x, z) {
    const L = this.ctx.layout; if (!L) return null; let best = null, bd = 6;
    for (const p of [...(L.PLACES || []), ...(L.RESIDENCES || [])]) {
      if (!p.w || !p.d || p.center) continue;
      if (Math.abs(x - p.x) <= p.w / 2 + 0.5 && Math.abs(z - p.z) <= p.d / 2 + 0.5) return p;
      const e = p.entrance; if (e) { const d = Math.hypot(e.x - x, e.z - z); if (d < bd) { bd = d; best = p; } }
    }
    return best;
  }
  emit(state, f, placeId = f?.placeId, restored = false) { try { this.ctx.bus?.emit(restored ? 'life:fireRestore' : 'life:fire', { state, restored, placeId, x: f?.x, z: f?.z, id: f?.id, story: f?.story || null, fire: f }); } catch {} }
  // Point the hose at the fire from (x,y,z), or null to stop.
  hose(f, from) { if (f) f.water = from ? { x: from.x, y: from.y ?? 2.4, z: from.z } : null; }
  stop(f) { if (!f) return; const i = this.fires.indexOf(f); if (i >= 0) this.fires.splice(i, 1); }
  // is this place shut because of a fire (burning, or out less than reopenAfter game seconds ago)?
  closed(placeId) { const c = placeId && this.closures.get(placeId); return !!c && (this.ctx.time?.worldSeconds ?? 0) < c.until; }
  closedUntil(placeId) { return this.closures.get(placeId)?.until ?? 0; }
  // a burning fire within r (+ its size) of (x,z), or null
  hazardAt(x, z, r = 6) { for (const f of this.fires) if (!f.out && Math.hypot(f.x - x, f.z - z) < r + f.size * 2) return f; return null; }
  // sim time only; dt = 0 while paused
  update(dt) {
    if (this.closures.size) { const now = this.ctx.time?.worldSeconds ?? 0; for (const [id, c] of this.closures) if (now >= c.until) { this.closures.delete(id); this.emit('reopen', c.fire, id); } }
    if (!this.fires.length || dt <= 0) return;
    this.T += dt;
    for (const f of this.fires.slice()) {
      f.age = (f.age || 0) + dt;
      if (f.water && f.intensity > 0) f.intensity = Math.max(0, f.intensity - dt * (f.douse ?? 0.035));
      else if (!f.water && f.burnOut && f.age > f.burnOut && f.intensity > 0) f.intensity = Math.max(0, f.intensity - dt * 0.01); // nobody came: it burns itself out
      if (f.intensity <= 0 && !f.out) {
        f.out = true; f.outT = 0; f.outAt = this.ctx.time?.worldSeconds ?? 0;
        const c = f.placeId && this.closures.get(f.placeId); if (c && c.fire === f) c.until = (this.ctx.time?.worldSeconds ?? 0) + f.reopenAfter;
        this.emit('out', f);
      }
      if (f.out) { f.outT += dt; if (f.outT > 14) { this.stop(f); continue; } }
      const S = f.size; // smoke puffs drift up and respawn round the seat of the fire
      for (const p of f.puffs) { p.age += dt; if (p.age > 6) { p.age -= 6; p.x = (this.rnd() - 0.5) * 0.8 * S; p.z = (this.rnd() - 0.5) * 0.8 * S; } }
    }
  }
  near(x, z, r = 30) { for (const f of this.fires) if (Math.hypot(f.x - x, f.z - z) < r) return f; return null; }
}
