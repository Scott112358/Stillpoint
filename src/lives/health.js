// Health: everyone has health 0..1 (settling at a base set by age, fitness and chronic conditions), and
// illnesses that rise, peak and fade. Colds and the winter bug spread between people who share a room for
// an hour (home at night, classrooms, wards, the pub). Below a threshold people stay off work or school; a
// sick child needs someone at home (care.js); very poorly people go to St Agnes; the old and the frail
// sometimes fall or have a heart scare, and if that happens in the street a bystander rings 999 (PHONES).
import { ILLS, SICK_T, KID_SICK_T, ADMIT_T, clamp01 } from './data.js';
import { baseHealth } from './people.js';

export class Health {
  constructor(S) { this.S = S; this.pending = []; this.stats = { infections: 0, byKind: {}, sickDays: 0, admissions: 0, collapses: 0, recovered: 0 }; }
  // severity right now (0 when well): rises to a peak about a third of the way in, then fades
  sevNow(L, now) {
    const I = L.ill; if (!I) return 0;
    const p = (now - I.t0) / (I.dur * 86400); if (p < 0) return 0;
    if (p >= 1) return 0;
    return I.peak * I.mult * (p < 0.3 ? 0.25 + 0.75 * p / 0.3 : (1 - p) / 0.7);
  }
  contagious(L, now) { const I = L.ill; if (!I || !ILLS[I.kind].beta) return false; const p = (now - I.t0) / (I.dur * 86400); return p > -0.15 && p < 0.75; }
  // continuous: every life tick (dtH game hours)
  tick(npc, dtH) {
    const S = this.S, L = npc.life, now = S.now();
    if (L.ill && now - L.ill.t0 >= L.ill.dur * 86400) this.endIllness(npc);
    const starve = L.hungerDays > 0.5 ? Math.min(0.35, L.hungerDays * 0.08) : 0;
    const target = clamp01(baseHealth(npc, L) - this.sevNow(L, now) - starve - (L.injury || 0));
    const k = target < L.health ? 0.6 : L.hospital ? 0.12 : 0.07;
    L.health = clamp01(L.health + (target - L.health) * Math.min(1, k * dtH));
    if (L.injury) L.injury = Math.max(0, L.injury - 0.01 * dtH);
    // thresholds during the day
    if (L.hospital) return;
    const thr = npc.age < 12 ? KID_SICK_T : SICK_T;
    if (L.health < ADMIT_T && L.ill) { this.crisis(npc, L.ill.kind); return; }
    if (L.health < thr && !L.today.sick && !L.today.patient && L.ill) S.care.fellIll(npc);
  }
  // ── catching things ─────────────────────────────────────
  infect(npc, kind, from) {
    const S = this.S, L = npc.life, I = ILLS[kind]; if (!I || L.dead || L.ill || L.hospital) return false;
    if ((L.immune[kind] || 0) > S.day()) return false;
    const r = S.rng; const peak = I.sev[0] + r() * (I.sev[1] - I.sev[0]);
    const frail = npc.age > 75 ? 0.15 : 0;
    L.ill = { kind, label: I.label, t0: S.now() + (I.beta ? 3600 * (6 + r() * 14) : 0), dur: I.dur[0] + r() * (I.dur[1] - I.dur[0]), peak: Math.min(1, peak + frail + (L.conditions.includes('copd') || L.conditions.includes('asthma') ? 0.08 : 0)), mult: 1, from: from?.id || null, day: S.day() };
    this.stats.infections++; this.stats.byKind[kind] = (this.stats.byKind[kind] || 0) + 1;
    if (from) S.log('caught', `${npc.name} caught ${I.label} from ${from.name}${from.at ? '' : ''}`, { npc: npc.id, from: from.id, kind });
    else S.log('caught', `${npc.name} came down with ${I.label}`, { npc: npc.id, kind });
    return true;
  }
  endIllness(npc) {
    const S = this.S, L = npc.life, I = L.ill; if (!I) return;
    // the old and the chesty can go on to a chest infection after a cold or flu
    if ((I.kind === 'cold' || I.kind === 'flu') && (npc.age > 72 || L.conditions.includes('copd')) && S.rng() < 0.18) {
      L.ill = null; this.infect(npc, 'chest'); S.log('worse', `${npc.name}'s ${I.label} went to their chest`, { npc: npc.id }); return;
    }
    L.immune[I.kind] = S.day() + 18; L.ill = null; L.wasIll = I.label; this.stats.recovered++;
    if (I.peak > 0.3 || L.sickRun) { S.emit('lives:recovered', { npc: npc.id, name: npc.name, illness: I.label }); S.log('recovered', `${npc.name} is over ${I.label}`, { npc: npc.id }); }
  }
  // every game hour: who shared a room with whom, and what did they pass on
  hourly(h) {
    const S = this.S, now = S.now(), groups = new Map();
    for (const n of S.list) {
      if (n.life.dead) continue;
      const w = S.where(n); if (!w.key) continue;
      let g = groups.get(w.key); if (!g) groups.set(w.key, g = { home: w.home, list: [] }); g.list.push(n);
    }
    for (const g of groups.values()) {
      if (g.list.length < 2) continue;
      const sick = g.list.filter((n) => this.contagious(n.life, now)); if (!sick.length) continue;
      const mix = g.home ? 1 : Math.min(1, 5 / g.list.length); // you don't breathe on everyone in a big room
      for (const n of g.list) {
        if (n.life.ill || n.life.hospital) continue;
        for (const src of sick) {
          const I = ILLS[src.life.ill.kind];
          const susc = (n.age < 12 ? I.kids : n.age > 70 ? 1.3 : 1) * (1.25 - n.life.fitness * 0.5) * (g.home ? 0.7 : 1);
          if (S.rng() < I.beta * susc * mix) { this.infect(n, src.life.ill.kind, src); break; }
        }
      }
    }
    if (h === 7) this.seed();
    // pending events (falls, heart scares) due this hour
    for (let i = this.pending.length - 1; i >= 0; i--) { const e = this.pending[i]; if (now >= e.t) { this.pending.splice(i, 1); const npc = S.byId.get(e.id); if (npc && !npc.life.hospital) this.event(npc, e.kind); } }
  }
  // new bugs arriving in town (a cold from the city, a winter bug through the school gates)
  seed(kind) {
    const S = this.S, r = S.rng;
    const pick = (f) => { const c = S.list.filter((n) => !n.life.ill && !n.life.hospital && f(n)); return c.length ? c[Math.floor(r() * c.length)] : null; };
    if (kind || r() < 0.55) { const k = kind || (r() < 0.65 ? 'cold' : 'winterbug'); for (let i = 0; i < (kind ? 1 : 1 + (r() < 0.4 ? 1 : 0)); i++) { const n = pick((x) => (k === 'winterbug' ? x.age < 12 : x.age >= 5)); if (n) this.infect(n, k); } }
    if (!kind && r() < 0.15) { for (let i = 0; i < 2 + (r() < 0.5 ? 1 : 0); i++) { const n = pick((x) => x.age < 12); if (n) this.infect(n, 'winterbug'); } S.log('outbreak', 'A winter bug is going round the school', {}); }
    // daily risks for the frail: a fall at home, a heart scare
    for (const n of S.list) {
      const L = n.life; if (L.hospital) continue;
      let pFall = n.age > 78 ? 0.0035 : n.age > 70 ? 0.0012 : 0;
      let pHeart = L.conditions.includes('heart') ? 0.0035 * (1.6 - L.health) : 0;
      if (r() < pFall) this.pending.push({ id: n.id, kind: 'fall', t: S.now() + 3600 * (1 + r() * 12) });
      else if (r() < pHeart) this.pending.push({ id: n.id, kind: 'cardiac', t: S.now() + 3600 * (1 + r() * 13) });
    }
  }
  event(npc, kind) {
    const S = this.S, L = npc.life;
    if (kind === 'fall') { L.injury = 0.35 + S.rng() * 0.3; S.ctx.wellbeing?.appearance?.mark(npc,L.injury,'a fall'); S.log('fall', `${npc.name} had a fall`, { npc: npc.id }); }
    else { this.infect(npc, 'cardiac'); L.health = Math.min(L.health, 0.18); }
    this.crisis(npc, kind);
  }
  // Very poorly / collapsed: in the street a bystander rings 999 (PHONES); at home family or a neighbour does.
  crisis(npc, kind, passengers) {
    const S = this.S, L = npc.life; if (L.dead || L.hospital || L.collapsed) return;
    // A bus is not a home. Brake before bringing the sick driver to
    // the pavement, then use this same street incident and 999 path.
    if(!S.ff && npc.busVehicle!=null && S.ctx.life?.bus?.duty?.incident(npc,kind))return;
    const out = !npc.hidden && !npc.inside && npc.role === 'townsfolk' && S.ctx.time.simDt !== undefined && !S.ff;
    const at = { x: +npc.position.x.toFixed(1), z: +npc.position.z.toFixed(1) };
    const sev = clamp01(1 - L.health);
    if (out) {
      L.collapsed = { t: S.now(), kind };
      this.stats.collapses++;
      if (L.shift) S.rhythm.endShift(npc);
      if (S.services) S.services.dirty=true;
      try { npc.setOverride({ type: 'sit', ground: true }); npc.say?.(kind === 'fall' ? 'Ow. Oh, my hip...' : '...', 3); } catch {}
      S.emit('lives:incident', { kind: kind === 'fall' ? 'fall' : 'collapse', npc: npc.id, name: npc.name, at, passengers, severity: +sev.toFixed(2), text: `${npc.name} ${kind === 'fall' ? 'fell' : 'collapsed'} near ${S.nearName(at.x, at.z)}` });
      S.log('incident', `${npc.name} ${kind === 'fall' ? 'fell' : 'collapsed'} in the street near ${S.nearName(at.x, at.z)}`, { npc: npc.id, at });
      // Minds already recorded only what each witness could perceive.
      if(!S.ctx.minds?.knowledge)S.witness(`${npc.name} ${kind === 'fall' ? 'took a bad fall' : 'collapsed'} in the street`, at.x, at.z, npc.id);
      // Without the phone system, use a simulated bystander.
      if (!S.phonesReal()) { const by = S.bystander(at, npc); S.log('999', `${by ? by.name : 'A passer-by'} rang 999 for ${npc.name}`, { npc: npc.id, by: by?.id }); try { S.ctx.life?.dispatchEmergency?.('ambulance'); } catch {} }
      L.collapsed.checkAt=S.now() + (S.phonesReal() ? 4800 : 1500) + S.rng() * 900;
      this.watch(npc);
    } else {
      S.emit('lives:incident', { kind: kind === 'fall' ? 'fall' : 'collapse', npc: npc.id, name: npc.name, at, severity: +sev.toFixed(2), indoors: true, text: `${npc.name} was taken ill at home` });
      S.hospital.admit(npc, kind === 'fall' ? 'a fall at home' : kind === 'cardiac' ? 'a heart scare' : `very poorly with ${L.ill?.label || 'an illness'}`);
    }
  }
  // No second admission if the ambulance is queued or still on the road.
  watch(npc) {
    const S=this.S, L=npc.life, incident=L.collapsed;
    const check=()=>{
      if (L.collapsed!==incident || L.dead || L.hospital) return;
      const jobs=S.ctx.phones?.dispatch?.()?.jobs;
      if (jobs?.some(j=>j.patient===npc.id && !['return','done'].includes(j.stage))) {
        incident.checkAt=S.now()+600;
        S.later(incident.checkAt,check);
        return;
      }
      L.collapsed=null;
      npc.setOverride?.(null);
      S.hospital.admit(npc,incident.kind==='fall'?'a fall in the street':'collapsed in the street');
    };
    S.later(incident.checkAt,check);
  }
  // Restore the actor before dispatch and the bus rota inspect who is free.
  // Replaying crisis() would generate a fresh incident, witnesses and wages.
  restorePatients(d) {
    const S=this.S;
    for (const row of d?.casualties || []) {
      const n=S.byId.get(row.id), c=row.collapse;
      if (!n?.life || n.life.dead || n.life.hospital || !c || !Number.isFinite(c.checkAt) ||
          !Number.isFinite(row.x) || !Number.isFinite(row.z)) continue;
      n.life.collapsed={...c};
      n.life.shift=null;
      n.setOverride(c.job ? {type:'hide'} : {type:'sit',ground:true});
      n.at=null;n.inside=false;n.hidden=!!c.job;
      n.position.x=row.x;n.position.z=row.z;
      n.position.y=S.ctx.world?.groundHeight?.(row.x,row.z)??.1;
      n._dirty=true;
      this.watch(n);
    }
    for (const [id] of S.hospital.patients) {
      const n=S.byId.get(id);
      if (n?.life.hospital) S.hospital.placePatient(n);
    }
  }
  // At midnight, before plans: who wakes up too ill for work or school, who needs A&E.
  morning() {
    const S = this.S, r = S.rng;
    for (const n of S.list) {
      const L = n.life, T = L.today;
        if (L.dead) { T.off = true; continue; }
      if (L.hospital) { T.patient = true; T.off = true; continue; }
      const thr = n.age < 12 ? KID_SICK_T : SICK_T;
      // tough it out with a mild cold? the conscientious and the skint go in anyway
      const press = (n.needs?.money ?? 0.5) < 0.2 || n.persona?.temperament === 'self-centred' ? 0.06 : 0;
      if (L.ill && L.health < thr + press) {
        T.sick = true; T.off = true; this.stats.sickDays++;
        L.sickRun = (L.sickRun || 0) + 1;
        const worse = L.sickRun >= 2 && L.health < 0.42 && L.health <= (L.lastHealth ?? 1) + 0.02;
        if (worse && n.age >= 16 && L.outlook !== 'conspiracy') { const s = 9.5 + r() * 2; T.aande = { s, e: Math.min(20, s + Math.max(0.75, (S.hospital.lastWait || 60) / 60 + 0.5)) }; }
      } else L.sickRun = 0;
      L.lastHealth = L.health;
    }
  }
  serialize() {
    const casualties=[];
    for (const n of this.S.list) if (n.life.collapsed) {
      const {x,z}=n.position;
      casualties.push({id:n.id,x,z,collapse:{...n.life.collapsed}});
    }
    return {pending:this.pending,stats:this.stats,casualties};
  }
  load(d) { if (!d) return; this.pending = d.pending || []; Object.assign(this.stats, d.stats || {}); }
}
