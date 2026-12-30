import { villageName } from '../core/village-name.js';
// Care: people falling ill during the day, who stays home with a sick child (one parent texts the other;
// a grandparent may step in; Jev can make the call when it's a judgement, with a deterministic fallback),
// the school ringing a parent to collect a poorly child, and the daily school run for the little ones
// (with "I'm stuck at work, can you get her?" when a collector is held up).
import { FLEX, line } from './data.js';
import { JOBS, worksToday } from '../npc/jobs.js';
import { fmtHour } from '../npc/schedule.js';

import { watchGate } from './school-gate.js';
export class Care {
  constructor(S) { this.S = S; this.carers = new Map(); this.pickups = new Map(); this.stats = { requests: 0, jev: 0, fallback: 0, grandparent: 0, texts: 0, collections: 0, heldUp: 0, schoolCalls: 0 }; this.log = []; }
  newDay() { this.carers.clear(); this.pickups.clear(); }
  // is this adult free (at home, or could be) over [h0, h1] today?
  freeOver(n, h0, h1) {
    if (n.despawned || n.departed || n.life.dead || n.life.collapsed || n.life.today.sick || n.life.holiday?.away) return false;
    const L = n.life, T = L.today; if (n.age < 16 || L.hospital || T.patient || L.health < 0.35) return false;
    if (this.carers.has(n.id) && this.carers.get(n.id) !== 'self') return false;
    const job = JOBS[n.jobKey]; if (!job?.shift || T.off || !worksToday(job, this.S.wd(), n)) return true;
    const [s, e] = job.shift; if (e > 24) return h1 < 13 ? false : h0 >= (e - 24) + 6 && h1 <= s - 0.5; // night workers: free afternoons after sleeping
    return h1 <= s - 0.4 || h0 >= e + (T.late || 0) + 0.3;
  }
  adultsAt(home) { return (this.S.homes.get(home) || []).filter((m) => m.age >= 18); }
  // ── mid-day: someone gets poorly while out ──────────────
  fellIll(npc) {
    const S = this.S, L = npc.life, T = L.today, h = S.hour(); const b = S.blockNow(npc);
    T.sick = true; T.off = true; S.health.stats.sickDays++;
    const atSchool = b && b.kind === 'school' && h < b.e - 0.25;
    S.emit('lives:sick', { npc: npc.id, name: npc.name, illness: L.ill?.label, condition: L.ill?.label, reason: b?.kind === 'work' ? 'went home from work' : atSchool ? 'sent home from school' : 'stayed home', where: atSchool ? 'school' : b?.kind === 'work' ? 'work' : 'home', health: +L.health.toFixed(2) });
    S.remember(npc, `Came over poorly with ${L.ill?.label || 'something'} and had to go home`, { priority: 'low', kind: 'health', valence: -0.4, ifNoMinds: true });
    if (b && (b.kind === 'work' || b.kind === 'school') && h < b.e - 0.25) {
      if (npc.age < 12) return this.schoolCall(npc);
      S.emit('lives:absent', { npc: npc.id, name: npc.name, reason: 'went home sick', placeId: b.place });
      S.log('sick', `${npc.name} went home sick from ${S.placeName(b.place)} at ${fmtHour(h)}`, { npc: npc.id, place: b.place });
    } else S.log('sick', `${npc.name} is poorly with ${L.ill?.label || 'something'}`, { npc: npc.id });
    if (h < 22) S.replan(npc, h + 0.02, Math.min(23.9, Math.max(h + 1, 21.5)), 'home', npc.home, { act: 'sick' });
    if (npc.age < 12 && !this.carers.has(npc.id) && h >= 6 && h < 21.5) this.requestCare(npc.id); // in the night it waits for the morning check
    S.services.dirty = true;
  }
  // The school rings home: someone has to come and fetch them.
  schoolCall(child) {
    const S = this.S; this.stats.schoolCalls++;
    S.log('school', `${villageName()} Academy rang about ${child.name} (${child.age}): poorly, needs collecting`, { npc: child.id });
    child.life.waitingCollect = true;
    this.requestCare(child.id, 'school', (r) => { if (r?.carer) this.collect(r.carer, child, 'sick'); });
  }
  // send `carer` to fetch `child` from school; the child walks home with them
  collect(carerId, child, why) {
    const S = this.S, c = S.byId.get(carerId); if (!c) return;
    if (S.blockNow(child)?.kind !== 'school' && child.at !== 'school') return; // already home
    const h = S.hour(); this.stats.collections++;
    c.life.collecting = { child: child.id, why };
    S.replan(c, h + 0.02, h + 0.7, 'errand', 'school', { act: 'collect', child: child.id, tag: 'playground' });
    S.replan(c, h + 0.7, Math.max(h + 1.2, 21), 'home', c.home, { act: why === 'sick' ? 'caring' : 'home', who: child.id });
    S.log('collect', `${c.name} is going to collect ${child.first} from school (${why})`, { npc: c.id, child: child.id });
    if (S.ff) this.collected(c);
  }
  atGate(child) {
    watchGate(this,child);
  }
  // Collect siblings together. In live play both parties have to arrive.
  // A planned errand or a text saying 'on my way' isn't a handover.
  collected(c, childId) {
    const S = this.S, k = c.life.collecting || (childId ? {child:childId,why:'pickup'} : null);
    if (!k || c.life.hospital || c.life.dead || c.life.collapsed || c.despawned) return false;
    const child = S.byId.get(k.child), h = S.hour();
    if (!child || child.life.today.pickedUp || child.life.dead || child.life.hospital) return false;
    const ready = n => S.ff || (n.at==='school' && n.inside && n.settled && !n.hidden && !n.override &&
      !n.carried && !n.onBus && !n.driving && !n.talkingToPlayer);
    if (!ready(c) || !ready(child) || (c.age < 17 && h < 15.25)) return false;
    const siblings = k.why === 'sick' ? [] : [...this.pickups].filter(([id,who]) =>
      who===c.id && id!==child.id).map(([id])=>S.byId.get(id)).filter(n=>
        n?.home===child.home && !n.life.today.sick && !n.life.today.pickedUp && S.blockNow(n)?.act==='waiting');
    if (!siblings.every(ready)) return false;
    const group = [child,...siblings];
    if(!S.ff && k.why==='pickup' && c.position && group.some(n=>n.position &&
      Math.hypot(c.position.x-n.position.x,c.position.z-n.position.z)>7))return false;
    const escort = {leader:c.id,children:group.map(n=>n.id)};
    const until = Math.min(24,Math.max(h+2,k.why==='sick'?21:18.5));
    c.life.collecting = null;
    for (const n of group) {
      n.life.waitingCollect = false;
      n.life.today.pickedUp = c.id;
      this.pickups.delete(n.id);
      S.replan(n,h,until,'home',n.home,{act:n.life.today.sick?'sick':'collected',escort});
      S.log('collect',c.first+' picked '+n.first+' up from school',{npc:c.id,child:n.id});
    }
    S.replan(c,h,until,c.home===child.home?'home':'visit',child.home,
      {act:k.why==='sick'?'caring':'school run',who:child.id,escort});
    return true;
  }
  // ── who stays home with a sick child ────────────────────
  // cb(result) is called as soon as it's decided (synchronously when no Jev call is needed; fast-forward relies on it)
  requestCare(childId, byId, cb) {
    const p = this._request(childId, byId); if (cb) { if (p?.sync) cb(p.sync); else p.then(cb); } return p;
  }
  _request(childId, byId) {
    const done = (v) => { const p = Promise.resolve(v); p.sync = v || { carer: null }; return p; };
    const S = this.S, child = S.byId.get(childId); if (!child) return done(null);
    if (this.carers.has(childId)) return done({ carer: this.carers.get(childId), how: 'already' });
    this.stats.requests++;
    const chosen = byId && byId !== 'school' && S.byId.get(byId); // PHONES already asked around: record their answer
    if (chosen && chosen.age >= 16) return done(this.assign(child, chosen, 'arranged by phone', byId, true));
    const h = S.hour(), until = 18;
    const home = this.adultsAt(child.home).filter((a) => this.freeOver(a, Math.max(h, 8), until));
    if (home.length) { const a = home.sort((x, y) => (x.age >= 66) - (y.age >= 66))[0]; return done(this.assign(child, a, 'at home anyway', byId)); }
    const parents = this.adultsAt(child.home).filter((a) => child.kin?.parents.includes(a.id) && !a.life.hospital);
    const grans = (child.kin?.grandparents || []).map((id) => S.byId.get(id)).filter((g) => g && g.home !== child.home && this.freeOver(g, Math.max(h, 8), until));
    const cands = parents.length ? parents : this.adultsAt(child.home);
    if (!cands.length && !grans.length) { if (S.phonesReal() && S.ctx.phones.arrangeCare) { S.log('phones', `Nobody at ${child.first}'s home can do it: PHONES rings round friends`, { child: childId }); try { return Promise.resolve(S.ctx.phones.arrangeCare(childId, { where: byId === 'school' ? 'school' : 'home' })).then((c) => (c ? { carer: c.id || c, how: 'friend by phone' } : null)); } catch {} } return done(null); }
    if (cands.length <= 1 && !grans.length) return done(this.assign(child, cands[0], 'only one to do it', byId));
    const score = (p) => (FLEX[p.jobKey] ?? 0.5) - p.life.carerTurns * 0.12 + (p.life.today.late ? -0.25 : 0) + (S.services.short(p) ? -0.3 : 0) + S.rng() * 0.1;
    const ranked = [...cands].sort((a, b) => score(b) - score(a));
    const critical = ranked.every((p) => (FLEX[p.jobKey] ?? 0.5) < 0.3 || S.services.short(p));
    const fallback = () => (grans.length && (critical || ranked.length === 1 && S.rng() < 0.5) ? grans[0] : ranked[0]);
    const jev = S.ctx.life?.jev;
    if (!jev?.available) { this.stats.fallback++; jev?.count?.('lives carer', 'fallback'); return done(this.negotiate(child, fallback(), ranked, grans, 'fallback', byId)); }
    const opts = {}; const who = {};
    for (const p of ranked) { opts[p.id] = `${p.first} (${p.job}${p.life.career?.title ? `, ${p.life.career.title}` : ''}) stays home${S.services.short(p) ? '; their workplace is already short-staffed today' : ''}`; who[p.id] = p; }
    if (grans[0]) { opts[grans[0].id] = `ask ${grans[0].first} (grandparent, ${grans[0].age}, retired) to come round`; who[grans[0].id] = grans[0]; }
    const state = { child: `${child.first}, ${child.age}, poorly with ${child.life.ill?.label || 'a temperature'}`, today: S.ctx.time.weekday, times_each_stayed_home_before: Object.fromEntries(ranked.map((p) => [p.first, p.life.carerTurns])) };
    return jev.ask('lives', `care_${childId}_${S.day()}`, state, { carer: { type: 'choice', instructions: 'A young child is too ill for school and cannot be left alone. Who looks after them today? Weigh how hard each can be spared at work, fairness, and family help.', criteria: opts } }, { maxCases: 1, waitMs: 60 })
      .then((a) => {
        const pick = who[a?.carer?.choice];
        if (pick) { this.stats.jev++; jev.count('lives carer', 'jev'); return this.negotiate(child, pick, ranked, grans, 'jev', byId); }
        this.stats.fallback++; jev.count('lives carer', 'fallback'); return this.negotiate(child, fallback(), ranked, grans, 'fallback', byId);
      });
  }
  // the texts that go with the decision, then the arrangement itself
  negotiate(child, carer, parents, grans, how, byId) {
    const S = this.S, r = S.rng, v = { child: child.first };
    const other = parents.find((p) => p !== carer);
    if (grans.includes(carer)) {
      const asker = parents[0] || other;
      if (asker) { S.text(asker, carer, line(r, 'granny', v), { kind: 'care', child: child.id }); S.text(carer, asker, line(r, 'grannyYes', v), { kind: 'care', child: child.id, reply: true }); }
      this.stats.grandparent++;
    } else if (other) {
      const job = JOBS[other.jobKey]; v.shift = job?.shift ? `${other.life.career?.title || 'work'} ${fmtHour(job.shift[0])}-${fmtHour(job.shift[1])}` : 'work';
      // a refusal first, sometimes, when the other parent's work is short-staffed too
      if (S.services.short(carer) && r() < 0.5) { S.text(other, carer, line(r, 'sickText', v), { kind: 'care', child: child.id }); S.text(carer, other, line(r, 'sickNo', v), { kind: 'care', child: child.id, reply: true }); S.text(other, carer, 'Fine. I will sort it.', { kind: 'care', child: child.id }); return this.assign(child, other, `${how}: other parent's work too short`, byId); }
      S.text(other, carer, line(r, 'sickText', v), { kind: 'care', child: child.id }); S.text(carer, other, line(r, 'sickYes', v), { kind: 'care', child: child.id, reply: true });
    }
    return this.assign(child, carer, how, byId);
  }
  assign(child, carer, how, byId, noReplan) {
    const S = this.S; if (!carer) return null;
    const h = S.hour(); const L = carer.life;
    this.carers.set(child.id, carer.id); this.carers.set(carer.id, 'self'); L.carerTurns++;
    const b = S.blockNow(carer); const wasWork = b && (b.kind === 'work' || b.kind === 'school');
    const job = JOBS[carer.jobKey]; const due = job?.shift && worksToday(job, S.wd(), carer) && !L.today.off && h < job.shift[1];
    L.today.caring = child.id;
    child.life.today.carer=carer.id;
    if (noReplan) { /* the caller has already changed their day */ }
    else if (carer.home === child.home) { if (byId !== 'school') S.replan(carer, Math.max(h + 0.02, 0.1), Math.max(h + 1, 21.5), 'home', carer.home, { act: 'caring', who: child.id }); }
    else S.replan(carer, h + 0.3, Math.max(h + 1, 18.5), 'visit', child.home, { act: 'caring', who: child.id });
    if (due) { L.today.off = true; carer.dayOff = true; S.emit('lives:absent', { npc: carer.id, name: carer.name, reason: `looking after ${child.first}, who is poorly`, placeId: job.place }); S.services.dirty = true; S.log('absent', `${carer.name} is off ${S.placeName(job.place)} today, looking after ${child.first}${wasWork ? ' (left work)' : ''}`, { npc: carer.id, child: child.id, place: job.place }); }
    S.emit('lives:childcare', { child: child.id, carer: carer.id, how, by: byId || null });
    S.log('childcare', `${carer.name} is looking after ${child.name} (${child.age}) today [${how}]`, { child: child.id, carer: carer.id, how });
    S.remember(carer, `Stayed home to look after ${child.first}, who was poorly`, { priority: 'low', kind: 'family', about: [child.id], valence: -0.1, ifNoMinds: true });
    if (due && S.services.short(carer)) S.remember(carer, `Felt awful letting ${S.placeName(job.place)} down when they were already short`, { priority: 'low', kind: 'work', valence: -0.4 });
    return { carer: carer.id, how };
  }
  // At 06:00: children who woke up poorly need someone.
  morningCheck() {
    const S = this.S;
    for (const n of S.list) {
      if (!n.life.today.sick) continue;
      if (n.age >= 12) { S.emit('lives:sick', { npc: n.id, name: n.name, illness: n.life.ill?.label, condition: n.life.ill?.label, reason: n.age < 17 ? 'off school' : 'off work', where: 'home', health: +n.life.health.toFixed(2) }); continue; }
      if (this.carers.has(n.id)) continue;
      { S.emit('lives:sick', { npc: n.id, name: n.name, illness: n.life.ill?.label, condition: n.life.ill?.label, reason: 'off school', where: 'home', health: +n.life.health.toFixed(2) }); this.requestCare(n.id); }
    }
  }
  // ── the school run ─────────────────────────────────────
  // At midnight: who collects the little ones (8 and under) at 15:15.
  assignPickups() {
    const S = this.S; if (S.wd() >= 5) return;
    for (const k of S.list) {
      if (k.age > 8 || !['child', 'pupil'].includes(k.jobKey) || k.life.today.off) continue;
      const pick = this.collectorFor(k);
      if (!pick) { this.pickups.set(k.id,null);k.life.today.waitingPickup=true;continue; }
      this.pickups.set(k.id, pick.id); k.life.today.collected = pick.id;
      const T = pick.life.today; (T.pickup ||= []).push({ s: 14.95, child: k.id });
      if (!this.freeOver(pick, 14.9, 15.6)) T.leaveAt = 14.75;
    }
  }
  collectorFor(k) {
    const S = this.S, hh = this.adultsAt(k.home).filter(a=>!a.life.dead && !a.life.hospital &&
      !a.life.collapsed && !a.life.today.sick && !a.life.holiday?.away && !a.despawned &&
      !a.life.today.pickup?.some(p=>S.byId.get(p.child)?.home!==k.home));
    const already = [...this.pickups.entries()].find(([c]) => k.kin?.siblings.includes(c) && S.byId.get(c)?.home===k.home);
    if (already) return S.byId.get(already[1]);
    const free = hh.filter((a) => this.freeOver(a, 14.9, 15.6)); if (free.length) return free[0];
    const sib = (k.kin?.siblings || []).map((id) => S.byId.get(id)).find((s) => s && s.age >= 11 && s.age <= 16 && s.home === k.home && !s.life.today.off); if (sib) return sib;
    const gran = (k.kin?.grandparents || []).map((id) => S.byId.get(id)).find(g =>
      g && this.freeOver(g,14.9,15.6) && !g.life.today.pickup?.some(p=>S.byId.get(p.child)?.home!==k.home) &&
      !(S.homes.get(g.home)||[]).some(n=>n.age<=8));
    if (gran) return gran;
    return hh.filter((a) => a.kin?.children.includes(k.id)).sort((a, b) => (FLEX[b.jobKey] ?? 0.5) - (FLEX[a.jobKey] ?? 0.5))[0] || hh[0] || null;
  }
  // At 14:20: is everyone who's meant to collect still able to? If not, a text and someone else goes.
  checkPickups() {
    const S = this.S;
    for (const [kid, cid] of [...this.pickups]) {
      const k = S.byId.get(kid), c = S.byId.get(cid); if (!k || !c || k.life.today.sick) continue;
      const T = c.life.today, held = c.life.hospital || c.life.dead || c.life.collapsed || T.sick ||
        (T.late && !T.leaveAt && !this.freeOver(c, 14.9, 15.6));
      if (!held) {
        // Start a long walk before the bell, without cutting into a shift
        // or a prior commitment. A sibling already at school waits there.
        const b=S.blockNow(c), door=S.door?.('school'), h=S.hour();
        if (!S.ff && c.age>=18 && door && !c.override && !T.caring && !T.youngCare &&
          ['home','stroll','leisure','browse'].includes(b?.kind) && !b.escort &&
          !['hosting','guest','prep','caring'].includes(b.act) && b.e>=14.9 &&
          Math.hypot(c.position.x-door.x,c.position.z-door.z)>75 &&
          !S.ctx.town?.society?.reserved?.(c.id,h,14.95))
          S.replan(c,h,16.45,'errand','school',{act:'collect',child:kid,tag:'playground'});
        continue;
      }
      this.stats.heldUp++;
      const fit=a=>a!==c && !a.life.hospital && !a.life.collapsed && !a.life.dead &&
        !a.life.today.patient && !a.life.today.sick && !a.despawned && !a.life.holiday?.away &&
        !a.override && a.busVehicle==null && !S.ctx?.justice?.isHeld?.(a.id);
      const available=this.adultsAt(k.home).concat((k.kin?.grandparents || []).map(id=>S.byId.get(id)).filter(Boolean))
        .filter(a=>fit(a)&&this.freeOver(a,14.9,15.6));
      const support=S.ctx?.town?.support;
      if(support&&!c.life.hospital&&!c.life.dead&&!c.life.collapsed)
        available.sort((a,b)=>support.trust(c,b)-support.trust(c,a));
      const alt = available[0]
        || this.adultsAt(k.home).find((a) => fit(a) && k.kin?.parents.includes(a.id) && a.life.health > 0.5);
      if (!alt) { S.log('pickup', `Nobody could get to ${k.first} at 15:15; ${k.first} waited at after-school club`, { child: kid }); continue; }
      const unavailable=c.life.dead || c.life.hospital || c.life.collapsed;
      if (!unavailable) {
        S.text(c, alt, line(S.rng, 'pickupText', { child: k.first }), { kind: 'pickup', child: kid });
        S.text(alt, c, line(S.rng, 'pickupYes', { child: k.first }), { kind: 'pickup', child: kid, reply: true });
      }
      T.pickup=T.pickup?.filter(p=>p.child!==kid);
      const trips=alt.life.today.pickup ||= [];
      if (!trips.some(p=>p.child===kid)) trips.push({s:14.95,child:kid});
      this.pickups.set(kid, alt.id); k.life.today.collected = alt.id;
      if(!unavailable&&c.age>=18&&alt.age>=18)k.life.today.coveredFor=c.id;
      S.log('pickup',c.name+' is unavailable. '+alt.name+' is collecting '+k.first+' instead.',{child:kid,from:cid,to:alt.id});
      S.replan(alt, Math.max(S.hour() + 0.05, 14.9), 15.5, 'errand', 'school', { act: 'collect', child: kid, tag: 'playground' }); if (!this.freeOver(alt, 14.9, 15.6)) S.log('pickup', `${alt.name} is leaving work early for the school run`, { npc: alt.id });
      if (!unavailable && c.plan?.some((b) => b.act === 'collect' && b.child === kid)) c.plan = c.plan.map((b) => (b.act === 'collect' && b.child === kid ? { ...b, act: 'work late', kind: JOBS[c.jobKey]?.shift ? 'work' : 'home', place: JOBS[c.jobKey]?.place || c.home } : b));
    }
  }
  serialize() { return { stats: this.stats }; }
  load(d) { if (d?.stats) Object.assign(this.stats, d.stats); }
}

// An assignment or a text to the school is not yet care. The child
// experiences the help directly. A parent can see it when they get home.
export function careReceived(S,child){
  const support=S.ctx.town?.support,t=child.life.today;
  if(S.ff||S.ctx.catchingUp)delete t.careSince;
  if(!support||S.ff||S.ctx.catchingUp||S.ctx.time.paused||S.ctx.time.hold||t.thankedCarer)return;
  if(t.pickedUp&&!t.coveredFor&&!t.sick&&S.byId.get(t.pickedUp)?.home===child.home)return;
  const carer=S.byId.get(t.pickedUp||t.carer),atHome=n=>n?.at===child.home&&n.inside&&
    !n.override&&!n.departed&&!n.despawned&&!n.onBus&&!n.driving&&!n.life.dead&&
    !n.life.hospital&&!n.life.collapsed;
  if(!carer||carer.age<18||!atHome(child)||!atHome(carer)){
    delete t.careSince;return;
  }
  if(t.careBy!==carer.id||S.now()-t.careLast>600)t.careSince=S.now();
  t.careBy=carer.id;t.careLast=S.now();t.careSince??=S.now();
  if(t.careLast-t.careSince<600)return;
  const pickup=!!t.pickedUp,kind=pickup?'school':'care';
  const text=pickup?'Walked home together after school.':'Stayed home to look after a poorly child.';
  const row={from:carer,kind,text,place:child.home};
  if(!t.childCareReceived){
    t.childCareReceived=true;
    support.give({...row,id:[kind,S.day(),child.id].join('/'),to:child,noObligation:true});
  }
  if(!t.coveredFor&&carer.home===child.home){t.thankedCarer=true;return;}
  const adult=(t.coveredFor?[t.coveredFor]:child.kin?.parents||[]).map(id=>S.byId.get(id))
    .find(p=>p!==carer&&atHome(p)&&p.age>=18);
  if(adult){
    t.thankedCarer=true;
    support.give({...row,id:[kind,S.day(),carer.id,adult.id].join('/'),to:adult,
      text:pickup?'Covered the school run.':'Came round to help with childcare.'});
  }
}
