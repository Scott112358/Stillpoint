// Gossip: what one person passes on to another, and how the listener files it. Plus the off-screen social
// life: every half game hour, people who are in the same place (work, pub, café, home, school) may chat,
// pass things on, fall out or do each other a kindness. Near the camera the real chats (social.js) do this.
import { salience } from './store.js';
import { blockAt } from '../npc/schedule.js';
import { extroversion } from '../npc/persona.js';
import { whisper } from './whispers.js';
import { localReport } from '../npc/interview.js';
import { ordinaryMemory } from './accounts.js';
import { disagreement,estranged } from '../town/estrangement.js';
import { sharedVenue } from '../town/attachment-loyalty.js';

const PLACE_CHAT = { pub: 0.55, cafe: 0.45, bakery: 0.3, school: 0.35, park: 0.2, promenade: 0.2, pier: 0.2, square: 0.25, market: 0.25, gym: 0.25, church: 0.3, library: 0.12 };
const PRIVATE = new Set(['health', 'news', 'argument']);
const NOT_NEWS = new Set(['opinion','reflection','initiative','advert','snippet','chat', 'work', 'routine', 'seen', 'gist', 'shop', 'text']);
const lead = (s, n = 90) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s\S*$/, '')}…` : s).replace(/[.!]$/, '');
const has = (n, t) => n?.traits?.includes(t);
const mixedAge = (a, b) => (a.age < 16) !== (b.age < 16) && Math.abs(a.age - b.age) > 12 && a.rel.get(b.id)?.kind !== 'family';

export class Gossip {
  constructor(M) { this.M = M; this.acc = 0; this.tickN = 0; }
  get sys() { return this.M.sys; }
  // How keen `a` is to pass something on to `b` (0..1).
  willing(a, b) {
    const p = a.persona || {}, c = this.M.closeness(a, b);
    let w = 0.3 + 0.4 * extroversion(p) + (has(a, 'gossip') || has(a, 'nosy') ? 0.2 : 0) + c * 0.2;
    if (p.social === 'introvert' && c < 0.3) w -= 0.2;
    return Math.max(0.05, Math.min(0.95, w));
  }
  // What would `F` tell `T` right now? Highest salience × relevance to the listener × freshness.
  pick(fromId, toId) {
    const M = this.M, F = M.file(fromId), T = M.file(toId), a = M.npc(fromId), b = M.npc(toId); if (!F || !T || !a || !b) return null;
    const now = M.now(), cl = M.closeness(a, b), p = a.persona || {};
    const boost = (M.fixations?.pickFor(fromId, T, b) || M.rumours?.pickFor(fromId, T, b)); if (boost && M.rnd() < 0.6) return boost; // a fixation they mention to everyone; a correction they spread
    let best = null, bs = 0.12;
    for (const m of F.mems) {
      if (m.drift==='resolved' || NOT_NEWS.has(m.kind) || m.key?.startsWith('avoid:') || (m.sid && T.heard.has(m.sid)) || m.about.includes(toId)) continue;
      if (!ordinaryMemory(m)||PRIVATE.has(m.kind) && cl < 0.35) continue;
      if (m.kind === 'uncanny' && !['conspiracy', 'spiritual', 'superstitious'].includes(p.outlook) && p.social !== 'extrovert' && this.M.rnd() < 0.7) continue;
      const hops = m.heardFrom?.length || 0; if (hops >= 5 || (m.priority === 'low' && hops >= 1 && M.rnd() < 0.5)) continue;
      const age = Math.max(0, now.t - (m.lastT ?? m.t)) / 86400;
      let rel = 0.15; for (const s of m.about) rel = Math.max(rel, s === 'player' ? (b.relationshipWithPlayer > 30 ? 0.7 : 0.4) : s === fromId ? cl : M.closeness(b, s));
      const sc = salience(m) * (0.4 + 0.6 * rel) * Math.exp(-age / 2.5) * (1 - 0.12 * hops);
      if (sc > bs) { bs = sc; best = m; }
    }
    return best;
  }
  // What `from` would tell `to`, with this telling's drift already decided so the spoken line and the filed memory agree.
  prepare(fromId, toId) {
    const m = this.pick(fromId, toId); if (!m) return null; const M = this.M, a = M.npc(fromId), b = M.npc(toId), F = M.file(fromId);
    if (!m.sid) { m.sid = M.newSid(); F.heard.add(m.sid); F.dirty = true; }
    const origin = m.heardFrom?.length ? m.heardFrom[m.heardFrom.length - 1] : a.id;
    if (!m.tell) m.tell = m.heardFrom?.length ? lead(m.text.replace(/^\w+ told me:? /, ''), 120) : `${M.first(origin) || 'someone'} said "${lead(m.text, 100)}"`;
    const w = whisper(M, a, b, m, m.tell);
    // Even an unchanged telling is a completed roll. Don't embellish it
    // again when the listener files the sentence they actually heard.
    return { ...m, tell: w.tell, _w: w, _orig: m };
  }
  // The listener decides what it's worth to them: high (close to the teller or the people in it), low, or not at all.
  judge(mem, listener, teller) {
    const M = this.M, p = listener.persona || {}, hops = (mem.heardFrom?.length || 0) + 1;
    const cT = M.closeness(listener, teller); let cS = 0;
    for (const s of mem.about) cS = Math.max(cS, s === 'player' ? M.closeness(listener, 'player') : s === listener.id ? 1 : M.closeness(listener, s));
    const bond = Math.max(cT, cS);
    let k = 1;
    if (p.social === 'extrovert') k *= 1.1; else if (p.social === 'introvert') k *= 0.9;
    if (has(listener, 'gossip') || has(listener, 'nosy')) k *= 1.2;
    if (p.temperament === 'self-centred' && cS < 0.5) k *= 0.7;
    if (p.temperament === 'anxious' && mem.valence < 0) k *= 1.25;
    if (p.temperament === 'good-natured' && (mem.kind === 'rescue' || mem.kind === 'kindness')) k *= 1.15;
    if (mem.kind === 'uncanny') k *= { conspiracy: 1.6, spiritual: 1.4, superstitious: 1.3, devout: 1.1, logical: 0.6, atheist: 0.7 }[p.outlook] || 1;
    const v = salience({ ...mem, priority: 'high' }) * (mem.priority === 'high' ? 1 : 0.7) * (0.3 + 0.7 * bond) * Math.max(0.2, 1 - 0.15 * (hops - 1)) * k;
    return { score: v, priority: v >= 0.5 && bond >= 0.4 ? 'high' : v >= 0.26 || mem.kind === 'fixation' ? 'low' : null, bond };
  }
  share(fromId, toId, opts = {}) {
    const M = this.M, a = M.npc(fromId), b = M.npc(toId); if (!a || !b || a === b) return null;
    const F = M.file(a.id), T = M.file(b.id); if (!F || !T) return null;
    if (a.life?.dead || b.life?.dead || a.departed || b.departed) return null;
    const given = opts.memory || this.pick(a.id, b.id); if (!given) return null;
    if(!ordinaryMemory(given)||!ordinaryMemory(given._orig||given))return null;
    const mem = given._spoken || given._orig || given;
    if(given._orig&&mem.sid!==given.sid)return null;
    if(mem.drift==='resolved')return null;
    if (!mem.sid) { mem.sid = M.newSid(); F.heard.add(mem.sid); F.dirty = true; }
    if (T.heard.has(mem.sid)) return null;
    const origin = mem.heardFrom?.length ? mem.heardFrom[mem.heardFrom.length - 1] : a.id;
    const tell0 = mem.tell || (mem.heardFrom?.length ? lead(mem.text.replace(/^\w+ told me:? /, ''), 120) : `${M.first(origin) || 'someone'} said "${lead(mem.text, 100)}"`);
    if (!mem.tell) mem.tell = tell0;
    const w = given._w || whisper(M, a, b, mem, tell0), tell = w.tell; if (w.kind) M.stats.drifted = (M.stats.drifted || 0) + 1;
    M.knowledge?.rememberShare(a.id,b.id,mem,tell,opts.channel);
    const j = this.judge(mem, b, a);
    const r=mem.kind==='rumour'&&M.rumours?.bySid(mem.sid);
    if(r && mem.sid===r.truthSid && r.believers.has(b.id))j.priority||='low';
    T.heard.add(mem.sid); T.dirty = true;
    let stored = null;
    if (j.priority) {
      const p = b.persona || {}, she = a.sex === 'f' ? ['she', 'her'] : a.sex === 'm' ? ['he', 'him'] : ['they', 'them'];
      const said = tell.split(a.name).join(she[1]).replace(new RegExp(`^${a.first}\\b`), she[0]).replace(new RegExp(`\\b${a.first}\\b`, 'g'), she[1]);
      let text = `${a.first} told me ${said}.`, val = mem.valence * (0.5 + 0.5 * j.bond);
      if (text.length < 125) {
        if (p.temperament === 'cynical' && mem.valence > 0.5) { text += ' Bit convenient, if you ask me.'; val *= 0.3; }
        else if (mem.kind === 'uncanny' && p.outlook === 'conspiracy') text += ' They\'re not telling us something.';
        else if (mem.kind === 'uncanny' && p.outlook === 'logical') text += ' There\'ll be an explanation.';
        else if (mem.kind === 'rescue' && (p.outlook === 'devout' || p.outlook === 'spiritual')) text += ' Someone was watching over her.';
        else if (p.temperament === 'anxious' && mem.valence < -0.3) text += ' Could have been any of us.';
      }
      stored = M.add(b.id, { text, tell, sid: mem.sid, kind: mem.kind, about: w.about || mem.about, orig: w.drift ? w.orig : undefined, drift: w.drift || undefined, hops: (mem.heardFrom?.length || 0) + 1, valence: val, priority: j.priority, source: a.name, heardFrom: [a.id, ...(mem.heardFrom || [])] });
      if (stored && mem.about.includes('player')) b.relationshipWithPlayer = Math.max(-100, Math.min(60, b.relationshipWithPlayer + Math.sign(val) * (j.priority === 'high' ? 4 : 1.5)));
      M.stats.shared++; M.stats[j.priority === 'high' ? 'sharedHigh' : 'sharedLow']++;
    } else M.stats.dropped++;
    this.M.ctx.bus.emit('minds:share', { from: a.id, to: b.id, memory: stored || mem, priority: j.priority || 'dropped', sid: mem.sid, hops: (mem.heardFrom?.length || 0) + 1, channel: opts.channel || 'chat' });
    if (stored && (mem.kind === 'rescue' || j.priority === 'high')) this.M.note(`${a.name} told ${b.name} (${j.priority}, hop ${(mem.heardFrom?.length || 0) + 1}): ${lead(stored.text, 110)}`);
    return stored;
  }
  // ── where someone is, for the off-screen life ──
  locOf(n, virtual, hour) {
    if (n.life?.dead || n.life?.hospital || n.life?.collapsed || n.life?.holiday?.away || n.departed) return null;
    if (n.role === 'story' && !n.plan) { // story townsfolk (Nell): an abstract day at work, then out or home
      if (n.id.startsWith('story_') || !n.home || (!virtual && !n.hidden && n.distCam < (this.sys?.lod?.mid || 75))) return null;
      const h = hour, day = this.M.now().day, w = n.work && n.work[0] !== '@' ? n.work : null;
      return h >= 8 && h < 15 && w ? { place: w, kind: 'work' } : h >= 19 && h < 22.5 && day % 2 ? { place: 'pub', kind: 'pub' } : h >= 7 && h < 23 ? { place: n.home, kind: 'home' } : null;
    }
    if (virtual) { const b = blockAt(n.plan, hour); if (!b || b.kind === 'sleep' || b.kind === 'away') return null; const roam = ['stroll', 'patrol', 'rounds', 'browse'].includes(b.kind); return { place: roam ? null : b.place, kind: b.kind, b }; }
    if (n.carried || n.talkingToPlayer || n.onBus) return null;
    const b = n.goalBlock; if (b?.kind === 'sleep') return null;
    const live = !n.hidden && !n.inside && n.distCam < (this.sys?.lod?.mid || 75);
    const place = n.at || (n.settled ? b?.place : null);
    return place ? { place, kind: b?.kind, b, live } : null;
  }
  // every 30 game minutes (or per virtual half hour in fast-forward)
  lifeTick(virtual, hour = this.M.now().hour) {
    const sys = this.sys; if (!sys) return;
    this.tickN++; const R = () => this.M.rnd();
    const groups = new Map();
    for (const n of sys.list) {
      const L = this.locOf(n, virtual, hour); if (!L) continue;
      this.routineMemory(n, L);
      if (!L.place || L.live) continue;
      (groups.get(L.place) || groups.set(L.place, []).get(L.place)).push(n);
    }
    let meets = 0, incidents = 0;
    for (const [place, g] of groups) {
      if (g.length < 2) continue;
      const kind = place.startsWith('res_') || place.startsWith('flat_') || place === 'nell_home' ? 'home' : place;
      const base = kind === 'home' ? 0.45 : PLACE_CHAT[place] ?? 0.22;
      for (const a of g) {
        if (meets > 80) break;
        const soc = 0.6 + 0.6 * extroversion(a.persona) + (a.needs?.social < 0.3 ? 0.2 : 0);
        if (R() > base * soc) continue;
        let tot = 0; const ws = g.map((b) => { const w = b === a || this.M.behave.avoids(a.id, b.id) ? 0 : (this.M.closeness(a, b) + (kind === 'pub' || kind === 'cafe' ? 0.06 : 0)) * (mixedAge(a, b) ? 0.2 : 1); tot += w; return w; });
        if (tot < 0.05) continue;
        let x = R() * tot, b = null; for (let i = 0; i < g.length; i++) { x -= ws[i]; if (x <= 0) { b = g[i]; break; } } if (!b) continue;
        meets++; incidents += this.meet(a, b, place, g, incidents < 1,virtual);
      }
    }
    this.M.behave.coPresence(groups);
    return { meets, incidents, groups: groups.size };
  }
  meet(a, b, place, group, allowIncident,virtual=false) {
    if(estranged(this.M.ctx,a,b))return 0;
    const M = this.M, S = this.sys.social, R = () => M.rnd(), P = this.sys.placeName(place), cl = M.closeness(a, b);
    M.ctx.town?.gatherings?.meet(a, b, M.now().t);
    if (!M.vclock) {
      M.ctx.town?.society?.thoughts?.meet(a,b);
      M.ctx.town?.society?.hall?.circles.meet(a,b);
      M.ctx.town?.society?.culture?.meet(a,b);
    }
    const where = place === a.home ? 'home' : place === b.home ? `${b.first}'s` : P;
    if (cl >= 0.25 || R() < 0.25) {
      if(!virtual&&!M.vclock)M.ctx.town?.market?.culture?.meet(a,b);
      M.add(a.id, { kind: 'chat', key: `chat:${b.id}`, text: `Chatted with ${b.first} at ${where}.`, about: [b.id], valence: 0.1 + cl * 0.2, priority: 'low' }, { quiet: true });
      M.add(b.id, { kind: 'chat', key: `chat:${a.id}`, text: `Chatted with ${a.first} at ${where}.`, about: [a.id], valence: 0.1 + cl * 0.2, priority: 'low' }, { quiet: true });
      const A=M.ctx.town?.attachment;
      if(A&&!virtual&&!M.vclock&&A.running()&&sharedVenue(M.ctx,a,b,place)&&
         a.age>=18&&b.age>=18&&M.ctx.awareness?.canSee?.(a,b,undefined,4)&&
         M.ctx.awareness.canSee(b,a,undefined,4)){
        for(const [n,p] of [[a,b],[b,a]]){
          const partners=n.kin?.partner===p.id&&p.kin?.partner===n.id;
          if(!partners&&!(n.rel?.get(p.id)?.aff>=15))continue;
          const row=A.contact(n,p,{id:'gossip/'+M.ctx.time.day,kind:'chat',place,quality:2,text:'We talked at '+where+'.'});
          if(row&&partners)(row.loyalty??={}).sharedPlace=place;
        }
      }
    }
    const r0 = a.rel.get(b.id); if (!mixedAge(a, b) || r0?.kind === 'family') S.bond(a, b, (0.4 + R() * 0.9) * Math.max(0.1, 1 - Math.max(0, r0?.aff ?? 0) / 70));
    for(const [speaker,other] of [[a,b],[b,a]]){
      if(R()>=this.willing(speaker,other))continue;
      if(!virtual&&!M.vclock&&localReport(M.ctx,speaker,other,place))continue;
      this.share(speaker.id,other.id);
    }
    if (!allowIncident) return 0;
    const pa = a.persona || {}, pb = b.persona || {}, r = a.rel.get(b.id);
    const hot = (p, n) => (p.temperament === 'hot-headed' ? 0.04 : 0) + (p.temperament === 'cynical' || p.temperament === 'self-centred' ? 0.02 : 0) + (has(n, 'grumpy') || has(n, 'blunt') ? 0.02 : 0) + ((n.needs?.stress || 0) > 0.6 ? 0.03 : 0);
    const pArg = (0.003 + hot(pa, a) + hot(pb, b)) * ((r?.aff ?? 0) < 20 ? 0.6 : 0.2);
    if (R() < pArg) {
      this.argue(a, b, where, group);
      if(!virtual&&!M.vclock)disagreement(M.ctx,a,b,'argument');
      return 1;
    }
    const kindP = (p, n) => (p.temperament === 'good-natured' || p.temperament === 'gentle' ? 0.04 : 0.008) + (has(n, 'generous') || has(n, 'kind') ? 0.03 : 0);
    const low = (n) => (n.needs?.money ?? 1) < 0.3 || (n.needs?.stress ?? 0) > 0.6 || /sad|anxious|lonely|irritable/.test(n.mood || '');
    if (R() < kindP(pa, a) * (low(b) ? 2 : 0.4)) { this.kindness(a, b, where, group); return 1; }
    return 0;
  }
  argue(a, b, where, group) {
    const M = this.M, R = () => M.rnd(), sid = M.newSid();
    const why = ['about money', 'about parking', 'over something daft', 'about the bins', 'about who owed who a pint', 'about the council', 'about the kids'][Math.floor(R() * 7)];
    const pr = (x, y) => (M.closeness(x, y) >= 0.4 ? 'high' : 'low');
    this.sys.social.bond(a, b, -(15 + R() * 15));
    const tell = `${a.first} and ${b.first} had a proper row at ${where}, ${why}`;
    M.add(a.id, { kind: 'argument', key: `argue:${b.id}`, text: `Had words with ${b.first} at ${where}, ${why}.`, about: [b.id, a.id], valence: -0.6, priority: pr(a, b), tell, sid });
    M.add(b.id, { kind: 'argument', key: `argue:${a.id}`, text: `${a.first} had a go at me at ${where}, ${why}.`, about: [a.id, b.id], valence: -0.6, priority: pr(b, a), tell, sid });
    for (const w of group) if (w !== a && w !== b && R() < 0.6) M.add(w.id, { kind: 'argument', text: `Saw ${a.first} and ${b.first} have a row at ${where}.`, about: [a.id, b.id], valence: -0.2, priority: 'low', tell, sid });
    M.note(`EMERGENT row: ${a.name} and ${b.name} at ${where} (${why})`);
  }
  kindness(a, b, where, group) {
    const M = this.M, sid = M.newSid();
    const skint = (b.needs?.money ?? 1) < 0.3, act = skint ? 'paid for my tea when I was skint' : 'listened to me moan for an hour';
    const tell = skint ? `${a.first} paid for ${b.first}'s tea when they were skint` : `${a.first} sat with ${b.first} for an hour when they were low`;
    this.sys.social.bond(a, b, 6 + M.rnd() * 6);
    M.add(b.id, { kind: 'kindness', text: `${a.first} ${act} at ${where}. Good sort.`, about: [a.id, b.id], valence: 0.65, priority: M.closeness(b, a) >= 0.3 ? 'high' : 'low', tell, sid });
    M.add(a.id, { kind: 'kindness', key: `kind:${b.id}`, text: `${b.first} looked like they needed someone, so I stayed.`, about: [b.id], valence: 0.4, priority: 'low', tell, sid });
    M.note(`EMERGENT kindness: ${a.name} → ${b.name} at ${where}`);
  }
  // a short keyed line when someone's day moves on to something worth a diary line (merges: "x12 last D5")
  routineMemory(n, L) {
    const b = L.b; if (!b) return; const key = `${b.kind}:${b.place}:${b.s}`; if (n._mindsBlk === key) return; n._mindsBlk = key;
    if (n.role === 'story' || this.M.rnd() > 0.6) return;
    const P = this.sys.placeName(b.place);
    const t = b.kind === 'work' ? `Did a shift at ${P}.` : b.kind === 'school' ? 'Went to school.' : b.kind === 'pub' ? `Evening at ${P}.` : b.kind === 'eat' ? `Had something to eat at ${P}.`
      : b.kind === 'shop' ? `Shopping at ${P}.` : b.kind === 'visit' ? `Went round to ${P}.` : b.kind === 'leisure' ? `Spent a while at ${P}.` : null;
    if (t) this.M.add(n.id, { kind: b.kind === 'work' || b.kind === 'school' ? 'work' : 'routine', key: `${b.kind}:${b.place}`, text: t, about: [b.place], valence: 0.05, priority: 'low' }, { quiet: true });
  }
}
