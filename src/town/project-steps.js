// The steps of a town project (projects.js schedules them). Every step does something real: posts in the chat,
// moves money, changes people's plans, puts props up, files memories, or changes a policy.
import { TPL } from './projects.js';
import { SHARED, recallRun } from './templates2.js';
import { OUTDOOR, fill, money, clamp } from './util.js';

export const DAY_TWISTS = new Set(['cold', 'cake', 'seal', 'bottle', 'fuse', 'escape', 'judge', 'answers', 'tie', 'cheat', 'wind', 'toaster', 'rain']);
const pick = (P, a) => a[Math.floor(P.R() * a.length)];
const SHOPS = ['cafe', 'bakery', 'pub', 'cornershop', 'supermarket', 'chippy', 'market', 'newsagent', 'boutique'];
const vars = (P, p, extra = {}) => { const U = P.U, tpl = TPL[p.template], last = P.lastRun(p.template);
  return { org: U.first(p.lead), venue: U.placeName(p.venue), when: U.when(U.at(p.dayOf, p.start)), target: p.kind === 'people' ? `${p.target.people} people` : money(p.target.money), raised: money(p.raised), title: p.title, cause: p.cause, n: p.present.length, got: p.promise?.got ?? 0, item: p.promise?.item || '', last: recallRun(tpl, last) || 'Here we go again', ...extra }; };
const WX = /rain|the sun|weather|wet|wind|cold/i;
// what the player did, as "chipped in and came along on the day" (form 0) or "chipping in and coming along" (form 1)
const DID = { donated: ['chipped in', 'chipping in'], attended: ['came along on the day', 'coming along on the day'], posters: ['put posters up all over town', 'putting posters up all over town'], tins: ['ran the collection tins', 'running the collection tins'], stall: ['ran a stall on the day', 'running a stall on the day'], signed: ['signed the petition', 'signing the petition'], meeting: ['came to the planning meeting', 'coming to the planning meeting'] };
export const didWords = (keys, f) => { const w = keys.map((k) => DID[k]?.[f]).filter(Boolean).slice(0, 2); return w.join(' and '); };
const sentence = (t) => String(t).replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
const say = (P, p, who, key, delay, extra, kind = 'project', idx = null) => { const tpl = TPL[p.template]; let pool = tpl.lines[key] || SHARED[key]; if (pool && (key === 'good' || key === 'bad')) { const f = pool.filter((l) => WX.test(l) === !!p.rained); if (f.length) pool = f; } if (!pool || !who) return null; const t = sentence(fill(idx != null && pool[idx] ? pool[idx] : pick(P, pool), vars(P, p, extra))); P.T.chat.later(who, t, kind, delay, { project: p.id }); return t; };
const members = (P) => P.T.chat.ids;

export const STEPS = {
  float(P, p) { say(P, p, p.lead, 'float', 0); P.log(p, `${P.U.name(p.lead)} floated the idea`); P.T.props?.syncProject?.(p); },
  react(P, p) {
    const C = P.T.chat, R = P.R, last = P.lastRun(p.template), used = [p.lead];
    for (let i = 0; i < 2 + Math.floor(R() * 3); i++) {
      const who = C.speaker(used); if (!who) break; used.push(who);
      const grumpy = P.U.has(who, ['grumpy', 'blunt', 'sceptical']) || P.U.temper(who) === 'cynical';
      say(P, p, who, grumpy || (i === 1 && last && R() < 0.6) ? 'grumble' : 'support', 200 + i * (400 + R() * 900));
    }
  },
  roles(P, p) {
    const U = P.U, R = P.R; P.setStage(p, 'roles'); say(P, p, p.lead, 'roleCall', 0);
    const taken = [p.lead], pool = members(P);
    const role = (k) => { const id = P.pickRole(k, TPL[p.template], taken, pool); if (id) { taken.push(id); p.roles[k] = id; } return id; };
    let d = 400;
    const tr = role('treasurer'); if (tr) { say(P, p, tr, 'treasurer', d); d += 500 + R() * 800; }
    if (p.promise) { const pr = role('promiser'); if (pr) { say(P, p, pr, 'promise', d, { n: p.promise.n }); d += 400 + R() * 700; } }
    const q = role('quiet'); if (q) { say(P, p, q, 'quietJoin', d); d += 600; }
    if (!p.roles.posters && R() < 0.75) { const ps = role('posters'); if (ps) { say(P, p, ps, 'posters', d); d += 500; } }
    const gr = P.pickRole('grumbler', TPL[p.template], taken, pool); if (gr && R() < 0.8) { p.roles.grumbler = gr; taken.push(gr); }
    for (let i = 0; i < 2 + Math.floor(R() * 4); i++) { const h = P.pickRole('helper', TPL[p.template], taken, pool); if (!h) break; taken.push(h); p.helpers.push(h); if (i < 2) P.T.chat.later(h, pick(P, ['I\'ll help on the day', 'Put me down for the day', 'I can do a couple of hours', 'Happy to help!']), 'project', d + i * 700, { project: p.id }); }
    // the council's grant (festival budget policy)
    const f = P.T.policy.get('festival'); const grant = f === 'big' ? 60 : f === 'cut' ? 0 : 25;
    if (grant && P.give(p, 'council', grant, 'council grant')) P.T.chat.later('council', `The Town Council has granted ${money(grant)} towards ${p.title}.`, 'project', d + 900, { project: p.id });
    P.T.player?.offerTasks?.(p);
    P.setStage(p, 'planning');
    P.log(p, `Roles: ${Object.entries(p.roles).map(([k, id]) => `${k} ${U.first(id)}`).join(', ')}`);
  },
  posters(P, p) {
    if (p.player.role === 'posters') P.T.player?.remindTask?.(p, 'posters'); // the player does the shop windows; the boards go up anyway
    const who = p.roles.posters || p.lead; p.postersUp = true; p.awareness += 0.15;
    P.T.chat.later(who, pick(P, ['Posters are up! Noticeboards and a few shop windows', 'Done the posters. Clock Square, the library and the church boards']), 'project', 120, { project: p.id });
    P.T.props?.syncProject?.(p);
  },
  fund(P, p) {
    const U = P.U, R = P.R, pool = members(P), fest = P.T.policy.get('festival'); let n = 1 + Math.floor(R() * 3 + p.awareness * 2.5 + (fest === 'big' ? 1 : 0) + p.momentum);
    const order = pool.slice().sort(() => R() - 0.5);
    for (const id of order) {
      if (n <= 0) break; const nn = U.npc(id); if (!nn || id === p.lead && p.donors[id]) continue;
      const c = U.comfort(id); if (c < 0.22) continue;
      let w = 0.25 + (U.has(nn, ['generous', 'kind']) ? 0.35 : 0) + U.aff(id, p.lead) / 200 - (U.has(nn, ['frugal', 'grumpy']) ? 0.2 : 0) + (p.donors[id] ? -0.3 : 0);
      if (id === p.roles.grumbler) w -= 0.3; if (R() > w) continue;
      const amt = Math.round((2 + R() * 13) * (0.5 + c)); if (P.give(p, id, amt)) { n--; if (p.kind === 'petition' && !p.signed.includes(id)) { p.sigs++; p.signed.push(id); } }
    }
    if (!p.shopGave && R() < 0.6) { // a local business sponsors it once
      const sh = SHOPS.filter((s) => U.balance(s) > 350); const s = sh[Math.floor(R() * sh.length)];
      if (s) { const amt = 10 + Math.round(R() * 30 / 5) * 5; if (P.give(p, s, amt, 'sponsorship')) { p.shopGave = s; P.T.chat.later(p.roles.treasurer || p.lead, `${U.placeName(s)} have sponsored us ${money(amt)}! Thank you`, 'project', 300, { project: p.id }); } }
    }
    if (p.kind === 'petition') { const k = Math.floor(R() * 5 * (0.6 + p.awareness)); p.sigs += k; }
    if (R() < 0.55) say(P, p, p.roles.treasurer || p.lead, 'fund', 600 + R() * 1800, { raised: money(p.raised) });
  },
  meetingCall(P, p) {
    const m = p.meeting, U = P.U, R = P.R; if (!m) return;
    const core = [p.lead, ...Object.values(p.roles).filter((id) => id && id !== p.roles.grumbler), ...p.helpers];
    const cands = [...core.map((id) => [id, id === p.roles.quiet && p.fired.includes('quiet') ? 0.1 : 0.85]), ...members(P).filter((id) => !core.includes(id)).map((id) => [id, 0.1 + U.aff(id, p.lead) / 400])];
    m.ids = P.T.attend.gather(cands, m.place, m.h, m.h + 1.5, `meeting:${p.id}`, 14, { stagger: 0.2 });
    say(P, p, p.lead, 'meeting', 0, { when: `tonight at ${m.h === 19 ? '7' : m.h}`, venue: U.placeName(m.place) });
    if (p.player.role) P.T.chat.later(p.lead, `@you, the meeting's at ${U.placeName(m.place)} at 7 if you can make it`, 'project', 600, { project: p.id });
    P.T.props?.syncProject?.(p);
    void R;
  },
  meetingEnd(P, p) {
    const m = p.meeting; if (!m) return;
    const here = P.T.attend.present(m.place, m.ids); m.n = Math.max(m.n || 0, here.length, Math.round(m.ids.length * 0.6));
    p.momentum += Math.min(1.5, m.n * 0.12); p.awareness += 0.05;
    say(P, p, p.lead, 'meetingDone', 300, { n: m.n });
    for (const id of here) P.U.ctx.bus.emit('town:attended',{id,version:'meeting',title:p.title,organiser:p.lead,place:m.place});
    if (P.T.player?.playerNear?.(m.place)) { p.player.did.push('meeting'); P.U.bond('player', p.lead, 4); P.U.remember(p.lead, 'The newcomer came to our planning meeting', { about: ['player'], valence: 0.4 }); }
  },
  twist(P, p, a) { twist(P, p, a.twist); },
  nudge(P, p) {
    const q = p.roles.quiet; if (!q || p.fired.includes('quiet')) return;
    if (P.R() < 0.65) { p.fired.push('quiet'); say(P, p, p.lead, 'quietNudge', 0, { q: P.U.first(q) }); P.U.bond(p.lead, q, -2); P.U.remember(q, `Volunteered for the ${p.title} and then let it slide. Feel bad about it.`, { valence: -0.3 }); p.momentum -= 0.3; }
  },
  eve(P, p) { P.T.chat.later(p.lead, `Tomorrow's the day! ${P.U.placeName(p.venue)} from ${P.U.when(P.U.at(p.dayOf, p.start)).replace(/^tomorrow at /, '')}. See you there`, 'project', 0, { project: p.id }); },
  setup(P, p) {
    const U = P.U, R = P.R, tpl = TPL[p.template]; P.setStage(p, 'day');
    if (U.sick(U.npc(p.lead)) && p.roles.treasurer) { const o = p.lead; p.lead = p.roles.treasurer; p.fired.push('sick'); say(P, p, p.lead, 'sick', 0, { o: U.first(o), t: U.first(p.lead) }); }
    let wetK = 1;
    if (OUTDOOR.has(p.venue) && U.wet()) {
      const alt = tpl.venues.map(([v]) => v).find((v) => !OUTDOOR.has(v)) || (['fete', 'garden', 'dogshow', 'repair'].includes(p.template) ? 'church' : null);
      if (alt && R() < 0.75) { p.venue = alt; p.rained = true; p.fired.push('moved'); say(P, p, p.lead, 'rainMoved', 0, { venue: U.placeName(alt) }); wetK = 0.85; }
      else { p.rained = true; p.fired.push('rain'); say(P, p, p.lead, 'rainDay', 0); wetK = U.weather() === 'storm' ? 0.35 : 0.6; }
    }
    if (p.fired.includes('cold') || p.fired.includes('wind')) wetK *= 0.75;
    const core = [p.lead, ...Object.values(p.roles).filter((id) => id && id !== p.roles.grumbler && !(id === p.roles.quiet && p.fired.includes('quiet'))), ...p.helpers];
    const aw = clamp(p.awareness + p.momentum * 0.08, 0.3, 1.3) * wetK;
    const cands = core.map((id) => [id, 0.95]);
    for (const id of members(P)) if (!core.includes(id)) cands.push([id, clamp((0.28 + U.aff(id, p.lead) / 250 + (tpl.dogs && U.npc(id)?.dogOwner ? 0.4 : 0)) * aw, 0, 0.9)]);
    for (const n of U.list()) if ((n.age ?? 30) >= 16 && !members(P).includes(n.id)) cands.push([n.id, clamp((0.08 + (tpl.dogs && n.dogOwner ? 0.35 : 0)) * aw, 0, 0.6)]);
    const max = Math.round(p.target.people * 1.35 + 4);
    p.invited = P.T.attend.gather(cands, p.venue, p.start, p.start + p.dur, p.id, max, { stagger: Math.min(1, p.dur * 0.3), leaveEarly: p.dur * 0.25, kids: ['beach', 'garden', 'regatta', 'dogshow', 'fete', 'lights'].includes(p.template) });
    P.U.ctx.bus.emit('town:event', { kind: 'project', id: p.id, template: p.template, placeId: p.venue, startsAt: U.at(p.dayOf, p.start), endsAt: U.at(p.dayOf, p.start + p.dur) });
    P.T.props?.syncProject?.(p);
    P.log(p, `${p.invited.length} coming to ${U.placeName(p.venue)}`);
  },
  dayStart(P, p) {
    say(P, p, p.lead, 'day', 0, {}, 'project', 0);
    const pr = p.roles.promiser; if (pr && p.promise && p.promise.got == null) {
      const got = Math.max(1, Math.round(p.promise.n * (0.05 + P.R() * 0.3))); p.promise.got = got; p.fired.push('promiser');
      say(P, p, pr, 'promiseShort', 400, { n: p.promise.n, got });
      const roaster = p.roles.grumbler || P.T.chat.speaker([pr, p.lead]); if (roaster) say(P, p, roaster, 'promiseRoast', 1100, { n: p.promise.n, got, p: P.U.first(pr) });
      P.U.bond(p.lead, pr, -4); P.U.remember(pr, `Promised ${p.promise.n} ${p.promise.item} for the ${p.title}, only managed ${got}. Embarrassing.`, { valence: -0.4, priority: 'high', tell: `${P.U.name(pr)} promised ${p.promise.n} ${p.promise.item} for the ${p.title} and brought ${got}` });
      p.momentum -= 0.2;
    }
  },
  dayMid(P, p) { say(P, p, P.T.chat.speaker([p.lead]) || p.lead, 'day', 0, {}, 'project', 1); },
  // during the day: who is really there; each newcomer pays in (entry, raffle, cakes) and signs
  watch(P, p) {
    const U = P.U, h = U.hour(); if (U.day() !== p.dayOf || h < p.start - 0.2 || h > p.start + p.dur + 0.1) return;
    if ((P._watchT || 0) > U.now()) return; P._watchT = U.now() + 240;
    for (const id of P.T.attend.present(p.venue, p.invited)) {
      if (p.present.includes(id)) continue; p.present.push(id);
      U.ctx.bus.emit('town:attended',{id,version:'project',title:p.title,organiser:p.lead,place:p.venue});
      const n = U.npc(id); if (!n || (n.age ?? 30) < 16) continue;
      const c = U.comfort(id); if (c > 0.15) { const amt = Math.round((1 + P.R() * 5) * (p.kind === 'money' ? 1.6 : 0.7) * (0.6 + c)); P.give(p, id, amt, 'on the day'); }
      if (p.kind === 'petition' && !p.signed.includes(id)) { p.sigs++; p.signed.push(id); }
    }
    if (P.T.player?.playerNear?.(p.venue) && !p.player.attended) { p.player.attended = true; p.player.did.push('attended'); P.U.bond('player', p.lead, 5); }
  },
  dayEnd(P, p) { P._watchT = 0; STEPS.watch(P, p); finishDay(P, p); },
  thanks(P, p) {
    const helpers = [...new Set([...Object.values(p.roles).filter((id) => id && id !== p.roles.grumbler && id !== p.lead), ...p.helpers])].slice(0, 4).map((id) => P.U.first(id));
    if (helpers.length) say(P, p, p.lead, 'thanks', 0, { helpers: helpers.length > 1 ? `${helpers.slice(0, -1).join(', ')} and ${helpers.at(-1)}` : helpers[0] });
    const did = [...new Set(p.player.did)]; if (did.length) say(P, p, p.lead, 'playerThanks', 900, { did: didWords(did, 1) });
    if (p.player.undermined > 0) say(P, p, p.lead, 'playerUndermine', 1600);
  },
  close(P, p) { P.finish(p); },
};

function twist(P, p, kind) {
  const U = P.U, tpl = TPL[p.template], line = tpl.lines.twist?.[kind]; if (p.fired.includes(kind)) return; p.fired.push(kind);
  if (kind === 'benefactor') {
    const rich = U.list().filter((n) => (n.age ?? 30) > 30 && n.id !== p.lead && U.balance(n.id) > 900).sort((a, b) => U.balance(b.id) - U.balance(a.id))[Math.floor(P.R() * 3)];
    const amt = 50 + Math.round(P.R() * 20) * 5; const from = rich?.id || 'outside';
    if (P.give(p, from, amt, 'anonymous donation')) { say(P, p, p.lead, 'benefactor', 0, { amount: money(amt) }); if (rich) U.remember(rich.id, `Gave ${money(amt)} to the ${p.title} anonymously. Nobody needs to know.`, { priority: 'high', valence: 0.5, tell: `${rich.name} was the anonymous donor to the ${p.title}` }); }
    return;
  }
  if (kind === 'quiet') { STEPS.nudge(P, p); return; }
  if (kind === 'row') {
    const g = p.roles.grumbler; if (!g) return; P.T.chat.later(g, pick(P, ['Honestly this whole thing is a vanity project', 'Has anyone actually asked if the town WANTS this?', 'Same people doing the same thing every year']), 'project', 0, { project: p.id });
    say(P, p, p.lead, 'row', 700, { g: U.first(g) }); say(P, p, g, 'rowBack', 1500);
    U.bond(p.lead, g, -7); U.remember(g, `Had words with ${U.name(p.lead)} in the community chat about the ${p.title}`, { valence: -0.4, about: [p.lead] }); U.remember(p.lead, `${U.name(g)} had a go at me in the chat about the ${p.title}`, { valence: -0.5, about: [g], priority: 'high' }); p.momentum -= 0.25;
    return;
  }
  if (kind === 'clash') { const alt = tpl.venues.map(([v]) => v).find((v) => v !== p.venue); if (alt) { p.venue = alt; P.T.props?.syncProject?.(p); } }
  if (kind === 'author') P.give(p, 'outside', 50, 'gift');
  if (kind === 'match') { const m = Math.min(100, p.raised); if (m > 0) P.give(p, 'supermarket', m, 'matched donation'); }
  if (kind === 'survey' || kind === 'need') p.target.money = Math.round(p.target.money * (kind === 'survey' ? 1.3 : 1.2) / 10) * 10;
  if (kind === 'council') p.target.sigs = Math.round(p.target.sigs * 1.15);
  if (kind === 'bulbs') { const lost = Math.min(30, p.raised); if (lost > 0) { U.pay('townfund', 'market', lost, `replacement bulbs: ${p.title}`); p.raised -= lost; } }
  if (kind === 'cold' || kind === 'wind') p.awareness -= 0.1;
  if (line) P.T.chat.later(p.lead, fill(line, vars(P, p)), 'project', 0, { project: p.id });
  else if (kind === 'rain' && !U.wet()) P.T.chat.later(p.lead, 'Forecast said rain. Not a drop! Fingers crossed it holds', 'project', 0, { project: p.id });
}

// the result: score, money out to the cause, memories, consequences (policy, lasting props), the record
function finishDay(P, p) {
  const U = P.U, tpl = TPL[p.template]; P.setStage(p, 'aftermath');
  const pl = p.player, help = (pl.did.length ? 0.06 : 0) + Math.min(0.12, pl.tasks.filter((t) => t.done).length * 0.05) - pl.undermined * 0.08;
  const fest = P.T.policy.get('festival');
  if (fest === 'big' && p.raised > 0) { const m = Math.min(250, Math.round(p.raised * 0.5)); if (P.give(p, 'council', m, 'council match')) P.T.chat.later('council', `The Council has matched ${money(m)} of the money raised for ${p.title}.`, 'project', 1200, { project: p.id }); }
  const mf = p.target.money ? p.raised / p.target.money : 1, af = p.target.people ? p.present.length / p.target.people : 1, sf = p.target.sigs ? p.sigs / p.target.sigs : 1;
  const primary = p.kind === 'people' ? af : p.kind === 'petition' ? Math.min(sf, mf * 1.25) : mf;
  let score = 0.55 * Math.min(1.3, primary) + 0.3 * Math.min(1.3, p.kind === 'people' ? mf : af) + help + Math.max(-0.2, Math.min(0.15, p.momentum * 0.06)) - (p.rained ? 0.08 : 0);
  score = Math.round(score * 100) / 100;
  const grade = score >= 0.95 ? 'triumph' : score >= 0.7 ? 'success' : score >= 0.45 ? 'mixed' : 'flop';
  const good = grade === 'triumph' || grade === 'success' || (grade === 'mixed' && p.kind !== 'petition' && P.R() < 0.5);
  const got = p.kind === 'people' ? Math.round(p.present.length * (1.2 + P.R() * 1.5)) : p.present.length;
  const text = say(P, p, p.lead, good ? 'good' : 'bad', 600, { n: p.present.length, got, raised: money(p.raised) });
  // the money goes where it was for
  const bal = U.balance('townfund'); const out = Math.min(bal, p.raised);
  if (out > 0) U.pay('townfund', tpl.to.id, out, `${p.title}: ${tpl.to.reason}`);
  if (tpl.food) feedFamilies(P, p, out);
  if (out >= 40) { try { U.ctx.bus.emit('econ:charity', { text: `${p.title} raised ${money(p.raised)} ${tpl.to.reason}`, placeId: tpl.to.id === 'outside' ? null : tpl.to.id }); } catch {} }
  // consequences
  if (p.template === 'library') { if (!good) P.T.policy.set('library', 'reduced', 'council', 'the Save the Library petition fell short'); else if (P.T.policy.get('library') === 'reduced') P.T.policy.set('library', 'normal', 'council', 'the petition saved it'); }
  P.T.props?.lasting?.(p, good);
  const run = { day: p.dayOf, result: grade, raised: p.raised, raisedTxt: money(p.raised), present: p.present.length, rained: p.rained, twist: p.fired.includes('promiser') ? 'promiser' : p.fired[0] || null, promiserName: p.roles.promiser ? U.first(p.roles.promiser) : null, item: p.promise?.item, organiser: p.lead, venue: p.venue };
  (P.runs[p.template] = P.runs[p.template] || []).push(run); if (P.runs[p.template].length > 6) P.runs[p.template].shift();
  p.result = { grade, score, good, raised: p.raised, present: p.present.length, sigs: p.sigs, text: text || '', rained: p.rained };
  const short = good ? `It went well: ${money(p.raised)}` : `It didn't go great: ${money(p.raised)}`;
  U.remember(p.lead, `Ran the ${p.title}. ${short}${p.rained ? ', despite the weather' : ''}. ${p.present.length} came.`, { priority: 'high', valence: good ? 0.6 : -0.4, tell: `${U.name(p.lead)}'s ${p.title} ${good ? 'was a success' : 'fell flat'}: ${money(p.raised)}` });
  for (const id of p.present) { if (id !== p.lead) U.remember(id, `Went to the ${p.title} at ${U.placeName(p.venue)}. ${good ? 'Good do.' : 'Bit of a damp squib.'}`, { valence: good ? 0.3 : -0.1, key: `proj:${p.id}` }); }
  for (const id of [...Object.values(p.roles), ...p.helpers]) if (id && id !== p.lead && id !== p.roles.grumbler) U.bond(p.lead, id, good ? 3 : 1);
  if (pl.did.length) U.remember(p.lead, `The newcomer ${didWords([...new Set(pl.did)], 0)} for the ${p.title}`, { about: ['player'], valence: 0.5, priority: 'high', tell: `the newcomer helped with the ${p.title}` });
  U.news(good ? `${p.title} raises ${money(p.raised)} for ${p.cause}` : `${p.title}: "we tried," say organisers`, good ? 3 : 2);
}
// the food bank's money becomes food in the cupboards of the households that need it most (econ pantries)
function feedFamilies(P, p, pounds) {
  const U = P.U, E = U.ctx.econ; if (!E?.pantry) return;
  const homes = new Map(); for (const n of U.list()) if (n.home && (n.age ?? 30) >= 18) { const c = U.comfort(n.id); const h = homes.get(n.home); if (!h || c < h) homes.set(n.home, c); }
  const needy = [...homes.entries()].sort((a, b) => a[1] - b[1]).slice(0, 8); let portions = Math.floor(pounds / 2.5);
  for (const [hh] of needy) { if (portions <= 0) break; const pan = E.pantry(hh); if (!pan) continue; const k = Math.min(portions, 6); pan.food = (pan.food || 0) + k; portions -= k; p.fed = (p.fed || 0) + 1; }
}
