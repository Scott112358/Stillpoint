import { villageText } from '../core/village-name.js';
// 999: incidents (lives:incident from anyone, story events, crashes, a few ambient ones of our own) are seen
// by the people nearby; whoever is close, has a phone and is the sort to step in rings it in, and Merrowby
// Control sends real units through ctx.life.dispatch. Persona matters: kind people ring, self-centred people
// walk on (logged), and when nobody nearby will, it takes longer until a passer-by finds them.
import { txt, txt999, whereText, DISPATCHER, ARRIVE, DELAY } from './texts.js';
import { roll } from './people.js';

const SERVICES_FOR = { collapse: ['ambulance'], fall: ['ambulance'], illness: ['ambulance'], injury: ['ambulance'], medical: ['ambulance'], fire: ['fire'], theft: ['police'], robbery: ['police'], burglary: ['police'], assault: ['police', 'ambulance'], fight: ['police'], crash: ['police', 'ambulance'], accident: ['police', 'ambulance'] };
const servicesFor = (kind, sev) => { const s = SERVICES_FOR[kind] || ['police']; if (kind === 'fire' && sev >= 2) return ['fire', 'ambulance']; return s; };

export class Emergency {
  constructor(ctx, P, net, log) {
    this.ctx = ctx; this.P = P; this.net = net; this.log = log; this.L = ctx.layout;
    this.incidents = []; this.seq = 0; this.queue = []; this.walkedOn = 0; this.ambientNext = null;
    this.stats = { incidents: 0, calls: 0, byPlayer: 0, walkedOn: 0, passerBy: 0, queuedInPause: 0 };
  }
  get D() { return this.ctx.life?.dispatch || null; }
  reset() { this.incidents = []; this.queue = []; this.pausedCalls = []; this.later = []; this.ambientNext = null; } // a save is loading
  // Save witness decisions and time already spent waiting. Re-emitting the
  // incident would make witnesses roll twice and replay their phone calls.
  saveCalls() {
    const cases = new Set([...this.incidents,...this.queue]);
    for (const c of this.pausedCalls || []) cases.add(c.o.incident);
    const records=[];
    for (const i of cases) {
      if (!i || i.closed || i.kind==='fire') continue;
      const {fire,declined,...record}=i;
      records.push({...record,declined:[...(declined||[])],queued:this.queue.includes(i)});
    }
    const paused=(this.pausedCalls||[]).map(({caller,o})=>({caller,id:o.incident.id,service:o.service}));
    return {records,paused,seq:this.seq,later:this.later||[],ambientNext:this.ambientNext};
  }
  restoreCalls(data) {
    if (!data) return;
    this.seq=Math.max(this.seq,data.seq||0);
    this.ambientNext=data.ambientNext;
    this.later=structuredClone(data.later||[]);
    for (const record of data.records || []) {
      if (record.npc && !this.P.npc(record.npc)) continue;
      const {queued,declined,...i}=structuredClone(record);
      i.declined=new Set(declined);
      this.incidents.push(i);
      if (queued) this.queue.push(i);
    }
    for (const {caller,id,service} of data.paused||[]) {
      const incident=this.incidents.find(i=>i.id===id);
      if (incident) this.pausedCalls.push({caller,o:{incident,service}});
    }
  }
  // ── intake ─────────────────────────────────────────────────────────────────
  incident(p, source = 'lives') {
    if (!p) return null; const P = this.P;
    const npc = p.npc != null ? P.npc(p.npc) : null;
    const at = p.at || (npc ? { x: npc.position.x, z: npc.position.z } : p.x != null ? { x: p.x, z: p.z } : null); if (!at) return null;
    const kind = p.kind || 'medical'; let sev = p.severity ?? 1;
    if (sev > 0 && sev < 1.01 && !Number.isInteger(sev)) sev = sev >= 0.6 ? 2 : 1; // LIVES sends 0..1
    // the same thing reported twice (a story event and its witnesses): fold into the open one
    const dup = this.incidents.find((i) => !i.closed && i.kind === kind &&
      (i.npc === (npc?.id || null) || kind === 'fire') && Math.hypot(i.at.x - at.x, i.at.z - at.z) < 25);
    if (dup) return dup;
    const inc = { id: `inc${++this.seq}`, kind, sev, at: { x: at.x, z: at.z }, npc: npc?.id || null, source, t: this.ctx.time.worldSeconds, clock: this.ctx.time.clockString?.(), where: p.home && this.L.place(p.home) ? `at ${this.L.place(p.home).name}` : whereText(this.L, at.x, at.z), services: servicesFor(kind, sev), called: [], jobs: [], fire: p.fire || null, home: p.home || (p.indoors && npc ? npc.home : null), indoors: !!p.indoors, closed: false };
    if (kind === 'fire' && !inc.fire && p.flames !== false && this.D?.fx) inc.fire = this.D.fx.start(at.x, at.z, { size: sev >= 2 ? 1.8 : 1.4 });
    this.incidents.push(inc); if (this.incidents.length > 40) this.incidents.shift(); this.stats.incidents++;
    this.log(`INCIDENT ${inc.id} ${kind}${npc ? ` (${npc.name})` : ''} ${inc.where} sev ${sev} [${source}]`);
    inc.wait = +this.ctx.qp('callwait', 40); // a few game seconds of shock before anyone moves
    if (p.passengers?.length) inc.passengers=p.passengers;
    this.queue.push(inc); return inc;
  }
  // ── who rings it in ────────────────────────────────────────────────────────
  _witnesses(inc) {
    const P = this.P, out = [];
    if(this.ctx.time.paused||this.ctx.time.hold)return out;
    // Passengers see their driver go down even though the bus hides their
    // sprites. Never take a phone action on the player's behalf.
    for (const id of inc.passengers || []) {
      const n=P.npc(id);
      if (!n || n.id===inc.npc || n.id==='player' || n.despawned || n.life?.collapsed ||
          n.life?.hospital || n.life?.dead || !P.has(n) || inc.declined?.has(id)) continue;
      out.push({n,d:0,p:n.age>=16 ? 1 : .8,score:3+P.helpfulness(n)});
    }
    // a fire at someone's house: the smoke alarm goes off and whoever is home rings first
    if (inc.home) for (const n of P.list) if (n.home === inc.home && n.id !== inc.npc && P.has(n) && !inc.declined?.has(n.id) &&
      n.inside&&n.at===inc.home&&!n.life?.hospital&&!n.life?.collapsed&&!n.onBus&&!n.carried&&
      (inc.kind==='fire'||!P.asleep(n)))out.push({n,d:0,p:.95,score:2});
    // taken ill at home with nobody else in: they ring for themselves if they can
    const patient=P.npc(inc.npc);
    if (inc.home && patient && !out.length && P.has(inc.npc) && inc.indoors && !patient.life?.collapsed &&
      !patient.life?.hospital && patient.inside && patient.at===inc.home)out.push({n:patient,d:0,p:.9,score:1});
    const target=inc.kind==='fire'?{position:inc.at}:patient||{position:inc.at,inside:inc.indoors,at:inc.home};
    for (const n of P.list) {
      if (out.some((o) => o.n === n)) continue;
      if (n.id === inc.npc || !P.has(n) || !P.visible(n) || n.role === 'story' || n.life?.collapsed || n.life?.hospital || P.asleep(n) || inc.declined?.has(n.id)) continue;
      const d = Math.hypot(n.position.x - inc.at.x, n.position.z - inc.at.z); if (d > (inc.kind === 'fire' ? 90 : 45)) continue; // smoke is seen from further off
      const sight=inc.kind==='fire'?45:inc.kind==='theft'?5:14;
      if(this.ctx.awareness?.sense&&this.ctx.awareness.sense(n,target,{sight,detail:sight})!=='seen')continue;
      const crit = P.critical(n) && /police|nurse|doctor/.test(n.jobKey || '') ? 0.2 : 0;
      const p = Math.max(0.05, Math.min(0.97, 0.55 + P.helpfulness(n) + crit - d / 150));
      out.push({ n, d, p, score: p - d / 90 + roll(`${inc.id}${n.id}`) * 0.15 });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  tick(dtGame) {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const inc = this.queue[i]; inc.wait -= dtGame;
      if (inc.wait > 0) {
        // While the encounter is unattended, a new passer-by can notice it
        // before the scheduled fallback. A previous refusal still stands.
        if (!inc.passer || !inc.npc || inc.called.length || (inc.recheck ?? 0)>this.ctx.time.worldSeconds) continue;
        inc.recheck=this.ctx.time.worldSeconds+60;
        if (!this._witnesses(inc).length) continue;
      }
      this.queue.splice(i, 1); this._report(inc);
    }
    this.sweep();
    this.ambient();
  }
  // an incident is over once every unit sent to it has finished (or it has been four game hours): then a new one at the same
  // spot is a new incident, with its own 999 call, and a player's call doesn't attach to yesterday's
  sweep() {
    const now = this.ctx.time.worldSeconds, D = this.D, fin = (id) => { if (!D) return false; const j = D.jobs.find((x) => x.id === id) || D.done.find((x) => x.id === id); return !j || !!j.resolved || j.stage === 'done' || j.stage === 'return'; };
    for (const inc of this.incidents) {
      if (inc.closed || this.queue.includes(inc)) continue;
      if (now - inc.t > 4 * 3600 || (inc.jobs.length && inc.called.length >= inc.services.length && inc.jobs.every(fin))) { inc.closed = true; this.log(`  ${inc.id} closed`); }
    }
  }
  _report(inc) {
    const P = this.P;
    if (inc.closed || inc.called.length===inc.services.length) return;
    const L = inc.npc ? this.lifeOf(inc.npc) : null; // LIVES already has them in St Agnes (taken in from home): nothing left to ring about
    if (L?.hospital && inc.services.length===1 && inc.services[0]==='ambulance') {
      inc.closed=true;this.log(inc.id+' · '+P.name(inc.npc)+' is already at St Agnes.');return;
    }
    const ws = this._witnesses(inc);
    for (const w of ws) {
      if (roll(`${inc.id}:${w.n.id}:call`) < w.p) { this.call999(w.n.id, { incident: inc }); return; }
      (inc.declined ||= new Set()).add(w.n.id); this.stats.walkedOn++; this.log(`  ${w.n.name} saw it (${Math.round(w.d)} m) and walked on (p=${w.p.toFixed(2)}, ${P.traits(w.n).slice(0, 2).join('/')})`);
      P.remember(w.n.id, `Saw someone in trouble ${inc.where} and didn't stop. Someone else will have rung.`, { kind: 'witness', valence: -0.3 });
    }
    // nobody nearby would: a passer-by finds them later (or the player might ring first)
    inc.passer = (inc.passer || 0) + 1; const fire = inc.kind === 'fire';
    if (inc.passer <= (fire ? 2 : 3)) { inc.wait = (fire ? 90 : 240) + roll(inc.id + inc.passer) * (fire ? 150 : 600); this.queue.push(inc); this.log(`  nobody rang for ${inc.id} ${inc.where}; ${ws.length ? 'the onlookers walked on' : 'nobody about'}`); return; }
    this.stats.passerBy++; this.call999(null, { incident: inc });
  }
  // ── the call itself ──────────────────────────────────────────────────────────
  // call999(callerId|null|'player', {incident} | {service, reason, at})
  call999(caller, o = {}) {
    const P = this.P, t = this.ctx.time;
    let inc = o.incident || null;
    if (!inc) {
      const at = o.at || P.pos(caller) || { x: 0, z: 0 };
      inc = this.incidents.find((i) => !i.closed && Math.hypot(i.at.x - at.x, i.at.z - at.z) < 60 && (!o.service || i.services.includes(o.service))) || null;
      if (!inc) { inc = this.incident({ kind: o.kind || ({ ambulance: 'medical', fire: 'fire', police: 'theft' }[o.service] || 'medical'), at: { x: at.x, z: at.z }, severity: 1, flames: false }, caller === 'player' ? 'player' : 'call'); this.queue.splice(this.queue.indexOf(inc), 1); }
    }
    if (caller === 'player' && (t.paused || t.hold)) { this.stats.queuedInPause++; this.pausedCalls = this.pausedCalls || []; this.pausedCalls.push({ caller, o: { ...o, incident: inc } }); this.log(`999 from you while time is still: ringing… (connects when time moves)`); return { queued: true, incident: inc.id }; }
    // A walk-in report, a witness and a phone call can all refer to one fire.
    // Explicitly asking for the brigade mustn't send a second engine.
    // A restored building fire already has a crew allocated, even before a fresh call.
    if (inc.kind==='fire' && !inc.called.includes('fire')) {
      const job=this.D?.jobs?.find(j=>j.fire && !j.fire.out && j.stage!=='done' && !j.resolved &&
        (inc.fire ? j.fire===inc.fire : Math.hypot(j.fire.x-inc.at.x,j.fire.z-inc.at.z)<60));
      if(job){inc.fire=job.fire; inc.called.push('fire'); inc.jobs.push(job.id);}
    }
    const services = (o.service ? [o.service] : inc.services).filter(s => !inc.called.includes(s));
    if (!services.length) { this.log(`999 ${P.name(caller)}: already being dealt with (${inc.id})`); return { duplicate: true, incident: inc.id }; }
    this.stats.calls++; if (caller === 'player') this.stats.byPlayer++;
    // Dispatch may need a patient id, but a passer-by can help without
    // recognising them. Don't teach contacts the name through a later text.
    const witness=caller&&caller!=='player'?P.npc(caller):null;
    const patient=inc.npc&&P.npc(inc.npc);
    const known=patient && (witness===patient || witness?.rel?.has(inc.npc) &&
      (inc.home&&witness.inside&&witness.at===inc.home||
       this.ctx.awareness?.sense?.(witness,patient,{sight:14,detail:11})==='seen'));
    const who=known?P.first(inc.npc):'Someone';
    const line=txt999(services[0],inc.id+caller,{where:inc.where,who});
    if (caller && caller!=='player'){
      P.show(caller,true,line);
      P.remember(caller,'I rang 999 ('+services.join(' + ')+') '+inc.where+'.',
        {priority:'high',kind:'emergency',about:[],valence:-.2});
    }
    for (const s of services) {
      inc.called.push(s);
      this.ctx.bus.emit('phones:call', { from: caller || 'passer-by', to: '999', service: s, reason: inc.kind, at: inc.at });
      this.ctx.bus.emit('phones:emergency', { service: s, at: inc.at, caller: caller || null, incident: inc.id, kind: inc.kind, npc: inc.npc });
      const job = this.D?.request({ service: s, at: inc.at, reason: `${inc.kind} ${inc.where}`, caller, incident: inc.id, patient: s === 'ambulance' ? inc.npc : null, severity: inc.sev, fire: s === 'fire' ? inc.fire : null });
      if (job) { inc.jobs.push(job.id); job.inc = inc; }
      this.log(`999 ${caller ? P.name(caller) : 'a passer-by'} → ${s}: "${line}"${job ? ` (${job.id}, ${job.stage}${job.crewNote ? ', ' + job.crewNote : ''})` : ' (no unit)'}`);
      if (caller === 'player') { this.net.text('control', 'player', villageText(DISPATCHER[s]), { kind: 'dispatcher', job: job?.id }); if (job?.slow) this.net.text('control', 'player', villageText(DELAY), { kind: 'dispatcher' }); }
    }
    // later, the caller tells someone close about it (gossip by text)
    if (caller && caller !== 'player') { const f = P.contacts(caller)[0]; if (f && roll(inc.id + 'tell') < 0.6) this.later = [...(this.later || []), { at: t.worldSeconds + 1800 + roll(inc.id) * 3600, from: caller, to: f.id, text: txt('afterCall_' + services[0], inc.id, { where: inc.where, who:'someone',whoCap:'Someone' }) }]; }
    return { incident: inc.id, services };
  }
  // the player's paused 999 call rings until time moves again, then connects
  onPlay() { const q = this.pausedCalls || []; this.pausedCalls = []; for (const c of q) { this.log('999 (yours): the line connects as time moves again'); this.call999(c.caller, c.o); } }
  // ── dispatch callbacks (called by life/dispatch.js through ctx.phones) ─────────────────────────────
  lifeOf(id) { const lv = this.ctx.lives; try { return lv && !lv.stub && lv.life ? lv.life(id) : null; } catch { return null; } }
  loadPatient(job) {
    const P = this.P, n = P.npc(job.patient); if (!n) return; job.patientName = n.name;
    const L = this.lifeOf(n.id);
    if (L?.hospital || L?.dead || n.despawned) {
      job.patient=null; delete job.patientName;
      this.log(job.id+' · '+n.name+' no longer needs collection.'); return;
    }
    try { n.setOverride?.({ type: 'hide', hidden: true }); } catch {}
    if (L?.collapsed) {
      L.collapsed.job=job.id;
      n.at=null;n.inside=false;
      if (job.v) { n.position.x=job.v.x; n.position.z=job.v.z; }
    }
    this.log(`  ${job.id}: paramedics lift ${n.name} into the ambulance`);
  }
  handover(job) {
    const P = this.P, n = P.npc(job.patient), lv = this.ctx.lives; if (!n) return;
    const door = this.L.place('hospital')?.entrance; const reason = job.inc?.kind || 'unwell';
    const L = this.lifeOf(n.id);
    // LIVES owns admissions: a collapse in the street is admitted by LIVES itself (lives:admitted follows)
    if (job.livesAdmitted || L?.hospital || L?.collapsed) { try { if (door) { n.position.x = door.x; n.position.z = door.z; } } catch {} this.log(`  ${n.name} handed over at St Agnes A&E${L?.hospital ? ' (admitted)' : '; the ward takes them in'}`); return; }
    try { n.setOverride?.(null); if (door) n.teleport?.(door.x, door.z); } catch {}
    if (lv && !lv.stub && typeof lv.treat === 'function') {
      try { Promise.resolve(lv.treat(n.id, 'hospital')).then((o) => { this.log(`  ${n.name} treated at St Agnes: ${o?.outcome || o?.text || JSON.stringify(o)?.slice(0, 100)} (wait ${o?.waitMinutes ?? '?'} min, staff ${o?.staffed ?? '?'}/${o?.needed ?? '?'})`); if ((job.severity ?? 1) >= 2 && o?.outcome !== 'turned away') this.ctx.phones?._admitted?.({ npc: n.id, placeId: 'hospital', reason: `${reason} (${o?.outcome || 'treated'})` }); }).catch(() => {}); } catch {}
    } else { // no LIVES: admit them for a few hours ourselves and tell the family
      P.divert(n.id, 'patient', 'hospital', 3 + roll(n.id) * 3, 'admitted'); this.ctx.phones?._admitted?.({ npc: n.id, placeId: 'hospital', reason, fallback: true });
    }
  }
  statement(job) {
    const P = this.P, c = job.caller; const v = job.v; if (!v) return;
    if (c === 'player') { if (P.dist('player', v) < 30) this.ctx.ui?.toast?.(`An officer takes your statement. "${txt('statement', job.id, {})}" you hear yourself say.`, { secs: 4 }); return; }
    const n = P.npc(c); if (!n || !P.visible(n) || P.dist(n, v) > 60) return;
    const sx = Math.cos(v.yaw), sz = -Math.sin(v.yaw);
    try { n.setOverride?.({ type: 'goTo', x: v.x + sx * 2.6, z: v.z + sz * 2.6, then: 'release' }); } catch {}
    this.after?.(60, () => { if (n.say) n.say(txt('statement', job.id, {}), 4); });
    P.remember(n.id, 'Gave a statement to the police.', { kind: 'emergency' });
    this.log(`  ${job.id}: ${n.name} gives the officers a statement`);
  }
  arrived(job) { if (job.caller === 'player') this.net.text('control', 'player', villageText(ARRIVE), { kind: 'dispatcher', job: job.id }); }
  tickLater() { const now = this.ctx.time.worldSeconds; if (!this.later?.length) return; this.later = this.later.filter((l) => { if (now < l.at) return true; this.net.text(l.from, l.to, l.text, { kind: 'gossip' }); return false; }); }
  // ── a few incidents of our own so the services work even before LIVES emits any ─────────────────
  ambient() {
    if (this.ctx.qp('phonesambient', '1') === '0') return; const t = this.ctx.time;
    if (this.ambientNext == null) this.ambientNext = t.worldSeconds + (2 + roll('amb' + t.day) * 3) * 3600;
    if (t.worldSeconds < this.ambientNext) return;
    this.ambientNext = t.worldSeconds + (3 + roll('amb' + t.worldSeconds) * 4) * 3600;
    if (t.hour < 8 || t.hour > 21) return;
    const r = roll('ambk' + Math.floor(t.worldSeconds / 3600));
    this.stage(r < 0.5 ? 'fall' : r < 0.8 ? 'theft' : 'fire', { ambient: true });
  }
  // stage(kind, {npc, at, near}) → incident: a fall/collapse (someone sits down hard), a theft at a shop, a small fire
  stage(kind, o = {}) {
    const P = this.P, L = this.L, near = o.near || this.ctx.player?.position || { x: 0, z: 0 };
    if (kind === 'collapse' || kind === 'fall') {
      let n = o.npc ? P.npc(o.npc) : null;
      if (!n) { const c = P.list.filter((x) => P.visible(x) && P.adult(x) && x.role !== 'story' && !x.override && (kind === 'fall' ? x.age > 55 : true)); c.sort((a, b) => Math.hypot(a.position.x - near.x, a.position.z - near.z) - Math.hypot(b.position.x - near.x, b.position.z - near.z)); n = c[0]; }
      if (!n) return null; const at = { x: n.position.x, z: n.position.z };
      try { n.setOverride?.({ type: 'sit', ground: true, at }); n.say?.(kind === 'fall' ? 'Ow… my hip…' : '…', 3); } catch {}
      return this._emit({ kind, npc: n.id, at, severity: kind === 'collapse' ? 2 : 1 }, o);
    }
    if (kind === 'theft') { const sh = o.at || nearestDoor(L, near, ['cornershop', 'market', 'bakery', 'cafe', 'bank']); return this._emit({ kind: 'theft', at: sh, severity: 1 }, o); }
    if (kind === 'fire') { const h = o.at ? null : nearestHouse(L, near); return this._emit({ kind: 'fire', at: o.at || h.at, home: h?.id || null, severity: 1 }, o); }
    return this._emit({ kind, at: o.at || { x: near.x, z: near.z }, severity: o.severity ?? 1 }, o);
  }
  _emit(p, o) { if (o.ambient) this.log(`AMBIENT ${p.kind}`); this.ctx.bus.emit('lives:incident', { ...p, source: o.ambient ? 'phones-ambient' : 'phones-debug' }); const inc = this.incidents[this.incidents.length - 1]; if (inc && o.now) inc.wait = 0; return inc; }
}
function nearestDoor(L, p, ids) { let best = null, bd = Infinity; for (const id of ids) { const q = L.place(id)?.entrance; if (!q) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } } return best ? { x: best.x, z: best.z } : { x: p.x, z: p.z }; }
function nearestHouse(L, p) { let best = null, bd = Infinity; for (const r of L.RESIDENCES) { const d = Math.hypot(r.entrance.x - p.x, r.entrance.z - p.z); if (d < bd && d > 12) { bd = d; best = r; } } if (!best) return { at: { x: p.x, z: p.z }, id: null }; const dx = best.x - best.entrance.x, dz = best.z - best.entrance.z, l = Math.hypot(dx, dz) || 1; return { at: { x: best.entrance.x + dx / l * 0.6, z: best.entrance.z + dz / l * 0.6 }, id: best.id }; }
