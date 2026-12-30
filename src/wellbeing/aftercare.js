import { hospitalWings } from '../core/hospital-plan.js';

// A single follow-up at the exercise mats. The referral belongs to this injury only.
export function makeAftercare(ctx, get, service, notify) {
  const p = ctx.player, now = () => ctx.time.worldSeconds;
  const room = hospitalWings.find(r => r.id === 'physio');
  const x = room.x, z = room.z - 6;
  const route = 'Optional physio · East wing, by the blue mats. Return within two days if still injured.';
  function referral() {
    const r = get(p);
    return !r.dead && !r.case && r.injury > .02 && r.referral?.expires > now() ? r.referral : null;
  }
  function offer(r, c) {
    if (c.treated == null || r.injury <= .02 || !['Injury treatment', 'Surgical review'].includes(c.assessment)) return false;
    r.referral = { issued: now(), expires: now() + 48 * 3600, reason: c.reason };
    return true;
  }
  const present = () => Math.hypot(p.position.x - x, p.position.z - z) <= 2.3 &&
    ctx.world?.isIndoors?.(p.position.x,p.position.z,p.position.y) === 'physio';
  async function exercise() {
    const ticket = referral();
    if (!ticket) return notify('Physiotherapy · A follow-up is offered after injury treatment if you’re still hurt.');
    if (!present() || ctx.time.paused || p.resting || service()?.open === false)
      return notify('Return to the mats when St Agnes is open and time is running.');
    const answer = await ctx.ui.showChoice({
      title: 'Physiotherapy · Follow-up',
      text: 'Your discharge slip covers one session here. This helps recovery while you heal.',
      options: [{ label: 'Start the session · 20 min', value: 'start' }, { label: 'Come back later', value: null }],
      cancelable: true,
    });
    const valid = () => ticket === referral() && present() && !p.resting && !ctx.time.paused && service()?.open !== false;
    if (answer !== 'start' || !valid()) return;
    const start = now();
    await p.rest(1 / 3, { message: false });
    if (!valid() || now() - start < 1199) return;
    const r = get(p);
    delete r.referral;
    r.injury *= .8;
    notify('Session complete. Your injury has eased a little.');
  }
  ctx.interact?.register?.({
    id: 'wellbeing:physio', kind: 'place', radius: 2.3, priority: 4,
    getPosition: o => o.set(x, .3, z),
    actions: () => present() ? [{ key: 'E', label: referral() ? 'Attend physio' : 'Ask about physio', run: exercise }] : [],
  });
  return { offer, referral, route };
}
