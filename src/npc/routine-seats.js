// Pavement and bench places for Routine (split out of routine.js): huddles on the pavement outside a place
// (frontage), and bench seats (benches from the world, two or three people each). Installed on Routine.prototype.
import { splitBench } from '../core/bench.js';
export const SeatMethods = {
  // Frontage loiter spots on the pavement just outside a place.
  frontage(id) {
    if (this.front.has(id)) return this.front.get(id);
    const p = this.placeObj(id) || this.L.EXTRA_PLACES?.find(q => q.id === id); const out = [];
    if (p && p.entrance) {
      const nx = Math.sin(p.facing), nz = Math.cos(p.facing); const tx = nz, tz = -nx;
      const k = this.ctx.rng.fork(id.length * 31 + 7);
      // little huddles of 2–3 on the pavement, each person facing the middle of their group
      const groups = [[-3.2, 1.6, 3], [3.4, 1.9, 3], [-7.2, 1.3, 2], [7.4, 1.5, 2], [0.2, 3.0, 2]];
      for (const [along, outw, n] of groups) {
        const cx = p.entrance.x + tx * along + nx * outw, cz = p.entrance.z + tz * along + nz * outw;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + k() * 0.8, r = 0.62 + k() * 0.12;
          const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
          out.push({ x, z, yaw: Math.atan2(cx - x, cz - z), taken: null, group: `${id}:${along}` });
        }
      }
    }
    this.front.set(id, out); return out;
  },
  claimFront(npc, id) { const f = this.frontage(id).find((s) => !s.taken); if (f) { f.taken = npc; npc.frontSpot = f; } return f; },
  releaseFront(npc) { npc.sheltering = false; if (npc.frontSpot) { npc.frontSpot.taken = null; npc.frontSpot = null; } },
  // ── benches ──────────────────────────────────────────
  benchSeats() {
    if (this._seats) return this._seats;
    const b = this.ctx.world?.benches; if (!Array.isArray(b) || !b.length) return [];
    const out = [];
    for (const [index,q] of b.entries()) {
      if (!Number.isFinite(q.x)) continue;
      for (const s of splitBench(q)) out.push({ ...s, benchIndex:index, y: q.y ?? 0, seatH: q.seatH ?? 0.45, busStop: q.busStop || null, taken: null });
    }
    return (this._seats = out);
  },
  claimBench(npc, c, r = 60, busStop = null) {
    const ps = this.ctx.player?.sitting; // not the half of the bench the player sits on
    const seats = this.benchSeats().filter((s) => !s.taken && !(ps && Math.abs(s.x - ps.x) < 0.45 && Math.abs(s.z - ps.z) < 0.45) && (busStop ? s.busStop === busStop : !s.busStop) && Math.hypot(s.x - c.x, s.z - c.z) < r);
    if (!seats.length) return null;
    seats.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
    let beside;
    if (!busStop && npc.age >= 66) {
      const company = this.benchSeats().filter(s => !s.busStop && s.taken?.age >= 66 &&
        !this.ctx.minds?.avoids?.(npc.id, s.taken.id));
      beside = seats.find(s => company.some(q => Math.hypot(q.x - s.x, q.z - s.z) < 0.7));
    }
    const s = beside || seats[Math.floor(this.rng() * Math.min(4, seats.length))]; s.taken = npc; npc.bench = s; return s;
  },
  releaseBench(npc) {
    if (!npc.bench) return;
    if (npc.bench.taken === npc) npc.bench.taken = null;
    npc.bench = null;
    if (npc.animMode === 'sit') npc.animMode = 'idle';
    npc.floorY = null;
    npc._dirty = true;
  },
};
