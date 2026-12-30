// StoryEvent: the shared toolkit every side quest / world event is built from.
// An event def is a plain object: { id, kind:'bad'|'good'|'moment', window:[h0,h1], cooldownH, weight,
//   minAct, near?: (ctx, story) => {x,z}|null  (where it can happen right now),
//   setup(ev, at), update(ev, dt) }
import { evidence } from './evidence.js';
import { Actor } from '../actors.js';
import { objCarry } from '../carry.js';
import { SIDE } from '../data/quests.js';
import { call, distXZ, groundY, notify, playerPos } from '../util.js';

let uid = 0;
export class StoryEvent {
  constructor(story, def, at, restoring=null) {
    this.restoring=restoring;
    this.story = story; this.ctx = story.ctx; this.def = def; this.id = def.id; this.at = at;
    this.state = 'live'; this.t = 0; this.simT = 0; this.actors = []; this.props = []; this.unreg = []; this.data = {}; this.endT = 0;
    this.qid = `ev_${def.id}`;
    const q = SIDE[def.id];
    if (q && (!restoring||!story.quests.get(this.qid))) {
      const entry = story.quests.define({ id: this.qid, kind: def.kind === 'moment' ? 'moment' : 'side', title: q.title, desc: q.desc, steps: q.steps });
      entry.desc=q.desc; entry.note=''; entry.steps.forEach((s,i)=>{s.text=q.steps[i];});
      story.quests.reset(this.qid);
    }
  }
  // ── building blocks ──
  actor(castOrSpec, x, z, opts = {}) {
    const spec = { id: `story_${this.id}_${uid++}`, traits: ['story'], ...castOrSpec };
    const old=this.restoring?.actors?.[this.actors.length];
    if(old && old.id!==spec.id){
      if(!old.id.startsWith('story_'+this.id+'_')||!/_[0-9]+$/.test(old.id)||this.ctx.npcs?.get?.(old.id))throw Error('Invalid script id');
      spec.id=old.id;
      uid=Math.max(uid,1+Number(old.id.split('_').at(-1)));
    }
    const a = new Actor(this.story, spec, { x, z, ...opts });
    a.restoring=!!this.restoring;
    this.actors.push(a); this.story.actors.push(a); return a;
  }
  prop(obj, x, y, z) { obj.position.set(x, y ?? groundY(this.ctx, x, z), z); this.ctx.scene.add(obj); this.props.push(obj); return obj; }
  interact(def) {
    const off = this.ctx.interact.register({ kind: 'story', radius: 2.6, height: 1.4, priority: 3, ...def, id: `story_${this.id}_${uid++}`,
      actions: (c) => { if (this.state !== 'live') return []; try { return def.actions(c) || []; } catch (e) { console.warn(e); return []; } } });
    this.unreg.push(off); return off;
  }
  interactOn(actor, actions, extra = {}) { return this.interact({ getPosition: (out) => out.copy(actor.position), height: 1.7, actions, ...extra }); }
  interactAt(obj, actions, extra = {}) { return this.interact({ getPosition: (out) => out.copy(obj.position), actions, ...extra }); }
  carryObj(obj, name, opts) { return objCarry(obj, name, opts); }
  // A "not yours" item the player picks up for this event: taken back out of the bag whenever the event ends.
  give(item) { call(this.ctx.player?.inventory, 'add', item); (this.data.tempItems ||= []).push(item.id); }
  takeBack() { for (const id of this.data.tempItems || []) call(this.ctx.player?.inventory, 'remove', id); this.data.tempItems = []; }
  quest(step = 0, marker) {
    if(this.restoring)return;
    const Q = this.story.quests;
    if (Q.state(this.qid) !== 'active') Q.start(this.qid, { marker: marker || this.at });
    if (step) Q.step(this.qid, step);
    if (marker) Q.setMarker(this.qid, marker);
  }
  marker(m) { this.story.quests.setMarker(this.qid, m); }
  track(fn) { this.story.quests.track(this.qid, fn); }
  say(lines, prio = 2) { if(this.restoring)return; return this.story.narrator.say(lines, { priority: prio }); }
  notify(text) { if(!this.restoring)notify(this.ctx, 'event', text); }
  sfx(name, opts) { if(!this.restoring)call(this.ctx.audio, 'play', name, { x: this.at?.x, z: this.at?.z, ...opts }); }
  near(r) { return distXZ(playerPos(this.ctx), this.at) < r; }
  get paused() { return this.ctx.time.paused; }
  get carry() { return this.story.carry; }
  // ── endings ──
  succeed(lines) { if (this.state !== 'live') return; this.state = 'done'; this.story.quests.complete(this.qid); if (lines) this.say(lines); this.story.flags.helped = (this.story.flags.helped || 0) + 1; this._end(); }
  fail(lines) { if (this.state !== 'live') return; this.state = 'failed'; this.story.quests.fail(this.qid); if (lines) this.say(lines); this._end(); }
  finish(lines) { if (this.state !== 'live') return; this.state = 'done'; this.story.quests.complete(this.qid); if (lines) this.say(lines); this._end(); }
  // quietly withdraw (the player never engaged); props linger until the player is away
  cancel() { if (this.state !== 'live') return; this.state = 'cancelled'; this.story.quests.reset(this.qid); this._end(); }
  _end() {
    for (const u of this.unreg) u(); this.unreg = []; this.takeBack();
    if (this.carry.held && this.data.carryables?.includes(this.carry.held)) this.carry.drop();
    this.endT = 0; this.story.bus.emit('story:event', { id: this.id, state: this.state, at:this.at, ...evidence(this), outcome:this.data.outcome, quiet:this.id==='proposal'&&!this.data.loud||this.data.returned==='quiet'||this.data.gave==='quiet' });
    this.story.log('event', `${this.id} ${this.state}`);
  }
  // after ending, linger until the player wanders off (or 90s), then tidy up
  shouldDispose(dt) { if (this.state === 'live') return false; this.endT += dt; return this.endT > 90 || (this.endT > 12 && !this.near(70)); }
  dispose() {
    for (const u of this.unreg) u(); this.unreg = []; this.takeBack();
    for (const a of this.actors) { a.remove(); const i = this.story.actors.indexOf(a); if (i >= 0) this.story.actors.splice(i, 1); }
    for (const p of this.props) this.ctx.scene.remove(p);
    this.actors = []; this.props = [];
    this.story.quests.track(this.qid, null);
  }
}
