import { isFree } from '../lives/ambitions-plan.js';
import { libraryTime } from '../library/visits.js';

// A free half-hour later on doesn't mean the shift is over yet. Give
// spontaneous plans a useful stretch without cutting into the next duty.
export function freeUntil(ctx,n,start,end,urgent=false,dialogue=false){
  if(!n.plan || n.despawned || n.life?.dead || n.life?.hospital || n.life?.collapsed ||
    n.life?.today?.caring || n.life?.today?.patient || n.life?.today?.sick ||
    n.override || n.talkingToPlayer&&!dialogue || n._promise || n._arrHold>ctx.time.worldSeconds ||
    n.onBus || n.driving || n.carried || ctx.justice?.isHeld?.(n.id) || ctx.commitments?.busy?.(n))return;
  for(const b of n.plan){
    if(b.e<=start || b.s>=end)continue;
    if(isFree(b) && b.kind!=='away' && b.kind!=='bus')continue;
    if(urgent && libraryTime({plan:[b]},start,end))continue;
    end=b.s;
    break;
  }
  if(end-start<.4 || ctx.town?.society?.reserved?.(n.id,start,end) ||
    ctx.town?.gatherings?.free?.(n.id,start,end)===false)return;
  return end;
}

// Loading a slot often reuses the very same NPC object.
export function pendingPlan(owner,n){
  const {time}=owner.ctx,day=time.day,start=time.worldSeconds,plan=n.plan,epoch=owner.planEpoch;
  return ()=>owner.planEpoch===epoch && time.day===day && time.worldSeconds>=start &&
    time.worldSeconds-start<1800 && n.plan===plan && !n.despawned;
}
