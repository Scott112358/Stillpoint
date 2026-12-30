// A visible wait must advance movements as well as the clock. Retain the
// normal game-seconds-per-simulation-second ratio for journeys and arrivals.
export function beginRun(ctx,kind,target,seconds) {
  const t=ctx.time;
  if(t.travelRun||t.paused||!(target>t.worldSeconds))return;
  const rate=(target-t.worldSeconds)/seconds/t.timeScale;
  const run={kind,target,start:t.worldSeconds,rate:Math.min(kind==='wait'?50:100,Math.max(1,rate)),
    wasFast:ctx.brain?.fastForward};
  t.travelRun=run;
  if(ctx.brain)ctx.brain.fastForward=true;
  return run;
}
export function endRun(ctx,run){
  if(!run||ctx.time.travelRun!==run)return;
  delete ctx.time.travelRun;
  if(ctx.brain)ctx.brain.fastForward=!!run.wasFast;
}
export function tickClock(ctx,dt){
  const t=ctx.time,run=t.travelRun;
  if(!run||t.paused)return t.update(dt*(t.paused?1:ctx.observer?.rate||1));
  const left=run.interrupted?0:Math.max(0,run.target-t.worldSeconds);
  t.update(Math.min(dt*run.rate,left/t.timeScale));
}
