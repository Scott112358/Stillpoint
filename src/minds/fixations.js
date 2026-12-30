// Fixations: now and then one person gets stuck on a harmless idea for a few days (the bus timetable is wrong,
// someone's moving their bins, they've won the lottery, the seagulls are organised). It colours their talk (they
// mention it to everyone, mutter it when you pass, it sits at the top of their mind in prompts) and their day (they
// keep going to check). Friends gently talk them round; so can the player; it resolves with a memory.
// Bounds: <= maxActive (2) at once, ~rate per game week, adults only, never health, grief or anything dark.
import { patchPlan, blockAt } from '../npc/schedule.js';
import { heardLive } from './rumours.js';

const KINDS = {
  bus: { belief: 'the bus timetable at the stop is wrong', place: 'station', kw: ['bus', 'timetable'], lines: ['Have you seen the bus timetable? It\'s wrong. I\'m telling you.', 'They\'ve changed the bus times and told nobody.', 'That timetable at the stop? Wrong. Check it yourself.'],
    truth: 'the timetable was right all along, I\'d been reading last month\'s', check: 'to check the bus timetable again' },
  bins: { belief: 'someone has been moving their bins', place: 'home', kw: ['bin'], lines: ['Someone keeps moving my bins. Every Tuesday, I swear.', 'My bin was three feet to the left this morning. Three feet.', 'Has anyone been touching your bins? Mine move.'],
    truth: 'the wind had been shifting the bin, and the bin men put it back differently', check: 'to look at where the bins are' },
  lottery: { belief: 'they\'ve won the lottery', place: 'newsagent', kw: ['lottery', 'lotto', 'ticket', 'numbers'], lines: ['I think my numbers came up. Don\'t tell anyone.', 'I need to check my ticket again. It\'s definitely the numbers.', 'If I\'m right about the lottery, drinks are on me. Probably.'],
    truth: 'I\'d misread the numbers, and won a tenner', check: 'to check the lottery ticket again' },
  seagulls: { belief: 'the seagulls are organised', place: 'pier', kw: ['seagull', 'gull', 'gulls'], lines: ['Those seagulls are organised, you know. I\'ve been watching.', 'They take turns. The seagulls. One distracts, one nicks the chip.', 'Don\'t laugh. The gulls have a system.'],
    truth: 'they\'re just gulls, and hungry ones', check: 'to watch the seagulls for a bit' },
};
const CALM = /not|isn'?t|aren'?t|probably|maybe|fine|right|don'?t think|doubt|no one|nobody|just|reckon|surely|wrong about/i;
const has = (n, t) => n?.traits?.includes(t);

export class Fixations {
  constructor(M) {
    this.M = M; this.items = []; this.idN = 1; this.rate = 1; this.maxActive = 2; this.lastDay = -9; this.mutterCool = 0; this.visitsToday = new Map();
    M.ctx.bus.on('time:hour', () => { try { this.onHour(); } catch (er) { console.warn('[minds fixations]', er); } });
    M.ctx.bus.on('npc:dialogueEnd', (e) => { try { for (const t of e?.transcript || []) if (t.role === 'player' && e.npc && !heardLive(M, e.npc, t.text)) this.hearPlayer(e.npc, t.text); } catch (er) { console.warn('[minds fixations]', er); } });
  }
  active() { return this.items.filter((f) => f.state === 'active'); }
  of(id) { return this.items.find((f) => f.npc === id && f.state === 'active') || null; }
  start(npcId, kind) {
    const M = this.M, sys = M.sys; if (!sys) return null; const act = this.active();
    if (act.length >= this.maxActive + (npcId ? 1 : 0)) return null; // a debug call may go one over
    if (!kind || !KINDS[kind]) { const ks = Object.keys(KINDS); kind = ks[Math.floor(M.rnd() * ks.length)]; }
    let n = npcId ? M.npc(npcId) : null;
    if (!n) { const pool = sys.list.filter((x) => x.age >= 18 && x.role !== 'story' && !this.of(x.id)); if (!pool.length) return null; n = pool.map((x) => [x, M.rnd() * (1 + (x.persona?.temperament === 'anxious' ? 1 : 0) + (x.persona?.outlook === 'conspiracy' ? 1.5 : 0) + (x.persona?.social === 'extrovert' ? 0.6 : 0))]).sort((a, b) => b[1] - a[1])[0][0]; }
    if (!n || this.of(n.id) || n.age < 16) return null;
    const k = KINDS[kind], day = M.now().day;
    const f = { id: `x${this.idN++}`, npc: n.id, kind, belief: k.belief, state: 'active', day0: day, progress: 0, visits: 0, talked: [], said: 0, place: k.place === 'home' ? n.home : k.place, sid: M.newSid(), ttl: 5 + Math.floor(M.rnd() * 3) };
    this.items.push(f); this.lastDay = day; this.remember(f);
    M.setFact(n.id, 'fixation', `Convinced that ${k.belief}.`, 'fixation');
    M.note(`EMERGENT fixation ${f.id}: ${n.name} is convinced ${k.belief}`); M.ctx.bus.emit('minds:fixation', { id: f.id, npc: n.id, kind, state: 'started' });
    return f;
  }
  remember(f) { // keep it at the top of their mind (a keyed, high memory that merges and refreshes)
    const M = this.M, n = M.npc(f.npc); if (!n) return;
    M.add(n.id, { kind: 'fixation', key: `fixation:${f.id}`, sid: f.sid, text: `Can't stop thinking it: ${f.belief}. Everybody should know.`, tell: `${n.first} keeps going on that ${f.belief}`, about: [n.id], valence: -0.1, priority: 'high' }, { quiet: true });
  }
  pickFor(fromId, T, b) { // the fixated mention it to everyone
    const f = this.of(fromId); if (!f || T.heard.has(f.sid) || (b?.age ?? 20) < 13) return null;
    const m = this.M.file(fromId)?.mems.find((x) => x.sid === f.sid); if (m) f.said++; return m || null;
  }
  line(npcId) { const f = this.of(npcId); if (!f) return null; const L = KINDS[f.kind].lines; return L[Math.floor(this.M.rnd() * L.length)]; }
  facts(id) { const f = this.of(id); return f ? [`You are fixated on one idea: ${f.belief}. You keep bringing it up and checking. You can be talked round gently, but not in one go.`] : []; }
  // someone eases them off it: friends over time, the player in conversation
  ease(f, amount, by) {
    if (f.state !== 'active') return; f.progress += amount; if (by && !f.talked.includes(by)) f.talked.push(by);
    if (f.progress >= 1 && this.M.now().day - f.day0 >= 2) this.resolve(f, by);
  }
  resolve(f, by) {
    const M = this.M, n = M.npc(f.npc), k = KINDS[f.kind]; if (!n || f.state !== 'active') return; f.state = 'resolved'; f.day1 = M.now().day;
    const file = M.file(n.id), m = file.mems.find((x) => x.key === `fixation:${f.id}`);
    const text = `Turns out ${k.truth}. Bit embarrassing, all that fuss.`;
    if (m) { m.text = text; m.tell = `${n.first} admits ${k.truth}`; m.priority = 'low'; m.valence = 0.2; m.drift = 'resolved'; file.dirty = true; } else M.add(n.id, { kind: 'fixation', key: `fixation:${f.id}`, text, about: [n.id], valence: 0.2, priority: 'low' });
    const who = by && by !== 'time' && M.npc(by); if (who) { M.add(who.id, { kind: 'kindness', text: `Talked ${n.first} round about ${k.belief}. Good, that was getting silly.`, about: [n.id], valence: 0.3, priority: 'low' }); M.sys?.social?.bond(n, who, 3); } else if (by === 'player') n.relationshipWithPlayer = Math.min(60, (n.relationshipWithPlayer || 0) + 3);
    if (file.facts.fixation) { delete file.facts.fixation; delete file.factSrc.fixation; file.dirty = true; }
    M.note(`fixation ${f.id} resolved (${n.name}, ${by || 'time'})`); M.ctx.bus.emit('minds:fixation', { id: f.id, npc: n.id, kind: f.kind, state: 'resolved', by: by || 'time' });
  }
  hearPlayer(npcOrId, text) {
    const n = this.M.npc(npcOrId), f = n && this.of(n.id), t = String(text || '').toLowerCase(); if (!f || !t) return false;
    if (!KINDS[f.kind].kw.some((k) => t.includes(k)) || !CALM.test(t)) return false;
    this.ease(f, (n.relationshipWithPlayer || 0) > 15 ? 0.5 : 0.3, 'player'); return true;
  }
  onDay() {
    const M = this.M, day = M.now().day; if (!M.sys) return; this.visitsToday.clear();
    for (const f of this.active()) {
      const n = M.npc(f.npc); if (!n) continue; this.remember(f);
      for (const fr of (n.friends || []).slice(0, 8)) { // friends try to talk them round
        const c = M.closeness(fr, n); if (c < 0.3 || this.of(fr.id) || M.rnd() > 0.4) continue;
        M.add(fr.id, { kind: 'talk', text: `Tried to talk ${n.first} out of the idea that ${f.belief}.`, about: [n.id], valence: 0, priority: 'low' }, { quiet: true });
        this.ease(f, 0.2 + c * 0.3 + (has(fr, 'careful') || fr.persona?.outlook === 'logical' ? 0.15 : 0), fr.id); if (f.state !== 'active') break;
      }
      if (f.state === 'active' && day - f.day0 >= f.ttl) this.resolve(f, 'time');
    }
    this.items = this.items.filter((f) => f.state === 'active' || day - (f.day1 ?? day) < 10);
    if (this.active().length < this.maxActive && day - this.lastDay >= 3 && M.rnd() < this.rate / 7) this.start(null, null);
  }
  onHour() { // they keep going to check (a short visit, twice a day at most)
    const M = this.M; if (M.vclock) return; const now = M.now();
    for (const f of this.active()) {
      const n = M.npc(f.npc), b = n?.plan && blockAt(n.plan, now.hour); if (!n || !f.place || !b || n.override || n.talkingToPlayer || now.hour < 9 || now.hour > 19 || ['work', 'school', 'sleep', 'away'].includes(b.kind)) continue;
      if ((this.visitsToday.get(f.id) || 0) >= 2 || M.rnd() > 0.3) continue;
      this.visitsToday.set(f.id, (this.visitsToday.get(f.id) || 0) + 1); f.visits++;
      n.plan = patchPlan(n.plan, now.hour + 0.05, Math.min(23, now.hour + 0.7), 'visit', f.place); n.goalBlock = null; M.ctx.bus.emit('npc:planChanged', { npc: n, place: f.place, why: KINDS[f.kind].check });
      M.add(n.id, { kind: 'fixation', key: `fixationvisit:${f.id}`, text: `Went ${KINDS[f.kind].check}. Still say I'm right.`, about: [n.id], valence: -0.05, priority: 'low' }, { quiet: true });
    }
  }
  tick(dt) { // real time: they mutter it when the player walks past
    this.mutterCool -= dt; if (this.mutterCool > 0 || !this.items.length) return; this.mutterCool = 40;
    const M = this.M, pp = M.ctx.player?.position; if (!pp || M.ctx.time.simDt <= 0) return;
    for (const f of this.active()) {
      const n = M.npc(f.npc); if (!n || n.hidden || n.inside || n.talkingToPlayer || Math.hypot(n.position.x - pp.x, n.position.z - pp.z) > 14 || M.rnd() > 0.3) continue;
      try { M.ctx.npcs?.say?.(n.id, this.line(n.id), 5); f.said++; } catch {} break;
    }
  }
  view(f) { return { id: f.id, npc: f.npc, kind: f.kind, belief: f.belief, state: f.state, progress: +f.progress.toFixed(2), visits: f.visits, said: f.said, talked: f.talked.slice(), day0: f.day0 }; }
  list() { return this.items.map((f) => this.view(f)); }
  save() { return { idN: this.idN, last: this.lastDay, items: this.items }; }
  load(d) { if (!d) return; this.idN = d.idN || 1; this.lastDay = d.last ?? -9; this.items = d.items || []; }
}
