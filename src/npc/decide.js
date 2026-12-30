// Cheap Jev decisions for townsfolk (via ctx.life.jev, TypeSafe Jev): what someone does with their next bit of
// free time, and whether two people who meet stop for a chat. Batched (several people per call), cached,
// rate-limited by the shared service, and always backed by the existing offline rules (null -> fallback).
// Activity batches rotate across the village. Overheard dialogue still uses proximity.
import { blockAt, describeBlock, patchPlan, isOpen } from './schedule.js';
import { freeUntil, pendingPlan } from './free-time.js';

// option key -> [kind, place, description]
const OPTS = {
  stay: [null, null, 'carry on with what they had planned'],
  cafe: ['eat', 'cafe', 'go to Kettle & Crumb café for a cuppa and something to eat'],
  bakery: ['shop', 'bakery', 'pop into Rise Bakery'],
  cornershop: ['shop', 'cornershop', "nip to Patel's corner shop"],
  market: ['shop', 'market', 'browse the covered market'],
  pub: ['pub', 'pub', 'go to The Stopped Clock pub'],
  park: ['leisure', 'park', 'walk in Mill Pond Park'],
  promenade: ['leisure', 'promenade', 'stroll along the promenade by the sea'],
  pier: ['leisure', 'pier', 'walk out along the pier'],
  square: ['leisure', 'square', 'sit out on Clock Square'],
  library: ['leisure', 'library', 'read at the library'],
  gym: ['leisure', 'gym', 'work out at Ironworks Gym'],
  home: ['home', '@home', 'go home and put their feet up'],
};
const word = (v, lo, mid, hi) => (v < 0.3 ? lo : v < 0.7 ? mid : hi);

export class NpcDecide {
  constructor(sys) {
    this.sys = sys; this.ctx = sys.ctx; this.pairs = new Map();
    this.planEpoch=0;
    this.ctx.bus.on('game:loaded',()=>{
      this.planEpoch++;this.pairs.clear();
      for(const n of this.sys.list)n.chatAsk=false;
    });
    this.stats = { activityAsked: 0, activityJev: 0, activityChanged: 0, activityFallback: 0, chatAsked: 0, chatJev: 0, chatYes: 0, chatNo: 0, chatFallback: 0 };
  }
  get jev() { return this.ctx.life?.jev; }
  available() { return !!this.jev?.available; }
  count(f, src, o) { this.jev?.count?.(f, src, o); }

  // ── next free-time activity for a few people at once (one call) ──
  activities(list) {
    const t = this.ctx.time, h = t.hour, sunday = t.weekday === 'Sun', wet = ['rain', 'storm'].includes(this.ctx.world?.weather);
    for (const npc of list) {
      if(!freeUntil(this.ctx,npc,h+.05,h+1,true))continue;
      const current=pendingPlan(this,npc);
      const keys = Object.keys(OPTS).filter((k) => {
        const [kind, place] = OPTS[k]; if (!kind) return true;
        if (kind === 'pub' && (npc.age < 18 || h < 12)) return false;
        if (k === 'gym' && (npc.age < 14 || npc.age > 75)) return false;
        return place.startsWith('@') || (isOpen(place, h + 0.2, sunday) && isOpen(place, h + 0.8, sunday));
      });
      // memories colour the options: somewhere that let them down drops out, somewhere good is flagged
      const M = this.ctx.minds?.placeMood ? this.ctx.minds : null; const crit = {};
      for (const k of keys) { const pl = OPTS[k][1], mood = M && pl && !pl.startsWith('@') ? M.placeMood(npc.id, pl) : 0; if (mood < -0.5) continue; crit[k] = OPTS[k][2] + (mood > 0.3 ? ' (they have good memories of it lately)' : mood < -0.2 ? ' (it let them down recently)' : ''); }
      const n = npc.needs, b = npc.goalBlock || blockAt(npc.plan, h);
      const state = {
        person: `${npc.name}, ${npc.age}, ${npc.job}`, traits: npc.traits.join(', '), mood: npc.mood,
        feeling: [word(n.energy, 'exhausted', 'a bit tired', 'full of beans'), word(n.hunger, 'not hungry', 'peckish', 'starving'), word(n.social, 'lonely', 'fine for company', 'had plenty of company'), word(n.money, 'skint', 'getting by', 'flush'), word(n.stress, 'relaxed', 'a bit wound up', 'stressed')].join(', '),
        planned_now: describeBlock(b, (id) => this.sys.placeName(id)), weather: wet ? 'raining' : (this.ctx.world?.weather || 'clear'),
      };
      if (M) { const on = M.recall(npc.id, { n: 3 }).filter((m) => !['routine', 'work', 'chat', 'seen'].includes(m.kind)).slice(0, 2).map((m) => m.text.slice(0, 100)); if (on.length) state.on_their_mind = on.join(' / '); if (npc.persona?.social) state.personality = `${npc.persona.social}, ${npc.persona.temperament}`; }
      if (npc.lifeStory?.focus||npc.development?.lead) {
        state.personal_goal=npc.persona.want;
        state.values=npc.persona.values;
        if((npc.lifeStory?.careful??npc.development?.careful)>=60)state.budget='prefers to keep some money in reserve';
      }
      this.stats.activityAsked++;
      this.jev.ask('npc', npc.id, state, { next: { type: 'choice', instructions: 'It is free time. What does this person do for the next hour or so?', criteria: crit } }, { maxCases: 4, waitMs: 300 })
        .then((a) => {
          if(!current())return;
          const ch = a?.next?.choice;
          if (typeof ch!=='string' || !Object.hasOwn(crit,ch)) { this.stats.activityFallback++; this.count('npc activity', 'fallback'); this.sys.mind.nudgeOffline(npc); return; }
          this.stats.activityJev++; this.count('npc activity', 'jev', ch);
          (this.log ||= []).push({ who: npc.first || npc.name, choice: ch, conf: +(a.next.confidence ?? 0).toFixed(2) }); if (this.log.length > 30) this.log.shift();
          if (ch === 'stay' || npc.override || npc.talkingToPlayer) return;
          const [kind, place] = OPTS[ch], dest = place === '@home' ? npc.home : place;
          const now=this.ctx.time.hour;
          const end=freeUntil(this.ctx,npc,now+.05,Math.min(23.8,now+1+this.sys.rnd()),kind==='eat');
          if(!end || !dest || !isOpen(dest,now+.2,sunday) || !isOpen(dest,now+.8,sunday))return;
          npc.plan = patchPlan(npc.plan, this.ctx.time.hour + 0.05, end, kind, dest);
          npc.lastNudge = { place: dest, why: 'jev', at: this.ctx.time.clockString() }; this.stats.activityChanged++;
          this.ctx.bus.emit('npc:planChanged', { npc, place: dest, why: 'decided on the spur of the moment' });
        });
    }
  }

  // ── two people meet: do they stop to chat? Resolves to P(yes) or null (use the old rule) ──
  chatChance(a, b, r) {
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`, now = performance.now();
    const hit = this.pairs.get(key); if (hit && now - hit.t < 90000) return Promise.resolve(hit.p);
    if (!this.available()) return Promise.resolve(null);
    const who = (n) => ({ name: n.name, age: n.age, traits: n.traits.join(', '), mood: n.mood, doing: describeBlock(n.goalBlock, (id) => this.sys.placeName(id)), in_a_hurry: !!(n.goalBlock && (n.goalBlock.kind === 'work' || n.goalBlock.kind === 'school') && !n.settled), lonely: n.needs.social < 0.3 });
    const state = { a: who(a), b: who(b), relationship: this.sys.social.label(a, b), fondness: Math.round(r?.aff ?? 0), weather: this.ctx.world?.weather || 'clear' };
    const M = this.ctx.minds?.recall ? this.ctx.minds : null; const last = M?.recall(a.id, { about: b.id, n: 1 })[0]; if (last && last.kind !== 'chat') state.a_remembers_about_b = last.text.slice(0, 100);
    const epoch=this.planEpoch;this.stats.chatAsked++;
    return this.jev.ask('chat', key, state, { stop: { type: 'noul', instructions: 'These two have just passed each other in the street. Do they stop for a chat?', criteria: { true: 'they stop and chat', false: 'a nod or a hello and they keep going' } } }, { maxCases: 3, waitMs: 250 })
      .then((ans) => { const p = ans?.stop?.noul; if (p == null || this.planEpoch!==epoch) return null; this.pairs.set(key, { p, t: performance.now() }); if (this.pairs.size > 300) this.pairs.clear(); this.stats.chatJev++; return p; });
  }
}
