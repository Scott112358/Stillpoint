// Daily plans. A plan is a list of blocks {s, e, kind, place, tag?, act?} covering 0..24 (hours).
// kinds: sleep | home | work | school | eat | shop | errand | leisure | pub | stroll | patrol | rounds | visit | away | bus
//        | church | patient (round 4: LIVES)
// place: a place id (PLACES / OUTDOOR_PLACES / residence id) or a special '@site' / '@rounds' / '@depot'.
// tag: interior spot tag wanted there (school desks / playground, pews, the vicar's spot).
// act: what the block is for when it matters (dinner, quiz, choir, fishing, collect, caring, sick, visiting...).
// LIVES writes `npc.life.today` before plans are made (sick, caring, patient, late, pickup, hobby, church,
// dinnerOut, hospital visit, chronotype) and this file turns it into the day. Without `npc.life` the old rules apply.
// Home life (lives/homelife.js, lives/hosting.js) adds: dayOff + lieIn, holiday {mode leave|mid|back, s, e, where},
// dayTrip, chores, lunchHome, errand, bigShop, hosting / hostingHH (a do at home, `guests`), guestAt (round at someone's).
// Blocks may carry `text` (what it looks like from outside: "having Jen round for tea"), read by describeBlock.
import { country } from '../core/countryside.js';
import { currentPriority } from '../generations/priorities.js';
import { interests } from '../generations/development.js';
import { JOBS, worksToday } from './jobs.js';
import { TRAITS } from './persona.js';

export const PLAN_PLACES = ['cafe', 'bakery', 'cornershop', 'pub', 'bank', 'library', 'market', 'gym', 'vet', 'park', 'square', 'pier', 'promenade', 'marina', 'home', 'station', 'townhall', 'chippy', 'newsagent', 'church', 'hospital', 'supermarket', 'boutique', 'outfitters', 'hospiceshop', 'lifeboatshop'];
export const OUTDOOR = new Set(['park', 'square', 'pier', 'promenade', 'marina', '@site', '@rounds', '@highstreet', ...Object.keys(country)]);
const EAT = ['cafe', 'bakery', 'cornershop', 'market', 'pub'];
// Opening hours [open, close] (Sunday variants where it matters).
export const HOURS = { office: [9, 17.5], cafe: [7, 17], school: [8, 16.25], bakery: [6.5, 16], cornershop: [7, 22], market: [7.5, 17], pub: [11, 23.5], bank: [9, 16.5], library: [9, 17], gym: [6, 22], vet: [8.5, 18], townhall: [9, 17], station: [5, 24], airport: [0, 24], hospital: [0, 24], police: [0, 24], chippy: [11.5, 21.5], newsagent: [6, 18], church: [8, 19], supermarket: [7, 22], boutique: [9, 17.5], outfitters: [9, 17.5], hospiceshop: [9.5, 17], lifeboatshop: [9.5, 17] };
// places shut for now by a hazard (a fire: npc/hazard.js fills it from life/firefx.js closures): never "open" for plans
export const CLOSED = new Set();
// Days shut (matching ECON's catalog): Sunday for the bank, town hall, library, market, school and vet; Saturday for the
// bank, town hall and school (their staff work Mon-Fri). `wd` (0 Mon … 6 Sun) defaults to the day being planned / today.
const SUN_SHUT = new Set(['bank', 'townhall', 'library', 'market', 'school', 'office', 'vet', 'outfitters', 'hospiceshop', 'lifeboatshop']), SAT_SHUT = new Set(['bank', 'townhall', 'school', 'office']);
// shut all day on weekday `wd` (Sunday/Saturday closures): rota staff there get the day off, not a shift at a locked door
// TOWN hook: a mayor's policy can change a place's days/hours (market days, library hours, Sunday trading); null = as usual
const townHours = (id) => { try { return globalThis.__game?.town?.policy?.hoursFor?.(id) || null; } catch { return null; } };
export function shutDay(id, wd) { const t = townHours(id); if (t) return t.shut.includes(wd); return (wd === 6 && SUN_SHUT.has(id)) || (wd === 5 && SAT_SHUT.has(id)); }
export const PLAN_DAY = { wd: null }; // set by makePlan (and so by every midnight planAll); read by callers that only pass `sunday`
export function isOpen(id, h, sunday = false, wd = PLAN_DAY.wd) { if (CLOSED.has(id)) return false; const t = townHours(id); if (t) { const d = sunday ? 6 : wd; return !(d != null && t.shut.includes(d)) && h >= t.open[0] && h < t.open[1] - 0.25; } const o = HOURS[id]; if (!o) return true; if ((sunday || wd === 6) && SUN_SHUT.has(id)) return false; if (wd === 5 && !sunday && SAT_SHUT.has(id)) return false; return h >= o[0] && h < o[1] - 0.25; }
const SHOP = ['cornershop', 'bakery', 'market'];
const LUNCH_OUT = new Set(['office', 'townhall', '@site']); // counter, ward and shop staff eat on the job

function traitSum(npc, key) { let s = 0; for (const t of npc.traits) s += TRAITS[t]?.[key] || 0; return s; }

function weighted(rng, items) {
  if (!items.length) return null;
  let tot = 0; for (const [, w] of items) tot += Math.max(0, w);
  if (tot <= 0) return items[0][0];
  let r = rng() * tot;
  for (const [v, w] of items) { r -= Math.max(0, w); if (r <= 0) return v; }
  return items[items.length - 1][0];
}

// Choose a free-time activity for a slot of the day.
export function chooseLeisure(rng, npc, hour, { weekend, rain, friday, sunday, preferences }) {
  const wet = rain ? 0.35 : 1, soc = traitSum(npc, 'soc') + (npc.life ? (npc.life.extro - 0.5) * 0.8 : 0);
  const n = npc.needs;
  const kid = npc.age < 13, teen = npc.age >= 13 && npc.age < 18, old = npc.age >= 66;
  const skint = (n.money ?? 0.5) < 0.15 ? 0.3 : 1;
  const items = [
    [{ kind: 'leisure', place: 'park' }, (1 + traitSum(npc, 'park')) * wet * (hour < 19 ? 1 : 0.2) * (kid ? 2 : 1)],
    [{ kind: 'leisure', place: 'promenade' }, (0.8 + traitSum(npc, 'park') * 0.5) * wet * (hour < 20 ? 1 : 0.3) * (weekend ? 1.5 : 1)],
    [{ kind: 'leisure', place: 'pier' }, 0.5 * wet * (hour < 20 ? 1 : 0.2) * (weekend ? 1.6 : 1) * (teen ? 2 : 1)],
    [{ kind: 'leisure', place: 'square' }, 0.6 * wet * (teen ? 3 : 1)],
    [{ kind: 'eat', place: 'cafe' }, (0.8 + traitSum(npc, 'cafe')) * (hour < 17 ? 1 : 0.1) * (1 + n.hunger) * (rain ? 1.6 : 1) * (kid ? 0.2 : 1) * skint],
    [{ kind: 'pub', place: 'pub' }, kid || teen ? 0 : (0.4 + traitSum(npc, 'pub') + soc * 0.3) * (hour >= 17 ? 2.2 : hour >= 12 ? 0.6 : 0) * (friday || weekend ? 1.7 : 1) * (1 + n.stress * 0.6) * skint],
    [{ kind: 'shop', place: weighted(rng, SHOP.map((p) => [p, 1])) }, 0.7 * (hour < 19 ? 1 : 0.2)],
    [{ kind: 'leisure', place: 'library' }, (0.2 + (npc.traits.includes('bookish') ? 1.2 : 0)) * (hour > 9 && hour < 17 ? 1 : 0) * (old ? 1.5 : 1)],
    [{ kind: 'leisure', place: 'gym' }, npc.traits.includes('sporty') ? 1.2 : (old || kid ? 0 : 0.12)],
    [{ kind: 'stroll', place: npc.home }, (0.5 + (npc.dogOwner ? 2 : 0) + (npc.traits.includes('sporty') ? 0.8 : 0) + (npc.traits.includes('restless') ? 0.6 : 0)) * wet],
    [{ kind: 'leisure', place: 'marina' }, (old ? 0.5 : 0.15) * wet],
    [{ kind: 'away', place: '@bus' }, kid ? 0 : 0.6 * (hour > 8 && hour < 16 ? 1 : 0) * (old ? 1.3 : 1) * skint],
    [{ kind: 'browse', place: '@highstreet' }, (kid ? 0.2 : 1.5) * (hour > 9 && hour < 17.5 ? 1 : 0.15) * (weekend ? 1.4 : 1) * (rain ? 0.6 : 1)],
    [{ kind: 'home', place: npc.home }, 0.9 - soc * 0.4 + n.stress * 0.3 + (1 - n.energy) * 0.8],
  ];
  if (npc.friends?.length && !kid) items.push([{ kind: 'visit', place: '@friend' }, 0.35 + soc * 0.3]);
  // little ones don't wander off to the shops or the city on their own
  const ok = npc.age < 10 ? (a) => ['park', 'promenade', 'square', 'pier'].includes(a.place) && hour < 17.5 || a.kind === 'home' : () => true;
  const choices = items.filter(([a]) => ok(a) && isOpen(a.place, hour, sunday) && isOpen(a.place, hour + 0.75, sunday));
  // A closed home or a late slot for a child can leave no eligible outing.
  if (npc.development||npc.lifeStory?.focus) for (const item of choices) {
    const {kind,place}=item[0], s=npc.lifeStory;
    if(interests[currentPriority(npc)]?.places.includes(place))item[1]*=2.4;
    if((s?.careful??npc.development?.careful)>=60 && ['shop','eat','pub'].includes(kind))item[1]*=.6;
    if(s?.focus==='company'&&kind==='visit')item[1]*=2;
    if(s?.focus==='family'&&kind==='home')item[1]*=1.6;
    if(s?.focus==='health'&&['stroll','home'].includes(kind))item[1]*=1.5;
    if(s?.focus==='renewal'&&['square','library','park'].includes(place))item[1]*=1.6;
  }
  if (preferences) for (const item of choices) item[1] *= preferences[item[0].place] ?? 1;
  return weighted(rng, choices) ?? (CLOSED.has(npc.home)
    ? { kind: 'leisure', place: 'square' } : { kind: 'home', place: npc.home });
}

// Build today's plan. ctxInfo: { weekdayIdx, rain }
export function makePlan(rng, npc, opts) {
  const was = PLAN_DAY.wd; PLAN_DAY.wd = opts.weekdayIdx;
  try { return makePlanFor(rng, npc, opts); } finally { if (!opts.predict) PLAN_DAY.wd = opts.weekdayIdx; else PLAN_DAY.wd = was; }
}
function makePlanFor(rng, npc, { weekdayIdx, rain, preferences, trading }) {
  const job = JOBS[npc.jobKey], T = npc.life?.today || {}, chrono = npc.life?.chrono || 0;
  const weekend = weekdayIdx >= 5, friday = weekdayIdx === 4, sunday = weekdayIdx === 6;
  const blocks = [];
  const add = (s, e, kind, place, extra) => { if (e - s > 0.05) blocks.push({ s, e, kind, place, ...extra }); };
  const kid = npc.age < 13, teen = npc.age >= 13 && npc.age < 18, old = npc.age >= 66;
  if (T.patient) { add(0, 24, 'patient', 'hospital', { act: 'patient' }); return finalize(blocks); }
  let bed = kid ? 19.6 + (npc.age - 5) * 0.12 + rng.range(0, 0.5) : teen ? 22 + rng.range(0, 1) : old ? 21.8 + rng.range(0, 1) : 22.4 + rng.range(0, 1.4);
  if (!kid) bed += chrono * 0.7;
  if (weekend && !kid) bed = bed + rng.range(0, 1);
  bed = Math.min(23.9, bed);
  // free time between fixed commitments
  const fill = (s, e) => {
    let t = s;
    while (e - t > 0.4) {
      const a = chooseLeisure(rng, npc, t, { weekend, rain, friday, sunday, preferences });
      const len = Math.min(e - t, a.kind === 'away' ? rng.range(2.5, 4.5) : rng.range(1, 2.6));
      let place = a.place;
      let extra = null;
      if (place === '@friend') { const f = rng.pick(npc.friends); place = f?.home && f.home !== npc.home ? f.home : npc.home; if (place !== npc.home) extra = { act: 'popping round', with: f.id }; } // lives/hosting.js makes sure they're in
      add(t, t + len, place === npc.home && a.kind === 'visit' ? 'home' : a.kind, place, extra);
      t += len;
      if (e - t > 0.6 && rng.chance(0.45)) { const h = Math.min(e - t, rng.range(0.6, 1.5)); add(t, t + h, 'home', npc.home); t += h; }
    }
    if (e - t > 0.05) add(t, e, 'home', npc.home);
  };
  // fixed commitments (in priority order; later ones that overlap an earlier one are dropped) + free time between
  const fixed = [];
  const fix = (s, e, kind, place, extra) => { if (e - s < 0.1) return; if (fixed.some((f) => s < f.e - 0.01 && e > f.s + 0.01)) return; fixed.push({ s, e, kind, place, ...extra }); };
  const layout = (from, to) => {
    fixed.sort((a, b) => a.s - b.s); let t = from;
    for (const f of fixed) { if (f.e <= from || f.s >= to) continue; const s = Math.max(f.s, from); if (s > t + 0.05) fill(t, s); add(s, Math.min(f.e, to), f.kind, f.place, f.extra); t = Math.min(f.e, to); }
    if (to > t + 0.05) fill(t, to);
  };
  const extras = (from) => {
    if (T.visitHospital && T.visitHospital.s >= from) fix(T.visitHospital.s, T.visitHospital.e, 'visit', 'hospital', { extra: { act: 'visiting', who: T.visitHospital.who } });
    // A night worker waking at 15:00 can still make a 15:12 school bell.
    for (const p of T.pickup || []) if (p.s + 1.5 > from) fix(Math.max(from,p.s), p.s + 1.5, 'errand', 'school', { extra: { act: 'collect', child: p.child, tag: 'playground' } });
    if (T.hobby && T.hobby.s >= from) fix(T.hobby.s, T.hobby.e, T.hobby.kind, T.hobby.place, { extra: { act: T.hobby.act, tag: T.hobby.tag } });
    if (T.dinnerOut && 18.25 >= from) fix(18.4, T.dinnerOut.e || 20.9, T.dinnerOut.kind, T.dinnerOut.place, { extra: { act: 'dinner' } });
    if (T.dinnerHome && 17.9 >= from) fix(17.9, 19.1, 'home', npc.home, { extra: { act: 'dinner' } });
  };
  // home life (lives/homelife.js + hosting.js): fixed before the other extras so a do at home wins
  const homeFixed = (from) => {
    const H = T.hosting || T.hostingHH;
    if (H && H.s >= from) {
      if (T.hosting && H.prep > 0.05) fix(Math.max(from, H.s - H.prep), H.s, 'home', npc.home, { extra: { act: 'prep', meal: H.meal, text: H.prepText } });
      fix(H.s, H.e, 'home', npc.home, { extra: { act: 'hosting', meal: H.meal, guests: H.guests, host: H.host, text: H.text } });
    }
    const G = T.guestAt; if (G && G.s >= from) fix(G.s, G.e, 'visit', G.place, { extra: { act: 'guest', meal: G.meal, host: G.host, text: G.text, arrive: G.arrive } }); // s = when to set off (hosting.leaveEarly)
    if (T.dayTrip && T.dayTrip.s >= from) fix(T.dayTrip.s, T.dayTrip.e, 'away', '@bus', { extra: { act: 'day trip', where: T.dayTrip.where } });
    if (T.chores && T.chores.s >= from) fix(T.chores.s, T.chores.e, 'home', npc.home, { extra: { act: 'chores', chore: T.chores.kind } });
    if (T.lunchHome && T.lunchHome.s >= from) fix(T.lunchHome.s, T.lunchHome.e, 'home', npc.home, { extra: { act: 'lunch' } });
    if (T.errand && T.errand.s >= from) fix(T.errand.s, T.errand.e, 'errand', T.errand.place, { extra: { act: 'errand', text: T.errand.text } });
    if (T.bigShop && T.bigShop.s >= from) fix(T.bigShop.s, T.bigShop.e, 'shop', T.bigShop.place, { extra: { act: 'shopping', errand: true, text: 'doing the big shop' } });
  };
  const Hol = T.holiday;
  if (Hol?.mode === 'mid') { add(0, 24, 'away', '@bus', { act: 'holiday', where: Hol.where }); return finalize(blocks); }
  if (Hol?.mode === 'back') { add(0, Hol.e, 'away', '@bus', { act: 'holiday', where: Hol.where }); fix(Hol.e, Hol.e + 0.6, 'home', npc.home, { extra: { act: 'unpacking' } }); fix(bed - 0.45, bed, 'home', npc.home, { extra: { act: 'bedtime' } }); homeFixed(Hol.e); extras(Hol.e); layout(Hol.e, bed); add(bed, 24, 'sleep', npc.home); return finalize(blocks); }
  if (T.sick) { // poorly: a lie-in, the sofa, early night (a trip to A&E if it's bad)
    const wake = Math.min(11, (kid ? 7.6 : 8) + rng.range(0.5, 2));
    add(0, wake, 'sleep', npc.home, { act: 'sick' });
    if (T.aande) { add(wake, T.aande.s, 'home', npc.home, { act: 'sick' }); add(T.aande.s, T.aande.e, 'visit', 'hospital', { act: 'a&e' }); add(T.aande.e, Math.max(T.aande.e + 0.1, bed - 1), 'home', npc.home, { act: 'sick' }); }
    else add(wake, bed - 1, 'home', npc.home, { act: 'sick' });
    add(bed - 1, 24, 'sleep', npc.home, { act: 'sick' });
    return finalize(blocks);
  }
  const works = !trading?.shut?.includes(weekdayIdx) && job && job.shift && worksToday(job, weekdayIdx, npc) && !shutDay(job.place, weekdayIdx) && !npc.dayOff && !T.caring && !T.off && !Hol;
  const night = job?.shift?.[1] > 24, lastNight = night && worksToday(job, (weekdayIdx + 6) % 7, npc) && !shutDay(job.place, (weekdayIdx + 6) % 7) && !T.offLastNight;
  if (night && lastNight && !works && !T.sick && !Hol) { // finished a run of nights this morning: sleep it off, then the day is theirs
    const endM = job.shift[1] - 24; add(0, endM, 'work', job.place, job.patrol ? { patrol: true } : null);
    const up = Math.min(15, endM + 4.5 + rng.range(0, 1.5)); add(endM, up, 'sleep', npc.home, { act: 'after nights' });
    fix(up, up + 0.6, 'home', npc.home, { extra: { act: 'morning' } }); fix(bed - 0.45, bed, 'home', npc.home, { extra: { act: 'bedtime' } });
    homeFixed(up); extras(up); layout(up, bed); add(bed, 24, 'sleep', npc.home); return finalize(blocks);
  }
  if (works && night) {
    // night shift: finishing this morning, starting again tonight
    const endM = job.shift[1] - 24, start = job.shift[0];
    if (lastNight) { add(0, endM, 'work', job.place, job.patrol ? { patrol: true } : null); add(endM, endM + 0.4, 'shop', 'cornershop'); add(endM + 0.4, 15, 'sleep', npc.home, { act: 'after nights' }); }
    else { const up = 9 + rng.range(0, 1.2); add(0, up, 'sleep', npc.home); add(up, 13.5, 'home', npc.home, { act: 'morning' }); add(13.5, 15, 'sleep', npc.home, { act: 'nap' }); } // first night of a run: a nap before it
    homeFixed(15); extras(15); layout(15, start - 1.2);
    add(start - 1.2, start, 'home', npc.home);
    if (job.patrol) {
      add(start, start + 0.8, 'work', job.place, { tag: 'police', act: 'briefing' });
      add(start + 0.8, 24, 'work', job.place, { patrol: true });
    } else add(start, 24, 'work', job.place);
    return finalize(blocks);
  }
  if (works) {
    const start=trading ? trading.open[0]-(npc.jobKey==='baker'?1.5:.25) : 0;
    const st = Math.max(job.shift[0], T.shiftCut?.s ?? 0,start), en0 = Math.min(job.shift[1], T.shiftCut?.e ?? 99,trading?trading.open[1]+.25:99); // a half day (lives/daysoff.js)
    const school = job.place === 'school' && (kid || teen || npc.jobKey === 'pupil' || npc.jobKey === 'child');
    const en = school ? en0 : T.leaveAt && T.leaveAt > st + 1 ? Math.min(en0, T.leaveAt) : Math.min(23.5, en0 + (trading?0:T.late || 0));
    const wake = Math.max(4.2, st - rng.range(1.1, 1.6) + Math.min(0, chrono) * 0.4 - (school ? 0.15 : 0));
    add(0, wake, 'sleep', npc.home);
    const kind = school ? 'school' : job.rounds ? 'rounds' : 'work';
    const extra = { ...(job.patrol ? { patrol: true } : null), ...(job.tag ? { tag: job.tag } : null) };
    const work = [];
    if (school) { // the bell: playground, lessons, dinner break in the yard, lessons
      work.push([st, st + 0.37, { tag: 'playground' }], [st + 0.37, 12, { tag: 'desk' }], [12, 12.75, { tag: 'playground', act: 'lunch' }], [12.75, en, { tag: 'desk' }]);
    } else if (npc.jobKey === 'teacher' && st < 12 && en > 12.75) {
      work.push([st,12,extra], [12,12.75,{tag:'supervise',act:'yard duty'}], [12.75,en,extra]);
    } else if (job.patrol && en - st > 2) {
      work.push([st, st + 1, { tag: 'police', act: 'briefing' }], [st + 1, en, extra]);
    } else if (en - st > 6 && LUNCH_OUT.has(job.place) && rng.chance(0.55 + traitSum(npc, 'soc') * 0.2)) {
      const ls = Math.max(st + 2.5, Math.min(en - 2, 12.25 + rng.range(-0.4, 0.6)));
      const lp = rng.chance(0.2) ? 'park' : rng.chance(0.25) ? '@highstreet' : weighted(rng, EAT.filter((p) => isOpen(p, ls)).map((p) => [p, p === 'pub' ? 0.3 : p === 'market' ? 0.5 : 1.2])) ?? 'park';
      work.push([st, ls, extra], [ls, ls + 0.7, { lunch: lp }], [ls + 0.7, en, { ...extra, late: en > en0 ? +(en - en0).toFixed(2) : undefined }]);
    } else work.push([st, en, { ...extra, late: en > en0 ? +(en - en0).toFixed(2) : undefined }]);
    for (const [s, e, x] of work) { if (x.lunch) fix(s, e, x.lunch === '@highstreet' ? 'browse' : 'eat', x.lunch, { extra: { act: 'lunch' } }); else fix(s, e, kind, job.place, { extra: x }); }
    fix(wake, st, 'home', npc.home, { extra: { act: 'morning' } });
    homeFixed(wake); // a do at home (or round at someone's) beats the after-work pint
    // after school: the little ones are collected (LIVES puts the collector's block in), older ones go off
    if (school) {
      if (T.collected || T.waitingPickup) fix(en, 18, 'school', 'school', { extra: { tag: 'playground', act: 'waiting' } });
      else if (T.pickup?.length) fix(en, en + 1.5, 'errand', 'school', { extra: {tag:'playground',act:'collect',child:T.pickup[0].child} });
      else if (!T.guestAt && !T.hosting && !T.hostingHH) {
        const lead=npc.development?.lead;
        const interest=lead&&rng.chance(.55)&&({
          reading:[npc.age>=10&&isOpen('library',en,sunday)?'library':'home','reading'],
          sport:!rain&&npc.age>=7&&['park','playing football'],
          art:[rain?'home':'promenade','sketching'],
          care:['home','baking']
        })[lead];
        const after=interest?interest[0]:kid?rng.pick(['park','park','home','square','promenade']):rng.pick(['square','pier','park','home','cornershop','promenade']);
        const end=Math.min(after==='library'?17:24,en+rng.range(1,2.2));
        fix(en,end,after==='home'?'home':after==='cornershop'?'shop':'leisure',after==='home'?npc.home:after,
          interest?{extra:{act:interest[1]}}:{});
      }
    } else if (en >= 17.25 && en <= 21 && !T.dinnerOut && !T.dinnerHome && T.guestAt?.meal !== 'dinner') fix(en + 0.05, en + 0.95, 'home', npc.home, { extra: { act: 'dinner' } }); // home time: tea
    else if (en >= 16 && en <= 19.5 && !T.dinnerHome && !T.dinnerOut) {
      const pubP = (traitSum(npc, 'pub') + 0.25 + (friday ? 0.35 : 0) + npc.needs.stress * 0.3 + (npc.life ? (npc.life.extro - 0.5) * 0.4 : 0)) * (npc.needs.money < 0.15 ? 0.3 : 1);
      if (rng() < pubP) { const l = rng.range(1.5, 3.5); fix(en, en + l, 'pub', 'pub', { extra: { act: 'after work' } }); }
      else if (rng.chance(0.35)) { const sp = SHOP.filter((p) => isOpen(p, en + 0.3)); if (sp.length) fix(en, en + 0.6, 'shop', rng.pick(sp)); }
    }
    bed = Math.max(bed, en + 0.5);
    if (bed - 0.45 > en) fix(Math.min(23.5, bed) - 0.45, Math.min(23.5, bed), 'home', npc.home, { extra: { act: 'bedtime' } });
    extras(wake);
    layout(wake, Math.min(23.95, bed));
    add(Math.min(23.95, bed), 24, 'sleep', npc.home);
    return finalize(blocks);
  }
  // not working today
  const wake = Math.min(11.5, (kid ? 7.4 : old ? rng.range(6.5, 8) : rng.range(7.2, 9)) + (weekend ? rng.range(0.3, 1.6) : 0) + (kid ? 0 : chrono * 0.8) + (T.lieIn || 0));
  add(0, wake, 'sleep', npc.home);
  const breakfast = Math.min(bed, wake + rng.range(0.6, 1.4));
  fix(wake, breakfast, 'home', npc.home, { extra: { act: T.caring ? 'caring' : 'morning' } });
  if (T.caring) {
    // The NPC system rebuilds today's plan after sleep or a large jump in time.
    const care=T.youngCare,home=care?.home||npc.home;
    const stay=(s,e)=>fix(s,e,home===npc.home?'home':'visit',home,{extra:{act:care?'childcare':'caring',who:T.caring}});
    if(care?.walk && !rain){
      stay(breakfast,14);
      fix(14,15.5,'stroll','park',{extra:{act:'pram'}});
      stay(15.5,bed);
    }else stay(breakfast,bed);
    layout(wake,bed);add(bed,24,'sleep',npc.home);return finalize(blocks);
  }
  if (Hol?.mode === 'leave') { fix(breakfast, Hol.s, 'home', npc.home, { extra: { act: 'packing' } }); add(Hol.s, 24, 'away', '@bus', { act: 'holiday', where: Hol.where }); layout(wake, Hol.s); return finalize(blocks); }
  fix(bed - 0.45, bed, 'home', npc.home, { extra: { act: 'bedtime' } });
  homeFixed(breakfast);
  if (old && rng.chance(0.4)) { const sp = SHOP.filter((p) => isOpen(p, breakfast + 0.3, sunday)); if (sp.length) fix(breakfast, breakfast + 1, 'shop', rng.pick(sp)); }
  extras(breakfast);
  layout(wake, bed);
  add(bed, 24, 'sleep', npc.home);
  return finalize(blocks);
}

function finalize(blocks) {
  blocks.sort((a, b) => a.s - b.s);
  // make contiguous: clip overlaps, fill gaps with the previous kind
  const out = [];
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (prev && b.s < prev.e) b.s = prev.e;
    if (b.e - b.s < 0.05) continue;
    if (prev && b.s > prev.e + 0.01) prev.e = b.s;
    for (const k of Object.keys(b)) if (b[k] === undefined) delete b[k];
    out.push(b);
  }
  if (out.length) { out[0].s = 0; out[out.length - 1].e = 24; }
  return out;
}

export function blockAt(plan, hour) {
  if (!plan || !plan.length) return null;
  // Leave a same-day timestamp intact. Adding 24 and taking the remainder
  // can round a new block's exact start back into the previous activity.
  const h = hour>=0 && hour<24 ? hour : ((hour % 24) + 24) % 24;
  for (const b of plan) if (h >= b.s && h < b.e) return b;
  return plan[plan.length - 1];
}

export function fmtHour(h) { const m = Math.round(((h % 24) + 24) % 24 * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

export function describeBlock(b, placeName) {
  if (!b) return 'pottering about';
  const where = placeName(b.place);
  if (b.act?.startsWith('errand/')) return 'doing some shopping at '+where;
  if (b.act?.startsWith('return/promise_')) return 'getting back to '+where;
  if (b.act === 'town:outing') return `meeting up at ${where}`;
  if (b.act === 'town:circle') return b.tag === 'foyer' ? 'heading to the Village Hall before a gathering' : 'meeting in the Village Hall side room';
  if (b.act === 'town:strike') return `joining a strike at ${where}`;
  if (b.act === 'town:vote') return `voting at ${where}`;
  if (b.act === 'town:hustings') return `at the hustings at ${where}`;
  if (b.act === 'town:result') return `waiting for the election result at ${where}`;
  if (b.act?.startsWith('town:meeting:')) return `at a community meeting at ${where}`;
  if (b.act?.startsWith('town:')) return `at a community event at ${where}`;
  if (b.act === 'return library book') return 'taking a book back to the library';
  if (b.text && (b.kind === 'home' || b.kind === 'visit' || b.kind === 'errand' || b.kind === 'shop')) return b.text;
  switch (b.kind) {
    case 'sleep': return b.act === 'sick' ? 'in bed, poorly' : b.act === 'after nights' ? 'asleep at home after a night shift' : b.act === 'nap' ? 'having a nap before a night shift' : 'asleep at home';
    case 'home': return b.act === 'sick' ? 'off sick at home' : b.act === 'caring' ? 'at home looking after someone' : b.act === 'dinner' ? 'having dinner at home' : b.act === 'chores' ? (b.chore === 'big clean' ? 'giving the house a big clean' : 'doing the housework') : b.act === 'lunch' ? 'having lunch at home' : b.act === 'packing' ? 'packing for a holiday' : b.act === 'unpacking' ? 'back from holiday, unpacking' : 'at home';
    case 'work': return b.patrol ? 'on patrol' : b.place === '@depot' ? 'driving the 7' : `working at ${where}`;
    case 'school': return b.tag === 'playground' ? 'in the school playground' : 'at school';
    case 'eat': return `getting something to eat at ${where}`;
    case 'shop': return `nipping to ${where}`;
    case 'errand': return b.act === 'collect' ? 'collecting a child from school' : `on an errand to ${where}`;
    case 'pub': return b.act === 'quiz' ? 'at the pub quiz' : b.act === 'dinner' ? 'having dinner at the pub' : 'at the pub';
    case 'stroll': return b.circuit ? b.act === 'walking the dog' ? 'walking the dog' : 'out for a morning walk' : 'out for a walk';
    case 'browse': return 'mooching along the High Street shops';
    case 'patrol': return 'on patrol';
    case 'rounds': return 'doing the rounds';
    case 'visit': return b.place === 'hospital' ? (b.act === 'a&e' ? 'waiting in A&E at St Agnes' : 'visiting someone at St Agnes') : b.act === 'dinner' ? 'at a friend\'s for dinner' : 'visiting a friend';
    case 'leisure': return b.act ? `${b.act} at ${where}` : `spending some time at ${where}`;
    case 'away': return b.act === 'holiday' ? `away on holiday (${b.where || 'somewhere sunny'})` : b.act === 'day trip' ? `on a day trip to ${b.where || 'the city'}` : 'off into the city on the bus';
    case 'church': return b.act === 'choir' ? "at choir practice at St Brendan's" : "at church at St Brendan's";
    case 'patient': return 'in St Agnes Hospital';
    default: return `at ${where}`;
  }
}

// Replace (part of) the plan with a new activity from h0 to h1.
export function patchPlan(plan, h0, h1, kind, place, extra) {
  const out = [];
  for (const b of plan) {
    if (b.e <= h0 || b.s >= h1) { out.push(b); continue; }
    if (b.s < h0) out.push({ ...b, e: h0 });
    if (b.e > h1) out.push({ ...b, s: h1 });
  }
  out.push({ s: h0, e: h1, kind, place, nudged: true, ...(extra || {}) });
  return finalize(out);
}
