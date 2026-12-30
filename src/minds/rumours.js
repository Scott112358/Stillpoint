// Confident false rumours. Rarely, someone SINCERELY starts a false belief from a real seed ("Patel's ran out of
// bread" becomes "Patel's is closing down"). It travels through ordinary gossip (kind 'rumour') and the town chat,
// believers act on it in small real ways (stock up, sign a petition, avoid a person or a shop), and it ends when
// someone who knows the truth meets believers, the player tells them, or time makes it obvious.
// Bounds: <= maxActive at once, ~rate per game week, harmless topics only (see rumour-seeds.js), never the player.
import { SEEDS, SHORT } from './rumour-seeds.js';
import { patchPlan, blockAt } from '../npc/schedule.js';
import { readers } from './community.js';

const DAY = 86400;
// a player line the dialogue layer already passed to ctx.minds.hearPlayer in the last 10 minutes (real time)
export const heardLive = (M, npc, text) => { const at = M.heard?.get(`${M.npc(npc)?.id}|${text}`); return at != null && Date.now() - at < 600000; };
function challenges(M,r,text){
  const normal=s=>String(s||'').toLowerCase().replace(/’/g,"'");
  const named=r.subject?M.npc(r.subject)?.name:null;
  const subject=[named,...(r.subject?[]:[r.P,r.place])].filter(Boolean).map(normal);
  const words={closing:'(?:clos(?:ing|ed down)|shut(?:ting| down))',pier:'(?:selling|sold off|for sale)',
    council:'from the council',bakery:'(?:frozen|from a factory)'}[r.key];
  if(!words)return false;
  const denial=new RegExp("\\b(?:not|isn'?t|aren'?t|wasn'?t|nobody is|no one is) (?:being )?"+words+"\\b");
  const wrong=/\b(?:not true|isn'?t true|untrue|nonsense|made up|false|just a rumou?r|just gossip)\b/;
  if(String(text).trim().endsWith('?'))return false;
  return normal(text).split(/[.!?;,]|\b(?:and|but)\b/).some(s=>subject.some(name=>(' '+s+' ').includes(' '+name+' '))&&
    (denial.test(s)||wrong.test(s)&&new RegExp('\\b'+words+'\\b').test(s)));
}
const has = (n, t) => n?.traits?.includes(t);
const pickW = (arr, w, rnd) => { const ws = arr.map(w); let r = rnd() * ws.reduce((x, y) => x + y, 0.0001); for (let i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; };

export class Rumours {
  constructor(M) {
    this.M = M; this.items = []; this.idN = 1; this.rate = 1.5; this.maxActive = 2; this.lastStartDay = -9; this.acts = []; this.acc = 0; this.posted = new Map();
    const bus = M.ctx.bus, safe = (fn) => (e) => { try { fn(e); } catch (er) { console.warn('[minds rumours]', er); } };
    bus.on('minds:share', safe((e) => this.onShare(e)));
    bus.on('town:chat', safe((e) => this.onChat(e)));
    bus.on('npc:dialogueEnd', safe((e) => { for (const t of e?.transcript || []) if (t.role === 'player' && e.npc && !heardLive(M, e.npc, t.text)) this.hearPlayer(e.npc, t.text); }));
    bus.on('econ:shortage', safe((e) => {
      if(!e||e.sim||!SEEDS.closing.places.includes(e.placeId)||M.now().day-this.lastStartDay<2||
        this.active().some(r=>r.key==='closing'))return;
      const starter=this.sys?.list.find(n=>this.adult(n)&&n.at===e.placeId&&n.workPlace!==e.placeId&&
        !n.life?.hospital&&!n.life?.collapsed&&!n.carried&&(n.inside||n.settled));
      if(starter && M.rnd()<.2*this.rate/1.5)this.start({key:'closing',place:e.placeId,seedText:e.text,starter:starter.id});
    }));
    bus.on('time:hour', safe(() => this.onHour()));
  }
  get sys() { return this.M.sys; }
  active() { return this.items.filter((r) => r.state === 'spreading'); }
  get(id) { return this.items.find((r) => r.id === id) || null; }
  bySid(sid) { return sid ? this.items.find((r) => r.sid === sid || r.truthSid === sid) : null; }
  adult(n) { return n && !n.life?.dead && !n.departed && n.age >= 16 && n.role !== 'story'; }
  // ── starting one ──
  start(o = {}) {
    const M = this.M, sys = this.sys; if (!sys) return null;
    const act = this.active(); if (!o.force && act.length >= this.maxActive) return null;
    const keys = o.key && SEEDS[o.key] ? [o.key] : Object.keys(SEEDS).filter((k) => !act.some((r) => r.key === k)); if (!keys.length) return null;
    const key = keys[Math.floor(M.rnd() * keys.length)], S = SEEDS[key], adults = sys.list.filter((n) => this.adult(n));
    let place = null, subject = null, P;
    if (S.person) { const c = adults.filter((n) => n.rel.size < 8).concat(adults); subject = o.subject ? M.npc(o.subject) : c[Math.floor(M.rnd() * c.length)]; if (!subject) return null; P = subject.first; }
    else { const ps = S.places.filter((p) => M.ctx.layout?.place?.(p)); place = o.place || ps[Math.floor(M.rnd() * ps.length)]; if (!place) return null; P = SHORT[place] || sys.placeName(place); }
    const staff = place ? adults.filter((n) => n.workPlace === place || n.work === place) : subject ? [subject] : [];
    const starter = o.starter ? M.npc(o.starter) : pickW(adults.filter((n) => n !== subject && !staff.includes(n)), (n) => 1 + (has(n, 'gossip') ? 2 : 0) + (has(n, 'chatty') ? 1 : 0) + (has(n, 'anxious') ? 1 : 0) + (n.persona?.social === 'extrovert' ? 0.8 : 0) + (n.persona?.outlook === 'conspiracy' ? 1 : 0), () => M.rnd());
    if (!starter) return null;
    const day = M.now().day, r = { id: `r${this.idN++}`, key, effect: S.effect, claim: S.claim(P), truth: S.truth(P), seedText: o.seedText || S.seed(P), chat: S.chat(P), P, kw: [...S.kw, P.toLowerCase(), ...(place ? [place] : [])],
      origin: starter.id, place, subject: subject?.id || null, about: [place, subject?.id].filter(Boolean), v: S.v, sid: M.newSid(), truthSid: M.newSid(), state: 'spreading', debunkedBy: null,
      believers: new Set(), doubters: new Set(), knows: new Map(), day0: day, t0: M.now().t, ttl: 3 + Math.floor(M.rnd() * 3), acts: 0, posts: 0, petition: null, avoided: 0 };
    for (const n of staff.slice(0, 3)) r.knows.set(n.id, { by: 'self', sure: true });
    this.items.push(r); this.lastStartDay = day; if (this.items.length > 24) this.items.splice(0, this.items.findIndex((x) => x.state !== 'spreading'));
    const f = M.file(starter.id); f.heard.add(r.sid);
    this.believe(starter.id, r, null, 'origin', true);
    M.note(`EMERGENT rumour ${r.id}: ${starter.name} sincerely believes "${r.claim}" (seed: ${r.seedText})`);
    M.ctx.bus.emit('minds:rumour', { id: r.id, state: 'started', claim: r.claim, truth: r.truth, origin: starter.id });
    return r;
  }
  // ── believing, doubting, correcting ──
  believe(id, r, from, channel, sure = false) {
    const M = this.M, n = M.npc(id); if (!n || r.state !== 'spreading' || r.believers.has(id) || r.knows.has(id) || r.doubters.has(id) || n.life?.dead || n.departed || n.age < 13) return false;
    const p = n.persona || {}; let c = sure ? 1 : channel === 'chat' ? 0.65 : 0.8;
    if (has(n, 'sceptical') || p.temperament === 'cynical' || p.outlook === 'logical') c *= 0.5; if (p.outlook === 'conspiracy' || p.temperament === 'anxious') c = Math.min(0.95, c * 1.2);
    if (from && M.closeness(n, from) > 0.5) c = Math.min(0.97, c + 0.1);
    const f = M.file(id), key = `rumour:${r.id}`; let m = f.mems.find((x) => x.sid === r.sid);
    if (!sure && M.rnd() > c) { r.doubters.add(id); if (m) { m.key = key; m.about = r.about.slice(); if (m.text.length < 140) m.text += ' Not sure I believe it.'; f.dirty = true; } return false; }
    r.believers.add(id);
    if (!m) m = M.add(id, { kind: 'rumour', key, sid: r.sid, heardFrom: from?[from]:[], source:from||'self', text: from ? (M.first(from)||'Someone')+' said '+r.claim+'. I haven’t checked.': `Reckon ${r.claim}: ${r.seedText}. Haven't asked anyone.`, tell: `${r.claim}, apparently`, about: r.about.slice(), valence: r.v, priority: 'high' });
    else { m.key = key; m.about = r.about.slice(); m.priority = 'high'; m.valence = r.v; if (!/checked|asked/.test(m.text) && m.text.length < 140) m.text += ' Haven\'t checked.'; }
    if (m) f.dirty = true;
    this.acts.push({ who: id, rid: r.id, t: M.now().t + (20 + M.rnd() * 160) * 60, exp: M.now().t + 8 * 3600 });
    if (!sure && r.posts < 4 && (has(n, 'gossip') || has(n, 'chatty') || p.temperament === 'anxious') && M.rnd() < 0.3) this.post(id, r);
    if (sure && M.rnd() < 0.85) this.post(id, r);
    return true;
  }
  correct(id, r, by, sure = false) {
    const M = this.M, n = M.npc(id); if (!n || !r.believers.has(id)) return false;
    r.believers.delete(id); r.knows.set(id, { by, sure }); r.debunkedBy ||= by; this.acts = this.acts.filter((a) => !(a.who === id && a.rid === r.id));
    const f = M.file(id), m = f.mems.find((x) => x.key === `rumour:${r.id}`) || f.mems.find((x) => x.sid === r.sid), dup = f.mems.find((x) => x.sid === r.truthSid && x !== m);
    if (dup) f.mems.splice(f.mems.indexOf(dup), 1);
    const tail = n.persona?.temperament === 'cynical' ? ' Typical.' : n.persona?.temperament === 'anxious' ? ' Silly of me to worry.' : ' Glad I didn\'t make a fuss.';
    const text = `Turns out that was nonsense: ${r.truth}.${tail}`;
    if (m) { m.text = text; m.tell = `it turns out ${r.truth}`; m.sid = r.truthSid; m.valence = 0.15; m.priority = 'high'; m.about = r.about.slice(); m.orig = m.orig || `${r.claim}`; m.drift = `${m.drift || ''}${m.drift ? '+' : ''}debunked`; f.dirty = true; }
    else M.add(id, { kind: 'rumour', key: `rumour:${r.id}`, sid: r.truthSid, text, tell: `it turns out ${r.truth}`, about: r.about.slice(), valence: 0.15, priority: 'high' });
    if(m){
      m.heardFrom=dup?.heardFrom || (by && by!==id?[by]:[]);
      m.source=m.heardFrom[0]||'self';
    }
    f.heard.add(r.truthSid);
    if (id === r.origin) { // the starter is a bit embarrassed; whoever put them right is a touch less warm for a while
      M.add(id, { kind: 'rumour', key: `embarrassed:${r.id}`, text: `Got that wrong about ${r.P}. Bit embarrassing.`, about: r.about.slice(), valence: -0.3, priority: 'low' });
      const o = M.npc(by); if (o && o !== n) this.sys?.social?.bond(n, o, -2); else if (by === 'player') n.relationshipWithPlayer = Math.max(-100, (n.relationshipWithPlayer || 0) - 1);
    }
    M.ctx.bus.emit('minds:rumour', { id: r.id, state: 'corrected', npc: id, by, left: r.believers.size });
    if (!r.believers.size) this.settle(r, r.debunkedBy);
    return true;
  }
  teach(id, r, by, sure = false) {
    const M = this.M, n = M.npc(id); if (!n || r.knows.has(id) || r.believers.has(id)) return false;
    r.knows.set(id, { by, sure }); r.doubters.delete(id); const f = M.file(id); f.heard.add(r.truthSid);
    const stale=f.mems.find(x=>x.sid===r.sid);
    if(stale){stale.text='I had doubts about the rumour concerning '+r.P+'.';stale.drift='resolved';delete stale.tell;f.dirty=true;}
    if (!f.mems.some((x) => x.sid === r.truthSid)) M.add(id, { kind: 'rumour', heardFrom:[by], source:by, key: `rumourtruth:${r.id}`, sid: r.truthSid, text: `${by === 'player' ? 'The stranger says' : 'I know now'} it isn't true that ${r.claim}: ${r.truth}.`, tell: `it turns out ${r.truth}`, about: r.about.slice(), valence: 0.1, priority: 'low' });
    return true;
  }
  settle(r, by) {
    if (r.state !== 'spreading') return; r.state = 'debunked'; r.debunkedBy ||= by; r.day1 = this.M.now().day;
    const keeper = [...r.knows].find(([id, k]) => k.sure && id !== r.origin); if (keeper && by!=='time' && by!=='disputed' && r.posts < 6) this.post(keeper[0], r, `For the record: ${r.truth}.`);
    this.M.note(`rumour ${r.id} "${r.claim}" debunked by ${r.debunkedBy}`); this.M.ctx.bus.emit('minds:rumour', { id: r.id, state: 'debunked', by: r.debunkedBy });
  }
  post(from, r, text) {
    if(!readers(this.M).some(n=>n.id===from))return;
    try { const t = text || r.chat; r.posts++; this.posted.set(t, r.id); if (this.posted.size > 30) this.posted.delete(this.posted.keys().next().value); this.M.ctx.town?.chat?.post?.({ from, text: t, kind: 'rumour', rid: r.id }); } catch {}
  }
  // ── how it travels ──
  // Meeting someone who knows the answer isn't enough. onShare below
  // requires the actual correction and a listener who took it in.
  encounter(a,b) { // explicit off-screen exchange, also used by the sim harness
    for(const [from,to] of [[a,b],[b,a]]){
      const m=this.pickFor(from.id,this.M.file(to.id));
      if(m)return this.M.gossip.share(from.id,to.id,{memory:m});
    }
  }
  pickFor(fromId,T) {
    for(const r of this.items) {
      const known=r.knows.get(fromId);
      if(!known || T.heard.has(r.truthSid))continue;
      const m=this.M.file(fromId)?.mems.find(x=>x.sid===r.truthSid);
      if(m)return m;
      if(known.sure&&r.state==='spreading')return {kind:'rumour',sid:r.truthSid,about:r.about.slice(),
        tell:r.truth,text:r.truth,valence:.15,priority:'high',source:'self'};
    }
    return null;
  }
  onShare(e) {
    if (!e || e.priority === 'dropped' || !e.memory) return; const r = this.bySid(e.memory.sid); if (!r) return;
    if (e.memory.sid === r.sid) this.believe(e.to, r, e.from, 'gossip');
    else if (r.believers.has(e.to)) this.correct(e.to, r, e.from, false); else this.teach(e.to, r, e.from, false);
  }
  onChat(e) { // the town chat is gossip at scale: a few readers take it in
    const msg = e?.msg; if (!msg || msg.kind !== 'rumour') return; const r = this.get(msg.rid) || this.get(this.posted.get(msg.text)); if (!r || r.state !== 'spreading') return;
    const pool = readers(this.M).filter(n=>this.adult(n)&&n.id!==msg.from&&!r.believers.has(n.id)&&!r.knows.has(n.id)&&!r.doubters.has(n.id)); const M = this.M;
    for (let i = 0; i < 3 && pool.length; i++) { const n = pool.splice(Math.floor(M.rnd() * pool.length), 1)[0]; if (M.rnd() < 0.5) this.believe(n.id, r, msg.from, 'chat'); }
  }
  // the player tells people it isn't true (called when a conversation ends; also exported for the dialogue layer)
  hearPlayer(npcOrId, text) {
    const n = this.M.npc(npcOrId); if (!n || !text) return { debunked: false };
    for (const r of this.active()) {
      if (!r.believers.has(n.id)||!challenges(this.M,r,text)) continue;
      const rel = n.relationshipWithPlayer || 0, p = n.persona || {}; let trust = rel > 10 ? 0.9 : rel > -10 ? 0.65 : 0.25; if (p.outlook === 'conspiracy') trust -= 0.25;
      if(this.M.rnd()>=trust)return {debunked:false,rumour:r.id,line:'I’ll believe that when I see it.'};
      // A credible challenge can stop the behaviour. It cannot impart
      // an unspoken explanation, or give this listener a correction to sell.
      const f=this.M.file(n.id),m=f?.mems.find(a=>a.sid===r.sid);
      if(m){
        m.text='The visitor disputed the story about '+r.P+'. I should check.';
        m.drift='resolved';m.heardFrom=['player'];m.source='player';delete m.tell;
        f.dirty=true;
      }
      r.believers.delete(n.id);
      r.doubters.add(n.id);
      this.acts=this.acts.filter(a=>a.who!==n.id||a.rid!==r.id);
      if(!r.believers.size)this.settle(r,'disputed');
      return {debunked:true,rumour:r.id,line:'I’d better check before I pass it on, then.'};
    }
    return { debunked: false };
  }
  // ── time ──
  onDay() {
    const M = this.M, day = M.now().day; if (!this.sys) return;
    this.items = this.items.filter((r) => r.state === 'spreading' || day - (r.day1 ?? day) < 12);
    if (this.active().length < this.maxActive && day - this.lastStartDay >= 2 && M.rnd() < this.rate / 7) this.start();
  }
  onHour() { // Stale gossip loses its hold. Time alone doesn't supply the truth.
    const M=this.M, day=M.now().day;
    for(const r of this.active()){
      if(day-r.day0<r.ttl)continue;
      for(const id of [...r.believers]){
        if(M.rnd()>=.12)continue;
        r.believers.delete(id);
        r.doubters.add(id);
        const f=M.file(id), m=f?.mems.find(x=>x.sid===r.sid);
        if(m){
          m.text='I heard something about '+r.P+' but never checked it.';
          delete m.tell;
          m.priority='low';m.drift='resolved';m.valence=0;f.dirty=true;
        }
        this.acts=this.acts.filter(a=>a.who!==id||a.rid!==r.id);
        if(!r.believers.size)this.settle(r,'time');
      }
    }
  }
  tick(worldDt) {
    this.acc += worldDt; if (this.acc < 600 || !this.acts.length) { if (this.acc >= 600) this.acc = 0; return; } this.acc = 0; this.runActs();
  }
  runActs(virtual = false) {
    const M = this.M, now = M.now();
    for (const a of [...this.acts]) {
      const r = this.get(a.rid), n = M.npc(a.who); if (!r || !n || n.life?.dead || n.departed || r.state !== 'spreading' || now.t > a.exp) { this.acts.splice(this.acts.indexOf(a), 1); continue; }
      if (now.t < a.t) continue; if (this.act(r, n, a, virtual || !!M.vclock)) this.acts.splice(this.acts.indexOf(a), 1);
    }
  }
  act(r, n, a, virtual) { // one small real thing a believer does. Returns true when done.
    const M = this.M, now = M.now(), note = (text, key, v = 0.1) => M.add(n.id, { kind: 'rumour', key: `rumouract:${r.id}`, text, about: r.about.slice(), valence: v, priority: 'low' }, { quiet: true });
    if (r.effect === 'stock') {
      if (!virtual) {
        const b = n.plan && blockAt(n.plan, now.hour); if (n.override || n.talkingToPlayer || !b || ['work', 'school', 'sleep', 'away'].includes(b.kind) || now.hour < 8 || now.hour > 20.5 || M.ctx.econ?.isOpen?.(r.place) === false) return false;
        n.plan = patchPlan(n.plan, now.hour + 0.05, Math.min(23, now.hour + 0.8), 'shop', r.place); n.goalBlock = null; M.ctx.bus.emit('npc:planChanged', { npc: n, place: r.place, why: `to stock up at ${r.P}` });
      }
      note(`Planned to pop to ${r.P} to stock up, just in case.`);
    } else if (r.effect === 'petition') {
      const pt = r.petition ||= { by: n.id, signers: [] }; if (pt.signers.includes(n.id)) return true; pt.signers.push(n.id);
      if (pt.by === n.id) { note(`Started a petition: ${r.claim}. No you don't.`, null, -0.1); this.post(n.id, r, `Petition going round: don't let them sell ${r.P}! Ask ${n.first}.`); }
      else { note(`Signed ${M.first(pt.by)}'s petition about ${r.P}.`); this.sys?.social?.bond(n, M.npc(pt.by), 1.5); }
      if (pt.signers.length === 5) { this.post(n.id, r, `${pt.signers.length} signatures already on the ${r.P} petition!`); M.ctx.bus.emit('minds:petition', { rumour: r.id, signers: pt.signers.slice(), place: r.place }); }
    } else if (r.effect === 'avoid-person') {
      const s = M.npc(r.subject); if (!s || s === n) return true; const B = M.behave, g = B.grudges.get(n.id) || new Map(); g.set(s.id, now.t + 2 * DAY); B.grudges.set(n.id, g);
      note(`Keeping out of ${s.first}'s way. You never know who's listening.`, null, -0.2);
    } else if (r.effect === 'avoid-place') {
      r.avoided++; note(`Gave ${r.P} a miss today. Not buying frozen bread.`, null, -0.3); M.ctx.bus.emit('minds:footfall', { placeId: r.place, delta: -1, why: r.id });
    }
    r.acts++; M.stats.rumourActs = (M.stats.rumourActs || 0) + 1; return true;
  }
  // ── what to put in prompts ──
  facts(id) {
    const out = [];
    for (const r of this.items) {
      if (r.believers.has(id)) out.push(`You heard that ${r.claim}, and you haven't checked. You believe it. If someone credible tells you it isn't true, you are relieved and say so.`);
      else if (r.state === 'spreading' && r.doubters.has(id)) out.push(`You heard that ${r.claim} but you doubt it.`);
      else if (r.state === 'spreading' && r.knows.has(id)) out.push(`You know it is NOT true that ${r.claim}: ${r.truth}. Set people straight if it comes up.`);
    }
    return out;
  }
  view(r) { return { id: r.id, key: r.key, claim: r.claim, truth: r.truth, origin: r.origin, believers: [...r.believers], doubters: [...r.doubters], knowers: [...r.knows.keys()], debunkedBy: r.debunkedBy, state: r.state, place: r.place, subject: r.subject, effect: r.effect, acts: r.acts, sid: r.sid, truthSid: r.truthSid, petition: r.petition ? r.petition.signers.length : 0, day0: r.day0 }; }
  list() { return this.items.map((r) => this.view(r)); }
  save() { return { idN: this.idN, last: this.lastStartDay, rate: this.rate, items: this.items.map((r) => ({ ...r, believers: [...r.believers], doubters: [...r.doubters], knows: [...r.knows], petition: r.petition })), acts: this.acts }; }
  load(d) {
    if (!d) return; this.posted.clear(); this.idN = d.idN || 1; this.lastStartDay = d.last ?? -9; this.rate = d.rate ?? this.rate; this.acts = d.acts || [];
    this.items = (d.items || []).map((r) => ({ ...r, believers: new Set(r.believers), doubters: new Set(r.doubters), knows: new Map(r.knows) }));
  }
}
