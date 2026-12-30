// Private, word-of-mouth plans. Only an encounter can start one or pass it on.
// Never publish the idea to town chat or add it to a stranger's prompt.
import { themes } from './district-profile.js';
import { fmtH, clamp, DAY } from './util.js';
import { company, invitation } from '../minds/personal-choices.js';
import { postponed } from './persistence-meet.js';

const outings = [
  ['park', 'a walk round the pond', ['park', 'gardening', 'football']],
  ['pier', 'a spot of fishing', ['fishing']],
  ['promenade', 'a seafront sketch walk', ['painting', 'sketching', 'running']],
  ['marina', 'a bit of birdwatching', ['birds']],
  ['square', 'a book swap', ['reading', 'crosswords']],
  ['pub', 'a game of darts', ['darts', 'quiz']],
];
const enjoys = (n, hobbies) => hobbies.some(h => n.life?.hobbies?.includes(h));
const eligible = n => n && n.role !== 'story' && !n.despawned && !n.override && n.age >= 18;
const hour = t => t % DAY / 3600;

export class Gatherings {
  constructor(T) {
    this.T = T; this.U = T.U; this.ctx = T.U.ctx;
    this.load();
  }
  load(data) {
    this.plan = data?.plan || null;
    this.last = data?.last || null;
    this.pending = null;
    // In-flight model callbacks belong to the old game. Keep their local decisions.
    for (const guest of this.plan?.guests || []) {
      if (guest.answer === 'thinking') guest.answer = guest.fallback;
      // Lives rebuilds the day's timetable on load. Recheck it at the next tick before
      // restoring an active trip, retaining arrivals and bonds already recorded.
      if (guest.routed && !this.U.npc(guest.id)?.plan?.some(b => b.act === 'town:outing' && b.place === (guest.destination || this.plan.place))) {
        delete guest.routed;
      }
    }
  }
  serialize() { return { plan: this.plan, last: this.last }; }
  free(id, start, end, except = null) {
    return !this.ctx.phones?.plans?.openFor(id)?.length && this.T.attend.free(id, start, end, except)
      && !this.U.npc(id)?.plan?.some(b => b.amb && b.s < end && b.e > start);
  }
  // This is a preview for the speech queue. No one learns anything if interrupted.
  offer(a, b, t = this.U.now()) {
    if (!eligible(a) || !eligible(b) || a === b || this.pending || this.U.dayOf(t) !== this.U.day()) return;
    const p = this.plan, U = this.U;
    if (!p) {
      if (this.last?.day === U.day() || hour(t) < 7 || hour(t) > 17.75) return;
      const start = Math.ceil((hour(t) + 3) * 2) / 2;
      for (const n of [a, b]) {
        const other = n === a ? b : a;
        const focus = this.T.society?.state.people[n.id]?.focus;
        if (focus === 'rest' || ((n.needs?.social ?? 1) > 0.55 && U.social(n) < 1 && focus !== 'company') || U.aff(n.id, other.id) < 0) continue;
        if (!this.free(n.id, start - 0.5, start + 1.25)) continue;
        return [n, 'Fancy doing something later? I’ve got an idea.', { start }];
      }
      return;
    }
    if (t >= p.depart || t < p.created) return;
    const knows = id => p.guests.find(g => g.id === id);
    if (p.change) {
      const g = knows(a.id), h = knows(b.id);
      if (!g || !h || !!g.changeHeard === !!h.changeHeard || t < Math.max(g.changeHeard || 0, h.changeHeard || 0)) return;
      return [g.changeHeard ? a : b, p.change, { plan: p, change: true }];
    }
    if (p.guests.length >= 12) return;
    const speaker = knows(a.id) ? a : b, other = speaker === a ? b : a;
    const g = knows(speaker.id);
    if (!g || g.answer !== 'yes' || knows(other.id) || t - g.heard < 600 || U.aff(g.id, other.id) < -4) return;
    if (p.guests.filter(i => i.from === g.id).length >= 3) return;
    return [speaker, 'Fancy ' + p.idea + ' at ' + fmtH(p.start) + '? Meet at ' + U.placeName(p.place) + '.', { plan: p }];
  }
  meet(a, b, t) {
    if (this.U.dayOf(t ?? this.U.now()) === this.U.day()) this.T.society?.met(a, b);
    const offer = this.offer(a, b, t);
    if (offer) this.spoken(offer[0], a === offer[0] ? b : a, offer[2], t);
  }
  spoken(a, b, offer, t = this.U.now()) {
    const check = this.offer(a, b, t);
    if (!check || check[0] !== a || offer.plan !== check[2].plan || offer.change !== check[2].change) return false;
    if (offer.change) this.notify(this.plan, this.plan.guests.find(g => g.id === b.id), t);
    else if (offer.plan) this.invite(a, b, t);
    else this.begin(a, b, check[2].start, t);
    return true;
  }
  begin(n, other, start, t) {
    const U = this.U, day = U.day();
    const choices = outings.filter(([id]) => id !== 'pub' || (start >= 12 && !this.T.society?.isClosed('pub')));
    const fav = choices.filter(o => enjoys(n, o[2]));
    // A familiar local pastime can break a tie between personal favourites.
    // It never displaces an interest or restricts the model's options.
    const street=this.T.districts?.forHome(n.home);
    const match=themes[street?.leader]?.outing;
    const local=fav.find(o=>o[0]===match);
    if(local&&fav.length>1)fav.push(local);
    const wet = ['rain', 'storm'].includes(U.weather());
    const variant=this.T.society?.state?.variant || 0;
    const roll=(this.T.R()+variant/4294967296)%1;
    const pick = wet && choices.some(o => o[0] === 'pub') ? 'pub' : (fav.length ? fav : choices)[Math.floor(roll * (fav.length || choices.length))][0];
    const q = {
      instructions: 'Which outing would you suggest to this neighbour? Choose for your own interests, company and the weather.',
      options: Object.fromEntries(choices.map(([id, idea]) => [id, idea + ' at ' + U.placeName(id)])),
      state: { hobbies: n.life?.hobbies || [], neighbourhood:street?.identity, social: n.needs?.social, neighbour: other.name, affection: U.aff(n.id, other.id), timeOfOuting: fmtH(start) },
      fallback: pick,
    };
    const pending = this.pending = {};
    const finish = result => {
      if (this.pending !== pending) return;
      this.pending = null;
      const depart = U.at(day, start - 0.5);
      if (U.now() >= depart || !this.free(n.id, start - 0.5, start + 1.25)) return;
      const [place, idea, interests] = choices.find(o => o[0] === result?.key) || choices.find(o => o[0] === pick);
      this.plan = { day, created: t, start, depart, end: U.at(day, start + 1.25), place, idea, interests, host: n.id,
        guests: [{ id: n.id, from: null, heard: t, answer: 'yes', source: result?.src || 'local' }], pairs: [] };
      U.remember(n.id, 'Suggested ' + idea + ' at ' + U.placeName(place) + ' at ' + fmtH(start) + '.', { about: [other.id] });
      this.invite(n, other, t);
    };
    if (this.ctx.life?.jev?.available && this.ctx.npcs?.choose) this.ctx.npcs.choose(n, 'outing', q).then(finish);
    else finish();
  }
  invite(a, b, t, via = 'chat') {
    const U = this.U, p = this.plan, likes = enjoys(b, p.interests), aff = U.aff(b.id, a.id);
    const busy = !this.free(b.id, p.start - 0.5, p.start + 1.25);
    const social = this.T.society?.interest(b, a.id) || 0;
    const previous=invitation(this.ctx,b,p.place,a);
    const chance = clamp(0.22 + social + U.social(b) * 0.22 + aff / 100 + (likes ? 0.32 : 0) + (1 - (b.needs?.social ?? 0.5)) * 0.28 + (previous?.shift||0), 0.06, 0.96);
    const fallback = this.T.R() < chance ? 'yes' : 'no';
    const g = { id: b.id, from: a.id, heard: t, via, answer: busy ? 'busy' : fallback, fallback, source: 'local' };
    p.guests.push(g);
    U.remember(b.id, U.first(a.id) + ' invited me for ' + p.idea + ' at ' + fmtH(p.start) + '.', { about: [a.id] });
    if (busy || !this.ctx.life?.jev?.available || !this.ctx.npcs?.choose) return;
    g.answer = 'thinking';
    this.ctx.npcs.choose(b, 'invitation', {
      instructions: 'A neighbour has invited you out. Do you want to go, given how you feel about them and the idea?',
      options: { yes: 'Go along and be willing to tell a friend', no: 'Pass this time' }, fallback,
      state: { invitedBy: a.name, affection: aff, invitation: p.idea, interested: likes, social: b.needs?.social, starts: fmtH(p.start),
        ...(previous?{previous_outing:previous.impression}:{}) },
    }).then(r => {
      if (p !== this.plan || g.answer !== 'thinking' || U.now() >= p.depart) return;
      g.answer = r?.key || fallback; g.source = r?.src || 'local';
    });
  }
  // One text per willing person, via their own address book and the normal read delay.
  textFriend(p, t) {
    const phones = this.ctx.phones, U = this.U;
    if (!phones?.contacts || !phones.text || t >= p.depart - 300 || p.guests.length >= 12) return;
    const sent = p.guests.filter(g => g.texted);
    if (sent.length >= 6) return;
    const known = new Set([...p.guests.map(g => g.id), ...sent.map(g => g.texted)]);
    for (const g of p.guests) {
      const a = U.npc(g.id);
      if (!eligible(a) || g.answer !== 'yes' || g.considered || t - g.heard < 900 || U.asleep(a) || !U.phone(g.id)) continue;
      g.considered = true;
      if (g.from && this.T.R() > 0.4 + U.social(a) * 0.45) continue;
      const people = phones.contacts(g.id).map(c => U.npc(c.id)).filter(b => eligible(b) && !known.has(b.id));
      const weight = b => U.aff(a.id, b.id) + company(this.ctx,a,b) + (this.T.society?.interest(a, b.id) || 0) * 100;
      const b = people.sort((x, y) => weight(y) - weight(x)).find(b => U.aff(a.id, b.id) >= 5);
      if (!b) continue;
      const offer = this.offer(a, b, t);
      if (!offer) continue;
      g.texted = b.id;
      phones.text(a.id, b.id, offer[1], { kind: 'outing', expireH: (p.depart - t) / 3600 }).then(r => {
        if (!r?.read || p !== this.plan || U.now() >= p.depart) return;
        const live = this.offer(a, b);
        if (live?.[0] === a && !p.change) this.invite(a, b, U.now(), 'text');
      });
      break;
    }
  }
  // The organiser revises the plan. Only a read message or another encounter can update a guest.
  notify(p, g, t) {
    if (p !== this.plan || g.changeHeard || t >= p.depart) return;
    g.changeHeard = t;
    this.U.remember(g.id, p.change, { key: 'outing-change:' + p.day });
  }
  revise(p, t) {
    const U = this.U, away = !this.free(p.host, p.start - 0.5, p.start + 1.25);
    const shut = this.T.society?.isClosed(p.place);
    if (!away && !shut && (!U.wet() || p.place === 'pub')) return;
    p.changedFrom = p.place; p.originalIdea = p.idea;
    if (away || shut || U.weather() === 'storm' || p.start < 12 || this.T.society?.isClosed('pub')) {
      p.cancelled = true;
      p.change = 'Called off ' + p.idea + (away ? ' because the organiser can’t make it.' : shut ? ' because the venue is closed.' : ' because of the weather.');
    } else {
      p.place = 'pub'; p.idea = 'a game of darts';
      p.change = 'Change of plan because of the rain. Darts at ' + U.placeName('pub') + ' at ' + fmtH(p.start) + ' instead.';
    }
    for (const g of p.guests) {
      if (g.id === p.host) { this.notify(p, g, t); continue; }
      if (!['yes', 'thinking'].includes(g.answer) || !U.phone(p.host) || !U.phone(g.id)) continue;
      this.ctx.phones?.text?.(p.host, g.id, p.change, { kind: 'outing', expireH: (p.depart - t) / 3600 })
        ?.then(r => { if (r?.read) this.notify(p, g, U.now()); });
    }
  }
  tick() {
    const p = this.plan, U = this.U, t = U.now();
    if (!p) return;
    if (t < p.depart) {
      if (!p.change && t >= p.depart - 3600) this.revise(p, t);
      if (!p.change) this.textFriend(p, t);
      return;
    }
    if (t >= p.end) { this.finish(); return; }
    const present = [];
    for (const g of p.guests) {
      if (g.answer === 'thinking') g.answer = g.fallback;
      if (g.answer !== 'yes') continue;
      if (p.cancelled && g.changeHeard) { g.routed = false; continue; }
      g.wrongPlace = !!p.change && !g.changeHeard;
      g.destination = g.wrongPlace ? p.changedFrom : p.place;
      if (g.routed == null) {
        g.routed = this.free(g.id, p.start - 0.5, p.start + 1.25)
          && this.T.attend.divert(g.id, g.destination, p.start - 0.5, p.start + 1.25, 'outing');
      }
      const n = U.npc(g.id);
      if (!g.routed || !n || n.onBus || n.carried || n.at !== g.destination) continue;
      if (g.wrongPlace) {
        if (!g.missedAt) {
          U.remember(g.id, 'I went to ' + U.placeName(g.destination) + ' but couldn’t find the organiser.', { valence: -0.3 });
          this.ctx.bus?.emit?.('town:outingMissed',{npc:g.id,place:g.destination});
        }
        g.missedAt ??= t;
        continue;
      }
      const spot = U.placePos(p.place);
      if (spot && p.place !== 'pub' && Math.hypot(spot.x - n.position.x, spot.z - n.position.z) > 8) continue;
      g.arrived ??= t;
      // Only people who actually overlap make a new connection.
      for (const id of present) {
        const other=U.npc(id),pos = other.position;
        if (Math.hypot(pos.x - n.position.x, pos.z - n.position.z) > 9 ||
          this.ctx.awareness?.canSee?.(n,other)===false||
          [n,other].some(m=>m.life?.dead||m.life?.collapsed||m.life?.hospital||m.animMode==='sleep')) continue;
        const key = id + '/' + g.id;
        if (p.pairs.includes(key)) continue;
        p.pairs.push(key); U.bond(id, g.id, 3);
        this.ctx.bus?.emit?.('town:outingEncounter',{a:id,b:g.id,place:p.place});
        for (const [a, b] of [[id, g.id], [g.id, id]]) {
          U.remember(a, 'Met ' + U.first(b) + ' for ' + p.idea + '.', { about: [b], valence: 0.35 });
        }
      }
      present.push(g.id);
    }
    p.observed = true;
  }
  finish() {
    const p = this.plan, U = this.U, arrived = p.guests.filter(g => g.arrived).map(g => g.id);
    this.last = p; this.plan = null;
    for (const g of p.guests) if (g.answer === 'thinking') g.answer = g.fallback;
    this.T.society?.outing(p);
    if(p.cancelled){
      const guest=p.guests.find(g=>g.from===p.host&&g.via==='chat'&&g.answer==='yes'&&g.changeHeard);
      if(guest)postponed(this.ctx,{id:'outing/'+p.host,day:p.day,place:p.changedFrom||p.place,
        ids:[p.host,guest.id],event:'catchup'},'Our outing was called off.');
    }
    const outcome = p.cancelled ? p.change : p.observed ? arrived.length + ' seen there out of ' + p.guests.length + ' who knew.' : 'Nobody recorded the turnout.';
    this.ctx.diary?.add?.({ kind: 'community', key: 'outing:' + p.day, head: 'Word of mouth',
      text: U.first(p.host) + ' suggested ' + p.idea + ' at ' + U.placeName(p.place) + '. ' + outcome,
      npcs: [p.host, ...arrived.filter(id => id !== p.host)], place: p.place, at: U.placePos(p.place), w: 3 });
  }
  fact(id) {
    const p = this.plan, g = p?.guests.find(g => g.id === id);
    if (!g) return '';
    if (g.changeHeard && p.cancelled) return p.change;
    const outdated = p.change && !g.changeHeard;
    const prefix = g.from ? this.U.first(g.from) + ' invited you for ' : 'You suggested ';
    const reply = g.arrived ? 'You arrived.' : g.routed === false ? 'You could not get there.' :
      g.answer === 'yes' ? 'You plan to go.' : g.answer === 'thinking' ? 'You are deciding.' : 'You declined.';
    return prefix + (outdated ? p.originalIdea : p.idea) + ' at ' + this.U.placeName(outdated ? p.changedFrom : p.place) + ' today at ' + fmtH(p.start) + '. ' + reply;
  }
}
