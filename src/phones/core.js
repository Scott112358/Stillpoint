// The phone network: texts and calls between townsfolk (and the player). A text is delivered at once and
// READ later, when the recipient is awake and free enough to look (deterministic delay from their state);
// requests are then decided by the recipient (Jev via ctx.life.jev, rule fallback). Everything runs on game
// time (ctx.time.worldSeconds), so nothing is read, decided or answered while time is paused or held.
import { roll, hash } from './people.js';

const H = 3600;
const requestLimit = 512;
const requestKinds = new Set(['outing','groceries','support','checkin','apology']);
export class Network {
  constructor(ctx, people, log) {
    this.ctx = ctx; this.P = people; this.log = log;
    this.inboxes = new Map(); this.pending = []; this.seq = 0; this.calls = [];
    this.stats = { texts: 0, read: 0, calls: 0, answered: 0, haiku: 0, haikuDropped: 0, jev: 0, fallback: 0 };
    this.haikuStamps = [];
    this.requests = new Map();
  }
  now() { return this.ctx.time.worldSeconds; }
  stamp() { const t = this.ctx.time; return { t: this.now(), day: t.day, clock: t.clockString?.() ?? '' }; }
  box(id) { let b = this.inboxes.get(id); if (!b) { b = []; this.inboxes.set(id, b); } return b; }
  // Seconds (game) before `to` looks at a message: asleep → after they wake; at work → a while; free → soon.
  readDelay(to, urgent, key) {
    if (to === 'player') return 0;
    const P = this.P, n = P.npc(to); if (!n) return 600;
    const r = roll(key), h = this.ctx.time.hour;
    if (P.asleep(n)) {
      if (urgent === 2 && r < 0.65) return 120 + r * 300; // a hospital call at night wakes most people
      const b = P.block(n); let wake = b ? b.e : h + 6; if (wake <= h) wake += 24;
      return (wake - h) * H + 300 + r * 1200;
    }
    if (P.atWork(n)) return (urgent ? 180 : 600) + r * (P.critical(n) ? 2400 : 1500);
    if (n.hidden && n.onBus) return 600 + r * 900;
    return (urgent ? 30 : 120) + r * (urgent ? 240 : 900);
  }
  // text(from, to, text, meta) → Promise<{read, at, msg}>: resolves when read, or unread after `expireH` hours
  text(from, to, text, meta = {}, request) {
    const P = this.P; if (!text || !to || !P.has(from) || !P.has(to)) return Promise.resolve({ read: false, msg: null, why: 'no phone' });
    const msg = { id: `m${++this.seq}`, from, to, text, meta, ...this.stamp(), read: false };
    this.box(to).push(msg); if (this.box(to).length > 60) this.box(to).shift();
    this.stats.texts++;
    if (from !== 'player') P.show(from, false, meta.bubble ?? null);
    this.ctx.bus.emit('phones:text', { from, to, text, meta, id: msg.id });
    this.log(`TEXT ${P.name(from)} → ${P.name(to)}: "${text}"${meta.kind ? ` [${meta.kind}]` : ''}`);
    if (meta.colour) this.colour(msg, from);
    msg.readAt = this.now() + this.readDelay(to, meta.urgent || 0, msg.id + to);
    msg.expire = this.now() + (meta.expireH ?? 8) * H;
    if (request) {
      msg.expire = request.until;
      msg.request = request.key;
      msg.ref = request.ref;
      this.requests.set(msg.request, msg);
      this.pending.push(msg);
      return;
    }
    return new Promise((res) => {
      msg.res = res;
      if (to === 'player') { msg.res = null; res({ read: false, msg, queued: true }); this.onPlayer?.(msg); return; }
      this.pending.push(msg);
    });
  }
  // Only these NPC requests have a second owner waiting on the read.
  // Save a delivery ticket, never the text, a callback or an inbox.
  request(from, to, text, kind, until, ref) {
    if (this.requests.size >= requestLimit || !requestKinds.has(kind) ||
        from === to || ![from,to].every(x => this.P.npc(x)?.role === 'townsfolk' && this.P.has(x))) return;
    const key = crypto.getRandomValues(new Uint32Array(4)).join('-');
    // The owning system records knowledge on read. Sending a tracked
    // request alone must not write the text to the recipient’s memory.
    this.text(from, to, text, {kind, account:true, expireH:(until-this.now())/H}, {key, ref, until});
    return key;
  }
  saveRequests() {
    const rows = [];
    for (const m of this.requests.values()) {
      if (m.expire <= this.now()) continue;
      const {id, request, ref, from, to, t, readAt, readT, expire} = m;
      rows.push({id, request, ref, from, to, t, readAt, readT, expire, kind:m.meta.kind});
    }
    return rows;
  }
  loadRequests(rows) {
    // NPC inboxes are session-only. Even a legacy slot must discard the
    // outgoing slot's texts and pending callbacks. Player threads load separately.
    this.requests.clear();
    this.pending.length = 0;
    this.inboxes.clear();
    if (!Array.isArray(rows) || rows.length > requestLimit) return;
    const now = this.now();
    for (const row of rows) {
      const {id, request, ref, from, to, t, readAt, readT, expire, kind} = row || {};
      if (!/^m\d{1,12}$/.test(id) || !/^\d{1,10}(-\d{1,10}){3}$/.test(request) ||
          this.requests.has(request) || !requestKinds.has(kind) ||
          typeof ref !== 'string' || ref.length > 300 || from === to ||
          ![from,to].every(x => typeof x === 'string' && this.P.npc(x)?.role === 'townsfolk' && this.P.has(x)) ||
          ![t,readAt,expire].every(Number.isFinite) || t > now || readAt < t || expire <= now ||
          expire > t+24*H || readT !== undefined && (!Number.isFinite(readT) || readT < readAt || readT > now)) continue;
      const m = {id, request, ref, from, to, t, readAt, readT, expire, read:readT !== undefined, meta:{kind}};
      this.requests.set(request,m);
      this.seq = Math.max(this.seq, Number(id.slice(1)));
      if (!m.read) this.pending.push(m);
    }
  }
  // call(from, to, {urgent}) → Promise<{answered}> (NPC↔NPC; '999' goes to the emergency module)
  call(from, to, o = {}) {
    const P = this.P; this.stats.calls++;
    const n = P.npc(to); let answered = false;
    if (to === 'player') answered = true;
    else if (n && P.has(n)&&!n.life?.collapsed&&!n.driving&&!n.carried) {
      const r = roll(`${from}>${to}@${Math.floor(this.now() / 600)}`);
      answered = P.asleep(n) ? (o.urgent === 2 && r < 0.6) : P.atWork(n) ? r < (P.critical(n) ? 0.35 : 0.7) : n.onBus ? r < 0.5 : r < 0.9;
    }
    if (answered) this.stats.answered++;
    P.show(from, true, o.line || null); if (answered) P.show(to, true, null);
    const rec = { from, to, ...this.stamp(), answered, reason: o.reason || '' }; this.calls.push(rec); if (this.calls.length > 60) this.calls.shift();
    this.ctx.bus.emit('phones:call', { from, to, answered, reason: o.reason || '' });
    this.log(`CALL ${P.name(from)} → ${P.name(to)}: ${answered ? 'answered' : 'no answer'}${o.reason ? ` (${o.reason})` : ''}`);
    return Promise.resolve({ answered });
  }
  // low-rate: who has read what (game time only)
  tick() {
    const now = this.now();
    for (const [key,m] of this.requests) if (now >= m.expire) this.requests.delete(key);
    if (!this.pending.length) return;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const m = this.pending[i];
      if (m.request) {
        if (!this.requests.has(m.request)) { this.pending.splice(i,1); continue; }
        if (this.ctx.time.paused || this.ctx.time.hold || this.ctx.catchingUp ||
          !this.P.has(m.from) || !this.P.has(m.to)) continue;
      }
      if (now >= m.readAt) {
        // still asleep (a long nap, a night shift): look again later
        if (m.to !== 'player' && this.P.asleep(m.to) && !(m.meta.urgent === 2)) { m.readAt = now + 900; if (now < m.expire) continue; }
        this.pending.splice(i, 1); m.read = true; m.readT = now; this.stats.read++; this.P.show(m.to, false, null);
        try { m.res?.({ read: true, at: now, msg: m }); } catch (e) { console.warn('[phones] read', e); }
      } else if (now > m.expire) { this.pending.splice(i, 1); try { m.res?.({ read: false, msg: m }); } catch {} }
    }
  }
  // ── a yes/no decision by the recipient: Jev P(yes) when available, else a persona/job rule ────────────
  decide(who, kase, fallbackP, key) {
    const jev = this.ctx.life?.jev, P = this.P;
    const done = (p, src) => { const yes = roll(key) < p; if (jev?.count) jev.count('phones.' + (kase.question_kind || 'ask'), src, yes ? 'yes' : 'no'); this.stats[src === 'jev' ? 'jev' : 'fallback']++; return { yes, p, src }; };
    if (!jev?.available) return Promise.resolve(done(fallbackP, 'fallback'));
    const n = P.npc(who);
    const cas = { person: n?.name, age: n?.age, job: n?.job, traits: P.traits(n).slice(0, 4), ...kase };
    return jev.ask('phones', `${who}_${hash(key) % 9999}`, cas, {
      yes: { type: 'noul', instructions: kase.question || 'Do they say yes?', criteria: { true: kase.yes || 'yes, they agree and act on it', false: kase.no || 'no, they cannot or will not' } },
    }).then((a) => { const p = a?.yes?.noul; return Number.isFinite(p) ? done(0.65 * p + 0.35 * fallbackP, 'jev') : done(fallbackP, 'fallback'); }).catch(() => done(fallbackP, 'fallback'));
  }
  // ── occasional Haiku colour on an important message (ambient tier, capped well under budget) ──────────
  colour(msg, from) {
    const b = this.ctx.brain; if (!b?.online || this.ctx.qp('phonesai', '1') === '0') return;
    const now = performance.now(); this.haikuStamps = this.haikuStamps.filter((t) => now - t < 3600e3);
    if (this.haikuStamps.length >= 12 || (this.haikuStamps.length && now - this.haikuStamps[this.haikuStamps.length - 1] < 90e3)) { this.stats.haikuDropped++; return; }
    this.haikuStamps.push(now); this.stats.haiku++;
    const n = this.P.npc(from), voice = n ? `${n.name}, ${n.age}, ${n.job || ''}; ${this.P.traits(n).slice(0, 3).join(', ')}; speech style: ${n.persona?.style || 'plain'}` : 'a hospital ward clerk, kind and brisk';
    b.ask({ tier: 'ambient', maxTokens: 500, temperature: 0.8, timeoutMs: 7000,
      system: 'Rewrite one British text message in the sender\'s own voice. Keep every fact, names and times. Max 30 words. No emojis unless the sender would. Reply with the message only.',
      messages: [{ role: 'user', content: `Sender: ${voice}\nMessage: ${msg.text}` }] })
      .then((r) => { const t = r?.text?.trim().replace(/^["']|["']$/g, ''); if (t && t.length > 8 && t.length < 260 && !msg.readT) { msg.orig = msg.text; msg.text = t; this.log(`  (Haiku re-voiced ${msg.id}: "${t}")`); } }).catch(() => {});
  }
}
