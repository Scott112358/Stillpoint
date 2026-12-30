// Home life: what goes on behind the front doors, driven by the sim clock. At midnight (lives.beforePlans) the day
// gets its shape: days off and lie-ins, holidays and day trips, who has people round (hosting.js), the housework
// (a weekly big clean, everyday chores, the garden), lunch at home, errands and the weekly big shop. Through the day
// (each person's life tick, before food.js): one person cooks for the house from the pantry (ECON) when their
// cooking act starts; everyone eating that meal is served from it; a bare cupboard sends the cook out for a
// takeaway; chores bring the household's mess down; people away are fed out. Daily counts for the debug report.
import { JOBS } from '../npc/jobs.js';
import { isOpen } from '../npc/schedule.js';
import { ROLE_OF, HOBBIES } from './data.js';
import { Hosting } from './hosting.js';
import { buildActs } from './homeacts.js';
import { feedAway, serveCooked } from './meals.js';
import { recentFoodAsks } from './food-request.js';
import { TRIPS, HOLIDAYS, ERRANDS, tidiness, names, hostWord, pick } from './homedata.js';
import { offOn } from './daysoff.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class HomeLife {
  constructor(S) { this.S = S; this.hh = new Map(); this.days = []; this.dirty = new Set(); this.planV = 0; this.hosting = new Hosting(S, this); this.day = this.blank(); }
  get N() { const n = this.S.ctx.npcs; return n && !n.stub && n.choose ? n : null; }
  blank() { const S = this.S; return { day: S.day(), wd: S.ctx.time.weekday, sleptHome: 0, nightShift: 0, nightsAway: 0, inHospital: 0, cooks: 0, served: 0, takeawayTrips: 0, takeaways: 0, bare: 0, cleaned: 0, bigCleans: 0, invited: 0, hosts: 0, guests: 0, atDoor: 0, dayOff: 0, lieIns: 0, away: 0, onHoliday: 0, dayTrips: 0, lunchHome: 0, errands: 0, bigShops: 0 }; }
  st(hh) { let s = this.hh.get(hh); if (!s) this.hh.set(hh, s = { mess: 0.2 + (this.S.hash(hh) % 50) / 100, cleanDay: null, lastBig: -9, lastShop: -9, cook: null, cookV: -1, cooked: {}, bare: {}, tried: {}, partial: false, takeaway: null }); return s; }
  // ── helpers (homeacts.js reads these) ──────────────────────
  tidy(n) { const L = n.life; if (L.tidy == null) L.tidy = tidiness(n, this.S.ctx.rng.fork(this.S.hash(n.id) % 9999 + 77)); return L.tidy; }
  hasGarden(home) { return !!home && home.startsWith('res_'); }
  adults(home) { return (this.S.homes.get(home) || []).filter((m) => m.age >= 18).length; }
  names(list) { return names(list); }
  word(g, h) { return hostWord(g, h); }
  wet() { return ['rain', 'storm'].includes(this.S.ctx.world?.weather); }
  free(n) { const T = n.life.today; return !T.holiday && !T.sick && !T.patient && (T.dayOff || !JOBS[n.jobKey]?.shift); }
  homeDinner(m) { const p = m.plan || []; if (p.some((b) => b.act === 'dinner' && b.kind !== 'home') || p.some((b) => b.act === 'guest' && b.meal === 'dinner')) return false; return p.some((b) => b.kind === 'home' && b.place === m.home && (b.act === 'dinner' || b.act === 'hosting' && b.meal === 'dinner' || !b.act && b.s < 19 && b.e > 18.1)); }
  // who cooks tonight: a grown-up who's in for dinner, turn and turn about
  cookFor(home) {
    const s = this.st(home); if (s.cookV === this.planV && s.cookDay === this.S.day()) return s.cook;
    const ms = this.S.homes.get(home) || []; const host = ms.find((m) => m.life?.today?.hosting && ['dinner', 'sunday'].includes(m.life.today.hosting.meal));
    const able = m => m.age >= 16 && m.plan && !m.life.dead && !m.life.collapsed && !m.life.hospital && !m.life.today.sick && !m.despawned;
    const cand = ms.filter((m) => able(m) && this.homeDinner(m)); const pool = cand.filter((m) => m.age >= 18).length ? cand.filter((m) => m.age >= 18) : cand;
    s.cook = host && able(host) ? host : pool.length ? pool[(this.S.day() + this.S.hash(home)) % pool.length] : null; s.cookV = this.planV; s.cookDay = this.S.day(); return s.cook;
  }
  // ── midnight ───────────────────────────────────────────────
  newDay() {
    const S = this.S, wd = S.wd(), weekend = wd >= 5;
    if (this.day.day !== S.day()) { this.days.push(this.day); if (this.days.length > 14) this.days.shift(); }
    this.day = this.blank(); this.planV++;
    for(const k of this.hh.values())if(k.foodAsked)k.foodAsked=recentFoodAsks(k,S.day());
    for (const [hh, ms] of S.homes) { const s = this.st(hh); s.mess = Math.min(2.5, s.mess + 0.06 + 0.05 * ms.length + 0.06 * ms.filter((m) => m.age < 13).length); s.takeaway = null; s.partial = false; }
    this.holidays();
    for (const n of S.list) {
      const T = n.life.today, job = JOBS[n.jobKey]; if (T.holiday) continue;
      const o = offOn(S, n, S.day()), works = o.works;
      if (['rota', 'weekend', 'rest'].includes(o.off) && !['child', 'pupil'].includes(n.jobKey)) { T.dayOff = true; this.day.dayOff++; }
      if (o.off === 'half') this.day.halfDays = (this.day.halfDays || 0) + 1;
      const r = S.rngFor(n, 43);
      if ((T.dayOff || weekend || !job?.shift) && !works && !T.sick) T.lieIn = n.age < 13 ? (weekend ? 0.2 + r() * 0.6 : 0) : n.age >= 66 ? r() * 0.4 : !job?.shift ? r() * 0.8 : 0.4 + r() * 1.3 + (n.life.chrono > 0.3 ? 0.4 : 0);
      if (T.lieIn > 0.3) this.day.lieIns++;
    }
    this.dayTrips();
    try { this.hosting.roll(); } catch (e) { console.warn('[lives] hosting', e); }
    this.chores(); this.errands();
    this.day.invited = S.list.filter((n) => n.life.today.guestAt).length;
    this.askDayOff();
  }
  canLeave(m) {
    const job = JOBS[m.jobKey]; if (!job?.shift || ['child', 'pupil', 'student'].includes(m.jobKey)) return true; if (job.shift[1] > 24) return false;
    const role = ROLE_OF[m.jobKey]; if (!role) return true; return (this.S.services?.staffBy?.get(role[0]) || []).length >= 4;
  }
  holidays() {
    const S = this.S, d = S.day(); let away = 0;
    for (const n of S.list) {
      const Hd = n.life.holiday; if (!Hd) continue;
      if (d > Hd.to || n.life.hospital) { n.life.holiday = null; continue; }
      away++; if (d < Hd.from) continue; // booked, not gone yet
      const mode = d === Hd.from ? 'leave' : d === Hd.to ? 'back' : 'mid'; n.life.today.holiday = { mode, where: Hd.where, s: Hd.s, e: Hd.e };
      if (mode === 'leave') S.remember(n, `Off to ${Hd.where} today`, { priority: 'low', kind: 'life', valence: 0.6 });
      if (mode === 'back') S.remember(n, `Got back from ${Hd.where} today`, { priority: 'low', kind: 'life', valence: 0.4 });
    }
    const want = Math.max(2, Math.round(S.list.length * 0.03)); if (away >= want || S.rng() > 0.55) return;
    const homes = [...S.homes.entries()], k0 = Math.floor(S.rng() * homes.length);
    for (let k = 0; k < homes.length; k++) {
      const [hh, ms] = homes[(k0 + k) % homes.length];
      if (ms.some((m) => m.life.holiday || m.life.hospital || m.life.ill || m.life.today.sick || m.life.today.caring || !this.canLeave(m) || (m.needs?.money ?? 0.5) < 0.3)) continue;
      const r = S.rngFor(ms[0], 44), len = 3 + Math.floor(r() * 4), where = pick(r, HOLIDAYS), from = d + 1 + Math.floor(r() * 3); // booked a few days ahead (lives.offOn / planFor see it)
      const Hd = { from, to: from + len - 1, where, s: 9 + r() * 2.5, e: 13 + r() * 4 };
      for (const m of ms) { m.life.holiday = { ...Hd }; S.remember(m, `Booked ${len} days in ${where}, off on day ${from}`, { priority: 'low', kind: 'life', valence: 0.6 }); }
      S.log('holiday', `${names(ms)} (${S.placeName(hh)}) booked ${len} days in ${where} from day ${from}`, { hh });
      break;
    }
  }
  dayTrips() {
    const S = this.S, wd = S.wd(), cap = Math.max(1, Math.round(S.list.length * 0.025)); let n = 0;
    for (const p of S.list) {
      if (n >= cap) break; const T = p.life.today;
      if (p.age < 18 || T.dayTrip || !this.free(p) || T.caring || p.life.hospital || (p.needs?.money ?? 0.5) < 0.25) continue;
      const r = S.rngFor(p, 45); if (r() > (wd >= 5 ? 0.05 : 0.03) * (this.wet() ? 0.4 : 1)) continue;
      const s = 9.3 + r() * 1.2, e = 16.3 + r() * 1.8; if (this.hosting.busy(p, s - 0.3, e + 0.3)) continue;
      const where = pick(r, TRIPS), party = [p];
      for (const q of S.homes.get(p.home) || []) if (q !== p && (q.kin?.partner === p.id || q.age < 16 && (q.kin?.parents || []).includes(p.id) || q.age < 16 && wd >= 5) && (q.age < 16 ? wd >= 5 : this.free(q)) && !this.hosting.busy(q, s - 0.3, e + 0.3)) party.push(q);
      for (const q of party) q.life.today.dayTrip = { s, e, where };
      n += party.length; S.log('daytrip', `${names(party)}: a day out in ${where}`, { npc: p.id });
    }
  }
  chores() {
    const S = this.S, wd = S.wd();
    for (const [hh, ms] of S.homes) {
      const hs = this.st(hh), adults = ms.filter((m) => m.age >= 16 && !m.life.today.holiday); if (!adults.length) continue;
      const r = S.rngFor(adults[0], 47), tidy = Math.max(...adults.map((a) => this.tidy(a)));
      if (hs.cleanDay == null) { const a = adults.find((x) => !JOBS[x.jobKey]?.shift); hs.cleanDay = a ? S.hash(hh) % 7 : 5 + (S.hash(hh) % 2); } // the retired any day; workers at the weekend
      const due = (wd === hs.cleanDay && S.day() - hs.lastBig >= 4 && hs.mess > 0.25 + (1 - tidy) * 0.4) || hs.mess > 1 + (1 - tidy) * 1.3;
      if (due) {
        for (const c of adults.filter((a) => this.free(a)).sort((a, b) => this.tidy(b) - this.tidy(a))) {
          const s = 9.8 + r() * 1.4 + (c.life.today.lieIn || 0) * 0.6, len = 1.1 + r() * 1.3 + (ms.length > 3 ? 0.4 : 0);
          if (this.hosting.busy(c, s, s + len)) continue;
          c.life.today.chores = { s, e: s + len, kind: 'big clean' }; hs.lastBig = S.day(); this.day.bigCleans++;
          const help = adults.find((x) => x !== c && this.free(x) && !this.hosting.busy(x, s, s + len * 0.6)); if (help && r() < 0.5) help.life.today.chores = { s, e: s + len * 0.6, kind: 'chores' };
          break;
        }
      }
      for (const a of adults) { // everyday chores on a free day: washing, a hoover round, the bins
        const T = a.life.today; if (T.chores || !this.free(a) || r() > 0.2 + this.tidy(a) * 0.45) continue;
        const s = 9.6 + (T.lieIn || 0) + r() * 2, len = 0.5 + r() * 0.8; if (!this.hosting.busy(a, s, s + len)) T.chores = { s, e: s + len, kind: 'chores' };
      }
      if (this.hasGarden(hh) && !this.wet()) for (const a of adults) { // the garden
        const T = a.life.today; if (T.chores || !this.free(a) || a.age < 25 || r() > (a.life.hobbies.includes('gardening') ? 0.5 : 0.08)) continue;
        const s = 14 + r() * 1.5, len = 0.8 + r() * 0.8; if (!this.hosting.busy(a, s, s + len)) T.chores = { s, e: s + len, kind: 'garden' };
      }
    }
  }
  errands() {
    const S = this.S, wd = S.wd(), sun = wd === 6;
    for (const n of S.list) {
      const T = n.life.today; if (T.caring || T.dayTrip || !(this.free(n) || n.age < 16 && wd >= 5)) continue;
      const r = S.rngFor(n, 48);
      if (r() < (n.age < 16 ? 0.6 : 0.55)) { const s = 12.2 + r() * 0.4; if (!this.hosting.busy(n, s, s + 0.6)) { T.lunchHome = { s, e: s + 0.6 }; this.day.lunchHome++; } }
      if (n.age >= 18 && r() < 0.3) { const [place, text] = pick(r, ERRANDS); const s = 10.5 + r() * 4.5; if (isOpen(place, s, sun, wd) && isOpen(place, s + 0.7, sun, wd) && !this.hosting.busy(n, s, s + 0.7)) { T.errand = { s, e: s + 0.7, place, text }; this.day.errands++; } }
    }
    const E = S.econ();
    for (const [hh, ms] of S.homes) { // the weekly big shop, by a grown-up with a free day
      const hs = this.st(hh); if (S.day() - hs.lastShop < 6) continue;
      const a = ms.find((m) => m.age >= 18 && this.free(m) && !m.life.today.dayTrip); if (!a) continue;
      const r = S.rngFor(a, 49); if (r() > (wd >= 5 ? 0.45 : 0.25)) continue;
      let place = !sun && r() < 0.25 ? 'market' : 'supermarket'; // the weekly shop at Tidemark (fresh fish and fruit at the market now and then)
      if (!isOpen(place, 11, sun, wd)) { try { place = E?.errandFor?.(a.id)?.placeId || 'cornershop'; } catch { place = 'cornershop'; } }
      const s = 10 + r() * 4; if (!isOpen(place, s, sun, wd) || !isOpen(place, s + 0.9, sun, wd) || this.hosting.busy(a, s, s + 0.9)) continue;
      a.life.today.bigShop = { s, e: s + 0.9, place }; hs.lastShop = S.day(); this.day.bigShops++;
    }
  }
  // Jev: what a few people do with their day off (the rule above already gave them something; a different answer re-plans)
  askDayOff() {
    const S = this.S, N = this.N; if (!N || S.ff) return; const day = S.day(); let k = 0;
    for (const n of S.list) {
      const T = n.life.today; if (k >= 4) break;
      if (!T.dayOff || n.age < 18 || T.holiday || T.dayTrip || T.hosting || T.guestAt || T.sick || (S.hash(n.id) + day) % 7) continue;
      k++;
      const hob = n.life.hobbies.map((h) => HOBBIES[h]).find((h) => h && !h.home);
      const opts = { chores: 'a lie-in, then catch up on the housework', errands: 'get some errands done in town', people: 'have a friend round for a cuppa' };
      if (hob) opts.hobby = `get out for ${hob.label}`; if (!this.wet() && (n.needs?.money ?? 0.5) > 0.25) opts.day_out = 'a day out on the bus';
      const fb = T.errand ? 'errands' : 'chores';
      N.choose(n.id, 'day off', { instructions: `It's ${n.first}'s day off. What do they mostly do with it?`, options: opts, fallback: fb, state: { housework: this.tidy(n) > 0.6 ? 'house-proud' : this.tidy(n) < 0.35 ? 'lets it slide' : 'does their bit' } })
        .then((res) => { if (!res || S.day() !== day || S.hour() > 9.5) return; N.recordDecision(n.id, 'day off', res.key, res.src, opts[res.key], { line: `Day off: ${opts[res.key]}.`, key: 'dec:dayoff' }); if (res.key !== fb) this.applyDayOff(n, res.key, hob); });
    }
  }
  applyDayOff(n, key, hob) {
    const S = this.S, T = n.life.today, r = S.rngFor(n, 50), wd = S.wd(), clear = () => { delete T.chores; delete T.errand; };
    const touched = [n];
    if (key === 'chores') { if (!T.chores) { const s = 10 + r(); T.chores = { s, e: s + 1.5, kind: 'big clean' }; } }
    else if (key === 'errands') { clear(); const [place, text] = pick(r, ERRANDS); const s = 11 + r() * 2; if (isOpen(place, s, wd === 6, wd)) T.errand = { s, e: s + 0.8, place, text }; }
    else if (key === 'people') { clear(); const s = 14.6 + r() * 0.8; const gs = this.hosting.friendsFree(n, s - 0.3, s + 1.5, 1, r); if (gs.length && this.hosting.invite(n, gs, 'tea', s, s + 1.5)) touched.push(...gs, ...(S.homes.get(n.home) || [])); }
    else if (key === 'hobby' && hob) { if (!this.hosting.busy(n, hob.s, hob.s + hob.len)) T.hobby = { kind: hob.kind, place: hob.place, act: hob.act, tag: hob.tag, s: hob.s, e: hob.s + hob.len }; }
    else if (key === 'day_out') { clear(); delete T.lunchHome; T.dayTrip = { s: 10 + r() * 0.5, e: 16.5 + r(), where: pick(r, TRIPS) }; }
    try { for (const x of new Set(touched)) { S.ctx.npcs.replan(x.id); x.goalBlock = null; } } catch {}
  }
  // ── once plans exist ───────────────────────────────────────
  settle() {
    const S = this.S; if (!this.dirty.size) return; const people = [...this.dirty]; this.dirty.clear(); this.planV++;
    try { this.hosting.settle(people); } catch (e) { console.warn('[lives] hosting.settle', e); }
    const homes = new Set(people.map((p) => p.home));
    for (const hh of homes) for (const m of S.homes.get(hh) || []) if (m.plan && m.life) m.life.acts = buildActs(S, m);
  }
  // ── the life tick (before food.js) ─────────────────────────
  actNow(n, h) { for (const a of n.life.acts || []) if (h >= a.s && h < a.e) return a; return null; }
  tick(n) {
    const S = this.S, L = n.life, st = L.status; if (!st || L.hospital || L.dead || L.collapsed || st.kind === 'sleep') return;
    const h = S.hour(), day = S.day(), a = this.actNow(n, h), b = S.blockNow(n);
    const ate = L.ate || (L.ate = { b: false, l: false, d: false }); const sv = L.served?.day === day ? L.served : (L.served = { day, m: {}, hold: {} });
    // people away eat out
    if (st.kind === 'away') return feedAway(S,n,h,ate);
    if (st.kind === 'shop' && b?.act === 'takeaway' &&
        (S.ff || n.at === b.place&&!S.ctx.world?.interiors?.[b.place]?.till)) this.fetch(n, b);
    if (!st.home || !st.place || st.place!==b?.place) return;
    // hold food.js off until a cooked meal later today (Sunday lunch, a dinner for guests, the family's tea)
    const later = (meal) => (L.acts || []).find((x) => x.eat === meal && x.e > h + 0.01);
    if (!ate.l && h >= 11.8 && h < 15 && later('sunday')) { ate.l = true; sv.hold.l = true; }
    const nd = !ate.d && h >= 17.5 ? later('dinner') : null;
    if (nd && (S.blockNow(n)?.kind === 'visit' || (n.plan || []).some((x) => x.kind === 'visit' && x.s <= nd.s && x.e > nd.s) || this.cookExpected(n))) { ate.d = true; sv.hold.d = true; }
    if (a?.chore && st.indoor?.activity!=='rest') { const k = `${day}:${a.s.toFixed(2)}`; if (L._chore !== k) { L._chore = k; const hs = this.st(n.home); hs.mess = Math.max(0, hs.mess - 0.12 * (0.6 + this.tidy(n))); if (L._cleanDay !== day) { L._cleanDay = day; this.day.cleaned++; }
      if (b?.chore === 'big clean' && this.st(n.home).bigEmit !== day) { this.st(n.home).bigEmit = day; S.emit('lives:bigClean', { home: n.home, householdId: n.home, npc: n.id, kind: 'big clean' }); } if (a.act === 'hoovering' && b?.chore === 'big clean' && S.rng() < 0.15) S.remember(n, 'Gave the whole house a proper clean. Feels better for it.', { priority: 'low', kind: 'home', valence: 0.3 }); } }
    if (a?.cook && st.place === n.home && st.indoor?.activity!=='rest') this.cook(n, a);
    if(a?.cook&&!S.ff)S.ctx.town?.heritage?.finish(n,a,this.st(n.home).portions?.[a.cook]);
    if (a?.eat) this.eat(n, a.eat, st.place, sv, ate);
    else if (sv.hold.d && !later('dinner') && h<21.5 && !a?.cook) this.eat(n,'dinner',st.place,sv,ate);
    else if (sv.hold.l && !later('sunday') && h<15 && !a?.cook) this.eat(n,'sunday',st.place,sv,ate);
    if (b?.kind === 'visit' && (b.act === 'guest' || b.act === 'popping round') && st.home && L._visit !== `${day}:${b.s}`) this.visited(n, b);
  }
  cookExpected(n) { const c = this.cookFor(n.home); return !!c && (c.life.acts || []).some((x) => x.cook) && this.st(n.home).bare.dinner !== this.S.day(); }
  eaters(home, meal) {
    const ms = this.S.homes.get(home) || []; const guests = new Set();
    for (const m of ms) for (const b of m.plan || []) if (b.act === 'hosting' && (b.meal === meal || meal === 'dinner' && b.meal === 'dinner')) for (const g of b.guests || []) guests.add(g);
    return ms.filter(m => !m.life.dead && !m.life.hospital && !m.life.collapsed &&
      m.life.acts?.some(x=>x.eat===meal && m.plan?.some(b=>b.s<=x.s && b.e>x.s && b.place===home))).length + guests.size;
  }
  cook(n, a) {
    const S = this.S, day = S.day(), meal = a.cook, hs = this.st(n.home), key = `${day}:${a.s.toFixed(2)}`;
    if (hs.cooked[meal] === day || hs.tried[meal] === key) return; hs.tried[meal] = key;
    const need = Math.max(1, this.eaters(n.home, meal)), E = S.econ();
    const done = (partial, how, qty=need) => {
      hs.cooked[meal] = day; hs.partial = partial; this.day.cooks++;
      (hs.portions ||= {})[meal]={left:need,scale:Math.min(1,qty/need),ready:a.e ?? S.hour(),
        cook:E?.pantry?n.id:undefined};
      if (how) S.log('cooking', `${n.name} ${how} (${S.placeName(n.home)}, ${need} to feed)`, { npc: n.id, hh: n.home });
    };
    if (meal==='dinner' && hs.takeaway?.bought) return done(hs.takeaway.bought < need, 'plated up the takeaway',hs.takeaway.bought);
    if (!E?.pantry) return done(false);
    const food = E.pantry(n.home)?.food ?? 0;
    if (meal === 'dinner') S.ctx.town?.society?.neighbours?.meal(n,need,food);
    // Some pantry implementations report the debit solely through the live stock.
    const took = qty => E.consume(n.home,{food:qty}) || E.pantry(n.home)?.food===food-qty;
    if (food >= need && took(need)) {
      S.ctx.raids?.scraps(n);
      done(false, S.rng() < 0.08 ? `made ${meal === 'sunday' ? 'a Sunday roast' : 'dinner'}` : null);
      if(!S.ff)S.ctx.town?.heritage?.prepare(n,a,hs.portions[meal]);
      if(!S.ff)S.ctx.town?.possessions?.commerce?.house?.cooked(n);
      return;
    }
    if (food >= Math.ceil(need / 2) && food < need && took(food)) return done(true, 'made what was in the cupboard stretch',food);
    if (meal === 'dinner' && !hs.takeaway && this.takeaway(n, need)) return;
    hs.bare[meal] = day; this.day.bare++;
    S.log('cooking', `Nothing in for ${meal} at ${S.placeName(n.home)}`, { npc: n.id, hh: n.home });
    for (const m of this.S.homes.get(n.home) || []) if (m.life.served?.day === day && m.life.served.hold.d && meal === 'dinner') { m.life.ate.d = false; m.life.served.hold.d = false; } // food.js has a go
  }
  takeaway(n, need) {
    const S = this.S, h = S.hour(), E = S.econ(); if (h > 21) return false;
    const place = E?.shops?.chippy && isOpen('chippy', h) && isOpen('chippy', h + 0.5) ? 'chippy' : isOpen('cornershop', h) && isOpen('cornershop', h + 0.5) ? 'cornershop' : null; if (!place) return false;
    const hs = this.st(n.home); hs.takeaway = { place, need, by: n.id, done: false, bought: 0 }; n.life.today.takeaway = place; this.day.takeawayTrips++;
    S.replan(n, h + 0.02, h + 0.55, 'shop', place, { act: 'takeaway', text: place === 'chippy' ? 'fetching fish and chips from The Golden Haddock' : "picking up something for tea from Patel's" });
    S.log('takeaway', `${n.name}: the cupboards are bare, so it's ${place === 'chippy' ? 'fish and chips' : "something from Patel's"} tonight`, { npc: n.id, hh: n.home });
    return true;
  }
  fetch(n, b) {
    const ctx=this.S.ctx;
    if(ctx.econ?.isOpen?.(b.place)===false||ctx.npcs?.fireClosed?.(b.place))return;
    if(ctx.staffing?.isDesk?.(b.place)&&!ctx.staffing.present(b.place).length)return;
    const S = this.S, E = S.econ(), hs = this.st(n.home), t = hs.takeaway; if (!t || t.done || !E?.buy) return; t.done = true;
    let r = null; try { r = E.buy(n.id, b.place, b.place === 'chippy' ? 'fish_chips' : 'sandwich', t.need, { partial: true }); } catch {}
    if (r?.ok) { t.bought = r.qty || t.need; this.day.takeaways++; if (S.rng() < 0.3) S.remember(n, `Nothing in, so I fetched ${b.place === 'chippy' ? 'fish and chips' : 'something from Patel\'s'} for tea`, { priority: 'low', kind: 'home', valence: 0.1 }); }
    else S.log('takeaway', `${n.name} came back empty-handed from ${S.placeName(b.place)} (${r?.reason || 'no luck'})`, { npc: n.id });
  }
  eat(n, meal, place, sv, ate) {
    const S = this.S, day = S.day(), hs = this.st(place);
    if (sv.m[meal]) return;
    if (hs.cooked[meal] === day) return serveCooked(this,n,meal,place,sv,ate);
    if (hs.bare[meal] === day) return; // nothing cooked: food.js tries the cupboard itself
    if (meal === 'dinner' && this.cookExpected(n) || meal === 'sunday') { if (meal === 'sunday') { ate.l = true; sv.hold.l = true; } else { ate.d = true; sv.hold.d = true; } } // waiting for it to be on the table
  }
  visited(n, b) {
    const S = this.S, L = n.life; L._visit = `${S.day()}:${b.s}`; const host = S.byId.get(b.host || b.with)?.life ? S.byId.get(b.host || b.with) : null; this.day.guests++;
    if (host && !S.ff && n.inside && host.inside && n.at===host.home && host.at===host.home)
      S.ctx.town?.society?.neighbours?.chat(n,host);
    if (host && host.life._hosted !== S.day()) { host.life._hosted = S.day(); this.day.hosts++; if (S.rng() < 0.5) S.remember(host, `Had ${n.first} round${b.meal === 'dinner' ? ' for dinner' : b.meal === 'sunday' ? ' for Sunday lunch' : ''}`, { priority: 'low', kind: 'social', about: [n.id], valence: 0.5 }); }
    if (host && S.rng() < 0.5) S.remember(n, `Went round to ${hostWord(n, host)}${b.meal === 'dinner' ? ' for dinner' : b.meal === 'sunday' ? ' for Sunday lunch' : b.meal === 'kids' ? ' to play' : ' for a cuppa'}`, { priority: 'low', kind: 'social', about: [host.id], valence: 0.5 });
    n.needs.social = Math.min(1, (n.needs.social ?? 0.5) + 0.2); L.happy = clamp01(L.happy + 0.03);
  }
  // ── the clock ──────────────────────────────────────────────
  census(m) {
    const S = this.S, d = this.day;
    if (m === 180) for (const n of S.list) { const b = S.blockNow(n); if (n.life.hospital) d.inHospital++; else if (b?.kind === 'sleep' && b.place === n.home) d.sleptHome++; else if (b?.kind === 'work') d.nightShift++; else if (b?.kind === 'away') d.nightsAway++; }
    if (m === 720) for (const n of S.list) { const T = n.life.today; if (T.holiday) d.onHoliday++; if (T.dayTrip) d.dayTrips++; if (S.blockNow(n)?.kind === 'away') d.away++; }
    if (m === 1290) for (const n of S.list) { const sv = n.life.served; if (sv?.day === S.day() && sv.hold.d && !sv.m.dinner) { n.life.ate.d = false; sv.hold.d = false; } } // nobody cooked after all: food.js
    if (m === 900) for (const n of S.list) { const sv = n.life.served; if (sv?.day === S.day() && sv.hold.l && !sv.m.sunday) { n.life.ate.l = false; sv.hold.l = false; } }
  }
  serialize() {
    const hh=[...this.hh].map(([id,s])=>{
      const {cooked,bare,tried,partial,portions,takeaway,bigEmit,helpDay,gaveDay,requestDay,foodAsked,fundsDay,lastRelative}=s;
      return [id,s.mess,s.cleanDay,s.lastBig,s.lastShop,structuredClone({cooked,bare,tried,partial,portions,takeaway,bigEmit,helpDay,gaveDay,requestDay,foodAsked,fundsDay,lastRelative})];
    });
    return {hh,days:this.days.slice(-7)};
  }
  load(d) {
    this.hh.clear();
    for (const [id,mess,cleanDay,lastBig,lastShop,kitchen] of d?.hh || []){
      const k=Object.assign(this.st(id),{mess,cleanDay,lastBig,lastShop},structuredClone(kitchen));
      if(k.foodAsked)k.foodAsked=recentFoodAsks(k,this.S.day());
    }
    this.days=Array.isArray(d?.days) ? d.days : [];
  }
}
