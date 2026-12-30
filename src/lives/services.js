// Staffing that matters: who is on shift where, and what that means for the service. Absent staff lower
// quality and lengthen waits; nobody in means closed (the café shut, the bakery sign flipped); no bus
// driver means no bus, two means a second bus on the loop. Places that stay short for days take someone on.
// Who is actually at the counter, the bell and cover for absences: staffing.js (ctx.staffing).
import { BusDuty } from './bus-duty.js';
import { SERVICES, ROLE_OF, line, DAYNAMES, clamp01, FALLBACK_HOURS } from './data.js';
import { JOBS, worksToday } from '../npc/jobs.js';
import { CLOSED, HOURS } from '../npc/schedule.js';
import { Staffing } from './staffing.js';

const d0 = (p) => !!SERVICES[p]?.always;
const VISITABLE = new Set(['cafe', 'bakery', 'pub', 'cornershop', 'market', 'library', 'bank', 'vet', 'gym', 'chippy', 'newsagent', 'townhall', 'supermarket', 'boutique', 'outfitters', 'hospiceshop', 'lifeboatshop']);
// Shut when you get there: plan B, the first of these that's open (none: home)
const ALT = { cafe: ['bakery'], bakery: ['cafe'], cornershop: ['supermarket', 'newsagent'], supermarket: ['cornershop'], newsagent: ['cornershop'], market: ['supermarket', 'cornershop'], library: ['park'], gym: ['promenade'],
  boutique: ['outfitters', 'hospiceshop', 'lifeboatshop'], outfitters: ['boutique', 'lifeboatshop', 'hospiceshop'], hospiceshop: ['lifeboatshop', 'boutique'], lifeboatshop: ['hospiceshop', 'outfitters'] };
export class Services {
  constructor(S) {
    this.S = S; this.cache = new Map(); this.last = new Map(); this.dirty = true; this.short_ = new Map(); this.unstaffed = {};
    this.busX = null; this.duty = new BusDuty(this); this.headway = new Map(); this.stats = { changes: 0, closures: 0, turnedAway: 0, hired: 0, busOut: 0, busExtra: 0 };
    this.staffBy = new Map(); // placeId -> [npc] employees
    this.desk = new Staffing(this);
    const D = this.desk; // ctx.staffing: the counter (see staffing.js); every call null-safe for callers
    S.ctx.staffing = { desk: (p) => D.desk(p), atCounter: (n,p) => D.atCounter(n,p), present: (p) => D.present(p), ring: (p) => D.ring(p), isDesk: (p) => D.isDesk(p), opensAt: (p) => D.opensAt(p), stats: D.stats, debug: () => D.debug() };
  }
  index() { this.staffBy.clear(); for (const n of this.S.list) { if (n.life && n.age >= 66 && JOBS[n.jobKey]?.volunteer) n.life.pensioner = true; /* dealt a volunteer post at spawn: ambitions.pensions() keeps the £32 */  const r = ROLE_OF[n.jobKey]; if (!r) continue; let a = this.staffBy.get(r[0]); if (!a) this.staffBy.set(r[0], a = []); a.push(n); } }
  // scheduled on shift right now and actually working today (not off sick, caring, in hospital)
  onShift(n, place) {
    if (CLOSED.has(n.workPlace) || this.S.ctx.justice?.isHeld?.(n.id)) return false;
    const L = n.life, job = JOBS[n.jobKey]; if (!job?.shift || L.today.off || L.dead || L.hospital || L.collapsed) return false;
    const b = this.S.blockNow(n); return !!b && b.kind === 'work' && (b.place === job.place) && (!place || ROLE_OF[n.jobKey]?.[0] === place);
  }
  roster(place) { return (this.staffBy.get(place) || []).filter((n) => this.onShift(n, place)); }
  // physically there (for ECON's comps, LIBRARY's staff discussion, PHONES' fire crew)
  staff(place) {
    const S = this.S;
    return this.roster(place).filter((n) => { const wp = JOBS[n.jobKey].place; return S.ff || n.at === wp || !!n.goalBlock?.patrol || (wp === '@depot' && n.busVehicle!=null) || (n.inside && n.goal?.place === wp); });
  }
  // Opening hours: ECON's catalogue is the timetable (SHOPS, SERVICE_HOURS); FALLBACK_HOURS / npc HOURS only without ECON.
  hoursDef(place) {
    const E = this.S.econ(); const def = E?.tradingHours?.(place)||E?.shops?.[place];
    if (def?.open) return def;
    if (E?.serviceHours?.[place]) return E.serviceHours[place];
    if (FALLBACK_HOURS[place]) return FALLBACK_HOURS[place];
    const o = HOURS[place]; return o ? { open: o, shut: [] } : null;
  }
  hoursOpen(place, h, wd) {
    if (CLOSED.has(place) || this.S.ctx.econ?.ceased?.(place)||this.S.ctx.town?.society?.isClosed(place)) return false;
    if (SERVICES[place]?.always) return true;
    if (place === 'bus') return h >= 5.75 && h < 23.25;
    if (place === 'school') return wd < 5 && h >= 8 && h < 16.25;
    if (place === 'church') return h >= 8 && h < 19;
    const d = this.hoursDef(place); if (!d) return true;
    return !(d.shut || []).includes(wd) && h >= d.open[0] && h < d.open[1];
  }
  name(place) { return SERVICES[place]?.name || this.S.placeName(place); }
  compute(place) {
    const S = this.S, d = SERVICES[place]; if (!d) return null;
    const h = S.hour(), wd = S.wd();
    const roles = d.roles(h, wd); const on = place==='bus'&&!S.ff ? this.staff(place) : this.roster(place);
    let need = 0, got = 0, health = 0, late = 0;
    const have = {}; for (const n of on) { const r = ROLE_OF[n.jobKey]; have[r[1]] = (have[r[1]] || 0) + r[2]; health += n.life.health; late += n.life.today.late ? 1 : 0; }
    for (const [role, k] of roles) { if (!k) continue; const w = role === 'medical' ? 1.5 : 1; need += k * w; got += Math.min(k, have[role] || 0) * w; }
    const needed = roles.reduce((s, [, k]) => s + k, 0);
    const cover = need ? got / need : 1;
    const fit = on.length ? 0.75 + 0.25 * (health / on.length) : 1;
    const tired = on.length ? 1 - 0.08 * late / on.length : 1;
    const inHours = this.hoursOpen(place, h, wd);
    let quality = needed ? clamp01(Math.pow(cover, 0.8) * fit * tired) : on.length ? fit : 1;
    let open = inHours && (needed === 0 ? true : on.length > 0);
    if (inHours && d.always && !on.length) { open = true; quality = 0.12; } // nobody rostered in: bank/agency cover keeps the doors open, barely
    if (place === 'church') open = inHours; // the doors stay open; the service needs the vicar
    if (place === 'bus') { const buses = this.busCount(); open = inHours && buses > 0; quality = clamp01(buses / 2 + (buses ? 0.25 : 0)); }
    let wait = d.baseWait / Math.max(0.2, quality);
    if (place === 'hospital') wait = d.baseWait + (1 - quality) * 220 + S.hospital.patients.size * 6 + S.hospital.queue * 9;
    if (place === 'bus') wait = this.busWait();
    const out = { placeId: place, name: d.name, open, staffed: on.length, needed, quality: +quality.toFixed(2), waitMinutes: open ? Math.round(wait) : null, inHours, staff: on.map((n) => n.id), roles: Object.fromEntries(roles.filter(([, k]) => k).map(([r, k]) => [r, `${+(have[r] || 0).toFixed(1)}/${k}`])) };
    if (CLOSED.has(place)) out.reason = 'fire'; else if (!inHours) out.reason = 'closed (hours)'; else if (!open) out.reason = 'no staff'; else if (d.always && !on.length) out.reason = 'no rostered staff (agency cover)'; else if (needed && got < need) out.reason = 'short-staffed';
    return out;
  }
  service(place) {
    const key = `${place}|${CLOSED.has(place)}|${Math.floor(this.S.now() / 120)}`; const c = this.cache.get(place);
    if (c && c.key === key && !this.dirty) return c.v;
    const v = this.compute(place); this.cache.set(place, { key, v }); return v;
  }
  // a person's workplace is short today (for "who stays home", "kept late")
  short(n) { const r = ROLE_OF[n.jobKey]; if (!r) return false; const v = this.service(r[0]); return !!v && v.inHours && v.staffed - (this.onShift(n) ? 1 : 0) < v.needed; }
  // every 10 game minutes (and when someone's shift changes): emit what changed
  refresh(P, restoring=false) {
    const S = this.S, wasDirty = this.dirty; this.dirty = false; this.cache.clear();
    const tc = performance.now(); this.desk.tick(wasDirty); this.dirty = false; this.cache.clear(); // cover first, so the service below sees it
    if (P) P.cover = Math.max(P.cover || 0, +(performance.now() - tc).toFixed(2)); const t0 = performance.now();
    for (const place of Object.keys(SERVICES)) {
      const v = this.service(place); if (!v) continue;
      const prev = this.last.get(place); const sig = `${v.open}|${v.staffed}|${Math.round(v.quality * 10)}`;
      if (prev?.sig === sig) continue;
      this.last.set(place, { sig, v });
      if (!prev) continue;
      this.stats.changes++;
      S.emit('lives:serviceChanged', { placeId: place, ...v, was: prev.v ? { open: prev.v.open, staffed: prev.v.staffed, quality: prev.v.quality } : null });
      if (d0(place) && !prev.v.staffed !== !v.staffed && !v.staffed && v.inHours) S.log('short', `${v.name}: none of its own staff on shift; agency cover only (quality ${v.quality}, wait ~${v.waitMinutes} min)`, { place, q: v.quality });
      if (prev.v.open && !v.open && v.inHours) { this.stats.closures++; S.log('closed', `${v.name} is shut: no staff in (${DAYNAMES[S.wd()]} ${S.clock()})`, { place }); }
      else if (!prev.v.open && v.open && prev.v.inHours) S.log('reopened', `${v.name} is open again`, { place });
      else if (v.inHours && v.open && v.needed && v.quality < 0.75 && (prev.v.quality >= 0.75 || !prev.v.open)) S.log('short', `${v.name} is short-staffed (${Object.entries(v.roles).map(([r, x]) => `${r} ${x}`).join(', ')}): quality ${v.quality}, wait ~${v.waitMinutes} min`, { place, q: v.quality });
    }
    // Journeys and the council's agency payment restore after the rota.
    const t1 = performance.now(); if(!restoring)this.fleet();
    if (P) { P.svcCompute = Math.max(P.svcCompute || 0, +(t1 - t0).toFixed(2)); P.busFleet = Math.max(P.busFleet || 0, +(performance.now() - t1).toFixed(2)); }
  }
  // ── the 7 bus: drivers on shift = buses on the loop (0 = not in service, 1, or a second one) ──
  busCount() {
    if(this.S.ff||!this.duty.stop)return Math.min(2,this.roster('bus').length);
    return [this.duty.T.bus,this.busX].filter(b=>b?.active&&b.isBus&&!b.notInService&&!b.finishing&&(b.operator||b.agency)).length;
  }
  busWait() {
    // Count actual passenger headways. An overnight closure is not the
    // wait for the morning service. Before the first complete loop use
    // the route length, scheduled dwell time and number of staffed buses.
    const samples=[...this.headway.values()].filter(x=>x.gap);
    const base=(this.S.ctx.life?.bus?.loopSeconds||75)*(this.S.ctx.time?.timeScale||20);
    const gap=samples.length?samples.reduce((a,x)=>a+x.gap,0)/samples.length:base/Math.max(1,this.busCount());
    return Math.round(gap/120);
  }
  busArrived(p) {
    const id=p?.stopId;
    if(!id || p.bus?.finishing || p.bus?.notInService)return;
    const t=this.S.now(),r=this.headway.get(id)||{};
    if(r.t!=null&&t-r.t>60)r.gap=r.gap?r.gap*.6+(t-r.t)*.4:t-r.t;
    r.t=t;
    this.headway.set(id,r);
  }
  fleet() {
    this.duty.refresh();
  }
  // ── someone turns up and it's shut ─────────────────────
  turnedAway(npc, place, block) {
    const S = this.S; if (!VISITABLE.has(place) && place !== 'church') return false;
    if (String(block?.act || '').startsWith('town:') && !S.ctx.town?.society?.isClosed(place)) return false; // invited after-hours meetings
    const v = this.service(place); if (!v || v.open !== false) return false;
    if (place === 'church' && v.inHours) return false;
    this.stats.turnedAway++;
    const staffless = v.inHours;
    const h = S.hour(); const L = npc.life;
    if (staffless) {
      const txt = line(S.rng, 'closed', { place: v.name, day: DAYNAMES[S.wd()] });
      if (npc.distCam < 45 && !S.ff) npc.say?.(txt, 3.5);
      L.happy = clamp01(L.happy - 0.04);
      S.remember(npc, `Turned up at ${v.name} and it was shut; no staff in`, { priority: 'low', kind: 'town', valence: -0.3 });
      S.log('turnedAway', `${npc.name} found ${v.name} shut (no staff)`, { npc: npc.id, place });
      S.emit('lives:turnedAway', { npc: npc.id, placeId: place, reason: 'no staff' });
    }
    const alt = (ALT[place] || []).find((a) => !SERVICES[a] || this.service(a)?.open !== false) || null, altOk = !!alt;
    const kind = block?.kind === 'eat' && altOk ? 'eat' : altOk && ['park', 'promenade'].includes(alt) ? 'leisure' : block?.kind === 'shop' && altOk ? 'shop' : 'home';
    S.replan(npc, h + 0.01, Math.min(23.5, Math.max(h + 0.6, block?.e || h + 0.6)), kind, kind === 'home' ? npc.home : alt, { act: 'plan B' });
    npc.at = null; npc.settled = true;
    return true;
  }
  // ── at 06:00: places that have been short-handed for days take someone on ──
  hiring() {
    const S = this.S;
    // Give a shuttered counter first chance at applicants before filling
    // another shop's second rota slot. Don't recruit around a planned closure.
    const vacant = p => !this.staffBy.get(p)?.some(n=>!n.life.dead);
    for (const place of Object.keys(SERVICES).sort((a,b)=>Number(vacant(b))-Number(vacant(a)))) {
      if (S.ctx.econ?.hiring?.(place)===false||S.ctx.town?.society?.isClosed(place)) continue;
      if (vacant(place)) {
        this.unstaffed[place]=(this.unstaffed[place]||0)+1;
        this.hire(place,null);
        continue;
      }
      if (['church', 'bus', 'firestation', 'police', 'school', 'hospital'].includes(place) && S.rng() < 0.6) continue; // public services hire slowly
      const emp = (this.staffBy.get(place) || []).filter((n) => !n.life.hospital && !(n.life.ill && n.life.health < 0.5));
      const need = Math.max(...[8, 12, 17, 20].map((h) => SERVICES[place].roles(h, S.wd()).reduce((s, [, k]) => s + k, 0)));
      const gap = this.desk.short[place], coverShort = !!gap && gap.day >= S.day() - 1; // cover found nobody yesterday
      const short = emp.length < need || coverShort;
      this.unstaffed[place] = short ? (this.unstaffed[place] || 0) + 1 : 0;
      if (this.unstaffed[place] >= (coverShort ? 2 : 3)) { this.unstaffed[place] = 0; this.hire(place, coverShort ? gap : null); }
      else if (this.desk.isDesk(place)) { const hole = this.desk.unmannedDay(place); if (hole) { const c = this.hire(place, null); if (c) S.log('career', `${this.name(place)} took on a second pair of hands: nobody would be in on ${hole}`, { place }); } } // a lone worker's rest day would shut it
    }
  }
  hire(place, gap) { // gap {a, b}: hours nobody could cover; the job whose shift covers most of it goes first
    const S = this.S; const keys = Object.entries(ROLE_OF).filter(([, r]) => r[0] === place).map(([k]) => k).filter((k) => !['cafeowner', 'landlord', 'shopkeeper', 'outfitter', 'headteacher', 'vicar', 'doctor'].includes(k));
    const over = (k) => { const s = JOBS[k]?.shift; return gap && s ? Math.max(0, Math.min(s[1], gap.b) - Math.max(s[0], gap.a)) : 0; }; if (gap) keys.sort((x, y) => over(y) - over(x));
    const available=n=>n.age>=18 && !S.ctx.econ?.studying?.(n.id) && !n.life.dead && !n.life.shift && !n.life.hospital && n.life.health>.6 && !S.ctx.justice?.isHeld?.(n.id);
    const cands = S.list.filter(n=>available(n) && !S.ctx.econ?.training?.(n.id) && (n.jobKey==='jobless'||n.jobKey==='student'));
    for (const k of keys) {
      const j = JOBS[k]; const c = cands.filter((n) => !S.ctx.econ?.requiresTraining?.(k) && n.age >= j.ages[0] && n.age <= j.ages[1] && (!j.sex||n.sex===j.sex)).sort((a, b) => b.life.health - a.life.health)[0]; if (!c) continue;
      this.takeOn(c, k);
      S.remember(c, `Got a job: ${j.label}. Start straight away.`, { priority: 'high', kind: 'career', valence: 0.8 });
      return c;
    }
    // The charity shops can ask a healthy pensioner to volunteer when
    // there is nobody left to cover the till. Keep the existing pension.
    const volunteer=keys.find(k=>JOBS[k]?.volunteer);
    if(volunteer && !(this.staffBy.get(place)||[]).some(n=>available(n)||n.life.shift)){
      const helper=S.list.find(n=>n.jobKey==='retired' && available(n) && n.age<=JOBS[volunteer].ages[1] &&
        !n.life.today?.caring && !n.life.today?.sick && !(S.ctx.generations?.s.people[n.id]?.frailty>.47));
      if(helper){
        this.takeOn(helper,volunteer,{via:'volunteer'});
        S.remember(helper,'I volunteered to cover the till at '+this.name(place)+'.',{priority:'high',kind:'career'});
        return helper;
      }
    }
    // A trade vacancy can attract an experienced colleague from another
    // counter after a few days. Never poach a sole worker or a shop owner.
    if ((this.unstaffed[place]||0)>=3 && !this.staffBy.get(place)?.some(n=>!n.life.dead)) {
      const sales=['outfitassist','fashassist','shopassist','smcashier','bakeshop','barista','barstaff','trader','newsagent','fryer','gymdesk'];
      const job=keys.find(k=>sales.includes(k));
      if(!job)return null;
      const j=JOBS[job];
      const cover=S.list.find(n=>{
        if(!available(n)||!sales.includes(n.jobKey)||n.age<j.ages[0]||n.age>j.ages[1])return false;
        const from=ROLE_OF[n.jobKey][0];
        const others=(this.staffBy.get(from)||[]).filter(m=>m!==n && !m.life.dead && !m.life.hospital);
        return from!==place && others.length>=Math.max(1,...[8,12,17,20].map(h=>
          SERVICES[from].roles(h,S.wd()).reduce((s,[,k])=>s+k,0)));
      });
      if(cover){
        this.takeOn(cover,job,{via:'vacancy'});
        S.remember(cover,'I changed jobs to work as '+j.label+'.',{priority:'high',kind:'career',valence:.5});
        return cover;
      }
    }
    return null;
  }
  // the hiring bookkeeping, shared with ambitions-act.js (someone who applied, or a pensioner who volunteers): the job
  // changes, the place's short-staffed count resets, it's counted, logged and announced
  takeOn(c, k, o = {}) {
    const S = this.S, j = JOBS[k], place = j?.place; if (!j) return false; const was = c.job;
    if (c.life?.shift) S.rhythm.endShift(c); // finish with the previous employer's pay rate
    if (c.jobKey === 'retired' && c.life) c.life.pensioner = true; // ambitions.js keeps paying their pension
    S.changeJob(c, k); this.stats.hired++; if (place) this.unstaffed[ROLE_OF[k]?.[0]||place] = 0; this.dirty = true;
    if (!c.life.shift) S.ctx.npcs?.replan?.(c.id);
    S.log('career', o.text || `${S.placeName(place)} took on ${c.name} (${was}) as ${j.label}${o.why ? ` ${o.why}` : ''}`, { npc: c.id, place });
    S.emit('lives:hired', { npc: c.id, placeId: place, jobKey: k, ...(j.volunteer ? { volunteer: true } : {}), ...(o.via ? { via: o.via } : {}) });
    return true;
  }
  serialize() { return { unstaffed: this.unstaffed, stats: this.stats, cover: this.desk.stats }; }
  load(d) {
    this.duty.reset();
    // Rebuild signatures without emitting closures and reopenings against
    // the roster of the previous slot. Bus gaps are measured on its clock.
    this.last.clear(); this.cache.clear(); this.headway.clear(); this.dirty = true;
    if (!d) return;
    this.unstaffed = d.unstaffed || {}; Object.assign(this.stats, d.stats || {}); Object.assign(this.desk.stats, d.cover || {}); this.desk.lastKey = null; }
}
export { worksToday };
