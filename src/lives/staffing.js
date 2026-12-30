// Staffing: who is really behind the counter, the bell on it, and cover. In its hours a place needs someone
// rostered (when someone is off sick, caring or on a day off, the owner or a colleague comes in), and the
// till only serves when one of them is standing at it. Created by services.js and exposed as ctx.staffing:
// core/shops.js asks desk() before offering "Buy something", econ/player.js asks present() for comps.
import { SERVICES, line } from './data.js';
import { JOBS } from '../npc/jobs.js';
import { blockAt, CLOSED } from '../npc/schedule.js';

// Places with a counter where someone serves you. Cover keeps these rostered through their hours.
export const DESKS = new Set(['bakery', 'cafe', 'cornershop', 'market', 'pub', 'chippy', 'newsagent', 'gym', 'vet', 'library', 'bank', 'townhall',
  'supermarket', 'boutique', 'outfitters', 'hospiceshop', 'lifeboatshop']);
const NEAR_TILL = 4;      // metres from the till that count as "at the counter"
const NEAR_SPOT = 1.3;    // …or this close to one of the place's counter spots
const STEP = 0.25;        // cover is worked out in quarter hours
const MAX_DAY = 13;       // nobody does more than this in a day, cover included
const BUSY = new Set(['visit', 'church', 'errand', 'away', 'school', 'patient']); // commitments cover never overrides
const SOFT = new Set(['dinner', 'lunch', 'bedtime']);                             // would rather not, but will
const fmt = (h) => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const COMING = ['Coming!', 'Just a sec!', 'With you in a moment!', 'Be right there!'];

export class Staffing {
  constructor(svc) {
    this.svc = svc; this.S = svc.S; this.calls = new Map(); this.short = {}; this.lastKey = null;
    this.stats = { covers: 0, coverHours: 0, shortDays: 0, bells: 0, answered: 0 };
  }
  get ctx() { return this.S.ctx; }
  isDesk(p) { return DESKS.has(p); }
  interior(p) { return this.ctx.world?.interiors?.[p] || null; }
  anchor(p) { const it = this.interior(p); if (!it) return null; return it.till || (it.spots || []).find((s) => s.kind === 'counter') || null; }
  // standing at the counter or till (visible, inside, within a few metres)
  atCounter(n, p) {
    if (n.hidden || n.driving || n.onBus || n.at !== p || n.inside === false ||
        n.carried || n.override || n.tableRun || n._hzHold || n.despawned) return false;
    const it = this.interior(p); if (!it) return false;
    const x = n.position.x, z = n.position.z, near = (s, r) => Math.hypot(x - s.x, z - s.z) <= r;
    if (n.spot?.place === p && n.spot.kind === 'counter' && near(n.spot, NEAR_SPOT)) return true; // at their counter spot (or one beside it)
    const cs = (it.spots || []).filter((s) => s.kind === 'counter');
    if (cs.some((s) => near(s, NEAR_SPOT))) return true;
    // near the till, and the same side of any wall as the counter
    if (!it.till || !near(it.till, NEAR_TILL)) return false;
    const c = cs.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    return !c || this.clear(n.position, c);
  }
  clear(a, b) {
    const W = this.ctx.world; if (!W?.blocked) return true; const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3);
    for (let k = 1; k < n; k++) { const t = k / n; try { if (W.blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.1)) return false; } catch { return true; } }
    return true;
  }
  // on shift, at the counter, and not tied up talking to the player
  present(p) { if (this.S.ff) return this.svc.roster(p); return this.svc.roster(p).filter((n) => this.atCounter(n, p) && !n.talkingToPlayer); }
  // on shift and on the premises (in the back, or at another spot)
  onPremises(p) { return this.svc.roster(p).filter((n) => n.at === p && n.inside && !n.talkingToPlayer &&
    !n.override && !n.tableRun && !n.carried && (!n.hidden || n.backUntil) && !n._hzHold && !n.despawned); }
  opensAt(p) {
    if(this.ctx.econ?.ceased?.(p))return null;
    const E = this.S.econ(); const v = E?.nextOpen?.(p); if (v) return v;
    const d = this.svc.hoursDef(p); return d?.open ? fmt(d.open[0]) : '09:00';
  }
  // The till's state now: closed (hours or a fire) | shortage (nobody rostered for the rest of today)
  // | unstaffed (open, nobody at the counter; back = someone on the premises, backAt = rostered later) | staffed.
  desk(p) {
    const S = this.S, h = S.hour(), wd = S.wd();
    if (CLOSED.has(p)) return { state: 'closed', reason: 'fire', opensAt: null };
    if (!this.svc.hoursOpen(p, h, wd)) return { state: 'closed', reason: 'hours', opensAt: this.opensAt(p) };
    const staff = this.present(p);
    if (staff.length) return { state: 'staffed', staff };
    const v = SERVICES[p] ? this.svc.compute(p) : null;
    if (v && !v.open) {
      const later = this.laterToday(p, h);
      return later == null ? { state: 'shortage', reason: v.reason } : { state: 'unstaffed', back: false, backAt: fmt(later) };
    }
    const call = this.calls.get(p); const coming = call && call.until > S.now() && this.onPremises(p).includes(call.npc) ? call.npc : null;
    return { state: 'unstaffed', back: this.onPremises(p).length > 0, coming };
  }
  // the earliest time later today someone is rostered at p (null = nobody)
  laterToday(p, h) {
    let best = null;
    for (const n of this.svc.staffBy.get(p) || []) {
      if (!this.canWork(n)) continue;
      for (const b of n.plan) if (b.kind === 'work' && b.place === p && b.e > h && (best == null || Math.max(b.s, h) < best)) best = Math.max(b.s, h);
    }
    return best;
  }
  // The bell on the counter: the nearest colleague on the premises comes through. {coming: npc|null}
  ring(p) {
    if (CLOSED.has(p) || !this.svc.hoursOpen(p,this.S.hour(),this.S.wd())) return { coming: null };
    const pending = this.calls.get(p);
    if (pending && pending.until > this.S.now() && this.onPremises(p).includes(pending.npc) &&
        !this.atCounter(pending.npc,p)) return { coming: pending.npc };
    const S = this.S; this.stats.bells++;
    const a = this.anchor(p); const d = (n) => (a ? Math.hypot(n.position.x - a.x, n.position.z - a.z) : 0);
    const cands = this.onPremises(p).filter((n) => !this.atCounter(n, p)).sort((x, y) => d(x) - d(y));
    for (const n of cands) {
      let ok = false; try { ok = !!this.ctx.npcs?.toCounter?.(n.id, p); } catch (e) { console.warn('[lives] toCounter', e); }
      if (!ok) continue;
      this.calls.set(p, { npc: n, until: S.now() + 600 }); this.stats.answered++;
      try { n.say?.(COMING[Math.floor(S.rng() * COMING.length)], 2.5); } catch {}
      S.log('bell', `${n.name} came to the counter at ${this.svc.name(p)} (the player rang)`, { npc: n.id, place: p });
      return { coming: n };
    }
    return { coming: null };
  }
  // ── cover ────────────────────────────────────────────────
  // From services.refresh() every 10 game minutes: once an hour (or when someone's day just changed) make sure
  // every desk has someone rostered for the rest of its hours today.
  tick(force) {
    const S = this.S; if (!S.list.length) return;
    const key = `${S.day()}|${Math.floor(S.hour())}`;
    if (!force && key === this.lastKey) return; this.lastKey = key;
    for (const p of DESKS) if (SERVICES[p]) { try { this.coverPlace(p); } catch (e) { console.warn('[lives] cover', p, e); } }
  }
  // The first day in the coming week the place should be open but none of its people work (a lone worker's
  // rest day, rota gaps), from ctx.lives.offOn; services.hiring() takes someone on up front. null = covered.
  unmannedDay(p) {
    const S = this.S, offOn = S.ctx.lives?.offOn, d = this.svc.hoursDef(p); if (!offOn || !d?.open) return null;
    const emp = this.svc.staffBy.get(p) || [];
    for (let day = S.day() + 1; day <= S.day() + 7; day++) {
      const wd = (day - 1) % 7; if (d.shut?.includes(wd)) continue;
      if (!emp.some((n) => { const o = offOn(n.id, day); return o?.works && (!o.off || o.off === 'half'); })) return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][wd];
    }
    return null;
  }
  canWork(n) {
    const L = n.life, T = L?.today; if (!L || !n.plan || n.age < 16) return false;
    return !T.off && !T.sick && !T.caring && !T.patient && !L.hospital && !L.collapsed && L.health >= 0.55 && !(n.override && n.override.type !== 'goTo');
  }
  works(n, p, t) { const b = blockAt(n.plan, t); return !!b && b.kind === 'work' && b.place === p; }
  coverPlace(p) {
    if (CLOSED.has(p)) return;
    const S = this.S, wd = S.wd(), h0 = S.hour();
    const emp = (this.svc.staffBy.get(p) || []).filter((n) => this.canWork(n));
    const runs = []; let run = null;
    for (let t = Math.floor(h0 / STEP) * STEP; t < 24; t += STEP) {
      const m = Math.max(h0, t + STEP / 2);
      const gap = this.svc.hoursOpen(p, m, wd) && !emp.some((n) => this.works(n, p, m));
      if (gap) { if (run && Math.abs(run[1] - t) < 1e-6) run[1] = t + STEP; else runs.push(run = [Math.max(h0, t), t + STEP]); }
    }
    for (let [a, b] of runs) {
      let miss = null; // a stretch nobody can do (e.g. everyone's at the school gate): skip it, cover what follows
      while (b - a > 0.05) {
        const c = this.pickCover(p, emp, a, b);
        if (!c) { if (!miss) miss = [a, a]; a = Math.min(b, a + STEP); miss[1] = a; continue; }
        if (miss) { this.noCover(p, miss[0], miss[1]); miss = null; }
        this.cover(c.n, p, a, c.e); a = c.e;
      }
      if (miss) this.noCover(p, miss[0], miss[1]);
    }
  }
  // the best colleague for [a, b): free (no commitments), hours left today, ideally already on either side of it
  pickCover(p, emp, a, b) {
    let best = null;
    for (const n of emp) {
      let e = b, soft = 0;
      for (const blk of n.plan) {
        if (blk.e <= a || blk.s >= e) continue;
        if (BUSY.has(blk.kind) || blk.act === 'collect' || blk.act === 'caring') { if (blk.s <= a + 0.01) { e = a; break; } e = Math.min(e, blk.s); }
        else if (SOFT.has(blk.act)) soft++;
      }
      const worked = n.plan.reduce((s, blk) => s + (blk.kind === 'work' && blk.place === p ? blk.e - blk.s : 0), 0);
      e = Math.min(e, a + Math.max(0, MAX_DAY - worked));
      if (e - a < Math.min(0.5, b - a - 0.01)) continue;
      const adj = (this.works(n, p, a - 0.05) ? 3 : 0) + (this.works(n, p, e + 0.05) ? 2 : 0);
      const asleep = blockAt(n.plan, a)?.kind === 'sleep' ? 1 : 0;
      const score = (e - a) + adj - soft * 0.5 - asleep;
      if (!best || score > best.score) best = { n, e, score };
    }
    return best;
  }
  cover(n, p, a, e) {
    const S = this.S, job = JOBS[n.jobKey], h = S.hour();
    const s = a > h + 0.3 && !this.works(n, p, a - 0.05) ? a - 0.2 : Math.max(a, h + 0.02); // a little early to walk in
    S.replan(n, s, e, 'work', p, { act: 'covering', cover: true, ...(job?.tag ? { tag: job.tag } : null) });
    if (n.override?.econErrand && !S.ff) { try { n.setOverride(null); } catch {} } // drop the shopping, there's a shift to do
    this.stats.covers++; this.stats.coverHours += e - s; this.svc.dirty = true;
    const name = this.svc.name(p);
    S.log('cover', `${n.name} is covering at ${name} ${fmt(s)}–${fmt(e)}`, { npc: n.id, place: p, from: +s.toFixed(2), to: +e.toFixed(2) });
    S.remember(n, line(S.rng, 'cover', { place: name }), { priority: 'low', kind: 'career' });
    S.emit('lives:cover', { npc: n.id, placeId: p, from: fmt(s), to: fmt(e) });
  }
  noCover(p, a, b) {
    const S = this.S, k = `${S.day()}`, was = this.short[p];
    this.short[p] = { day: S.day(), a, b, from: fmt(a), to: fmt(b) }; // services.hiring() takes someone on if this keeps happening
    if (was?.day === S.day()) return;
    this.stats.shortDays++;
    S.log('short', `${this.svc.name(p)} has nobody to cover ${fmt(a)}–${fmt(b)}: closed, staff shortage`, { place: p, day: k });
  }
  debug() { return { stats: this.stats, short: this.short, desks: Object.fromEntries([...DESKS].map((p) => { const d = this.desk(p); return [p, `${d.state}${d.staff ? ` (${d.staff.map((n) => n.first).join(', ')})` : ''}${d.opensAt ? ` till ${d.opensAt}` : ''}${d.backAt ? ` back ${d.backAt}` : ''}`]; })) }; }
}
