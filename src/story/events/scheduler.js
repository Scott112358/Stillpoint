// World-event scheduler: picks side quests / moments by time of day, act, place and cooldown.
// At most one bad event at a time, at most two live events overall. Events happen near the player.
import { prepareQuests, resumeEvents, saveEvent } from './event-state.js';
import { StoryEvent } from './kit.js';
import { flowerpotEvent, pramEvent, fireEvent } from './rescues.js';
import { bankEvent, pickpocketEvent } from './crime.js';
import { biscuitEvent, roofcatEvent } from './animals.js';
import { flightEvent, quizEvent, proposalEvent, comebackEvent } from './people.js';
import { buskerEvent, weddingEvent, footballEvent } from './moments.js';
import { inWindow, playerPos } from '../util.js';

export const EVENT_DEFS = [flowerpotEvent, pramEvent, fireEvent, bankEvent, pickpocketEvent, biscuitEvent, roofcatEvent,
  flightEvent, quizEvent, proposalEvent, comebackEvent, buskerEvent, weddingEvent, footballEvent];

export class Events {
  constructor(story) {
    this.story = story; this.ctx = story.ctx;
    this.defs = new Map(EVENT_DEFS.map((d) => [d.id, d]));
    this.active = new Map(); this.cool = {}; this.t = 25;
  }
  // Force an event now (debug hook / scripted). opts.at overrides the location.
  trigger(id, opts = {}) {
    if (this.story.scripted === false) return null;
    const def = this.defs.get(id); if (!def) return null;
    const old = this.active.get(id); if (old) { old.cancel(); old.dispose(); this.active.delete(id); }
    let at = opts.at || null;
    if (!at) { try { at = def.near(this.ctx, this.story, { force: true }); } catch (e) { console.warn(e); } }
    if (!at) { const p = playerPos(this.ctx); at = { x: p.x + 6, z: p.z + 6 }; }
    return this._start(def, at);
  }
  _start(def, at) {
    const ev = new StoryEvent(this.story, def, at);
    try { def.setup(ev, at); } catch (e) { console.error(`[story] event ${def.id} setup failed`, e); ev.dispose(); return null; }
    this.active.set(def.id, ev);
    this.cool[def.id] = this.ctx.time.worldSeconds + (def.cooldownH || 12) * 3600;
    this.story.log('event', `${def.id} started at ${at.x.toFixed(0)},${at.z.toFixed(0)}`);
    this.story.bus.emit('story:event', { id: def.id, state: 'live', at });
    return ev;
  }
  live() { return [...this.active.values()].filter((e) => e.state === 'live'); }
  cancelAll(loading=false) { for (const ev of this.active.values()) { if(loading)ev.data.tempItems=[]; ev.cancel(); ev.dispose(); } this.active.clear(); }

  update(dt) {
    if (this.story.scripted === false) return;
    for (const [id, ev] of this.active) {
      try { if (ev.state === 'live' || ev.def.always) ev.def.update(ev, dt); } catch (e) { console.error(`[story] event ${id} update failed`, e); ev.cancel(); }
      if (ev.state === 'live' && !this.ctx.time.paused) {
        ev._age = (ev._age || 0) + dt;
        const p = this.ctx.player?.position;
        const far = !p || !ev.at || Math.hypot(p.x - ev.at.x, p.z - ev.at.z) > 70;
        if (ev._age > 360 && far && id!=='fire') { try { ev.cancel(); } catch {} ev.dispose(); this.active.delete(id); continue; }
      }
      if (ev.shouldDispose(dt)) { ev.dispose(); this.active.delete(id); }
    }
    this.t -= dt; if (this.t > 0) return;
    this.t = 28 + Math.random() * 24;
    const s = this.story, time = this.ctx.time;
    if (!s.flags.prologueDone || s.ending || time.paused || s.inScene || s.qp('events', '1') === '0') return;
    const live = this.live(); if (live.length >= 2) return;
    const badLive = live.some((e) => e.def.kind === 'bad');
    const cands = [];
    for (const def of this.defs.values()) {
      if (this.active.has(def.id) || (def.minAct || 1) > s.act || !inWindow(time.hour, def.window[0], def.window[1])) continue;
      if ((this.cool[def.id] || 0) > time.worldSeconds || (badLive && def.kind === 'bad')) continue;
      let at = null; try { at = def.near(this.ctx, s, {}); } catch { at = null; }
      if (at) cands.push([def, at]);
    }
    if (!cands.length) return;
    let sum = cands.reduce((a, [d]) => a + (d.weight || 1), 0), r = Math.random() * sum;
    for (const [def, at] of cands) { r -= def.weight || 1; if (r <= 0) { this._start(def, at); break; } }
  }
  serialize() { return { cool:{...this.cool},t:this.t,active:this.live().map(saveEvent) }; }
  load(s,quests) {
    this.cool={...s?.cool};
    this.t=s?.t??25;
    prepareQuests(this,quests);
    this.pending=this.story.scripted !== false && Array.isArray(s?.active) ? s.active : [];
  }
  resume(){resumeEvents(this);}
}
