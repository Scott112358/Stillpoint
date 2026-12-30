// TimeSystem: the two clocks at the heart of the game.
//  • World clock  — what the town experiences. Stops when paused.
//  • Lived clock  — what YOU experience. Never stops. Pausing makes it run ahead.
// Drift = lived − world-elapsed. The story and visuals key off drift.
import { bus } from './events.js';

export const DAY = 86400; // game seconds per day
const YEAR = DAY * 365;

// Diagnostic URLs can arrive with incomplete or accidental clock values.
// Validate before the first date feeds ages, schedules and save data.
export function initialTime(hour,scale) {
  const s=String(hour??'').trim(), parts=s.split(':').map(Number);
  const valid=/^\d{1,2}(?::\d{1,2}|\.\d+)?$/.test(s)&&parts[0]<24&&(parts[1]??0)<60;
  return {
    startHour:valid?parts[0]+(parts[1]||0)/60:7+38/60,
    timeScale:Number.isFinite(+scale)&&+scale>=0&&String(scale??'').trim() ? +scale : 20,
  };
}

export class TimeSystem {
  constructor({ startDay = 1, startHour = 7.7, timeScale = 20, baseAgeYears = 24 } = {}) {
    this.timeScale = timeScale;            // game seconds per real second (world & lived)
    this.worldSeconds = (startDay - 1) * DAY + startHour * 3600; // absolute game time
    this.startWorld = this.worldSeconds;
    this.baseAge = baseAgeYears * YEAR;
    this.extraLived = 0;                   // game seconds lived while the world was frozen
    this.paused = false;
    this.pauseCount = 0;
    this.pauseRealSeconds = 0;             // real seconds spent paused this session
    this.currentPauseReal = 0;             // real seconds in the current pause
    this.canPause = true;                  // story can lock the ability
    this.holders = new Set();              // who is holding (menu hold: world frozen, lived clock frozen too, not a "pause")
    this.simDt = 0;                        // real seconds of world simulation this frame (0 if paused)
    this.worldDt = 0;                      // game seconds advanced this frame
  }
  // Menu holds have owners, so one closing never lets go for another. An owner is the name of its modal (ui.popModal
  // releases it) or 'away'. time.hold reads true while anyone holds; write through holdBy, never to time.hold.
  holdBy(owner, on = true) { if (on) this.holders.add(owner); else this.holders.delete(owner); }
  clearHolds() { this.holders.clear(); }
  get hold() { return this.holders.size > 0; }
  set hold(v) { console.warn('[time] time.hold was assigned: use time.holdBy(owner, on)'); this.holdBy('legacy', v); } // a stray write can't throw; timestop.js drops it if it sticks
  // Call once per frame with real dt (seconds, already clamped).
  update(realDt) {
    if (this.hold) { this.simDt = 0; this.worldDt = 0; return; } // menus: freeze everything, no drift
    if (this.paused) {
      this.simDt = 0; this.worldDt = 0;
      this.extraLived += realDt * this.timeScale;
      this.pauseRealSeconds += realDt; this.currentPauseReal += realDt;
    } else {
      this.simDt = realDt; this.worldDt = realDt * this.timeScale;
      const prevHour = Math.floor(this.hour);
      const prevDay = this.day;
      this.worldSeconds += this.worldDt;
      if (Math.floor(this.hour) !== prevHour) bus.emit('time:hour', { hour: Math.floor(this.hour), day: this.day });
      if (this.day !== prevDay) bus.emit('time:day', { day: this.day });
    }
  }
  setPaused(p, reason = 'player') {
    if (p === this.paused) return false;
    if (p && !this.canPause && reason === 'player') { bus.emit('time:pauseDenied', {}); return false; }
    this.paused = p;
    if (p) { if (reason !== 'load' && reason !== 'story') this.pauseCount++; this.currentPauseReal = 0; } // the count is the player's stops (the credits show it): not a restore, nor the story holding the stillness shut
    bus.emit(p ? 'time:pause' : 'time:play', { reason, pauseCount: this.pauseCount });
    return true;
  }
  toggle(reason = 'player') { return this.setPaused(!this.paused, reason); }
  // Spend lived time inside a pause (resting, reading, walking the world for "three years").
  liveWhilePaused(gameSeconds) { this.extraLived += gameSeconds; bus.emit('time:livedJump', { seconds: gameSeconds }); }

  get day() { return Math.floor(this.worldSeconds / DAY) + 1; }
  get hour() { return (this.worldSeconds % DAY) / 3600; }            // 0..24 float
  get minuteOfDay() { return (this.worldSeconds % DAY) / 60; }
  get weekday() { return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][(this.day - 1) % 7]; }
  get isWeekend() { const d = (this.day - 1) % 7; return d >= 5; }
  get worldElapsed() { return this.worldSeconds - this.startWorld; }
  get ageSeconds() { return this.baseAge + this.worldElapsed; }
  get livedSeconds() { return this.ageSeconds + this.extraLived; }
  get driftSeconds() { return this.extraLived; }
  get driftYears() { return this.extraLived / YEAR; }
  get ageYears() { return this.ageSeconds / YEAR; }
  get livedYears() { return this.livedSeconds / YEAR; }
  // Daylight 0..1 (for lighting / NPC behaviour)
  get daylight() { const h = this.hour; return Math.max(0, Math.min(1, Math.sin(((h - 6) / 12) * Math.PI) * 1.4)); }
  clockString() { const m = Math.floor(this.minuteOfDay); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  static formatDuration(sec) {
    const y = Math.floor(sec / YEAR); sec -= y * YEAR;
    const d = Math.floor(sec / DAY); sec -= d * DAY;
    const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60);
    if (y) return `${y}y ${d}d`; if (d) return `${d}d ${h}h`; if (h) return `${h}h ${m}m`; return `${m}m`;
  }
  serialize() { return { worldSeconds: this.worldSeconds, startWorld: this.startWorld, extraLived: this.extraLived, pauseCount: this.pauseCount, paused: this.paused }; }
  load(s) {
    const { paused, ...rest } = s || {}; Object.assign(this, rest); this.currentPauseReal = 0;
    // The look and the sound still follow (reason 'load'); listeners with gameplay consequences ignore that reason.
    // restoring: for a listener that isn't handed the event (story/index.js calls Mystery.onPause() with none).
    if (paused != null && !!paused !== this.paused) { this.restoring = true; try { this.setPaused(!!paused, 'load'); } finally { this.restoring = false; } }
  }
}
TimeSystem.YEAR = YEAR;
