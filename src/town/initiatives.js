// The supporters of an idea have to find time to meet and actually turn up.
// Only the latest attempt per cause survives here. Society keeps the public history.
import { fmtH, clamp } from './util.js';
import { isFree } from '../lives/ambitions-plan.js';

const causes = {
  safety: ['Neighbourhood watch', 'square', 'I’ll take this side of the square.', 'WATCH'],
  care: ['Checking in', 'park', 'Anyone we ought to check on today?', 'CHECK IN'],
  solidarity: ['A little extra', 'square', 'Has anyone had a tight week?', 'MUTUAL AID'],
  company: ['Open invitation', 'promenade', 'Fancy a stroll along the front?', 'JOIN US'],
};
const adult = n => n && n.age >= 18 && !n.despawned && !n.life?.dead && n.role !== 'story';
const live = m => m.status === 'planned' || m.status === 'meeting';
const distance = (a,b) => a && b ? Math.hypot(a.x-b.x, a.z-b.z) : Infinity;

export class Initiatives {
  constructor(s) { this.s = s; this.U = s.U; this.T = s.T; this.signs = new WeakSet(); }
  get data() { return this.s.state.initiatives ??= {}; }
  list() {
    return Object.values(this.data).filter(m => this.U.day()-m.day <= 2)
      .sort((a,b) => Number(live(b))-Number(live(a)) || b.day-a.day || a.start-b.start)
      .map(({topic,title,detail,ids,day,place,status,start}) => ({topic,title,detail,ids:[...ids],day,place,status,start}));
  }
  fact(id) {
    const m = Object.values(this.data).find(m => m.day === this.U.day() &&
      (m.attended?.includes(id) || (live(m) && m.ids.includes(id))));
    if (!m) return '';
    if (m.attended) return 'You took part in ' + m.title + '. ' + m.detail;
    return 'You agreed to meet for ' + m.title + ' at ' + this.U.placeName(m.place) + ' at ' + fmtH(m.start) + '.';
  }
  reserved(id,start,end,except) {
    return Object.values(this.data).some(m => m.id !== except && m.day === this.U.day() &&
      (live(m) || m.attended) && m.ids.includes(id) && start < m.end && end > (m.departures?.[id]??m.depart));
  }
  available(id) {
    const n = this.U.npc(id);
    return adult(n) && !this.U.sick(n) && !n.life?.collapsed && !n.override && !n.carried &&
      !n.onBus && !n.driving && !this.s.ctx.justice?.isHeld?.(id);
  }
  free(id,from,to,except) {
    const p = this.T.gatherings.plan, n = this.U.npc(id);
    if (!this.available(id) || !n.plan || !this.T.gatherings.free(id,from,to,except)) return false;
    if (p && !p.cancelled && p.day === this.U.day() && p.start-.5 < to && p.start+1.25 > from &&
        p.guests.some(g => g.id === id && g.answer !== 'no')) return false;
    return !n.plan.some(b => b.s < to && b.e > from && (!isFree(b) || b.kind === 'eat'));
  }
  schedule(topic,ids,old,rota=false) {
    const U = this.U, day = U.day(), [title,place] = causes[topic];
    if (!U.placePos(place)) return;
    const times = topic === 'safety' ? [19.5,20,18.5,17,15,13,11] : [15,11,16,13,18.5,19.5,20];
    const slot = times.filter(h => h-.5 > U.hour()).map(h => ({
      h, free:ids.filter(id => this.free(id,h-.5,h+.75)).slice(0,6),
    })).sort((a,b) => b.free.length-a.free.length)[0];
    if (!slot || slot.free.length < 2) return;
    const {h,free} = slot;
    // Leave enough time to cross the village. A longer trip may only use
    // free time. Keep the original half hour where a shift ends just before.
    const departures={};
    for(const id of free){
      const n=U.npc(id), prior=U.blockAt(n,h-.5);
      const distanceToWalk=distance(U.placePos(prior?.place)||n.position,U.placePos(place));
      const travel=distanceToWalk*(U.ctx.time.timeScale||20)*1.25/((n.walkSpeed||1.35)*3600);
      const early=[1.25,1,.75].find(lead=>travel>lead-.25 && h-lead>U.hour() && this.free(id,h-lead,h+.75));
      departures[id]=h-(early||.5);
    }
    const detail = U.placeName(place)+' · '+fmtH(h)+' · '+free.length+' expected.';
    const repeat = old?.last && day-old.last.day <= 7 && old.last.ids.some(id => free.includes(id));
    this.data[topic] = {topic,title,detail,ids:free,day,place,rota,start:h,departures,depart:Math.min(...Object.values(departures)),end:h+.75,
      id:'soc:initiative:'+topic,status:'planned',last:repeat ? old.last : null,arrivals:{}};
    for (const id of free) U.remember(id,'I agreed to help with '+title+' at '+U.placeName(place)+' at '+fmtH(h)+'.',
      {kind:'initiative',key:'plan:'+day+topic});
    this.s.record('initiative',U.first(free[0])+' and neighbours arranged '+title+'. '+detail,free,place);
  }
  assigned(n,m) {
    // Finalising a plan can absorb a tiny gap at the end of the outing.
    return n?.plan?.some(b => b.act === 'town:outing' && b.place === m.place && Math.abs(b.e-m.end) < .06);
  }
  here(m) {
    const point = this.U.placePos(m.place);
    return m.ids.filter(id => {
      const n = this.U.npc(id);
      return this.available(id) && this.assigned(n,m) && n.at === m.place && !n.hidden && !n.inside &&
        distance(n.position,point) <= 8;
    });
  }
  watching(point) {
    const m = this.data.safety, U = this.U;
    return !!m && m.day === U.day() && U.hour() >= m.start && U.hour() < m.end &&
      (m.status === 'meeting' || m.status === 'done') &&
      this.here(m).filter(id => distance(U.npc(id).position,point) <= 12).length >= 2;
  }
  tick(groups=[]) {
    const U = this.U, day = U.day(), h = U.hour();
    if (this.s.ctx.time.paused || this.s.ctx.time.hold) return;
    for (const m of Object.values(this.data)) {
      if (day !== m.day || h >= m.end) {
        if (live(m)) this.fail(m,m.observed ? 'Too few people stayed together.' : 'No turnout recorded.');
        if (this.signs.delete(m)) this.T.props?.remove(m.id);
        continue;
      }
      if (m.status === 'cancelled') continue;
      if (m.status === 'planned') {
        const backing = groups.find(g => g.topic === m.topic && !!g.rota===!!m.rota &&
          new Set(g.ids.filter(id => adult(U.npc(id)))).size >= (m.rota ? 2 : 3) &&
          m.ids.filter(id => g.ids.includes(id) && adult(U.npc(id))).length >= 2);
        if (!backing) { this.fail(m,'Support fell away before they could meet.'); continue; }
        if (m.ids.some(id => !backing.ids.includes(id) || !adult(U.npc(id)))) {
          m.ids = m.ids.filter(id => backing.ids.includes(id) && adult(U.npc(id)));
          m.detail = U.placeName(m.place)+' · '+fmtH(m.start)+' · '+m.ids.length+' still expected.';
        }
        if (h < m.depart) continue;
        if (U.weather() === 'storm') { this.fail(m,'Called off in the storm.'); continue; }
        m.status = 'meeting';
      }
      this.attend(m);
    }
    // At most one attempt per cause per day, with a rest day after success.
    if (h < 7 || h >= 19.5 || !groups.length) return;
    const slot = Math.floor(U.now()/900);
    if (this.s.state.initiativeSlot === slot) return;
    this.s.state.initiativeSlot = slot;
    for (const {topic,ids,rota} of groups) {
      const old = this.data[topic];
      if (!Object.hasOwn(causes,topic) || old?.day === day || (old?.last && day-old.last.day < 2)) continue;
      const supporters = [...new Set(ids)].filter(id => adult(U.npc(id)));
      if (supporters.length >= (rota ? 2 : 3)) this.schedule(topic,supporters,old,rota);
    }
  }
  attend(m) {
    const U = this.U, h = U.hour(), now = U.now();
    // Lives can rebuild this timetable on load. Check the block, not a cached "sent" flag.
    for (const id of m.attended || m.ids) {
      const n = U.npc(id);
      if (h<(m.departures?.[id]??m.depart) || this.assigned(n,m)) continue;
      if (this.free(id,h,m.end,m.id)) this.T.attend.divert(id,m.place,h,m.end,'outing');
    }
    if (h < m.start) return;
    const here = this.here(m);
    if (here.length && !this.signs.has(m)) {
      const P = this.T.props, at = U.placePos(m.place);
      const spot = P?.free(at.x,at.z-3,6,m.id);
      if (spot && P.add(m.id,'sign',{text:causes[m.topic][3],col:'#355b56'},spot)) this.signs.add(m);
    }
    if (m.attended) return;
    m.detail = U.placeName(m.place)+' · '+here.length+' of '+m.ids.length+' here until '+fmtH(m.end)+'.';
    // A long skip, or leaving and coming back, breaks continuous attendance.
    if (now-m.observed > 240) m.arrivals = {};
    m.observed = now;
    m.arrivals = Object.fromEntries(here.map(id => [id,m.arrivals[id] ?? now]));
    const present = here.filter(id => now-m.arrivals[id] >= 600);
    if (present.length >= 2) this.credit(m,present);
  }
  fail(m,detail) {
    m.status = 'cancelled'; m.detail = detail;
    this.s.culture?.traditions.fail(m);
    this.s.record('initiative',m.title+' did not go ahead. '+detail,m.ids,m.place);
    for (const id of Object.keys(m.arrivals)) this.U.remember(id,'I went along for '+m.title+' but it fell through.',
      {kind:'initiative',key:'failed:'+m.topic+':'+m.day,valence:-.2});
  }
  credit(m,people) {
    const U = this.U;
    m.attended = people; m.status = 'done';
    for (const [i,id] of people.entries()) {
      const n = U.npc(id);
      if (n.needs) {
        n.needs.social = clamp((n.needs.social ?? .5)+(m.topic === 'company' ? .35 : .1));
        n.needs.stress = clamp((n.needs.stress || 0)-(m.topic === 'care' ? .2 : .07));
      }
      for (const other of people.slice(0,i)) { U.bond(id,other,m.topic === 'company' ? 5 : 2); this.s.met(n,U.npc(other)); }
      U.remember(id,'I joined '+m.title+' at '+U.placeName(m.place)+'.',
        {kind:'initiative',about:people.filter(k => k !== id),valence:.35});
    }
    U.say(people[0],causes[m.topic][2]);
    let result = m.topic === 'safety' ? 'Neighbours kept watch in the square.' : 'Neighbours made time for one another.';
    if (m.topic === 'solidarity') result = this.share(people);
    if (m.topic === 'care') result = this.checkIn(people);
    m.detail = people.length+' met at '+U.placeName(m.place)+'. '+result;
    this.s.record('initiative',m.title+'. '+m.detail,people,m.place);
    if (m.last?.ids.some(id => people.includes(id))) this.s.meetings.improve({place:m.place,name:m.title,id:m.id},people);
    this.s.culture?.traditions.credit(m,people);
    m.last = {day:m.day,ids:people};
  }
  share(people) {
    const U = this.U, funds = [...people].sort((a,b) => U.balance(a)-U.balance(b));
    const to = funds[0], from = funds.at(-1);
    const amount = U.balance(to)<18 && U.balance(from)>=35 && U.aff(from,to)>=0 &&
      U.pay(from,to,3,'Village mutual aid');
    if (!amount) return 'They talked through their bills. No money changed hands.';
    U.bond(from,to,4);
    U.remember(to,U.first(from)+' gave me £'+amount+' towards the shopping.',{kind:'initiative',about:[from],valence:.5});
    U.remember(from,'I gave '+U.first(to)+' £'+amount+' towards the shopping.',{kind:'initiative',about:[to],valence:.3});
    return 'A neighbour shared £'+amount+' towards groceries.';
  }
  checkIn(people) {
    const U = this.U, phones = this.s.ctx.phones, state = this.s.state;
    if (phones?.text) for (const from of people) {
      if (!U.phone(from)) continue;
      // A friend mentioned in recent bad news takes precedence over the usual closest friend.
      const heard = this.s.ctx.minds?.recall?.(from,{kind:['health','hospital','family'],n:6}) || [];
      const concern = new Set(heard.filter(m => m.valence < 0 && U.day()-m.day <= 3).flatMap(m => m.about || []));
      const priority = id => U.aff(from,id)+(concern.has(id) ? 100 : 0);
      const to = [...(U.npc(from).rel || [])].map(([id]) => id).filter(id =>
        !people.includes(id) && adult(U.npc(id)) && U.phone(id) && U.aff(from,id)>=18)
        .sort((a,b) => priority(b)-priority(a))[0];
      if (!to) continue;
      phones.text(from,to,'Just checking in. How are you getting on? I’m here if you need me.',{kind:'initiative'})
        .then(r => {
          if (!r?.read || this.s.state !== state || !adult(U.npc(to))) return;
          const n = U.npc(to);
          if (n.needs) n.needs.social = clamp((n.needs.social ?? .5)+.15);
          U.bond(from,to,2);
          U.remember(to,U.first(from)+' sent a message to check on me.',{kind:'initiative',about:[from],valence:.4});
        });
      return 'They reached out to a friend by text.';
    }
    return 'They helped one another unwind.';
  }
}
