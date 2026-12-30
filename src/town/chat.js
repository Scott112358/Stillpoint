// "Merrowby Community": the town's group chat. A capped, saved message list; posts scheduled on game time (nothing is
// typed while time is stopped); everyday banter and reactions to real bus events; batches written by the brain when
// online (ai.js), offline lines otherwise. ctx.town.chat is the contract API (post/list/members/unread/markRead/on).
import { pickMembers, voice } from './members.js';
import { BANTER, NEWS, REACT, REPLIES, STREETS } from './lines-chat.js';
import { fill, hash } from './util.js';
import { canRead } from '../minds/community.js';

const CAP = 300;
export class Chat {
  constructor(T) {
    this.epoch=0;
    this.T = T; this.U = T.U; this.R = T.R; this.msgs = []; this.seq = 0; this.lastRead = 0; this.queue = []; this.fns = new Set();
    this.ids = []; this.nextAmbient = 0; this.nextAi = 0; this.newsAt = {}; this.stats = { posted: 0, ai: 0, aiPosts: 0, offline: 0, news: 0 };
  }
  build() { if (!this.ids.length) this.ids = pickMembers(this.U); }
  isMember(id) { return id === 'player' || this.ids.includes(id); }
  available(id) { return this.ids.includes(id)&&canRead(this.U.ctx,this.U.npc(id),this.U.hour()); }
  members() { return [{ id: 'player', name: 'You', first: 'You' }, ...this.ids.map((id) => ({ id, name: this.U.name(id), first: this.U.first(id) })).filter((m) => m.name !== 'Someone')]; }
  // ── the contract ──
  post({ from = 'council', text, kind = 'chat', ref = null } = {}) {
    if (!text || from!=='council'&&!this.isMember(from)) return null;
    const m = { id: ++this.seq, t: this.U.now(), day: this.U.day(), from, name: this.U.name(from), text: String(text).slice(0, 400), kind, ref };
    this.msgs.push(m); if (this.msgs.length > CAP) this.msgs.splice(0, this.msgs.length - CAP);
    if (from === 'player') this.lastRead = m.id;
    this.stats.posted++;
    if(from==='council'&&ref?.news){
      this.T.recentNews.push(m);
      if(this.T.recentNews.length>8)this.T.recentNews.shift();
    }
    for (const fn of this.fns) { try { fn(m); } catch (e) { console.warn('[town chat] listener', e); } }
    this.U.ctx.bus.emit('town:chat', { msg: m, unread: this.unread() });
    if(from==='council'&&ref?.news){
      const event='bulletin/'+m.id;
      for(const line of REPLIES[ref.news]||[]){
        if(this.R()>=.5)continue;
        const pool=this.respondents(event);
        if(!pool.length)break;
        const id=pool[Math.floor(this.R()*pool.length)].id;
        this.later(id,line,'chat',300+this.R()*900,{responding:event});
      }
    }
    return m;
  }
  respondents(event){
    return this.ids.filter(id=>this.available(id)&&this.readNotice(id,event)).map(id=>this.U.npc(id));
  }
  readNotice(id,event){
    return this.U.ctx.minds?.knowledge?.list(id,{event}).some(m=>!m.corrected&&m.source==='council');
  }
  shared(m,ids){
    if(m.kind==='rumour'||m.t>this.U.now())return false;
    const event=m.ref?.responding||(m.from==='council'&&m.ref?.news&&'bulletin/'+m.id);
    return !event||ids.every(id=>this.readNotice(id,event));
  }
  list(n = 50) { return this.msgs.slice(-n); }
  unread() { let k = 0; for (let i = this.msgs.length - 1; i >= 0 && this.msgs[i].id > this.lastRead; i--) if (this.msgs[i].from !== 'player') k++; return k; }
  markRead() { const l = this.msgs[this.msgs.length - 1]; if (l) this.lastRead = l.id; this.U.ctx.bus.emit('town:chat', { msg: null, unread: 0 }); }
  on(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  // ── scheduling: a post from someone in `delay` game seconds, in their own voice ──
  later(from, text, kind = 'chat', delay = 0, ref = null, raw = false) {
    if (!text || from!=='council'&&!this.isMember(from)) return;
    this.queue.push({ at: this.U.now() + Math.max(0, delay), from, text: raw || from === 'council' ? text : voice(this.U, from, text, this.seq + this.queue.length), kind, ref });
  }
  tick() {
    const now = this.U.now(); if (!this.queue.length) return;
    this.queue.sort((a, b) => a.at - b.at);
    let k = 0;
    while (this.queue.length && this.queue[0].at <= now && k < 6) {
      const q = this.queue.shift(); k++;
      if(q.ref?.responding&&!this.respondents(q.ref.responding).some(n=>n.id===q.from))continue;
      if((q.ref?.ai||q.ref?.reply)&&!this.available(q.from))continue;
      const n = this.U.npc(q.from);
      if (n && (this.U.sick(n) && n.life?.hospital || this.U.asleep(n)) && q.kind === 'chat' && !q.ref) continue; // asleep: an idle remark never gets typed
      if (n && !q.held && this.U.asleep(n) && ['project', 'election'].includes(q.kind) && !q.ref?.reply) { q.held = 1; q.at = now + 1800; this.queue.push(q); continue; } // ...and a planned post waits half an hour (once)
      this.post(q);
    }
  }
  // someone in the chat who's awake and not tied up; weights by chattiness; `not` excluded
  speaker(not = [], filter = null) {
    const h = this.U.hour(), c = [];
    for (const id of this.ids) {
      if (not.includes(id)) continue; const n = this.U.npc(id); if (!canRead(this.U.ctx,n,h)||this.U.asleep(n, h)) continue;
      if (filter && !filter(n)) continue;
      let w = 0.4 + this.U.social(n); if (this.U.has(n, ['gossip', 'chatty', 'nosy'])) w += 0.8; if (this.U.has(n, ['shy'])) w *= 0.4;
      const b = this.U.blockAt(n, h); if (b?.kind === 'work') w *= 0.45;
      c.push([id, w]);
    }
    if (!c.length) return null;
    let s = c.reduce((a, [, w]) => a + w, 0) * this.R(); for (const [id, w] of c) { s -= w; if (s <= 0) return id; } return c[0][0];
  }
  street(id) { return STREETS[hash(`st:${id}`) % STREETS.length]; }
  // ── ambient life: once per game hour or so (07:00-23:00), a few posts; the brain writes a batch now and then ──
  hourly() {
    const U = this.U, h = U.hour(), now = U.now(); if (h < 7 || h > 23) return;
    if (now < this.nextAmbient) return; this.nextAmbient = now + 3600 * (0.7 + this.R() * 0.8);
    if (this.T.ai?.canAmbient() && now >= this.nextAi) {
      this.nextAi = now + 3600 * (1 + this.R() * 0.6);
      const epoch=this.epoch;
      this.T.ai.ambient().catch(()=>false).then(ok=>{if(!ok&&this.epoch===epoch)this.offlineAmbient();});
      return;
    }
    this.offlineAmbient();
  }
  offlineAmbient() {
    const U = this.U, h = U.hour(), r = this.R(); this.stats.offline++;
    const topic = this.T.topicPost?.(); // project / election chatter first (projects.js / election.js)
    if (topic && r < 0.7) return;
    const who = this.speaker(); if (!who) return;
    const pool = U.wet() ? BANTER.wet : U.weather() === 'clear' && h > 11 && h < 17 && r < 0.2 ? BANTER.hot : h < 11 ? BANTER.morning : h < 18 ? BANTER.day : BANTER.evening;
    const text = fill(pool[Math.floor(this.R() * pool.length)], { street: this.street(who) });
    this.later(who, text, 'chat', 60 + this.R() * 900);
    if (this.R() < 0.45) { const b = this.speaker([who]); const k = text.includes('?') ? REACT.thanks : this.R() < 0.5 ? REACT.agree : REACT.laugh; if (b) this.later(b, text.includes('?') ? this.answer(text) : k[Math.floor(this.R() * k.length)], 'chat', 900 + this.R() * 1500); }
  }
  answer(q) {
    if (/sourdough|bakery/i.test(q)) return 'I’d ask at the counter';
    if (/plumber/i.test(q)) return 'Gary Hughes. He\'s good but he talks a LOT';
    if (/ladder/i.test(q)) return 'I\'ve got one, message me';
    if (/cat|biscuit/i.test(q)) return 'I’ll keep an eye out';
    if (/bus/i.test(q)) return 'Has anyone checked with the driver?';
    return 'No idea sorry';
  }
  // ── real things happening in town (bus events) → someone mentions it ──
  news(kind, e, chance = 0.7, gap = 2700) {
    const U = this.U, now = U.now(); if ((this.newsAt[kind] || 0) > now || this.R() > chance) return;
    this.newsAt[kind] = now + gap;
    const helpers = { place: (id) => U.placeName(id), item: (id) => String(this.U.ctx.econ?.goods?.[id]?.name || id || 'it').toLowerCase(), pick: (a) => a[Math.floor(this.R() * a.length)] };
    let r = null; try { r = NEWS[kind]?.(e || {}, helpers); } catch {} if (!r?.text) return;
    // These are public notices. Never recruit a random member as an
    // eyewitness or make a draft available as news before it is posted.
    const who='council';this.stats.news++;
    const d = 120 + this.R() * 600; this.later(who, r.text, r.kind, d, { news: kind });
  }
  serialize() { return { msgs: this.msgs, seq: this.seq, lastRead: this.lastRead, queue: this.queue.slice(0, 40), ids: this.ids, nextAmbient: this.nextAmbient, nextAi: this.nextAi }; }
  load(data) {
    const d=data||{};
    this.epoch++;
    this.newsAt={};
    if(this.T.ai)this.T.ai.last=-1e9;
    this.msgs = (d.msgs || []).slice(-CAP); this.seq = d.seq || this.msgs.at(-1)?.id || 0; this.lastRead = d.lastRead || 0; this.queue = (d.queue||[]).map(q=>({...q}));
    this.ids=Array.isArray(d.ids)?d.ids.slice():pickMembers(this.U);
    this.T.recentNews=this.msgs.filter(m=>m.from==='council'&&m.ref?.news).slice(-8);
    this.nextAmbient = d.nextAmbient || 0; this.nextAi = d.nextAi || 0;
    this.U.ctx.bus.emit('town:chat', { msg: null, unread: this.unread() });
  }
}
