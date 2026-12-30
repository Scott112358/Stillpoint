import { villageText } from '../core/village-name.js';
// Family by phone: a sick child (one parent asks the other, or a grandparent / friend, to come home), the
// school pick-up when someone is held up, and St Agnes ringing the next of kin when someone is admitted.
// Each ask is a text; the recipient reads it when they can and decides (Jev + persona/job fallback), replies,
// and if they say yes their day actually changes (LIVES API when present, else a patch to their plan).
import { txt, whereText } from './texts.js';
import { roll } from './people.js';

const fmt = (h) => { h = ((h % 24) + 24) % 24; const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const placeName = (L, id) => villageText(L.place?.(id)?.name) || id || 'work';

export class Family {
  constructor(ctx, P, net, log) {
    this.ctx = ctx; this.P = P; this.net = net; this.log = log; this.L = ctx.layout;
    this.cases = new Map(); this.done = []; this.pickupDay = -1; this.seenAdm = new Set(); this.later = []; this.visits = [];
    this.stats = { sick: 0, sickCovered: 0, pickups: 0, pickupCovered: 0, hospital: 0, visits: 0 };
  }
  inHospital(p) { const lv = this.ctx.lives; try { if (lv && !lv.stub && lv.life && lv.life(p.id)?.hospital) return true; } catch {} return [...this.seenAdm].some((k) => k.startsWith(p.id + ':')); }
  livesReal() { const l = this.ctx.lives; return !!l && !l.stub && !l.failed && typeof l.staff === 'function'; }
  pron(child) { const f = this.P.npc(child)?.sex === 'f'; return { she: f ? 'she' : 'he', her: f ? 'her' : 'him' }; }
  // ── a sick child ───────────────────────────────────────────────────────────
  // where: 'home' (found poorly in the morning) or 'school' (the school office rings). Resolves to carer|null.
  async sickChild(childId, o = {}) {
    const P = this.P, child = P.npc(childId); if (!child || (child.age ?? 10) >= 16) return null;
    const key = `sick:${child.id}:${this.ctx.time.day}`; if (this.cases.has(key)) return this.cases.get(key).carer;
    const c = { key, kind: 'sick', child: child.id, steps: [], carer: null }; this.cases.set(key, c); this.stats.sick++;
    const carers = P.carers(child).filter((p) => !this.inHospital(p)); const where = o.where || (P.block(child)?.kind === 'school' ? 'school' : 'home');
    this.log(`SICK ${child.name} (${child.age}) is poorly at ${where}; carers: ${carers.map((p) => `${p.first}[${P.status(p).activity}]`).join(', ') || 'none'}`);
    const free = carers.find((p) => !P.atWork(p) && !P.asleep(p) && P.status(p).activity !== 'away');
    const pr = this.pron(child);
    if (free) {
      this._care(c, child, free, where, 'was free');
      const other = carers.find((p) => p !== free && P.has(p));
      if (other) this.net.text(free.id, other.id, txt('sickFyi', key, { child: child.first, ...pr }), { kind: 'sick-fyi' });
      return free;
    }
    // everyone is out: the parent who knows asks the others in turn
    let asker = carers[0] || null;
    if (where === 'school') { // the school rings the first parent
      asker = carers[0]; if (!asker) return null;
      const r = await this.net.call('school', asker.id, { urgent: 1, reason: `${child.first} unwell at school` });
      if (!r.answered) await this.net.text('school', asker.id, txt('sickSchool', key, { child: child.first }), { kind: 'school', urgent: 1 });
      const ok = await this._ask(c, asker, child, 'self');
      if (ok) return this._care(c, child, asker, where, 'school rang');
    }
    const cands = uniq([...carers.filter((p) => p !== asker), ...P.family(child).filter((p) => P.adult(p) && !carers.includes(p)), ...(asker ? P.friends(asker).filter((p) => P.adult(p)).slice(0, 2) : [])]).filter((p) => p !== asker && !this.inHospital(p));
    for (const who of cands) {
      if (!P.has(who) || !asker) continue;
      const friend = !carers.includes(who) && !P.family(child).includes(who);
      const vars = { child: child.first, end: fmt(this.ctx.time.hour + P.shiftLeft(asker)), work: placeName(this.L, asker.workPlace), ...pr };
      const sent = await this.net.text(asker.id, who.id, txt(friend ? 'sickAskFriend' : 'sickAsk', key + who.id, vars), { kind: 'sick-ask', urgent: 1, colour: roll(key) < 0.3, bubble: 'Come on, pick up…' });
      if (!sent.read) { c.steps.push(`${who.first}: unread`); continue; }
      const ok = await this._ask(c, who, child, asker);
      if (ok) return this._care(c, child, who, where, `${asker.first} asked`);
    }
    // nobody could: the asker leaves anyway (their workplace is a person down)
    if (asker) { this.log(`SICK nobody else could; ${asker.first} leaves ${placeName(this.L, asker.workPlace)} early (a person down there)`); return this._care(c, child, asker, where, 'no one else could'); }
    return null;
  }
  // can `who` drop what they're doing? Replies by text when the ask came from someone else.
  async _ask(c, who, child, asker) {
    const P = this.P, crit = P.critical(who), work = P.atWork(who), left = P.shiftLeft(who), d = P.dist(who, child);
    let p = 0.72 + P.helpfulness(who);
    if (work) p -= crit ? 0.45 : 0.18; if (left > 0 && left < 1.2) p += 0.12; if (d > 350) p -= 0.08;
    if (asker !== 'self' && P.closeness(who.id, child.id) > 0.6) p += 0.1;
    p = Math.max(0.05, Math.min(0.95, p));
    const lives = this.ctx.lives; const svc = work && who.workPlace && lives && !lives.stub && lives.service ? (() => { try { return lives.service(who.workPlace); } catch { return null; } })() : null;
    const kase = { question_kind: 'leaveForChild', question: `${child.first} (${child.age}) is ill and needs someone. Does ${who.first} drop what they are doing and go now?`,
      situation: work ? `at work as ${who.job}, ${left.toFixed(1)} h of shift left${crit ? ', a critical role' : ''}${svc ? `, workplace staffing ${svc.staffed}/${svc.needed}` : ''}` : P.status(who).activity,
      relation: asker === 'self' ? 'their own child, the school rang' : `${asker.first} asked them`, distance_m: Math.round(d), yes: 'yes, they leave now and go to the child', no: 'no, they cannot get away right now' };
    const r = await this.net.decide(who.id, kase, p, `${c.key}:${who.id}`);
    c.steps.push(`${who.first}: ${r.yes ? 'yes' : 'no'} (p=${r.p.toFixed(2)} ${r.src})`);
    this.log(`  DECIDE ${who.name} (${who.job || '-'}, ${work ? 'at work' : P.status(who).activity}${crit ? ', critical' : ''}): ${r.yes ? 'YES' : 'no'} p=${r.p.toFixed(2)} via ${r.src}`);
    if (asker !== 'self') {
      const alt = P.family(child).find((x) => x !== who && P.adult(x) && x !== asker)?.first || 'your mum';
      const vars = { end: fmt(this.ctx.time.hour + left), alt, when: fmt(this.ctx.time.hour + Math.max(0.5, left)), ...this.pron(child) };
      this.net.text(who.id, asker.id, txt(r.yes ? 'sickYes' : crit && work ? 'sickNoCritical' : 'sickNo', `${c.key}r${who.id}`, vars), { kind: 'sick-reply' });
    }
    return r.yes;
  }
  _care(c, child, carer, where, why) {
    const P = this.P, lv = this.ctx.lives; c.carer = carer.id; this.stats.sickCovered++;
    const hrs = Math.max(2, 22 - this.ctx.time.hour);
    if (where === 'school') {
      P.divertSeq(carer.id, [['errand', 'school', 0.5], ['home', carer.home, hrs]], 'collect sick child');
      P.divertSeq(child.id, [['school', 'school', 0.55], ['home', child.home, hrs]], 'collected, poorly');
    } else { P.divert(carer.id, 'home', carer.home, hrs, 'caring for sick child'); P.divert(child.id, 'home', child.home, hrs, 'off sick'); }
    try { if (lv && !lv.stub && lv.requestCare) lv.requestCare(child.id, carer.id); } catch {}
    P.remember(carer.id, `${child.first} was ill and I ${where === 'school' ? 'fetched them from school' : 'stayed home with them'}.`, { priority: 'high', kind: 'family', about: [child.id] });
    this.ctx.bus.emit('phones:care', { child: child.id, carer: carer.id, where, why });
    this.log(`CARE ${carer.name} → ${where === 'school' ? villageText('Merrowby Academy, then home') : 'home'} for ${child.first} (${why})`);
    this.done.push({ ...c, t: this.ctx.time.clockString?.() }); return carer;
  }
  // ── school pick-up: once a weekday afternoon, a working parent somewhere is held up ─────────────────
  pickupCheck() {
    const t = this.ctx.time; if (t.isWeekend || t.day === this.pickupDay || t.hour < 14.4 || t.hour > 14.9) return;
    this.pickupDay = t.day;
    const P = this.P, kids = P.list.filter((n) => n.jobKey === 'child' && !n.hidden && P.block(n)?.kind === 'school');
    const homes = new Map(); for (const k of kids) { const h = homes.get(k.home) || []; h.push(k); homes.set(k.home, h); }
    const fams = [...homes.entries()].filter(([, ks]) => P.carers(ks[0]).length >= 1).sort((a, b) => roll(`${a[0]}${t.day}`) - roll(`${b[0]}${t.day}`));
    for (const [home, ks] of fams.slice(0, this.ctx.qp('pickups', 1) | 0)) this.pickup(ks, home).catch((e) => this.log(`ERROR pickup ${e?.message}`));
  }
  async pickup(kids, home) {
    const P = this.P, carers = P.carers(kids[0]); if (!carers.length) return;
    const held = carers.find((p) => P.has(p)) || carers[0], key = `pick:${home}:${this.ctx.time.day}`; this.stats.pickups++;
    const where = P.atWork(held) ? placeName(this.L, held.workPlace) : held.onBus ? 'the bus' : whereText(this.L, held.position.x, held.position.z).replace(/^(outside|on|in) /, '');
    const names = kids.map((k) => k.first).join(' and ');
    this.log(`PICKUP ${held.name} is held up at ${where}; ${names} finish at 15:15`);
    const cands = uniq([...carers.filter((p) => p !== held), ...P.family(kids[0]).filter((p) => P.adult(p) && !carers.includes(p)), ...P.friends(held).filter((p) => P.adult(p)).slice(0, 2)]).filter((p) => p !== held && !this.inHospital(p));
    for (const who of cands) {
      if (!P.has(who)) continue;
      const sent = await this.net.text(held.id, who.id, txt('pickupAsk', key + who.id, { where, kids: names }), { kind: 'pickup-ask', urgent: 1, expireH: 1.2 });
      if (!sent.read) { this.log(`  ${who.first} didn't see it in time`); continue; }
      if (this.ctx.time.hour > 15.6) { this.log(`  ${who.first} read it too late (${this.ctx.time.clockString()})`); break; }
      const crit = P.critical(who), work = P.atWork(who);
      let p = 0.7 + P.helpfulness(who) - (work ? (crit ? 0.4 : 0.2) : 0) - (P.dist(who, P.L?.place?.('school')?.entrance || kids[0].position) > 400 ? 0.1 : 0);
      p = Math.max(0.05, Math.min(0.95, p));
      const r = await this.net.decide(who.id, { question_kind: 'schoolPickup', question: `Can ${who.first} collect ${names} from ${villageText("Merrowby Academy")} at 15:15 today?`, situation: work ? `at work as ${who.job}` : P.status(who).activity, yes: 'yes, they go to the school', no: 'no, they cannot' }, p, `${key}:${who.id}`);
      this.log(`  DECIDE ${who.name} (${work ? 'at work' : P.status(who).activity}): ${r.yes ? 'YES' : 'no'} p=${r.p.toFixed(2)} via ${r.src}`);
      this.net.text(who.id, held.id, txt(r.yes ? 'pickupYes' : 'pickupNo', key + 'r' + who.id, { alt: 'someone else' }), { kind: 'pickup-reply' });
      if (!r.yes) continue;
      const h = this.ctx.time.hour, start = Math.max(h + 0.02, 15.0) - h;
      P.divertSeq(who.id, [['errand', 'school', Math.max(0.5, start + 0.45)], ['home', who.home, 1.5]], 'school pick-up');
      for (const k of kids) P.divertSeq(k.id, [['school', 'school', Math.max(0.3, 15.5 - h)], ['home', k.home, 2]], 'waiting to be collected');
      this.stats.pickupCovered++; P.remember(who.id, `Collected ${names} from school for ${held.first}.`, { kind: 'favour', about: [held.id, ...kids.map((k) => k.id)] });
      this.ctx.bus.emit('phones:pickup', { kids: kids.map((k) => k.id), by: who.id, for: held.id });
      this.log(`PICKUP ${who.name} heads to ${villageText("Merrowby Academy")} for ${names}`); return who;
    }
    this.log(`PICKUP nobody free: ${names} walk home on their own`);
    return null;
  }
  // ── St Agnes contacts the next of kin ────────────────────────────────────
  async admitted(patientId, o = {}) {
    const P = this.P, pt = P.npc(patientId); if (!pt) return;
    const k = `${pt.id}:${this.ctx.time.day}`; if (this.seenAdm.has(k)) return; this.seenAdm.add(k); this.stats.hospital++;
    const staff = this._wardStaff(pt), kin = uniq(P.nextOfKin(pt)).filter((p) => !this.inHospital(p));
    this.log(`ADMITTED ${pt.name} to St Agnes (${o.reason || 'unwell'}); ${staff ? staff.name : 'the ward clerk'} contacts ${kin.map((p) => p.first).join(', ') || 'nobody (no next of kin)'}`);
    const sender = staff?.id || 'hospital';
    for (const who of kin) {
      const vars = { staff: staff ? `${staff.first} on Ward 4` : 'the ward clerk', patient: pt.first, when: `at ${this.ctx.time.clockString?.()}`, reason: o.reason || 'a fall' };
      const call = await this.net.call(sender, who.id, { urgent: 2, reason: `${pt.first} admitted` });
      if (!call.answered) { const s = await this.net.text(sender, who.id, txt('hospital', k + who.id, vars), { kind: 'hospital', urgent: 2, colour: true, expireH: 10 }); if (!s.read) continue; }
      else this.log(`  ${who.first} answered the call from St Agnes`);
      const work = P.atWork(who), left = P.shiftLeft(who), crit = P.critical(who);
      let p = 0.85 + P.helpfulness(who) * 0.5 - (work ? (crit ? 0.35 : 0.15) : 0); p = Math.max(0.1, Math.min(0.97, p));
      const r = await this.net.decide(who.id, { question_kind: 'hospitalVisit', question: `${pt.first} has been taken to hospital. Does ${who.first} go to St Agnes now (rather than later)?`, situation: work ? `at work as ${who.job}, ${left.toFixed(1)} h left` : P.status(who).activity, relation: P.closeness(who.id, pt.id) > 0.6 ? 'close family / partner' : 'friend', yes: 'goes now', no: 'goes after work / later' }, p, `adm:${k}:${who.id}`);
      const now = r.yes || !work, h = this.ctx.time.hour, at = now ? h : Math.min(21, h + left);
      this.log(`  DECIDE ${who.name}: ${now ? 'goes NOW' : `goes after work (${fmt(at)})`} p=${r.p.toFixed(2)} via ${r.src}`);
      this.net.text(who.id, sender, txt(now ? 'hospitalYes' : 'hospitalLater', k + 'r' + who.id, { end: fmt(h + left), when: fmt(at + 0.5) }), { kind: 'hospital-reply' });
      if (now) P.divert(who.id, 'visit', 'hospital', 1.6, 'visiting in hospital');
      else if (!this.livesReal()) this.later.push({ who: who.id, at, patient: pt.id }); // with LIVES, its own evening-visit plan stands
      P.remember(who.id, `St Agnes rang: ${pt.first} was admitted (${o.reason || 'unwell'}).`, { priority: 'high', kind: 'hospital', about: [pt.id], valence: -0.6 });
      this.visits.push({ who: who.id, patient: pt.id, since: this.ctx.time.worldSeconds, arrived: false, now });
      return who;
    }
  }
  _wardStaff(pt) {
    const P = this.P, lv = this.ctx.lives; let s = null;
    try { if (lv && !lv.stub && lv.staff) s = lv.staff('hospital'); } catch {}
    const list = (Array.isArray(s) && s.length ? s : P.list.filter((n) => (n.workPlace === 'hospital') && P.atWork(n))).map((x) => P.npc(x)).filter((n) => n && n !== pt && !this.inHospital(n));
    return list.find((n) => /nurse/i.test(n.jobKey || n.job || '')) || list[0] || null;
  }
  // low rate: start "after work" visits, notice arrivals at St Agnes
  tick() {
    const P = this.P, h = this.ctx.time.hour, door = this.L.place('hospital')?.entrance;
    for (let i = this.later.length - 1; i >= 0; i--) { const v = this.later[i]; if (h >= v.at) { this.later.splice(i, 1); P.divert(v.who, 'visit', 'hospital', 1.4, 'visiting in hospital'); this.log(`VISIT ${P.name(v.who)} sets off for St Agnes after work`); } }
    for (const v of this.visits) if (!v.arrived && door) { const n = P.npc(v.who); if (n && (Math.hypot(n.position.x - door.x, n.position.z - door.z) < 6 || (n.inside && n.goal?.place === 'hospital'))) { v.arrived = true; this.stats.visits++; this.log(`VISIT ${n.name} arrived at St Agnes to see ${P.first(v.patient)} (${this.ctx.time.clockString()})`); this.ctx.bus.emit('phones:visit', { who: n.id, patient: v.patient }); } }
    if (!this.livesReal()) this.pickupCheck(); // LIVES runs the school run itself (its texts go through this network)
  }
}

function uniq(a) { const seen = new Set(); return a.filter((p) => p && !seen.has(p.id) && seen.add(p.id)); }
