// Arrangements: how long it takes to get somewhere, and when "now" really means.
//  • etaOf(ctx, npc, place) → { dist (m), walk (game s on foot), travel (game s budgeted), ready, lead, mins }
//    The walk comes from phones/plans.estimate() when it exists (the same path length and walking speed that
//    plans.lead() uses to decide when they set off), else a straight line × 1.35. Travel is what really happens:
//    plans.lead() budgets min(walk × 1.1, 45 game min), and a walker off screen is caught up to that.
//  • arrivalFor(ctx, npc, req) → { at, pushed, eta }: the earliest they could be there (now + getting ready +
//    travel, rounded up to five minutes) or the time asked for if that's later
//  • lateLimit(npc, rel) → the hour after which arriving somewhere is "too late" for them (23, later for night owls)
const DAY = 86400;
const has = (n, ...t) => t.some((x) => n.traits?.includes(x));
const up5 = (s) => Math.ceil(s / 300) * 300;

export function etaOf(ctx, npc, place) {
  const ts = ctx.time?.timeScale || 20, ws = npc.walkSpeed || 1.2, p = npc.position;
  let dist = null, walk = null;
  try { const e = ctx.phones?.plans?.estimate?.(npc, place); if (e) { dist = e.dist; walk = e.game; } } catch {}
  if (walk == null) { dist = Math.hypot(p.x - place.x, p.z - place.z) * 1.35; walk = (dist / ws) * ts; }
  const travel = Math.min(walk * 1.1, 2700);
  const atHome = npc.at && npc.at === npc.home;
  const ready = npc.talkingToPlayer ? 60 : atHome ? 600 : npc.inside ? 420 : 240; // coat on, keys, out the door
  return { dist: Math.round(dist), walk, travel, ready, lead: travel + ready, mins: Math.max(1, Math.round(travel / 60)) };
}
export function arrivalFor(ctx, npc, req) {
  const now = ctx.time.worldSeconds, eta = etaOf(ctx, npc, req.place);
  const soonest = up5(now + eta.lead), asked = req.at ?? now;
  return asked + 120 < soonest ? { at: soonest, pushed: true, eta } : { at: asked, pushed: false, eta };
}
// the latest hour they'd still turn up somewhere (24.75 = quarter to one); before 06:30 is always too early
export function lateLimit(npc, rel) {
  const sl = npc.plan?.find((b) => b.kind === 'sleep' && b.s >= 18); const owl = has(npc, 'restless') || (sl && (sl.s >= 24 || sl.s < 3));
  return owl && rel > 40 ? 24.75 : has(npc, 'chatty', 'romantic', 'funny') && rel > 55 ? 23.75 : 23;
}
export function tooLate(npc, rel, at) {
  const h = (at % DAY) / 3600, lim = lateLimit(npc, rel);
  return h >= Math.min(lim, 24) || (h < 6.5 && h + 24 >= lim);
}
// "a 40-minute walk", "a 10-minute walk", "just round the corner"
export const walkWords = (eta) => (eta.mins < 6 ? 'just round the corner' : eta.mins >= 44 ? 'a good 45-minute walk' : `a ${Math.round(eta.mins / 5) * 5 || eta.mins}-minute walk`);
