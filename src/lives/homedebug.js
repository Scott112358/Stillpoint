// ctx.debug.lives home-life hooks: homes() (does everyone have a home of their own?), homeLife() (daily counts),
// diary(q) (someone's day, indoors and out), hosting() (today's guests), guestsOnTheWay() (guests walking to a
// host's door right now, with distances), household(q).
import { describeBlock, fmtHour } from '../npc/schedule.js';

export function attachHomeDebug(S) {
  const D = S.ctx.debug.lives; if (!D) return;
  const get = (q) => { if (!q) return null; if (typeof q === 'object') return q; const s = String(q).toLowerCase(); return S.byId.get(q) || S.list.find((n) => n.name.toLowerCase() === s || n.first.toLowerCase() === s) || null; };
  const KIN = ['children', 'parents', 'grandparents', 'grandchildren', 'siblings', 'flatmates'];
  D.homes = () => {
    const Lay = S.ctx.layout, terr = Lay.RESIDENCES || [], flats = Lay.FLATS || [];
    const by = new Map(); for (const n of S.list) { if (!by.has(n.home)) by.set(n.home, []); by.get(n.home).push(n); }
    const perHome = {}, sharing = [];
    for (const [hh, ms] of by) {
      perHome[ms.length] = (perHome[ms.length] || 0) + 1;
      const seen = new Set(); let groups = 0; // unrelated households under one roof = more than one kin group
      for (const m of ms) { if (seen.has(m)) continue; groups++; const st = [m]; while (st.length) { const x = st.pop(); if (seen.has(x)) continue; seen.add(x); const k = x.kin || {}; for (const id of [k.partner, ...KIN.flatMap((key) => k[key] || [])]) { const o = id && S.byId.get(id); if (o && ms.includes(o)) st.push(o); } } }
      if (groups > 1) sharing.push({ home: hh, people: ms.map((m) => `${m.name} (${m.age})`) });
    }
    const homeless = S.list.filter((n) => !n.home || !Lay.place(n.home) || n.home === 'home' || n.home === 'nell_home');
    let dangling = 0; for (const n of S.list) { const k = n.kin || {}; for (const id of [k.partner, ...KIN.flatMap((key) => k[key] || [])]) if (id && !S.byId.get(id)) dangling++; }
    const used = [...by.keys()];
    return { residences: terr.length, flats: flats.length, homes: terr.length + flats.length, households: by.size, people: S.list.length,
      terracesUsed: used.filter((h) => h.startsWith('res_')).length, flatsUsed: used.filter((h) => h.startsWith('flat_')).length, freeHomes: terr.length + flats.length - by.size,
      perHome, sharing: sharing.length, sharingList: sharing, homeless: homeless.length, homelessList: homeless.map((n) => n.name), danglingKin: dangling };
  };
  D.homeLife = () => ({ today: { ...S.home.day }, days: S.home.days.slice(), hosting: S.home.hosting.stats });
  // the day as planned: outside blocks described, home blocks broken into what they're doing indoors
  D.diary = (q) => {
    const n = get(q); if (!n?.plan) return null; const out = []; const acts = n.life.acts || [];
    for (const b of n.plan) {
      const inside = acts.filter((a) => a.s >= b.s - 0.001 && a.s < b.e - 0.001);
      if (inside.length) for (const a of inside) out.push(`${fmtHour(a.s)} ${a.act}`);
      else out.push(`${fmtHour(b.s)} ${describeBlock(b, (id) => S.placeName(id))}`);
    }
    return { who: `${n.name}, ${n.age}, ${n.job}`, home: S.placeName(n.home), today: Object.keys(n.life.today).filter((k) => n.life.today[k]), diary: out.filter((x, i, a) => a.indexOf(x) === i) };
  };
  D.hosting = () => S.list.filter((n) => n.life.today.hosting).map((n) => { const H = n.life.today.hosting; return `${fmtHour(H.s)}-${fmtHour(H.e)} ${n.name} @${n.home}: ${H.meal} with ${H.guests.map((id) => S.byId.get(id)?.name).join(', ')}`; });
  const blk = (n) => n.goalBlock || (n._knocking ? S.blockNow(n) : null);
  D.guestsOnTheWay = () => S.list.filter((n) => blk(n)?.kind === 'visit' && blk(n).place !== 'hospital').map((n) => { const b = blk(n), d = S.door(b.place); return { id: n.id, name: n.name, to: b.place, host: S.byId.get(b.host || b.with)?.name, act: b.act, dist: d ? +Math.hypot(n.position.x - d.x, n.position.z - d.z).toFixed(1) : null, hidden: !!n.hidden, inside: !!n.inside, knocking: !!n._knocking, x: +n.position.x.toFixed(1), z: +n.position.z.toFixed(1), door: d }; });
  // test hook: have `guest` round to `host`'s now-ish (in `inH` game hours) and replan both households
  D.invite = (hq, gq, meal = 'tea', inH = 0.3, len = 1.5) => {
    const h = get(hq), g = get(gq), Hs = S.home.hosting; if (!h || !g) return { ok: false, why: 'no such person' };
    const s = S.hour() + inH, e = s + len, prep = ({ tea: 0.5, dinner: 1.1, sunday: 1.8 })[meal] ?? 0, lead = Hs.leaveEarly(g, h);
    for (const x of [h, g]) { x.life.today.hosting = null; x.life.today.guestAt = null; }
    for (const o of S.homes.get(h.home) || []) o.life.today.hostingHH = null;
    if (Hs.busy(h, Math.max(S.hour() + 0.02, s - prep), e)) return { ok: false, why: 'host is busy then', host: h.name };
    if (Hs.busy(g, s - lead - 0.1, e)) return { ok: false, why: 'guest is busy then (incl. the walk)', guest: g.name, leaveEarly: lead };
    if (!Hs.invite(h, [g], meal, s, e)) return { ok: false, why: 'invite refused' };
    const T = h.life.today.hosting; if (T && T.s - T.prep < S.hour() + 0.02) T.prep = Math.max(0, T.s - S.hour() - 0.05); // no prep in the past
    for (const x of [h, g, ...(S.homes.get(h.home) || [])]) { S.ctx.npcs.replan(x.id); x.goalBlock = null; }
    const hb = h.plan?.find((b) => b.act === 'hosting'), gb = g.plan?.find((b) => b.kind === 'visit' && b.act === 'guest');
    return { ok: !!(hb && gb), host: h.name, guest: g.name, s: fmtHour(s), leaveAt: gb ? fmtHour(gb.s) : null, hostBlock: !!hb, guestBlock: !!gb, door: S.door(h.home), why: hb && gb ? null : 'a plan had no room (see diary)' };
  };
  D.household = (q) => { const n = get(q); const hh = n ? n.home : q; const ms = S.homes.get(hh) || []; const st = S.home.st(hh); return { home: hh, name: S.placeName(hh), members: ms.map((m) => `${m.name} (${m.age}, ${m.jobKey})`), mess: +st.mess.toFixed(2), cleanDay: st.cleanDay, cook: S.home.cookFor(hh)?.name || null, cooked: st.cooked, bare: st.bare, takeaway: st.takeaway, pantry: S.econ()?.pantry?.(hh) }; };
}
