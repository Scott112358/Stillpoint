// Stopped in the street: someone who has heard (or seen) something the player did walks up and talks about it.
// Extroverts far more than introverts; the victim themselves most of all. Never while paused, in a menu or
// dialogue, driving, riding or sitting; one approach at most every ~2.5 real minutes; once per story per person.
import { salience } from './store.js';
import { extroversion, voice } from '../npc/persona.js';
import { fixCoat, neutral } from '../core/describe.js';


const SKIP = new Set(['seen', 'routine', 'chat', 'talk', 'comp', 'work', 'gist', 'text', 'shop']);
const TEMP = { 'good-natured': 1.2, cheerful: 1.25, 'easy-going': 1, gentle: 0.9, 'hot-headed': 1.1, cynical: 0.75, anxious: 0.6, 'self-centred': 0.8 };
const COAT = 'the stranger'; // tells are clothing-free (core/describe.js neutral)
const pick = (r, a) => a[Math.floor(r() * a.length)];

export class Approach {
  constructor(M) { this.M = M; this.epoch=0; M.ctx.bus?.on?.('game:loaded',()=>{ this.epoch++;this.release();this.cool=25; }); this.acc = 0; this.cool = 25; this.active = null; this.stats = { checks: 0, candidates: 0, declined: 0, started: 0, opened: 0, gaveUp: 0, jev: 0 }; this.lastOpen = null; }
  blocked() {
    const c = this.M.ctx, t = c.time, ui = c.ui, P = c.player;
    return !!(t.paused || t.hold || c.story?.prologueRunning || c.story?.inScene || this.unsafe() || ui?.dialogueOpen || ui?.modalOpen || P?.driving || P?.riding || P?.sitting || P?.carrying || c.story?.ending || this.M.vclock);
  }
  unsafe(){
    const c=this.M.ctx,p=c.player?.position;
    return p && !!c.life?.dispatch?.fx?.hazardAt?.(p.x,p.z,40);
  }
  tick(dt) {
    if (this.active) { this.follow(dt); return; }
    if (this.M.ctx.time.paused) return;
    this.cool -= dt; this.acc += dt; if (this.acc < 1.5) return; this.acc = 0;
    if (this.cool > 0 || this.blocked()) return;
    this.stats.checks++;
    const c = this.best(); if (!c) { this.cool = 5; return; }
    this.stats.candidates++;
    const fall = Math.min(0.9, c.score * 1.5), jev = this.M.ctx.life?.jev; this.cool = 30;
    const epoch=this.epoch;
    const go = (p) => { if (this.epoch!==epoch||c.n.override||c.n.hidden||c.n.despawned||this.active || this.blocked()) return; if (this.M.rnd() < p) this.start(c); else this.shy(c); };
    if (jev?.available) {
      const n = c.n, state = { person: `${n.name}, ${n.age}`, social: n.persona?.social, temperament: n.persona?.temperament, mood: n.mood, doing: n.goalBlock?.kind || 'out and about', what_they_know: c.m.text, distance_m: Math.round(c.d) };
      jev.ask('minds', `approach_${n.id}`, state, { go: { type: 'noul', instructions: `${n.first} spots the stranger this is about, a few metres away. Do they walk up and start talking to them about it?`, criteria: { true: 'they go up and talk to the stranger', false: 'they look, maybe nudge someone, but keep their distance' } } }, { maxCases: 2, waitMs: 250 })
        .then((a) => { const p = a?.go?.noul; if (p != null) this.stats.jev++; jev.count?.('minds approach', p == null ? 'fallback' : 'jev'); go(p == null ? fall : 0.25 + 0.75 * p * Math.min(1, c.score * 2)); });
    } else go(fall);
  }
  // didn't come over: they still clock you, and may say so (to themselves, or whoever's with them)
  shy(c) {
    const M = this.M, n = c.n, pp = M.ctx.player?.position; this.stats.declined++; n._approachDay = M.now().day;
    if (!pp || n.hidden) return; n.lookAt = { x: pp.x, z: pp.z, y: pp.y + 1.6 };
    if (M.rnd() < 0.3 + 0.5 * extroversion(n.persona)) M.sys.say(n, voice(n.persona, pick(() => M.rnd(), n.chatWith ? ['Look, that\'s them. The one everyone\'s on about.', 'Don\'t look now. That\'s the one I told you about.'] : ['That\'s them, isn\'t it…', 'Huh. That\'s the one.', 'It is them, you know.']), () => M.rnd()), 2.8);
  }
  candidates(maxD = 26) {
    const M = this.M, sys = M.sys, pp = M.ctx.player?.position; if (!sys || !pp) return [];
    const now = M.now(), out = [];
    for (const n of sys.list) {
      if (n.life?.collapsed || n.life?.hospital || n.life?.dead || n._hzHold || n.hidden || n.inside || n.carried || n.talkingToPlayer || n.override || n.chatWith || n.age < 7 || n.role === 'story' || n._approachDay === now.day) continue;
      if (n.goalBlock?.kind === 'work' && n.settled) continue;
      const d = Math.hypot(n.position.x - pp.x, n.position.z - pp.z); if (d < 3 || d > maxD) continue;
      const f = M.file(n.id); if (!f) continue;
      for (const m of f.mems) {
        if (!m.about.includes('player') || SKIP.has(m.kind) || f.approached.has(m.sid || m.key || m.text) || now.t - (m.lastT ?? m.t) > 5 * 86400) continue;
        const s = salience(m) * (m.priority === 'high' ? 1 : 0.6) * (0.2 + 0.8 * extroversion(n.persona)) * (TEMP[n.persona?.temperament] ?? 1) * (m.about.includes(n.id) ? 1.6 : 1) * (m.valence < 0 ? 0.7 : 1) * (d < 14 ? 1 : 0.8);
        out.push({ n, m, d, score: s, f });
      }
    }
    return out.sort((a, b) => b.score - a.score);
  }
  best() { const c = this.candidates()[0]; return c && c.score > 0.12 ? c : null; }
  start(c, { force = false } = {}) {
    const M = this.M, n = c.n, sys = M.sys;
    c.f.approached.add(c.m.sid || c.m.key || c.m.text); c.f.dirty = true; n._approachDay = M.now().day;
    sys.setOverride(n, { type: 'follow', target: 'player', dist: 1.6, until: M.ctx.time.worldSeconds + 900 });
    sys.say(n, voice(n.persona, pick(() => M.rnd(), ['Excuse me! Hang on!', 'Oi! Wait a sec!', 'Sorry, excuse me?', 'Hiya! Hang on a minute!']), () => M.rnd()), 2.6);
    this.active = { n, m: c.m, t: 0, force, route:n.override };
    // Invite without capturing the player's movement keys or opening a modal.
    n._offerChat=()=>this.active?.n===n && this.active.route===n.override && !this.blocked() ? this.open() : null; this.stats.started++; M.stats.approaches++;
    M.note(`APPROACH: ${n.name} (${n.persona?.social}, ${n.persona?.temperament}) heads for the player about: ${c.m.text.slice(0, 90)}`);
  }
  follow(dt) {
    const a = this.active, M = this.M, n = a.n, pp = M.ctx.player?.position;
    if (!pp || M.ctx.time.paused) return;
    a.t += dt; const d = Math.hypot(n.position.x - pp.x, n.position.z - pp.z);
    if(n.override!==a.route||n._hzHold||n.carried||this.unsafe()){this.release();return;}
    if (d < 2.4 && !this.blocked() && !a.invited) {
      a.invited=true;
      M.sys.say(n,'Have you got a minute?',3);
    }
    if (a.t > 35 || d > 45 || n.hidden) {
      this.release(); this.stats.gaveUp++; this.cool = 60; if (!n.hidden) M.sys.say(n, voice(n.persona, 'Oh — never mind.', () => M.rnd()), 2);
    }
  }
  release(){
    const a=this.active;
    if(!a)return;
    this.active=null;
    delete a.n._offerChat;
    if(a.route&&a.n.override===a.route)this.M.sys.setOverride(a.n,null);
  }
  open() {
    const a = this.active, M = this.M, n = a.n; this.release(); this.cool = 150;
    const text = this.opener(n, a.m); this.stats.opened++; this.lastOpen = { npc: n.name, text, memory: a.m.text };
    M.ctx.bus.emit('minds:approach', { npc: n.id, memory: a.m, text });
    M.note(`APPROACH opened: ${n.name}: "${text}"`);
    return {greeting:text,topic:a.m};
  }
  opener(n, m) {
    const M = this.M, r = () => M.rnd(), p = n.persona || {};
    const tell = neutral(m.tell || ''), teller = m.heardFrom?.length ? M.first(m.heardFrom[0]) : null;
    let rest = tell.toLowerCase().startsWith(COAT) ? tell.slice(COAT.length).trim() : null;
    const victim = m.about.includes(n.id) && !m.heardFrom?.length;
    if (rest && victim) rest = rest.replace(n.name, 'me').replace(new RegExp(`\\b${n.first}\\b`), 'me');
    let s;
    if(m.source==='aftermath') s="You were there, weren't you? "+m.text+" What happened?";
    else if (!rest) s = `People are talking about you, you know. ${m.text}`;
    else if (victim) s = pick(r, [`It's you! You ${rest}. I never even said thank you.`, `You! You're the one who ${rest}. I've been looking for you.`]);
    else if (n.age < 13) s = `Are you the one who ${rest}? That's SO cool.`;
    else if (m.valence < 0) s = `You're the one who ${rest}. People are talking, you know.`;
    else if (p.temperament === 'cynical') s = `So you're the one who ${rest}. ${teller ? `${teller} won't shut up about it.` : ''} Funny, that.`;
    else if (p.temperament === 'anxious') s = `Sorry, sorry, but… are you the one who ${rest}?`;
    else if (!m.heardFrom?.length) s = pick(r, [`I saw you! You ${rest}. How did you even do that?`, `It was you, wasn't it? You ${rest}. I saw the whole thing.`]);
    else s = pick(r, [`You're the one who ${rest}! ${teller} told me all about it.`, `Hang on, you're the one who ${rest}, aren't you? ${teller} said.`]);
    return fixCoat(voice(p, s.replace(/\s+/g, ' ').trim(), r));
  }
}
