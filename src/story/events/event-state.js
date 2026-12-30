// Event saves keep facts and physical positions. Actors, interactions, callbacks
// and graphics are rebuilt by the owning scene after the town and fires load.
import { SIDE } from '../data/quests.js';
import { StoryEvent } from './kit.js';

const stateKeys = ('phase saidPaused wt taken vy vx mode foundSaid tt bagWith policeT noBagSaid line has loud returned gave '
  + 'peeked cheats score cur window done walked tie ct stood coin st fin bt kicks flying choice ft '
  + 'pausedOnce ready spoke replyIn coughT rescueDue').split(' ');
const point=p=>p && Number.isFinite(p.x)&&Number.isFinite(p.z)
  ? {x:p.x,z:p.z,...(Number.isFinite(p.y)?{y:p.y}:{})} : null;
const plain=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>typeof v==='string'||typeof v==='boolean'||Number.isFinite(v)));

export function saveEvent(ev) {
  const d=ev.data, q=ev.story.quests.get(ev.qid), flags={};
  for(const k of stateKeys)if(d[k]!=null)flags[k]=d[k];
  return {
    id:ev.id,at:plain(ev.at),age:ev._age,t:ev.t,simT:ev.simT,marker:point(q?.marker),flags:plain(flags),
    held:d.carryables?.indexOf(ev.carry.held)??-1,
    items:d.tempItems?.slice(),home:point(d.home),to:point(d.to),from:point(d.from),
    quiz:!!(d.running||d.resumeQuiz),lines:d.lines,fireId:d.fx?.id,
    actors:ev.actors.map(a=>({
      id:a.id,name:a.name,p:point(a.position),yaw:a.handle?.yaw??a.object3D?.rotation?.y,
      hidden:a.handle?!!a.handle.noInteract:a.object3D?.visible===false,
      saved:a.saved,laced:a.laced,lacedT:a.lacedT,fell:a.fell,
      walk:a.moving ? a.routeIntent : null, rescued:a.handle?.rescued,
      pockets:a.handle?.pocket ? structuredClone(a.handle.pocket) : undefined,
    })),
    props:ev.props.map(o=>({p:point(o.position),yaw:o.rotation?.y,visible:o.visible})),
  };
}

// Old saves can name an active event but have no remaining cast, prop positions,
// or timer. Keep an honest entry and never invent a rescue, crime or payout.
export function prepareQuests(events,rows) {
  for(const row of rows||[]) {
    const id=row.id?.startsWith('ev_')&&row.id.slice(3);
    const def=events.defs.get(id);
    if(!def||!SIDE[id])continue;
    const q=events.story.quests.define({id:row.id,kind:def.kind==='moment'?'moment':'side',...SIDE[id]});
    Object.assign(q,{desc:SIDE[id].desc,steps:SIDE[id].steps.map((text,i)=>({id:i,text,done:false}))});
  }
}

function interrupted(events,q) {
  const item={ev_pickpocket:'anwar_purse',ev_flight:'okafor_passports'}[q.id];
  if(item)events.ctx.player?.inventory?.remove?.(item);
  q.state='interrupted';q.marker=null;
  q.desc='This save has no scene to resume. No outcome was recorded.';
  events.story.quests.dirty=true;
}

function rebuild(ev,row) {
  const d=ev.data;
  ev.t=row.t||0;ev.simT=row.simT||0;ev._age=row.age||0;
  for(const key of stateKeys)if(row.flags?.[key]!=null)d[key]=row.flags[key];
  for(const key of ['home','to','from'])if(point(row[key]))d[key]=point(row[key]);
  if(row.lines)d.lines=row.lines;
  // A quiz resumes on the same unanswered question, never a pending modal.
  if(row.quiz){d.running=false;d.window=false;d.resumeQuiz=true;}
  if(row.items)d.tempItems=row.items.filter(id=>id==='anwar_purse'||id==='okafor_passports');
  if(ev.id==='bank' && d.phase==='desk' && row.actors.length>2)ev.def.restoreOfficers(ev);
  if(row.actors.length!==ev.actors.length||row.props.length!==ev.props.length)throw Error('Scene layout changed');
  ev.actors.forEach((actor,i)=>{
    const s=row.actors[i],p=point(s.p);
    if(!p||actor.name!==s.name||actor.id!==s.id)throw Error('Actor mismatch');
    actor.stop();actor.setPos(p.x,p.z,p.y);
    if(Number.isFinite(s.yaw))actor.setRot(s.yaw);
    actor.setVisible(!s.hidden);
    for(const key of ['saved','laced','lacedT','fell'])actor[key]=s[key];
    if(actor.fell)actor.pose('fallen');
    if(actor.saved){actor.pose('idle');actor.handle?.setGesture?.(null);}
    if(actor.handle){
      if(s.rescued)actor.handle.rescued=s.rescued;
      if(Array.isArray(s.pockets))actor.handle.pocket=s.pockets;
    }
    actor.restoring=false;
    if(point(s.walk))actor.walkTo(s.walk.x,s.walk.z,s.walk);
  });
  ev.props.forEach((o,i)=>{
    const s=row.props[i],p=point(s.p);
    if(p)o.position.set(p.x,p.y||0,p.z);
    if(Number.isFinite(s.yaw))o.rotation.y=s.yaw;
    o.visible=s.visible!==false;
  });
  ev.marker(row.marker);
  const cc=d.carryables?.[row.held];
  if(cc && !ev.carry.held && !ev.ctx.player?.carrying)ev.carry.pick(cc);
  ev.restoring=null;
}

export function resumeEvents(events) {
  const rows=events.pending;
  if(!rows)return;
  events.pending=null;
  const Q=events.story.quests;
  for(const row of rows) {
    const def=events.defs.get(row?.id), q=Q.get('ev_'+row?.id);
    if(!def||events.active.has(row.id)||!point(row.at)||events.active.size>=2)continue;
    if(q && q.state!=='active' && q.state!=='hidden')continue;
    if(row.id==='fire' && !events.ctx.life?.dispatch?.fx?.fires?.some(f=>f.id===row.fireId&&f.story==='fire'&&!f.out))continue;
    const ev=new StoryEvent(events.story,def,row.at,row);
    try {
      def.setup(ev,row.at);
      rebuild(ev,row);
      events.active.set(ev.id,ev);
    } catch(e) {
      ev.dispose();
      console.warn('[story] Scene could not resume',row.id,e.message);
    }
  }
  for(const q of Q.list)if(q.state==='active'&&q.id.startsWith('ev_')&&!events.active.has(q.id.slice(3)))interrupted(events,q);
  Q.dirty=true;Q._pushT=0;Q.update(0);
}
