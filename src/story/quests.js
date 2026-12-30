import { villageText } from '../core/village-name.js';
// QuestBook: quest state, steps, live markers. Pushes to ctx.ui.setQuests whenever anything changes.
import { call, notify } from './util.js';

export class QuestBook {
  constructor(story) {
    this.story = story; this.ctx = story.ctx;
    this.list = []; this.map = new Map(); this.trackers = new Map();
    this.dirty = true; this._pushT = 0;
  }
  define(def) {
    if (this.map.has(def.id)) return this.map.get(def.id);
    const q = {
      id: def.id, title: def.title, desc: def.desc, kind: def.kind || 'side', state: 'hidden',
      steps: (def.steps || []).map((s, i) => ({ id: i, text: s, done: false })), step: 0, marker: null, note: '', order: this.list.length,
    };
    this.list.push(q); this.map.set(q.id, q); return q;
  }
  get(id) { return this.map.get(id) || null; }
  state(id) { return this.map.get(id)?.state || 'none'; }
  isActive(id) { return this.state(id) === 'active'; }
  isDone(id) { return this.state(id) === 'done'; }

  start(id, { silent = false, marker } = {}) {
    if (this.story.scripted === false && id !== 'prologue') return null;
    const q = this.get(id); if (!q || q.state === 'active' || q.state === 'done') return q;
    q.state = 'active'; q.step = 0; q.steps.forEach((s) => (s.done = false));
    if (marker) q.marker = { x: marker.x, z: marker.z };
    q.startedAt = this.ctx.time.worldSeconds;
    if (!silent) notify(this.ctx, 'quest', `${q.kind === 'moment' ? 'A moment: ' : 'New quest: '}${villageText(q.title)}`);
    this.story.bus.emit('story:quest', { id, state: 'active' });
    this.dirty = true; return q;
  }
  // Advance to step index `i` (marks earlier steps done).
  step(id, i) {
    const q = this.get(id); if (!q || q.state !== 'active') return;
    i = Math.min(i, q.steps.length - 1);
    if (i <= q.step) return;
    for (let k = 0; k < i; k++) q.steps[k].done = true;
    q.step = i; this.dirty = true;
    this.story.bus.emit('story:questStep', { id, step: q.step });
  }
  setMarker(id, m) {
    const q = this.get(id); if (!q) return;
    if (!m) { if (q.marker) { q.marker = null; this.dirty = true; } return; }
    if (!q.marker || Math.hypot(q.marker.x - m.x, q.marker.z - m.z) > 1) { q.marker = { x: m.x, z: m.z }; this.dirty = true; }
  }
  // fn() → {x,z}|null, polled a few times a second (moving targets like Nell).
  track(id, fn) { if (fn) this.trackers.set(id, fn); else this.trackers.delete(id); }
  complete(id, note = '') { this._end(id, 'done', note); }
  fail(id, note = '') { this._end(id, 'failed', note); }
  _end(id, state, note) {
    const q = this.get(id); if (!q || q.state === 'done' || q.state === 'failed') return;
    if (q.state === 'hidden') q.state = 'active';
    q.state = state; q.note = note; q.marker = null; this.trackers.delete(id);
    if (state === 'done') q.steps.forEach((s) => (s.done = true));
    q.endedAt = this.ctx.time.worldSeconds;
    if(id!=='prologue'||state!=='done')notify(this.ctx, state === 'done' ? 'questDone' : 'questFailed', `${villageText(q.title)}${state === 'done' ? '' : ' — missed'}`);
    this.story.bus.emit('story:quest', { id, state });
    this.dirty = true;
  }
  reset(id) { const q = this.get(id); if (!q) return; q.state = 'hidden'; q.step = 0; q.marker = null; q.steps.forEach((s) => (s.done = false)); this.trackers.delete(id); this.dirty = true; }

  visible() {
    const scripted = this.story.scripted !== false;
    return this.list.filter((q) => scripted ? q.state !== 'hidden' : q.id === 'prologue' && q.state === 'active').sort((a, b) => (a.state === 'active' ? 0 : 1) - (b.state === 'active' ? 0 : 1) || (a.kind === 'main' ? 0 : 1) - (b.kind === 'main' ? 0 : 1) || b.order - a.order)
      .map((q) => ({ id: q.id, title: q.title, desc: q.desc, kind: q.kind, state: q.state, note: q.note, step: q.step,
        steps: q.steps.map((s) => ({ ...s })), marker: q.marker ? { ...q.marker } : null }));
  }
  update(dt) {
    this._pushT -= dt;
    if (this._pushT > 0) return;
    this._pushT = 0.25;
    for (const [id, fn] of this.trackers) { if (this.isActive(id)) { let m = null; try { m = fn(); } catch {} this.setMarker(id, m); } }
    if (this.dirty) { this.dirty = false; call(this.ctx.ui, 'setQuests', this.visible()); this.story.bus.emit('story:quests', {}); }
  }
  serialize() { return this.list.filter((q) => q.state !== 'hidden').map((q) => ({ id: q.id, state: q.state, step: q.step, note: q.note, desc:q.id.startsWith('ev_')?q.desc:undefined })); }
  load(arr) {
    // Start from a clean book so quests begun after the save don't linger.
    this.trackers.clear();
    for (const q of this.list) { q.state = 'hidden'; q.step = 0; q.note = ''; q.steps.forEach((st) => (st.done = false)); this.setMarker?.(q.id, null); }
    for (const s of arr || []) {
      const q = this.get(s.id); if (!q) continue;
      // Live event scenes are rebuilt after NPCs and fire hazards restore.
      if(s.state==='active' && !q.id.startsWith('ev_') && !['main','mystery'].includes(q.kind))continue;
      q.state = s.state;
      // Keep completed history. Event rows are interrupted by resumeEvents, which returns borrowed props.
      if (this.story.scripted === false && q.state === 'active' && !q.id.startsWith('ev_') &&
          (q.id !== 'prologue' || this.story.flags.prologueDone)) q.state = 'interrupted';
      if(s.desc && q.id.startsWith('ev_'))q.desc=s.desc; q.step = s.step || 0; q.note = s.note || '';
      q.steps.forEach((st, i) => (st.done = s.state === 'done' || i < q.step));
    }
    this.dirty = true;
  }
}
