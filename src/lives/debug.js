// ctx.debug.lives: inspect people and places, fast-forward days, force illnesses, read the event log.
import { JOBS } from '../npc/jobs.js';
import { SERVICES } from './data.js';
import { healthLine } from './people.js';

export function attachDebug(S) {
  const ctx = S.ctx;
  const get = (q) => { if (!q) return null; if (typeof q === 'object') return q; const s = String(q).toLowerCase(); return S.byId.get(q) || S.list.find((n) => n.name.toLowerCase() === s || n.first.toLowerCase() === s) || null; };
  const brief = (n) => n && { id: n.id, name: n.name, age: n.age, job: n.jobKey, home: n.home };
  const D = {
    S,
    get log() { return S.logArr; },
    tail: (n = 30, kind) => S.logArr.filter((e) => !kind || e.kind === kind || (Array.isArray(kind) && kind.includes(e.kind))).slice(-n).map((e) => `d${e.day} ${e.t} [${e.kind}] ${e.text}`),
    count: () => { const c = {}; for (const e of S.logArr) c[e.kind] = (c[e.kind] || 0) + 1; return c; },
    jobs: () => {
      const by = {}; for (const n of S.list) by[n.jobKey] = (by[n.jobKey] || 0) + 1;
      const hh = { total: S.homes.size, sizes: {} }; for (const ms of S.homes.values()) { const k = `${ms.filter((m) => m.age >= 18).length}a${ms.filter((m) => m.age < 18).length}k`; hh.sizes[k] = (hh.sizes[k] || 0) + 1; }
      const working = S.list.filter((n) => n.age >= 18 && n.age < 66); const wa = { total: working.length, employed: working.filter((n) => JOBS[n.jobKey]?.shift && n.jobKey !== 'student').length, student: working.filter((n) => n.jobKey === 'student').length, jobless: working.filter((n) => n.jobKey === 'jobless').length, carer: working.filter((n) => JOBS[n.jobKey]?.carer).length, other: working.filter((n) => !JOBS[n.jobKey]?.shift && !['jobless', 'student'].includes(n.jobKey) && !JOBS[n.jobKey]?.carer).map((n) => n.jobKey) };
      const grand = S.list.filter((n) => n.kin?.grandchildren?.length && n.home !== S.byId.get(n.kin.grandchildren[0])?.home).length;
      return { n: S.list.length, by, households: hh, workingAge: wa, grandparentsNearby: grand, kids: S.list.filter((n) => n.age < 17).length, retired: by.retired || 0 };
    },
    person: (q) => {
      const n = get(q); if (!n) return null; const L = n.life;
      return { ...brief(n), title: L.career?.title, social: L.social, outlook: L.outlook, chrono: +L.chrono.toFixed(2), hobbies: L.hobbies, health: healthLine(n), score: +L.health.toFixed(2), ill: L.ill && { kind: L.ill.kind, day: L.ill.day, mult: +L.ill.mult.toFixed(2) }, happy: +L.happy.toFixed(2), dayMood: L.dayMood, hunger: +n.needs.hunger.toFixed(2), money: +n.needs.money.toFixed(2), today: L.today, status: L.status?.activity, kin: S.kin(n).map((k) => `${k.rel}:${k.first}(${k.age})@${k.home === n.home ? 'same' : k.home}`), plan: n.plan?.map((b) => `${S.rhythm.fmt(b.s)}-${S.rhythm.fmt(b.e)} ${b.kind}@${b.place}${b.act ? `/${b.act}` : ''}${b.tag ? `#${b.tag}` : ''}`) };
    },
    acts: (q) => { const n = get(q); return n?.life.acts.map((a) => `${S.rhythm.fmt(a.s)}-${S.rhythm.fmt(a.e)} ${a.act}`); },
    timeline: (q) => get(q)?.life.timeline.map(([t, a]) => `${t} ${a}`),
    // examples for the report: a nurse with children, a school child, a retiree
    pick: (kind) => {
      const L = S.list;
      if (kind === 'nurseParent') return brief(L.find((n) => ['nurse', 'nurseNight', 'hca', 'doctor', 'registrar'].includes(n.jobKey) && n.kin?.children?.some((c) => S.byId.get(c)?.age < 12)) || L.find((n) => n.jobKey === 'nurse'));
      if (kind === 'child') return brief(L.find((n) => n.jobKey === 'child' && n.age <= 8 && n.kin?.parents?.length) || L.find((n) => n.jobKey === 'child'));
      if (kind === 'retiree') return brief(L.find((n) => n.jobKey === 'retired' && n.kin?.grandchildren?.length) || L.find((n) => n.jobKey === 'retired'));
      return brief(L.find((n) => n.jobKey === kind));
    },
    services: () => Object.fromEntries(Object.keys(SERVICES).map((p) => { const v = S.services.service(p); return [p, v && `${v.open ? 'open' : 'SHUT'} ${v.staffed}/${v.needed} q${v.quality} wait${v.waitMinutes}${v.reason ? ` (${v.reason})` : ''}`]; })),
    service: (p) => S.services.service(p),
    staff: (p) => S.services.staff(p).map((n) => n.name),
    employees: (p) => (S.services.staffBy.get(p) || []).map((n) => `${n.name} ${n.jobKey} rota${n.rotaOff} ${S.worksToday(n) ? 'works today' : 'off today'}${n.life.today.off ? ' (absent)' : ''}`),
    summary: () => {
      const act = {}; for (const n of S.list) { const a = (n.life.status?.activity || '?').replace(/ at .*| with .*|\(.*/, ''); act[a] = (act[a] || 0) + 1; }
      return { day: S.day(), wd: ctx.time.weekday, t: S.clock(), ill: S.list.filter((n) => n.life.ill).length, sickToday: S.list.filter((n) => n.life.today.sick).length, caring: S.list.filter((n) => n.life.today.caring).length, inHospital: S.hospital.patients.size, avgHappy: +(S.list.reduce((s, n) => s + n.life.happy, 0) / S.list.length).toFixed(2), avgHunger: +(S.list.reduce((s, n) => s + n.needs.hunger, 0) / S.list.length).toFixed(2), stats: { health: S.health.stats, care: S.care.stats, food: S.food.stats, rhythm: S.rhythm.stats, services: S.services.stats, hospital: { ...S.hospital.stats, waits: undefined, avgWait: S.hospital.stats.waits.length ? Math.round(S.hospital.stats.waits.reduce((a, b) => a + b, 0) / S.hospital.stats.waits.length) : null } }, activities: act };
    },
    perf: () => ({ ...S.perf, n: S.list.length }),
    bus: () => { const T = ctx.life?.traffic; return { drivers: S.services.roster('bus').map((n) => n.name), main: T?.bus ? { notInService: !!T.bus.notInService, x: Math.round(T.bus.x), z: Math.round(T.bus.z) } : null, extra: S.services.busX ? { active: S.services.busX.active, x: Math.round(S.services.busX.x), z: Math.round(S.services.busX.z) } : null, count: S.services.busCount(), service: S.services.service('bus') }; },
    // make someone ill now (sev 0..1); with `sick:true` today's plan becomes a sick day
    infect: (q, kind = 'cold') => { const n = get(q); if (!n) return null; n.life.ill = null; n.life.immune = {}; S.health.infect(n, kind); n.life.ill.t0 = S.now() - 3600 * 12; return n.life.ill; },
    makeSick: (q, sev = 0.7) => { const n = get(q); if (!n) return null; n.life.ill = null; n.life.immune = {}; S.health.infect(n, 'flu'); Object.assign(n.life.ill, { t0: S.now() - n.life.ill.dur * 86400 * 0.3, peak: sev }); n.life.health = Math.min(n.life.health, 0.9 - sev); return { name: n.name, health: +n.life.health.toFixed(2) }; },
    seed: (kind) => S.health.seed(kind),
    pantry: (q) => { const n = get(q); const hh = n ? n.home : q; return { hh, pantry: S.econ()?.pantry?.(hh), list: S.econ()?.shoppingList?.(hh) }; },
    // Fast-forward game time without rendering: the clock jumps in steps, plans and events fire, ECON keeps
    // its own clock, people do not walk (they are wherever their plan says). Resyncs the town at the end.
    ff: (hours = 24, step = 120) => {
      const T = ctx.time, end = T.worldSeconds + hours * 3600; const t0 = performance.now(); S.ff = true; let steps = 0;
      try {
        while (T.worldSeconds < end) {
          const ph = Math.floor(T.hour), pd = T.day; T.worldSeconds = Math.min(end, T.worldSeconds + step); steps++;
          if (T.day !== pd) ctx.bus.emit('time:day', { day: T.day });
          if (Math.floor(T.hour) !== ph) ctx.bus.emit('time:hour', { hour: Math.floor(T.hour), day: T.day });
          S.advance(step, true);
          ctx.generations?.update?.();
          try { ctx.econ?.update?.(); } catch {}
        }
      } finally { S.ff = false; }
      try { ctx.npcs?.resync?.(); } catch {}
      return { day: S.day(), t: S.clock(), steps, ms: Math.round(performance.now() - t0) };
    },
  };
  ctx.debug.lives = D;
}
