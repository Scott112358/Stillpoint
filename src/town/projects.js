import { villageText } from '../core/village-name.js';
// Town projects: a new one about every PROJECT_EVERY game days (sooner with a big festival budget), running 5-8 days
// through stages (idea → roles → planning → day → aftermath → done). Each project has an agenda of timed steps
// (project-steps.js runs them); it moves real money through ctx.econ (the Community Fund account), sends people
// to meetings and to the day itself (attend.js), puts posters and stalls up (props.js), and is remembered.
import { TEMPLATES_A } from './templates.js';
import { TEMPLATES_B, GENERIC_TWISTS } from './templates2.js';
import { roleScore } from './members.js';
import { STEPS, DAY_TWISTS } from './project-steps.js';
import { OUTDOOR, money } from './util.js';

export const TEMPLATES = [...TEMPLATES_A, ...TEMPLATES_B];
export const TPL = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));
export const TUNE = { every: 14, everyBig: 10, everyCut: 18, firstDelayH: 2.5, fund: 'townfund' };
const STAGES = ['idea', 'roles', 'planning', 'day', 'aftermath', 'done'];

export class Projects {
  constructor(T) { this.T = T; this.U = T.U; this.R = T.R; this.cur = null; this.hist = []; this.runs = {}; this.nextAt = 0; this.seq = 0; this.stats = { started: 0, steps: 0 }; }
  init() { if (!this.nextAt) this.nextAt = this.U.now() + TUNE.firstDelayH * 3600; this.openFund(); }
  openFund() { try { const L = this.U.ctx.debug?.econ?.E?.ledger; if (L?.open && !L.acc.has(TUNE.fund)) L.open(TUNE.fund, 'org', villageText('Merrowby Community Fund'), 0); } catch {} }
  tpl(id) { return TPL[id] || null; }
  templates() { return TEMPLATES.map((t) => ({ id: t.id, title: t.title, cause: t.cause, kind: t.kind, venues: t.venues.map(([v]) => v) })); }
  every() { const f = this.T.policy.get('festival'); return f === 'big' ? TUNE.everyBig : f === 'cut' ? TUNE.everyCut : TUNE.every; }
  // ── starting one ──
  pickTemplate() {
    const recent = this.hist.slice(-4).map((h) => h.template), R = this.R;
    const c = TEMPLATES.filter((t) => !recent.includes(t.id));
    return c[Math.floor(R() * c.length)] || TEMPLATES[0];
  }
  pickRole(role, tpl, not, pool) {
    const U = this.U, recentOrg = this.hist.slice(-3).map((h) => h.organiser);
    let best = null, bs = -1e9;
    for (const id of pool) {
      if (not.includes(id)) continue; const n = U.npc(id); if (!n || (n.age ?? 30) < 18) continue;
      let s = roleScore(U, n, role, tpl, this.R); if (role === 'organiser' && recentOrg.includes(id)) s -= 2;
      if (s > bs) { bs = s; best = id; }
    }
    return best;
  }
  start(tplId = null, opts = {}) {
    if (this.cur && this.cur.stage !== 'done') return null;
    const U = this.U, R = this.R, tpl = TPL[tplId] || this.pickTemplate(); const pool = this.T.chat.ids;
    const organiser = this.pickRole('organiser', tpl, [], pool); if (!organiser) return null;
    const w = tpl.venues.reduce((a, [, k]) => a + k, 0); let r = R() * w, venue = tpl.venues[0][0]; for (const [v, k] of tpl.venues) { r -= k; if (r <= 0) { venue = v; break; } }
    const today = U.day(); let len = tpl.len[0] + Math.floor(R() * (tpl.len[1] - tpl.len[0] + 1)); if (opts.len != null) len = opts.len;
    let dayOf = today + len;
    if (tpl.weekend && opts.len == null) { for (let k = 0; k < 4 && ![5, 6].includes(U.wd(dayOf)); k++) dayOf++; }
    const fest = this.T.policy.get('festival'), big = fest === 'big' ? 1.25 : fest === 'cut' ? 0.85 : 1;
    const rr = ([a, b], step) => Math.round((a + R() * (b - a)) * big / step) * step;
    const start = tpl.at[0] + (R() < 0.4 ? 0.5 : 0), dur = tpl.at[1];
    const promise = tpl.promise ? { item: tpl.promise[0], n: Math.round(tpl.promise[1] + R() * (tpl.promise[2] - tpl.promise[1])), got: null } : null;
    const twists = [tpl.twists[Math.floor(R() * tpl.twists.length)]]; if (R() < 0.3) { const g = GENERIC_TWISTS.filter((x) => x !== 'sick' && !twists.includes(x)); twists.push(g[Math.floor(R() * g.length)]); }
    const id = `p${++this.seq}`;
    const p = this.cur = {
      id, template: tpl.id, title: tpl.title, cause: tpl.cause, kind: tpl.kind, stage: 'idea', organiser, lead: organiser, venue, venue0: venue,
      startedDay: today, dayOf, start, dur, target: { money: rr(tpl.target.money, 10), people: rr(tpl.target.people, 1), sigs: tpl.target.sigs ? rr(tpl.target.sigs, 5) : 0 },
      raised: 0, donors: {}, sigs: 0, signed: [], roles: {}, helpers: [], promise, twists, fired: [], invited: [], present: [], paidIn: [], meeting: null,
      awareness: 0.55, momentum: 0, rained: false, player: { role: null, tasks: [], did: [], donated: 0, attended: false, undermined: 0 }, log: [], agenda: [], result: null,
    };
    this.plan(p, opts.now);
    this.stats.started++;
    this.emit(p);
    return this.current();
  }
  // the timed steps, in game seconds
  plan(p, now = false) {
    const U = this.U, R = this.R, t0 = U.now(), at = (d, h) => U.at(d, h), add = (step, ws, extra = {}) => p.agenda.push({ step, at: Math.max(t0, ws), done: false, ...extra });
    const h0 = U.hour(), lateDay = h0 > 20;
    add('float', t0 + (now ? 0 : 300));
    add('react', t0 + 1800 + R() * 3600);
    const rolesAt = lateDay ? at(p.startedDay + 1, 9.5) : t0 + 3 * 3600 + R() * 3600; add('roles', rolesAt);
    const d1 = Math.min(p.dayOf - 1, U.dayOf(rolesAt) + (U.hourOf(rolesAt) > 16 ? 1 : 0));
    add('posters', Math.max(rolesAt + 2 * 3600, at(d1, 10.5 + R())));
    for (let d = p.startedDay; d < p.dayOf; d++) for (const h of [12 + R() * 2, 18.5 + R() * 1.5]) if (at(d, h) > rolesAt + 1800) add('fund', at(d, h));
    const md = Math.max(d1, p.dayOf - 2); p.meeting = { day: md, h: 19, place: this.meetingPlace(p, md), n: 0, ids: [] };
    add('meetingCall', at(md, 7)); add('meetingEnd', at(md, 20.6));
    for (const tw of p.twists) { const day = DAY_TWISTS.has(tw); add('twist', day ? at(p.dayOf, p.start + p.dur * (0.3 + R() * 0.4)) : at(Math.min(p.dayOf - 1, p.startedDay + 1 + Math.floor(R() * Math.max(1, p.dayOf - p.startedDay - 1))), 9 + R() * 11), { twist: tw }); }
    add('nudge', at(Math.min(p.dayOf - 1, p.startedDay + 3), 11 + R() * 6));
    add('eve', at(p.dayOf - 1, 20 + R()));
    add('setup', at(p.dayOf, Math.min(5.5, p.start - 1)));
    add('dayStart', at(p.dayOf, p.start)); add('dayMid', at(p.dayOf, p.start + p.dur * 0.5)); add('dayEnd', at(p.dayOf, p.start + p.dur));
    add('thanks', at(p.dayOf + 1, 10 + R())); add('close', at(p.dayOf + 1, 16));
    p.agenda.sort((a, b) => a.at - b.at);
  }
  meetingPlace(p, day) {
    const wd = this.U.wd(day), v = p.venue;
    if (['pub', 'church'].includes(v)) return v; if (v === 'townhall' && wd < 5) return 'townhall';
    return wd === 6 ? 'pub' : this.R() < 0.6 ? 'pub' : 'church';
  }
  // ── running ──
  tick() {
    const U = this.U, now = U.now(), p = this.cur;
    if (!p) { if (now >= this.nextAt && U.hour() > 8 && U.hour() < 20) this.start(); return; }
    let k = 0;
    for (const a of p.agenda) { if (a.done || a.at > now) continue; if (k++ > 3) break; this.run(p, a); if (this.cur !== p) return; }
    if (p.stage === 'day') STEPS.watch(this, p);
  }
  run(p, a) {
    a.done = true; this.stats.steps++;
    try { STEPS[a.step]?.(this, p, a); } catch (e) { console.warn('[town] project step', a.step, e); }
  }
  // debug: the next pending step now
  advance() {
    const p = this.cur; if (!p) { this.nextAt = this.U.now(); this.start(); return this.current(); }
    const a = p.agenda.find((x) => !x.done); if (!a) return this.current();
    const isDay = U_DAYSTEP.has(a.step) && (a.step !== 'twist' || DAY_TWISTS.has(a.twist));
    if (isDay && a.at > this.U.now() && p.dayOf !== this.U.day()) this.rebaseDay(p, this.U.hour() + (a.step === 'setup' ? 0.5 : 0));
    this.run(p, a); return this.current();
  }
  // debug: hold the day today, starting at `start` (planning steps still pending run first; the meeting is skipped)
  rebaseDay(p, start) {
    const U = this.U, now = U.now(); p.dayOf = U.day(); p.start = start; p.dur = Math.max(0.8, Math.min(p.dur, 23.8 - start));
    const at = (h) => U.at(p.dayOf, h);
    for (const b of p.agenda) {
      if (b.done) continue;
      if (b.step === 'meetingCall' || b.step === 'meetingEnd') { b.done = true; continue; }
      if (b.step === 'setup') b.at = now; else if (b.step === 'dayStart') b.at = at(start); else if (b.step === 'dayMid') b.at = at(start + p.dur * 0.5);
      else if (b.step === 'dayEnd') b.at = at(start + p.dur); else if (b.step === 'twist' && DAY_TWISTS.has(b.twist)) b.at = at(start + p.dur * 0.4);
      else if (b.step === 'thanks') b.at = U.at(p.dayOf + 1, 10); else if (b.step === 'close') b.at = U.at(p.dayOf + 1, 16); else b.at = now;
    }
    p.agenda.sort((a, b) => a.at - b.at);
  }
  setStage(p, s) { if (p.stage === s) return; p.stage = s; this.emit(p); }
  emit(p) {
    const U = this.U, o = U.name(p.lead), v = U.placeName(p.venue);
    const text = p.stage === 'idea' ? `${o} floated a ${p.title} in the community chat, for ${p.cause}` : p.stage === 'roles' ? `Volunteers came forward for the ${p.title}` : p.stage === 'day' ? `The ${p.title} at ${v}` : p.stage === 'aftermath' && p.result ? `The ${p.title} at ${v} ${p.result.good ? 'was a success' : 'fell short'}: ${money(p.raised)} raised, ${p.present.length} turned up` : null;
    U.ctx.bus.emit('town:project', { id: p.id, template: p.template, stage: p.stage, title: p.title, text, npc: p.lead, venue: p.venue, organiser: p.lead, raised: p.raised, target: p.target, dayOf: p.dayOf, result: p.result });
  }
  log(p, text) { p.log.push({ t: this.U.now(), text }); if (p.log.length > 40) p.log.shift(); }
  // ── money ──
  give(p, from, amount, why = 'donation') {
    const U = this.U; const got = U.pay(from, TUNE.fund, amount, `${why}: ${p.title}`); if (!got) return 0;
    p.raised = Math.round((p.raised + got) * 100) / 100; p.donors[from] = Math.round(((p.donors[from] || 0) + got) * 100) / 100;
    if (from === 'player') { p.player.donated += got; p.player.did.push('donated'); }
    return got;
  }
  // ── reading ──
  public(p) {
    if (!p) return null; const U = this.U, tpl = TPL[p.template];
    const roles = Object.fromEntries(Object.entries(p.roles).map(([k, id]) => [k, { id, name: U.name(id) }]));
    return { id: p.id, template: p.template, title: p.title, cause: p.cause, kind: p.kind, stage: p.stage, organiser: { id: p.lead, name: U.name(p.lead) }, founder: p.organiser, roles, helpers: p.helpers.map((id) => ({ id, name: U.name(id) })),
      venue: p.venue, venueName: U.placeName(p.venue), outdoor: OUTDOOR.has(p.venue), dayOf: p.dayOf, startsAt: U.at(p.dayOf, p.start), endsAt: U.at(p.dayOf, p.start + p.dur), when: U.when(U.at(p.dayOf, p.start)),
      target: { ...p.target }, raised: p.raised, raisedText: money(p.raised), signatures: p.sigs, invited: p.invited.length, present: p.present.length, twists: p.fired.slice(), promise: p.promise ? { ...p.promise } : null,
      meeting: p.meeting ? { day: p.meeting.day, h: p.meeting.h, place: p.meeting.place, placeName: U.placeName(p.meeting.place), n: p.meeting.n } : null,
      player: { ...p.player, tasks: p.player.tasks.map((t) => ({ ...t })) }, result: p.result, glyph: tpl?.glyph, col: tpl?.col, log: p.log.slice(-8) };
  }
  current() { return this.public(this.cur); }
  // an NPC joins the current project as a helper (lives/ambitions.js "help with the town project"); true if they're on it
  addHelper(npcId) { const p = this.cur; if (!p || !npcId || !['idea', 'roles', 'planning', 'day'].includes(p.stage) || !this.U.npc(npcId)) return false; if (p.lead !== npcId && !p.helpers.includes(npcId) && !Object.values(p.roles).includes(npcId)) p.helpers.push(npcId); return true; }
  history(n = 10) { return this.hist.slice(-n); }
  lastRun(tplId) { const r = this.runs[tplId]; return r?.length ? r[r.length - 1] : null; }
  finish(p) {
    const U = this.U; this.setStage(p, 'done');
    this.hist.push({ id: p.id, template: p.template, title: p.title, day: p.dayOf, organiser: p.organiser, lead: p.lead, venue: p.venue, raised: p.raised, present: p.present.length, result: p.result?.grade, text: p.result?.text, player: p.player.did.slice(0, 6) }); if (this.hist.length > 40) this.hist.shift();
    this.cur = null; this.nextAt = U.now() + this.every() * 86400 * (0.85 + this.R() * 0.3);
    this.T.props?.clearProject?.();
  }
  serialize() { return { cur: this.cur, hist: this.hist, runs: this.runs, nextAt: this.nextAt, seq: this.seq }; }
  load(d) { if (!d) return; this.cur = d.cur || null; this.hist = d.hist || []; this.runs = d.runs || {}; this.nextAt = d.nextAt || this.nextAt; this.seq = d.seq || 0; this.T.props?.syncProject?.(this.cur); }
}
const U_DAYSTEP = new Set(['setup', 'dayStart', 'dayMid', 'dayEnd', 'twist']);
export { STAGES };
