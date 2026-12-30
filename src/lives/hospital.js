// St Agnes: admissions (PHONES has staff ring the family on lives:admitted; without PHONES the family is
// told directly), the morning ward round, discharges, A&E visits, and treat(): the outcome depends on who
// is on shift. Understaffing means longer waits, slower recoveries and more people sent home unwell.
// The player can ask at A&E reception (current wait and staffing) and, after a car crash, get checked over.
import { line, clamp01 } from './data.js';

import { patientBed } from '../core/public-rooms.js';
export class Hospital {
  constructor(S) {
    this.S = S; this.patients = new Map(); this.waiting = new Map(); this.lastWait = 60;
    this.stats = { admitted: 0, discharged: 0, aande: 0, treated: 0, sentHome: 0, gaveUp: 0, waits: [], player: 0 };
    this.playerHurt = null;
  }
  // ── admissions ─────────────────────────────────────────
  placePatient(npc) {
    const d=this.S.door('hospital');
    npc.setOverride({type:'hide'});
    npc.position.x=d.x; npc.position.z=d.z;
    npc.at='hospital';npc.inside=true;npc.hidden=true;
  }
  admit(npc, reason) {
    const S = this.S, L = npc.life; if (L.dead || L.hospital) return;
    this.waiting.delete(npc.id); delete L.walkIn; L.collapsed=null;
    const job = S.jobOf(npc); const due = !!job?.shift && S.worksToday(npc) && !L.today.off && S.hour() < (job.shift[1] > 24 ? 24 : job.shift[1]);
    L.hospital = { since: S.now(), day: S.day(), reason, quality: [] }; L.today.patient = true; L.today.off = true; npc.dayOff = true;
    this.patients.set(npc.id, L.hospital); this.stats.admitted++; S.services.dirty = true;
    if (due) S.emit('lives:absent', { npc: npc.id, name: npc.name, reason: 'in hospital', placeId: job.place });
    if (L.shift) S.rhythm.endShift(npc);
    // taken in: off the street, behind the hospital doors
    if (!S.ff) { try { this.placePatient(npc); } catch {} }
    S.replan(npc, Math.max(0.01, S.hour()), 23.99, 'patient', 'hospital', { act: 'patient' });
    S.emit('lives:admitted', { npc: npc.id, name: npc.name, placeId: 'hospital', reason, family: (npc.kin ? S.kin(npc).filter((k) => k.age >= 16).map((k) => k.id) : []) });
    S.log('admitted', `${npc.name} (${npc.age}) was admitted to St Agnes: ${reason}`, { npc: npc.id, reason });
    S.remember(npc, `Ended up in St Agnes: ${reason}`, { priority: 'high', kind: 'health', valence: -0.7, ifNoMinds: true });
    this.tellFamily(npc, reason); // PHONES has the ward ring the next of kin (and some go straight away); LIVES plans the visits
  }
  // Family hear (from PHONES' call, or directly) and go in: a parent straight away for a child, others this evening.
  tellFamily(npc, reason) {
    const S = this.S, h = S.hour();
    for (const k of S.kin(npc)) {
      const f = S.byId.get(k.id); if (!f || f.age < 16 || f.life.hospital) continue;
      if (!S.phonesReal()) { S.remember(f, line(S.rng, 'hospitalFam', { name: npc.first }) + ` (${reason})`, { priority: 'high', kind: 'family', about: [npc.id], valence: -0.6 }); f.life.happy = clamp01(f.life.happy - 0.12); }
      const close = ['partner', 'parent', 'child'].includes(k.rel);
      if (!close && S.rng() < 0.5) continue;
      if (npc.age < 16 && k.rel === 'parent' && h < 21) { S.replan(f, h + 0.1, Math.min(23.5, h + 4), 'visit', 'hospital', { act: 'visiting', who: npc.id }); f.life.today.off = true; S.log('visit', `${f.name} rushed to St Agnes to be with ${npc.first}`, { npc: f.id, who: npc.id }); }
      else if (h < 19) { const s = Math.max(h + 0.3, 18.4); S.replan(f, s, s + 1, 'visit', 'hospital', { act: 'visiting', who: npc.id }); }
      else (f.life.visitTomorrow ||= []).push(npc.id);
    }
  }
  // A scheduled visit can be interrupted. It only counts once the visitor
  // actually gets to the patient's bed, and at most once per person per day.
  atBed(visitor, id) {
    const S=this.S, patient=S.byId.get(id), rec=patient?.life?.hospital;
    if(!rec || S.ff || S.ctx.time.paused || visitor.at!=='hospital' || !visitor.inside || !visitor.settled || visitor.hidden)return;
    const index=S.ctx.world.interiors.hospital.beds.indexOf(patientBed(S.ctx,id));
    if(index<0 || visitor.spot?.tag!=='visit:'+index)return;
    const seen=rec.visitors ||= {};
    if(seen[visitor.id]===S.day())return;
    seen[visitor.id]=S.day();
    patient.life.happy=clamp01(patient.life.happy+0.06);
    patient.needs.social=clamp01(patient.needs.social+0.15);
    S.remember(patient,visitor.first+' sat with me at St Agnes.',{kind:'family',about:[visitor.id],valence:0.6});
    S.remember(visitor,'Spent some time with '+patient.first+' on the ward.',{kind:'family',about:[id],valence:0.3});
    S.emit?.('lives:bedside',{visitor:visitor.id,patient:id});
    const s=S.ctx.town?.society;
    s?.U.bond(id,visitor.id,2);
    s?.record('visit',visitor.first+' visited '+patient.name+' in hospital.',[visitor.id,id],'hospital',true);
  }
  // ── the morning ward round (07:00) ─────────────────────
  round() {
    const S = this.S; if (!this.patients.size) return;
    const sv = S.services.service('hospital'); const q = sv?.quality ?? 0.8;
    if (sv?.open===false) return;
    for (const [id, rec] of [...this.patients]) {
      const npc = S.byId.get(id); if (!npc) { this.patients.delete(id); continue; }
      // The morning round cannot stand in for an unfinished procedure.
      if (rec.phase && (rec.phase!=='Recovering on the ward'||S.now()<rec.until)) continue;
      const L = npc.life; rec.quality.push(q);
      if (L.ill) L.ill.mult *= 1 - (0.15 + 0.4 * q);
      L.injury = Math.max(0, (L.injury || 0) - (0.08 + 0.15 * q));
      L.health = clamp01(L.health + 0.05 + 0.12 * q);
      const days = S.day() - rec.day;
      if (rec.reason!=='Maternity · labour' && L.health > 0.6 &&
          days >= 1 && (!L.ill || L.ill.mult < 0.3)) this.discharge(npc);
      else if (q < 0.6 && days >= 1) S.log('ward', `${npc.name} is still on the ward at St Agnes (staff short: quality ${q})`, { npc: id, q });
    }
  }
  discharge(npc) {
    const S = this.S, L = npc.life, rec = L.hospital; if (!rec) return;
    this.patients.delete(npc.id); L.hospital = null; L.today.patient = false; this.stats.discharged++;
    if (L.ill && L.ill.mult < 0.3) L.ill = null;
    const days = S.day() - rec.day; const avgQ = rec.quality.length ? rec.quality.reduce((a, b) => a + b, 0) / rec.quality.length : 0.8;
    const h = S.hour(), upTo = Math.min(24, Math.max(h + 1, 22)); S.replan(npc, Math.max(0.01, h), upTo, 'home', npc.home, { act: 'sick' });
    if (upTo < 24) S.replan(npc, upTo, 24, 'sleep', npc.home, { act: 'sick' }); // (the old 'patient' tail would walk them back to St Agnes at 22:00)
    // Releasing an override immediately asks the walker for their new
    // destination. Install the home plan before letting them leave.
    if (!S.ff) { try { const d = S.door('hospital'); npc.position.x = d.x; npc.position.z = d.z; npc.setOverride(null); } catch {} }
    S.log('discharged', `${npc.name} went home from St Agnes after ${days} day${days === 1 ? '' : 's'} (ward staffing ${avgQ.toFixed(2)})`, { npc: npc.id, days, q: +avgQ.toFixed(2) });
    S.remember(npc, `Came home from St Agnes after ${days} day${days === 1 ? '' : 's'}${avgQ < 0.6 ? '. The ward was so short-staffed.' : '. The nurses were lovely.'}`, { priority: 'high', kind: 'health', valence: avgQ < 0.6 ? -0.2 : 0.4 });
    for (const k of S.kin(npc)) { const f = S.byId.get(k.id); if (f && f.age >= 13) { f.life.happy = clamp01(f.life.happy + 0.08); if (avgQ < 0.6 && ['partner', 'parent', 'child'].includes(k.rel)) S.remember(f, `${npc.first} was in St Agnes ${days} days; they were run off their feet`, { priority: 'low', kind: 'family', about: [npc.id], valence: -0.3 }); } }
    S.emit('lives:discharged', { npc: npc.id, placeId: 'hospital', days });
    S.facts(npc, ['health']);
  }
  // ── A&E and treat() ────────────────────────────────────
  // treat(patient, placeId) -> Promise<{ok, outcome, waitMinutes, quality, staffed, needed, text}>
  treat(patient, placeId = 'hospital', waited) {
    const S = this.S, sv = S.services.service(placeId === 'hospital' ? 'hospital' : placeId);
    if (!sv) return Promise.resolve({ ok: false, outcome: 'no such service', waitMinutes: 0 });
    const q = sv.quality;
    const wait = waited ?? Math.round((sv.waitMinutes ?? 60) * (0.7 + S.rng() * 0.6));
    this.lastWait = this.lastWait * 0.7 + wait * 0.3; this.stats.waits.push(wait); if (this.stats.waits.length > 50) this.stats.waits.shift();
    const npc = patient === 'player' ? null : (typeof patient === 'string' ? S.byId.get(patient) : patient);
    if (npc?.life?.dead) return Promise.resolve({ ok: false, outcome: 'deceased', waitMinutes: 0 });
    // brought in by ambulance (PHONES hands collapsed people over here): straight onto the ward
    if (npc?.life?.collapsed || npc?.life && npc.life.health < 0.3 && !npc.life.hospital) {
      const why = npc.life.collapsed ? (npc.life.collapsed.kind === 'fall' ? 'a fall, brought in by ambulance' : 'collapsed, brought in by ambulance') : `very poorly with ${npc.life.ill?.label || 'something'}`;
      npc.life.collapsed = null; this.admit(npc, why);
      return Promise.resolve({ ok: true, outcome: 'admitted', waitMinutes: 0, quality: q, staffed: sv.staffed, needed: sv.needed, text: `Admitted to St Agnes: ${why}` });
    }
    let outcome = 'treated', gain = 0;
    if (!sv.open) outcome = 'turned away';
    else if (npc && wait > 200 && S.rng() < 0.35 + (npc.life.temperament === 'hot-headed' ? 0.3 : 0)) outcome = 'gave up waiting';
    else if (S.rng() > 0.3 + 0.7 * q) outcome = 'sent home';
    if (outcome === 'treated') { gain = 0.08 + 0.17 * q; this.stats.treated++; } else if (outcome === 'sent home') { gain = 0.02; this.stats.sentHome++; } else if (outcome === 'gave up waiting') this.stats.gaveUp++;
    const res = { ok: outcome === 'treated', outcome, waitMinutes: wait, quality: q, staffed: sv.staffed, needed: sv.needed, healthGain: +gain.toFixed(2) };
    if (npc) {
      const L = npc.life; this.stats.aande++;
      if (gain && L.ill) L.ill.mult *= 1 - gain * 2; L.health = clamp01(L.health + gain);
      if (outcome === 'treated' && L.injury) L.injury *= .25;
      res.text = outcome === 'treated' ? `Seen at St Agnes after ${fmtWait(wait)}. Feeling better.` : outcome === 'sent home' ? `Waited ${fmtWait(wait)} at St Agnes and got sent home` : outcome === 'gave up waiting' ? `Gave up after ${fmtWait(wait)} in A&E at St Agnes` : 'St Agnes could not see me';
      S.log('a&e', `${npc.name} at A&E: ${res.text} (staff ${sv.staffed}/${sv.needed}, quality ${q})`, { npc: npc.id, wait, q, outcome });
      S.remember(npc, res.text, { priority: wait > 150 || outcome !== 'treated' ? 'high' : 'low', kind: 'health', valence: outcome === 'treated' ? 0.2 : -0.5 });
      if (outcome !== 'treated') { L.happy = clamp01(L.happy - 0.1); for (const k of S.kin(npc)) if (['partner', 'parent', 'child'].includes(k.rel)) { const f = S.byId.get(k.id); if (f && f.age >= 13) { f.life.happy = clamp01(f.life.happy - 0.05); S.remember(f, `${npc.first} ${outcome === 'gave up waiting' ? 'gave up' : 'was sent home'} after ${fmtWait(wait)} at St Agnes`, { priority: 'low', kind: 'family', about: [npc.id], valence: -0.4 }); } } }
      if (outcome === 'treated' && L.health < 0.3) this.admit(npc, `kept in after A&E (${L.ill?.label || 'unwell'})`);
    }
    return Promise.resolve(res);
  }
  get queue() { return this.waiting.size; }
  // ── the player at St Agnes ─────────────────────────────
  registerPlayer() {
    const S = this.S, ctx = S.ctx; if (!ctx.interact?.register) return;
    S.ctx.bus.on('player:crash', (p) => { if ((p?.impact ?? 1) > 0.5) this.playerHurt = { t: S.now(), impact: p?.impact ?? 1 }; });
    const door = S.door('hospital'); if (!door) return;
    this._unreg = ctx.interact.register({
      id: 'lives:aande', kind: 'place', radius: 4, height: 1.2, priority: 2,
      getPosition: (o) => { o.set(door.x, 1.2, door.z); return o; },
      actions: (c) => {
        if (c.time.paused) return [{ key: 'E', label: 'Read the A&E board', run: () => this.board(true) }];
        const acts = [{ key: 'E', label: 'Read the A&E waiting times', run: () => this.board(false) }];
        if (ctx.hospitalVisit) acts.push({ key: 'F', label: 'Find my way around St Agnes', run: () =>
          ctx.ui?.toast?.(ctx.hospitalVisit.directions(), { secs: 6, icon: '🏥' }) });
        else if (ctx.wellbeing) acts.push({ key: 'F', label: 'Check in or visit the pharmacy', run: () => ctx.wellbeing.clinic() });
        else if (this.playerHurt && S.now() - this.playerHurt.t < 6 * 3600) acts.push({ key: 'F', label: 'Get checked over after the crash', run: () => this.playerCheck() });
        return acts;
      },
    });
  }
  board(paused) {
    const S = this.S, sv = S.services.service('hospital'); const ui = S.ctx.ui;
    const txt = !sv ? 'St Agnes A&E.' : `A&E: about ${fmtWait(sv.waitMinutes)} wait. ${sv.staffed} of ${sv.needed} ${S.hour() >= 7.5 && S.hour() < 19.5 ? 'day' : 'night'} staff on${sv.staffed < sv.needed ? ' (short today)' : ''}. ${this.patients.size} on the ward.`;
    (ui?.toast || ui?.subtitle)?.call(ui, paused ? `The board says, frozen mid-update: ${txt}` : txt, { secs: 5, icon: '🏥' });
    return txt;
  }
  playerCheck() {
    const S = this.S, ui = S.ctx.ui, p = S.ctx.player;
    return this.treat('player').then((r) => {
      this.stats.player++; const st = p?.stats;
      let msg;
      if (r.outcome === 'treated') { this.playerHurt = null; if (st) { st.mood = Math.min(100, st.mood + 10); st.energy = Math.min(100, st.energy + 5); } msg = `After ${fmtWait(r.waitMinutes)}, a nurse checks you over: bruising, nothing broken. (${r.staffed}/${r.needed} staff on)`; }
      else if (r.outcome === 'sent home') { if (st) st.mood = Math.max(0, st.mood - 4); msg = `${fmtWait(r.waitMinutes)} on a plastic chair, then: "You'll live. Paracetamol." They're short-staffed. (${r.staffed}/${r.needed})`; }
      else msg = 'Nobody to see you. The waiting room is full and the desk is empty.';
      ui?.toast?.(msg, { secs: 6, icon: '🏥' });
      S.log('a&e', `The player at A&E: ${r.outcome}, wait ${r.waitMinutes} min (quality ${r.quality})`, { player: true });
      return r;
    });
  }
  serialize() { return { stats: { ...this.stats, waits: this.stats.waits.slice(-20) }, lastWait: this.lastWait, waiting: structuredClone([...this.waiting]) }; }
  load(d) {
    this.waiting = new Map(structuredClone(d?.waiting || []));
    if (!d) return;
    Object.assign(this.stats, d.stats || {}); this.lastWait = d.lastWait || 60;
  }
}
export function fmtWait(m) { if (m == null) return 'an unknown'; if (m < 60) return `${m} minutes`; const h = Math.floor(m / 60), r = Math.round((m % 60) / 5) * 5; return `${h} hour${h > 1 ? 's' : ''}${r ? ` ${r} minutes` : ''}`; }
