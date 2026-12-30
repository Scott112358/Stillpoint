import { villageText } from '../core/village-name.js';
// Memories that change what people do:
//  • bad news about someone close → they go round to see them (Jev decides when available; persona fallback)
//  • a row → they avoid each other for a few days (no chats; one leaves the pub if the other walks in)
//  • places that let them down (sold out, a row, a crime) feel worse; places that were kind feel better (placeMood)
//  • enough uncanny moments and someone's beliefs shift (a mutable fact)
import { patchPlan, blockAt } from '../npc/schedule.js';
import { freeUntil } from '../npc/free-time.js';

const present=(n,home)=>home && n?.at===home && n.inside && n.settled && !n.despawned &&
  !n.life?.dead && !n.life?.hospital && !n.life?.collapsed && !n.carried && !n.onBus &&
  !n.driving && !n.talkingToPlayer && !n.override;

const BAD = new Set(['health', 'news', 'accident', 'crime', 'hospital', 'money']);
const CARE = { 'good-natured': 0.85, gentle: 0.8, cheerful: 0.65, 'easy-going': 0.55, anxious: 0.5, 'hot-headed': 0.45, cynical: 0.35, 'self-centred': 0.25 };
const PLACE_KINDS = new Set(['shop', 'comp', 'event', 'kindness', 'argument', 'crime', 'accident', 'routine', 'rumour']);
const DRIFT = { logical: 'Lately has seen things they can\'t explain, and it bothers them.', atheist: 'Lately has seen things they can\'t explain, and it bothers them.', conspiracy: 'Now sure something in Merrowby is being covered up: time itself, maybe.',
  spiritual: 'Feels the town is being watched over, or watched.', devout: 'Feels the town is being watched over.', superstitious: 'Won\'t walk past the clock tower without touching wood.' };

export class Behave {
  constructor(M) {
    this.M = M; this.pending = []; this.grudges = new Map(); this.acc = 0; this.left = new Set();
    M.ctx.bus.on('minds:memory', (e) => this.onMemory(e));
    this.visiting=new Set();
    M.ctx.bus.on('game:loaded',()=>this.resetVisits());
  }
  onMemory({ npc, memory: m }) {
    const M = this.M;
    if (m.kind === 'argument' && m.about.includes(npc) && m.valence <= -0.5) for (const o of m.about) if (o !== npc) { const g = this.grudges.get(npc) || new Map(); g.set(o, (m.lastT ?? m.t) + 3 * 86400); this.grudges.set(npc, g); }
    if (!BAD.has(m.kind) || !(m.valence <= -0.5 || (m.priority === 'high' && m.valence <= -0.25))) return;
    const subj = m.about.find((a) => a !== npc && a !== 'player' && M.npc(a)); if (!subj) return;
    const c = M.closeness(npc, subj); if (c < 0.45 || this.pending.some((p) => p.who === npc && p.to === subj)) return;
    this.pending.push({ who: npc, to: subj, why: m.tell || m.text, t: m.t, c });
  }
  avoids(a, b) { const g = this.grudges.get(a?.id || a); const until = g?.get(b?.id || b); if (!until) return false; if (until < this.M.now().t) { g.delete(b?.id || b); return false; } return this.M.closeness(a, b) < 0.35; }
  placeMood(npcId, placeId) {
    const f = this.M.file(npcId); if (!f || !placeId) return 0; let s = 0;
    for (const m of f.mems) if (PLACE_KINDS.has(m.kind) && m.about.includes(placeId)) s += m.valence * Math.min(3, m.n || 1) * (m.priority === 'high' ? 1 : 0.5) * (m.kind === 'routine' ? 0.3 : 1);
    return Math.max(-1, Math.min(1, s));
  }
  tick(worldDt) { this.acc += worldDt; if (this.acc < 600) return; this.acc = 0; this.runPending(false); }
  runPending(virtual) {
    const M = this.M, now = M.now();
    if(!virtual)for(const n of this.visiting)this.checkVisit(n,now);
    for (const p of [...this.pending]) {
      const n = M.npc(p.who), s = M.npc(p.to);
      if (!n || !s || now.t - p.t > 1.5 * 86400) { this.pending.splice(this.pending.indexOf(p), 1); continue; }
      if (n.age < 13 || (!n.plan && n.role === 'story')) { this.pending.splice(this.pending.indexOf(p), 1); continue; }
      if (n.home && n.home === s.home) {
        const together=[n,s].every(person=>virtual ? blockAt(person.plan,now.hour)?.kind==='home' :
          present(person,n.home) && blockAt(person.plan,now.hour)?.kind!=='sleep');
        if(together){this.pending.splice(this.pending.indexOf(p),1);this.visited(n,s,true)}
        continue;
      }
      if (p.asked || !n.plan || n.override || n.talkingToPlayer || n._visitFor) continue;
      const b = blockAt(n.plan, now.hour); if (!b || ['work', 'school', 'sleep', 'away'].includes(b.kind) || now.hour < 8 || now.hour > 20.5) continue;
      if(!virtual && !freeUntil(M.ctx,n,now.hour+.05,now.hour+1.5))continue;
      p.asked = true;
      const memories=M.links.recall(n.id,{about:s.id,n:3}).filter(m=>m.kind!=='rumour' && m.kind!=='snippet');
      const concern=(memories.some(m=>m.kind==='kindness' || m.kind==='family') ? .12 : 0)
        + .2*(M.ctx.town?.society?.thoughts?.strength(n.id,'care') || 0);
      const fall = Math.min(0.95, concern +  (CARE[n.persona?.temperament] ?? 0.5) + (p.c > 0.7 ? 0.15 : 0));
      const go = (prob, src) => {
        const index=this.pending.indexOf(p);
        if(index<0)return;
        this.pending.splice(index,1);
        if(M.npc(p.who)!==n || M.npc(p.to)!==s || n._visitFor || s.despawned || s.life?.dead ||
          M.now().t-now.t>=1800 || M.now().t<now.t)return;
        if(M.rnd()<prob)this.visit(n,s,p,virtual,src);
        else M.note(`${n.name} heard about ${s.first} but stayed put (${src}, p=${prob.toFixed(2)})`);
      };
      const jev = M.ctx.life?.jev;
      if (!virtual && jev?.available) {
        const state = { person: `${n.name}, ${n.age}`, temperament: n.persona?.temperament, social: n.persona?.social, relationship_to_them: M.sys.social.label(n, s), news: p.why, remembered: memories.map(m=>m.text), now: b.kind };
        jev.ask('minds', `visit_${n.id}`, state, { go: { type: 'noul', instructions: `${n.first} has just heard bad news about ${s.first}. Do they go round to see ${s.first} now?`, criteria: { true: 'they go round in person', false: 'they leave it, or just send a text' } } }, { maxCases: 3, waitMs: 300 })
          .then((a) => { const pr = a?.go?.noul; jev.count?.('minds visit', pr == null ? 'fallback' : 'jev'); go(pr == null ? fall : Math.min(.98,pr+concern), pr == null ? 'fallback' : 'jev'); });
      } else go(fall, 'persona');
    }
  }
  visit(n, s, p, virtual, src) {
    const M = this.M, home = s.home; if (!home) return;
    const h=M.now().hour;
    const end=virtual?h+1.5:freeUntil(M.ctx,n,h+.05,h+1.5);
    if(!end)return;
    M.stats.visits++; M.note(`EMERGENT visit: ${n.name} goes round to see ${s.name} (${src}) after hearing: ${p.why.slice(0, 80)}`);
    if (virtual) { if(blockAt(s.plan,h)?.kind==='home')this.visited(n,s);return; }
    n.plan=patchPlan(n.plan,h+.05,end,'visit',home);
    n.goalBlock=null;n._visitFor=s.id;n._visitUntil=M.now().t+(end-h)*3600;
    this.visiting.add(n);
    M.ctx.bus.emit('npc:planChanged', { npc: n, place: home, why: `to see ${s.first}` });
  }
  clearVisit(n){
    this.visiting.delete(n);n._visitFor=null;n._visitUntil=null;
  }
  resetVisits(){
    this.pending.length=0;
    for(const n of this.visiting)this.clearVisit(n);
  }
  // The arrival event fires at the front door, before admission or seating.
  // Only a settled visitor can leave a first-hand account of the visit.
  checkVisit(n,now){
    const s=this.M.npc(n._visitFor);
    if(!s || n.despawned || now.t>=n._visitUntil){this.clearVisit(n);return}
    const block=blockAt(n.plan,now.hour);
    if(block?.kind!=='visit' || block.place!==s.home || !present(n,s.home))return;
    this.clearVisit(n);
    if(present(s,s.home) && blockAt(s.plan,now.hour)?.kind!=='sleep')this.visited(n,s);
    else this.M.add(n.id,{kind:'routine',key:'missed:'+s.id,
      text:`Went round to see ${s.first}, but didn't catch them.`,about:[s.id],valence:-.1,priority:'low'});
  }
  visited(n, s, home = false) {
    const M = this.M; M.sys?.social?.bond(n, s, home ? 4 : 8); if (home) M.stats.cared = (M.stats.cared || 0) + 1;
    M.add(n.id, { kind: 'kindness', key: `visit:${s.id}`, text: home ? `Sat with ${s.first} at home after their news.` : `Went round to see ${s.first}. Glad I did.`, about: [s.id], valence: 0.5, priority: 'low' });
    M.add(s.id, { kind: 'kindness', key: home ? `cared:${n.id}` : undefined, text: home ? `${n.first} sat with me at home. Bless them.` : `${n.first} came round to see how I was. That meant a lot.`, tell: home ? undefined : `${n.first} went round to look after ${s.first}`, about: [n.id, s.id], valence: 0.75, priority: home ? 'low' : 'high' });
    if (home) M.note(`${n.name} looked after ${s.name} at home`);
  }
  // co-located people who've fallen out: one of them leaves (live) / they just don't talk (virtual)
  coPresence(groups) {
    const M = this.M, day = M.now().day;
    for (const [place, g] of groups) {
      if (g.length < 2 || place.startsWith('res_') || place.startsWith('flat_')) continue;
      for (const a of g) for (const b of g) {
        if (a === b || !this.avoids(a, b) || this.left.has(`${day}:${a.id}:${b.id}`)) continue;
        this.left.add(`${day}:${a.id}:${b.id}`); const kind = a.goalBlock?.kind || blockAt(a.plan, M.now().hour)?.kind; if (kind === 'work' || kind === 'school') continue;
        M.stats.avoided++; M.note(`EMERGENT avoid: ${a.name} left ${M.sys.placeName(place)}; ${b.first} was there`);
        M.add(a.id, { kind: 'argument', key: `avoid:${b.id}`, text: `Left ${M.sys.placeName(place)} early; ${b.first} was there and I wasn't in the mood.`, about: [b.id, place], valence: -0.3, priority: 'low' });
        if (!M.vclock && a.plan && !a.override) { const h = M.now().hour; a.plan = patchPlan(a.plan, h + 0.05, Math.min(23.5, h + 1.2), 'home', a.home); a.goalBlock = null; }
      }
    }
    if (this.left.size > 500) this.left.clear();
  }
  beliefDrift(f, n) {
    if (f.factSrc.beliefs === 'drift' || f.factSrc.beliefs === 'api') return;
    const u = f.mems.filter((m) => m.kind === 'uncanny').length + f.gists.filter((g) => /didn't add up/.test(g.text)).length * 2; if (u < 3) return;
    const d = villageText(DRIFT[n.persona?.outlook] || 'Has started to wonder whether time in Merrowby is quite right.');
    f.facts.beliefs = `${f.facts.beliefs || ''} ${d}`.trim(); f.factSrc.beliefs = 'drift'; f.dirty = true;
    this.M.note(`EMERGENT belief shift: ${n.name} (${n.persona?.outlook}) after ${u} uncanny moments`);
    this.M.ctx.bus.emit('minds:fact', { npc: f.id, key: 'beliefs', value: f.facts.beliefs });
  }
}
