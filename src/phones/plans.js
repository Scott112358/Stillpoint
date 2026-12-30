import {meetingHazard} from './meeting-hazards.js';
// Commitments: what the player and the townsfolk have actually agreed (by text, on the phone, from a phone box or face
// to face; npc/promises-talk.js makes them). Each one is kept in the world:
//   agreed  → (leave early enough to walk there) → travel → waiting (patience by personality) → met | stood up
// or cancelled beforehand (sick, a fire, stuck at work), all on game time, so the stopped world stops them too.
// Movement uses the npc API only (ctx.npcs.setOverride: a goTo, then an idle override that the routine can't
// re-plan over). Off screen, a late walker is moved on along their own path ("abstract" travel, like routine walkers).
// The words, memories and relationship changes are in plans-life.js. Saved with the phones save.
import { PlanLife } from './plans-life.js';
import { plansDebug } from './plans-debug.js';
import { visitSeat } from '../npc/visit.js';
import { CLOSED } from '../npc/schedule.js';

const OPEN = new Set(['agreed', 'travel', 'waiting', 'met']);
const DAY = 86400;
const clockOf = (at) => { const m = Math.round((at % DAY) / 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayLabel = (at, now) => { const d = Math.floor(at / DAY) - Math.floor(now / DAY); return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : d < 7 ? WEEK[Math.floor(at / DAY) % 7] : `in ${d} days`; };

export class Plans {
  constructor(ctx, P, net, log) {
    this.ctx = ctx; this.P = P; this.net = net; this.log = log;
    this.recs = []; this.past = []; this.seq = 0;
    // `history` is callable (history(n) → finished-plan rows for the phone / HUD) and still reads as the array of finished
    // records (`.some`, spread, `.length`) for older callers (plans-life greetFor, npc/promises-talk); the raw array is `past`
    const self = this;
    this.history = new Proxy(function history(n) { return self.historyView(n); }, {
      get(t, k) { const a = self.past, v = a[k]; return typeof v === 'function' ? v.bind(a) : v; },
      has(t, k) { return k in self.past; },
    });
    this.stats = { made: 0, met: 0, late: 0, stoodUp: 0, cancelled: 0, npcFailed: 0, playerCancelled: 0, caughtUp: 0 };
    this.life = new PlanLife(ctx, P, net, log, this);
  }
  get now() { return this.ctx.time.worldSeconds; }
  // the normal clock rate: ui/waituntil.js raises timeScale while you wait, but walk times are planned at the normal rate
  get scale() { return this.ctx.ui?.waitBaseScale || this.ctx.time.timeScale || 20; }
  npc(id) { return this.ctx.npcs?.get?.(id) || null; }
  openFor(id) { return this.recs.filter((r) => r.npc === id && OPEN.has(r.state)); }
  describe(r) {
    const when = r.kind === 'wait' ? '' : `${dayLabel(r.at, this.now)} at ${clockOf(r.at)}`;
    const st = { agreed: '', travel: ' (you are on your way there now)', waiting: ' (you are there now, waiting for them)', met: ' (they came; you are together now)' }[r.state] || '';
    return r.kind === 'wait' ? `you said you'd wait for them ${r.place.name}${st}` : `meeting them ${/^(in|on|outside|near|where)\b/.test(r.place.name) ? r.place.name : `at ${r.place.name}`} ${when} (agreed ${r.via === 'face' ? 'face to face' : r.via === 'text' ? 'by text' : 'on the phone'})${st}`;
  }
  // spec: { kind:'meet'|'wait', place:{id,name,kind,venue,outdoor,x,z}, at, now, minutes }; o: { via, by }
  make(npcId, spec, o = {}) {
    const n = this.npc(npcId); if (!n || !spec?.place) return null;
    for (const r of this.openFor(npcId)) this.finish(r, 'replaced', true); // one open plan per person: a wait and a meet would fight over them
    let kind = spec.kind || 'meet';
    // "meet me at the pub now", and they're already at the door: wait there. ("come here" to someone near you: they walk over instead)
    if (kind === 'meet' && spec.now && !spec.place.venue && spec.place.id !== 'here' && Math.hypot(n.position.x - spec.place.x, n.position.z - spec.place.z) < 12) kind = 'wait';
    const r = { id: `pl${++this.seq}`, npc: npcId, name: n.name, kind, place: { ...spec.place }, at: Math.max(this.now, spec.at ?? this.now), made: this.now, via: o.via || 'face', by: o.by || 'player', state: 'agreed', day: this.ctx.time.day };
    r.patience = this.life.patience(n, r);
    if (kind === 'wait') { r.until = this.now + (spec.minutes || 20) * 60; r.state = 'waiting'; r.place = { ...r.place, x: n.position.x, z: n.position.z }; this.hold(r, n, { type: 'idle', plan: r.id }); r.arrivedAt = this.now; r.left = false; }
    else this.lead(r, n);
    this.recs.push(r); this.stats.made++;
    this.log(`PLAN ${r.id} ${n.name}: ${this.describe(r)} [${r.via}, by ${r.by}]${r.leaveAt ? ` leave ${clockOf(r.leaveAt)}` : ''}`);
    if (kind === 'meet' && r.place.id !== 'here' || kind === 'meet' && r.at - this.now > 600) this.ctx.ui?.setWaypoint?.({ x: r.place.x, z: r.place.z, name: `${n.first} · ${r.place.name.replace(/^(in|outside|on) /, '')}`, id: r.id });
    this.life.agreed(r, n);
    this.ctx.bus.emit('phones:plan', { id: r.id, npc: npcId, state: r.state, kind: r.kind, place: r.place.id, at: r.at, via: r.via });
    return r;
  }
  // the walk from where they are to a place: path length (m) and game seconds on foot. npc/promises-eta.js uses this
  // too, so what they promise ("be there in 25 minutes") is what lead() and the off-screen catch-up deliver
  estimate(n, place) {
    const L = this.ctx.layout, p = n.position; let len = 0;
    try { const path = L.findPath(p.x, p.z, place.x, place.z); let q = p; for (const w of path) { len += Math.hypot(w.x - q.x, w.z - q.z); q = w; } len += Math.hypot(place.x - q.x, place.z - q.z); } catch { len = 0; }
    if (!len) len = Math.hypot(p.x - place.x, p.z - place.z) * 1.35;
    return { dist: Math.round(len), game: (len / (n.walkSpeed || 1.2)) * this.scale };
  }
  // when to set off: walking time along the real path (capped; off-screen walkers catch up), plus five minutes
  lead(r, n) {
    const { dist, game } = this.estimate(n, r.place);
    r.dist = dist; r.leaveAt = r.at - Math.min(game * 1.1, 2700) - 300; r.leadT = this.now;
  }
  hold(r, n, task) { this.ctx.npcs.setOverride(n.id, task); r._ov = n.override; n._promise = r.id; }
  // a pub / café / bakery with seats: they go in and sit (or stand at the bar) through their own routine, not at the door
  indoors(r) { return r.kind === 'meet' && !!r.place.venue && !!this.ctx.world?.interiors?.[r.place.id]?.spots?.length; }
  divertIn(r, n, hours) { this.P.divert(n.id, r.place.id === 'pub' ? 'pub' : 'eat', r.place.id, Math.max(0.3, hours), 'meeting the stranger'); r.diverted = true; r.divertT = this.now; }
  release(npcId, why = 'released') { for (const r of this.openFor(npcId)) this.finish(r, why); }
  cancelByPlayer(npcId, via) { const rs = this.openFor(npcId); for (const r of rs) { this.life.playerCancelled(r); this.finish(r, 'playerCancelled'); } return rs.length; }
  finish(r, result, quiet = false) {
    if (!OPEN.has(r.state)) return; r.state = 'done'; r.result = result; r.endT = this.now;
    const n = this.npc(r.npc);
    if (n) {
      if(n.spot?.plan===r.id){
        this.ctx.npcMind?.sys?.routine?.releaseSpot(n);
        if(n.inside)n.spot={kind:'stand',place:n.at,x:n.position.x,z:n.position.z};
        n.settled=false;
      }
      if (n.override && n.override === r._ov) this.ctx.npcs.setOverride(n.id, null); if (n._promise === r.id) n._promise = null;
      if (r.diverted && result !== 'met' && result !== 'replaced' && result !== 'reloaded') this.P.divert(n.id, 'home', n.home, 0.75, 'off home'); // out of the pub they were waiting in
    }
    if (this.ctx.ui?.waypoint?.id === r.id) this.ctx.ui.setWaypoint?.(null);
    this.recs.splice(this.recs.indexOf(r), 1); r._ov = null;
    this.past.push(r); if (this.past.length > 40) this.past.shift();
    if (!quiet) this.log(`PLAN ${r.id} ${r.name}: ${result}`);
    this.ctx.bus.emit('phones:plan', { id: r.id, npc: r.npc, state: 'done', result });
  }
  // ── the clock ──
  update(dt) {
    if (!this.recs.length || !(this.ctx.time.worldDt > 0)) return; // frozen with the world (and held by menus)
    for (const r of [...this.recs]) { try { this.step(r); } catch (e) { console.warn('[plans]', e); this.finish(r, 'error'); } }
  }
  step(r) {
    const n = this.npc(r.npc), now = this.now; if (!n) return this.finish(r, 'gone');
    if(n.life?.dead||n.despawned)return this.finish(r,'gone');
    if(r.state!=='agreed'&&r.kind==='meet'&&(CLOSED.has(r.place.id)||n.override?.hazard)){
      if(r.state==='met')return this.finish(r,'met');
      return this.life.cancel(r,n,meetingHazard(this.ctx,r.place,n)||'closed');
    }
    const late = now > r.at + r.patience;
    if (r.state === 'agreed') {
      if (late) return this.life.lapsed(r, n);                     // a big time jump (sleep): settle it in the abstract
      const pp = this.ctx.player?.position; if (pp && Math.hypot(pp.x - r.place.x, pp.z - r.place.z) < 15) r.nearT = now; // were you at the spot (for lapsed)
      if (now - r.leadT > 600) this.lead(r, n);
      this.life.remind(r, n);
      if (now >= r.leaveAt && !n.talkingToPlayer) {
        const why = this.life.cantGo(r, n);
        if (why) return this.life.cancel(r, n, why);
        if(this.life.workLeft(n)<=0)this.depart(r,n);
      }
      return;
    }
    if ((r.state === 'travel' || r.state === 'waiting') && this.life.down(r, n)) return; // taken ill or into hospital on the way
    if (r.state === 'travel') {
      if (n.override !== r._ov) { if (!this.life.interrupted(r, n)) return; }
      else if (r._ov.done) return this.arrive(r, n);
      else if (!n.talkingToPlayer && !n.chatWith && !n.nav.pending && (!n.nav.path || n.nav.arrived) && now - (r.redepartT || 0) > 60) { r.redepartT = now; this.depart(r, n); return; } // a chat or a talk stopped the walk: set off again
      if (!this.indoors(r)&&this.life.present(r, n, 7) && r.at - now < 2400 && Math.hypot(n.position.x - r.place.x, n.position.z - r.place.z) < 12) return this.met(r, n);
      this.catchUp(r, n);
      // no headway (a crowd at the door, a barrier the walker gave up on): close enough counts as there
      const d = Math.hypot(n.position.x - r.place.x, n.position.z - r.place.z);
      if (r.bestD == null || d < r.bestD - 1) { r.bestD = d; r.bestT = now; }
      else if (now - r.bestT > 240 && d < (this.indoors(r)?2:10) && !n.chatWith && !n.talkingToPlayer) return this.arrive(r, n);
      if (late) return this.life.npcFailed(r, n);
      return;
    }
    if (r.state === 'waiting') {
      if (n.override !== r._ov && !this.life.interrupted(r, n)) return;
      if (r.kind === 'wait') return this.life.waitStep(r, n);
      if (r.entering && r._ov?.done&&!n.talkingToPlayer) this.sitDown(r, n);
      if (this.life.present(r, n, 10)) return this.met(r, n);
      if (now >= r.at + r.patience * 0.5 && !r.pinged && (!r.arrivedText || now - r.arrivedText > 900)) this.life.where(r, n); // the later "still waiting"
      if (late) return this.life.stoodUp(r, n);
      return;
    }
    if (r.state === 'met') return this.life.together(r, n);
  }
  depart(r, n) {
    const door=this.indoors(r)&&this.ctx.world?.doorOf?.(r.place.id);
    const {x,z}=door||r.place;
    this.hold(r, n, { type: 'goTo', x, z, plan: r.id });
    if (r.state !== 'travel') { r.state = 'travel'; r.departT = this.now; r.bestD = null; this.log(`PLAN ${r.id} ${n.name} sets off for ${r.place.name} (${r.dist} m, due ${clockOf(r.at)})`); this.ctx.bus.emit('phones:plan', { id: r.id, npc: r.npc, state: 'travel' }); }
  }
  arrive(r, n) {
    const pp = this.ctx.player?.position;
    if (!this.indoors(r)) this.hold(r, n, { type: 'idle', plan: r.id, face: pp && Math.hypot(pp.x - n.position.x, pp.z - n.position.z) < 30 ? { x: pp.x, z: pp.z } : undefined });
    else { // at the door: in to a free table, or the bar if every seat is taken
      const seat = this.pickSeat(r, n);
      if (seat) {
        r.seat = seat; r.entering = true;
        this.hold(r, n, { type: 'goTo', x: seat.x, z: seat.z, direct: true, plan: r.id });
        this.reserve(r,n);
        const fix=this.ctx.npcMind?.sys?.walker?.fix;
        if(fix&&n.nav?.path)n.nav.path=fix.refine(n.position.x,n.position.z,n.nav.path);
      }
      else this.hold(r, n, { type: 'idle', plan: r.id });
    }
    r.state = 'waiting'; r.arrivedAt = this.now; r.arrivedPos = { x: +n.position.x.toFixed(1), z: +n.position.z.toFixed(1) };
    this.log(`PLAN ${r.id} ${n.name} arrived at ${r.place.name} ${clockOf(this.now)} (due ${clockOf(r.at)})`);
    this.ctx.bus.emit('phones:plan', { id: r.id, npc: r.npc, state: 'waiting' });
    if (this.life.present(r, n, 10)) this.met(r, n);
    else if (!r.entering) this.life.arrivedText(r, n); // going in to a table: they text once they're sat down
  }
  // a seat (or a place at the bar) inside the venue that nobody is using
  pickSeat(r, n) {
    const table=visitSeat(this.ctx,n,null,null,r.place.id);
    if(table)return table;
    const spots = this.ctx.world?.interiors?.[r.place.id]?.spots || [], list = this.ctx.npcs?.list || [];
    const used = new Set(list.filter((o) => o.spot?.place === r.place.id).map((o) => o.spot.i));
    const player=this.ctx.player?.sitting||this.ctx.player?.position;
    const free = (sp, i) => !sp.outdoor && !['staff','queue'].includes(sp.tag) && !used.has(i) &&
      (!player||Math.hypot(player.x-sp.x,player.z-sp.z)>.65)&&
      !list.some((o) => o !== n && Math.hypot(o.position.x - sp.x, o.position.z - sp.z) < 0.6);
    for (const kind of ['seat', 'stand']) { const c = spots.map((sp, i) => ({ ...sp, i })).filter((sp) => sp.kind === kind && free(sp, sp.i)); if (c.length) return c[(r.id.length + this.seq) % c.length]; }
    return null;
  }
  reserve(r,n){
    const room=r.place.id,map=this.ctx.npcMind?.sys?.routine?.spotUse;
    const used=map?.get(room)||new Set();
    used.add(r.seat.i);
    map?.set(room,used);
    n.spot={...r.seat,place:room,plan:r.id};
  }
  sitDown(r, n, restoring=false) {
    const s = r.seat; r.entering = false; r.seatedAt ??= this.now;
    this.hold(r, n, s.kind === 'seat' ? { type: 'sit', at: { x: s.x, z: s.z }, seatY: s.seatH ?? 0.45, face: s.rotY ?? s.yaw, plan: r.id } : { type: 'idle', at: { x: s.x, z: s.z }, face: s.rotY ?? s.yaw, plan: r.id });
    this.reserve(r,n);
    n.inside = true; n.at = r.place.id; n.settled = true; n.floorY = Number.isFinite(s.y) ? s.y : null; n._dirty = true;
    if (this.ctx.ui?.waypoint?.id === r.id) this.pointAt(r, n); // the arrow now leads to their table
    if (!restoring&&r.state === 'waiting' && !r.arrivedText && !this.life.present(r, n, 10)) this.life.arrivedText(r, n);
    this.log(`PLAN ${r.id} ${n.name} ${s.kind === 'seat' ? 'sat down at a table' : 'is standing at the bar'} inside ${r.place.name}`);
  }
  pointAt(r, n) { this.ctx.ui?.setWaypoint?.({ x: n.position.x, z: n.position.z, name: `${n.first} · ${n.inside ? `inside ${r.place.name}` : r.place.name}`, id: r.id }); }
  met(r, n) { r.state = 'met'; r.metT = this.now; this.life.met(r, n); this.ctx.bus.emit('phones:plan', { id: r.id, npc: r.npc, state: 'met' }); }
  // off screen and running late: move them on along their own route (what routine walkers get for free)
  catchUp(r, n) {
    const nav = n.nav; if (!nav?.path || nav.arrived || nav.pending) return;
    // while you wait (ui/waituntil.js races the clock), walk them on at the game-time pace they'd have kept, on screen or off
    const ff = this.ctx.ui?.waitBaseScale, T = this.ctx.time;
    if (ff) { const extra = (T.worldDt / ff - T.simDt) * (n.walkSpeed || 1.2); if (extra > 0.05) this.walkOn(n, extra, null); return; }
    const pp = this.ctx.player?.position; if (!pp || Math.hypot(pp.x - n.position.x, pp.z - n.position.z) < 70) return;
    let rem = 0, q = n.position; for (let i = nav.i; i < nav.path.length; i++) { rem += Math.hypot(nav.path[i].x - q.x, nav.path[i].z - q.z); q = nav.path[i]; }
    const can = Math.max(0, (r.at - 120 - this.now) / (T.timeScale || 20)) * (n.walkSpeed || 1.2);
    const skip = rem - can; if (skip < 4) return;
    this.walkOn(n, skip, pp); this.stats.caughtUp++;
  }
  // move them `skip` metres on along their own path (stopping within 60 m of `pp` if given, so you see them walk in)
  walkOn(n, skip, pp) {
    const nav = n.nav;
    while (skip > 0 && nav.i < nav.path.length - 1) {
      const w = nav.path[nav.i], d = Math.hypot(w.x - n.position.x, w.z - n.position.z);
      if (d <= skip) { n.position.x = w.x; n.position.z = w.z; skip -= d; nav.i++; if (pp && Math.hypot(pp.x - n.position.x, pp.z - n.position.z) < 60) break; }
      else { n.position.x += (w.x - n.position.x) / d * skip; n.position.z += (w.z - n.position.z) / d * skip; skip = 0; }
    }
  }
  // ── save ──
  serialize() {
    const strip = (r) => {
      const { _ov, ...o } = r;
      if(_ov&&['waiting','met'].includes(r.state)&&!r.entering){
        const n=this.npc(r.npc);
        if(n?.override===_ov)o.station={x:n.position.x,z:n.position.z,room:n.inside?n.at:null};
      }
      return o;
    };
    return { v: 1, seq: this.seq, recs: this.recs.map(strip), history: this.past.slice(-30).map(strip), stats: this.stats };
  }
  load(d) {
    for (const r of [...this.recs]) this.finish(r, 'reloaded', true); // release anyone we were holding, whatever the save holds
    if (!d || d.v !== 1) { this.past = []; return; }
    this.seq = d.seq || 0; this.past = d.history || []; Object.assign(this.stats, d.stats || {});
    // A seated meeting or wait is already under way. Reclaim the chair
    // without a second greeting, text, relationship gain or gift.
    const STALE = ['entering', 'seat', 'seatedAt', 'settled', 'diverted', 'divertT', 'bestD', 'bestT', 'redepartT', 'arrivedPos', 'metT', 'settleAt', 'nearT'];
    this.recs=[];
    for(const {station,...r} of d.recs||[]){
      const n=this.npc(r.npc);
      if(!n||n.life?.dead||n.life?.collapsed||n.override?.hazard||n.carried)continue;
      if(station&&Number.isFinite(station.x)&&Number.isFinite(station.z)&&
        ['waiting','met'].includes(r.state)&&(r.until??r.at+r.patience)>this.now){
        this.recs.push(r);
        if(r.seat&&this.indoors(r)){
          const seats=this.ctx.world.interiors[r.place.id].spots;
          const found=seats[r.seat.i];
          const free=found&&found.kind===r.seat.kind&&!this.ctx.npcs.list.some(o=>o!==n&&o.spot?.place===r.place.id&&o.spot.i===r.seat.i);
          r.seat=free?{...found,i:r.seat.i}:this.pickSeat(r,n);
          if(r.seat){this.sitDown(r,n,true);continue;}
        }
        this.hold(r,n,{type:'idle',at:{x:station.x,z:station.z},plan:r.id});
        n.inside=!!station.room;n.at=station.room;n.settled=true;
        continue;
      }
      if(r.kind!=='meet'||r.state==='met')continue;
      for(const k of STALE)delete r[k];
      this.recs.push({...r,state:'agreed',_ov:null,leadT:-1e9});
    }
  }
  // ── the shared view for the phone and the HUD (NOTES-phones "Plan view"), sorted by time ──
  view() {
    const now = this.now, out = [];
    for (const r of this.recs) {
      if (!OPEN.has(r.state)) continue; const n = this.npc(r.npc);
      out.push({ id: r.id, npcId: r.npc, name: r.name, first: n?.first || r.name.split(' ')[0], state: r.state, kind: r.kind, placeId: r.place.id, placeName: r.place.name,
        x: r.place.x, z: r.place.z, code: r.place.code || null, at: r.at, atClock: clockOf(r.at), dayLabel: dayLabel(r.at, now),
        etaMin: r.state === 'travel' && n ? this.etaMin(r, n) : null, npcPos: n ? { x: n.position.x, z: n.position.z } : null, via: r.via });
    }
    return out.sort((a, b) => a.at - b.at);
  }
  historyView(k = 10) {
    const now = this.now;
    return this.past.slice(-k).reverse().map((r) => ({ id: r.id, npcId: r.npc, first: r.name.split(' ')[0], name: r.name, placeName: r.place?.name || '',
      result: r.result === 'stoodup' ? 'stoodUp' : r.result, at: r.at, atClock: clockOf(r.at), dayLabel: dayLabel(r.at, now), endT: r.endT ?? null }));
  }
  // game minutes until a traveller gets there: what's left of their path at their walking pace. Off screen the catch-up
  // has them there two minutes before the time, except the last 60 m when you're waiting at the spot (walked for real)
  etaMin(r, n) {
    const nav = n.nav, p = n.position, sp = (n.walkSpeed || 1.2) / this.scale; let rem = 0, q = p;
    if (nav?.path && !nav.arrived) for (let i = nav.i; i < nav.path.length; i++) { rem += Math.hypot(nav.path[i].x - q.x, nav.path[i].z - q.z); q = nav.path[i]; }
    rem += Math.hypot(r.place.x - q.x, r.place.z - q.z); if (!nav?.path) rem *= 1.35;
    const pp = this.ctx.player?.position; let sec = rem / sp;
    if (pp && Math.hypot(pp.x - p.x, pp.z - p.z) >= 70) { const near = Math.hypot(pp.x - r.place.x, pp.z - r.place.z) < 60 ? Math.min(rem, 60) : 0; sec = Math.min((rem - near) / sp, Math.max(0, r.at - 120 - this.now)) + near / sp; }
    return Math.max(0, Math.ceil(sec / 60));
  }
  // what they say when you walk up to them (dialogue.js greeting)
  greetFor(n) { return this.life.greetFor(n); }
  debug(chat) { return plansDebug(this, chat); }
}
