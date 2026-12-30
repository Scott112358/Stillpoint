// Entertaining at home. At midnight households decide who has people round today (tea in the afternoon, a dinner,
// Sunday lunch for the family, a child's friend round to play) and invite people who are actually free then; both
// sides get it in their plan (host: getting ready, then "having Jen round for tea" at home; guest: a visit block
// to the host's front door). Jev may change who gets invited (an offline rule picks first). Random "pop round to a
// friend's" visits from the free-time filler are checked once plans exist: the friend is kept in (or comes home)
// or the visit becomes a walk. When a guest reaches the door, they knock and wait a moment, visible, and the host
// comes to the door before they go in together.
import { JOBS, worksToday } from '../npc/jobs.js';
import { blockAt, fmtHour } from '../npc/schedule.js';
import { HOST, DOOR, KID_DOOR, pick, names, hostWord } from './homedata.js';
import { offOn } from './daysoff.js';
import { estranged } from '../town/estrangement.js';

const LABEL = { tea: 'a cup of tea', dinner: 'dinner', sunday: 'Sunday lunch', kids: 'to play', kidsWk: 'to play', visit: 'a cuppa' };
const FOR = (m) => (m === 'kids' || m === 'kidsWk' ? 'to play' : `for ${LABEL[m] || 'a cuppa'}`);
const MAX_JEV = 6;

export class Hosting {
  constructor(S, H) { this.S = S; this.H = H; this.jevToday = 0; this.stats = { invites: 0, cancelled: 0, popRoundKept: 0, popRoundMoved: 0, popRoundOff: 0, knocks: 0, jevSwaps: 0 }; }
  bed(n) { return n.age < 11 ? 19.3 : n.age < 16 ? 21 : n.age >= 66 ? 21.5 : 22.5; }
  engaged(n) { const T = n.life.today; return !!(T.hosting || T.hostingHH || T.guestAt); } // one do a day each
  // free over [s, e] judging by today's commitments (plans aren't made yet at midnight)
  busy(n, s, e) {
    const S = this.S, T = n.life.today, L = n.life, wd = S.wd(); const ov = (a, b) => s < b && e > a;
    if (L.hospital || T.patient || T.sick || T.caring || T.holiday || L.collapsed) return true;
    for (const x of [T.hosting && { s: T.hosting.s - (T.hosting.prep || 0), e: T.hosting.e }, T.hostingHH, T.guestAt, T.dayTrip]) if (x && ov(x.s - 0.4, x.e + 0.4)) return true;
    if (e > this.bed(n)) return true;
    const job = JOBS[n.jobKey];
    if (job?.shift && !T.off) {
      const o = offOn(S, n, S.day()); if (o.works && o.shift) { const st = o.shift[0], en = Math.min(24, o.shift[1]); if (ov(st - 0.8, en + 0.6)) return true; } // rest days and half days count
      if (job.shift[1] > 24 && (worksToday(job, (wd + 6) % 7, n) || o.works) && s < 15) return true; // asleep after a night, or a nap before one
    }
    if (T.hobby && ov(T.hobby.s - 0.3, T.hobby.e + 0.3)) return true;
    if (T.dinnerOut && ov(18.2, 21.2)) return true;
    if (T.visitHospital && ov(T.visitHospital.s - 0.4, T.visitHospital.e)) return true;
    for (const p of T.pickup || []) if (ov(p.s - 0.4, p.s + 1)) return true;
    for (const k of ['chores', 'errand', 'bigShop', 'lunchHome']) if (T[k] && ov(T[k].s, T[k].e)) return true;
    return false;
  }
  // ── the midnight roll ─────────────────────────────────────
  roll() {
    const S = this.S, H = this.H, wd = S.wd(), sunday = wd === 6, sat = wd === 5, fri = wd === 4; this.jevToday = 0;
    const cap = Math.max(4, Math.round(S.list.length / 12)); let n = 0;
    const homes = [...S.homes.entries()].sort((a, b) => (S.hash(a[0]) ^ S.day() * 2654435761) % 1009 - (S.hash(b[0]) ^ S.day() * 2654435761) % 1009);
    for (const [hh, ms] of homes) {
      if (n >= cap) break;
      if (ms.some((m) => m.life.today.holiday)) continue;
      const r = S.rngFor(ms[0], 41), adults = ms.filter((m) => m.age >= 18);
      // Sunday lunch for the family who live elsewhere
      if (sunday) {
        const host = adults.find((a) => this.familyElsewhere(a).length) ; const m = HOST.sunday;
        if (host && r() < 0.42 + (host.age >= 60 ? 0.15 : 0)) {
          const s = m.s[0] + r() * (m.s[1] - m.s[0]), e = s + m.len;
          if (!this.busy(host, s - m.prep, e) && !this.engaged(host)) {
            const guests = this.familyElsewhere(host).flatMap((h2) => S.homes.get(h2) || []).filter((g) => !this.busy(g, s - 0.3, e) && !this.engaged(g));
            if (guests.length && this.invite(host, guests, 'sunday', s, e)) { n++; continue; }
          }
        }
      }
      // a dinner with friends (Friday and Saturday most)
      const extro = (x) => x.life.extro ?? 0.5;
      for (const host of adults) {
        if ((host.needs?.money ?? 0.5) < 0.15) continue;
        if (r() > 0.02 + extro(host) * 0.05 + (fri || sat ? 0.07 : 0)) continue;
        const m = HOST.dinner, s = m.s[0] + r() * (m.s[1] - m.s[0]), e = s + m.len;
        if (this.busy(host, s - m.prep, e) || this.engaged(host)) continue;
        const gs = this.friendsFree(host, s - 0.3, e, 2, r); if (!gs.length) continue;
        if (this.invite(host, gs, 'dinner', s, e)) { n++; break; }
      }
      if (ms.some((m) => m.life.today.hosting || m.life.today.hostingHH)) continue;
      // afternoon tea (retirees, people at home, a day off)
      for (const host of adults) {
        if (r() > 0.05 + extro(host) * 0.09 + (host.age >= 66 ? 0.06 : 0) + (host.life.today.dayOff ? 0.04 : 0)) continue;
        const m = HOST.tea, s = m.s[0] + r() * (m.s[1] - m.s[0]), e = s + m.len;
        if (this.busy(host, s - m.prep, e) || this.engaged(host)) continue;
        const kinG = this.familyElsewhere(host).flatMap((h2) => S.homes.get(h2) || []).filter((g) => g.age >= 18 && !this.busy(g, s - 0.3, e) && !this.engaged(g));
        const gs = r() < 0.4 && kinG.length ? [kinG[0]] : this.friendsFree(host, s - 0.3, e, 1, r);
        if (gs.length && this.invite(host, gs, 'tea', s, e)) { n++; break; }
      }
      if (ms.some((m) => m.life.today.hosting || m.life.today.hostingHH)) continue;
      // children: a friend round to play (after school, or Saturday afternoon)
      if (wd < 5 || sat) {
        const m = sat ? HOST.kidsWk : HOST.kids;
        for (const kid of ms.filter((k) => k.age >= 6 && k.age <= 15)) {
          if (r() > 0.13) continue;
          const s = m.s[0] + r() * (m.s[1] - m.s[0]), e = s + m.len;
          if (this.busy(kid, s, e) || this.engaged(kid) || !adults.some((a) => !this.busy(a, s - 0.2, e))) continue; // a grown-up is in
          const f = this.kidFriend(kid, s, e, r); if (!f) continue;
          if (this.invite(kid, [f], 'kids', s, e)) { n++; break; }
        }
      }
    }
  }
  // How much earlier than `routine.js` would set off (it allows the straight-line walk, at most 0.45 h) the guest's visit
  // block has to start so they're at the door on time: the walk along the pavements at their pace, plus 20 % and 5 minutes
  // for kerbs. Game hours; measured from their own front door.
  leaveEarly(g, host) {
    const S = this.S, a = S.door(g.home), b = S.door(host.home); if (!a || !b) return 0;
    const ws = g.walkSpeed || 1.2, ts = S.ctx.time.timeScale || 20, path = S.ctx.layout.findPath(a.x, a.z, b.x, b.z);
    let d = 0, p = a; for (const q of path) { d += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
    const walk = d / ws * ts / 3600 * 1.2 + 0.08, routine = Math.min(0.45, Math.hypot(a.x - b.x, a.z - b.z) / ws * ts / 3600);
    return Math.min(2.5, Math.max(0, +(walk - routine).toFixed(3)));
  }
  // homes of children, grandchildren and parents who live elsewhere in town
  familyElsewhere(a) { const k = a.kin || {}; const out = new Set(); for (const id of [...(k.children || []), ...(k.grandchildren || []), ...(k.parents || [])]) { const o = this.S.byId.get(id); if (o && o.home !== a.home) out.add(o.home); } return [...out].slice(0, 2); }
  friendsFree(host, s, e, max, r) {
    const out = []; const fs = (host.friends || []).filter((f) => f.life && f.home !== host.home && f.age >= 18 && !this.busy(f, s, e) && !this.engaged(f));
    if (!fs.length) return out; const f = fs[Math.floor(r() * fs.length)]; out.push(f);
    const p = f.kin?.partner && this.S.byId.get(f.kin.partner); if (p?.life && p.home === f.home && !this.busy(p, s, e) && !this.engaged(p) && out.length < max + 1) out.push(p); // couples come together
    if (max > 1 && fs.length > 1 && r() < 0.35) { const g = fs.find((x) => !out.includes(x)); if (g) out.push(g); }
    return out;
  }
  kidFriend(kid, s, e, r) {
    const S = this.S; let c = (kid.friends || []).filter((f) => f.life && f.home !== kid.home && f.age >= 7 && f.age <= 16 && Math.abs(f.age - kid.age) <= 3);
    if (!c.length) c = S.list.filter((f) => f.home !== kid.home && f.age >= 7 && f.age <= 16 && Math.abs(f.age - kid.age) <= 2);
    c = c.filter((f) => f.life && !this.busy(f, s, e) && !this.engaged(f)); return c.length ? c[Math.floor(r() * c.length)] : null;
  }
  // write the do into the host's, their household's and every guest's day
  invite(host, guests, meal, s, e) {
    const S = this.S, H = this.H; guests = guests.filter((g, i, a) => g && a.indexOf(g) === i && g.home !== host.home && !estranged(S.ctx,host,g)); if (!guests.length) return false;
    const lead = new Map(guests.map((g) => [g, this.leaveEarly(g, host)])); guests = guests.filter((g) => !lead.get(g) || !this.busy(g, s - lead.get(g) - 0.1, s)); if (!guests.length) return false; // time to walk there
    const m = HOST[meal] || HOST.tea, nm = names(guests), lab = LABEL[meal];
    const text = meal === 'kids' || meal === 'kidsWk' ? `having ${nm} round to play` : meal === 'sunday' ? `Sunday lunch with ${nm}` : `having ${nm} round for ${lab}`;
    const ids = guests.map((g) => g.id), mealKey = meal === 'kidsWk' ? 'kids' : meal;
    host.life.today.hosting = { s, e, meal: mealKey, guests: ids, host: host.id, prep: m.prep, text, prepText: `getting ready for ${nm} coming round` };
    for (const o of S.homes.get(host.home) || []) if (o !== host && !this.busy(o, s, e) && !this.engaged(o)) o.life.today.hostingHH = { s, e, meal: mealKey, guests: ids, host: host.id, text: mealKey === 'kids' && o.age >= 18 ? `keeping an eye on the kids (${nm} round to play)` : text };
    for (const g of guests) g.life.today.guestAt = { s: s - lead.get(g), arrive: s, e, place: host.home, host: host.id, meal: mealKey, text: `round at ${hostWord(g, host)} ${FOR(meal)}` };
    this.stats.invites++; H.day.invited += guests.length;
    S.log('hosting', `${host.name} is having ${nm} round ${FOR(meal)} at ${fmtHour(s)} (${S.placeName(host.home)})`, { npc: host.id, guests: ids, meal: mealKey });
    if (!S.ff && meal !== 'sunday' && guests.length >= 1) this.askWho(host, mealKey, s, e);
    return true;
  }
  // Jev: who to invite, among the friends who are free (the rule's pick is the fallback)
  askWho(host, meal, s, e) {
    const S = this.S, N = this.H.N; if (!N || this.jevToday >= MAX_JEV || meal === 'kids') return;
    const T = host.life.today.hosting, cur = S.byId.get(T.guests[0]); if (!cur) return;
    const cands = (host.friends || []).filter((f) => f.life && f.home !== host.home && f.age >= 18 && !estranged(S.ctx,host,f) && (f === cur || !this.busy(f, s - 0.3, e) && !this.engaged(f))).slice(0, 4);
    if (!cands.includes(cur)) cands.unshift(cur); if (cands.length < 2) return;
    this.jevToday++; const day = S.day();
    const opts = {}; for (const f of cands.slice(0, 4)) opts[f.id] = `${f.name} (${S.ctx.npcs?.relation?.(host.id, f.id) || 'friend'}, ${f.age}, ${f.job})`;
    N.choose(host.id, 'who to invite', { instructions: `${host.first} is having someone round for ${LABEL[meal]} at ${fmtHour(s)} today. Who do they invite?`, options: opts, fallback: cur.id, state: { occasion: LABEL[meal] } })
      .then((res) => {
        if (!res || S.day() !== day || S.hour() > s - 1.5 || host.life.today.hosting !== T || estranged(S.ctx,host,res.key)) return;
        const to = S.byId.get(res.key); N.recordDecision(host.id, 'who to invite', res.key === cur.id ? 'same' : 'swap', res.src, `invites ${to?.first || '?'}`, { line: `Asked ${to?.first || 'a friend'} round for ${LABEL[meal]}.`, key: 'dec:invite' });
        if (!to || to === cur || this.busy(to, s - 0.3, e) || this.engaged(to)) return;
        cur.life.today.guestAt = null; T.guests = T.guests.map((id) => (id === cur.id ? to.id : id));
        const gs = T.guests.map((id) => S.byId.get(id)).filter(Boolean), nm = names(gs);
        T.text = `having ${nm} round for ${LABEL[meal]}`; T.prepText = `getting ready for ${nm} coming round`;
        const lt = this.leaveEarly(to, host); to.life.today.guestAt = { s: s - lt, arrive: s, e, place: host.home, host: host.id, meal, text: `round at ${hostWord(to, host)} for ${LABEL[meal]}` };
        for (const o of S.homes.get(host.home) || []) if (o.life.today.hostingHH?.host === host.id) Object.assign(o.life.today.hostingHH, { guests: T.guests, text: T.text });
        this.stats.jevSwaps++; S.log('hosting', `${host.name} asked ${to.name} round instead of ${cur.name} (${res.src})`, { npc: host.id });
        try { for (const x of [cur, to, host, ...(S.homes.get(host.home) || [])]) { S.ctx.npcs.replan(x.id); x.goalBlock = null; } } catch {}
      });
  }
  // ── once plans exist: keep both sides of every visit honest ──
  settle(people) {
    const S = this.S, h = S.hour();
    for (const n of people) {
      if (!n.plan) continue;
      for (const b of [...n.plan]) {
        if (b.kind !== 'visit' || b.act !== 'popping round' || b.e <= h || b._checked) continue;
        b._checked = true; const f = S.byId.get(b.with);
        if (!f?.plan || !f.life || estranged(S.ctx,n,f)) { S.replan(n, b.s, b.e, 'stroll', n.home); this.stats.popRoundOff++; continue; }
        const mid = (Math.max(b.s, h) + b.e) / 2, fb = blockAt(f.plan, mid);
        const txt = `having ${n.first} pop round`;
        if (fb && fb.kind === 'home' && fb.place === f.home && !fb.act) { S.replan(f, b.s, b.e, 'home', f.home, { act: 'hosting', meal: 'visit', guests: [n.id], host: f.id, text: txt }); this.stats.popRoundKept++; }
        else if (fb && ['leisure', 'stroll', 'browse', 'home'].includes(fb.kind) && !fb.act && !fb.tag && b.s > h + 0.3) { S.replan(f, b.s - 0.15, b.e, 'home', f.home, { act: 'hosting', meal: 'visit', guests: [n.id], host: f.id, text: txt }); this.stats.popRoundMoved++; }
        else { S.replan(n, b.s, b.e, 'stroll', n.home, { act: `${f.first}'s out` }); this.stats.popRoundOff++; continue; }
        b.host = f.id; b.text = `round at ${f.first}'s`;
      }
    }
    // invitations: anyone whose plan lost the visit is dropped from the host's list; a host who can't be in calls it off
    for (const n of people) {
      const T = n.life?.today?.hosting; if (!T || T._checked) continue; T._checked = true;
      if (!(n.plan || []).some((b) => b.act === 'hosting' && b.s < T.e && b.e > T.s)) {
        for (const id of T.guests) { const g = S.byId.get(id), G = g?.life?.today?.guestAt; if (!G || G.host !== n.id) continue; g.life.today.guestAt = null; const vb = (g.plan || []).find((b) => b.kind === 'visit' && b.act === 'guest' && b.place === n.home); if (vb && vb.e > h) S.replan(g, Math.max(vb.s, h), vb.e, 'home', g.home); }
        for (const o of S.homes.get(n.home) || []) if (o.life.today.hostingHH?.host === n.id) { o.life.today.hostingHH = null; for (const b of o.plan || []) if (b.act === 'hosting') { b.act = null; b.text = null; } }
        this.stats.cancelled += T.guests.length; n.life.today.hosting = null; S.log('hosting', `${n.name} called it off: couldn't be in after all`, { npc: n.id }); continue;
      }
      const ok = T.guests.filter((id) => { const g = S.byId.get(id); return g?.plan?.some((b) => b.kind === 'visit' && b.place === n.home && b.s < T.e && b.e > T.s); });
      if (ok.length === T.guests.length) continue;
      this.stats.cancelled += T.guests.length - ok.length; T.guests = ok;
      for (const b of n.plan || []) if (b.act === 'hosting' || b.act === 'prep') { if (ok.length) b.guests = ok; else { b.act = null; b.text = null; } }
      if (!ok.length) S.log('hosting', `${n.name}'s visitors couldn't come in the end`, { npc: n.id });
    }
  }
  // ── at the door (real time only) ─────────────────────────
  arrived(npc, place) {
    const S = this.S; if (S.ff || !npc?.life || npc.override || !place || place === npc.home) return;
    const b = npc.goalBlock; if (b?.kind !== 'visit' || b.place !== place || !(b.act === 'guest' || b.act === 'popping round')) return;
    const key = `${S.day()}:${b.s}`; if (npc._knock === key) return; npc._knock = key;
    const host = S.byId.get(b.host || b.with); const door = S.door(place), p = S.ctx.layout.place(place); if (!door || !p) return;
    const ox = door.x - p.x, oz = door.z - p.z, l = Math.hypot(ox, oz) || 1, nx = ox / l, nz = oz / l;
    this.stats.knocks++; this.H.day.atDoor++;
    queueMicrotask(() => { // after the routine's arrival, which would have taken them straight in
      if (npc.override) return;
      const at = { x: door.x + nx * 1.5 + nz * 0.4, z: door.z + nz * 1.5 - nx * 0.4 };
      npc.setOverride({ type: 'idle', at, face: { x: door.x, z: door.z } }); npc._knocking = true;
      try { npc.say(pick(S.rng, npc.age < 16 ? KID_DOOR : DOOR), 4); } catch {}
      const hostIn = host && !host.override && host.inside && host.at === place;
      if (hostIn) { host.setOverride({ type: 'idle', at: { x: door.x + nx * 0.2, z: door.z + nz * 0.2 }, face: at }); host._answering = true; S.later(S.now() + 30, () => { try { host.say(pick(S.rng, ['Come in, come in!', "Hiya! Kettle's on.", "You found us then!", "Shoes off, love."]), 3.5); } catch {} }); }
      S.later(S.now() + 90, () => {
        if (npc._knocking && npc.override?.type === 'idle') { npc._knocking = false; npc.setOverride(null); }
        if (host?._answering && host.override?.type === 'idle') { host._answering = false; host.setOverride(null); }
      });
    });
  }
}
