import { villageText } from '../core/village-name.js';
// The daily rhythm: what someone is doing at any moment (including indoors, off screen: waking up,
// making breakfast, in the shower, working, the school bell, dinner with the family, the bath, reading
// in bed), events as it changes (lives:wake / sleep / shiftStart / shiftEnd), wages at the end of each
// shift, and a per-person timeline for the day. Everything is driven by the plan and game time, so it is
// the same whether the person is on screen, behind a wall, or being fast-forwarded.
import { blockAt, fmtHour, describeBlock } from '../npc/schedule.js';
import { JOBS } from '../npc/jobs.js';
import { TITLES, clamp01 } from './data.js';
import { buildActs } from './homeacts.js';
import { indoorActivity } from './indoors.js';
import { shareWork } from './work-support.js';

// Sub-activities inside home, guest and sleep blocks: lives/homeacts.js
export { buildActs };

export class Rhythm {
  constructor(S) { this.S = S; this.stats = { wakes: 0, sleeps: 0, shifts: 0, wages: 0, promotions: 0 }; }
  actAt(npc, h) { for (const a of npc.life.acts) if (h >= a.s && h < a.e) return a.act; return null; }
  // What are they doing right now? {key, activity, place, kind, onShift}
  activity(npc) {
    const S = this.S, L = npc.life, h = S.hour(), b = blockAt(npc.plan, h);
    if (L.dead) return { key: 'dead', activity: 'deceased', place: null, kind: 'dead' };
    if (L.hospital) return { key: 'patient', activity: L.hospital.phase || `in St Agnes Hospital (${L.hospital.reason})`, place: 'hospital', kind: 'patient' };
    if (L.collapsed) return { key: 'collapsed', activity: L.collapsed.job ? 'in an ambulance to St Agnes' : 'collapsed, waiting for an ambulance', place: null, kind: 'incident' };
    if (S.ctx.justice?.isHeld?.(npc.id)) return { key: 'custody', activity: villageText('in custody at Merrowby Police Station'), place: 'police', kind: 'custody', onShift: false };
    if (!b) return { key: 'none', activity: 'about town', place: null, kind: null };
    const job = JOBS[npc.jobKey];
    const onShift = b.kind === 'work' && !L.today.off && job?.place === b.place;
    if (!S.ff && npc.busVehicle!=null) return {key:'driver|'+!!npc.busReturning,activity:npc.busReturning?'returning the 7 to Station Road':'driving the 7',place:'@depot',kind:'work',onShift:true};
    if (!S.ff && npc.onBus) {
      const destination = npc.goal?.place || b.place;
      if(npc.goal?.tram)return {key:'tram|'+destination,activity:'on the tram to '+villageText(npc.goal.to.name),place:'@bus',kind:b.kind,onShift:false};
      return { key: `bus|${destination}`, activity: destination === '@bus' ? 'on the bus out of town' : `on the bus to ${S.placeName(destination)}`, place: '@bus', kind: b.kind, onShift: false };
    }
    if (!S.ff && npc.queueStop) return { key: 'queue|' + npc.queueStop.id, activity: (npc.goal?.tram?'waiting for the tram':'waiting for the bus') + (npc.queueStop.name ? ' at ' + villageText(npc.queueStop.name) : ''), place: null, kind: b.kind, onShift: false };
    if (npc.driving?.cab) return {key:'cab|'+npc.driving.cab, activity:S.ctx.town?.rural?.atWork(npc)||'on a driving shift', place:'@road', kind:b.kind, onShift:false};
    if (!S.ff && npc.driving?.taxi) return {key:'passenger|'+b.place, activity:'taking a taxi to '+S.placeName(npc.driving.place),place:'@road',kind:b.kind,onShift:false};
    if (!S.ff && npc.driving) return { key: `drive|${b.place}`, activity: `driving to ${S.placeName(npc.driving.place)}`, place: '@road', kind: b.kind, onShift: false };
    if (!S.ff && b.act==='bringing groceries' && npc.at!==b.place) {
      const host=S.byId.get(b.host);
      return {key:'groceries|'+b.place,activity:'taking groceries to '+(host?.first||S.placeName(b.place)),place:null,kind:'visit'};
    }
    if (!S.ff && b.escort && npc.at !== b.place) {
      const companions = [b.escort.leader,...b.escort.children].filter(id => id !== npc.id)
        .map(id => S.byId.get(id)).filter(m => m && !m.hidden && !m.override &&
          Math.hypot(m.position.x-npc.position.x,m.position.z-npc.position.z)<10);
      if (companions.length&&b.escort.heritage) return {key:'family walk|'+b.place,
        activity:(b.kind==='home'?'walking home with ':'going birdwatching with ')+companions.map(m=>m.first).join(' and '),place:null,kind:b.kind};
      if (companions.length) return {key:'school run|'+b.place,
        activity:'walking home from school with '+companions.map(m=>m.first).join(' and '),place:null,kind:b.kind};
    }
    if (b.kind === 'home' || b.kind === 'sleep' || b.kind === 'visit' && (b.act === 'caring' || b.act === 'guest' || b.act === 'popping round' || b.act==='bringing groceries' || b.escort)) {
      const indoor = indoorActivity(S.ctx, npc, S.ff);
      if (indoor && (S.ff || npc.at === b.place)) {
        return { key: b.kind + '|' + indoor.label.split(' with ')[0], activity: indoor.label,
          place: b.place, kind: b.kind, home: true, indoor };
      }
      if (npc.doorScene || npc._answering || npc._knocking) return { key: 'door|' + b.place, activity: 'at the front door', place: b.place, kind: b.kind };
      const travelling = !S.ff && (npc.at !== b.place || !npc.inside);
      if (travelling) return { key: `go|${b.place}`, activity: b.place === npc.home ? 'heading home' : b.host || b.with ? `on the way round to ${S.byId.get(b.host || b.with)?.first || 'a friend'}'s` : `heading to ${S.placeName(b.place)}`, place: null, kind: b.kind };
      let act = this.actAt(npc, h) || (b.kind === 'sleep' ? 'asleep' : 'at home');
      if (act === 'having dinner') { const hh = (S.homes.get(npc.home) || []).filter((m) => m !== npc && this.actAt(m, h) === 'having dinner'); if (hh.length) act = `having dinner with ${hh.length > 1 ? 'the family' : hh[0].first}`; }
      return { key: `${b.kind}|${act.split(' with ')[0]}`, activity: act, place: b.place, kind: b.kind, home: true };
    }
    const there = S.ff || npc.at === b.place || (b.section && npc.at === b.section) || b.patrol || b.kind === 'stroll' || b.kind === 'browse' || b.kind === 'rounds' || b.kind === 'away' || npc.goal?.kind === 'roam' || (b.place === '@depot' && npc.hidden);
    if (!there && npc.goal?.place === b.place) return { key: `go|${b.place}`, activity: b.kind === 'work' ? (h < (JOBS[npc.jobKey]?.shift?.[0] ?? 0) ? 'on the way to work' : 'running late for work') : b.kind === 'school' ? 'walking to school' : `heading to ${S.placeName(b.place)}`, place: null, kind: b.kind, onShift: false };
    let act = describeBlock(b, (id) => S.placeName(id));
    if(b.act==='watching the birds')act='watching the birds at '+S.placeName(b.place);
    if (onShift && b.place==='@depot' && !S.ff) act='waiting to take over the 7 at Station Road';
    if (onShift && b.desk && b.place === 'police') act = villageText('taking enquiries at Merrowby Police Station');
    if (onShift && b.place === 'station') act = ({ parcels: 'sorting parcels', signals: 'monitoring the tram line',
      stores: 'looking after left luggage' }[b.section] || 'helping passengers') + villageText(' at Merrowby Central');
    if(b.act==='vocational training')act='studying for a new job at the library';
    if(onShift&&npc.jobKey==='stallholder')act='selling pastries in Clock Square';
    if (b.kind === 'work' && b.late && h > (job?.shift?.[1] ?? 24)) act = `still at ${S.placeName(b.place)}: ${npc.age < 25 ? 'a deadline' : 'busy day'}`;
    if (onShift && npc.jobKey === 'teacher') act = b.tag === 'supervise' ?
      villageText('on playground duty at Merrowby Academy') : villageText('teaching at Merrowby Academy');
    if (b.kind === 'errand' && b.act === 'collect') act = `waiting at the school gate for ${S.byId.get(b.child)?.first || 'a child'}`;
    if (b.act==='pharmacy') act='collecting medicine at St Agnes';
    if (b.act==='a&e') act=L.walkIn ? 'waiting in A&E at St Agnes · '+L.walkIn+' min left' : 'checking in at St Agnes';
    if (b.act==='gate duty')act='staying with children waiting to be collected';
    if (b.kind === 'school' && b.act === 'waiting') {
      const supervisor=S.byId.get(L.today.supervisor);
      act = supervisor?.at==='school' && supervisor.inside && supervisor.goalBlock?.act==='gate duty' ?
        'waiting for collection with '+supervisor.first : 'waiting at the school gate to be collected';
    }
    return { key: `${b.kind}|${b.place}|${b.act || b.tag || ''}`, activity: act, place: b.place, kind: b.kind, onShift };
  }
  // called from the life tick; fires events on changes
  step(npc) {
    const S = this.S, L = npc.life, a = this.activity(npc);
    // Only elapsed simulation time counts. Opening a cutaway or inspecting a status never changes needs.
    const dt = Math.max(0, Math.min(600, S.now() - (L.indoorTick ?? S.now()))) / 3600;
    L.indoorTick = S.now();
    if(a.onShift||L.today?.breather)shareWork(S,npc,a);
    if (npc.needs && a.indoor && L.status?.indoor?.activity === a.indoor.activity) {
      const action = a.indoor.activity;
      if (action === 'socialising') npc.needs.social = clamp01(npc.needs.social + dt * 0.24);
      if (action === 'working') npc.needs.energy = clamp01(npc.needs.energy - dt * 0.03);
      if (['reading', 'bath', 'shower'].includes(action)) npc.needs.stress = clamp01(npc.needs.stress - dt * 0.07);
    }
    if (a.key === L.actKey) { L.status = a; return; }
    const prev = L.status; L.actKey = a.key; L.status = a; L.actSince = S.now();
    const asleep = (x) => !!x && /^asleep/.test(x.activity);
    if (asleep(prev) && !asleep(a)) { this.stats.wakes++; S.emit('lives:wake', { npc: npc.id, at: S.clock() }); }
    if (!asleep(prev) && asleep(a) && prev) { this.stats.sleeps++; S.emit('lives:sleep', { npc: npc.id, at: S.clock() }); }
    // shifts
    if (a.onShift && !L.shift) { L.shift = { t: S.now(), place: a.place }; this.stats.shifts++; S.emit('lives:shiftStart', { npc: npc.id, placeId: a.place, at: S.clock() }); S.services.dirty = true; }
    else if (!a.onShift && L.shift && !(a.key.startsWith('go|') && a.kind === 'work')) this.endShift(npc);
    L.timeline.push([S.clock(), a.activity]); if (L.timeline.length > 90) L.timeline.splice(0, L.timeline.length - 90);
  }
  endShift(npc) {
    const S = this.S, L = npc.life, sh = L.shift; L.shift = null; if (!sh) return;
    const hours = Math.max(0, Math.min(16, (S.now() - sh.t) / 3600));
    S.emit('lives:shiftEnd', { npc: npc.id, placeId: sh.place, hours: +hours.toFixed(2), at: S.clock() }); S.services.dirty = true;
    if (hours < 0.25) return;
    if (!L.today.sick && !L.collapsed && !L.hospital && !L.dead) S.food.afterWork(npc);
    const E = S.econ();
    if (E) { try { if (npc.jobKey === 'fisher') E.pay?.('outside', npc.id, 6 * hours, 'catch sold elsewhere'); else { const paid = E.wage?.(npc.id, hours) || 0; this.stats.wages += paid; } } catch (e) { console.warn('[lives] wage', e); } }
    // careers: a good record gets noticed now and then
    const t = TITLES[npc.jobKey]; const c = L.career;
    if (t && c && c.level < t.length - 1 && S.rng() < 0.0035 * L.attendance * (0.6 + c.seniority) && S.day() - c.since > 3) {
      c.level++; c.title = t[c.level]; c.since = S.day(); c.seniority = clamp01(c.seniority + 0.2); this.stats.promotions++;
      L.happy = clamp01(L.happy + 0.2); S.log('career', `${npc.name} was promoted to ${c.title} at ${S.placeName(sh.place)}`, { npc: npc.id });
      S.remember(npc, `Got promoted to ${c.title} at ${S.placeName(sh.place)}`, { priority: 'high', kind: 'career', valence: 0.8 });
      S.emit('lives:promoted', { npc: npc.id, title: c.title, placeId: sh.place });
      S.facts(npc, ['job']);
      const p = npc.kin?.partner && S.byId.get(npc.kin.partner); if (p) S.remember(p, `${npc.first} got promoted to ${c.title}`, { priority: 'low', kind: 'family', about: [npc.id], valence: 0.6 });
    }
  }
  // Morning mood: sleep, health, money, hunger and yesterday decide whether it's a good day or a bad one.
  dayMood(npc) {
    const L = npc.life, r = this.S.rngFor(npc, 9), n = npc.needs || {};
    const x = (L.happy - 0.5) * 1.2 + (L.health - 0.8) + ((n.money ?? 0.5) - 0.3) * 0.5 - (n.hunger ?? 0) * 0.4 + (r() - 0.5) * 0.9 - (L.today.sick ? 0.6 : 0) + (L.outlook === 'pragmatic' ? 0.1 : 0) + (L.temperament === 'cheerful' ? 0.2 : L.temperament === 'anxious' || L.temperament === 'cynical' ? -0.15 : 0);
    L.dayMood = x > 0.45 ? 'good' : x < -0.45 ? 'bad' : 'ok';
  }
  timelineFor(npc) { return npc.life.timeline.slice(); }
  fmt(h) { return fmtHour(h); }
}
