// The engine takes people from the shift. A borrowed engine has its own
// crew. Keep the residents on the original vehicle through a second call.
export function fireWatch(ctx) {
  return (ctx.npcs?.list || []).filter(n => /^firefighter(Night)?$/.test(n.jobKey) &&
    n.at === 'firestation' && n.inside && !n.hidden && !n.override && !n.despawned &&
    n.goalBlock?.kind === 'work' && n.goalBlock.place === 'firestation' &&
    !n.life?.dead && !n.life?.hospital && !n.life?.collapsed && !n.life?.today?.off &&
    !n.carried && !n.onBus && !n.talkingToPlayer);
}

export function boardWatch(ctx, job, limit) {
  if (job.mutual || job.fireCrew) return;
  job.fireCrew = [];
  const watch = fireWatch(ctx).sort((a,b) => Number(a.spot?.kind === 'seat') - Number(b.spot?.kind === 'seat'));
  for (const n of watch.slice(0, limit)) {
    n.setOverride?.({ type:'hide', fireEngine:job.v.id });
    if (n.override?.fireEngine !== job.v.id) continue;
    n.inside = false;
    n.at = null;
    n.floorY = null;
    job.fireCrew.push(n.id);
  }
  followEngine(ctx, job);
}

export function followEngine(ctx, job) {
  const v = job.v || job.roam;
  if (!v || !job.fireCrew) return;
  for (const id of job.fireCrew) {
    const n = ctx.npcs.get(id);
    if (!n || n.override?.fireEngine !== v.id) continue;
    n.position.x = v.x;
    n.position.z = v.z;
  }
}

export function standDown(ctx, job) {
  const v = job.v || job.roam;
  if (!v || !job.fireCrew) return;
  for (const id of job.fireCrew) {
    const n = ctx.npcs.get(id);
    if (!n || n.override?.fireEngine !== v.id) continue;
    const door = ctx.world.doorOf('firestation');
    n.position.x = door.x;
    n.position.z = door.z;
    n.hidden = false;
    n.setOverride(null);
    if (job.resolved) n.remember?.('We turned out to ' + job.reason + '. ' +
      (job.fire?.out ? 'The fire is out.' : 'We made the scene safe.'), {kind:'work', key:'turnout:' + job.id});
  }
}
