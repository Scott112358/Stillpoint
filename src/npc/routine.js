// Routine: turns a plan block into behaviour. Leave home, walk, wait at kerbs, enter buildings
// (interior spots if the world has them, otherwise vanish inside), loiter outdoors, queue for buses,
// stand outside the pub with a pint. Also runs story overrides (goTo / idle / follow / hide / custom).
// Where staff stand at work (and the counter bell) lives in staffspot.js.
import { country } from '../core/countryside.js';
import { parcels } from '../core/woodland.js';
import { blockAt, CLOSED, OUTDOOR } from './schedule.js';
import { JOBS } from './jobs.js';
import { patientBed } from '../core/public-rooms.js';
import { claimWorkSpot, toCounter, backRoom, stallSpot } from './staffspot.js';
import { beginFollow, followPlayer, following } from './follow.js';
import { finishingVisit } from './visit.js';
import { finishingLibraryVisit } from '../library/visits.js';
import { HomeMethods } from './routine-home.js';
import { SeatMethods } from './routine-seats.js';
import { traditionSpot } from './tradition-seats.js';
import { announceArrival, circuit, rainBreak, setCompanion } from './everyday.js';
import { schoolSpot, schoolWalk, playground } from './school.js';
import { routeToTill, checkout, atTill, personalOrder } from './checkout.js';
import { finishCounterMeal } from '../lives/meals.js';
import { isFree } from '../lives/ambitions-plan.js';
import { railOperator } from './room-route.js';

const LINGER_OUTSIDE = { pub: 0.4, cafe: 0.35, bakery: 0.3, cornershop: 0.25, market: 0.25, library: 0.08, bank: 0.08 };

const woodlandGates=new Map(parcels.map(p=>[p.id,p.gate]));

export class Routine {
  constructor(sys) {
    this.sys = sys; this.ctx = sys.ctx; this.L = sys.ctx.layout;
    if(this.ctx.life?.roadTrips)this.ctx.life.roadTrips.R=this;
    this.spotUse = new Map(); // placeId -> Set(index) of interior spots taken
    this.front = new Map();   // placeId -> frontage spots
    this.queues = new Map();  // stopId -> [npc]
    const L = this.L, SW = L.ROAD_W / 2 + L.SIDEWALK_W / 2;
    this.SITE = { x: L.XS[3] + 32, z: L.ZS[2] + L.ROAD_W / 2 + 2.6 };
    this.SCHOOL = { x: L.XS[0] - SW, z: L.ZS[0] + 40 };
  }
  rng() { return this.sys.rnd(); }
  placeObj(id) { return this.L.place(id); }
  isBuilding(id) {
    if (!id || id[0] === '@') return id === '@school' || id === '@depot';
    if (woodlandGates.has(id)) return !!this.ctx.town?.land?.home?.(id);
    if (OUTDOOR.has(id)) return false;
    const p = this.placeObj(id);
    return !!p && !p.center || !p && !!this.ctx.world?.interiors?.[id];
  }
  doorOf(id) {
    if (id === '@school') id = 'school';
    if (id === '@site') return this.SITE;
    const st = stallSpot(this, id); if (st) return st; // the Ices kiosk
    if (id === '@depot') { const s = this.L.BUS_STOPS.find((q) => q.id === 'stop_station') || this.L.BUS_STOPS[0]; return s ? { x: s.x, z: s.z } : this.SITE; } // drivers take over their bus here
    let d = null; try { d = this.ctx.world?.doorOf?.(id); } catch {}
    if (d && Number.isFinite(d.x)) return d;
    const p = this.placeObj(id); if (!p) return null;
    return p.entrance || p.center;
  }
  claimSpot(npc, id, prefer, tag) {
    if(id==='signals'&&!(npc.jobKey==='station'&&npc.goalBlock?.kind==='work'&&npc.goalBlock.section==='signals'))return null;
    const int = this.ctx.world?.interiors?.[id]; if (!int?.spots?.length) return null;
    let used = this.spotUse.get(id); if (!used) this.spotUse.set(id, used = new Set());
    const ps = this.ctx.player?.sitting; // the player's seat (player/seats.js) is not free
    const order = int.spots.map((s, i) => i).filter((i) => !used.has(i) && !(ps && Math.abs(int.spots[i].x - ps.x) < 0.45 && Math.abs(int.spots[i].z - ps.z) < 0.45));
    if (!order.length) return null;
    if((id==='market'||id==='arcade1'||id==='arcade2')&&this.ctx.town?.market){
      const M=this.ctx.town.market,b=npc.goal?.block;
      const [,side,num]=tag?.startsWith?.('pitch/')?tag.split('/'):[];
      const row=side?M.get(Number(num)):b?.amb==='stall'&&b.kind==='leisure'?M.of(npc):null;
      if(row){
        const i=int.spots.indexOf(M.spot(row,side||'counter'));
        if(order.includes(i)){used.add(i);return npc.spot={place:id,i,...int.spots[i]};}
        if(side)return null; // wait at the door for the booked spot
      }
    }
    if (!tag && prefer === 'seat' && npc.goal?.block?.act === 'town:outing') {
      const pick = traditionSpot(this, npc, id, int.spots, order);
      if (pick === null) return null;
      if (pick !== undefined) { used.add(pick); return npc.spot = { place:id, i:pick, ...int.spots[pick] }; }
    }
    if (id === 'library' && !tag && prefer !== 'counter' && this.ctx.library?.wantsComputer?.(npc.id)) tag = 'computer'; // round 4 hook (LIBRARY): people who know about the Press head for a computer
    if(id==='hospital' && prefer!=='counter'&&tag!=='medical'&&tag!=='nursing') {
      const who=npc.goal?.block?.who;
      const index=who ? int.beds?.indexOf(patientBed(this.ctx,who)) : -1;
      if(index>=0)tag='visit:'+index;
      const available=order.filter(i=>{
        const spot=int.spots[i];
        return spot.kind!=='counter'&&(!spot.tag?.startsWith('visit:')||spot.tag===tag);
      });
      if(index<0&&available.some(i=>int.spots[i].tag==='waiting'))tag='waiting';
      order.splice(0,order.length,...available);
      if(!order.length)return null;
    }
    if (tag) { // tagged spots (school desks, the teacher's spot, pews, the vicar's pulpit): nearest free one of that tag
      const tg = order.filter((i) => int.spots[i].tag === tag);
      if (id === 'school' && tg.length) {
        const i = schoolSpot(this,npc,int.spots,tg,tag);
        used.add(i); npc.spot = { place:id, i, ...int.spots[i] }; return npc.spot;
      }
      if (tg.length) { const i = tg[Math.floor(this.rng() * Math.min(tg.length, tag === 'desk' || tag === 'pew' ? tg.length : 2))]; used.add(i); npc.spot = { place: id, i, ...int.spots[i] }; return npc.spot; }
      if (tag === 'playground' || tag === 'vicar' || tag === 'teacher' || tag === 'headteacher') return null; // none free: wait by the door
    }
    // untagged visitors never take a school desk, a pew or the pulpit unless the place has nothing else
    const plain = order.filter((i) => !int.spots[i].tag || !['desk', 'pew', 'vicar', 'teacher', 'headteacher', 'playground', 'organ', 'ceremony'].includes(int.spots[i].tag) || id === 'church' && int.spots[i].tag === 'pew');
    if (plain.length) order.splice(0, order.length, ...plain);
    const dry = !['rain', 'storm'].includes(this.ctx.world?.weather);
    let pref = order.filter((i) => int.spots[i].kind === prefer);
    if (prefer !== 'counter') {
      const outs = pref.filter((i) => int.spots[i].outdoor);
      if (dry && outs.length && this.rng() < 0.6) pref = outs;
      if (!pref.length || this.rng() < 0.3) pref = order.filter((i) => int.spots[i].kind === 'stand' || int.spots[i].kind === 'seat');
    }
    const pool = pref.length ? pref : order.filter((i) => int.spots[i].kind !== 'counter' && int.spots[i].kind !== 'bed');
    if (!pool.length) return null;
    let i;
    if (id === 'pub' && prefer === 'seat') {
      const tables = order.filter(k => int.spots[k].kind === 'seat' && int.spots[k].table && (dry || !int.spots[k].outdoor));
      if (tables.length) {
        const usual = int.spots[npc.pubSeat];
        if (usual) tables.sort((a, b) => Math.hypot(int.spots[a].x - usual.x, int.spots[a].z - usual.z) -
          Math.hypot(int.spots[b].x - usual.x, int.spots[b].z - usual.z));
        i = usual ? tables[0] : tables[Math.floor(this.rng() * tables.length)];
        npc.pubSeat ??= i;
      }
    }
    i ??= pool[Math.floor(this.rng() * pool.length)]; used.add(i);
    npc.spot = { place: id, i, ...int.spots[i] }; return npc.spot;
  }
  releaseSpot(npc) { if (npc.spot) { this.spotUse.get(npc.spot.place)?.delete(npc.spot.i); npc.spot = null; } if (npc.animMode === 'sit' && !npc.bench) npc.animMode = 'idle'; }

  // ── leaving wherever we are ──────────────────────────
  leave(npc) {
    this.ctx.life?.roadTrips?.interrupt(npc);
    npc.walkWith = null;
    const operator=railOperator(npc,npc.goal?.block);
    const hadSpot = (npc.spot || npc.goal?.kind==='checkout') && !npc.hidden; npc.backUntil = 0; npc.doorScene = null;
    this.releaseSpot(npc); this.releaseFront(npc); this.leaveQueue(npc); this.releaseBench(npc);
    npc.floorY = null;
    if (npc.inside && hadSpot) {
      const d = this.doorOf(npc.at); if (d) npc.exitVia = { x: d.x, z: d.z, room:npc.at, operator };
      npc.inside = false; npc.hidden = false;
    } else if (npc.inside) {
      const d = this.doorOf(npc.at) || npc.position; npc.position.x = d.x; npc.position.z = d.z;
      npc.inside = false; npc.hidden = false;
    }
    npc.at = null; npc.animMode = 'walk'; npc.settled = false; npc.wanderT = 0;
    if (npc.driving) { npc.driving = null; npc.hidden = false; }
  }
  // ── head somewhere for a block ───────────────────────
  setGoal(npc, block) {
    const prev = npc.goalBlock, from = npc.inside ? npc.at : null;
    npc.goalBlock = block;
    this.sys.social.endChat(npc);
    this.leave(npc);
    if (prev?.kind === 'visit' && from && from === prev.place && from !== npc.home && this.isResidence(from)) this.seeOff(npc, from); // the host sees them off
    const kind = block.kind;
    if (kind === 'away' && this.sys.busRides.away(npc, block)) return;
    if (kind === 'stroll' || kind === 'patrol' || kind === 'rounds' || kind === 'browse' || block.patrol) { npc.goal = { kind: 'roam', block }; this.nextRoam(npc); return; }
    const id = block.place;
    const tgt = this.targetFor(npc, id, block);
    if (block.escort) {
      npc.goal = {kind:'place', place:id, block, ...tgt};
      npc.hurry = false;
      this.sys.walker.go(npc,tgt.x,tgt.z);
      return;
    }
    const trip = this.sys.choices?.tripFor(npc, block); // walk / bus / drive, decided an hour ahead (choices.js); null = old rules
    if ((!trip || trip.mode === 'tram') && this.sys.busRides?.tram?.(npc,tgt,block)) return;
    if (trip ? trip.mode === 'drive' && this.drive(npc, id, tgt, block) : this.drive(npc, id, tgt, block)) return;
    const deadline = !trip && (Number.isFinite(block.arrive) || block.act === 'guest'); // no bus gamble for a do with a set time unless choices.js said the bus makes it
    if ((!trip ? !deadline : trip.mode === 'bus') && this.sys.busRides?.maybe(npc, tgt, block, trip?.mode === 'bus')) return;
    npc.goal = { kind: 'place', place: id, block, ...tgt };
    npc.hurry = kind === 'work' || kind === 'school';
    this.sys.walker.go(npc, tgt.x, tgt.z, { run: npc.age < 13 && this.rng() < 0.3 });
  }
  drive(npc, id, tgt, block) {
    if (block.kind === 'sleep' || Math.hypot(tgt.x-npc.position.x,tgt.z-npc.position.z)<230) return false;
    return !!this.ctx.life?.roadTrips?.start(npc,id,tgt,block);
  }
  targetFor(npc, id, block) {
    if(id==='church'&&block?.tag?.startsWith?.('grave/')){
      const spot=this.ctx.generations?.remembrance?.route(block.tag);
      if(spot)return spot;
    }
    if (id === 'station' && this.ctx.world?.interiors?.[block?.section]?.railway) {
      return { ...this.doorOf(block.section), enter: true };
    }
    // Work is clocked at the gate. The rooms renderer places workers
    // at their stations. Occupied cottages use ordinary indoor routines.
    const gate=woodlandGates.get(id);
    if(gate&&!this.isBuilding(id))return {x:gate.x+(this.rng()-.5)*1.5,z:gate.z+(this.rng()-.5)*.75,enter:false};
    const st = stallSpot(this, id, npc, block); if (st) return { x: st.x, z: st.z, enter: false };
    if (OUTDOOR.has(id) || id === '@site') {
      const c = id === '@site' ? this.SITE : this.placeObj(id)?.center || npc.position;
      if (country[id]) return {x:c.x + (this.rng()-.5)*1.5, z:c.z + (this.rng()-.5)*.75, enter:false};
      if (block?.act === 'town:festival') {
        const spot = this.ctx.town?.agency?.joint?.festivalSpot?.(npc,c);
        if (spot) return spot;
      }
      const outing = block?.act === 'town:outing' || block?.act === 'town:festival';
      const r = outing ? 3.5 : id === 'square' ? 14 : id === 'park' ? 22 : id === 'pier' ? 5 : id === '@site' ? 3 : 12;
      let x, z;
      for (let k = 0; k < 6; k++) { // a spot you can stand on: not in the pond, a building or a bench (world colliders)
        const a = this.rng() * Math.PI * 2, rr = Math.sqrt(this.rng()) * r;
        x = c.x + Math.cos(a) * rr; z = c.z + Math.sin(a) * rr;
        if (!outing && id === 'pier') { x = c.x + (this.rng() - 0.5) * 6; z = c.z + (this.rng() - 0.5) * 50; }
        if (!outing && id === 'promenade') { x = c.x + (this.rng() - 0.5) * 420; z = c.z + (this.rng() - 0.5) * 4; }
        let bad = false; try { bad = !!this.ctx.world?.blocked?.(x, z, 0.45); } catch {}
        if (!bad) break;
      }
      return { x, z, enter: false };
    }
    const d = this.doorOf(id) || npc.position;
    return { x: d.x, z: d.z, enter: true };
  }
  nextRoam(npc) {
    const b = npc.goal?.block; const L = this.L;
    if (b?.circuit || b?.act==='pram') {
      const g = npc.goal, route = g.route ??= circuit(L, npc.home);
      if (route.length) {
        g.leg = ((g.leg ?? -1) + 1) % route.length;
        const point = route[g.leg];
        this.sys.walker.go(npc, point.x, point.z);
        npc.settled = false; npc.animMode = 'walk'; npc.hurry = false;
        return;
      }
    }
    let cx, cz, r;
    if (b?.patrol || b?.kind === 'patrol') { cx = 0; cz = 0; r = 120; }
    else if (b?.kind === 'browse') { cx = (L.XS[1] + L.XS[3]) / 2 + (this.rng() - 0.5) * 120; cz = this.rng() < 0.65 ? L.ZS[3] : L.ZS[2]; r = 45; }
    else if (b?.kind === 'rounds') { const h = this.placeObj(npc.home) || npc.position; cx = h.x; cz = h.z; r = 200; }
    else {
      // strollers drift toward wherever the player is, so the streets around them feel lived-in
      const pp = this.ctx.player?.position;
      if (pp && this.rng() < 0.55) { cx = pp.x; cz = pp.z; r = 90; }
      else { const h = this.placeObj(npc.home) || npc.position; cx = h.x; cz = h.z; r = 110; }
    }
    const nodes = L.NAV.nodes; let n = null;
    for (let k = 0; k < 12; k++) { const c = nodes[Math.floor(this.rng() * nodes.length)]; if (Math.hypot(c.x - cx, c.z - cz) < r) { n = c; break; } }
    if (!n) n = nodes[L.nearestNavNode(cx, cz)];
    const jog = b?.kind === 'stroll' && npc.traits.includes('sporty') && npc.age < 60;
    this.sys.walker.go(npc, n.x, n.z, { run: jog });
    npc.settled = false; npc.animMode = 'walk';
  }
  // ── arrival ──────────────────────────────────────────
  arrive(npc) {
    if(this.ctx.life?.roadTrips?.busy(npc)){npc.animMode='idle';return;}
    const g = npc.goal; if (!g) return;
    if (g.kind === 'checkout') return checkout(this,npc);
    if (g.kind === 'roam') {
      if (g.block?.circuit) {
        npc.settled = true; npc.animMode = 'idle'; npc.wanderT = 3;
        return;
      }
      // dawdle a moment (window-shopping lingers longer), then onward
      npc.settled = true; npc.animMode = 'idle'; npc.wanderT = (g.block?.kind === 'browse' ? 6 + this.rng() * 14 : 2 + this.rng() * 6); return;
    }
    const entering = npc.at !== g.place;
    npc.at = g.place; npc.hurry = false;
    if(g.graveside){
      npc.yaw=g.face;npc.settled=true;npc.animMode='idle';npc.wanderT=Infinity;npc.speed=0;
      return;
    }
    if (g.place === npc.home) npc.shopping = npc.carryingBag = false;
    // A closed shop cannot trigger purchases, and strolling within a park isn't another visit.
    if (entering && !g.enter && !npc._resync) announceArrival(this.sys, npc, g.place);
    if (g.enter) {
      const pid = g.place;
      if (CLOSED.has(pid)) {
        this.sys.hazard.patch(npc);
        this.setGoal(npc, this.sys.hazard.refuge(npc, g.block));
        return;
      }
      const job = JOBS[npc.jobKey];
      const worker = (g.block?.kind === 'work' || g.block?.kind === 'school') && job?.place === pid;
      const h = this.ctx.time.hour;
      if (g.block?.kind === 'visit' && g.block.act === 'agency' && !this.ctx.town?.agency?.joint?.canVisit?.(npc,pid)) {
        // An invitation can lapse while the volunteer is walking here.
        this.ctx.lives?.divert?.(npc.id, {kind:'home', place:npc.home, from:h, until:g.block.e});
        this.setGoal(npc, {kind:'home', place:npc.home, s:h, e:g.block.e});
        return;
      }
      // shut (no staff today)? LIVES turns them away (a line, a memory, somewhere else to go)
      if (!worker && this.ctx.lives?.turnedAway?.(npc, pid, g.block)) return;
      if (entering && !npc._resync && !worker && routeToTill(this,npc,g)) return;
      if (entering && !npc._resync) announceArrival(this.sys, npc, pid);
      if (npc.goal !== g || npc.override || npc.despawned) return;
      // A casual visit can end at a pavement table. A deliberate indoor
      // booking still needs a real room or counter after the door checks.
      const p = (pid === 'pub' && npc.pubSeat != null) || ['rain', 'storm'].includes(this.ctx.world?.weather) ? 0 : LINGER_OUTSIDE[pid] || 0;
      if (!worker && p && (!g.block || isFree(g.block)) && this.rng() < p * (pid === 'pub' ? (h > 16 ? 1.4 : 0.4) : 1) && this.claimFront(npc, pid)) {
        const f = npc.frontSpot; npc.inside=false; this.sys.walker.go(npc, f.x, f.z, { direct: true }); npc.goal = { ...g, kind: 'front' }; return;
      }
      const home = !worker && (this.isResidence(pid) || pid === 'home'), int = home && this.ctx.world?.interiors?.[pid]?.spots?.length;
      if (home && !int && g.block?.kind === 'visit' && pid !== npc.home && this.greet(npc, pid)) return; // the host lets them in
      const tag = g.block?.tag || (worker ? job.tag : null) || (g.block?.kind === 'church' ? 'pew' : null) || (int ? this.homeTag(npc, g.block) : null);
      const site = worker && pid === 'station' && this.ctx.world?.interiors?.[g.block.section]?.railway ? g.block.section : pid;
      if (site !== pid) npc.at = site;
      const spot = worker ? claimWorkSpot(this, npc, site, job, tag) : this.claimSpot(npc, pid, 'seat', tag);
      if (spot) {
        this.sys.walker.go(npc, spot.x, spot.z, { direct: true, room:!npc._resync && !spot.route && site });
        if (pid === 'school') schoolWalk(npc,null,spot);
        npc.goal = { ...g, kind: 'spot' }; npc.inside = true; return;
      }
      npc.inside = true; npc.hidden = true; npc.settled = true; npc.speed = 0; // no room to stand in (or a tagged spot taken): out of sight
      return;
    }
    const st = stallSpot(this, g.place, npc, g.block); if (st) { npc.yaw = st.yaw; npc.settled = true; npc.animMode = 'idle'; npc.speed = 0; npc.wanderT = Infinity; return; } // serving at a stall: stay put
    if (g.block?.act === 'town:festival' && Number.isFinite(g.face)) npc.yaw = g.face;
    if (country[g.place] || woodlandGates.has(g.place)) {
      npc.settled = true; npc.animMode = 'idle'; npc.wanderT = Infinity;
      npc.yaw = Math.PI; npc.speed = 0; return;
    }
    const wet = ['rain', 'storm'].includes(this.ctx.world?.weather);
    const outing = g.block?.act === 'town:outing' || g.block?.act === 'town:festival';
    // Stay within the meeting area. A full bench means standing with the group.
    if (!wet && (outing ? g.place === 'park' : this.rng() < (npc.age > 60 ? 0.65 : 0.4))) {
      const c = this.placeObj(g.place)?.center || npc.position;
      const seat = this.claimBench(npc, c, outing ? 6 : g.place === 'promenade' ? 80 : 55);
      if (seat) { npc.goal = { ...g, kind: 'bench' }; this.sys.walker.go(npc, seat.x + Math.sin(seat.rotY) * 0.5, seat.z + Math.cos(seat.rotY) * 0.5, { direct: Math.hypot(seat.x - npc.position.x, seat.z - npc.position.z) < 25 }); return; }
    }
    npc.settled = true; npc.animMode = 'idle'; npc.wanderT = 4 + this.rng() * 14;
  }
  settleAtSpot(npc) {
    const s = npc.spot || npc.bench || npc.frontSpot; if (!s) return;
    npc.settled = true; npc.speed = 0;
    finishCounterMeal(this.ctx,npc);
    // An exhausted route can finish on the wrong side of a fence.
    if (npc.goal?.kind === 'bench' && Math.hypot(s.x - npc.position.x, s.z - npc.position.z) > 1.5) {
      this.releaseBench(npc);
      npc.goal.kind = 'place'; npc.animMode = 'idle'; npc.wanderT = 10;
      return;
    }
    if (s.tag?.startsWith('visit:') && npc.goal?.block?.who) this.ctx.lives?.atBed?.(npc,npc.goal.block.who);
    if (s.rotY != null) npc.yaw = s.rotY; else if (s.yaw != null) npc.yaw = s.yaw;
    if (npc.bench) { npc.position.x = s.x + Math.sin(s.rotY) * 0.08; npc.position.z = s.z + Math.cos(s.rotY) * 0.08; }
    else if (npc.spot) { npc.position.x = s.x; npc.position.z = s.z; }
    if ((npc.spot && s.kind === 'seat') || npc.bench) { npc.animMode = 'sit'; npc.seatY = s.seatH ?? 0.45; }
    else npc.animMode = 'idle';
    npc.floorY = (npc.spot || npc.bench) && Number.isFinite(s.y) ? s.y : null;
    if (npc.floorY != null) npc.position.y = npc.floorY;
    npc._dirty = true;
  }
  // ── bus stops ────────────────────────────────────────
  joinQueue(npc, stop) {
    let q = this.queues.get(stop.id); if (!q) this.queues.set(stop.id, q = []);
    if (!q.includes(npc)) q.push(npc);
    npc.queueStop = stop;
  }
  leaveQueue(npc) { if (npc.bench?.busStop) this.releaseBench(npc); if (!npc.queueStop) return; const q = this.queues.get(npc.queueStop.id); if (q) { const i = q.indexOf(npc); if (i >= 0) q.splice(i, 1); } npc.queueStop = null; }
  queuePos(stop, i) {
    const along = stop.road?.startsWith('Rx') ? { x: 1, z: 0 } : { x: 0, z: 1 };
    return { x: stop.x + along.x * (1.2 + i * 0.8), z: stop.z + along.z * (1.2 + i * 0.8) };
  }

  blockNow(npc) { return npc.plan ? blockAt(npc.plan, this.ctx.time.hour) : null; }
  // ── per-think update ─────────────────────────────────
  think(npc) {
    if((npc.tableRun||npc.busVehicle!=null)&&!npc.override)return;
    const ctx = this.ctx, t = ctx.time;
    if (npc.animMode === 'sit' && npc.spot?.kind !== 'seat' && !npc.bench && npc.override?.type !== 'sit' && !npc.carried && !npc.storyGesture) { npc.animMode = 'idle'; npc.floorY = null; npc._dirty = true; }
    if (npc.override) return this.thinkOverride(npc);
    if (ctx.life?.roadTrips?.busy(npc)) return;
    if (finishingVisit(ctx,npc)) return;
    if (npc.driving?.cab) return;
    if (this.doorTick(npc)) return; // on a doorstep, letting someone in or seeing them off (routine-home.js)
    if (npc._hzHold) return; // a fire just broke out where they are: the evacuation (hazard.js) takes over in a second
    if (!npc.plan) return;
    if (npc.driving) { if (t.worldSeconds < npc.driving.until) return; npc.driving = null; npc.hidden = false; npc.nav.arrived = true; this.sys.snapY?.(npc); this.arrive(npc); return; }
    if (CLOSED.size) this.sys.hazard.patch(npc);

    if ((npc.onBus || npc.goal?.kind === 'bus') && this.sys.busRides.think(npc)) return;
    if (npc.onBus) return;
    const h = t.hour;
    const cur = blockAt(npc.plan, h);
    let want = cur;
    // set off early for the next block if it's somewhere else
    const i = npc.plan.indexOf(cur), next = npc.plan[i + 1];
    const stayForOuting = (finishingLibraryVisit(cur,next) ||
      cur.tag?.startsWith?.('pitch/')&&isFree(next) ||
      (cur.act==='inquiry'||cur.act==='research'||cur.act==='vocational training')&&isFree(next) ||
      country[cur.place] || woodlandGates.has(cur.place)&&!this.isBuilding(cur.place) ||
      cur.act==='town:outing' || cur.act==='town:festival' || cur.act==='town:circle' ||
      cur.act==='a&e' || cur.act==='pharmacy' || cur.careReturn && npc.at!==npc.home) &&
      !['work','school','patient'].includes(next?.kind);
    // Don't leave a child halfway home to get a head start on a shift.
    const handOver = cur.escort && (npc.at!==cur.place || cur.escort.children.some(id=>{
      const child=this.sys.byId.get(id);
      return child && !child.life?.hospital && !child.life?.dead && child.at!==cur.place;
    }));
    if (next && next.place !== cur.place && cur.kind !== 'work' && cur.kind !== 'school' && cur.act !== 'collect' && cur.act!=='gate duty' && !handOver && !npc.life?.foodDrop && !stayForOuting) {
      const tgt = this.doorOf(next.place) || this.placeObj(next.place)?.center;
      if (tgt) {
        const dist = Math.hypot(tgt.x - npc.position.x, tgt.z - npc.position.z);
        const wk = next.kind === 'work' || next.kind === 'school';
        // Allow time for junctions and the walk from the stop. A late worker
        // still has to reach the door, wherever the camera is pointing.
        const lead = Math.min(wk ? 2.25 : 0.45, (dist * (wk ? 1.35 : 1) / npc.walkSpeed) * t.timeScale / 3600 + (wk ? Math.min(.2,dist/450) : 0));
        // a do with a set time (a guest's block.arrive, lives/hosting.js): set off when the walk would otherwise miss it
        const due = Number.isFinite(next.arrive) && next.arrive - h < Math.min(2.5, (dist * 1.3 / npc.walkSpeed) * t.timeScale / 3600 + 0.05);
        if ((next.s - h < lead || due) && !(next.act==='town:circle' && next.tag==='ceremony')) want = next;
      }
    }
    if (want === cur && Number.isFinite(cur.arrive) && npc.goalBlock !== cur && !npc.goalBlock?.arrive && cur.place !== npc.at) { // a guest whose block began early: leave when the walk needs it
      const d = this.doorOf(cur.place); if (d && cur.arrive - h > (Math.hypot(d.x - npc.position.x, d.z - npc.position.z) * 1.3 / npc.walkSpeed) * t.timeScale / 3600 + 0.1) return;
    }
    // Don't turn back partway through an early departure. This only applies
    // to a journey. A pupil at a desk hasn't left for lunch in the same school.
    // A new visit can split a home block in two. The old home destination
    // is only a return journey if it belongs to the later slot.
    if (want === cur && !handOver && cur.act!=='collect' && cur.act!=='gate duty' && next &&
      cur.place !== next.place && next.act!=='town:circle' && npc.goalBlock && npc.goalBlock.s===next.s &&
      npc.goalBlock.place===next.place && npc.goalBlock.kind===next.kind && h<next.s) want=next;
    // A teacher staying late or walking across the yard to meet a child
    // needn't leave the school and come back through the front gate.
    const inYard=npc.inside && npc.at==='school' && npc.goalBlock?.place==='school' &&
      want.place==='school' && (want.act==='gate duty' || want.act==='collect');
    if (want !== npc.goalBlock && !inYard && !(npc.goalBlock && (want.act==='town:circle')===(npc.goalBlock.act==='town:circle') && (want.act==='town:festival')===(npc.goalBlock.act==='town:festival') && (want.act==='town:outing')===(npc.goalBlock.act==='town:outing') && want.place === npc.goalBlock.place && want.kind === npc.goalBlock.kind && !!want.patrol === !!npc.goalBlock.patrol)) {
      // a chat can hold someone a little while unless they're due at work
      if (npc.chatWith && !(want.kind === 'work' || want.kind === 'school')) return;
      this.setGoal(npc, want);
      return;
    }
    if (want !== npc.goalBlock) {
      const re = (want.tag || null) !== (npc.goalBlock?.tag || null) && npc.at === want.place && npc.inside;
      npc.goalBlock = want; if (npc.goal) npc.goal.block = want;
      if (re) this.reseat(npc, want); // the school bell: playground -> desks, desks -> playground
    }
    if(npc.hidden&&npc.inside&&npc.at===want.place&&want.tag?.startsWith?.('pitch/')&&!npc.spot){
      this.reseat(npc,want);
      return;
    }
    personalOrder(this,npc);
    setCompanion(this.sys, npc);
    if (npc.at === 'school') playground(this,npc);
    if (rainBreak(this, npc)) return;
    if (npc.backUntil || (npc.goal?.kind === 'spot' && npc.goalBlock?.kind === 'work' && npc.settled)) backRoom(this, npc); // a minute in the back (staffspot.js)
    // roaming: dawdle then go on
    if (npc.goal?.kind === 'roam' && npc.settled && !npc.chatWith) {
      npc.wanderT -= this.sys.thinkDt;
      if (npc.wanderT <= 0) this.nextRoam(npc);
    }
    // outdoors at a place: mill about
    if (npc.goal?.kind === 'place' && !npc.goal.enter && npc.settled && !npc.chatWith && npc.animMode !== 'sitGround') {
      npc.wanderT -= this.sys.thinkDt;
      if (npc.wanderT <= 0) { const tg = (npc.goal.block?.act !== 'town:outing' && npc.goal.block?.act !== 'town:festival' && this.sys.obstacle?.millTarget(npc)) || this.targetFor(npc, npc.goal.place, npc.goal.block); if (tg.face != null) npc.goal.face = tg.face; npc.settled = false; npc.animMode = 'walk'; this.sys.walker.go(npc, tg.x, tg.z, { direct: Math.hypot(tg.x - npc.position.x, tg.z - npc.position.z) < 30 }); }
    }
  }
  reseat(npc, block) {
    const old=npc.spot;
    this.releaseSpot(npc); npc.floorY = null; npc.settled = false;
    const spot = this.claimSpot(npc, block.place, 'seat', block.tag || null);
    if (spot) {
      npc.hidden = false; npc.goal = { ...(npc.goal || {}), kind: 'spot', place: block.place, block };
      this.sys.walker.go(npc, spot.x, spot.z, { direct:true,room:!old?.route&&!spot.route&&block.place });
      if (block.place==='school') schoolWalk(npc,old,spot);
    }
    else { npc.hidden = true; npc.settled = true; }
  }
  // ── story overrides ──────────────────────────────────
  thinkOverride(npc) {
    const o = npc.override;
    if (following(npc)) return followPlayer(this,npc);
    if (o.type === 'follow') {
      const tp = o.target === 'player' ? this.ctx.player?.position : o.target?.position;
      if (!tp) return;
      const d = Math.hypot(tp.x - npc.position.x, tp.z - npc.position.z);
      if (d > (o.dist || 2.2) + 1.2) { if (!npc.nav.dest || Math.hypot(npc.nav.dest.x - tp.x, npc.nav.dest.z - tp.z) > 2) this.sys.walker.go(npc, tp.x, tp.z, { direct: d < 25, run: d > 12 }); }
      else if (npc.nav.dest && d < (o.dist || 2.2)) { this.sys.walker.stop(npc); npc.animMode = 'idle'; }
      if (o.until && this.ctx.time.worldSeconds > o.until) this.sys.setOverride(npc, null);
    }
  }
  startOverride(npc, o) {
    this.ctx.life?.roadTrips?.interrupt(npc);
    if (following(npc)) return beginFollow(this,npc,o);
    this.sys.social.endChat(npc);
    if (npc.inside && o.type !== 'hide') this.leave(npc);
    this.releaseSpot(npc); this.releaseFront(npc); this.leaveQueue(npc); this.releaseBench(npc);
    if (npc.onBus) { npc.onBus = false; this.sys.busRides?.riders?.delete(npc); } // an override ends the ride (else they stay 'on the bus' for good after release)
    npc.goalBlock = null; npc.goal = null; npc.settled = false;
    switch (o.type) {
      case 'goTo': {
        let x = o.x, z = o.z;
        if (o.place) { const d = this.isBuilding(o.place) ? this.doorOf(o.place) : this.placeObj(o.place)?.center || this.doorOf(o.place); if (d) { x = d.x; z = d.z; } }
        if (!Number.isFinite(x) || !Number.isFinite(z)) { x = npc.position.x; z = npc.position.z; } // nowhere to go: arrive where you are
        o._dest = { x, z }; npc.animMode = 'walk';
        this.sys.walker.go(npc, x, z, { run: o.run, direct: o.direct });
        break;
      }
      case 'hide': npc.hidden = true; npc.inside = true; this.sys.walker.stop(npc); break;
      case 'sit': this.sys.walker.stop(npc); npc.animMode = o.ground ? 'sitGround' : 'sit'; npc.seatY = o.seatY ?? 0.45; if (o.at) { npc.position.x = o.at.x; npc.position.z = o.at.z; } break;
      case 'idle': case 'stand': default:
        this.sys.walker.stop(npc); npc.animMode = 'idle';
        if (o.at) { npc.position.x = o.at.x; npc.position.z = o.at.z; }
        break;
    }
    if (o.face != null) npc.yaw = typeof o.face === 'number' ? o.face : Math.atan2(o.face.x - npc.position.x, o.face.z - npc.position.z);
    if (o.anim) npc.storyGesture = o.anim;
    if (o.type !== 'hide') npc.hidden = !!o.hidden;
    if (o.carried) { npc.carried = true; this.sys.walker.stop(npc); }
  }
  overrideArrived(npc) {
    const o = npc.override;
    if (o?.type === 'goTo') {
      if (o.econErrand && npc.goal?.kind!=='checkout' &&
          routeToTill(this,npc,{place:o.place},true)) return;
      const served = !o.econErrand || npc.goal?.kind!=='checkout' ||
        atTill(this.ctx,npc,o.place)&&this.ctx.staffing?.present?.(o.place)?.length;
      if (o.place && o.enter && this.isBuilding(o.place)) { npc.inside = true; npc.hidden = true; npc.at = o.place; }
      npc.animMode = 'idle'; o.done = true;
      if (o.face != null) npc.yaw = typeof o.face === 'number' ? o.face : Math.atan2(o.face.x - npc.position.x, o.face.z - npc.position.z);
      if(served)announceArrival(this.sys, npc, o.place || null);
      const res = o._resolve; o._resolve = null; res?.(!!served);
      if (o.then === 'release') this.sys.setOverride(npc, null);
    }
  }

  // Put someone where their schedule says they'd be right now (time jumps, first load).
  resync(npc, scatter = true) {
    if (npc.override || npc.driving?.cab || !npc.plan || this.ctx.life?.roadTrips?.busy(npc)) return;
    if (CLOSED.size) this.sys.hazard.patch(npc);
    const h = this.ctx.time.hour; const b = blockAt(npc.plan, h);
    this.sys.social.endChat(npc); this.leave(npc); this.sys.walker.stop(npc);
    if (npc.onBus) { npc.onBus = false; npc.hidden = false; this.sys.busRides.riders.delete(npc); }
    npc.goalBlock = b;
    const roam = b.kind === 'stroll' || b.kind === 'patrol' || b.kind === 'rounds' || b.kind === 'browse' || b.patrol;
    // some people are caught mid-journey (only when the block just started)
    const sinceStart = h - b.s;
    const prevB = npc.plan[npc.plan.indexOf(b) - 1];
    if (scatter && !roam && prevB && prevB.place !== b.place && sinceStart < 0.6 && this.rng() < 0.75) {
      const from = this.isBuilding(prevB.place) ? this.doorOf(prevB.place) : this.placeObj(prevB.place)?.center;
      const to = this.targetFor(npc, b.place, b);
      if (from && to) {
        const path = this.L.findPath(from.x, from.z, to.x, to.z);
        if (path.length > 2) {
          const k = Math.min(path.length - 2, Math.floor(path.length * Math.min(0.9, sinceStart / 0.6 * 0.8 + this.rng() * 0.3)));
          npc.position.x = path[k].x; npc.position.z = path[k].z;
          npc.goal = { kind: 'place', place: b.place, block: b, ...to };
          npc.nav.dest = { x: to.x, z: to.z }; npc.nav.path = path; npc.nav.i = k + 1; npc.nav.pending = false; npc.nav.arrived = false; npc.nav.refine = true; // walker.js checks it against the colliders
          npc.animMode = 'walk'; npc.yaw = Math.atan2(path[k + 1].x - path[k].x, path[k + 1].z - path[k].z);
          return;
        }
      }
    }
    if (b.kind === 'away') { npc.goal = { kind: 'bus', place: '@bus', block: b, away: true, from: this.sys.busRides.nearestStop(npc.position.x, npc.position.z).stop }; npc.onBus = true; npc.hidden = true; npc.boardedAt = this.ctx.time.worldSeconds; this.sys.busRides.riders.add(npc); return; }
    if (roam && b.circuit) {
      const d = this.doorOf(npc.home) || npc.position;
      npc.position.x = d.x; npc.position.z = d.z;
      npc.goal = { kind: 'roam', block: b }; this.nextRoam(npc); return;
    }
    if (roam) {
      const h0 = this.placeObj(npc.home); const c = b.patrol ? this.placeObj('police')?.entrance : b.kind === 'browse' ? { x: (this.L.XS[1] + this.L.XS[3]) / 2, z: this.L.ZS[3] } : (h0?.entrance || npc.position);
      const nodes = this.L.NAV.nodes; const n = nodes[this.L.nearestNavNode(c.x + (this.rng() - 0.5) * 120, c.z + (this.rng() - 0.5) * 120)];
      npc.position.x = n.x; npc.position.z = n.z; npc.goal = { kind: 'roam', block: b }; this.nextRoam(npc); return;
    }
    const tgt = this.targetFor(npc, b.place, b);
    npc.position.x = tgt.x; npc.position.z = tgt.z;
    npc.goal = { kind: 'place', place: b.place, block: b, ...tgt };
    npc.nav.arrived = true;
    npc._resync = true; this.arrive(npc); npc._resync = false; // (a time jump: no doorstep scenes)
    if (npc.spot || npc.frontSpot || npc.bench) { const s = npc.spot || npc.frontSpot || npc.bench; npc.position.x = s.x; npc.position.z = s.z; this.sys.walker.stop(npc); this.settleAtSpot(npc); }
  }
}
Object.assign(Routine.prototype, SeatMethods, HomeMethods, { toCounter(npc, id) { return toCounter(this, npc, id); } }); // frontage huddles and bench seats (routine-seats.js); the counter bell (staffspot.js)
