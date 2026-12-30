import { villageText } from '../core/village-name.js';
// LIVES: the townsfolk's lives. Households and kin, jobs that matter (staffing → service quality), the
// daily rhythm (breakfast to reading in bed), health and illness that spreads, childcare, hospital,
// hunger, food and money. Simple interacting rules; no storyline. Ticks per person every few game
// minutes (staggered) plus a 10-minute clock for town-wide work; nothing advances while time is paused.
// Contract: ROUND4.md `ctx.lives`. Notes: NOTES-lives.md.
import { buildLife, kinList, householdOf, dependants, pushFacts, healthLine } from './people.js';
import { Health } from './health.js';
import { knownLoss } from '../town/attachment-loyalty.js';
import { Care, careReceived } from './care.js';
import { LifeChoices } from './choices.js';
import { Services } from './services.js';
import { Hospital } from './hospital.js';
import { attend } from './outpatients.js';
import { Rhythm, buildActs } from './rhythm.js';
import { Food } from './food.js';
import { groceryOptions, groceryTry } from './food-request.js';
import { supportOptions, supportTry } from './food-offer.js';
import { saveDay, restoreDay } from './day-record.js';
import { finishCounterMeal } from './meals.js';
import { dayRolls, midday, overtime } from './days.js';
import { attachDebug } from './debug.js';
import { HomeLife } from './homelife.js';
import { applyRest, offOn, planFor, blockAtDay } from './daysoff.js';
import { attachHomeDebug } from './homedebug.js';
import { blockAt, patchPlan, shutDay } from '../npc/schedule.js';
import { JOBS, worksToday } from '../npc/jobs.js';
import { TITLES } from './data.js';
import { Ambitions } from './ambitions.js'; // personal goals (ambitions*.js)
import { ambitionsApi, attachAmbitionsDebug } from './ambitions-api.js';

const TICK = 300;   // game seconds between a person's life ticks
const SLOT = 600;   // town clock
export async function init(ctx) { const S = new Lives(ctx); S.build(); return S.api; }

class Lives {
  constructor(ctx) {
    this.ctx = ctx; this.rng = ctx.rng.fork(9091); this.list = []; this.homes = new Map(); this.logArr = []; this.timers = [];
    this.ff = false; this.idx = 0; this.acc = 0; this.slot = null; this.perf = { avg: 0, max: 0, n: 0, slotMax: 0 };
    this.health = new Health(this); this.care = new Care(this); this.choices = new LifeChoices(this); this.services = new Services(this); this.hospital = new Hospital(this);
    this.rhythm = new Rhythm(this); this.food = new Food(this); this.home = new HomeLife(this); // home life: homelife.js, hosting.js, homeacts.js
    this.amb = new Ambitions(this);
  }
  get byId() { return this._byId || (this._byId = new Map((this.ctx.npcs?.list || []).map((n) => [n.id, n]))); }
  build() {
    const ctx = this.ctx;
    this.list = (ctx.npcs?.list || []).filter((n) => n.role === 'townsfolk');
    for (const n of this.list) { n.life = buildLife(this, n, ctx.rng.fork(this.hash(n.id) % 100000 + 4040)); let a = this.homes.get(n.home); if (!a) this.homes.set(n.home, a = []); a.push(n); }
    // car households drive the longer trips (ECON knows who has a car)
    for (const [hh, ms] of this.homes) { const car = this.econ()?.householdInfo?.(hh)?.car; for (const m of ms) m.life.drives = !!car && m.age >= 18 && this.rngFor(m, 2)() < 0.7; }
    this.services.index();
    try { this.amb.build(); } catch (e) { console.warn('[lives] ambitions build', e); }
    this.beforePlans(true);
    ctx.npcs?.planAll?.(); for (const n of this.list) this.planned(n); // (ctx.lives isn't set yet, so npc's hook can't reach us)
    this.home.settle();
    ctx.npcs?.resync?.();
    for (const n of this.list) { this.rhythm.step(n); pushFacts(this, n); }
    this.slot = Math.floor(ctx.time.worldSeconds / SLOT);
    this.services.refresh();
    this._wire();
    this.hospital.registerPlayer();
    this.api = this._api();
    attachDebug(this); attachHomeDebug(this); attachAmbitionsDebug(this.amb);
  }
  // ── helpers shared by the parts ─────────────────────────
  now() { return this.ctx.time.worldSeconds; }
  hour() { return (this.now() % 86400) / 3600; }
  day() { return Math.floor(this.now() / 86400) + 1; }
  wd() { return (this.day() - 1) % 7; }
  clock() { const m = Math.floor((this.now() % 86400) / 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  rngFor(npc, salt = 0) { return this.ctx.rng.fork((this.hash(npc.id) % 90000) * 7 + this.day() * 131 + salt * 17); }
  econ() { const e = this.ctx.econ; return e && !e.stub && !e.failed ? e : null; }
  minds() { const m = this.ctx.minds; return m && !m.stub && !m.failed ? m : null; }
  phonesReal() { const p = this.ctx.phones; return !!p && !p.stub && !p.failed && typeof p.text === 'function'; }
  placeName(id) { return this.ctx.npcs?.placeName?.(id) || id; }
  door(id) { const d = this.ctx.world?.doorOf?.(id); if (d) return d; const p = this.ctx.layout.place(id); return p?.entrance || p?.center || null; }
  nearName(x, z) { let best = null, bd = Infinity; for (const p of this.ctx.layout.ALL_PLACES || this.ctx.layout.PLACES) { const q = p.entrance || p.center || p; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = p; } } return best ? villageText(best.name) : 'the town'; }
  blockNow(npc) { return npc.plan ? blockAt(npc.plan, this.hour()) : null; }
  jobOf(npc) { return JOBS[npc.jobKey] || null; }
  worksToday(npc) { const j = JOBS[npc.jobKey], wd = this.wd(); return !!j?.shift && worksToday(j, wd, npc) && !shutDay(j.place, wd) && !npc.life?.today?.restDay; }
  kin(npc) { return kinList(this, npc); }
  emit(evt, p) { if (this.ff) p.sim = true; try { this.ctx.bus.emit(evt, p); } catch (e) { console.warn('[lives] emit', evt, e); } }
  log(kind, text, data = {}) { const e = { day: this.day(), t: this.clock(), kind, text, ...data }; this.logArr.push(e); if (this.logArr.length > 800) this.logArr.splice(0, 200); if (this.ctx.qp('liveslog', '0') === '1') console.log(`[lives] d${e.day} ${e.t} ${kind}: ${text}`); }
  remember(npc, text, o = {}) {
    if (!npc) return; const M = this.minds(); if (o.ifNoMinds && M) return; // MINDS writes its own memory from the event
    const mem = { t: this.now(), day: this.day(), text, priority: o.priority || 'low', kind: o.kind || 'life', about: o.about || [], valence: o.valence ?? 0, source: 'lives' };
    if (M?.add) { try { M.add(npc.id, mem); return; } catch {} }
    try { this.ctx.npcs?.remember?.(npc.id, text, { priority: mem.priority }); } catch {}
  }
  facts(npc, keys) { try { pushFacts(this, npc, keys); } catch (e) { console.warn('[lives] facts', e); } }
  text(from, to, text, meta = {}) {
    if (!from || !to || !text) return;
    this.care.stats.texts++; this.log('text', `${from.first} → ${to.first}: "${text}"`, { from: from.id, to: to.id, via: this.phonesReal() ? 'phones' : 'direct' });
    if (this.phonesReal()) { try { const r = this.ctx.phones.text(from.id, to.id, text, { ...meta, source: 'lives' }); r?.catch?.(() => {}); } catch {} }
  }
  witness(desc, x, z, about) { try { this.ctx.npcs?.witness?.(desc, x, z, 25, { about }); } catch {} }
  bystander(at, not) { let best = null, bd = 35; for (const n of this.list) { if (n === not || n.hidden || n.age < 16) continue; const d = Math.hypot(n.position.x - at.x, n.position.z - at.z); if (d < bd) { bd = d; best = n; } } return best; }
  later(t, fn) { this.timers.push({ t, fn }); }
  // Change part of today's plan (and the indoor timeline that goes with it). The routine notices on its next think.
  replan(npc, h0, h1, kind, place, extra) {
    if (!npc.plan || h1 <= h0) return;
    npc.plan = patchPlan(npc.plan, Math.max(0, h0), Math.min(24, h1), kind, place, extra);
    if (npc.life) npc.life.acts = buildActs(this, npc);
  }
  where(npc) {
    const L = npc.life; if (L.hospital) return { key: 'ward' };
    const b = this.blockNow(npc); if (!b) return {};
    if (b.kind === 'home' || b.kind === 'sleep') return { key: `h:${npc.home}`, home: true };
    if (b.kind === 'visit') return { key: b.place === 'hospital' ? 'p:hospital' : `h:${b.place}`, home: b.place !== 'hospital' };
    if (['stroll', 'browse', 'rounds', 'away'].includes(b.kind) || b.patrol || !b.place || b.place[0] === '@' && b.place !== '@depot') return {};
    if (['park', 'square', 'pier', 'promenade', 'marina'].includes(b.place)) return {};
    return { key: b.kind === 'school' && b.tag === 'desk' ? `p:school:${npc.age < 11 ? 'juniors' : 'seniors'}` : `p:${b.place}` };
  }
  changeJob(npc, key) {
    const j = JOBS[key]; if (!j) return;
    npc.jobKey = key; npc.job = j.label; npc.work = j.place; npc.workPlace = j.place && j.place[0] !== '@' ? j.place : null; if (npc.persona) npc.persona.job = j.label;
    const t = TITLES[key]; npc.life.career = t ? { level: 0, seniority: 0.1, title: t[0], since: this.day() } : null;
    this.services.index(); this.facts(npc, ['job', 'workplace', 'routine']);
  }
  // ── the day ─────────────────────────────────────────────
  // Midnight (from npc's time:day handler, before plans are made): who is ill, who is caring, today's extras.
  beforePlans(first) {
    const t0 = performance.now(); this._byId = null;
    for (const n of this.list) {
      const L = n.life; L.today = {}; this.food.newDay(n); applyRest(this, n); // weekly rest days / half days (daysoff.js)
      if (n.home && !this.homes.get(n.home)?.includes(n)) { let a = this.homes.get(n.home); if (!a) this.homes.set(n.home, a = []); a.push(n); }
    }
    this.health.morning(); this.care.newDay();
    dayRolls(this, first);
    this.care.assignPickups();
    try { this.choices.sickDays(); this.choices.pickups(this.care); } catch (e) { console.warn('[lives] choices', e); } // close calls → Jev (choices.js)
    try { this.home.newDay(); } catch (e) { console.warn('[lives] home.newDay', e); } // days off, holidays, guests, chores (homelife.js)
    try { this.amb.newDay(first); } catch (e) { console.warn('[lives] ambitions.newDay', e); } // personal goals: today's session (ambitions.js)
    this.ctx.econ?.planWalkouts?.(this.day());
    for (const n of this.list) this.rhythm.dayMood(n);
    this.perf.dayRoll = Math.max(this.perf.dayRoll || 0, +(performance.now() - t0).toFixed(2));
  }
  // after npc made someone's plan
  planned(npc) {
    if (!npc.life) return; npc.life.acts = buildActs(this, npc); this.home.dirty.add(npc); // settled (visits, cooks) on the next advance
    try { this.amb.planned(npc); } catch (e) { console.warn('[lives] ambitions.planned', e); } // an ambition session into free time
    const T = npc.life.today; if (T.patient && this.ctx.npcs && !this.ff && npc.override?.type !== 'hide') { try { npc.setOverride({ type: 'hide' }); } catch {} }
  }
  // ── clock ───────────────────────────────────────────────
  update() {
    const t0 = performance.now(); const T = this.ctx.time;
    if (T.worldDt > 0) this.advance(T.worldDt, false);
    const ms = performance.now() - t0; const p = this.perf; p.n++; p.avg += (ms - p.avg) / Math.min(p.n, 600); if (ms > p.max) p.max = ms; p.last = ms;
  }
  advance(dtw, all) {
    const N = this.list.length; if (!N) return;
    if (this.home.dirty.size) { try { this.home.settle(); } catch (e) { console.warn('[lives] home.settle', e); } }
    this.acc += all ? N : dtw * N / TICK; let k = Math.min(N, Math.floor(this.acc)); this.acc -= k;
    while (k-- > 0) { const n = this.list[this.idx++ % N]; try { this.tickNpc(n); } catch (e) { console.warn('[lives] tick', n.id, e); } }
    const slot = Math.floor(this.now() / SLOT);
    if (this.slot == null || slot < this.slot) this.slot = slot;
    if (slot - this.slot > 144) this.slot = slot - 1;
    let j = 0; while (this.slot < slot && j++ < 4) { this.slot++; const s0 = performance.now(); try { this.slotTick(this.slot); } catch (e) { console.warn('[lives] slot', e); } const sm = performance.now() - s0; if (sm > this.perf.slotMax) this.perf.slotMax = sm; }
    const now = this.now();
    for (let i = this.timers.length - 1; i >= 0; i--) if (now >= this.timers[i].t) { const tm = this.timers.splice(i, 1)[0]; try { tm.fn(); } catch (e) { console.warn('[lives] timer', e); } }
  }
  tickNpc(n) {
    const tray=n.life.counterMeal;
    if(tray&&(this.ff||n.settled||n.at!==tray.place||n.override||n.life.dead))finishCounterMeal(this.ctx,n);
    if (n.life.dead) return;
    const L = n.life, now = this.now(); const dtH = Math.max(0, Math.min(6, (now - L.lastT) / 3600)); L.lastT = now;
    const prevKey = L.actKey;
    this.health.tick(n, dtH);
    const block = this.blockNow(n);
    if (block?.act==='a&e' || this.hospital.waiting.has(n.id)) attend(this.hospital,n,block);
    this.rhythm.step(n);
    try { this.home.tick(n); } catch (e) { console.warn('[lives] home.tick', n.id, e); } // cooking, being served, chores, guests (before food.js)
    this.food.tick(n, dtH);
    if(n.age<18&&(L.today.carer||L.today.pickedUp))careReceived(this,n);
    this.ctx.wellbeing?.npcTick(n, dtH);
    if (n.life.dead) return;
    L.happy = Math.max(0, Math.min(1, L.happy + (0.55 + (L.dayMood === 'good' ? 0.15 : L.dayMood === 'bad' ? -0.15 : 0) - L.happy) * 0.02 * dtH));
    if (L.actKey !== prevKey || this.ff && n.goal?.kind==='checkout' && n.goal.place===L.status?.place)
      this.onBlockStart(n, L.status);
    // children waiting at the gate, collectors arriving
    if ((L.today.collected || L.today.waitingPickup) && L.status?.key === 'school|school|waiting') this.care.atGate(n);
    if (L.collecting && (this.ff || n.at === 'school')) this.care.collected(n);
  }
  onBlockStart(n, st) {
    if (!st) return; const E = this.econ();
    if (this.ff && ['eat', 'shop', 'pub', 'leisure'].includes(st.kind) && st.place && st.place[0] !== '@') {
      if (this.services.turnedAway(n, st.place, blockAt(n.plan, this.hour()))) return; // nobody walks in fast-forward: check the door here
      const b=blockAt(n.plan,this.hour()),key=this.day()+':'+b?.s;
      if(E?.visit && b && b.place===st.place && (st.kind!=='leisure'||st.place==='gym') && b.act!=='takeaway' && n._econVisit!==key){
        if(E.isOpen?.(st.place)===false||this.ctx.npcs?.fireClosed?.(st.place))return;
        if(this.ctx.staffing?.isDesk?.(st.place)&&!this.ctx.staffing.present(st.place).length)return;
        n._econVisit=key;
        E.visit(n.id,st.place,st.kind);
      }
    }
  }
  slotTick(slot) {
    const m = ((slot % 144) + 144) % 144 * 10, h = Math.floor(m / 60);
    const P = this.perf.parts || (this.perf.parts = {});
    const run = (k, fn) => { const t0 = performance.now(); fn(); const ms = performance.now() - t0; if (ms > (P[k] || 0)) P[k] = +ms.toFixed(2); };
    run('services', () => this.services.refresh(P));
    run('ambitions', () => this.amb.tick(slot));
    if (m % 60 !== 0) run('shopping', () => this.food.hourly(h, m % 60 / 10));
    if (m % 60 === 0) { run('contagion', () => this.health.hourly(h)); run('shopping', () => this.food.hourly(h, 0)); }
    if (m === 360) { run('morning', () => this.care.morningCheck()); run('hiring', () => this.services.hiring()); }
    if (m === 420) run('ward', () => this.hospital.round());
    if (m === 780) run('midday', () => midday(this));
    if (m === 860) run('pickups', () => this.care.checkPickups());
    if (m === 1020) run('overtime', () => overtime(this));
    if (m === 180 || m === 720 || m === 900 || m === 1290) run('home', () => this.home.census(m));
    if (m === 1200) run('facts', () => { for (const n of this.list) if (n.life.health < 0.97) this.facts(n, ['health']); });
  }
  _wire() {
    const bus = this.ctx.bus;
    bus.on('npc:arrived', ({ npc, place } = {}) => {
      if (!npc?.life || this.ff) return;
      if(npc.goalBlock?.act==='takeaway'&&npc.goalBlock.place===place&&npc.goal?.kind==='checkout')this.home.fetch(npc,npc.goalBlock);
    });
    bus.on('npc:arrived', ({ npc, place } = {}) => { try { this.home.hosting.arrived(npc, place); } catch (e) { console.warn('[lives] arrived', e); } }); // guests knock at the door
    bus.on('econ:cantAfford', (p) => { if (p?.npc && !p.sim) this.food.cantAfford(p.npc,p.householdId,p.category); });
    bus.on('lives:ateOut', () => { this.food.stats.eatOut++; });
    bus.on('econ:shock', (p) => { if (p?.kind === 'flu') { for (let i = 0; i < 2; i++) { const c = this.list.filter((n) => n.age >= 18 && !n.life.ill); const n = c[Math.floor(this.rng() * c.length)]; if (n) this.health.infect(n, 'flu'); } this.log('outbreak', villageText('Flu has arrived in Merrowby'), {}); } });
    bus.on('life:busArrived', (p) => this.services.busArrived(p));
    bus.on('time:play', () => { for (const n of this.list) n.life.lastT = Math.max(n.life.lastT, this.now() - 3600); });
  }
  serialize() {
    const people = {};
    for (const n of this.list) { const L = n.life; people[n.id] = { h: +L.health.toFixed(3), f: +L.fitness.toFixed(3), ill: L.ill, imm: L.immune, hp: +L.happy.toFixed(3), c: L.conditions, hob: L.hobbies, car: L.career, hosp: L.hospital, ct: L.carerTurns, inj: L.injury || 0, hd: L.hungerDays || 0, job: n.jobKey, hol: L.holiday || null }; }
    const routine=saveDay(this,people);
    return { v: 1, day: this.day(), people, routine, health: this.health.serialize(), services: this.services.serialize(), hospital: this.hospital.serialize(), care: this.care.serialize(), log: this.logArr.slice(-120), home: this.home.serialize(), amb: this.amb.serialize() };
  }
  load(d) {
    if (!d || d.v !== 1) return;
    this.hospital.patients.clear();
    for (const n of this.list) {
      if ((n.life.dead || n.life.hospital || n.life.collapsed) && n.override) n.setOverride(null);
      n.life.dead = false; n.life.collapsed = null;
    }
    for (const n of this.list) {
      const p = d.people?.[n.id]; if (!p) continue; const L = n.life;
      if (p.job && p.job !== n.jobKey && JOBS[p.job]) this.changeJob(n, p.job);
      Object.assign(L, { health: p.h, fitness: p.f, ill: p.ill, immune: p.imm || {}, happy: p.hp, conditions: p.c || [], hobbies: p.hob || L.hobbies, career: p.car, hospital: p.hosp, carerTurns: p.ct || 0, injury: p.inj, hungerDays: p.hd, holiday: p.hol || null, lastT: this.now() });
      if (L.hospital) { L.hospital.quality ||= []; this.hospital.patients.set(n.id, L.hospital); }
    }
    this.health.load(d.health); this.services.load(d.services); this.hospital.load(d.hospital); this.care.load(d.care);
    if (Array.isArray(d.log)) this.logArr = d.log;
    this.home.load(d.home);
    try { this.amb.load(d.amb); } catch (e) { console.warn('[lives] ambitions load', e); }
    if (!restoreDay(this,d)) {
      this.beforePlans(true); this.ctx.npcs?.planAll?.(); for (const n of this.list) this.planned(n); this.home.settle();
    }
    this.health.restorePatients(d.health);
    this.ctx.npcs?.resync?.({load:true});
    this.slot = Math.floor(this.now() / SLOT); this.services.refresh(undefined,true);
  }
  _api() {
    const S = this, get = (id) => (typeof id === 'string' ? S.byId.get(id) : id) || null;
    return {
      stub: false,
      groceryOptions:(n,row)=>groceryOptions(S,n,row),
      groceryTry:(n,row,action)=>groceryTry(S,n,row,action),
      supportOptions:(n,v)=>supportOptions(S,n,v),
      supportTry:(n,v,key)=>supportTry(S,n,v,key),
      inFastForward: () => S.ff,
      update: () => S.update(), serialize: () => S.serialize(), load: (d) => S.load(d),
      // During a time jump, use scheduled attendance for every resident, including midnight planning.
      runSchedules(run) {
        const previous = S.ff;
        S.ff = true;
        try { return run(seconds => S.advance(seconds, true)); }
        finally {
          S.ff = previous;
          if(!previous) {
            // A schedule-only catch-up can cross a driver change without
            // road ticks. Resume against today's actual staff and riders.
            S.services.duty.reset();
            S.services.fleet();
          }
        }
      },
      // Birthdays and household moves change who can be scheduled, paid and contacted.
      refreshRoster() {
        S._byId = null; S.homes.clear();
        S.list = S.ctx.npcs.list.filter(n=>n.role==='townsfolk');
        for(const n of S.list){
          n.life ??= buildLife(S,n,S.ctx.rng.fork(S.hash(n.id)%100000+4040));
          n.life.hh=n.home;
          if(!S.homes.has(n.home))S.homes.set(n.home,[]);
          S.homes.get(n.home).push(n);
        }
        S.services.index(); S.services.dirty=true;
        for(const id of S.amb.by.keys())if(!S.byId.has(id))S.amb.by.delete(id);
      },
      currentBlock:n=>S.blockNow(n),
      refreshInterests:n=>S.facts(n,['hobbies']),
      scheduledAt:(n,place)=>S.ff ? S.blockNow(n)?.place===place : n.inside&&n.at===place,
      transition:(n,key)=>S.changeJob(n,key),
      tradeChanged(){ S.services.dirty=true; S.services.desk.lastKey=null; },
      changeTrade(n,key){
        if(n.life.shift)S.rhythm.endShift(n);
        S.changeJob(n,key); S.services.dirty=true;
        S.ctx.bus.emit('lives:tradeChanged',{npc:n,key});
        S.ctx.npcs.replan(n.id);
        if(key!=='jobless')S.emit('lives:hired',{npc:n.id,placeId:n.workPlace,jobKey:key,via:'trade'});
      },
      admit:(n,reason)=>S.hospital.admit(n,reason),
      household: (id) => householdOf(S, get(id)),
      family: (id) => { const n = get(id); return n ? kinList(S, n).map((k) => S.byId.get(k.id)).filter(Boolean) : []; }, // handles; kin(id) gives labels
      kin: (id) => { const n = get(id); return n ? kinList(S, n) : []; },
      dependants: (id) => { const n = get(id); return n ? dependants(S, n) : []; },
      health: (id) => { const n = get(id); const L = n?.life; if (!L) return null; const T = L.today; return { score: +L.health.toFixed(3), fitness: +L.fitness.toFixed(2), condition: L.hospital ? 'in hospital' : L.ill ? L.ill.label : L.conditions.length ? L.conditions.join(', ') : 'well', illness: L.ill?.label || null, conditions: [...L.conditions], sickUntilDay: L.ill ? L.ill.day + Math.ceil(L.ill.dur) : null, homeToday: !!(T.sick || T.caring || T.patient), inHospital: !!L.hospital, summary: healthLine(n) }; },
      status: (id) => {
        const n = get(id), L = n?.life; if (!L) return null;
        const st = !L.status || L.dead || L.hospital || L.collapsed || L.status.home || n.inside && (n.at === n.home || n.goalBlock?.kind === 'visit')
          ? S.rhythm.activity(n) : L.status;
        const since = st.key === L.actKey ? L.actSince : st.indoor ? (S.day() - 1) * 86400 + st.indoor.start * 3600 : null;
        return { activity: st.activity, place: st.place, placeName: st.place ? S.placeName(st.place) : null,
          onShift: !!st.onShift, kind: st.kind, home: !!st.home, since: since ?? null, mood: L.dayMood,
          happiness: +L.happy.toFixed(2), absent: !!L.today.off && !L.today.restDay && S.worksToday(n) };
      },
      staff: (place) => S.services.staff(place),
      service: (place) => S.services.service(place),
      requestCare: (childId, byId) => S.care.requestCare(typeof childId === 'string' ? childId : childId?.id, byId),
      // PHONES (and anyone) can change someone's day: {kind, place, from?, until, reason}
      divert: (id, o = {}) => { const n = get(id); if (!n?.plan || !o.kind) return false; const h = S.hour(); const f = o.from ?? h + 0.02; if (!(o.until > f)) return false; S.replan(n, f, o.until, o.kind, o.place || n.home, { act: o.reason || 'diverted', ...(o.tag ? { tag: o.tag } : {}) }); return true; },
      atBed: (visitor, id) => S.hospital.atBed(visitor,id),
      crisis: (n, kind) => S.health.crisis(n, kind),
      mortality(n, dead, loading = false) {
        const L = n.life;
        if (dead) {
          L.dead = true; L.health = 0; L.today.off = true; L.collapsed = null; L.hospital = null; L.shift = null;
          S.hospital.patients.delete(n.id);
          S.hospital.waiting.delete(n.id); delete L.walkIn;
          n.setOverride({ type: 'hide', deceased: true }); n.at = null;
          if (!loading) {
            S.log('death', n.name + ' died.', { npc: n.id });
            for (const k of S.kin(n)) {
              const m = S.byId.get(k.id);
              if (m?.life && !m.life.dead) {
                m.life.happy = Math.max(0, m.life.happy - 0.16);
                S.remember(m, n.first + ' died. I miss them.', { kind: 'family', priority: 'high', about: [n.id] });
                knownLoss(S.ctx,m,n,k.rel);
              }
            }
          }
        } else {
          L.dead = false; L.today.patient = false; L.today.off = true; L.health = 0.58; L.ill = null;
          L.injury = 0; L.hungerDays = 0; L.lastT = S.now(); n.needs.hunger = 0.35;
          const d = S.door('hospital');
          n.inside = false; n.hidden = false; n.position.x = d.x; n.position.z = d.z;
          S.replan(n, S.hour(), 24, 'home', n.home, { act: 'sick' });
          n.setOverride(null);
          S.log('return', n.name + villageText(' returned to Merrowby after dying.'), { npc: n.id });
          S.remember(n, 'I came back at St Agnes. I remember dying.', { kind: 'health', priority: 'high' });
        }
        S.services.dirty = true;
      },
      treat: (patient, place = 'hospital') => S.hospital.treat(patient, place),
      // hooks used by the npc module (routine / schedule)
      turnedAway: (npc, place, block) => S.services.turnedAway(npc, place, block),
      beforePlans: () => S.beforePlans(false), planned: (npc) => S.planned(npc),
      life: (id) => get(id)?.life || null, timeline: (id) => get(id)?.life?.timeline || [],
      // any day (absolute game day, as ctx.time.day): who works, the plan (predicted for later days), the block at an hour (daysoff.js)
      offOn: (id, day = S.day()) => { const n = get(id); return n?.life ? offOn(S, n, day) : null; },
      planFor: (id, day = S.day()) => { const n = get(id); return n?.life ? planFor(S, n, day) : null; },
      blockAtDay: (id, day, hour) => { const n = get(id); return n?.life ? blockAtDay(S, n, day, hour) : null; },
      homeLife: () => ({ today: { ...S.home.day }, days: S.home.days.slice() }), // daily home-life counts (homelife.js)
      mess: id => S.home.hh.get(id)?.mess || 0,
      cleanWindows(id) { const h = S.home.hh.get(id); if (h) h.mess = Math.max(0, h.mess - 0.4); },
      ambitions: ambitionsApi(S.amb), // personal goals (ambitions.js): of, list, talkFact, encourage, help, setUp, stats
      get log() { return S.logArr; },
    };
  }
}
