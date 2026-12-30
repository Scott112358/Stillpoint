// Fires as people live them. When a building catches fire (life/firefx.js → bus `life:fire`):
//  • everyone inside notices within a few seconds and gets out by the door: staff shout, the first of them tries the
//    extinguisher, gives up and rings 999 from across the road (ctx.phones), customers hurry out, kids want their mum;
//  • they gather at a SAFE muster point on the far pavement (not the doorway), shaken: some phoning someone, arms
//    folded, facing the smoke. They hold there (an override, so their routine can't walk them back in) until the
//    fire is out, then drift off; staff go home (the place is shut for the day);
//  • the place is CLOSED (schedule CLOSED + firefx.closed): today's plans that went there are re-pointed (staff home,
//    customers to the café / corner shop), so LIVES sees nobody on shift and ECON shows it shut, and nobody routes in;
//  • passers-by within sight choose (Jev via choices.js, else by temperament) to stop and watch from the muster
//    rows or carry on; anyone carried out by the player while time is stopped resumes as an evacuee;
//  • memories (MINDS): evacuees, watchers and the carried-out remember what they actually saw, and gossip carries it.
import { patchPlan, CLOSED, isOpen } from './schedule.js';

const ALT = { bakery: ['cafe', 'cornershop'], cafe: ['bakery', 'cornershop'], cornershop: ['market', 'bakery'], market: ['cornershop'], pub: ['cafe'], library: ['park'], gym: ['promenade'] };
const pick = (r, a) => a[Math.floor(r() * a.length)];

export class Hazards {
  constructor(sys) {
    this.sys = sys; this.ctx = sys.ctx; this.active = new Map(); this.acc = 0;
    this.stats = { fires: 0, evacuated: 0, watchers: 0, carriedOut: 0, replanned: 0, released: 0, calls: 0 };
    const bus = this.ctx.bus;
    bus.on('life:fire', (e) => { try { if (e?.state === 'start') this.start(e); else if (e?.state === 'out') this.out(e.placeId); else if (e?.state === 'reopen') this.reopen(e.placeId); } catch (er) { console.warn('[npc] hazard', er); } });
    bus.on('life:fireRestore', (e) => this.start(e));
    bus.on('life:fireReset', () => {
      for (const H of this.active.values()) {
        CLOSED.delete(H.placeId);
        for (const p of [...H.evac, ...H.watch]) if (p.override?.hazard) p.override = null;
      }
      this.active.clear();
      for (const p of this.sys.list) {
        p.workFire = p.hazard = p._hzSpot = null;
        p._hzHold = p._hzPosed = false;
      }
    });
    bus.on('npc:dropped', (e) => { try { this.dropped(e); } catch (er) { console.warn('[npc] hazard drop', er); } });
    bus.on('story:event', (e) => { if (e?.id === 'fire' && (e.state === 'done' || e.state === 'failed' || e.state === 'cancelled')) for (const H of this.active.values()) if (H.story === 'fire' && !H.fire) this.out(H.placeId); });
  }
  get fx() { return this.ctx.life?.dispatch?.fx || null; }
  closed(id) { return !!id && (this.active.has(id) || !!this.fx?.closed?.(id)); }
  get L() { return this.ctx.layout; }
  rnd() { return this.sys.rnd(); }

  // ── a fire starts ─────────────────────────────────────────────────────────
  start(e) {
    const id = e.placeId; if (!id || this.active.has(id)) return;
    const pl = this.L.place(id); const door = this.sys.routine.doorOf(id) || pl?.entrance || { x: e.x, z: e.z };
    const f = pl?.facing ?? 0, n = { x: Math.sin(f), z: Math.cos(f) };
    const H = { placeId: id, name: this.sys.placeName(id), x: e.x, z: e.z, door, n, fire: e.fire || null, story: e.story || null, t0: this.ctx.time.worldSeconds,
      evac: new Set(), watch: new Set(), seen: new Set(), spots: this.musterSpots(door, n), called: false, outAt: null };
    this.active.set(id, H); CLOSED.add(id); this.stats.fires++;
    // the people inside notice (smoke, the alarm, someone shouting) within seconds; nobody's plan goes there today
    // (staff off shift at once, so LIVES/ECON see it shut). The occupants are held (routine.think skips them) until
    // their evacuation override lands, so the re-pointed plan can't walk them off through the back wall.
    H.rect = H.fire?.rect;
    const inside = this.occupants(H);
    if (e.restored && H.fire?.out) H.outAt = H.fire.outAt;
    for (const p of this.sys.list) if (p.workPlace === id) {
      p.workFire = { place: id, at: H.fire?.startedAt ?? H.t0, outAt: H.outAt };
    }
    for (const p of inside) {
      this.sys.interruptConversation?.(p);
      p._hzHold = id;
    }
    for (const npc of this.sys.list) if (npc.plan && npc.role !== 'story') this.patch(npc);
    const pl2 = pl && { minX: pl.x - pl.w / 2 - 0.5, maxX: pl.x + pl.w / 2 + 0.5, minZ: pl.z - pl.d / 2 - 0.5, maxZ: pl.z + pl.d / 2 + 0.5 }; H.rect = pl2;
    const staff = inside.filter((p) => p.workPlace === id || p.home === id);
    if (e.restored) {
      for (const p of inside) {
        if (H.outAt == null) this.go(p, H, staff.includes(p) ? 'staff' : 'customer', false);
        else { p._hzHold = false; this.sys.routine.leave(p); this.sys.setOverride(p, null); }
      }
      H.called = true;
      return;
    }
    let k = 0;
    for (const p of staff) this.evacuate(p, H, k === 0 && p.workPlace === id ? 'first' : 'staff', 0.4 + (k++) * 0.7);
    for (const p of inside) if (!staff.includes(p)) this.evacuate(p, H, p.age < 13 ? 'kid' : 'customer', 1 + this.rnd() * 3);
    // what the street saw
    const M = this.minds();
    const sid = this.ctx.minds?.knowledge ? this.ctx.minds.newStory?.() :
      M?.witnessed?.(H.door.x,H.door.z, { kind: 'event', text: `Saw smoke pouring out of ${H.name}.`, tell: `${H.name} caught fire`, valence: -0.5, sal: 0.75, r: 40 })?.sid;
    H.sid = sid;
    // passers-by: watch from the far pavement, or carry on
    for (const p of this.sys.list) if (!p.hidden && !p.inside && p.role !== 'story' && !H.evac.has(p) && Math.hypot(p.position.x - H.x, p.position.z - H.z) < 45) this.bystander(p, H);
  }
  occupants(H) {
    const id = H.placeId, d = H.door;
    return this.sys.list.filter((p) => !p.carried && p.role !== 'story' && !p.onBus && !p.driving && (
      (!p.hidden && H.rect && p.position.x > H.rect.minX && p.position.x < H.rect.maxX && p.position.z > H.rect.minZ && p.position.z < H.rect.maxZ) ||
      (p.at === id && (p.inside || Math.hypot(p.position.x - d.x, p.position.z - d.z) < 10)) || p.spot?.place === id ||
      (p.goal?.place === id && Math.hypot(p.position.x - d.x, p.position.z - d.z) < 12) || (p.frontSpot?.group || '').startsWith(`${id}:`)));
  }
  // safe spots across the street from the door: rows along the far pavement, off the road, not in anything
  musterSpots(door, n) {
    const L = this.L, W = this.ctx.world; let c = null, road = false;
    for (let d = 3; d < 34; d += 0.5) {
      const x = door.x + n.x * d, z = door.z + n.z * d, on = L.isOnRoad?.(x, z);
      if (on) road = true; else if (road && d > 12 && !W?.blocked?.(x, z, 0.5)) { c = { x: x + n.x * 1.2, z: z + n.z * 1.2 }; break; }
    }
    if (!c) c = { x: door.x + n.x * 15, z: door.z + n.z * 15 };
    const t = { x: n.z, z: -n.x }, out = [];
    for (const row of [0, 1.1, 2.2]) for (let i = 0; i < 11; i++) {
      const o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.05 + (row ? 0.5 : 0), x = c.x + t.x * o + n.x * row, z = c.z + t.z * o + n.z * row;
      if (L.isOnRoad?.(x, z) || W?.blocked?.(x, z, 0.35)) continue;
      out.push({ x, z, row, taken: null });
    }
    return out;
  }
  spotFor(p, H, outer) {
    const free = H.spots.filter((s) => !s.taken && (outer ? s.row > 0 : true)); const s = free[0] || H.spots[H.spots.length - 1] || { x: H.door.x + H.n.x * 15, z: H.door.z + H.n.z * 15 };
    s.taken = p; p._hzSpot = s; return s;
  }
  evacuate(p, H, role, delay) {
    this.sys.later(delay, () => {
      if (p.carried || H.evac.has(p) || this.active.get(H.placeId) !== H) return;
      if (role === 'first') { // tries the extinguisher first, briefly
        this.say(p, pick(() => this.rnd(), ['Get the extinguisher!', 'Where\'s the extinguisher?!']), 2.2);
        this.sys.later(2.5, () => { if (p.carried || H.evac.has(p) || this.active.get(H.placeId) !== H) return; this.go(p, H, 'staff', true); this.say(p, 'It\'s no good, everybody OUT!', 3); });
        return;
      }
      this.go(p, H, role, true);
      const r = () => this.rnd();
      const shouts=role==='kid'?['Mum!',"There's smoke!"]:role==='staff'?
        ['Out, everyone, this way!', 'Leave it, just get out!', 'Keep moving!', 'Stay together!']:
        ['Oh my God, smoke!', 'Out, out!', 'Is everyone out?', 'Fire!'];
      const line=pick(r,shouts);
      this.say(p, H.lastShout=line===H.lastShout?shouts[(shouts.indexOf(line)+1)%shouts.length]:line,2.6);
    });
  }
  go(p, H, role, mem) {
    H.evac.add(p); H.watch.delete(p); this.stats.evacuated++;
    const s = p._hzSpot && H.spots.includes(p._hzSpot) ? p._hzSpot : this.spotFor(p, H, false);
    p.hazard = { place: H.placeId, role }; p.moodOverride = { mood: 'shaken', until: this.ctx.time.worldSeconds + 3 * 3600 }; p.mood = 'shaken'; p._hzHold = false;
    // out through the door and straight across to the far pavement (no detour to the zebra in an emergency)
    const from = p.inside ? H.door : p.position, direct = this.sys.walker.fix.clear(from.x, from.z, s.x, s.z);
    if (p.inside && !p.spot) { p.position.x = H.door.x; p.position.z = H.door.z; } // hidden inside: appears at the door
    this.sys.setOverride(p, { type: 'goTo', x: s.x, z: s.z, run: p.age < 70, direct, face: { x: H.x, z: H.z }, hazard: true });
    if(mem)this.smoke(p,H,'evacuate','I need to get clear of the smoke.');
  }
  smoke(p,H,intent,reaction){
    const {time,minds}=this.ctx;
    if(time.paused||time.hold)return;
    const text='Smoke was coming from '+H.name+'.';
    if(!minds?.knowledge)return this.remember(p,{text,kind:'event',sid:H.sid,valence:-.5,priority:'high'});
    minds.knowledge.record(p.id,{event:'fire/'+H.placeId+'/'+(H.fire?.startedAt??H.t0),place:H.placeId,
      topic:'fire',version:'smoke',kind:'event',mode:'seen',text,about:[],confidence:.94,valence:-.5,intent,reaction});
  }
  bystander(p, H) {
    if (H.seen.has(p) || p.override || p.talkingToPlayer || p.carried) return;
    const A=this.ctx.awareness;
    if(A?.sense&&!A.sense(p,{position:H.door},{sight:45,detail:45}))return;
    H.seen.add(p);
    const hurry = p.goalBlock && (p.goalBlock.kind === 'work' || p.goalBlock.kind === 'school') && !p.settled;
    const nosy = (p.traits || []).some((t) => /nosy|curious|gossip|chatty|sociable/.test(t)), kind = /good-natured|gentle|cheerful/.test(p.persona?.temperament || '');
    const fb = !hurry && (nosy || this.rnd() < 0.35) ? 'watch' : 'carry_on';
    const canCall=!H.called&&p.age>=14&&this.ctx.phones?.has?.(p.id)!==false;
    const fallback=kind&&canCall?'call':fb;
    this.smoke(p,H,fallback==='call'?'report':fb==='watch'?'check':'avoid',
      fallback==='call'?'I should call for help.':fb==='watch'?'Is anyone still inside?':'I ought to stay clear.');
    if (H.watch.size >= 10) return;
    const opts = { watch: 'stop and watch from across the road, at a safe distance', carry_on: 'keep going; they have somewhere to be' };
    if (canCall) opts.call = 'ring 999 for the fire brigade';
    const near = this.sys.distToPlayer(p) < 120;
    const ask = near ? this.sys.choices?.ask(p, 'fire', { instructions: `Smoke is pouring out of ${H.name} across the street. What does this person do?`, options: opts, fallback: kind && !H.called ? 'call' in opts ? 'call' : fb : fb, state: { in_a_hurry: !!hurry, heading_for: this.sys.placeName(p.goal?.place) } }) : null;
    (ask || Promise.resolve({ key: fallback, src: 'fallback' })).then(({ key, src }) => {
      if (this.active.get(H.placeId) !== H || H.outAt != null || p._hzHold || p.override || p.carried || p.talkingToPlayer) return;
      if(this.ctx.time.paused||this.ctx.time.hold){H.seen.delete(p);return;}
      if(A?.sense&&!A.sense(p,{position:H.door},{sight:45,detail:45}))return;
      this.sys.decisions?.record(p, 'fire', key, src, opts[key], { line: key === 'carry_on' ? `Walked past ${H.name} while it was on fire. Didn't stop.` : null, think: src === 'jev', thought: key === 'watch' ? 'Is everyone out?' : key === 'call' ? 'Somebody ring 999!' : 'Not my business.' });
      if (key === 'carry_on') { if (this.sys.distToPlayer(p) < 30) this.say(p, pick(() => this.rnd(), ['Bloody hell.', 'Is that smoke?', 'Someone ring the fire brigade!']), 2.5); return; }
      if (key === 'call') { this.call999(p, H); }
      this.bystanderGo(p, H, key);
    });
  }
  bystanderGo(p, H) {
    if (!H.watch.has(p)) this.stats.watchers++; H.watch.add(p); H.seen.add(p);
    const s = p._hzSpot && H.spots.includes(p._hzSpot) ? p._hzSpot : this.spotFor(p, H, true);
    this.sys.setOverride(p, { type: 'goTo', x: s.x, z: s.z, direct: Math.hypot(s.x - p.position.x, s.z - p.position.z) < 30 && this.sys.walker.fix.clear(p.position.x, p.position.z, s.x, s.z), face: { x: H.x, z: H.z }, hazard: true });
    p.hazard = { place: H.placeId, role: 'watch', until: p.hazard?.until || this.ctx.time.worldSeconds + (150 + this.rnd() * 200) * this.ctx.time.timeScale };
  }
  call999(p, H) {
    if (H.called) return; H.called = true; this.stats.calls++;
    p.setGesture?.('phoneEar'); this.say(p, `Fire, please. ${H.name}, it's full of smoke.`, 3.5);
    try { this.ctx.phones?.call?.(p.id, '999', { service: 'fire', at: { x: H.x, z: H.z }, kind: 'fire', reason: 'fire' }); } catch {}
  }
  // ── carried out while time was stopped ────────────────────────────────────
  dropped(e) {
    const p = e?.npc; if (!p || p.role === 'story') return;
    for (const H of this.active.values()) {
      const from = e.from || p.movedFrom || p.position, R = H.rect;
      if (H.watch.has(p)) { H.watch.delete(p); H.seen.delete(p); this.bystanderGo(p, H, 'watch'); return; } // moved a watcher: they go back to watching
      const was = H.evac.has(p) || p._hzHold || p.at === H.placeId || (R && from.x > R.minX && from.x < R.maxX && from.z > R.minZ && from.z < R.maxZ) || Math.hypot(from.x - H.door.x, from.z - H.door.z) < 10;
      if (!was) continue;
      if (!this.ctx.time.paused && H.evac.has(p)) { this.go(p, H, p.hazard?.role || 'customer', false); return; }
      this.stats.carriedOut++;
      p.inside = false; p.hidden = false; p.at = null;
      this.go(p, H, p.hazard?.role === 'staff' || p.workPlace === H.placeId ? 'staff' : 'customer', false);
      this.remember(p, { kind: 'uncanny', text: `One second I was in ${H.name} with smoke everywhere, the next I was out on the pavement. I can't explain it.`, tell: `${p.first} was in ${H.name} when it caught fire and suddenly found themselves outside`, valence: -0.2, priority: 'high', sid: H.sid });
      return;
    }
  }
  // ── per frame (sim time) ──────────────────────────────────────────────────
  tick(simDt) {
    if (!this.active.size || simDt <= 0) return; this.acc += simDt; if (this.acc < 0.5) return; this.acc = 0;
    const now = this.ctx.time.worldSeconds;
    for (const H of this.active.values()) {
      for (const p of H.evac) {
        const o = p.override; if (!o?.hazard || !o.done || p._hzPosed) continue; p._hzPosed = true;
        const staff = p.hazard?.role === 'staff' || p.hazard?.role === 'first';
        if (staff && !H.called && H.outAt == null) { this.call999(p, H); continue; }
        const r = this.rnd(); p.setGesture?.(r < 0.35 ? 'phoneEar' : r < 0.7 ? 'arms' : p.age < 13 ? 'hunch' : null);
        if (r < 0.35) this.say(p, pick(() => this.rnd(), ['It’s me. I’m clear of the smoke.', 'Mum? I\'m okay. There\'s been a fire.', 'You\'ll never guess where I am.']), 3.5);
      }
      // smoke and flames are seen from well up the street; next door, indoors, they smell it and come out to look
      if (H.outAt == null) for (const p of this.sys.list) { if (p.hidden || H.seen.has(p) || H.evac.has(p) || p.role === 'story' || p.at === H.placeId) continue; const d = Math.hypot(p.position.x - H.x, p.position.z - H.z); if (d < (p.inside ? 22 : 50)) this.bystander(p, H); }
      for (const p of H.watch) if (p.hazard?.until && now > p.hazard.until) this.release(p, H);
      if (H.outAt != null && !H.releasing) {
        H.releasing = true;
        for (const p of [...H.evac, ...H.watch]) this.sys.later(20 + this.rnd() * 70, () => { if (this.active.get(H.placeId) !== H || p.hazard?.place !== H.placeId) return; this.remember(p, { kind: 'event', text: `Watched the fire brigade put the fire out at ${H.name}.`, valence: 0.1, priority: 'low', key: `fireout:${H.placeId}` }); this.release(p, H); });
      }
    }
  }
  release(p, H) {
    if (!p.override?.hazard) { H.evac.delete(p); H.watch.delete(p); return; }
    H.evac.delete(p); H.watch.delete(p); if (p._hzSpot) { p._hzSpot.taken = null; p._hzSpot = null; } p._hzPosed = false;
    const staff = p.hazard?.role === 'staff' || p.hazard?.role === 'first'; p.hazard = null; this.stats.released++;
    if (staff && p.home && !CLOSED.has(p.home) && p.plan && this.ctx.time.hour < 23.88) p.plan = patchPlan(p.plan, this.ctx.time.hour + 0.02, Math.min(23.9, Math.max(this.ctx.time.hour + 2, 17)), 'home', p.home, { act: 'shaken' });
    else this.patch(p);
    this.sys.setOverride(p, null);
  }
  out(placeId) { const H = this.active.get(placeId); if (H && H.outAt == null) {
      H.outAt = this.ctx.time.worldSeconds;
      for (const p of this.sys.list) if (p.workFire?.place === placeId) p.workFire.outAt = H.outAt;
    } if (H && !H.fire) this.reopenLater(H); }
  reopenLater(H) { this.sys.later(600, () => this.reopen(H.placeId)); }
  reopen(placeId) { const H = this.active.get(placeId); if (H) { for (const p of [...H.evac, ...H.watch]) this.release(p, H); this.active.delete(placeId); } CLOSED.delete(placeId); for (const p of this.sys.list) if (p._hzHold === placeId) p._hzHold = false; }
  // today's plan blocks at a closed place → workers home, customers somewhere else open (called on start and from planFor)
  refuge(npc, b) {
    return npc.home && !CLOSED.has(npc.home)
      ? { ...b, kind: 'home', place: npc.home, act: 'sent home: fire' }
      : { ...b, kind: 'stroll', place: 'park', act: 'fire' };
  }
  patch(npc) {
    if (!CLOSED.size || !npc.plan) return; const h = this.ctx.time.hour; const sunday = this.ctx.time.weekday === 'Sun';
    for (const b of npc.plan) {
      if (!CLOSED.has(b.place) || b.e <= h) continue;
      const h0 = Math.max(b.s, h), h1 = b.e; if (h1 <= h0) continue;
      const alt = (ALT[b.place] || []).find((a) => isOpen(a, h0 + 0.2, sunday));
      const work = b.kind === 'work' || npc.workPlace === b.place;
      const safe = this.refuge(npc, b);
      npc.plan = work || !alt ? patchPlan(npc.plan, h0, h1, safe.kind, safe.place, { act: safe.act }) : patchPlan(npc.plan, h0, h1, b.kind, alt, { why: 'fire' });
      this.stats.replanned++;
    }
  }
  minds() { const M = this.ctx.minds; return M && !M.stub && M.add ? M : null; }
  remember(p, mem) { const M = this.minds(); try { if (M) M.add(p.id, { about: [p.id], ...mem }); else this.sys.social.remember(p, mem.text, { kind: mem.kind }); } catch {} }
  say(p, text, secs) { if (!p.hidden && p.distCam < 60) this.sys.say(p, text, secs); }
  debug() { return [...this.active.values()].map((H) => ({ place: H.placeId, burning: !!H.fire && !H.fire.out, outAt: H.outAt, called: H.called, evac: [...H.evac].map((p) => `${p.name}${p.override?.done ? ' (at muster)' : ''}`), watch: [...H.watch].map((p) => p.name), spots: H.spots.length, muster: H.spots[0] && [+H.spots[0].x.toFixed(1), +H.spots[0].z.toFixed(1)] })); }
}
