// Today's extras, rolled at midnight before plans are made: deadlines and busy days, hobby sessions,
// family dinners, a meal at the pub or a friend's (the friend hosts: hosting.invite), hospital visits. Plus the two daytime
// surprises that ripple: "something's come up" at work (13:00) and a short-staffed ward keeping its
// nurses late (17:00).
import { HOBBIES } from './data.js';
import { JOBS, worksToday } from '../npc/jobs.js';

export function dayRolls(S, first) {
  const wd = S.wd(), day = S.day();
  const evening = (n) => { const j = JOBS[n.jobKey]; if (!j?.shift || n.life.today.off || !worksToday(j, wd, n)) return true; return j.shift[1] <= 17.75 && j.shift[1] <= 24; };
  for (const n of S.list) {
    const L = n.life, T = L.today, r = S.rngFor(n, 5), job = JOBS[n.jobKey];
    if (T.patient || T.sick) continue;
    // deadlines: a cycle per person, plus the odd busy day
    if (job?.deadlines && worksToday(job, wd, n)) {
      if (L.nextDeadline == null) L.nextDeadline = day + 2 + Math.floor(r() * 7);
      if (day >= L.nextDeadline) { T.late = 1 + Math.round(r() * 6) / 4; L.nextDeadline = day + 5 + Math.floor(r() * 5); T.deadline = true; }
      else if (r() < 0.05) T.late = 0.75 + Math.round(r() * 3) / 4;
    }
    // hobby session today?
    for (const k of L.hobbies) { const h = HOBBIES[k]; if (!h || h.home || !h.days.includes(wd)) continue; if (r() < 0.75) { T.hobby = { kind: h.kind, place: h.place, act: h.act, tag: h.tag, s: h.s + (r() - 0.5) * 0.3, e: 0 }; T.hobby.e = T.hobby.s + h.len; break; } }
  }
  // households: family dinners, nights out (couples together), hospital visits
  for (const [, ms] of S.homes) {
    const kids = ms.filter((m) => m.age < 16), adults = ms.filter((m) => m.age >= 18);
    const r = S.rngFor(ms[0], 6);
    if (kids.length && adults.some(evening)) { for (const m of ms) if (!m.life.today.sick && !m.life.today.patient && evening(m)) m.life.today.dinnerHome = true; continue; }
    if (!adults.length) continue;
    const lead = adults[0], L = lead.life; const skint = (lead.needs?.money ?? 0.5) < 0.15;
    const p = skint ? 0 : 0.06 + L.extro * 0.16 + (wd === 4 || wd === 5 ? 0.12 : 0);
    if (!evening(lead) || lead.life.today.sick || r() > p) continue;
    const friend = lead.friends?.find((f) => f.life && f.home && f.home !== lead.home);
    const party = adults.filter((m) => evening(m) && !m.life.today.sick && (m === lead || m.kin?.partner === lead.id));
    // dinner at a friend's: the friend has them round (lives/hosting.js), so the friend is in and expecting them
    const Hs = S.home?.hosting;
    if (friend && Hs && r() < 0.4 && !Hs.busy(friend, 17.5, 20.9) && !party.some((m) => Hs.busy(m, 18.3, 20.9)) && Hs.invite(friend, party, 'dinner', 18.6, 20.9)) continue;
    const out = { kind: 'pub', place: 'pub', e: 20.9 };
    for (const m of party) m.life.today.dinnerOut = out;
    S.log('plans', `${lead.name}${lead.kin?.partner ? ' and partner' : ''}: dinner at The Stopped Clock tonight`, { npc: lead.id });
  }
  for (const n of S.list) {
    const L = n.life, T = L.today; if (T.patient || T.sick) continue;
    const inHosp = S.kin(n).filter((k) => ['partner', 'parent', 'child'].includes(k.rel) && S.byId.get(k.id)?.life.hospital);
    if (L.visitTomorrow?.length || inHosp.length) {
      const who = L.visitTomorrow?.[0] || inHosp[0]?.id; L.visitTomorrow = null;
      const free = !S.worksToday(n) || T.off; const s = free ? 14.4 : Math.max(18.4, (JOBS[n.jobKey]?.shift?.[1] || 17) + 0.6);
      if (s < 21 && n.age >= 13) T.visitHospital = { s, e: s + 1, who };
    }
  }
  void first;
}

// 13:00: something comes up at work for a few people. If one of them was doing the school run, they're held up.
export function midday(S) {
  const h = S.hour();
  for (const n of S.list) {
    const job = JOBS[n.jobKey], T = n.life.today; if (!job?.deadlines || T.off || !S.worksToday(n) || T.late) continue;
    const b = S.blockNow(n); if (b?.kind !== 'work') continue;
    if (S.rngFor(n, 13)() > 0.06) continue;
    const add = 1 + Math.round(S.rng() * 4) / 4; const end = job.shift[1] + add;
    T.late = add; T.surprise = true;
    const from = T.leaveAt || job.shift[1];
    if (T.leaveAt) { T.leaveAt = null; S.log('heldUp', `${n.name} can't get away from ${S.placeName(job.place)} for the school run: something's come up`, { npc: n.id }); }
    S.replan(n, Math.max(h + 0.05, from - 0.01), end, 'work', job.place, { late: add, tag: job.tag });
    S.log('late', `${n.name} has to stay late at ${S.placeName(job.place)} (${add}h): something's come up`, { npc: n.id, late: add });
    n.needs.stress = Math.min(1, (n.needs.stress || 0) + 0.15);
  }
}

// 17:00: if the ward is short, the day nurses on shift are asked to stay on.
export function overtime(S) {
  const sv = S.services.service('hospital'); if (!sv || sv.staffed >= sv.needed) return;
  for (const n of S.services.roster('hospital')) {
    const job = JOBS[n.jobKey]; if (!job || job.shift[1] > 24 || n.life.today.late) continue;
    if (S.rng() > 0.6) continue;
    const add = 1 + (S.rng() < 0.4 ? 0.5 : 0); n.life.today.late = add;
    S.replan(n, job.shift[1] - 0.01, job.shift[1] + add, 'work', job.place, { late: add });
    n.needs.stress = Math.min(1, (n.needs.stress || 0) + 0.2); n.life.happy = Math.max(0, n.life.happy - 0.05);
    S.log('overtime', `${n.name} stayed on at St Agnes (${add}h): the ward is short (${sv.staffed}/${sv.needed})`, { npc: n.id });
    if (S.rng() < 0.4) S.remember(n, `Stayed on at St Agnes again; we're so short-staffed`, { priority: 'low', kind: 'work', valence: -0.4 });
  }
}
