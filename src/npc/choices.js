// The decision layer: everyday choices townsfolk make, put to TypeSafe Jev (ctx.life.jev → ctx.brain.decide) with a
// compact state (persona, needs, weather, time, money, obligations) and typed options that CODE computed, so Jev
// only ever picks between things that are possible. Every ask has a deterministic fallback (the old rules), used
// when Jev is off (?jev=0), offline, rate-limited, over this module's budget or slow, so the game is the same
// without a key. Choices are logged (declog.js: ctx.debug.npc.decisions()) and shown: a thought bubble near the
// player and a low-priority line in the person's MINDS file ("Took the bus to work: it was raining.").
//   • ask(npc, kind, {instructions, options:{key:desc}, fallback, state}) → Promise<{key, src}>  (queued, batched)
//   • trips: each game hour, people setting off in the next hour for somewhere ≥160 m away choose walk / bus / drive
//     (only the modes open to them: a car in the household, a stop near both ends, the bus running); routine.setGoal
//     reads the choice through tripFor(). Morning commutes are spread by departure time, not all at 7:00.
//   • the way home: people finishing work choose to go straight home or stop at the shop / pub / park / café.
// Budget: at most `?jevcap=` (default 90) cases per game hour, sent as batches of up to 6 cases at most every 1.2 s
// real (jev.js adds its own 30 calls/min cap). See NOTES-npc.md "Decision layer" for the cost estimate.
import { tramTrip } from './tram.js';
import { tramPreference } from './tram-experience.js';
import { busPreference } from './bus-experience.js';
import { blockAt, patchPlan, isOpen } from './schedule.js';

const HOSTING = new Set(['prep', 'hosting']); // home blocks with people coming round (lives/hosting.js): no stop on the way home
const word = (v, lo, mid, hi) => (v < 0.3 ? lo : v < 0.7 ? mid : hi);
const MODE = { walk: 'walk there', bus: 'take the bus (the 7 runs round town)', drive: 'drive there in their own car' };
const STOPS = {
  none: [null, null, 'go straight home'], cornershop: ['shop', 'cornershop', "nip into Patel's corner shop for a few bits"],
  pub: ['pub', 'pub', 'stop at The Stopped Clock for a pint'], park: ['leisure', 'park', 'walk home through Mill Pond Park'],
  cafe: ['eat', 'cafe', 'stop at Kettle & Crumb for a cuppa'], bakery: ['shop', 'bakery', 'call in at Rise Bakery'],
};

export class Choices {
  constructor(sys) {
    this.sys = sys; this.ctx = sys.ctx; this.queue = []; this.seq = 0; this.lastSend = 0;
    this.cap = +this.ctx.qp('jevcap', 90) || 90; this.hourKey = -1; this.hourN = 0;
    this.stats = { asked: 0, jev: 0, fallback: 0, capped: 0, stale: 0, trips: 0, stops: 0 };
    this.ctx.bus.on('time:hour', () => { try { this.hourly(); } catch (e) { console.warn('[npc] choices.hourly', e); } });
  }
  get jev() { return this.ctx.life?.jev; }
  available() { return !!this.jev?.available; }
  weatherWord() { const w = this.ctx.world?.weather || 'clear', t = this.ctx.time; return w === 'clear' ? (t.daylight < 0.15 ? 'dry, dark' : 'dry and bright') : w === 'fog' ? 'foggy' : w === 'storm' ? 'stormy, pouring' : 'raining'; }
  person(npc) {
    const n = npc.needs || {}, p = npc.persona || {};
    return { person: `${npc.name}, ${npc.age}, ${npc.job}`, traits: (npc.traits || []).join(', '), personality: [p.social, p.temperament, p.values].filter(Boolean).join(', '), mood: npc.mood,
      feeling: [word(n.energy ?? 0.6, 'exhausted', 'a bit tired', 'full of beans'), word(n.hunger ?? 0.3, 'not hungry', 'peckish', 'starving'), word(n.money ?? 0.5, 'skint', 'getting by', 'comfortable'), word(n.stress ?? 0.3, 'relaxed', 'a bit wound up', 'stressed')].join(', '),
      time: `${this.ctx.time.weekday} ${this.ctx.time.clockString()}`, weather: this.weatherWord() };
  }
  overCap() {
    const k = Math.floor(this.ctx.time.worldSeconds / 3600); if (k !== this.hourKey) { this.hourKey = k; this.hourN = 0; }
    return this.hourN >= this.cap;
  }
  // → Promise<{key, src:'jev'|'fallback'}>; never rejects
  ask(npc, kind, q) {
    const keys = Object.keys(q.options || {}); const fb = keys.includes(q.fallback) ? q.fallback : keys[0];
    this.stats.asked++;
    if (keys.length < 2 || !this.available()) { this.stats.fallback++; return Promise.resolve({ key: fb, src: 'fallback' }); }
    if (this.overCap()) { this.stats.capped++; this.stats.fallback++; return Promise.resolve({ key: fb, src: 'fallback' }); }
    this.hourN++;
    return new Promise((res) => this.queue.push({ npc, kind, q, fb, res, t: performance.now() }));
  }
  // send queued cases a batch at a time (called every frame from npc/index.js; real time, so it also drains in a pause)
  pump() {
    if (!this.queue.length) return; const now = performance.now();
    for (let i = this.queue.length - 1; i >= 0; i--) { const it = this.queue[i]; if (now - it.t > 20000) { this.queue.splice(i, 1); this.stats.stale++; this.stats.fallback++; it.res({ key: it.fb, src: 'fallback' }); } }
    if (!this.queue.length || now - this.lastSend < 1200) return;
    if (!this.available()) { for (const it of this.queue.splice(0)) { this.stats.fallback++; it.res({ key: it.fb, src: 'fallback' }); } return; }
    this.lastSend = now;
    const kind = this.queue[0].kind, batch = [];
    for (let i = 0; i < this.queue.length && batch.length < 6; i++) if (this.queue[i].kind === kind) batch.push(this.queue.splice(i--, 1)[0]);
    for (const it of batch) {
      const id = `${it.npc.id}_${(this.seq++).toString(36)}`;
      const state = { ...this.person(it.npc), ...(it.q.state || {}) };
      this.jev.ask(`npc_${kind}`, id, state, { pick: { type: 'choice', instructions: it.q.instructions, criteria: it.q.options } }, { maxCases: batch.length, waitMs: 80 })
        .then((a) => { const ch = a?.pick?.choice; if (ch && it.q.options[ch]) { this.stats.jev++; it.res({ key: ch, src: 'jev', conf: a.pick.confidence }); } else { this.stats.fallback++; it.res({ key: it.fb, src: 'fallback' }); } })
        .catch(() => { this.stats.fallback++; it.res({ key: it.fb, src: 'fallback' }); });
    }
  }

  // ── trips: walk, bus or drive ─────────────────────────────────────────────
  hourly() {
    const t = this.ctx.time, h = t.hour;
    for (const npc of this.sys.list) {
      if (!npc.plan || npc.role === 'story' || npc.age < 11 || npc.override) continue;
      const i = npc.plan.findIndex((b) => b.s >= h + 0.15 && b.s < h + 1.15); if (i < 1) continue;
      const b = npc.plan[i], prev = npc.plan[i - 1];
      if (prev.place === b.place || b.kind === 'sleep' || b.kind === 'away') continue;
      this.planTrip(npc, prev, b);
      if (prev.kind === 'work' && b.kind === 'home' && npc.age >= 16 && !HOSTING.has(b.act) && !HOSTING.has(b.kind)) this.planStop(npc, prev, b); // not when people are coming round
    }
  }
  where(id) { const R = this.sys.routine; if (!id) return null; return R.isBuilding(id) ? R.doorOf(id) : R.placeObj(id)?.center || R.doorOf(id); }
  planTrip(npc, from, b) {
    const a = this.where(from.place) || npc.position, z = this.where(b.place); if (!a || !z) return;
    const d = Math.hypot(z.x - a.x, z.z - a.z); if (d < 160) return;
    const BR = this.sys.busRides, sa = BR?.nearestStop(a.x, a.z), sb = sa?.stop ? BR.nearestStop(z.x, z.z, sa.stop) : null;
    let busOK = sa?.stop && sa.d < 160 && sb?.stop && sb.d < d * 0.55 && this.ctx.lives?.service?.('bus')?.open !== false;
    if (busOK && (Number.isFinite(b.arrive) || b.act === 'guest') && !this.busMakesIt(npc, d, sa, sb)) busOK = false; // a do with a set time: walk unless the bus is surely quicker
    const car = !!npc.life?.drives && npc.age >= 18 && d >= 230 && this.ctx.life?.roadTrips?.canDrive(npc,a)!==false;
    const opts = { walk: `${MODE.walk} (${Math.round(d)} m, about ${Math.round(d / 75)} min on foot)` };
    if (busOK) opts.bus = `${MODE.bus}; stops ${Math.round(sa.d)} m from the start and ${Math.round(sb.d)} m from the end`;
    const tram = !this.ctx.life?.train?.delayed && this.ctx.life?.train?.stops && tramTrip(a,z,b);
    if (tram) opts.tram = 'Free woodland tram from '+tram.from.name+' to '+tram.to.name;
    if (car) opts.drive = MODE.drive;
    if (Object.keys(opts).length < 2) { if (Number.isFinite(b.arrive) || b.act === 'guest') npc._trip = { key: `${b.s}|${b.place}`, mode: 'walk', src: 'deadline', d: Math.round(d) }; return; }
    const wet = /rain|storm/.test(this.ctx.world?.weather || ''), r = this.sys.rnd();
    const memory=busOK&&busPreference(this.ctx,npc,sa.stop);
    const rail=tram&&tramPreference(this.ctx,npc,tram.from);
    const chance=npc.age>65?.8:wet?.75:.55;
    const fb=tram&&!(rail&&r<rail.chance)?'tram':car?'drive':busOK&&r<chance+(memory?.shift||0)?'bus':'walk';
    const key = `${b.s}|${b.place}`; npc._trip = { key, mode: fb, src: 'pending', d: Math.round(d) };
    if(memory&&!tram&&!car&&(r<chance)!==(fb==='bus'))npc._trip.reason=memory.reaction;
    if(rail&&fb!=='tram')npc._trip.reason=rail.state.reaction;
    const goal = b.kind === 'work' ? 'work' : b.kind === 'school' ? 'school' : this.sys.placeName(b.place);
    this.stats.trips++;
    this.ask(npc, 'trip', { instructions: `In about an hour this person sets off for ${goal}. How do they get there?`, options: opts, fallback: fb,
      state: { trip: `to ${goal}, ${Math.round(d)} m`, must_be_on_time: b.kind === 'work' || b.kind === 'school', has_car: car, bus_option: !!busOK,
        ...(rail?{previous_tram:rail.state}:{}),
        ...(memory?{previous_bus:{experience:memory.account,reaction:memory.reaction,hours_ago:memory.hoursAgo,confidence:memory.confidence}}:{}) } })
      .then(({ key: m, src }) => { if (npc._trip?.key === key) { npc._trip.mode = m; npc._trip.src = src; } });
  }
  // Waiting + riding + the walks at either end, against walking it (game hours at the current time scale).
  // LIVES starts a guest's block early enough to walk (hosting.leaveEarly), so the bus only "makes it" if quicker.
  busMakesIt(npc, d, sa, sb) {
    const ts = this.ctx.time.timeScale || 20, ws = npc.walkSpeed || 1.2, hrs = (m, v) => m / v * ts / 3600;
    const wait = (this.ctx.lives?.service?.('bus')?.waitMinutes ?? 15) / 60;
    const bus = wait + hrs((sa.d + sb.d) * 1.3, ws) + hrs(Math.hypot(sa.stop.x - sb.stop.x, sa.stop.z - sb.stop.z) * 1.6, 8);
    return bus + 0.05 < hrs(d * 1.3, ws);
  }
  // routine.setGoal asks this for the block it is about to set off for: {mode, src} or null (no decision: old rules)
  tripFor(npc, block) {
    const T = npc._trip; if (!T || T.key !== `${block.s}|${block.place}`) return null;
    npc._trip = null; if (T.src === 'pending') T.src = 'fallback';
    if (T.mode === 'drive' && !this.ctx.life?.roadTrips?.canDrive(npc)) T.mode = 'walk';
    const wet = /rain|storm/.test(this.ctx.world?.weather || ''), n = npc.needs || {};
    const why = T.src==='fallback'&&T.reason?T.reason.replace(/\.$/,''):T.mode === 'tram' ? 'it saves a long walk' : T.mode === 'bus' ? (wet ? "it's raining" : T.d > 400 ? "it's a fair way" : (n.energy ?? 1) < 0.35 || npc.age > 65 ? "my legs weren't up to the walk" : "it's quicker")
      : T.mode === 'drive' ? (wet ? "it's raining" : npc.hurry || block.kind === 'work' ? "I didn't want to be late" : 'it was quicker in the car')
      : (n.money ?? 1) < 0.25 ? 'it saves the fare' : wet ? 'it was only a bit of rain' : 'it was a nice day for a walk';
    const how = { walk: 'Walked', tram: 'Planned to take the tram', bus: 'Planned to take the bus', drive: 'Planned to drive' }[T.mode];
    const to = block.kind === 'work' ? 'to work' : block.kind === 'school' ? 'to school' : `to ${this.sys.placeName(block.place)}`;
    this.sys.decisions?.record(npc, 'trip', T.mode, T.src, `${T.d} m ${to}`, { line: `${how} ${to}: ${why}.`, think: true, thought: `${how === 'Walked' ? 'Walking it' : T.mode === 'drive' ? 'Car today' : T.mode === 'tram' ? 'Tram today' : 'Bus today'}. ${why[0].toUpperCase()}${why.slice(1)}.`, key: `dec:trip:${T.mode}` });
    return T;
  }
  // ── the way home ──────────────────────────────────────────────────────────
  planStop(npc, work, home) {
    const t = this.ctx.time, h0 = work.e, sunday = t.weekday === 'Sun', wet = /rain|storm/.test(this.ctx.world?.weather || '');
    if (npc.plan.some((b) => b.s >= h0 && b.s < h0 + 1.5 && (['shop', 'eat', 'pub', 'errand'].includes(b.kind) || HOSTING.has(b.act)))) return; // already stopping (LIVES' shopping), or guests due
    if (npc.plan.some((b) => b.act === 'guest' && b.s < h0 + 1.5 && b.e > h0)) return; // expected round at someone's
    const opts = { none: STOPS.none[2] };
    for (const k of ['cornershop', 'pub', 'park', 'cafe', 'bakery']) {
      const [kind, place] = STOPS[k];
      if (k === 'pub' && (npc.age < 18 || h0 < 16)) continue; if (k === 'park' && (wet || t.daylight < 0.3)) continue;
      if (isOpen(place, h0 + 0.2, sunday) && isOpen(place, h0 + 0.7, sunday) && !(this.ctx.minds?.placeMood?.(npc.id, place) < -0.5)) opts[k] = STOPS[k][2];
    }
    if (Object.keys(opts).length < 2) return;
    const n = npc.needs || {};
    const pond=opts.park&&this.ctx.minds?.knowledge?.list(npc.id,{topic:'wildlife'}).find(a=>
      a.place==='park'&&a.version==='feed'&&a.mode==='seen'&&!a.partial&&!a.corrected&&!a.conflict&&
      a.confidence>.7&&a.valence>.3&&t.worldSeconds>=a.t&&t.worldSeconds-a.t<86400);
    const fb = (n.hunger ?? 0) > 0.65 && opts.cornershop ? 'cornershop' : (n.social ?? 1) < 0.25 && opts.pub ? 'pub' : ((n.stress ?? 0) > 0.7||pond) && opts.park ? 'park' : 'none';
    this.stats.stops++;
    const day = t.day;
    this.ask(npc, 'stop', { instructions: 'They finish work soon. On the way home, do they stop anywhere?', options: opts, fallback: fb, state: {
      ...(pond?{recent_visit:{experience:pond.text,reaction:pond.reaction}}:{}),
      finishing: `work at ${this.sys.placeName(work.place)} at ${Math.floor(h0)}:${String(Math.round((h0 % 1) * 60)).padStart(2, '0')}` } })
      .then(({ key, src }) => {
        if (this.ctx.time.day !== day || !npc.plan || npc.override || npc.life?.dead || npc.life?.hospital ||
          npc.life?.collapsed || npc.despawned || this.ctx.time.hour>=h0 || !npc.plan.includes(home) || !npc.plan.includes(work)) return;
        if (key!=='none' && this.ctx.town?.society?.reserved?.(npc.id,h0,h0+(key==='pub'?1:.6))) return;
        if(key==='park'&&(/rain|storm/.test(this.ctx.world?.weather)||t.daylight<.3))return;
        const why=src==='fallback'&&key==='park'&&pond?' to see the ducks again':'';
        this.sys.decisions?.record(npc, 'way home', key, src, STOPS[key][2], { line: key === 'none' ? null : `Planned to stop ${key === 'park' ? 'in Mill Pond Park' : `at ${this.sys.placeName(STOPS[key][1])}`} on the way home from work${why}.`, key: `dec:stop:${key}` });
        if (key === 'none') return;
        const [kind, place] = STOPS[key];
        npc.plan = patchPlan(npc.plan, h0, Math.min(23.5, h0 + (key === 'pub' ? 1 : 0.6)), kind, place, { why: 'way home' });
      });
  }
}
