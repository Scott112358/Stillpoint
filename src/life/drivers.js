// Drivers: a little personality per vehicle, and what they choose to do when something blocks the lane.
// Jev picks the strategy (wait / overtake / turn round / honk) and scores patience in ONE batched call per
// few stuck drivers; results are cached per driver + obstacle. Offline, slow or ?jev=0: a deterministic
// rule from the persona. Safety checks happen afterwards in overtake.js whatever was chosen.
import { hashStr } from './util.js';

const PERSONAS = {
  car: ['commuter running a bit late', 'calm retired teacher', 'nervous new driver', 'parent on the school run', 'nurse heading to a shift', 'local plumber between jobs', 'holidaymaker who does not know the town'],
  van: ['delivery driver on a tight schedule', 'builder with a van full of tools', 'florist doing deliveries'],
  taxi: ['taxi driver with a fare in the back', 'taxi driver looking for a fare'],
  bus: ['bus driver keeping to the timetable'],
  police: ['police officer on patrol'], ambulance: ['paramedic between calls'],
};
const IMPATIENT = /late|tight|fare in|timetable|between jobs/;
const OBS_TEXT = {
  'player car': 'a car left stopped in the middle of the lane with nobody moving it', 'car': 'a car stopped in the lane', 'parked car': 'a badly parked car sticking out into the lane',
  breakdown: 'a broken-down vehicle with its hazard lights on', bus: 'the bus stopped at a bus stop', ped: 'a person standing still in the road', slow: 'a slow vehicle', 'pulled over': 'a car pulled over',
};
const ACTS = {
  wait: 'stay put and wait for it to move', overtake: 'pull out and drive round it when the other side of the road is clear',
  reroute: 'turn the car round (three-point turn) or take another way', honk: 'sound the horn at it, then wait a moment',
};

export class Drivers {
  constructor(traffic) { this.T = traffic; this.cache = new Map(); this.stats = { jev: 0, rule: 0, timeouts: 0, byAct: {} }; }
  persona(v) {
    if (v.persona && v.personaFor === v.inst) return v.persona;
    const list = PERSONAS[v.kind === 'car' ? 'car' : v.kind] || PERSONAS.car;
    const h = hashStr(v.id + ':' + (v.activations || 0));
    v.persona = list[h % list.length]; v.personaFor = v.inst; v.basePatience = (IMPATIENT.test(v.persona) ? 1 : /calm|retired|nervous/.test(v.persona) ? 3 : 2) + ((h >> 8) % 3 - 1) * 0.5;
    return v.persona;
  }
  // Deterministic fallback.
  rule(v, O) {
    this.persona(v); const p = Math.max(0, Math.min(4, v.basePatience));
    const nearJ = v.path.stopS - O.sF < 14;
    let act = 'overtake';
    if (O.kind === 'bus') act = p >= 2.5 ? 'wait' : 'overtake';
    else if (O.kind === 'ped') act = p < 2 ? 'honk' : 'wait';
    else if (nearJ) act = 'reroute';
    else if ((O.kind === 'player car' || O.kind === 'car') && p < 1.6) act = 'honk';
    return { act, patience: p, src: 'rule' };
  }
  // Called (at most every 0.25 s) while v is stuck behind O. Returns what to do now.
  strategy(v, O) {
    const T = this.T;
    if (!v.strategy) {
      const key = `${v.id}|${O.key}`, hit = this.cache.get(key);
      const useJev = T.jev?.available;
      if (hit) v.strategy = { ...hit, at: v.blockT };
      else if (!useJev) { v.strategy = { ...this.rule(v, O), at: v.blockT }; this.stats.rule++; T.jev?.count('traffic', 'fallback', v.strategy.act); }
      else if (!v.jevPending && v.blockT > 0.5) {
        v.jevPending = true; v.jevAt = v.blockT; const want = v.blockKey;
        T.jev.ask('traffic', v.id.replace('veh_', 'car'), this.describe(v, O), {
          act: { type: 'choice', instructions: 'This driver is stuck behind something in their lane. What do they do next?', criteria: ACTS },
          patience: { type: 'score', instructions: 'How patient is this driver feeling right now?', criteria: ['very impatient', 'impatient', 'neutral', 'patient', 'very patient'] },
        }).then((a) => {
          if (v.blockKey !== want || v.strategy) return;
          if (!a?.act?.choice) { v.strategy = { ...this.rule(v, O), at: v.blockT }; this.stats.rule++; T.jev?.count('traffic', 'fallback', v.strategy.act); return; }
          const s = { act: a.act.choice in ACTS ? a.act.choice : 'overtake', conf: a.act.confidence ?? null, patience: a.patience?.score ?? v.basePatience ?? 2, src: 'jev' };
          this.cache.set(key, s); v.strategy = { ...s, at: v.blockT }; this.stats.jev++; T.jev?.count('traffic', 'jev', s.act);
          this.stats.byAct[s.act] = (this.stats.byAct[s.act] || 0) + 1;
          T.ovStats.log.push({ t: +T.T.toFixed(1), id: v.id, jev: s.act, conf: s.conf != null ? +s.conf.toFixed(2) : null, patience: +s.patience.toFixed(2), obstacle: O.kind });
        });
      }
      if (!v.strategy && v.jevPending && v.blockT - v.jevAt > 3.5) { v.strategy = { ...this.rule(v, O), at: v.blockT }; this.stats.timeouts++; T.jev?.count('traffic', 'fallback', v.strategy.act); }
      if (!v.strategy) return 'pending';
      if (v.strategy.src === 'rule') this.stats.byAct[v.strategy.act] = (this.stats.byAct[v.strategy.act] || 0) + 1;
    }
    const s = v.strategy, actAt = s.at + 0.8 + s.patience * 1.2;   // patient drivers give it longer before doing anything
    if (v.blockT < actAt) return 'wait';
    if (s.act === 'wait') return v.blockT < actAt + 5 + s.patience * 2.5 ? 'wait' : 'overtake';
    if (s.act === 'honk') return v.blockT < actAt + 2.2 ? 'honk' : 'overtake';
    return s.act;
  }
  describe(v, O) {
    const T = this.T, p = v.path, onc = T._oncoming(v, Math.min(p.stopS - 5, O.sF + 20), 6);
    return {
      vehicle: v.model === 'van' ? 'van' : v.model === 'taxi' ? 'taxi' : v.model === 'bus' ? 'double-decker bus' : 'car', driver: this.persona(v),
      blocked_by: OBS_TEXT[O.kind] || 'something in the lane', waited_seconds: Math.round(v.blockT),
      oncoming_traffic: onc.ok ? 'clear' : Number.isFinite(onc.gap) && onc.gap < 40 ? 'a car is coming the other way, close' : 'some traffic coming the other way',
      metres_to_next_junction: Math.max(0, Math.round(p.stopS - O.sF)), cars_queued_behind: p.vehicles.filter((u) => u !== v && !u.isProxy && u.s < v.s && v.s - u.s < 30).length,
    };
  }
}
