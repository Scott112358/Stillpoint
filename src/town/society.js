// Persistent social consequences. All decisions use world time, including the optional Jev reviews.
import { Culture } from './culture.js';
import { Hall } from './hall.js';
import { Thoughts } from './thoughts.js';
import { Initiatives } from './initiatives.js';
import { Aftercare } from './aftercare.js';
import { Neighbours } from './neighbours.js';
import { hash } from './util.js';
import { Meetings } from './meetings.js';

const focuses = {
  company: 'Make more time for friends',
  rest: 'Get some proper rest',
  project: 'Keep working towards my goal',
  save: 'Build up a little money',
};
const valid = n => n && n.role !== 'story' && !n.despawned;
const clone = obj => structuredClone(obj);

export class Society {
  constructor(T) {
    this.T = T; this.U = T.U; this.ctx = T.U.ctx;
    this.meetings = new Meetings(this);
    this.neighbours = new Neighbours(this);
    this.aftercare = new Aftercare(this);
    this.thoughts = new Thoughts(this);
    this.initiatives = new Initiatives(this);
    this.hall = new Hall(this);
    this.culture = new Culture(this);
    this.initial = this.relationships();
    this.load();
    const bus = this.ctx.bus;
    bus.on('game:start', e => { if (!e?.continued) {
      this.load();
      const seed=this.ctx.qp?.('seed',null);
      this.state.variant=seed==null ? crypto.getRandomValues(new Uint32Array(1))[0] : hash(seed);
    } });
    bus.on('npc:chat', e => { if (e.lines?.length >= 2) { this.met(e.a, e.b); this.neighbours.chat(e.a,e.b); this.culture.meet(e.a,e.b); } });
    bus.on('lives:couple', ({ a, b }) => this.meetings.court(a, b));
    bus.on('lives:hired', e => {
      const n = this.U.npc(e.npc);
      if (n && !e.sim) this.record('job', n.name + ' started work as ' + n.job + '.', [n.id], e.placeId, true);
    });
    bus.on('econ:trade',e=>{
      if(e.sim)return;
      if(['closure','takeover'].includes(e.kind))this.sign({place:e.placeId,status:e.kind==='closure'?'closed':'open'});
      this.record(e.kind,e.text,e.ids,e.placeId,['qualified','training','newJob','jobLoss'].includes(e.kind));
    });
    bus.on('econ:struggling', e => { if (!e.sim&&!this.ctx.econ?.business?.(e.placeId)) this.trouble(e); });
  }
  relationships() {
    // NPC saves normally only keep the relationship with the player. Keep actual two-way
    // ties and kin changes as well, including people who are not in a club.
    return this.U.list().map(n => [n.id, [...(n.rel || [])].map(([id, r]) =>
      [id, r.aff, r.fam, r.kind]), n.kin?.partner, n.life?.sweetheart, n.partnerOf]);
  }
  serialize() { return { state: this.state, relationships: this.relationships() }; }
  load(d) {
    this.T.props?.removePrefix('soc:');
    this.state = d?.state || { clubs: [], couples: [], shops: [], improvements: [], history: [],
      people: {}, contacts: {}, sessions: [], reviewed: 0, scheduled: 0, seq: 0 };
    this.state.variant ??= 0;
    if (d?.relationships || !d) for (const [id, rows, partner, lover, paired] of d?.relationships || this.initial) {
      const n = this.U.npc(id); if (!n) continue;
      n.rel.clear();
      for (const [to, aff, fam, kind] of rows) n.rel.set(to, { aff, fam, kind });
      this.syncFriends(n);
      if (n.kin) n.kin.partner = partner;
      if (n.life) n.life.sweetheart = lover;
      n.partnerOf = paired;
    }
    this.thoughts.reset();
    this.hall.reset();
    this.culture.reset();
    this.replies = [];
    for (const r of this.state.shops) this.sign(r);
    for(const place of Object.keys(this.ctx.econ?.shops||{}))if(this.ctx.econ?.ceased?.(place))this.sign({place,status:'closed'});
    for (const m of this.state.sessions) this.meetings.restore(m);
    for (const i of this.state.improvements) this.T.props?.add(i.key, i.kind, {}, i.at);
  }
  summary() {
    const { clubs, couples, shops, improvements, history, sessions } = this.state;
    return clone({ clubs, couples, shops, improvements, history, sessions });
  }
  reserved(id, start, end, except) {
    if (this.hall.reserved(id,start,end,except) || this.initiatives.reserved(id,start,end,except)) return true;
    return this.state.sessions.some(m => m.id !== except && m.day === this.U.day() &&
      m.ids.includes(id) && start < m.start + 1.5 && end > m.start - 0.5);
  }
  syncFriends(n) {
    // The schedule chooses visits from friends, while the gossip and phone systems read rel.
    n.friends = [...n.rel].filter(([, r]) => r.aff > 25).map(([id]) => this.U.npc(id)).filter(valid);
  }
  ties(n) {
    const peers = [...(n?.rel || [])].filter(([id]) => valid(this.U.npc(id))).sort((a, b) => b[1].aff - a[1].aff);
    const circle = peers.filter(([, r]) => r.aff >= 16 && !['family', 'partner'].includes(r.kind)).slice(0, 5).map(([id]) => id);
    const rivals = peers.filter(([, r]) => r.aff <= -15).reverse().slice(0, 3).map(([id]) => id);
    return { circle, rivals };
  }
  person(id) {
    const n = this.U.npc(id), S = this.state, r = S.people[id];
    const social = r || this.ties(n), couple = S.couples.find(c => c.a === id || c.b === id);
    const partner = n?.kin?.partner || n?.life?.sweetheart || null;
    const goal = this.ctx.lives?.ambitions?.of(id)?.title || focuses[r?.focus] || n?.persona?.want || 'Get to know the village';
    return { goal, reflection: r?.reflection || '', focus: r?.focus || '', circle: [...social.circle], rivals: [...social.rivals],
      clubs: S.clubs.filter(c => c.members.includes(id)).map(c => c.name), partner, stage: couple?.stage || (partner ? 'partner' : null) };
  }
  fact(id) {
    const p = this.person(id);
    return [this.hall.fact(id), this.initiatives.fact(id), this.culture.fact(id), p.reflection, p.clubs.length ? 'Your clubs: ' + p.clubs.join(', ') + '.' : '',
      p.stage && p.stage !== 'partner' ? 'You are ' + p.stage + (p.stage === 'dating' ? ' ' : ' to ') + this.U.first(p.partner) + '.' : '',
      p.rivals.length ? 'You do not get on with ' + p.rivals.map(this.U.first).join(', ') + '.' : ''].filter(Boolean).join(' ');
  }
  met(a, b) {
    if (!valid(a) || !valid(b) || a === b || a.age < 18 || b.age < 18) return;
    const day = this.U.day(), key = [a.id, b.id].sort().join('/');
    const r = this.state.contacts[key] ||= { a: a.id, b: b.id, count: 0 };
    if (r.last === day) return;
    r.last = day; r.count++;
    this.ctx.econ?.styleMeeting?.(a,b);
  }
  // Closeness and the most recent private resolution affect who invites and who accepts.
  interest(n, from) {
    const p = this.state.people[n.id], peers = p || this.ties(n);
    const mood=this.state.variant ? (hash([this.state.variant,this.U.day(),n.id,from])%121-60)/1000 : 0;
    return mood + this.thoughts.strength(n.id,'company') * .2 + (peers.circle.includes(from) ? 0.14 : peers.rivals.includes(from) ? -0.35 : 0)
      + ({ company: 0.2, rest: -0.22, project: -0.08 }[p?.focus] || 0);
  }
  record(kind, text, npcs = [], place = null, privateEvent = false) {
    const U = this.U, e = { day: U.day(), t: U.now(), kind, text, npcs: [...npcs], place };
    this.state.history.unshift(e);
    if (this.state.history.length > 80) this.state.history.pop();
    if (!privateEvent) this.ctx.diary?.add?.({ ...e, kind: 'community', w: kind === 'wedding' ? 6 : 3, at: place ? U.placePos(place) : null });
    this.ctx.bus.emit('society:event', e);
  }
  outing(p) {
    const U = this.U, came = p.guests.filter(g => g.arrived).map(g => g.id);
    const outcome = p.cancelled ? p.change : !p.observed ? 'Attendance unknown.' : came.length + ' of ' + p.guests.length + ' were seen there.';
    this.record('outing', U.first(p.host) + ' suggested ' + p.idea + '. ' + outcome, came, p.place, true);
    for (const key of p.pairs) {
      const [a, b] = key.split('/'); this.met(U.npc(a), U.npc(b));
    }
    if (p.pairs.length) this.meetings.form(p);
  }
  // One review per evening. Missed ticks during long jumps do not invent intervening days.
  reflect(day) {
    const S = this.state, U = this.U, amb = this.ctx.lives?.ambitions;
    const plan = this.T.gatherings.last, candidates = [];
    S.reviewed = day;
    for (const n of U.list()) {
      const id = n.id, a = amb?.of(id), old = S.people[id], ties = this.ties(n);
      this.syncFriends(n);
      const g = plan?.day === day && plan.guests.find(x => x.id === id);
      const madeProgress = a && (a.today?.done || (old?.target === a.id && a.progress > old.progress));
      const wornOut = n.needs?.energy < 0.16 || n.needs?.stress > 0.75 || U.sick(n);
      const lonely = n.needs?.social < 0.35 || (g && g.answer === 'yes' && !g.arrived);
      const focus = wornOut ? 'rest' : n.needs?.money < 0.2 ? 'save' : lonely ? 'company' : a ? 'project' : 'company';
      const detail = g?.arrived ? 'I went along for ' + plan.idea + '.' : g?.missedAt ? 'I couldn’t find the organiser.' :
        madeProgress ? 'I made a start on my next step.' : a?.stuck ? 'I hit a snag trying to ' + a.title + '.' :
        wornOut ? 'I need a quieter day.' : lonely ? 'I could do with some company.' :
        ties.circle.length ? 'I’d like to see more of ' + U.first(ties.circle[0]) + '.' : 'I could get to know someone new.';
      const r = S.people[id] = { ...ties, target: a?.id, progress: a?.progress, day, detail, focus };
      this.resolve(n, r, focus, a, madeProgress ? 0.035 : a?.stuck ? -0.025 : 0);
      if (a && !wornOut && focus !== 'save' && (a.stuck || lonely)) candidates.push([n, r, a]);
      if (g || madeProgress || old?.focus !== focus) U.remember(id, r.reflection, { key: 'reflection:' + day, kind: 'reflection' });
    }
    if (!this.ctx.life?.jev?.available || !this.ctx.npcs?.choose) return;
    // A maximum of two conflicted decisions per evening, through the existing batched choice queue.
    for (const [n, r, a] of candidates.sort((x, y) => hash(day + x[0].id) - hash(day + y[0].id)).slice(0, 2)) {
      this.ctx.npcs.choose(n, 'reflect', {
        instructions: 'After today, what would you like to prioritise tomorrow?',
        options: { company: focuses.company, project: a.title }, fallback: r.focus === 'project' ? 'project' : 'company',
        state: { today: r.detail, progress: a.progress, obstacle: a.stuck, friends: r.circle.map(U.first) },
      }).then(result => {
        if (this.state === S && result?.src === 'jev' && ['project', 'company'].includes(result.key)) this.replies.push({ n, r, a, key: result.key });
      });
    }
  }
  resolve(n, r, focus, a, delta) {
    r.focus = focus;
    r.reflection = r.detail + ' Tomorrow I’ll ' + (focus === 'project' ? 'try to ' + a.title : focuses[focus].toLowerCase()) + '.';
    if (delta && a) this.ctx.lives?.ambitions?.reflect?.(n.id, a.id, delta);
  }
  isClosed(place) { return !!this.ctx.econ?.ceased?.(place)||this.state.shops.some(s => s.place === place && s.status === 'closed' && s.until > this.U.day()); }
  sign(s) {
    const P = this.T.props; if (!P) return;
    const key = 'soc:shop:' + s.place;
    if (s.status !== 'closed') return P.remove(key);
    P.add(key, 'sign', { text: 'CLOSED', col: '#82382a' }, P.front(s.place, 1.8, 2));
  }
  trouble(e) {
    const U = this.U, place = e.placeId, day = U.day();
    if (!this.ctx.econ?.shops?.[place] || !this.ctx.layout?.place(place)) return;
    let r = this.state.shops.find(s => s.place === place);
    if (!r) { r = { place, hits: [], status: 'open', until: 0 }; this.state.shops.push(r); }
    if (r.hits.includes(day) || r.status === 'closed') return;
    r.hits = [...r.hits.filter(d => day - d < 7), day];
    const title = U.placeName(place);
    if ((e.how === 'none' || r.hits.length >= 2) && day >= r.until + 2 && !['cornershop', 'supermarket', 'vet'].includes(place)) {
      r.status = 'closed'; r.until = day + 2;
      this.record('closure', title + ' is shutting for two days after running short of cash.', [], place);
      this.sign(r);
    } else {
      r.status = 'struggling';
      this.record('business', title + ' is struggling to cover its bills.', [], place, true);
    }
  }
  tick() {
    const U = this.U, day = U.day(), S = this.state;
    if (this.ctx.time.paused || this.ctx.time.hold) return;
    for (const { n, r, a, key } of this.replies.splice(0)) {
      if (S.people[n.id] !== r || r.focus === key || day > r.day + 1) continue;
      this.resolve(n, r, key, a, key === 'project' ? 0.04 : -0.02);
      U.remember(n.id, 'On second thoughts, ' + r.reflection.split(' Tomorrow ')[1], { key: 'reconsider:' + r.day });
    }
    if (S.scheduled !== day) {
      S.scheduled = day;
      for (const r of S.shops) {
        if (r.status === 'closed' && day >= r.until) {
          r.status = 'open'; r.hits = []; this.sign(r);
          this.record('reopening', U.placeName(r.place) + ' can trade again at its usual hours.', [], r.place);
        } else if (r.status === 'struggling' && day - r.hits.at(-1) > 3 && U.balance(r.place) >= 150) r.status = 'open';
      }
      for (const [key, r] of Object.entries(S.contacts)) if (day - r.last > 14) delete S.contacts[key];
    }
    if (U.hour() >= 22 && S.reviewed < day) this.reflect(day);
    this.thoughts.tick();
    this.culture.tick();
    this.initiatives.tick([...this.culture.traditions.groups(),...this.thoughts.groups()]);
    this.hall.tick();
    this.aftercare.tick();
    this.meetings.tick();
  }
}
