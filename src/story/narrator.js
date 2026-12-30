import { villageText } from '../core/village-name.js';
// Narrator: queues subtitle lines (the film's voice) so they never trample each other.
// Director: decides when to speak on its own: drift thresholds, pause habits, long pauses, loud returns.
import { call, lineSecs, pick, YEAR, DAY } from './util.js';
import * as N from './data/narration.js';

export class Narrator {
  constructor(story) { this.story = story; this.ctx = story.ctx; this.queue = []; this.cur = null; this.t = 0; this.gap = 0; }
  // lines: string | string[]. priority: higher interrupts lower. Returns a promise resolved when all shown.
  say(lines, { priority = 1, interrupt = false, replace = false, ttl, pauseOnly=false } = {}) {
    if (!lines) return Promise.resolve();
    const arr = (Array.isArray(lines) ? lines : [lines]).filter(Boolean).map(villageText);
    if (!arr.length) return Promise.resolve();
    if (replace) { const keep = []; for (const q of this.queue) { if (q.priority > priority) keep.push(q); else q.done?.(); } this.queue = keep; }
    // a much more important line cuts the current one short (the rest of the queue waits)
    if (this.cur && ((interrupt && priority >= this.cur.priority) || priority > this.cur.priority + 1)) { this.t = Math.min(this.t, 0); this.gap = 0; }
    return new Promise((res) => {
      const now = performance.now(); const items = arr.map((text, i) => ({ text, secs: lineSecs(text), priority, pauseOnly, t0: now, ttl: ttl ?? (priority >= 4 ? Infinity : 30000), done: i === arr.length - 1 ? res : null }));
      // insert after queued lines of >= priority, before lower ones (stable)
      let at = this.queue.findIndex((q) => q.priority < priority); if (at < 0) at = this.queue.length;
      if (interrupt) at = this.queue.findIndex((q) => q.priority <= priority), at = at < 0 ? this.queue.length : at;
      this.queue.splice(at, 0, ...items);
    });
  }
  get busy() { return !!this.cur || this.queue.length > 0; }
  endPause() {
    this.queue=this.queue.filter(q=>{if(q.pauseOnly)q.done?.();return !q.pauseOnly});
    if(this.cur?.pauseOnly){this.cur.done?.();this.cur=null;this.t=0}
    call(this.ctx.ui,'clearSubtitles',{pauseOnly:true});
  }
  clear() { for (const q of this.queue) q.done?.(); this.queue = []; this.cur?.done?.(); this.cur = null; this.t = 0; }
  update() {
    // subtitles run on wall-clock time (a slow frame shouldn't stretch a line)
    const now = performance.now(); const dt = Math.min(0.5, (now - (this._last || now)) / 1000); this._last = now;
    if (this.cur) { this.t -= dt; if (this.t > 0) return; const d = this.cur.done; this.cur = null; this.gap = 0.35; d?.(); }
    if (this.gap > 0) { this.gap -= dt; return; }
    let next = this.queue.shift();
    // stale lines (the moment has passed) are dropped rather than read late
    while (next && performance.now() - next.t0 > next.ttl) { next.done?.(); next = this.queue.shift(); }
    if (!next) return;
    this.cur = next; this.t = next.secs;
    call(this.ctx.ui, 'subtitle', next.text, next.secs, {pauseOnly:next.pauseOnly});
    this.story.log('sub', next.text);
    this.story.bus.emit('story:subtitle', { text: next.text, secs: next.secs });
  }
}

export class Director {
  constructor(story) {
    this.story = story; this.ctx = story.ctx;
    this.pauseStartLived = 0; this.dialoguePauses = 0; this.cool = 0; this.idleT = 0; this.voluntary = 0;
    const bus = story.bus;
    bus.on('time:pause', (e) => this.onPause(e));
    bus.on('time:play', (e) => this.onPlay(e));
    bus.on('game:loaded', () => { this.pauseStartLived = this.ctx.time.driftSeconds; }); // a loaded lived clock is no "long return"
  }
  get flags() { return this.story.flags; }
  get free() { return !this.story.inScene && !this.story.prologueRunning && !this.story.ending && !this.story.narrator.busy; }
  once(key, lines, opts) { const f = this.flags.narrated || (this.flags.narrated = {}); if (f[key]) return false; f[key] = 1; this.story.narrator.say(lines, opts); return true; }

  onPause(e) {
    const t = this.ctx.time; this.pauseStartLived = t.driftSeconds; this.idleT = 0;
    if (e.reason !== 'player' || this.story.prologueRunning || this.story.ending) return;
    this.voluntary++;
    const pc = this.flags.playerPauses = (this.flags.playerPauses || 0) + 1;
    const ui = this.ctx.ui || {};
    if (ui.dialogueOpen || this.story.inScene) {
      this.dialoguePauses++; this.flags.dialoguePauses = (this.flags.dialoguePauses || 0) + 1;
      const lines = N.CONTEXT.inDialogue[Math.min(N.CONTEXT.inDialogue.length - 1, this.flags.dialoguePauses - 1)];
      if (this.flags.dialoguePauses <= 4 || this.flags.dialoguePauses % 6 === 0) this.story.narrator.say(lines, { priority: 1, pauseOnly:true });
      return;
    }
    if (this.story.dangerNear()) { if (this.cool <= 0) { this.story.narrator.say(pick(N.CONTEXT.dangerPause), { priority: 1, pauseOnly:true }); this.cool = 40; } return; }
    if (!this.flags.firstFreePause) { this.flags.firstFreePause = 1; this.story.narrator.say(N.CONTEXT.firstFreePause, { priority: 1, pauseOnly:true }); return; }
    const h = t.hour;
    if (h >= 5.5 && h < 9.5 && this.story.nearPlace('home', 25) && this.once('alarm', N.CONTEXT.morningHome)) return;
    if (N.PAUSE_COUNT[pc]) this.once(`pc${pc}`, N.PAUSE_COUNT[pc]);
  }
  onPlay(e) {
    this.story.narrator.endPause?.();
    const t = this.ctx.time;
    if (e?.reason === 'load' || this.story.prologueRunning || this.story.ending) return;
    const lived = t.driftSeconds - this.pauseStartLived;
    if (lived >= DAY && this.cool <= 0 && this.free) {
      this.flags.longReturns = (this.flags.longReturns || 0) + 1;
      this.story.narrator.say(N.CONTEXT.longReturn[(this.flags.longReturns - 1) % N.CONTEXT.longReturn.length]);
      this.cool = 30; return;
    }
    if (this.story.act >= 3 && this.cool <= 0 && this.free && Math.random() < 0.35) { this.story.narrator.say(pick(N.CONTEXT.playLoud)); this.cool = 45; }
  }
  update(dt) {
    this.cool -= dt;
    const t = this.ctx.time;
    if (!this.free) return;
    // only the deepest threshold crossed gets spoken; the ones you skipped past are simply gone
    let top = null; for (const d of N.DRIFT) if (t.driftSeconds >= d.at) top = d;
    if (top && !(this.flags.narrated || {})[`drift${top.at}`]) {
      const nar = this.flags.narrated || (this.flags.narrated = {});
      for (const d of N.DRIFT) if (d.at < top.at) nar[`drift${d.at}`] = 1;
      this.once(`drift${top.at}`, top.lines, { priority: 1 }); return;
    }
    if (t.paused) {
      this.idleT += dt;
      if (this.idleT > 75 && this.cool <= 0) { this.story.narrator.say(pick(N.CONTEXT.idlePaused),{pauseOnly:true}); this.idleT = 0; this.cool = 60; }
    }
  }
  static driftLabel(sec) { const y = sec / YEAR; return y >= 1 ? `${y.toFixed(y < 10 ? 1 : 0)} years` : `${Math.round(sec / DAY)} days`; }
}
