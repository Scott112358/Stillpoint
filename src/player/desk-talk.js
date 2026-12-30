import {clearLine} from '../npc/staffspot.js';

// Counters are low enough to talk across. Tall partitions and shelving
// can separate two people even when they're in the same building.
export function visible(world,p,q,d=Math.hypot(q.x-p.x,q.z-p.z),target=null){
  if(!world.nearColliders)return clearLine(world,p,q);
  for(const c of world.nearColliders(p.x,p.z,d)){
    if(c.walkable||c.h<1.25||c.furn===target)continue;
    let lo=0,hi=1;
    for(const axis of ['x','z']){
      const delta=q[axis]-p[axis],key=axis.toUpperCase();
      const a=c['min'+key]-p[axis],b=c['max'+key]-p[axis];
      if(!delta){if(a>0||b<0)hi=-1;continue;}
      lo=Math.max(lo,Math.min(a/delta,b/delta));
      hi=Math.min(hi,Math.max(a/delta,b/delta));
    }
    if(lo<=hi)return false;
  }
  return true;
}

function speaker(ctx){
  const {player,world}=ctx,p=player.position,f=player.forward;
  const room=world.isIndoors(p.x,p.z,p.y);
  if(!room||!f||ctx.time.paused||player.carrying||player.sitting)return;
  let best;
  for(const n of ctx.npcs?.list||[]){
    if(n.at!==room||!n.inside||!n.settled||n.goalBlock?.kind!=='work'||n.override||n._hzHold||
        n.life?.dead||n.life?.collapsed||n.life?.hospital||n.despawned||n.carried||n.hidden)continue;
    const q=n.position,item=ctx.interact.items.get('npc:'+n.id);
    if(!q||!item||Math.abs(p.y-q.y)>1.2||world.isIndoors(q.x,q.z,q.y)!==room)continue;
    const x=q.x-p.x,z=q.z-p.z,d=Math.hypot(x,z);
    if(d>Math.min(item.radius,2.4)||d>.3&&x*f.x+z*f.z<.5*d||best&&d>=best.d||!visible(world,p,q,d))continue;
    const options=item.actions(ctx),action=options.find(a=>a.talk);
    if(action)best={n,action,d,gift:options.find(a=>a.key==='G')};
  }
  return best;
}

export function addDeskTalk(ctx,target,actions){
  if(!/^(public_|rail_|police_enquiries_|hall_calendar_|library_desk$|econ_bank$|shop_)/.test(target.id)||
      actions.some(a=>a.key==='F'||a.talk))return;
  const person=speaker(ctx);
  if(!person)return;
  actions.push({key:'F',label:'Talk to '+person.n.first,deskSpeaker:person.n,run:()=>{
    const current=speaker(ctx);
    if(current?.n===person.n)return current.action.run(ctx);
  }});
  if(target.id.startsWith('shop_')&&person.gift&&!actions.some(a=>a.key==='G')){
    actions.push({key:'G',label:person.gift.label,deskSpeaker:person.n,run:()=>{
      const current=speaker(ctx);
      if(current?.n===person.n)return current.gift?.run(ctx);
    }});
  }
}
