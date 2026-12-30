import { villageName } from '../core/village-name.js';
// A save opts in when written. A lower limit (including Off) on this device wins.
// Reloading starts from the saved clock, never from the previous catch-up.
export const AWAY_LIMITS = [0, 6, 24];
export const awayLimit = hours => AWAY_LIMITS.includes(hours) ? hours : 0;

export function absence(save, hours, now) {
  const cap = Math.min(awayLimit(hours), awayLimit(save?.awayHours)) * 60;
  if (!cap || save.time?.paused !== false || !Number.isFinite(save.time.worldSeconds)) return null;
  const then = typeof save.savedAt === 'string' && /^\d{4}-\d\d-\d\dT/.test(save.savedAt) ? Date.parse(save.savedAt) : NaN;
  const elapsed = Math.floor((now - then) / 60000);
  if (!(then > 0 && Number.isFinite(elapsed) && elapsed >= 1)) return null;
  return { minutes: Math.min(cap, elapsed), capped: elapsed > cap };
}

const duration = m => [m >= 60 && Math.floor(m / 60) + 'h', m % 60 && m % 60 + 'm'].filter(Boolean).join(' ');

// Synchronous inside the load lock. No frames or autosaves can see an incomplete day.
// The wall-time budget is a second limit for large populations on slower devices.
export function catchUp(ctx, save, now = Date.now(), clock = () => performance.now()) {
  const plan = absence(save, ctx.settings.get('awayHours'), now);
  const t = ctx.time;
  if (!plan || t.paused || t.hold || t.worldSeconds !== save.time.worldSeconds ||
      !(t.timeScale > 0 && Number.isFinite(t.timeScale)) || ctx.catchingUp || !ctx.lives?.runSchedules) return null;

  const before = ctx.brain.fastForward;
  const items = [], plans = [], deadline = clock() + 1200;
  const started = t.worldSeconds;
  const off = ctx.bus.on('diary:changed', ({ what, item }) => {
    if (what === 'add' && item?.text) items.push(item);
  });
  const offPlans = ctx.bus.on('agency:record', e => {
    if (e?.text && (e.type === 'group' || e.type === 'done' || (e.type === 'joint' && ['bought','ready','sale','closed'].includes(e.kind)))) {
      const text = e.name && !e.text.includes(e.name) ? e.name + ' · ' + e.text : e.text;
      const keyEvent = e.type === 'group' || e.type === 'joint' || ['launch','found', 'join', 'hire', 'apply', 'convene', 'book'].includes(e.kind);
      plans.push({ text, w: keyEvent ? 2 : 0 });
    }
  });
  let minutes = 0;
  ctx.catchingUp = true;
  ctx.brain.fastForward = true; // BrainService refuses chat and typed decisions before queueing.
  ctx.ui.pushModal('catchUp', true); // block player approaches without stopping the village clock
  try {
    ctx.lives.runSchedules(advance => {
      while (minutes < plan.minutes && !t.hold && !t.paused) {
        const step = Math.min(10, plan.minutes - minutes);
        t.update(step * 60 / t.timeScale);
        if (minutes % 60 === 0) ctx.npcs.resync();
        advance(t.worldDt);
        ctx.generations.update();
        ctx.econ.update();
        ctx.town.update(t.simDt);
        ctx.minds.update(t.simDt);
        ctx.phones.update(t.simDt);
        minutes += step;
        if (clock() >= deadline) break;
      }
      ctx.npcs.resync();
      if(minutes)ctx.ecology?.catchUp?.();
    });
  } finally {
    off(); offPlans();
    ctx.brain.fastForward = before;
    ctx.catchingUp = false;
    ctx.ui.popModal('catchUp');
    t.simDt = t.worldDt = 0;
    ctx.wellbeing?.resumeAfterAbsence?.();
    ctx.pursuits?.resumeAfterAbsence?.();
  }
  const reason = minutes < plan.minutes
    ? (t.hold || t.paused ? 'Time stopped.' : 'Stopped early to keep loading quick.')
    : plan.capped ? 'Reached your catch-up limit.' : '';
  const summary = `${villageName()} moved on by ${duration(minutes)}. Day ${t.day}, ${t.clockString()}.`;
  const top = rows => [...new Set(rows.sort((a, b) => b.w - a.w).map(i => i.text))];
  // Give village changes the front page. A quiet day can still feature a
  // personal moment, without crowding out a family event or business closure.
  const news = [...new Set([...top(plans.filter(e => e.w)).slice(0, 2),
    ...top(items), ...top(plans.filter(e => !e.w)).slice(0, 1)])].slice(0, 4);
  return { started, minutes, reason, summary, news };
}
