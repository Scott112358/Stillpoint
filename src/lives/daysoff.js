// Who works when, any day: weekly rest days for 'all'-days jobs (a full day for staff, a half day for the owners of
// Patel's and The Stopped Clock), holidays booked ahead, and a side-effect-free look at someone's plan on another day.
// Read by homelife.js (today) and exposed as ctx.lives.offOn / planFor / blockAtDay (index.js) for PHONES and staffing.
import { JOBS, worksToday } from '../npc/jobs.js';
import { makePlan, blockAt, shutDay } from '../npc/schedule.js';

// owners keep their place open: a half day instead of a full one ({s: start later} or {e: finish early})
const HALF = { shopkeeper: { e: 13 }, landlord: { s: 17 } };

// weekday (0 Mon … 6 Sun) of someone's weekly rest day, for jobs that are on 'all' days; colleagues at the same place
// get different days, Monday to Thursday (the quiet end of the week)
export function restWd(S, n) {
  const L = n.life, job = JOBS[n.jobKey]; if (!job?.shift || job.days !== 'all') return null;
  if (L.restFor === n.jobKey) return L.restWd;
  const mates = S.list.filter((m) => m.jobKey && JOBS[m.jobKey]?.place === job.place && JOBS[m.jobKey]?.days === 'all').map((m) => m.id).sort();
  L.restFor = n.jobKey; L.restWd = (S.hash(job.place || n.jobKey) + Math.max(0, mates.indexOf(n.id))) % 4;
  return L.restWd;
}
// Does `n` work on `day` (absolute game day, as ctx.time.day)? → {works, off, shift:[s,e]|null, where?}
//   off: null (a normal working day) | 'half' (works, shorter shift) | 'rota' | 'weekend' | 'rest' (weekly rest day)
//        | 'holiday' | 'sick' | 'caring' | 'patient' | 'noJob' (retired, carers, kids out of term…)
export function offOn(S, n, day) {
  const L = n.life, job = JOBS[n.jobKey], wd = (day - 1) % 7, today = day === S.day(), T = today ? L?.today || {} : {};
  const Hd = L?.holiday; if (Hd && day >= Hd.from && day <= Hd.to) return { works: false, off: 'holiday', shift: null, where: Hd.where };
  if (today && (T.patient || L?.hospital)) return { works: false, off: 'patient', shift: null };
  if (today && T.sick) return { works: false, off: 'sick', shift: null };
  if (today && T.strike) return { works:false, off:'strike', shift:null };
  if (today && T.caring) return { works: false, off: 'caring', shift: null };
  if (!job?.shift) return { works: false, off: 'noJob', shift: null };
  if (!worksToday(job, wd, n) || shutDay(job.place, wd)) return { works: false, off: job.days === 'wk' && wd >= 5 ? 'weekend' : 'rota', shift: null };
  const rw = restWd(S, n);
  if (rw != null && rw === wd) {
    const h = HALF[n.jobKey]; if (!h) return { works: false, off: 'rest', shift: null };
    return { works: true, off: 'half', shift: [Math.max(job.shift[0], h.s ?? 0), Math.min(job.shift[1], h.e ?? 99)] };
  }
  return { works: true, off: null, shift: [job.shift[0], job.shift[1] + (today ? T.late || 0 : 0)] };
}
// at midnight, after today is reset: a rest day is a day off (T.off keeps staffing, care and services consistent)
export function applyRest(S, n) {
  const o = offOn(S, n, S.day()), T = n.life.today;
  if (o.off === 'rest') { T.off = true; T.restDay = true; }
  if (o.off === 'half') T.shiftCut = { s: o.shift[0], e: o.shift[1] };
}
// Someone's plan on another day, without touching them. Today: the live plan. Later days: the plan the schedule would
// make from what is already known (job and rota, rest days, holidays); free time is a guess, commitments are not.
export function planFor(S, n, day) {
  if (!n?.life || day < S.day()) return null;
  const d = Math.floor(day), wd = (d - 1) % 7;
  if (d === S.day()) return { day: d, weekday: wd, predicted: false, ...offOn(S, n, d), plan: (n.plan || []).map(copy) };
  const o = offOn(S, n, d), Hd = n.life.holiday, T = {};
  if (o.off === 'holiday') T.holiday = { mode: d === Hd.from ? 'leave' : d === Hd.to ? 'back' : 'mid', where: Hd.where, s: Hd.s, e: Hd.e };
  if (o.off === 'rest') { T.off = true; T.restDay = true; }
  if (o.off === 'half') T.shiftCut = { s: o.shift[0], e: o.shift[1] };
  if (o.off === 'rota' || o.off === 'weekend' || o.off === 'rest') T.dayOff = true;
  const shim = Object.assign(Object.create(n), { dayOff: !!T.off, life: Object.assign(Object.create(n.life), { today: T }) });
  let plan = [];
  try { plan = makePlan(S.ctx.rng.fork((S.hash(n.id) % 50000) * 11 + d * 7907), shim, { weekdayIdx: wd, rain: false, predict: true, preferences: S.ctx.town?.society?.culture?.preferences(n.id) }); } catch (e) { console.warn('[lives] planFor', e); }
  return { day: d, weekday: wd, predicted: true, ...o, plan: plan.map(copy) };
}
// The block someone will be in at `hour` on `day`, with a plain `state`: work | school | sleep | away | hosting | guest | home | out
export function blockAtDay(S, n, day, hour) {
  const p = planFor(S, n, day); if (!p) return null;
  const b = blockAt(p.plan, hour); if (!b) return { state: p.works ? 'work' : 'home', off: p.off, predicted: p.predicted };
  const state = b.kind === 'work' || b.kind === 'rounds' || b.kind === 'patrol' ? 'work' : b.kind === 'school' ? 'school' : b.kind === 'sleep' ? 'sleep' : b.kind === 'away' || b.kind === 'patient' ? 'away'
    : b.kind === 'home' ? (b.act === 'hosting' || b.act === 'prep' ? 'hosting' : 'home') : b.kind === 'visit' && b.act === 'guest' ? 'guest' : 'out';
  return { ...copy(b), state, off: p.off, predicted: p.predicted };
}
function copy(b) { const o = { s: +b.s.toFixed(2), e: +b.e.toFixed(2), kind: b.kind, place: b.place }; for (const k of ['act', 'tag', 'text', 'meal', 'host', 'where', 'with']) if (b[k] != null) o[k] = b[k]; if (b.guests) o.guests = [...b.guests]; return o; }
