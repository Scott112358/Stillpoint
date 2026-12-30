// AMBITIONS (ctx.lives.ambitions): personal goals people choose and pursue, in the spirit of the AI Village
// "pick your own goal" runs: some do well, some procrastinate, get stuck, talk it up, give up with a reason or
// need a nudge. About a third of adults (and some teens) hold one at a time; it is re-chosen after it ends.
//  • choose: the AI picks from a menu and writes the why in their voice (batched, ambient tier); the rules
//    (ambitions-data.js weights by personality, job, money, age, home, relationships) are the fallback.
//  • progress: steps become real plan blocks in free time (ambitions-plan.js), credited only when they were really
//    there; special steps (money, dates, jobs, the election) are in ambitions-act.js; words in ambitions-talk.js.
//  • imperfection: motivation (`will`) rises with sessions and encouragement and wears with misses, bad days and
//    stress; low will skips sessions ("meant to"), long stalls and stuck steps end in giving up with a reason;
//    `boast` makes the claimed progress differ from the actual.
import { registerAmbitions, missedAmbition, completedAmbition, endedAmbition } from './ambition-retries.js';
import { AMBITIONS, SESSIONS, IDS, boastOf, willOf, clamp01 } from './ambitions-data.js';
import { placeOne, placeJoint, dryEvening, freeWindows, put, feasible } from './ambitions-plan.js';
import { Talk } from './ambitions-talk.js';
import { Acts } from './ambitions-act.js';
import { offOn } from './daysoff.js';
import { JOBS } from '../npc/jobs.js';
import { careerResult, researchMotive } from '../town/research-goals.js';
import { goalBias } from '../generations/priorities.js';
import { TRAITS } from '../npc/persona.js';
import { TITLES } from './data.js';
import { fmtHour } from '../npc/schedule.js';

const PENSION = 32; // £/day, = econ/catalog.js STIPENDS.retired
const OWN = { cafeowner: 'cafe', landlord: 'pub', shopkeeper: 'cornershop', outfitter: 'outfitters', fashmanager: 'boutique' };
const OUT = new Set(['promenade', 'park', 'square', 'pier', 'marina']);
const prox = (o) => new Proxy(o, { get: (t, k) => t[k] || 0 });

const wishes = {
  dog: /\bdog\b|puppy/, book: /novel|write a book/, holiday: /holiday|northern lights/,
  promotion: /recognition|seriously at work/, fit: /swim|10k/, instrument: /band|guitar|open mic/,
  love: /fall in love/, veg: /marrows|allotment/, friend: /make it up|estranged/
};

export class Ambitions {
  constructor(S) {
    this.S = S; this.by = new Map(); this.past = new Map(); this.next = new Map(); this.hab = new Map(); this.joints = new Map(); this.queue = [];
    registerAmbitions(this);
    this.talk = new Talk(this); this.act = new Acts(this);
    this.stats = { started: 0, done: 0, failed: 0, gaveup: 0, sessions: 0, missed: 0, skipped: 0, noTime: 0, encouraged: 0, discouraged: 0, stallSales: 0, aiChosen: 0, rulesChosen: 0 };
  }
  get E() { return this.S.econ(); }
  npc(id) { return this.S.byId.get(id) || null; }
  balance(n) { try { return this.E?.account?.(n.id)?.balance ?? 0; } catch { return 0; } }
  eligible() { return this.S.list.filter((n) => n.age >= 14 && n.role === 'townsfolk' && n.life); }
  // stall days: Wednesday and Saturday (the Covered Market's busy days), Sunday too under TOWN's "Sunday market" policy
  marketDay(wd = this.S.wd()) {
    const t = this.S.ctx.town; let d = null, pol = null; try { d = t?.policies?.marketDays?.(); pol = t?.policy?.get?.('market'); } catch {}
    if (Array.isArray(d) && d.length) return d.includes(wd);
    return wd === 2 || wd === 5 || (wd === 6 && pol === 'sunday');
  }
  // what the rules know about someone
  info(n) {
    const S = this.S, L = n.life, t = {}, hob = {}; for (const k of n.traits || []) t[k] = 1; for (const k of L.hobbies || []) hob[k] = 1;
    const job = n.jobKey, E = this.E, el = S.ctx.town?.election;
    let election = false; try { const ph = el?.current?.()?.phase; election = !!el && (el.nominationsOpen?.() || /announc|soon|nominat/.test(ph || '')); } catch {}
    let project = false; try { project = !!S.ctx.town?.projects?.current?.(); } catch {}
    const nextMkt = [1, 2, 3, 4, 5, 6, 7].map((k) => S.day() + k).find((d) => this.marketDay((d - 1) % 7));
    let pub = 0.3; for (const k of n.traits || []) pub += TRAITS[k]?.pub || 0; pub += (hob.darts || hob.quiz ? 0.3 : 0) + ((L.extro ?? 0.5) - 0.5) * 0.3;
    return { memory: S.ctx.minds?.motivation?.(n.id), age: n.age, teen: n.age < 18, old: n.age >= 66, t: prox(t), hob: prox(hob), job, owner: E?.ownedBy?.(n.id) || OWN[job] || null, retired: job === 'retired', jobless: job === 'jobless', student: job === 'student',
      free: !JOBS[job]?.shift || !offOn(S, n, nextMkt || S.day() + 1).works, single: n.age >= 18 && !n.kin?.partner && !L.sweetheart, money: n.needs?.money ?? 0.5,
      garden: !!n.home?.startsWith('res_'), dogOwner: !!(n.dogOwner || n.__dog && !n.__dog.pursuitInactive), extro: L.extro ?? 0.5, kids: (n.kin?.children || []).some((id) => { const c = S.byId.get(id); return c && c.age < 16 && c.home === n.home; }),
      car: !!E?.householdInfo?.(n.home)?.car, canPromote: !!(TITLES[job] && L.career && L.career.level < TITLES[job].length - 1), happy: L.happy ?? 0.6, want: (n.persona?.want || '').toLowerCase(),
      fitness: L.fitness ?? 0.6, health: L.health ?? 0.9, friends: n.friends?.length || 0, alone: (S.homes.get(n.home) || []).length <= 1, vol: !!JOBS[job]?.volunteer,
      estranged: [...(n.rel?.entries?.() || [])].some(([id, r]) => r.aff < -15 && S.byId.get(id)), pubby: pub, election, project };
  }
  motive(n,id) { return this.S.ctx.town?.society?.aftercare?.motive(n.id,id) || researchMotive(this.S.ctx,n,id); }
  weight(n,id,I) {
    const base = Math.max(0, AMBITIONS[id].w(I));
    if (!base) return 0;
    const interest=goalBias(n,id);
    return interest * (base + (wishes[id]?.test(I.want) ? 3 : 0)) * (this.motive(n,id) ? 4 : 1) * (1+(I.memory?.[id]||0));
  }
  menu(n, k = 5) {
    const I = this.info(n), r = this.S.rngFor(n, 61), past = new Set((this.past.get(n.id) || []).slice(-2).map((p) => p.id));
    return IDS.map((id) => { const c = AMBITIONS[id]; if (n.age < c.ages[0] || n.age > c.ages[1] || past.has(id)) return [id, 0]; return [id, this.weight(n,id,I) * (0.6 + r() * 0.8)]; })
      .filter(([, w]) => w > 0.05).sort((a, b) => b[1] - a[1]).slice(0, k);
  }
  // the opening town: about a third already at something, part-way through (rules only: no AI at load)
  build() {
    const S = this.S, r = S.ctx.rng.fork(5150);
    for (const n of this.eligible()) {
      const t = (k) => (n.traits?.includes(k) ? 1 : 0);
      const p = 0.36 * (n.age < 18 ? 0.55 : n.age > 75 ? 0.6 : 1) * (1 + ((n.life.extro ?? 0.5) - 0.5) * 0.3 + t('restless') * 0.15 + t('proud') * 0.1 + t('stubborn') * 0.1 - t('dreamy') * 0.05);
      if (r() > p) { this.next.set(n.id, S.day() + Math.floor(r() * 12)); continue; } // the rest come to it over the next days
      const menu = this.menu(n); if (!menu.length) continue;
      let tot = menu.reduce((s, [, w]) => s + w, 0) * r(), id = menu[0][0];
      for (const [k, w] of menu) { tot -= w; if (tot <= 0) { id = k; break; } }
      this.start(n, id, null, 'rules', { days: Math.floor(r() * 10), frac: r() * 0.8 });
    }
    this.stats.rulesChosen = 0; this.stats.started = 0;
  }
  // ── start / end ───────────────────────────────────────────
  start(n, id, why, src = 'rules', stagger = null) {
    const c = AMBITIONS[id]; if (!c || !n?.life) return null; const S = this.S, r = S.rngFor(n, 63);
    const A = { npc: n.id, id, title: c.title, why: why || this.motive(n,id) || this.talk.offlineWhy(n, id), src, step: 0, cnt: 0, sessions: 0, missed: 0, skips: 0, noTime: 0, streak: 0,
      will: willOf(n, n.life, r), boast: boastOf(n, n.life, r), started: S.day(), stuck: 0, stuckWhy: '', helped: false, enc: 0, boost: 0, log: [], data: {}, sess: null, progress: 0 };
    A.base = A.will;
    if (stagger) { A.started -= stagger.days; const st = c.steps[0]; if (st.n > 1) A.cnt = Math.min(st.n - 1, Math.floor(stagger.frac * st.n)); }
    this.by.set(n.id, A); this.act.init(n, A); this.progress(A); this.stats.started++;
    if (src === 'ai') this.stats.aiChosen++; else if (src === 'rules') this.stats.rulesChosen++;
    if (!stagger) {
      this.talk.mem(n, `Decided I'm going to ${c.title}. ${A.why}`, { priority: 'high', valence: 0.4, tell: `${n.name} has decided to ${c.title}`, key: `amb:${id}:start` });
      S.log('ambition', `${n.name} wants to ${c.title} (${src}): "${A.why}"`, { npc: n.id, id });
      S.emit('lives:ambition', { npcId: n.id, npc: n.id, id, stage: 'started', result: null, text: `${n.name} has decided to ${c.title}` });
    }
    return A;
  }
  chooseRules(n, menu) {
    if (this.by.has(n.id) || !menu?.length) return null; const r = this.S.rngFor(n, 65);
    const I = this.info(n), ws = menu.map((id) => [id, this.weight(n,id,I) ** 1.5]); let tot = ws.reduce((s, [, w]) => s + Math.max(0, w), 0) * r();
    for (const [id, w] of ws) { tot -= Math.max(0, w); if (tot <= 0) return this.start(n, id, null, 'rules'); }
    return this.start(n, menu[0], null, 'rules');
  }
  rest(n, days) { this.next.set(n.id, this.S.day() + days); }
  finish(n, A, result, reason = '', note = '') {
    const S = this.S, L = n.life, day = S.day(); if (this.by.get(n.id) !== A) return;
    endedAmbition(this,n,A);
    this.by.delete(n.id); A.sess = null;
    const rec = { id: A.id, title: A.title, result, reason, note, day, started: A.started };
    const p = this.past.get(n.id) || []; p.push(rec); this.past.set(n.id, p.slice(-3));
    this.rest(n, (result === 'done' ? 4 : 6) + Math.floor(S.rngFor(n, 67)() * 7));
    L.happy = clamp01((L.happy ?? 0.6) + (result === 'done' ? 0.18 : result === 'failed' ? -0.15 : -0.07));
    if (result === 'done') {
      this.stats.done++; this.act.habit(n, A);
      this.talk.mem(n, `I did it: I managed to ${A.title}${note ? ` (${note})` : ''}!`, { priority: 'high', valence: 0.85, tell: `${n.name} managed to ${A.title}${note ? ` (${note})` : ''}` });
      this.talk.post(n, this.act.donePost(n, A, note), A.id === 'mayor');
    } else if (result === 'failed') {
      this.stats.failed++;
      this.talk.mem(n, `Didn't manage to ${A.title}: ${reason}.`, { priority: 'high', valence: -0.6, tell: `${n.name} tried to ${A.title} but ${reason}` });
    } else {
      this.stats.gaveup++;
      this.talk.mem(n, `Gave up trying to ${A.title}. ${reason[0]?.toUpperCase() || ''}${reason.slice(1)}.`, { priority: 'low', valence: -0.3, tell: `${n.name} has given up trying to ${A.title}` });
      if (S.rngFor(n, 69)() < 0.25) this.talk.post(n, `Right, that's it, I'm giving up on trying to ${A.title}. ${reason[0]?.toUpperCase() || ''}${reason.slice(1)}.`);
    }
    S.log('ambition', `${n.name} ${result === 'done' ? 'managed to' : result === 'failed' ? 'failed to' : 'gave up trying to'} ${A.title}${reason ? `: ${reason}` : ''}${note ? ` (${note})` : ''}`, { npc: n.id, id: A.id });
    S.emit('lives:ambition', { npcId: n.id, npc: n.id, id: A.id, stage: result === 'done' ? 'done' : result, result, reason, note, text: `${n.name} ${result === 'done' ? 'managed to' : result === 'failed' ? 'tried and failed to' : 'gave up trying to'} ${A.title}${note && result === 'done' ? ` (${note})` : reason && result !== 'done' ? `: ${reason}` : ''}` });
  }
  // ── progress ──────────────────────────────────────────────
  progress(A) { const st = AMBITIONS[A.id].steps, w = (s) => Math.max(1, s.n); let tot = 0, got = 0; st.forEach((s, i) => { tot += w(s); if (i < A.step) got += w(s); else if (i === A.step) got += Math.min(A.cnt, s.n); }); A.progress = +(got / tot).toFixed(3); return A.progress; }
  stage(A) { return A.stuck ? 'stuck' : A.will < 0.25 ? 'wavering' : A.progress < 0.15 ? 'starting' : A.progress > 0.7 ? 'nearly there' : 'working on it'; }
  advance(n, A) {
    const c = AMBITIONS[A.id], st = c.steps[A.step];
    const said = this.act.milestone(n, A, st);
    A.step++; A.cnt = 0; A.pending = false; A.stuck = 0; A.stuckWhy = ''; this.progress(A);
    if (A.step >= c.steps.length) return this.finish(n, A, 'done', '', A.data.note || '');
    this.S.emit('lives:ambition', { npcId: n.id, npc: n.id, id: A.id, stage: c.steps[A.step].k, result: null, step: st.k, ...(said ? { text: `${n.name}: "${said}"` } : {}) });
  }
  stepDone(n, A) { const st = AMBITIONS[A.id].steps[A.step]; if (!st) return; if (st.hook) this.apply(n, A, this.act.run(st.hook, n, A)); else this.advance(n, A); }
  apply(n, A, res) {
    if (!res || this.by.get(n.id) !== A) return; const k = typeof res === 'string' ? res : res.r; const why = res.why || '';
    if (k === 'done') this.advance(n, A);
    else if (k === 'wait') { A.pending = true; if (why) A.waitWhy = why; }
    else if (k === 'stuck') { A.pending = true; A.stuck++; A.stuckWhy = why || A.stuckWhy; }
    else if (k === 'again') { A.pending = false; A.cnt = Math.max(0, AMBITIONS[A.id].steps[A.step].n - 1); }
    else if (k === 'fail') this.finish(n, A, 'failed', why || 'it didn\'t work out');
    else if (k === 'gaveup') this.finish(n, A, 'gaveup', why || 'lost heart');
    this.progress(A);
  }
  // ── the day ───────────────────────────────────────────────
  careerEnded(A) {
    if(A.id!=='promotion'&&A.id!=='newjob')return false;
    const n=this.npc(A.npc),result=careerResult(this.S.ctx,n,A);
    if(!result)return false;
    this.finish(n,A,...result);
    return true;
  }
  newDay(first) {
    const S = this.S, day = S.day(); this.joints.clear();
    for (const A of [...this.by.values()]) {
      const n = this.npc(A.npc); if (!n) { this.by.delete(A.npc); continue; }
      if(this.careerEnded(A))continue;
      if (!first && A.sess && A.sess.day < day && !A.sess.done) this.resolve(n, A);
      if (!first) this.daily(n, A);
    }
    for (const [id, H] of this.hab) if (H.sess && H.sess.day < day && !H.sess.done) { const n = this.npc(id); if (n) this.resolve(n, H); }
    if (!first) { this.recruit(); this.civic(); this.pensions(); }
    for (const A of this.by.values()) { const n = this.npc(A.npc); if (n) A.sess = this.decide(n, A); }
  }
  daily(n, A) {
    const S = this.S, c = AMBITIONS[A.id], st = c.steps[A.step], L = n.life, day = S.day(), r = S.rngFor(n, 73);
    if (st && (A.pending || (st.n === 0 && st.hook) || (A.cnt >= st.n && st.hook))) { this.apply(n, A, this.act.run(st.hook, n, A)); if (this.by.get(n.id) !== A) return; }
    A.will = Math.max(0.02, Math.min(1, A.will + (A.base - A.will) * 0.04 - c.grind * 0.011 - (L.dayMood === 'bad' ? 0.02 : 0) - ((n.needs?.stress ?? 0) > 0.65 ? 0.015 : 0) + (L.dayMood === 'good' ? 0.01 : 0)));
    A.log = A.log.filter((e) => e[0] > day - 8); A.week = { done: A.log.filter((e) => e[1] === 1).length, missed: A.log.filter((e) => e[1] === 0).length };
    const days = day - A.started, quit = () => c.quit[Math.floor(r() * c.quit.length)];
    if (A.will < 0.16 && A.streak + Math.min(2, A.skips) >= 3) return this.finish(n, A, 'gaveup', quit());
    if (A.stuck >= 6 && !A.helped) return this.finish(n, A, 'gaveup', A.stuckWhy || quit());
    if (days > c.days * 1.8) return this.finish(n, A, 'gaveup', `it's dragged on for weeks: ${quit()}`);
    if (days > c.days && A.progress < 0.3 && r() < 0.15) return this.finish(n, A, 'gaveup', quit());
    if (A.will < 0.3 && !A.wobble) { A.wobble = day; this.talk.mem(n, `Not sure I can be bothered trying to ${A.title} any more.`, { valence: -0.3, key: `amb:${A.id}:wobble` }); }
    if (A.will > 0.45) A.wobble = 0;
    A.skips = Math.max(0, A.skips - 0.25);
  }
  recruit() {
    const S = this.S, pool = this.eligible(), share = this.by.size / Math.max(1, pool.length), day = S.day();
    const p = 0.05 * Math.max(0, Math.min(2.5, (0.34 - share) / 0.1 + 0.5)); let k = 0;
    for (const n of pool) {
      if (k >= 5) break; if (this.by.has(n.id) || (this.next.get(n.id) || 0) > day || n.life.hospital || n.life.dead || S.ctx.justice?.isHeld(n.id) || this.queue.some((q) => q.n === n)) continue;
      if (S.rngFor(n, 75)() > p * (n.age < 18 ? 0.5 : n.age > 78 ? 0.5 : 1)) continue;
      const menu = this.menu(n).map(([id]) => id); if (!menu.length) { this.rest(n, 7); continue; }
      k++; if (this.talk.canAsk()) this.queue.push({ n, menu, t: S.now() }); else this.chooseRules(n, menu);
    }
  }
  // ECON pays the daily state pension by jobKey (econ/catalog.js STIPENDS: retired £32, hospicevol/lifeboatvol £14), so a
  // pensioner who took a volunteer post would lose it: LIVES pays the pension on top of the volunteer stipend.
  pensions() { const E = this.E; if (!E) return; for (const n of this.S.list) if (n.life?.pensioner && n.jobKey !== 'retired' && JOBS[n.jobKey]?.volunteer) { if(E.pensions)E.pensions.pay(n);else E.pay('outside', n.id, PENSION, 'pension'); } }
  // TOWN opens nominations or starts a project: the likeliest people take it up (so an election has candidates)
  civic() {
    const S = this.S, T = S.ctx.town; if (!T) return; let open = false, proj = null;
    try { open = !!T.election?.nominationsOpen?.(); proj = T.projects?.current?.(); } catch {}
    const want = (id, k) => {
      const have = [...this.by.values()].filter((A) => A.id === id).length; if (have >= k) return;
      const c = AMBITIONS[id], pool = this.eligible().filter((n) => !this.by.has(n.id) && !n.life.hospital && n.age >= c.ages[0] && n.age <= c.ages[1] && !(this.past.get(n.id) || []).some((p) => p.id === id && S.day() - p.day < 20));
      const ranked = pool.map((n) => [n, c.w(this.info(n)) * (0.7 + S.rngFor(n, 87)() * 0.6)]).filter(([, w]) => w > 0.45).sort((a, b) => b[1] - a[1]);
      for (const [n] of ranked.slice(0, k - have)) this.start(n, id, null, 'rules');
    };
    if (open) want('mayor', 2); if (proj) want('project', 3);
  }
  // will they do a session today? (and which) → the session record, placed by planned()
  decide(n, A) {
    const S = this.S, day = S.day(), c = AMBITIONS[A.id], st = c.steps[A.step], L = n.life, T = L.today || {};
    if (A.sess?.day === day) return A.sess;
    if (!st || !st.s || A.cnt >= st.n || A.pending) return null;
    if (T.sick || T.patient || T.holiday || T.caring || L.hospital) return null;
    const wd = S.wd(); if (st.wd === 'market' ? !this.marketDay(wd) : Array.isArray(st.wd) && !st.wd.includes(wd)) return null;
    const ks = st.s.split('|'), o = offOn(S, n, day), shift = o.works ? o.shift : null;
    const order = ks.map((_, i) => ks[(A.sessions + i) % ks.length]), k = order.find((x) => feasible(SESSIONS[x] || {}, shift));
    if (!k) { A.owed = Math.min(3, (A.owed || 0) + 0.5); return null; } // not on a working day like this: the weekend, then
    const r = S.rngFor(n, 71), rate = st.wd ? 0.92 : c.perWeek / 7, free = !!(T.dayOff || !JOBS[n.jobKey]?.shift || wd >= 5);
    const p = rate * (0.35 + A.will * 0.9) * (free ? 1.2 : 0.9) * (L.dayMood === 'good' ? 1.15 : L.dayMood === 'bad' ? 0.7 : 1) * (A.boost ? 1.4 : 1) * (1 + (A.owed || 0) * 0.5);
    const meant = r() < rate * 1.1;
    if (r() >= p) { if (meant && !st.wd) { A.skips++; this.stats.skipped++; if (r() < 0.3) this.talk.mem(n, `Meant to do something towards trying to ${A.title} today. Didn't.`, { valence: -0.2, key: `amb:${A.id}:skip` }); } return null; }
    A.owed = 0;
    return { day, k, placed: false, here: 0, done: false };
  }
  // after the npc module (re)made someone's plan: put today's session in their free time
  planned(n) {
    const A = this.by.get(n.id); if (A) this.place(n, A);
    const J = this.joints.get(n.id); if (J && J.s.day === this.S.day() && !J.s.done && this.by.get(J.A.npc) === J.A) this.restore(n, J.A, J.s, this.npc(J.A.npc)?.first, J.A.npc); // the other half of a date
    if (n.life?.stall && (!A || !A.sess) && this.marketDay()) this.act.stallHabit(n);
  }
  place(n, A) {
    const S = this.S, s = A.sess; if (!s || s.done || s.day !== S.day() || !n.plan) return;
    if (s.k === 'dry') { const res = s.dry === 'held' ? dryEvening(S, n, 1, () => 0) : dryEvening(S, n, A.will, S.rngFor(n, 77)); if (!s.dry || s.dry === 'none') s.dry = res; s.placed = s.dry !== 'none'; s.s = 0; s.e = 23.5; return; }
    const joint = AMBITIONS[A.id].steps[A.step]?.joint;
    if (s.placed) return this.restore(n, A, s, joint ? this.npc(A.data.target)?.first : null, joint ? A.data.target : null);
    if (joint) { s.deferJoint = true; return; } // placed on the next clock tick, once both plans are today's
    const sp = this.spec(n, A, s); if (!sp) return;
    const at = placeOne(S, n, sp, A.id, S.rngFor(n, 79)());
    if (at) Object.assign(s, { placed: true, s: at.s, e: at.e, place: at.place, len: at.len || sp.len }); else s.noRoom = true;
  }
  placeJoint(n, A, s) {
    s.deferJoint = false; const o = this.npc(A.data.target), T = o?.life?.today || {};
    if (!o?.plan || T.sick || T.holiday || T.patient || o.life?.hospital) { s.noRoom = true; return; }
    const sp = this.spec(n, A, s), at = sp && placeJoint(this.S, n, o, sp, A.id, o.first, n.first, this.S.rngFor(n, 79)());
    if (at) { Object.assign(s, { placed: true, s: at.s, e: at.e, place: at.place, len: sp.len }); this.joints.set(o.id, { A, s }); } else s.noRoom = true;
  }
  // a replan (anyone's: phones, food, a cover shift, the midnight plan) wiped the block: put it back if that time is still free
  restore(n, A, s, withName, withId) {
    const h = this.S.hour(); if (!n.plan || s.e <= h + 0.1) return;
    if (n.plan.some((b) => b.amb === A.id && b.e > Math.max(h, s.s) && b.s < s.e)) return;
    const from = Math.max(s.s, h + 0.02); if (s.e - from < 0.2) return;
    if (!freeWindows(n.plan, from, s.e).some(([a, b]) => a <= from + 0.01 && b >= s.e - 0.01)) return; // something else has that time now
    let sp = this.spec(n, A, s); if (!sp) return; if (s.place === n.home && sp.kind !== 'home') sp = { ...sp, kind: 'home', act: 'amb', text: sp.altHome || sp.act };
    put(this.S, n, from, s.e, withName ? { ...sp, text: withName } : sp, s.place, A.id, withId);
  }
  spec(n, A, s) { const base = SESSIONS[s.k]; if (!base) return null; return this.act.adjust(n, A, s.k, { ...base }); }
  // ── the clock (every 10 game minutes, from Lives.slotTick) ──
  tick(slot) {
    const S = this.S, h = S.hour(), day = S.day();
    const each = (A) => {
      const s = A.sess; if (!s || s.done || s.day !== day) return; const n = this.npc(A.npc); if (!n) return;
      if (s.deferJoint && !s.placed) this.placeJoint(n, A, s);
      if (!s.placed) { if (h > 23.4) this.resolve(n, A); return; }
      if (h >= s.s && h < s.e) {
        const shared = S.ctx.town?.memories && ['date','meet'].includes(s.k);
        if (shared && (S.ff || !S.ctx.town.memories.together(n,this.npc(A.data.target),s.place))) return;
        if(A.id==='stall'&&(S.ff||s.k==='stall'&&S.ctx.town?.market?.seller(S.ctx.town?.market?.of(n))!==n))return;
        if (this.present(n, s)) {
          s.here += 10;
          if (shared && s.here===20) S.ctx.town.memories.meeting(n,this.npc(A.data.target),s.k==='date'?'date':'outing',s.place,!A.cnt);
          if (!s.started) { s.started = true; this.act.begin(n, A, s); } this.act.during(n, A, s);
        }
        const P = S.ctx.player?.position; if (!S.ff && P && !S.ctx.time.paused && n.position && Math.hypot(P.x - n.position.x, P.z - n.position.z) < 9) s.company = true;
      } else if (h >= s.e) this.resolve(n, A);
    };
    for (const A of this.by.values()) if(!this.careerEnded(A))each(A);
    for (const H of this.hab.values()) each(H);
    if (slot % 6 === 0) { this.talk.flush(this.queue); for (let i = this.queue.length - 1; i >= 0; i--) if (S.now() - this.queue[i].t > 5400) { const q = this.queue.splice(i, 1)[0]; this.chooseRules(q.n, q.menu); } }
  }
  present(n, s) {
    if (this.S.ff || n.at === s.place) return true;
    if (!OUT.has(s.place) || !n.position) return false;
    const p = this.S.ctx.layout.place?.(s.place) || (this.S.ctx.layout.OUTDOOR_PLACES || []).find((q) => q.id === s.place); const q = p?.center || p;
    return !!q && Math.hypot(q.x - n.position.x, q.z - n.position.z) < Math.max(45, ((p.w || 0) + (p.d || 0)) / 2);
  }
  resolve(n, A) {
    const s = A.sess; if (!s || s.done) return; s.done = true;
    if (A.habit) return this.act.habitDone(n, A, s);
    const day = this.S.day();
    if (!s.placed) { if (s.noRoom) { missedAmbition(this,n,A,s,'schedule'); A.noTime++; this.stats.noTime++; } return; }
    const ok = s.k === 'dry' ? s.dry === 'held' : s.here >= Math.max(15, (s.len || 1) * 60 * 0.35);
    A.log.push([s.day ?? day, ok ? 1 : 0]);
    if (ok) this.sessionDone(n, A, s); else this.missedOne(n, A, s);
  }
  sessionDone(n, A, s) {
    if (!this.act.pay(n, A, s)) return this.missedOne(n, A, s, true);
    const c = AMBITIONS[A.id], st = c.steps[A.step];
    completedAmbition(this,n,A);
    A.cnt++; A.sessions++; A.streak = 0; this.stats.sessions++;
    A.will = Math.min(1, A.will + 0.035 + (s.company ? 0.06 : 0) + (A.boost ? 0.02 : 0)); A.boost = 0;
    if (s.company) { this.talk.mem(n, `The stranger came along while I was working on trying to ${A.title}. Made all the difference.`, { about: ['player', n.id], valence: 0.5, key: `amb:${A.id}:company` }); n.relationshipWithPlayer = Math.min(100, (n.relationshipWithPlayer || 0) + 1); }
    this.act.effect(n, A, s);
    if (this.by.get(n.id) !== A) return;
    this.progress(A);
    if (st && A.cnt >= st.n) this.stepDone(n, A);
  }
  missedOne(n, A, s, cantPay = false) {
    missedAmbition(this,n,A,s,cantPay?'funds':'missed');
    A.missed++; A.streak++; this.stats.missed++; A.will = Math.max(0.02, A.will - 0.04 * AMBITIONS[A.id].grind);
    if (cantPay) { A.stuck++; A.stuckWhy = 'short of money'; }
    if (this.S.rngFor(n, 81)() < 0.5) this.talk.mem(n, cantPay ? `Couldn't afford it this time. Trying to ${A.title} costs money I haven't got.` : `Didn't really get anywhere today with trying to ${A.title}.`, { valence: -0.25, key: `amb:${A.id}:miss` });
  }
  // ── the player ────────────────────────────────────────────
  encourage(id, by = 0.15, how = 'api') {
    const n = typeof id === 'string' ? this.npc(id) : id, A = n && this.by.get(n.id); if (!A) return { ok: false };
    A.will = clamp01(A.will + by); A.enc += by; n.relationshipWithPlayer = Math.max(-100, Math.min(100, (n.relationshipWithPlayer || 0) + (by > 0 ? 2 : -3)));
    if (by > 0) { this.stats.encouraged++; A.boost = 1; if (by >= 0.1) A.helped = true; if (A.stuck) A.stuck = Math.max(0, A.stuck - 2); this.talk.mem(n, `The stranger told me to keep going with trying to ${A.title}. That was kind.`, { about: ['player', n.id], valence: 0.5, key: `amb:${A.id}:enc` }); }
    else { this.stats.discouraged++; this.talk.mem(n, `The stranger thinks trying to ${A.title} is a waste of time. Maybe they're right.`, { about: ['player', n.id], valence: -0.5, priority: 'high' }); if (A.will < 0.2) this.finish(n, A, 'gaveup', 'the stranger talked me out of it'); }
    this.S.log('ambition', `${n.name}: the stranger ${by > 0 ? 'encouraged' : 'discouraged'} them (${how}), will ${A.will.toFixed(2)}`, { npc: n.id });
    return { ok: true, will: +A.will.toFixed(2) };
  }
  help(id, kind = 'money', amount = 20) {
    const n = typeof id === 'string' ? this.npc(id) : id, A = n && this.by.get(n.id); if (!A) return { ok: false };
    if (kind === 'money') {
      const paid = this.E?.pay?.('player', n.id, amount, 'gift') || 0; if (!paid) return { ok: false, reason: 'no money moved' };
      A.data.gifted = (A.data.gifted || 0) + paid; A.helped = true; if (/money/.test(A.stuckWhy)) { A.stuck = 0; A.stuckWhy = ''; }
      this.talk.mem(n, `The stranger gave me £${paid} towards trying to ${A.title}. I couldn't believe it.`, { about: ['player', n.id], valence: 0.8, priority: 'high' });
      n.relationshipWithPlayer = Math.min(100, (n.relationshipWithPlayer || 0) + 5); A.will = clamp01(A.will + 0.1);
      if (A.pending) this.apply(n, A, this.act.run(AMBITIONS[A.id].steps[A.step].hook, n, A));
      return { ok: true, paid };
    }
    if (kind === 'company') { A.boost = 1; A.will = clamp01(A.will + 0.05); return { ok: true }; }
    return { ok: false };
  }
  setUp(id, otherId) { const n = this.npc(id), A = n && this.by.get(n.id), o = this.npc(otherId); if (!A || !o || !['love', 'friend'].includes(A.id)) return { ok: false }; A.data.setup = o.id; A.helped = true; if (A.pending) this.apply(n, A, this.act.run(AMBITIONS[A.id].steps[A.step].hook, n, A)); return { ok: true, target: A.data.target || null }; }
  // ── views ─────────────────────────────────────────────────
  of(id) {
    const n = typeof id === 'string' ? this.npc(id) : id, A = n && this.by.get(n.id); if (!A) return null; const c = AMBITIONS[A.id];
    return { id: A.id, npc: n.id, name: n.name, title: A.title, why: A.why, src: A.src, stage: this.stage(A), progress: A.progress, startedDay: A.started, will: +A.will.toFixed(2), stuck: A.stuck ? A.stuckWhy : null,
      steps: c.steps.map((s, i) => ({ k: s.k, n: s.n, done: i < A.step ? s.n : i === A.step ? A.cnt : 0, complete: i < A.step })), sessions: A.sessions, missed: A.missed, skipped: Math.round(A.skips), noTime: A.noTime,
      claimed: this.talk.claim(A), claimedProgress: +this.talk.claimed(A).toFixed(2), actual: this.talk.fact(n, A), overclaims: this.talk.overclaims(A), today: A.sess ? { k: A.sess.k, s: A.sess.s, e: A.sess.e, at: A.sess.placed && A.sess.s != null ? `${fmtHour(A.sess.s)}-${fmtHour(A.sess.e)}` : null, place: A.sess.place, placed: A.sess.placed, done: A.sess.done } : null, data: { ...A.data } };
  }
  list() { return [...this.by.keys()].map((id) => this.of(id)).filter(Boolean); }
  serialize() {
    const by = {}; for (const [id, A] of this.by) { const { sess, ...rest } = A; by[id] = { ...rest, sess: sess && sess.day === this.S.day() ? sess : null }; }
    const adoptions = this.S.list.filter(n=>n.__dog?.adopted && !n.__dog.pursuitInactive).map(n=>[n.id,n.__dog.name]);
    return { v: 1, by, adoptions, past: Object.fromEntries(this.past), next: Object.fromEntries(this.next), stall: Object.fromEntries(this.S.list.filter((n) => n.life?.stall).map((n) => [n.id, n.life.stall])), sweet: Object.fromEntries(this.S.list.filter((n) => n.life?.sweetheart).map((n) => [n.id, n.life.sweetheart])), pens: this.S.list.filter((n) => n.life?.pensioner).map((n) => n.id), stats: this.stats };
  }
  load(d) {
    this.queue.length=0;
    this.talk.inflight=false;
    this.talk.generation=(this.talk.generation||0)+1;
    if (!d || d.v !== 1) return; this.by.clear(); this.hab.clear();
    for (const [id, A] of Object.entries(d.by || {})) if (this.npc(id) && AMBITIONS[A.id]) this.by.set(id, A);
    const adopted = new Map(d.adoptions || []);
    for (const n of this.S.list) {
      if (n.__dog?.adopted && !adopted.has(n.id)) {
        n.dogOwner=false;
        n.__dog.hidden=n.__dog.pursuitInactive=true;
      }
      if (adopted.has(n.id)) this.act.restoreDog(n,adopted.get(n.id));
    }
    this.past = new Map(Object.entries(d.past || {})); this.next = new Map(Object.entries(d.next || {}));
    for (const [id, st] of Object.entries(d.stall || {})) { const n = this.npc(id); if (n?.life) n.life.stall = st; }
    for (const [id, o] of Object.entries(d.sweet || {})) { const n = this.npc(id); if (n?.life) n.life.sweetheart = o; }
    for (const id of d.pens || []) { const n = this.npc(id); if (n?.life) n.life.pensioner = true; }
    Object.assign(this.stats, d.stats || {});
  }
}
