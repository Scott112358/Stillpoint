// From encounters to recurring, scheduled meetings. Only time overlapping at the venue counts.
import { OUTDOOR, hash } from './util.js';
import { postponed, replies, stillFree, finishMeeting } from './persistence-meet.js';

const clubs = {
  park: ['Mill Pond Gardeners', 'Shall we put some bulbs in here?', 'planting bulbs'],
  pier: ['Pier Anglers', 'Try casting closer to the piles.', 'fishing together'],
  promenade: ['Seafront Sketchers', 'Look at the colour of that sky.', 'drawing the coast'],
  marina: ['Harbour Birders', 'There’s another one by the boats!', 'counting seabirds'],
  square: ['Clock Square Book Club', 'I brought a book to swap.', 'swapping books'],
  pub: ['Stopped Clock Darts Club', 'Your throw. Double sixteen!', 'playing darts'],
};
const pair = c => [c.a, c.b];
const eligible = n => n?.life && n.age >= 18 && !n.kin?.partner && !n.life.sweetheart && !n.partnerOf;
const kin = n => [n.id, ...Object.values(n.kin || {}).flat().filter(Boolean)];
const compatible = (a, b) => a && b && a !== b && a.age >= 18 && b.age >= 18 && a.home !== b.home &&
  !kin(a).some(id => kin(b).includes(id)) && !['partner', 'family'].includes(a.rel?.get(b.id)?.kind);

export class Meetings {
  constructor(society) { this.soc = society; this.T = society.T; this.U = society.U; }
  get S() { return this.soc.state; }
  form(p) {
    const place = p.place, style = clubs[place];
    if (!style || p.changedFrom || p.cancelled) return;
    const members = [...new Set(p.pairs.flatMap(k => k.split('/')))];
    let club = this.S.clubs.find(c => c.place === place);
    if (club) {
      if (!members.some(id => club.members.includes(id))) return;
      for (const id of members) if (!club.members.includes(id) && club.members.length < 10) {
        club.members.push(id);
        this.U.remember(id, 'I joined ' + club.name + '.', { priority: 'high' });
      }
      return;
    }
    if (members.length < 2 || !members.some(id => this.U.social(id) >= 0.5 || this.U.npc(id)?.life?.hobbies?.some(h => p.interests.includes(h)))) return;
    club = { id: 'club' + ++this.S.seq, name: style[0], place, members: members.slice(0, 10),
      nextDay: this.U.day() + 7, meetings: 0, misses: 0 };
    this.S.clubs.push(club);
    this.soc.record('club', this.U.first(members[0]) + ' and friends started ' + club.name + '.', club.members, place);
    for (const id of club.members) this.U.remember(id, 'We started ' + club.name + '. Same day next week.', { priority: 'high' });
  }
  court(a, b) {
    const U = this.U, x = U.npc(a), y = U.npc(b);
    if (!compatible(x, y) || !x.life || !y.life || x.kin?.partner || y.kin?.partner ||
        this.S.couples.some(c => pair(c).includes(a) || pair(c).includes(b))) return;
    x.life.sweetheart = b; y.life.sweetheart = a;
    const c = { id: 'pair' + ++this.S.seq, a, b, stage: 'dating', since: U.day(), nextDay: U.day() + 3, dates: 0 };
    this.S.couples.push(c);
    this.soc.record('dating', U.name(a) + ' and ' + U.name(b) + ' are seeing each other.', [a, b], null, true);
    for (const id of pair(c)) U.remember(id, 'I’m seeing ' + U.first(id === a ? b : a) + '.', { priority: 'high' });
  }
  // Repeated voluntary contact on different days, mutual liking and something in common.
  match() {
    const U = this.U;
    for (const r of Object.values(this.S.contacts)) {
      if (r.count < 3 || r.last < U.day() - 1) continue;
      const a = U.npc(r.a), b = U.npc(r.b);
      if (!eligible(a) || !eligible(b) || !compatible(a, b) || Math.abs(a.age - b.age) > 12) continue;
      if (Math.min(U.aff(r.a, r.b), U.aff(r.b, r.a)) < 32) continue;
      if (!a.life.hobbies?.some(h => b.life.hobbies?.includes(h))) continue;
      if (hash([r.a, r.b].sort().join(':')) % 3 === 0) continue;
      if ([a, b].some(n => this.soc.ctx.lives?.ambitions?.of(n.id)?.id === 'love')) continue;
      this.court(r.a, r.b); break;
    }
  }
  free(id, start, end, except) {
    const n = this.U.npc(id);
    return n && !n.override && !n.despawned && this.T.gatherings.free(id, start, end, except);
  }
  schedule(group) {
    const U = this.U, day = U.day(), wedding = group.stage === 'engaged', date = group.stage === 'dating';
    const reunion=group.id.startsWith('bond:');
    const event = reunion ? 'reunion' : wedding ? 'wedding' : date ? 'date' : 'club';
    const base = group.members || pair(group);
    const guests = wedding ? [...new Set(base.flatMap(id => this.soc.ties(U.npc(id)).circle))].filter(id => !base.includes(id)).slice(0, 6) : [];
    const place = wedding ? 'square' : date ? 'park' : group.place;
    if (!U.placePos(place) || this.soc.isClosed(place)) { if(!reunion)group.nextDay = day + 1; return; }
    const slots=reunion?[13,16,10,18.5]:[18.5,13,16,19.5];
    const options = slots.filter(h => h - 0.5 > U.hour()).map(h => ({
      h, ids: base.filter(id => this.free(id, h - 0.5, h + 1.5)),
    })).sort((a, b) => b.ids.length - a.ids.length);
    const best = options[0];
    if (!best || best.ids.length < 2) { if(!reunion)group.nextDay = day + 1; return; }
    const { h, ids } = best;
    const m = { event, id: group.id, day, place, start: h, ids: [...ids, ...guests.filter(id => this.free(id, h - 0.5, h + 1.5))],
      arrivals: [], together: [], routed: [], credited: false };
    this.S.sessions.push(m);
    group.nextDay = day + (date ? 4 : 7);
    for (const id of m.ids) {
      const what=reunion?'a catch-up with '+U.first(m.ids.find(x=>x!==id)):
        group.name || (wedding ? U.first(group.a) + ' and ' + U.first(group.b) + '’s wedding' : 'our date');
      U.remember(id, 'Meeting at ' + U.placeName(place) + ' ' + U.when(U.at(day, h)) + ' for ' +
        what + '.', { key: 'meeting:' + day + ':' + group.id });
    }
  }
  restore(m) {
    m.routed = m.routed.filter(id => this.U.npc(id)?.plan?.some(b => b.act === 'town:outing' && b.place === m.place && b.e === m.start + 1.5));
    if (m.started && m.event === 'wedding') this.decorate(m);
  }
  decorate(m) {
    const P = this.T.props, at = this.U.placePos(m.place);
    if (!P || !at) return;
    const point = P.free(at.x, at.z - 4, 8, m.id, 1, 2);
    if (point) P.add('soc:' + m.id, 'bunting', { cols: ['#fff6e3', '#e5adba', '#a5c6b4'] }, point);
  }
  tick() {
    const S = this.S, U = this.U, day = U.day(), h = U.hour();
    const bonds=this.soc.ctx?.generations?.bonds;
    replies(this.soc);
    for (const m of [...S.sessions]) {
      const reunion=m.event==='reunion';
      const ritual=m.event==='tradition', memories=this.soc.ctx?.town?.memories;
      const group = ritual||m.event==='catchup'?m:reunion ? bonds?.current(m.id) : [...S.couples, ...S.clubs].find(c => c.id === m.id);
      if (!group || m.day !== day || h >= m.start + 1.5 || (!m.credited&&
          (ritual?!memories?.allowed(m):!stillFree(this.soc.ctx,m)))) {
        this.T.props?.remove('soc:' + m.id);
        S.sessions.splice(S.sessions.indexOf(m), 1);
        if(ritual){if(!m.credited)memories?.finish(m,false);continue;}
        if(m.retry&&!m.credited)finishMeeting(this.soc.ctx,m,false);
        if (group && !reunion && !m.credited && !m.retry) {
          group.nextDay = day + 1;
          if (m.event === 'club' && ++group.misses >= 3) {
            S.clubs.splice(S.clubs.indexOf(group), 1);
            this.soc.record('club', group.name + ' folded after missing three meetings.', group.members, group.place);
          }
        }
        continue;
      }
      if (h < m.start - 0.5 || m.credited) continue;
      if(m.retry||ritual){
        if(this.soc.ctx.catchingUp){m.since=null;continue;}
        if(U.now()-m.lastCheck>600)m.since=null;
        m.lastCheck=U.now();
      }
      if (!m.started) {
        m.started = true;
        if (U.wet() && OUTDOOR.has(m.place)) {
          const later=postponed(this.soc.ctx,m,'The weather put a stop to our plans.');
          if(!reunion&&!later)group.nextDay = day + 1;
          S.sessions.splice(S.sessions.indexOf(m), 1);
          this.soc.record('rain', (group.name || 'A ' + m.event) + ' was postponed in the rain.', m.ids, m.place, true);
          continue;
        }
        if (m.event === 'wedding') this.decorate(m);
      }
      const here = [];
      for (const id of m.ids) {
        if (!m.routed.includes(id)) {
          if (!this.free(id, m.start - 0.5, m.start + 1.5, m.id) ||
              !this.T.attend.divert(id, m.place, m.start - 0.5, m.start + 1.5, 'outing')) continue;
          m.routed.push(id);
        }
        const n = U.npc(id), at = U.placePos(m.place);
        if((m.retry||ritual)&&(!n?.settled||n.driving||n.extHidden||n.inside===OUTDOOR.has(m.place)||
          !n.plan?.some(b=>b.act==='town:outing'&&b.place===m.place&&b.s<=h&&h<b.e)))continue;
        if (h < m.start || !n || n.at !== m.place || n.onBus || n.carried || n.hidden || n.despawned ||
            n.life?.dead || n.life?.hospital || n.life?.collapsed || n.override || this.soc.ctx?.justice?.isHeld?.(id) ||
            (OUTDOOR.has(m.place) && Math.hypot(at.x - n.position.x, at.z - n.position.z) > 8)) continue;
        if (!m.arrivals.includes(id)) m.arrivals.push(id);
        here.push(id);
      }
      if(ritual&&here.length===2&&!memories.together(U.npc(here[0]),U.npc(here[1]),m.place))here.length=0;
      if(m.retry&&here.length===2){
        const [a,b]=here.map(id=>U.npc(id));
        if(Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)>8||
          this.soc.ctx.awareness?.canSee?.(a,b)===false||this.soc.ctx.awareness?.canSee?.(b,a)===false)here.length=0;
      }
      if (here.length < 2 || (group.stage && !pair(group).every(id => here.includes(id)))) { m.since = null; continue; }
      if (m.since == null || !m.together.every(id => here.includes(id))) { m.since = U.now(); m.together = here; }
      if (U.now() - m.since >= 600) this.credit(group, m);
    }
    if (h >= 7 && S.planned !== day) {
      S.planned = day; this.match();
      for (const g of [...S.couples, ...S.clubs]) if (g.nextDay && g.nextDay <= day) this.schedule(g);
      for(const r of bonds?.due()||[])this.schedule(r);
    }
  }
  credit(group, m) {
    m.credited = true;
    const U = this.U, people = m.together;
    finishMeeting(this.soc.ctx,m,true);
    for (const [i, id] of people.entries()) {
      const n = U.npc(id);
      if (n.needs) n.needs.social = Math.min(1, (n.needs.social ?? 0.5) + 0.22);
      for (const friend of people.slice(0, i)) { U.bond(friend, id, 3); this.soc.met(n, U.npc(friend)); }
    }
    const memories=this.soc.ctx?.town?.memories;
    if(m.event==='tradition'){memories?.finish(m,true);return;}
    if(m.event==='date'||m.event==='wedding')
      memories?.meeting(U.npc(group.a),U.npc(group.b),m.event,m.place,group.dates===0);
    if(m.event==='reunion'||m.event==='catchup'||m.event==='club')
      memories?.meeting(U.npc(people[0]),U.npc(people[1]),m.event==='reunion'?'reunion':'outing',m.place);
    if(m.event==='catchup'){
      for(const id of people)U.remember(id,'We finally met at '+U.placeName(m.place)+' after our outing fell through.');
      return;
    }
    if(m.event==='reunion'){
      this.soc.ctx.generations.bonds.meet(group,U.placeName(m.place));
      return;
    }
    if (m.event === 'club') {
      group.meetings++; group.misses = 0;
      this.soc.ctx?.bus?.emit?.('town:clubMet',{place:m.place,people});
      const [, line, activity] = clubs[m.place];
      U.say(people[0], line);
      for (const id of people) U.remember(id, 'Spent time ' + activity + ' with ' + group.name + '.', { valence: 0.4 });
      this.soc.record('meeting', group.name + ' met at ' + U.placeName(m.place) + '. ' + people.length + ' spent time ' + activity + '.', people, m.place);
      if (group.meetings >= 2) this.improve(group, people);
      return;
    }
    const { a, b } = group, names = U.name(a) + ' and ' + U.name(b);
    if (m.event === 'wedding') {
      group.stage = 'married'; group.nextDay = null; group.weddingDay = U.day();
      for (const [id, other] of [[a, b], [b, a]]) {
        const n = U.npc(id);
        n.kin ||= { children: [], parents: [], siblings: [], grandparents: [], grandchildren: [], flatmates: [] };
        n.kin.partner = other; n.partnerOf = other; n.life.sweetheart = null;
        n.rel.get(other).kind = 'partner';
        U.remember(id, 'Married ' + U.name(other) + ' in Clock Square.', { priority: 'high', valence: 1, about: [other] });
      }
      U.say(a, 'I do.'); U.say(b, 'I do!');
      this.soc.record('wedding', names + ' married in Clock Square.', people, m.place);
    } else {
      group.dates++;
      U.say(a, 'I’m glad we made time for this.');
      if (group.dates >= 2 && U.day() - group.since >= 7 && Math.min(U.aff(a, b), U.aff(b, a)) >= 30) {
        group.stage = 'engaged'; group.nextDay = U.day() + 7;
        this.soc.record('engagement', names + ' got engaged by the pond.', [a, b], m.place);
        for (const id of [a, b]) U.remember(id, 'We’re engaged! We’ll marry in Clock Square.', { priority: 'high' });
      }
    }
  }
  improve(group, people) {
    const place = group.place, P = this.T.props;
    if (!P || this.S.improvements.some(i => i.place === place)) return;
    const kind = ['park', 'marina'].includes(place) ? 'bed' : 'lights';
    const c = place === 'pub' ? P.front(place, 2.5, 4) : this.U.placePos(place);
    const at = c && P.free(c.x, c.z - 5, 9, group.id, 1, kind === 'bed' ? 1.3 : 2.4);
    if (!at) return;
    const key = 'soc:work:' + place;
    if (!P.add(key, kind, {}, at)) return;
    this.S.improvements.push({ key, day: this.U.day(), place, kind, at });
    this.soc.record('improvement', group.name + (kind === 'bed' ? ' planted a flower bed' : ' put up lights') + ' at ' + this.U.placeName(place) + '.', people, place);
  }
}
