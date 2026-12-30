// The player's phone: threads with the townsfolk who know them (MINDS reputation/recall, else npc
// relationship), texts that come from real things (a rescue they saw, a night at the pub, a cat on a wall,
// the morning's fire engine), and reply choices with real effects (relationships, memories, plans, a
// waypoint). Low rate: at most one new conversation every couple of game hours.
import { txt } from './texts.js';
import { roll } from './people.js';
const pickOf = (a, k) => a[Math.floor(roll(k) * a.length)];

export class PlayerPhone {
  constructor(ctx, P, net, log) {
    this.ctx = ctx; this.P = P; this.net = net; this.log = log;
    this.threads = new Map(); this.nextT = null; this.sentKinds = new Set(); this.invites = []; this.stats = { received: 0, replied: 0, generated: 0 };
    net.onPlayer = (m) => this.receive(m);
  }
  thread(id) { let t = this.threads.get(id); if (!t) { t = { id, name: this.P.name(id), msgs: [], unread: 0, last: 0 }; this.threads.set(id, t); } return t; }
  receive(m) {
    const t = this.thread(m.from); t.name = this.P.name(m.from);
    t.msgs.push({ id: m.id, who: 'them', text: m.text, clock: m.clock, day: m.day, replies: m.meta.replies || null, kind: m.meta.kind, data: m.meta.data || null, msg: m });
    t.unread++; t.last = m.t; this.stats.received++;
    const first = this.P.name(m.from).split(' ')[0];
    this.ctx.ui?.toast?.(`${first}: ${m.text.length > 70 ? m.text.slice(0, 68) + '…' : m.text}`, { icon: '✉', label: 'Text · P', secs: 4.5 });
    this.ctx.bus.emit('phones:playerText', { from: m.from, text: m.text });
  }
  list() { return [...this.threads.values()].sort((a, b) => b.last - a.last); }
  markRead(id) { const t = this.threads.get(id); if (t) { t.unread = 0; for (const x of t.msgs) if (x.msg) x.msg.read = true; } }
  get unread() { let n = 0; for (const t of this.threads.values()) n += t.unread; return n; }
  contacts() {
    const out = new Map();
    for(const r of this.plans?.recs||[])if(r.kind==='meet'&&this.P.has(r.npc))out.set(r.npc,r.name);
    for (const t of this.threads.values()) if (this.P.npc(t.id)) out.set(t.id, t.name);
    for (const n of this.P.list) if (n.metPlayer && (n.relationshipWithPlayer ?? 0) > 5 && this.P.has(n)) out.set(n.id, n.name); // people you've talked to and got on with
    return [...out.entries()].map(([id, name]) => ({ id, name }));
  }
  // the player taps a reply chip
  reply(threadId, msgId, choice) {
    const t = this.threads.get(threadId); if (!t) return; const m = t.msgs.find((x) => x.id === msgId); if (!m || m.chosen) return;
    const r = (m.replies || []).find((x) => x.id === choice); if (!r) return;
    m.chosen = choice; t.msgs.push({ id: `p${Date.now() % 1e7}`, who: 'me', text: r.text, clock: this.ctx.time.clockString?.(), day: this.ctx.time.day });
    t.last = this.ctx.time.worldSeconds; this.stats.replied++;
    this.ctx.bus.emit('phones:text', { from: 'player', to: threadId, text: r.text, meta: { kind: 'reply', to: m.kind } });
    this.log(`TEXT you → ${t.name}: "${r.text}" [reply to ${m.kind}]`);
    this.effect(threadId, m, r);
  }
  rel(id, d) { const n = this.P.npc(id); if (n) n.relationshipWithPlayer = Math.max(-100, Math.min(100, (n.relationshipWithPlayer || 0) + d)); }
  effect(id, m, r) {
    const P = this.P, n = P.npc(id), nm = n?.first || 'they';
    if (r.rel) this.rel(id, r.rel);
    if (r.mem) P.remember(id, r.mem, { priority: r.high ? 'high' : 'low', kind: 'player', about: ['player'], valence: r.val ?? 0.3 });
    if (m.kind === 'pub' && r.id === 'yes' && n) { // a real commitment now: they go, wait, and remember whether you came (plans.js)
      const t = this.ctx.time, h = t.hour, start = Math.max(h + 0.25, 19.5), pub = this.ctx.layout.place('pub');
      const sentDay = m.msg?.t != null ? Math.floor(m.msg.t / 86400) + 1 : t.day; // the invite was for that evening
      if (sentDay !== t.day || h >= 22) { // too late: yesterday's "tonight", or the pub is nearly shut. They don't set off in the small hours
        this.after?.(60, () => this.net.text(id, 'player', pickOf(['Ha, that was last night! Another time x', 'Too late now, we\'ve all gone home. Next week?', 'That was yesterday, you daft thing. Another night?'], id + t.day), { kind: 'pub-noshow' }));
        this.log(`  ${nm}: the invite is stale, no plan`); return;
      }
      if (pub && this.plans) {
        const o = { x: Math.sin(pub.facing), z: Math.cos(pub.facing) };
        this.plans.make(id, { kind: 'meet', place: { id: 'pub', name: pub.name, kind: 'building', venue: true, outdoor: false, x: pub.entrance.x + o.x * 0.9 - o.z * 1.3, z: pub.entrance.z + o.z * 0.9 + o.x * 1.3 }, at: t.worldSeconds + (start - h) * 3600 }, { via: 'text', by: 'npc' });
        this.log(`  ${nm} will meet you at The Stopped Clock at ${start.toFixed(2)}h`);
      }
    }
    if (m.kind === 'news' && r.id === 'ask' && m.data?.how) this.after?.(120, () => this.net.text(id, 'player', m.data.how, { kind: 'news-reply' }));
  }
  // ── generating conversations ────────────────────────────────────────────────
  candidates() {
    const P = this.P, m = this.ctx.minds; let ids = [];
    try { if (m && !m.stub && m.reputation) ids = m.reputation('player')?.known || []; } catch {}
    if (!ids.length) ids = P.list.filter((n) => n.metPlayer || Math.abs(n.relationshipWithPlayer || 0) > 10).map((n) => n.id);
    return ids.map((id) => P.npc(id)).filter((n) => n && P.has(n) && P.adult(n) && !P.asleep(n) && (n.relationshipWithPlayer ?? 0) > -20);
  }
  memoriesAbout(n) {
    const m = this.ctx.minds; try { if (m && !m.stub && m.recall) return m.recall(n.id, { about: 'player', n: 6 }) || []; } catch {}
    return (n.memory || []).filter((x) => x.about === 'player' || /stranger|you|red coat/i.test(x.text || ''));
  }
  tick() {
    const t = this.ctx.time; if (t.hour < 8 || t.hour > 22) return;
    this.invitesTick(); // old saves only: pub invites are plans.js commitments now
    if (this.nextT == null) this.nextT = t.worldSeconds + 1800;
    if (t.worldSeconds < this.nextT) return;
    this.nextT = t.worldSeconds + (1.5 + roll('pp' + Math.floor(t.worldSeconds / 600)) * 2.5) * 3600;
    this.generate();
  }
  generate(force) {
    const P = this.P, t = this.ctx.time, cands = this.candidates(); if (!cands.length && !force) return null;
    const day = t.day, k = (s) => `${s}:${day}`;
    // 1. Personal thanks for a rescue or a witnessed intervention.
    // A warm memory of a meeting, a gift or second-hand news is not evidence.
    for (const n of cands) {
      if (this.sentKinds.has('thanks:' + n.id)) continue;
      const mem = this.memoriesAbout(n).find(x => (x.priority === 'high' || x.notable) &&
        x.valence > 0.2 && !x.heardFrom?.length && (x.source === 'saw it' ?
          x.kind === 'rescue' || x.kind === 'crime' : x.kind === 'rescue' && x.source === 'self'));
      if (mem) { this.sentKinds.add('thanks:' + n.id); return this.send(n, 'thanks', txt('thanks', n.id + day, { where: whereFrom(mem.text) }), [
        { id: 'warm', text: "Just glad everyone's okay.", rel: 8, mem: 'The stranger replied kindly when I thanked them.', val: 0.6 },
        { id: 'shrug', text: 'Anyone would have.', rel: 4, mem: 'The stranger shrugged off my thanks. Modest.', val: 0.4 },
        { id: 'who', text: 'Sorry, who is this?', rel: -3, mem: "Thanked the stranger and they didn't know who I was.", val: -0.2 }], { colour: true }); }
    }
    // 2. what happened in town today: a 999 job that finished
    const D = this.ctx.life?.dispatch, job = D?.done?.slice().reverse().find((j) => j.resolved && !this.sentKinds.has('news:' + j.id));
    if (job && cands.length && roll(k('news')) < 0.6) {
      this.sentKinds.add('news:' + job.id); const n = cands[Math.floor(roll(k('newsw')) * cands.length)];
      const what = job.service === 'fire' ? `the fire ${job.inc?.where || 'in town'}` : job.service === 'ambulance' ? `the ambulance ${job.inc?.where || ''}` : `the police ${job.inc?.where || ''}`;
      const how = job.service === 'fire' ? 'Fire engine had it out in no time' : job.patientName ? `They took ${job.patientName.split(' ')[0]} to St Agnes` : 'All sorted, apparently';
      return this.send(n, 'news', txt('news', n.id + job.id, { what, how }), [{ id: 'ask', text: 'Is everyone okay?', rel: 2 }, { id: 'meh', text: 'Busy day!', rel: 0 }], { data: { how: job.patientName ? `Think so. ${job.patientName.split(' ')[0]}'s family went in to see them.` : 'Yeah, nobody hurt, thank god.' } });
    }
    // 3. an invitation to the pub, from someone who likes you
    const warm = cands.filter((n) => (n.relationshipWithPlayer ?? 0) > 20 || P.closeness?.(n.id, 'player') > 0.3);
    if (warm.length && t.hour > 15 && t.hour < 19.5 && !this.sentKinds.has(k('pub'))) {
      this.sentKinds.add(k('pub')); const n = warm[Math.floor(roll(k('pubw')) * warm.length)];
      return this.send(n, 'pub', txt('pub', n.id + day, {}), [{ id: 'yes', text: "I'll be there.", rel: 3 }, { id: 'no', text: "Can't tonight, sorry.", rel: 0 }]);
    }
    // 4. a neighbour and Mr Miggles
    const home = this.ctx.layout.place('home')?.entrance;
    const nb = home && P.list.filter((n) => n.home && n.home !== 'home' && P.has(n) && P.adult(n) && !this.sentKinds.has('mig:' + n.id) && near(this.ctx.layout, n.home, home, force ? 400 : 60)).sort((a, b) => dist(this.ctx.layout, a.home, home) - dist(this.ctx.layout, b.home, home))[0];
    if (nb && (force || roll(k('mig')) < 0.35)) { this.sentKinds.add('mig:' + nb.id); return this.send(nb, 'miggles', txt('miggles', nb.id + day, {}), [
      { id: 'mine', text: "He's mine, sorry! Shoo him off if he's a pain.", rel: 3, mem: 'The stranger at Flat 3 owns the grey cat. Apologised for him.', val: 0.3 },
      { id: 'spirit', text: 'He thinks he owns the street. Give him a stroke from me.', rel: 5, mem: "Mr Miggles belongs to the stranger at Flat 3. They're nice about it.", val: 0.5 }]); }
    return null;
  }
  send(n, kind, text, replies, o = {}) { this.stats.generated++; return this.net.text(n.id, 'player', text, { kind, replies, colour: o.colour, data: o.data }); }
  // did the player turn up to the pub?
  invitesTick() {
    const h = this.ctx.time.hour, pp = this.ctx.player?.position, pub = this.ctx.layout.place('pub');
    for (const iv of this.invites) {
      if (iv.done || iv.day !== this.ctx.time.day) continue;
      if (h >= iv.from && h <= iv.until && pp && pub && Math.hypot(pp.x - pub.x, pp.z - pub.z) < 22) { iv.done = true; this.rel(iv.who, 12); this.P.remember(iv.who, 'The stranger came to the pub like they said. Good night.', { priority: 'high', kind: 'player', about: ['player'], valence: 0.7 }); this.net.text(iv.who, 'player', txt('pubCame', iv.who, {}), { kind: 'pub-came' }); this.log(`PUB you turned up; ${this.P.name(iv.who)} is pleased (+12)`); }
      else if (h > iv.until) { iv.done = true; this.rel(iv.who, -5); this.P.remember(iv.who, "The stranger said they'd come to the pub and didn't.", { kind: 'player', about: ['player'], valence: -0.3 }); this.net.text(iv.who, 'player', txt('pubNoShow', iv.who, {}), { kind: 'pub-noshow' }); this.log(`PUB you didn't show; ${this.P.name(iv.who)} (-5)`); }
    }
  }
}
function whereFrom(text) { const m = /(outside|on|in|at) ([A-Z][\w' &]+)/.exec(text || ''); return m ? `${m[1]} ${m[2]}` : 'earlier'; }
function dist(L, homeId, p) { const q = L.place(homeId)?.entrance; return q ? Math.hypot(q.x - p.x, q.z - p.z) : 1e9; }
function near(L, homeId, p, r) { const q = L.place(homeId)?.entrance; return q && Math.hypot(q.x - p.x, q.z - p.z) < r && homeId !== 'home'; }
