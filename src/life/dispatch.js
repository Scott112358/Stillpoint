// Emergency dispatch (PHONES, round 4): police cars from Merrowby Police Station, ambulances from St Agnes
// and the fire engine from Merrowby Fire Station drive to a 999 call through the ordinary traffic system
// (blue lights: traffic ahead pulls over, red lights are crossed with care), stop at the kerb by the scene,
// do their job, then go home. Turnout time depends on how many crew are on shift (ctx.lives.staff, with a
// fallback from the npc schedules), so a short-staffed shift really is slower. Deterministic: no Math.random.
// Each job: called -> turnout -> enroute -> onscene -> (ambulance: transport -> handover) -> return -> done.
import { moveLat } from './lateral.js';
import { FireFx } from './firefx.js';
import { boardWatch, followEngine, standDown, fireWatch } from './fire-watch.js';

export const SERVICES = {
  police: { model: 'police', place: 'police', crew: 2, turnout: 10, scene: 26, label: 'police car' },
  ambulance: { model: 'ambulance', place: 'hospital', crew: 2, turnout: 14, scene: 18, label: 'ambulance', reserve: 2 },
  fire: { model: 'fire', place: 'firestation', crew: 2, turnout: 20, scene: 30, label: 'fire engine' }, // 2 riders minimum; a full watch (4+) turns out fastest
};
const STAGES = ['called', 'turnout', 'enroute', 'onscene', 'transport', 'handover', 'return', 'done'];

// Directed lanes matter. A route to the right junction can still approach
// the kerb from the wrong side, creating an endless circuit. Cache only fixed
// road costs per goal. Current obstruction checks remain live at every turn.
const costs = new WeakMap();
function laneCosts(G,goal) {
  if(costs.has(goal))return costs.get(goal);
  const best=new Map([[goal,0]]), queue=[goal];
  while(queue.length) {
    const out=queue.shift();
    for(const t of G.turns) {
      if(t.outLane!==out)continue;
      const score=best.get(out)+out.len/out.limit+t.len/t.limit;
      if(score>=(best.get(t.inLane)??Infinity))continue;
      best.set(t.inLane,score);
      if(!queue.includes(t.inLane))queue.push(t.inLane);
    }
  }
  costs.set(goal,best);
  return best;
}
export const RouteMixin = {
  goalTurn(v,lane,ex) {
    const goal=v.goalLane;
    if(!goal)return null;
    const cost=laneCosts(this.G,goal);
    let best=null,bd=Infinity;
    for(const t of ex) {
      const out=t.outLane;
      if(!out||!cost.has(out))continue;
      const d=cost.get(out)+out.len/out.limit+t.len/t.limit+(this._exitBlocked?.(t)?1e6:0);
      if(d<bd){bd=d;best=t;}
    }
    return best;
  }
};

export class Dispatch {
  constructor(ctx, traffic) {
    this.ctx = ctx; this.traffic = traffic; this.G = traffic.G; this.L = ctx.layout;
    Object.assign(Object.getPrototypeOf(traffic), RouteMixin);
    this.fx = new FireFx(ctx);
    this.jobs = []; this.done = []; this.log = []; this.seq = 0; this.T = 0; this.tick = 0;
    this.stats = { calls: 0, dispatched: 0, arrived: 0, resolved: 0, queued: 0, mutualAid: 0, responses: [] };
    this.stations = {};
    for (const [svc, S] of Object.entries(SERVICES)) {
      const p = this.L.place(S.place); if (!p) continue;
      let at = p.entrance;
      if (svc === 'ambulance') at = { x: p.x + 16, z: p.entrance.z }; // A&E canopy at the east end of the front
      this.stations[svc] = { at, slot: this.laneFor(at.x, at.z) };
    }
    traffic.emergT = Infinity; // real 999 calls replace the old random siren runs (the patrol car and ambulance still roam)
  }
  // Nearest kerb-side lane: the incident must be on the lane's LEFT (UK kerb side). Returns {lane, s}.
  laneFor(x, z, maxD = 40) {
    let best = null, bd = maxD;
    for (const ln of this.G.lanes) {
      if (ln.road === 'R_airport') continue;
      const pr = ln.project(x, z); if (pr.d >= bd) continue;
      const { x: lx, z: lz, hx, hz } = ln.sample(pr.s, {});
      if ((x - lx) * hz + (z - lz) * -hx < -0.5) continue; // on the right-hand side: wrong lane
      bd = pr.d; best = { lane: ln, s: Math.max(8, Math.min(ln.stopS - 4, pr.s)) };
    }
    return best;
  }
  say(text) { const t = this.ctx.time; const line = `[${t.clockString?.() ?? ''} d${t.day ?? 0}] ${text}`; this.log.push(line); if (this.log.length > 200) this.log.shift(); this.ctx.debug?.phones?.onLog?.(line); }
  // ── crews ──────────────────────────────────────────────────────────────────
  crew(svc) {
    const S = SERVICES[svc]; const lv = this.ctx.lives;
    let list = null;
    try { if (lv && !lv.stub && typeof lv.staff === 'function') list = lv.staff(S.place); } catch { list = null; }
    let n;
    if (this.crewOverride && this.crewOverride[svc] != null) return this.crewOverride[svc]; // debug: stage a short-staffed shift
    if (Array.isArray(list) && (list.length || this._hasWorkers(S.place))) n = list.length;
    else if (this._hasWorkers(S.place)) n = this._onShift(S.place);
    else n = svc === 'fire' ? this._retained() : 0;
    if (svc === 'fire' && Array.isArray(list) && this._hasWorkers(S.place)) {
      // Staff already out on a call still occupy a unit. Losing them from
      // the capacity count would keep requesting unnecessary mutual aid.
      n = fireWatch(this.ctx).length + this.jobs.reduce((sum,j) =>
        sum + (j.stage !== 'done' ? j.fireCrew?.length || 0 : 0), 0);
    }
    if (S.reserve) n = Math.max(0, n - S.reserve); // the ward keeps its minimum; the rest can crew ambulances
    return n;
  }
  _hasWorkers(place) { const l = this.ctx.npcs?.list; return !!l?.some((n) => n.workPlace === place || n.work === place); }
  _onShift(place) {
    const l = this.ctx.npcs?.list; if (!l) return 0; const h = this.ctx.time.hour; let n = 0;
    for (const p of l) { if (p.workPlace !== place && p.work !== place) continue; const b = blockAt(p.plan, h); if (b && b.kind === 'work' && !p.sick && !p.dayOff) n++; }
    return n;
  }
  // No firefighters in the population (LIVES may add them): a retained crew paged from home, thinner at night.
  _retained() { const h = this.ctx.time.hour; return h >= 7 && h < 19 ? 6 : 4; }
  // ── requests ───────────────────────────────────────────────────────────────
  // request({service, at:{x,z}, reason, caller, incident, fire, patient, severity}) -> job (or null)
  request(o) {
    const S = SERVICES[o.service]; if (!S || !o.at) return null;
    const slot = this.laneFor(o.at.x, o.at.z, 60);
    // a call about a fire that is already burning (the story's bakery, a house) gets the hose on that fire
    const job = { id: `job${++this.seq}`, service: o.service, at: { x: o.at.x, z: o.at.z }, reason: o.reason || '', caller: o.caller || null, incident: o.incident || null,
      patient: o.patient || null, severity: o.severity ?? 1, fire: o.fire || (o.service === 'fire' ? this.fx.hazardAt(o.at.x, o.at.z, 25) : null), slot, stage: 'called', t0: this.T, stageT: 0, v: null, delay: 0, crew: 0, mutual: false, note: o.note || '' };
    if (!slot) { this.say(`${o.service}: no road near (${o.at.x | 0}, ${o.at.z | 0}); call logged only`); return null; }
    if (job.fire) {
      const onCall = this.jobs.find(j => j.fire === job.fire && j.stage !== 'done' && !j.resolved);
      if (onCall) return onCall;
    }
    this.stats.calls++; this.jobs.push(job); this._assign(job);
    return job;
  }
  _assign(job) {
    const S = SERVICES[job.service], crew = this.crew(job.service); job.crew = crew;
    const busy = this.jobs.filter((j) => j !== job && j.service === job.service && j.stage !== 'done' &&
      (j.v || job.service !== 'police' && j.stage === 'turnout')).length;
    const units = crew <= 0 ? 0 : Math.max(1, Math.floor(crew / S.crew));
    // a patrolling police car / roaming ambulance close by can be diverted at once (it is already crewed)
    const roam = job.service === 'police' ? this.traffic.police : job.service === 'ambulance' ? this.traffic.ambulance : null;
    if (roam && roam.active && roam.path && !roam.job &&
        !this.jobs.some(j=>j!==job && j.roam===roam && j.stage==='turnout') &&
        Math.hypot(roam.x - job.at.x, roam.z - job.at.z) < 260) {
      job.delay = 3; job.roam = roam; job.stage = 'turnout'; job.stageT = 0; job.crewNote = 'patrol unit diverted';
      this.say(`${job.id} ${job.service}: ${S.label} ${roam.id} on patrol diverted (${Math.round(Math.hypot(roam.x - job.at.x, roam.z - job.at.z))} m away) to ${job.reason || 'a call'}`);
      return;
    }
    if (crew <= 0) {
      job.mutual = true; job.slow = true; job.delay = 90; this.stats.mutualAid++;
      job.crewNote = `no ${S.place} crew on shift: unit requested from Bryncoed`;
    } else if (busy >= Math.min(units, 2)) {
      job.stage = 'queued'; job.slow = true; job.stageT = 0; this.stats.queued++; this.say(`${job.id} ${job.service}: all ${units} unit(s) busy (crew ${crew}); call queued`); return;
    } else {
      const f = crew >= 2 * S.crew ? 1 : crew >= S.crew ? 1.8 : 3.2;
      job.delay = S.turnout * f; job.slow = f >= 3; job.crewNote = `crew ${crew} on shift (needs ${S.crew}) → turnout ×${f}`;
      const kit = this.ctx.activities?.state?.watchKit;
      if (job.service === 'fire' && kit?.until > this.ctx.time.worldSeconds) {
        job.delay *= .75;
        job.crewNote += ', spare kit already packed';
        this.ctx.activities.state.watchKit = null;
      }
    }
    job.stage = 'turnout'; job.stageT = 0;
    this.say(`${job.id} ${job.service}: ${job.crewNote}; turnout ${job.delay.toFixed(0)} s sim`);
  }
  _setStage(job, st) { job.stage = st; job.stageT = 0; job.lastMoving = 0; this.ctx.bus.emit('phones:dispatch', this.pub(job)); }
  pub(job) { return { id: job.id, service: job.service, stage: job.stage, at: job.at, reason: job.reason, caller: job.caller, unit: job.v?.id || null, crew: job.crew, mutualAid: job.mutual, delay: +job.delay.toFixed(1), response: job.response ?? null }; }
  // ── vehicles ───────────────────────────────────────────────────────────────
  _launch(job) {
    const S = SERVICES[job.service], T = this.traffic;
    let v = job.roam || null;
    if (!v) {
      v = T._free(S.model); if (!v) { job.stageT = job.delay - 2; return false; }
      const st = job.mutual ? this._edgeSlot(job.at) : this.stations[job.service]?.slot; if (!st) return false;
      for (const u of st.lane.vehicles) if (Math.abs(u.s - st.s) < 12) { job.stageT = job.delay - 1; return false; } // wait for a gap
      T._activate(v, st.lane, st.s, 0); job.own = true;
    }
    v.job = job; job.v = v; v.keep = true; v.moment = MOMENTS[job.service];
    if (job.service === 'fire') boardWatch(this.ctx, job, S.crew);
    this._goal(v, job.slot, true);
    this._setStage(job, 'enroute'); this.stats.dispatched++;
    this.say(`${job.id} ${job.service}: ${v.id} ${job.roam ? 'diverted' : job.mutual ? 'mutual aid from the edge of town' : 'leaves ' + S.place} → (${job.at.x | 0}, ${job.at.z | 0})`);
    return true;
  }
  _edgeSlot(at) { const x = at.x < 0 ? this.L.XS[this.L.NX] : this.L.XS[0]; return this.laneFor(x, at.z, 200) || this.stations.police?.slot; }
  _goal(v, slot, siren) {
    const T = this.traffic; v.goalLane = slot.lane; v.stopLane = slot.lane; v.stopAt = slot.s; v.pullDone = false; v.stillT = 0;
    // If already beyond a call on this road, complete a circuit before stopping.
    if(v.path===slot.lane && v.s+v.half>slot.s+3)v.stopLane=null;
    if (v.path?.kind === 'lane' && !v.committed) { v.n1 = T._pickTurn(v, v.path); v.n2 = v.n1 ? v.n1.nexts[0] : null; }
    this._siren(v, siren);
  }
  _siren(v, on) {
    const T = this.traffic, i = T.sirens.indexOf(v);
    if (on && i < 0) { v.emergency = true; v.emergencyT = 1e9; T.sirens.push(v); this.ctx.bus.emit('life:siren', { on: true, kind: v.kind, id: v.id, x: v.x, z: v.z, vehicle: v }); T.dirty = true; }
    else if (!on && i >= 0) { T.sirens.splice(i, 1); this.ctx.bus.emit('life:siren', { on: false, kind: v.kind, id: v.id, x: v.x, z: v.z, vehicle: v }); }
  }
  // at the stop point, or held up within a few car lengths of it for a while (a queue, a parked car)
  _arrived(v, dt = 0) {
    if (v.path !== v.stopLane || v.speed > 0.25) { v.stillT = 0; return false; }
    const g = v.stopAt - (v.s + v.half); v.stillT = (v.stillT || 0) + dt;
    return g < 3.5 || (g < 18 && v.stillT > 4);
  }
  _park(v) { v.broken = true; v.brokenT = 1e9; v.hazard = false; v.goalLane = null; v.stopLane = null; }
  _unpark(v) { v.brokenT = 0; } // Traffic._breakdowns frees it next step and steers it off the kerb
  _release(job) {
    if (job.fireCrew) standDown(this.ctx, job);
    if (job.fireCrew && !job.v && job.roam) job.v = job.roam;
    const v = job.v; if (!v) return; const T = this.traffic;
    this._siren(v, false); v.goalLane = null; v.stopLane = null; v.job = null; v.emergency = false; v.dest = null;
    if (job.own) T._deactivate(v); else { v.keep = false; if (v.broken) this._unpark(v); }
    job.v = null;
  }
  // ── per step (sim seconds) ─────────────────────────────────────────────────
  update(dt) {
    this.fx.update(dt);
    if (dt <= 0) return;
    this.T += dt;
    for (const job of this.jobs) {
      if (job.fireCrew && job.stage !== 'done') followEngine(this.ctx, job);
      this._stepJob(job, dt);
    }
    for (let i = this.jobs.length - 1; i >= 0; i--) if (this.jobs[i].stage === 'done') { this.done.push(this.jobs[i]); this.jobs.splice(i, 1); if (this.done.length > 40) this.done.shift(); }
  }
  _stepJob(job, dt) {
    job.stageT += dt; const v = job.v, S = SERVICES[job.service];
    if (v && job.loaded && job.patient && job.patient!=='player' &&
        (job.stage==='transport' || job.stage==='onscene')) {
      // Keep a boarded patient's location with their crew until handover.
      const n=this.ctx.npcs?.get?.(job.patient);
      if (n?.life?.collapsed?.job===job.id) {
        n.position.x=v.x; n.position.z=v.z;
      }
    }
    switch (job.stage) {
      case 'queued': if (job.stageT > 4) {
        job.stageT = 0;
        const busy = this.jobs.some(j => j !== job && j.service === job.service && (j.v || j.stage === 'turnout') && j.stage !== 'done' && j.stage !== 'return');
        const ret = this.jobs.find(j => j !== job && j.service === job.service && j.stage === 'return' && j.v);
        if (ret) {
          const u = ret.v; ret.v = null; ret.stage = 'done'; u.job = null;
          job.roam = u; job.own = ret.own; job.delay = 2; job.stage = 'turnout';
          if (job.service === 'fire') {
            job.fireCrew = ret.fireCrew; job.mutual = ret.mutual;
            ret.fireCrew = null; ret.roam = null;
          }
          this.say(`${job.id}: ${u.id} re-tasked on its way home`);
        } else if (!busy) this._assign(job);
      } break;
      case 'turnout': if (job.stageT >= job.delay) this._launch(job); break;
      case 'enroute': {
        if (!v?.path) break;
        if (v.path === v.stopLane && !v.pullDone && v.stopAt - v.s < 30) { v.pullDone = true; if (this.traffic._pullRoom(v, v.half, Math.max(4, v.stopAt - v.s), -1.3, 1.3)) moveLat(v, v.s, Math.max(v.s + 6, v.stopAt - v.half), v.wid > 2.2 ? -1.0 : -1.3); }
        if (this._arrived(v, dt)) { this._park(v); this._siren(v, false); job.response = this.T - job.t0; this.stats.arrived++; this.stats.responses.push({ id: job.id, service: job.service, sim: +job.response.toFixed(1), crew: job.crew, mutual: job.mutual }); this._setStage(job, 'onscene'); this.say(`${job.id} ${job.service}: ${v.id} on scene after ${job.response.toFixed(0)} s sim (${(job.response * this.ctx.time.timeScale / 60).toFixed(0)} game min)`); this.ctx.debug?.phones?.onScene?.(job); }
        else this._unstick(job, v);
        break;
      }
      case 'onscene': this._onScene(job, v, S, dt); break;
      case 'transport': if (!v?.path) break; if (this._arrived(v, dt)) { this._park(v); this._siren(v, false); this._setStage(job, 'handover'); this.say(`${job.id}: ${v.id} at St Agnes with ${job.patientName || 'the patient'}`); this.ctx.debug?.phones?.onHandover?.(job); } else this._unstick(job, v); break;
      case 'handover': if (job.stageT > 6) { this._unpark(v); this._home(job); } break;
      case 'return': if (!v?.path) { if (job.fireCrew) this._release(job); job.stage = 'done'; break; } if (!job.own) { if (job.stageT > 2) { this._release(job); job.stage = 'done'; } break; } if (this._arrived(v, dt) || job.stageT > 240 || (job.mutual && job.stageT > 40 && this._far(v, 120))) { this._release(job); job.stage = 'done'; this.say(`${job.id}: ${job.mutual ? 'heads back to Bryncoed' : 'back at ' + S.place}`); } else this._unstick(job, v); break;
    }
  }
  _far(v, r) { const c = this.ctx.camera.position; return Math.hypot(v.x - c.x, v.z - c.z) > r; }
  _home(job) {
    const v = job.v, st = this.stations[job.service]?.slot;
    if (!job.own || !st || job.mutual) { this._setStage(job, 'return'); return; }
    this._goal(v, st, false); this._setStage(job, 'return');
  }
  _onScene(job, v, S, dt) {
    const c = this.ctx.phones;
    if (job.service === 'fire') {
      if (job.fire && !job.fire.out) {
        if (job.stageT > 3 && !job.fire.water) { const yaw = v.yaw, sx = Math.cos(yaw), sz = -Math.sin(yaw); this.fx.hose(job.fire, { x: v.x + sx * 1.4, y: 2.0, z: v.z + sz * 1.4 }); job.fire.douse = 0.02 + 0.006 * Math.min(8, job.crew); this.say(`${job.id}: hose on the fire (crew ${job.crew})`); }
        return;
      }
      if (!job.fire && job.stageT < S.scene) return;
      if (job.fire && job.stageT < 4) return;
      this._resolve(job, job.fire ? 'fire out' : 'scene made safe');
    } else if (job.service === 'ambulance') {
      if (job.stageT < S.scene) { if (!job.loaded && job.stageT > S.scene * 0.6) { job.loaded = true; c?._loadPatient?.(job); } return; }
      if (!job.loaded) { job.loaded = true; c?._loadPatient?.(job); }
      this._resolve(job, job.patient ? 'patient on board' : 'treated at the scene');
      if (job.patient) { const h = this.stations.ambulance?.slot; this._unpark(v); this._goal(v, h, (job.severity ?? 1) >= 2); this._setStage(job, 'transport'); return; }
    } else {
      if (job.stageT < 2 && !job.statementAsked) { job.statementAsked = true; c?._statement?.(job); }
      if (job.stageT < S.scene) return;
      this._resolve(job, 'statement taken');
    }
    this._unpark(v); this._home(job);
  }
  _resolve(job, how) { if (job.resolved) return; job.resolved = how; if (job.fire) this.fx.hose(job.fire, null); this.stats.resolved++; this.say(`${job.id} ${job.service}: ${how}`); this.ctx.bus.emit('phones:dispatch', { ...this.pub(job), stage: 'resolved', how }); }
  // A unit stuck in town for minutes, out of sight, is moved closer (the old last-resort rule for stuck cars).
  _unstick(job, v) {
    if (job.stageT < 150 || v.speed > .35 || job.stageT-(job.lastMoving??0)<45) {
      if(v.speed>.35)job.lastMoving=job.stageT;
      return;
    } const cam = this.ctx.camera.position, goal = v.stopLane; if (!goal) return;
    if (Math.hypot(v.x - cam.x, v.z - cam.z) < 80 || Math.hypot(job.at.x-cam.x,job.at.z-cam.z)<100) return;
    const s = Math.max(6, v.stopAt - 40); if (goal.vehicles.some((u) => u !== v && Math.abs(u.s - s) < 12)) return;
    this.say(`${job.id}: ${v.id} took a short cut (stuck ${Math.round(job.stageT)} s)`); this.traffic._place(v, goal, s); v.goalLane = goal; v.stopLane = goal; job.stageT = 100; job.lastMoving=100;
  }
  get active() { return this.jobs.map((j) => this.pub(j)); }
}

function blockAt(plan, hour) { if (!plan || !plan.length) return null; const h = ((hour % 24) + 24) % 24; for (const b of plan) if (h >= b.s && h < b.e) return b; return plan[plan.length - 1]; }
const MOMENTS = {
  police: 'Two officers, one already writing in a notebook on her knee. The radio says the address twice.',
  ambulance: 'A paramedic snapping on gloves, the other reading the call notes aloud. Somewhere in town, someone is waiting for them.',
  fire: 'Four firefighters in the crew cab, helmets on knees, saying nothing at all. The officer in charge has the street map open.',
};
export { STAGES };
