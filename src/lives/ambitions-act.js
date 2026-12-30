import { villageText } from '../core/village-name.js';
// AMBITIONS: the special steps, each with a real outcome in the town. Saving (their ECON balance), buying (paid to
// `outside`), booking a holiday (the LIVES holiday machinery: the household really goes away), asking someone out
// (texts, then dates in both their plans, maybe a couple), making or mending a friendship, promotion (career titles,
// `lives:promoted`), a new job or a volunteer post (changeJob: real staffing), a dog (the vet, `life.attachDogTo`),
// investing in the shop (money into the business account), the quiz, the show, the book, and standing for mayor
// (ctx.town.election: declareCandidate with a slogan and a platform from their grievances, campaigning, the result).
// A hook returns 'done' | 'wait' | {r:'stuck'|'fail'|'gaveup'|'wait', why}.
import { AMBITIONS, BOOK_TITLES, POLICY_WORDS, stallGoods, clamp01 } from './ambitions-data.js';
import * as sess from './ambitions-sess.js';
import { ROLE_OF, TITLES } from './data.js';
import { JOBS } from '../npc/jobs.js';
import { HOLIDAYS } from './homedata.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const MILE = { 'fit:train': 'Finished my training for the Harbour 10k.', 'bake:class': 'Done my baking classes. Turns out you have to weigh things.', 'stall:save': 'Got enough put by for a market pitch and some stock.',
  'stall:pitch': 'Got a pitch at the Covered Market.', 'stall:prep': 'Made up a batch of stock for the stall.', 'love:confidence': "Been getting out more. Feeling braver.", 'love:ask': 'Asked someone out. They said YES.',
  'instrument:practise': 'I can play a whole song now. Badly.', 'instrument:lesson': 'Had my guitar lessons. Ready to play in public. Gulp.', 'shop:plan': "Done the sums for the shop. It's doable.",
  'mayor:leaflet': 'Wrote my election leaflet.', 'dog:read': "Read everything there is about rescue dogs.", 'dog:vet': 'Brought a rescue dog home from Harbour Vets!', 'bike:buy': 'Bought my bike!', 'book:write': 'The last chapter is written.', 'quiz:swot': "I've swotted up. Bring on Wednesday.", 'veg:grow': "The marrows are enormous. Show's on Saturday." };

export class Acts {
  constructor(M) { this.M = M; this.S = M.S; M.rng = this.S.ctx.rng.fork(5151); this.wired = false; }
  get E() { return this.S.econ(); }
  init(n, A) { if (A.id === 'stall') A.data.goods = stallGoods(n); if (A.id === 'mayor') this.platform(n, A); if (!this.wired) this.wire(); }
  adjust(n, A, k, sp) { return sess.adjust(this.M, n, A, k, sp); }
  pay(n, A, s) { return sess.pay(this.M, n, A, s); }
  begin(n, A, s) { sess.begin(this.M, n, A, s); }
  during(n, A, s) { sess.during(this.M, n, A, s); }
  effect(n, A, s) { sess.effect(this.M, n, A, s); }
  stallHabit(n) { sess.stallHabit(this.M, n); }
  habitDone(n, H, s) { sess.habitDone(this.M, n, H, s); }
  milestone(n, A, st) {
    const t = MILE[`${A.id}:${st.k}`]; if (!t) return;
    this.M.talk.mem(n, t, { priority: 'high', valence: 0.6, tell: `${n.name} is trying to ${A.title}: ${t.replace(/\bI\b|\bI've\b|\bI'm\b/g, 'they')}`.slice(0, 160) });
    if (['stall:pitch', 'love:ask', 'dog:vet', 'bike:buy', 'fit:train'].includes(`${A.id}:${st.k}`)) this.M.talk.post(n, t);
    return t;
  }
  habit(n, A) {
    const L = n.life, add = (h) => { if (!L.hobbies.includes(h)) { if (L.hobbies.length >= 3) L.hobbies.pop(); L.hobbies.push(h); } };
    if (A.id === 'fit') { add('gym'); L.fitness = clamp01(L.fitness + 0.05); }
    if (A.id === 'bake') add('baking'); if (A.id === 'instrument') add('music');
    if (A.id === 'stall') L.stall = { goods: A.data.goods || stallGoods(n), since: this.S.day(), stock: A.data.stock || 0, takings: A.data.takings || 0 };
    try { this.S.facts(n, ['hobbies']); } catch {}
  }
  donePost(n, A, note) {
    return { fit: `Ran the Harbour 10k${note ? `: ${note}` : ''}! Legs like jelly.`, bake: 'Brought my first proper bake into work and nobody died.', stall: 'Find me at the Covered Market on market days!', shop: `Come and see what we've done with the place${note ? `: ${note}` : ''}.`,
      holiday: `Off to ${A.data.where || 'the sun'}! See you all soon x`, bike: 'New bike, who dis', car: 'Passed the car keys test: I own a car!', love: 'Not saying anything. But I\'m very happy x', friend: 'Good friends are worth everything.',
      instrument: 'Played on the prom today. Thanks to everyone who stopped!', promotion: `New job title${note ? `: ${note}` : ''}. Drinks on me. Well, one.`, newjob: `Starting a new job${note ? ` as ${note}` : ''}!`, book: `I've finished writing a book${note ? `, ${note}` : ''}. An actual book.`,
      quiz: 'WE WON THE PUB QUIZ. Finally.', veg: `${note || 'A prize'} at the ${villageText("Merrowby Show")}!`, dog: 'Meet the newest member of the family!', volunteer: 'Come and see me at the charity shop!', mayor: this.S.ctx.town?.chat?.list ? '' : `Thank you, Merrowby. I won't let you down.`, // the real TOWN has the winner's speech
      project: 'Proud to have helped with the town project.', dry: 'A whole week off the beer. Who knew.', paint: `My painting's up${note ? ` ${note}` : ''}. Go and have a look!` }[A.id] || '';
  }
  run(hook, n, A) { const f = this[hook]; if (!f) return 'done'; try { return f.call(this, n, A) || 'done'; } catch (e) { console.warn('[ambitions] hook', hook, e); return 'wait'; } }
  // ── money ─────────────────────────────────────────────────
  save(n, A, target, days, why) {
    A.data.target = target; A.data.saveFrom ??= this.S.day();
    if (!this.E || this.M.balance(n) >= target * 1.15) return 'done';
    if (this.S.day() - A.data.saveFrom > days) return { r: 'stuck', why: why || 'not enough money saved' };
    return { r: 'wait', why: `saving up: £${target} needed` };
  }
  saveStall(n, A) { return this.save(n, A, 60, 8, "can't find the money for a pitch and stock"); }
  saveInvest(n, A) { return this.save(n, A, 420, 12, 'the money for the refit just isn\'t there'); }
  saveHoliday(n, A) { const ms = this.S.homes.get(n.home) || [n]; const t = Math.min(650, 140 * ms.filter((m) => m.age >= 16).length + 60 * ms.filter((m) => m.age < 16).length); A.data.cost = t; return this.save(n, A, t, 14, 'the holiday money keeps getting spent'); }
  saveBike(n, A) { return this.save(n, A, n.age < 18 ? 60 : 140, 12, 'still short for the bike'); }
  saveCar(n, A) { return this.save(n, A, 1500, 24, 'a car costs more than I\'ll ever have'); }
  spend(n, to, amt, why) { return !this.E ? amt : this.E.pay(n.id, to, amt, why) || 0; }
  buyBike(n, A) { const amt = n.age < 18 ? 60 : 140; if (!this.spend(n, 'outside', amt, 'bike')) return { r: 'stuck', why: 'short of money' }; n.life.bike = true; return 'done'; }
  buyCar(n, A) { if (!this.spend(n, 'outside', 1500, 'car')) return { r: 'stuck', why: 'short of money' }; const hh = this.E?.householdInfo?.(n.home); if (hh) hh.car = true; for (const m of this.S.homes.get(n.home) || []) if (m.age >= 18 && m.life) m.life.drives = m === n || m.life.drives; A.data.note = 'a second-hand Fiesta'; return 'done'; }
  invest(n, A) {
    const own = { cafeowner: 'cafe', landlord: 'pub', shopkeeper: 'cornershop', outfitter: 'outfitters', fashmanager: 'boutique' }[n.jobKey]; if (!own) return { r: 'fail', why: 'it isn\'t my shop any more' };
    const paid = this.spend(n, own, 300, 'owner investment'); if (!paid) return { r: 'stuck', why: 'short of money' };
    A.data.note = pick(this.M.rng, ['a new coffee machine', 'a lick of paint and new signage', 'new shelving and lights', 'a proper window display', 'outdoor tables']);
    this.S.log('ambition', `${n.name} put £${paid} into ${this.S.placeName(own)}: ${A.data.note}`, { npc: n.id, place: own });
    for (const m of (this.S.services?.staffBy?.get(own) || []).filter((m) => m !== n).slice(0, 2)) this.M.talk.mem(m, `${n.first} has spent a fortune on ${this.S.placeName(own)}: ${A.data.note}.`, { about: [n.id], valence: 0.3, kind: 'work' });
    return 'done';
  }
  bookHoliday(n, A) {
    const S = this.S, D = A.data, ms = (S.homes.get(n.home) || [n]).filter((m) => m.life); if (ms.some((m) => m.life.holiday || m.life.hospital)) return { r: 'wait', why: 'someone in the house is already away or in hospital' };
    const short = ms.some((m) => !S.home.canLeave(m)); D.holWait = (D.holWait || 0) + (short ? 1 : 0);
    if (short && D.holWait < 4) return { r: 'wait', why: 'waiting for everyone to be able to get time off' };
    const cost = Math.round((D.cost || 300) * (short ? 0.5 : 1)); if (!this.spend(n, 'outside', cost, 'holiday')) return { r: 'stuck', why: 'short of money' };
    const r = this.M.rng, d = S.day(), len = short ? 2 : 3 + Math.floor(r() * 4), from = short ? d + 1 + ((12 - S.wd()) % 7 || 7) - 1 : d + 2, where = pick(r, HOLIDAYS); // can't all get the time off: a weekend away
    const Hd = { from, to: from + len - 1, where, s: 9 + r() * 2.5, e: 13 + r() * 4 }; for (const m of ms) m.life.holiday = { ...Hd };
    A.data.where = where; A.data.note = `${len} days in ${where}`;
    S.log('holiday', `${n.name} booked ${len} days in ${where} for the household (saved up for it)`, { npc: n.id, hh: n.home });
    for (const m of ms) if (m !== n) this.M.talk.mem(m, `${n.first} saved up and booked us ${len} days in ${where}!`, { about: [n.id], valence: 0.8, priority: 'high', kind: 'family' });
    return 'done';
  }
  // ── people ────────────────────────────────────────────────
  cands(n, f) { const d = this.S.day(); return this.S.list.filter((o) => o !== n && o.life && !o.life.hospital && !(o.life.holiday && d >= o.life.holiday.from && d <= o.life.holiday.to) && o.home !== n.home && !kinOf(n).includes(o.id) && f(o)); }
  askOut(n, A) {
    const S = this.S, D = A.data, r = this.M.rng; D.asked ||= [];
    if (D.nextAsk > S.day()) return { r: 'wait', why: 'plucking up the courage' };
    const single = (o) => o.age >= 18 && !o.kin?.partner && !o.life.sweetheart && Math.abs(o.age - n.age) <= (n.age > 45 ? 14 : 9) && !D.asked.includes(o.id);
    const cs = this.cands(n, single).map((o) => [o, sess.aff(n, o) / 40 + (this.M.by.get(o.id)?.id === 'love' ? 1.2 : 0) + (D.setup === o.id ? 4 : 0) + r()]).sort((a, b) => b[1] - a[1]);
    const o = cs[0]?.[0]; if (!o) return { r: 'stuck', why: 'there\'s nobody single in this town' };
    D.asked.push(o.id); const theirs = this.M.by.get(o.id)?.id === 'love';
    const yes = r() < 0.28 + sess.aff(n, o) / 150 + (theirs ? 0.35 : 0) + (D.setup === o.id ? 0.3 : 0) + (o.life.extro ?? 0.5) * 0.15 + (A.helped ? 0.05 : 0);
    S.text(n, o, pick(r, ['Fancy a drink at the Stopped Clock sometime? No pressure x', 'This is a bit forward, but would you like to go out some time?', 'Would you fancy getting a coffee with me one day?']));
    S.text(o, n, yes ? pick(r, ['Go on then. I\'d like that x', 'Yes! I was hoping you\'d ask.', 'Why not. Name the day.']) : pick(r, ["That's sweet, but I'm not really looking for anything. Sorry x", "Sorry, I don't think so. Hope that's ok.", 'Ah, I\'m flattered, but no.']));
    if (!yes) {
      this.M.talk.mem(n, `Asked ${o.first} out. ${o.first} said no.`, { about: [n.id, o.id], valence: -0.6, priority: 'high', tell: `${n.name} asked ${o.name} out and got turned down` });
      this.M.talk.mem(o, `${n.first} asked me out. I said no, as nicely as I could.`, { about: [o.id, n.id], valence: -0.1 });
      A.will = Math.max(0.02, A.will - 0.15); D.nextAsk = S.day() + 2 + Math.floor(r() * 3);
      return D.asked.length >= 3 ? { r: 'fail', why: 'three knock-backs and that\'s enough' } : { r: 'wait', why: 'licking my wounds' };
    }
    D.target = o.id; D.chem = clamp01(0.35 + r() * 0.5 + sess.aff(n, o) / 200 + (D.setup === o.id ? 0.15 : 0)); D.good = 0;
    this.M.talk.mem(o, `${n.first} asked me out and I said yes!`, { about: [o.id, n.id], valence: 0.7, priority: 'high', tell: `${n.name} asked ${o.name} out, and ${o.first} said yes` });
    S.log('ambition', `${n.name} asked ${o.name} out: yes`, { npc: n.id, with: o.id });
    return 'done';
  }
  couple(n, A) {
    const o = this.M.npc(A.data.target); if (!o) return { r: 'fail', why: 'they moved on' };
    if (n.kin?.partner || o.kin?.partner || n.life.sweetheart || o.life.sweetheart) return { r: 'fail', why: 'one of us is already seeing someone' };
    if ((A.data.good || 0) < 2) { this.M.talk.mem(o, `Things with ${n.first} fizzled out.`, { about: [o.id, n.id], valence: -0.2 }); return { r: 'fail', why: `it fizzled out with ${o.first}` }; }
    n.life.sweetheart = o.id; o.life.sweetheart = n.id; sess.bond(this.M, n, o, 20); A.data.note = `with ${o.first}`;
    this.M.talk.mem(o, `${n.first} and I are properly together now.`, { about: [o.id, n.id], valence: 0.9, priority: 'high', kind: 'family', tell: `${n.name} and ${o.name} are courting` });
    const theirs = this.M.by.get(o.id); if (theirs?.id === 'love') this.M.finish(o, theirs, 'done', '', `with ${n.first}`);
    this.S.emit('lives:couple', { a: n.id, b: o.id });
    return 'done';
  }
  pickFriend(n, A) {
    const S = this.S, D = A.data, r = this.M.rng; if (D.target) return 'done';
    const kin = kinOf(n).map((id) => this.M.npc(id)).filter((o) => o && o.home !== n.home && sess.aff(n, o) < -10);
    let o = kin[0] || this.M.npc(D.setup); D.reconcile = !!kin[0];
    if (!o) { const cs = this.cands(n, (x) => x.age >= (n.age < 18 ? 13 : 18) && Math.abs(x.age - n.age) < 15 && sess.aff(n, x) >= -5 && sess.aff(n, x) < 25 && !(D.tried || []).includes(x.id)); o = cs.sort((a, b) => sess.aff(n, b) - sess.aff(n, a))[Math.floor(r() * Math.min(4, cs.length))]; }
    if (!o) return { r: 'stuck', why: 'I don\'t know who to ask' };
    const ok = r() < (D.reconcile ? 0.55 : 0.7) + (D.setup === o.id ? 0.2 : 0) + (A.helped ? 0.1 : 0);
    S.text(n, o, D.reconcile ? `I know it's been a while. I'm sorry about everything. Fancy a cuppa?` : `Fancy a coffee at Kettle & Crumb sometime? Be nice to catch up.`);
    S.text(o, n, ok ? (D.reconcile ? `I've missed you, you daft thing. Yes.` : `Go on, that'd be nice.`) : `Bit busy at the moment, sorry.`);
    if (!ok) { (D.tried ||= []).push(o.id); return (D.tried.length >= 3) ? { r: 'fail', why: 'nobody wanted to know' } : { r: 'wait', why: 'they never texted back' }; }
    D.target = o.id; return 'done';
  }
  friends(n, A) { const o = this.M.npc(A.data.target); if (!o) return { r: 'fail', why: 'they moved on' }; const a = sess.aff(n, o); if (A.data.reconcile ? a > 0 : a > 32) { A.data.note = `${A.data.reconcile ? 'made it up with' : 'friends with'} ${o.first}`; return 'done'; } return { r: 'fail', why: `we never really clicked, ${o.first} and me` }; }
  shareCakes(n, A) {
    const S = this.S, work = n.workPlace && S.services?.staffBy?.get(n.workPlace) || [], pool = (work.length ? work : (S.homes.get(n.home) || [])).filter((m) => m !== n).slice(0, 3);
    const what = pick(this.M.rng, ['a lemon drizzle', 'a tray of flapjacks', 'a Victoria sponge', 'cheese scones', 'a coffee and walnut cake']);
    for (const m of pool) { this.M.talk.mem(m, `${n.first} brought in ${what} they'd made. Actually lovely.`, { about: [n.id], valence: 0.5, key: `amb:cake:${n.id}` }); sess.bond(this.M, n, m, 4); }
    A.data.note = what; return 'done';
  }
  // ── work ──────────────────────────────────────────────────
  askPromotion(n, A) {
    const S = this.S, D = A.data, L = n.life, c = L.career, t = TITLES[n.jobKey]; if (!c || !t || c.level >= t.length - 1) return { r: 'fail', why: 'there was nowhere higher to go' };
    if (D.nextAsk > S.day()) return { r: 'wait', why: 'waiting to hear back' };
    const p = 0.3 + (L.attendance ?? 1) * 0.25 + A.will * 0.2 + (A.helped ? 0.1 : 0) + (c.seniority ?? 0.3) * 0.2;
    if (this.M.rng() < p) {
      c.level++; c.title = t[c.level]; c.since = S.day(); c.seniority = clamp01((c.seniority ?? 0.3) + 0.2); A.data.note = c.title;
      S.log('career', `${n.name} was promoted to ${c.title} (worked for it)`, { npc: n.id }); S.emit('lives:promoted', { npc: n.id, title: c.title, placeId: n.workPlace }); S.facts(n, ['job']); return 'done';
    }
    D.asks = (D.asks || 0) + 1; D.nextAsk = S.day() + 4;
    this.M.talk.mem(n, 'Asked about a promotion. "Not yet." Not yet!', { valence: -0.5, priority: 'high', kind: 'career' });
    return D.asks >= 2 ? { r: 'fail', why: 'they gave it to someone else' } : { r: 'wait', why: 'they said not yet' };
  }
  applyJob(n, A) {
    const S = this.S, D = A.data;
    if(S.ctx.econ?.training?.(n.id))return {r:'wait',why:'considering my next job'};
    if (D.nextAsk > S.day()) return { r: 'wait', why: 'waiting to hear back' };
    const owners = ['cafeowner', 'landlord', 'shopkeeper', 'headteacher', 'vicar', 'doctor', 'smmanager', 'fashmanager', 'outfitter', 'hospicemgr', 'lifeboatmgr'];
    const keys = Object.entries(ROLE_OF).map(([k, r]) => [k, r[0]]).filter(([k, p]) => JOBS[k]?.shift && (!S.ctx.econ?.requiresTraining?.(k)||S.ctx.econ.qualified(n.id,k)) && !owners.includes(k) && !JOBS[k].volunteer && k !== n.jobKey && n.age >= JOBS[k].ages[0] && n.age <= JOBS[k].ages[1] && p !== n.workPlace);
    const short = (p) => { const v = S.services?.service?.(p); return v ? (v.needed || 0) - (v.staffed || 0) + (S.services.desk?.short?.[p] ? 1 : 0) : 0; };
    const ranked = keys.filter(([, p]) => S.ctx.econ?.hiring?.(p)!==false && !S.ctx.town?.society?.isClosed(p)).map(([k, p]) => [k, p, short(p) + this.M.rng()]).sort((a, b) => b[2] - a[2]);
    const pickd = ranked[0]; D.asks = (D.asks || 0) + 1;
    if (pickd && this.M.rng() < 0.35 + A.will * 0.2 + (pickd[2] > 1 ? 0.2 : 0) + (A.helped ? 0.1 : 0)) {
      const [k] = pickd; S.services.takeOn(n, k, { why: 'after they applied', via: 'ambition' }); A.data.note = JOBS[k].label;
      return 'done';
    }
    D.nextAsk = S.day() + 3; this.M.talk.mem(n, `Had an interview${pickd ? ` at ${S.placeName(pickd[1])}` : ''}. Didn't get it.`, { valence: -0.5, kind: 'career' });
    return D.asks >= 3 ? { r: 'fail', why: 'nobody\'s hiring in this town' } : { r: 'wait', why: 'waiting to hear back' };
  }
  volunteer(n, A) {
    if(this.S.ctx.econ?.studying?.(n.id))return {r:'wait',why:'finishing my apprenticeship'};
    const S = this.S, opts = ['hospicevol', 'lifeboatvol'].filter((k) => JOBS[k]); if (!opts.length) return { r: 'fail', why: 'they didn\'t need anyone' };
    const k = opts.sort((a, b) => (S.services?.staffBy?.get(JOBS[a].place)?.length || 0) - (S.services?.staffBy?.get(JOBS[b].place)?.length || 0))[0];
    S.services.takeOn(n, k, { text: `${n.name} (${n.job}) became a ${JOBS[k].label}`, via: 'ambition' }); A.data.note = JOBS[k].label; return 'done';
  }
  // ── making things ─────────────────────────────────────────
  race(n, A) {
    const f = n.life.fitness ?? 0.5; if (f < 0.42) return { r: 'fail', why: 'pulled up with a stitch at the lighthouse' };
    const mins = Math.round(78 - f * 38 + this.M.rng() * 8); A.data.note = `in ${mins} minutes`; return 'done';
  }
  quizNight(n, A) { return A.data.won ? 'done' : { r: 'fail', why: 'came second, again' }; }
  vegShow(n, A) { const sc = A.sessions * 0.06 + A.will * 0.3 + (n.traits?.includes('careful') ? 0.1 : 0) + this.M.rng() * 0.4; if (sc >= 0.75) { A.data.note = 'first prize for the marrows'; return 'done'; } if (sc >= 0.55) { A.data.note = 'highly commended'; return 'done'; } return { r: 'fail', why: 'the judge walked straight past my marrows' }; }
  finishBook(n, A) {
    const title = villageText(pick(this.M.rng, BOOK_TITLES)); A.data.title = title; A.data.note = `"${title}"`;
    this.S.ctx.library?.offerManuscript?.(n.id, { title, pages: A.data.pages, sessions: A.sessions });
    return 'done';
  }
  hangPainting(n, A) { const at = pick(this.M.rng, ['cafe', 'pub', 'library']); A.data.note = `in ${this.S.placeName(at)}`; for (const m of (this.S.services?.staffBy?.get(at) || []).slice(0, 2)) this.M.talk.mem(m, `${n.first}'s painting of the harbour is up on our wall now.`, { about: [n.id], valence: 0.4 }); return 'done'; }
  buskDone(n, A) { A.data.note = `£${(A.data.tips || 0).toFixed(2)} in the guitar case`; return 'done'; }
  restoreDog(n,name) {
    const dog=this.S.ctx.life?.attachDogTo?.(n,{name});
    if(!dog)return false;
    Object.assign(dog,{name,hidden:false,pursuitInactive:false,adopted:true});
    n.dogOwner=true;
    return true;
  }
  adoptDog(n, A) {
    const name=pick(this.M.rng,['Biscuit','Duke','Pip']);
    if(!this.restoreDog(n,name))return {r:'stuck',why:'no rescue dogs available'};
    A.data.note='a rescue dog called '+name;
    return 'done';
  }
  stallDone(n, A) {
    const D=A.data, market=this.S.ctx.town?.market, row=market?.of(n);
    if(market&&!row)return {r:'fail',why:'the pitch is no longer mine'};
    const books=row&&market.trade.report(row),cost=books?.costs??30;
    if(books)D.takings=books.revenue;
    if(!(D.takings>0))return {r:'fail',why:'nobody bought anything'};
    D.note='£'+Math.abs(D.takings-cost).toFixed(2)+(D.takings>=cost?' profit':' loss');
    return 'done';
  }
  projectDone(n, A) { let p = null; try { p = this.S.ctx.town?.projects?.current?.(); if (p && !A.data.helper && this.S.ctx.town.projects.addHelper?.(n.id)) A.data.helper = p.id; } catch {} A.data.note = p?.title || p?.name || ''; return 'done'; }
  // ── the election ──────────────────────────────────────────
  platform(n, A) {
    const L = n.life, has = (t) => n.traits?.includes(t), own = ['cafeowner', 'landlord', 'shopkeeper', 'outfitter', 'fashmanager', 'trader'].includes(n.jobKey);
    const want = [];
    if (own) want.push('rates'); if (n.jobKey === 'trader' || L.stall) want.push('market'); if (L.hobbies?.some((h) => ['quiz', 'darts'].includes(h)) || n.jobKey === 'landlord') want.push('late');
    if ((n.kin?.children || []).length) want.push('library'); if (n.age >= 66 || !L.drives) want.push('bus'); if (['hospicemgr', 'lifeboatmgr', 'hospicevol', 'lifeboatvol'].includes(n.jobKey)) want.push('charity');
    if (has('dreamy') || has('cheerful') || has('romantic')) want.push('festival'); if (has('careful') || has('nosy')) want.push('ped');
    if (!want.length) want.push(pick(this.M.rng, ['bus', 'festival', 'market', 'library']));
    const P = this.S.ctx.town?.policy, ids = [...new Set(want)].map((k) => POLICY_WORDS[k]).filter(([id]) => id || !P).slice(0, 2);
    if (!ids.length) ids.push(POLICY_WORDS.bus);
    const label = (id, w) => { try { return (id && P?.label?.(id)) || w; } catch { return w; } };
    A.data.platform = ids.map(([id, w]) => id || w); A.data.platformWords = ids.map(([id, w]) => label(id, w));
    const pledge=this.S.ctx.town?.council?.pledge(n);
    if(pledge){
      const second=A.data.platform.findIndex(p=>p.split(':')[0]!==pledge.lead.split(':')[0]);
      A.data.platform=[pledge.lead,...(second<0?[]:[A.data.platform[second]])];
      A.data.platformWords=[pledge.label,...(second<0?[]:[A.data.platformWords[second]])];
      A.data.slogan=pledge.slogan;A.data.reason=pledge.why;return;
    }
    const w0 = A.data.platformWords[0];
    A.data.slogan = has('blunt') ? `Less talk, ${w0}.` : has('proud') ? `${villageText("Merrowby")} deserves better: ${w0}.` : has('cheerful') ? `Let's put the smile back on Merrowby!` : own ? 'Keep the High Street alive.' : `A voice for ordinary folk: ${w0}.`;
  }
  declare(n, A) {
    const el = this.S.ctx.town?.election; if (!el?.declareCandidate) return { r: 'stuck', why: 'no election coming up' };
    if (A.data.declared) return 'done';
    let open = false, ph = ''; try { open = !!el.nominationsOpen?.(); ph = el.current?.()?.phase || ''; } catch {}
    if (!open) return /vot|campaign|count|result|closed|done|over/.test(ph) ? { r: 'fail', why: 'I missed the nomination deadline' } : { r: 'wait', why: 'waiting for nominations to open' };
    if (!A.data.platform) this.platform(n, A);
    const mine = () => { try { return (el.current?.()?.candidates || []).some((k) => (k.npcId || k.id) === n.id); } catch { return false; } };
    if (A.data.declaring) return 'wait'; A.data.declaring = true; // TOWN may emit town:election from inside declareCandidate
    let res = null; try { res = mine() || el.declareCandidate(n.id, { slogan: A.data.slogan, platform: A.data.platform, reason:A.data.reason, via: 'ambition' }); } catch (e) { console.warn('[ambitions] declareCandidate', e); } finally { A.data.declaring = false; }
    if (res === false || res?.ok === false) { if (mine()) res = true; else return (el.current?.()?.candidates || []).length >= 5 ? { r: 'fail', why: 'there were too many candidates already' } : { r: 'stuck', why: res?.reason || 'my nomination papers came back' }; }
    try { const k = (el.current?.()?.candidates || []).find((x) => (x.npcId || x.id) === n.id); if (k?.slogan) A.data.slogan = k.slogan; A.data.electionId = el.current?.()?.id || null; } catch {}
    A.data.declared = this.S.day(); this.S.log('ambition', `${n.name} is standing for mayor: "${A.data.slogan}" (${A.data.platform.join(', ')})`, { npc: n.id });
    if (!this.S.ctx.town?.chat?.list) this.M.talk.post(n, `I'm standing for mayor. ${A.data.slogan} I want ${A.data.platformWords.join(' and ')}.`, true); // the real TOWN posts its own declaration
    return 'done';
  }
  campaignDone() { return 'done'; }
  electionResult(n, A) {
    const el = this.S.ctx.town?.election; if (!el) return { r: 'wait', why: 'waiting for the count' };
    let cur = null, may = null; try { cur = el.current?.(); may = el.mayor?.(); } catch {}
    const ph = cur?.phase || '', same = !A.data.electionId || !cur?.id || cur.id === A.data.electionId;
    if (same && /nominat|campaign|poll|vot|count|open|announc/.test(ph)) {
      if (cur?.candidates && !cur.candidates.some((k) => (k.npcId || k.id) === n.id)) return { r: 'gaveup', why: 'I withdrew in the end' };
      return { r: 'wait', why: 'waiting for polling day' };
    }
    const mid = (same && cur?.winner) || (typeof may === 'string' ? may : may?.npcId || may?.id || null);
    if (mid === n.id) {
      n.life.mayor = this.S.day(); A.data.note = 'elected mayor';
      for (const p of A.data.platform || []) { try { const T = this.S.ctx.town; (T.policies?.propose || T.policies?.set || T.election?.enact)?.call(T.policies || T.election, p, { by: n.id, value: true }); } catch {} }
      return 'done';
    }
    if (!mid && !ph) return { r: 'wait', why: 'waiting for the count' };
    const w = this.M.npc(mid); n.life.happy = clamp01((n.life.happy ?? 0.6) - 0.15); if (n.needs) n.needs.stress = clamp01((n.needs.stress ?? 0.3) + 0.2);
    return { r: 'fail', why: `lost the election${w ? ` to ${w.name}` : ''}` };
  }
  wire() {
    this.wired = true; const bus = this.S.ctx.bus, M = this.M;
    const poke = (ids) => { if (this.poking) return; this.poking = true; try { for (const A of [...M.by.values()]) if (ids.includes(A.id)) { const n = M.npc(A.npc), st = AMBITIONS[A.id].steps[A.step]; if (n && st?.hook && (A.pending || st.n === 0 || A.cnt >= st.n)) M.apply(n, A, this.run(st.hook, n, A)); } } finally { this.poking = false; } };
    bus.on('town:election', (e) => { try {
      if (/result|done/.test(e?.phase || '')) for (const A of M.by.values()) if (A.id === 'mayor' && A.data.declared) { const last = AMBITIONS.mayor.steps.length - 1; if (A.step < last) { A.step = last; A.cnt = 0; A.pending = true; M.progress(A); } } // the count came before the campaign was "done"
      M.civic(); poke(['mayor']);
    } catch (er) { console.warn('[ambitions] election', er); } });
    bus.on('town:project', (p) => { try { if (/done|finish|complete|aftermath/.test(p?.phase || p?.state || p?.stage || '')) for (const A of [...M.by.values()]) if (A.id === 'project') { const n = M.npc(A.npc); if (n) M.finish(n, A, A.sessions >= 2 ? 'done' : 'gaveup', A.sessions >= 2 ? '' : 'it finished before I really got going', p?.title || ''); } } catch (e) { console.warn('[ambitions] project', e); } });
    bus.on('npc:dialogueEnd', (p) => { try { M.talk.dialogue(p); } catch (e) { console.warn('[ambitions] dialogue', e); } });
  }
}
function kinOf(n) { const k = n.kin || {}; return [k.partner, ...(k.children || []), ...(k.parents || []), ...(k.grandparents || []), ...(k.grandchildren || []), ...(k.siblings || [])].filter(Boolean); }
