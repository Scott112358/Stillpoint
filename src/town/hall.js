import { Circles, adult, roomTitle } from './circles.js';
import { hash } from './util.js';
import { CLOSED } from '../npc/schedule.js';
import { freeSeats, readNotice, visitRoom } from './hall-visitors.js';

const bad = text => ({ ok: false, text });
const overlaps = (b, start, end) => start < b.start + 1 && end > b.start;
const near = (p, s, r) => p && Math.hypot(p.x - s.x, p.z - s.z) < r;
const clock = h => String(h).padStart(2, '0') + ':00';


// One book, shared by the enquiries desk and phone. Day and start are local
// village time. A booking is never a claim about anyone's beliefs.
export class Hall {
  constructor(s) {
    this.s = s; this.U = s.U; this.ctx = s.ctx;
    this.circles = new Circles(this);
    this.ctx.bus.on('npc:chat', e => this.circles.chat(e));
    this.ctx.bus.on('library:read', e => this.circles.read(e));
  }
  get data() { return this.s.state.hall ??= { bookings: [], circles: [], seq: 0 }; }
  reset() {
    this.pending = new Set();
    this.circles.reset();
    // The phone network clears in-flight texts on load. Only resend unread ones.
    for (const b of this.s.state.hall?.bookings || []) for (const g of b.guests) {
      if (g.reply === 'sent') g.reply = 'waiting';
    }
  }
  slots(day) {
    const U = this.U;
    if (!Number.isInteger(day) || day < U.day() || day > U.day() + 7) return [];
    return Array.from({ length: 13 }, (_, i) => i + 9).filter(h =>
      U.at(day, h) >= U.now() + 3600 && !this.data.bookings.some(b => b.day === day && b.start === h));
  }
  organised(id, day) {
    // An earlier gathering still counts towards today's allowance.
    return this.data.bookings.some(b => b.host === id && b.day === day);
  }
  closed() { return CLOSED.has('townhall') || this.s.isClosed('townhall'); }
  visit(id,join) { return visitRoom(this,id,join); }
  spaces(b) { return freeSeats(b); }
  calendar() {
    return this.data.bookings.filter(b => this.U.at(b.day,b.start+1) > this.U.now())
      .sort((a,b) => a.day-b.day || a.start-b.start);
  }
  when(b) { return this.U.dayName(b.day) + ' · Day ' + b.day + ' · ' + clock(b.start) + '–' + clock(b.start+1); }
  reserved(id, start, end, except) {
    return this.data.bookings.some(b => !b.ended && b.id !== except && b.day === this.U.day() &&
      overlaps(b,start,end) && b.guests.some(g => g.id === id && g.reply === 'yes'));
  }
  fact(id) {
    const b = this.calendar().find(b => b.guests.some(g => g.id === id && g.reply === 'yes'));
    return b ? 'Village Hall side room, ' + this.when(b) + '. You ' +
      (b.host === id ? 'booked' : b.guests.some(g=>g.id===id && g.visitor) ? 'chose to visit' : 'accepted an invitation to') + ' “' + b.title + '”.' : '';
  }
  clerk(host) {
    const U = this.U;
    if (U.wd() >= 5 || U.hour() < 9 || U.hour() >= 17 || this.closed() || this.ctx.lives?.service?.('townhall')?.open === false) return;
    return this.ctx.lives?.staff?.('townhall')?.find(n => adult(n) && n.jobKey === 'clerk' &&
      n.at === 'townhall' && !n.hidden && !U.sick(n) && n.id !== host);
  }
  nearRoom(id, tag) {
    const p = (id === 'player' ? this.ctx.player : this.U.npc(id))?.position;
    return this.ctx.world?.interiors?.townhall?.spots.some(s => s.tag === tag && near(p,s,tag === 'queue' ? 2.6 : 3));
  }
  async request(host, title, day, start, invitees, circle = null, visitors = false) {
    const U = this.U, ctx = this.ctx, state = this.data, pending = this.pending;
    title = roomTitle(title);
    if (!title) return bad('Choose a group name of 2 to 48 letters or numbers. Simple punctuation is fine.');
    if (ctx.time.paused || ctx.justice?.isHeld?.(host)) return bad('Wait until you can speak to the clerk.');
    if (host !== 'player' && !adult(U.npc(host))) return bad('The organiser is unavailable.');
    const ids = [...new Set(invitees)].filter(id => id !== host && adult(U.npc(id)));
    if (host === 'player' && ids.some(id => !U.npc(id).metPlayer)) return bad('You can only invite people you have met.');
    if (ids.length > 9) return bad('The room seats ten, including the organiser.');
    const available = () => this.slots(day).includes(start) && !this.organised(host,day);
    if (pending.has(host) || !available()) return bad('Choose a free hour. One booking per organiser per day.');
    const clerk = this.clerk(host);
    if (!clerk) return bad('No clerk at the desk. Try weekdays between 09:00 and 17:00.');
    let via = 'desk';
    if (!this.nearRoom(host,'queue')) {
      via = 'phone';
      if (!ctx.phones?.call || !U.phone(host)) return bad('Visit the enquiries desk to book.');
      pending.add(host);
      let reply;
      try { reply = await ctx.phones.call(host,clerk.id,{reason:'Village Hall booking'}); }
      catch { return bad('The call was cut off.'); }
      finally { pending.delete(host); }
      if (!reply?.answered) return bad('Nobody picked up. Try again in ten minutes or visit the desk.');
      if (pending !== this.pending || ctx.time.paused || !this.clerk(host) || !available())
        return bad('That booking is no longer available.');
    }
    const guests = [{id:host,reply:'yes'}, ...ids.map(id => ({id,reply:'waiting'}))];
    const b = { id:'room-'+ ++state.seq, title, day, start, host, via, circle, guests, visitors:visitors===true };
    state.bookings.push(b);
    this.s.culture?.reputation.visit(host,'townhall',.5,'The clerk found a time for our gathering.');
    U.remember(host,'I booked the Village Hall for “'+title+'”. '+this.when(b),{kind:'meeting',key:b.id});
    for (const g of guests.slice(1)) this.invite(b,g);
    return { ok:true, booking:b, text:'Booked · '+this.when(b) };
  }
  cancel(id,host) {
    const D = this.data, U = this.U, b = D.bookings.find(row => row.id === id);
    if (!b || b.host !== host || b.ended || this.ctx.time.paused || U.at(b.day,b.start)-U.now() < 3600) return false;
    D.bookings.splice(D.bookings.indexOf(b),1);
    for (const g of b.guests) {
      if (g.id === host || ['no','unreached'].includes(g.reply)) continue;
      g.reply = 'cancelled';
      if (g.visitor) {
        // Public reservations never exchange phone numbers.
        if (g.id === 'player') this.ctx.ui?.toast?.('Cancelled · '+b.title+' at the Village Hall.',{secs:6});
        else U.remember(g.id,'The listing for “'+b.title+'” has been cancelled.',{kind:'meeting',key:b.id});
        continue;
      }
      const token=this.pending;
      this.ctx.phones?.text?.(host,g.id,'I’ve cancelled “'+b.title+'” at the Village Hall. '+this.when(b),{kind:'hall'})
        ?.then(r=>{
          if (r?.read && token===this.pending)
            U.remember(g.id,'“'+b.title+'” at the Village Hall has been cancelled.',{kind:'meeting',key:b.id});
        });
    }
    return true;
  }
  invite(b,g) {
    if (g.reply !== 'waiting') return;
    const U = this.U, net = this.ctx.phones, token = this.pending;
    if (!net?.text || !U.phone(g.id) || !U.phone(b.host)) { g.reply = 'unreached'; return; }
    const text = 'I’ve booked the Village Hall side room for “'+b.title+'”. '+this.when(b)+'. Fancy joining us?';
    g.reply = 'sent';
    const done = r => {
      if (token !== this.pending || g.reply !== 'sent') return;
      g.reply = r?.read ? 'read' : 'unreached';
    };
    net.text(b.host,g.id,text,{kind:'hall',expireH:Math.max(1,(U.at(b.day,b.start)-U.now())/3600)})
      .then(done,() => done(null));
  }
  answer(b,g) {
    const U = this.U, n = U.npc(g.id);
    const free = this.circles.free(g.id,b.day,b.start,b.id);
    // Agreeing to meet a friend is not joining a faith. Each invitation is a fresh decision.
    const interest = .26 + .23*U.social(n) + U.aff(g.id,b.host)/100 + (b.circle ? .38 : 0);
    const willing = U.aff(g.id,b.host) >= 0 && interest > hash([this.s.state.variant,b.id,g.id,b.day])%100/100;
    const yes = free && willing && !U.sick(n) && !this.ctx.justice?.isHeld?.(g.id);
    g.reply = yes ? 'yes' : 'no';
    U.remember(g.id,(b.host==='player' ? 'The newcomer' : U.first(b.host))+' invited me to “'+b.title+'” at the Village Hall. '+this.when(b)+
      (yes ? '. I said yes.' : '. I declined.'),{key:b.id,kind:'meeting',about:[b.host]});
    const options = yes ? [
      'Count me in for “'+b.title+'”.', 'I’ll see you at the hall on '+U.dayName(b.day)+'.',
      'Lovely, I can make '+clock(b.start)+'.', 'Thanks for thinking of me. I’ll be there.'
    ] : free ? ['I’ll give “'+b.title+'” a miss this time, thanks.', 'Thanks for asking. I’ll sit this one out.']
      : ['Sorry, I’m busy then.', 'I’ve got something else on at '+clock(b.start)+'.'];
    const reply = options[(hash(b.id)+b.guests.indexOf(g))%options.length];
    this.ctx.phones?.text?.(g.id,b.host,reply,{kind:'hall'});
  }
  attend(b,g) {
    const U = this.U, h = U.hour(), n = U.npc(g.id);
    if (this.closed()) return false;
    if (g.id === 'player') return h >= b.start && !this.ctx.player?.onBus && !this.ctx.justice?.isHeld?.('player') && this.nearRoom('player','ceremony');
    if (!adult(n) || n.onBus || n.carried || n.override || U.sick(n) || this.ctx.justice?.isHeld?.(g.id)) return false;
    // Walking across town or waiting for a bus can take most of an hour.
    // Never set off before the cancellation deadline or displace an earlier booking.
    const door=this.ctx.world?.interiors?.townhall?.door;
    const distance=door&&n.position ? Math.hypot(n.position.x-door.x,n.position.z-door.z) : 0;
    const lead=Math.min(.99,Math.max(.55,distance*1.3*(this.ctx.time.timeScale||20)/(3600*(n.walkSpeed||1.4))));
    if (h >= b.start-lead && h < b.start+.93 && !n.plan?.some(p => p.act === 'town:circle' && p.e > h && p.s < b.start+1)
        && this.s.T.gatherings.free(g.id,h,b.start+1,b.id)) {
      // Early arrivals wait outside the side room until the previous group has left.
      if (h < b.start-.07) this.s.T.attend.divert(g.id,'townhall',h,b.start,'circle','foyer');
      this.s.T.attend.divert(g.id,'townhall',Math.max(h,b.start),b.start+1,'circle','ceremony');
    }
    return h >= b.start && n.at === 'townhall' && n.inside && !n.hidden && n.settled &&
      n.spot?.tag === 'ceremony' && n.goalBlock?.act === 'town:circle' && n.goalBlock.tag === 'ceremony';
  }
  tick() {
    const U = this.U, D = this.data;
    D.bookings = D.bookings.filter(b => !b.ended || b.day >= U.day()-7);
    this.circles.tick();
    for (const b of D.bookings) {
      if (b.ended) continue;
      if (U.now() >= U.at(b.day,b.start+1)) {
        b.ended = true;
        const came = b.guests.filter(g => g.arrived).map(g => g.id);
        if (came.length) this.s.record('room','“'+b.title+'” at the Village Hall. '+came.length+' seen there.',came,'townhall',true);
        this.circles.finish(b);
        continue;
      }
      if (b.day === U.day() && U.hour() >= b.start) b.observed = true;
      if (b.visitors) readNotice(this,b);
      const present = [];
      for (const g of b.guests) {
        if (g.id !== 'player' && !adult(U.npc(g.id))) continue;
        if (g.reply === 'waiting') this.invite(b,g);
        if (g.reply === 'read') {
          if (U.now() >= U.at(b.day,b.start)) g.reply = 'late';
          else this.answer(b,g);
        }
        if (g.reply !== 'yes' || b.day !== U.day() || !this.attend(b,g)) continue;
        present.push(g);
        if (!g.arrived) {
          g.arrived = true;
          U.remember(g.id,'I went to “'+b.title+'” in the Village Hall.',{kind:'meeting',key:'attend:'+b.id});
        }
      }
      if (present.length > 1) for (const g of present) {
        if (g.met) continue;
        g.met = true;
        const other = present.find(p => p !== g);
        U.remember(g.id,'I spent time with '+U.first(other.id)+' at “'+b.title+'”.',
          {kind:'meeting',key:'with:'+b.id,about:[other.id],valence:.2});
        if (g.id !== 'player') {
          const n = U.npc(g.id);
          if (n.needs) n.needs.social = Math.min(1,(n.needs.social || 0)+.12);
        }
      }
    }
  }
}
