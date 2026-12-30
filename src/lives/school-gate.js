// The bell changes the pupil's activity. Only an actual handover ends the wait.
const staff=n=>n?.jobKey==='teacher'||n?.jobKey==='headteacher';
const inSchool=(S,n)=>S.ff ? S.blockNow(n)?.place==='school' : n.at==='school'&&n.inside;
const available=(S,n)=>{
  const L=n?.life,t=L?.today;
  return !!t && S.byId.get(n.id)===n && !n.despawned && !n.departed && !n.carried && !n.override && !n._hzHold &&
    !L.hospital && !L.collapsed && !L.dead && n.busVehicle==null && !L.holiday?.away && !t.sick && !t.patient &&
    !t.holiday && !t.youngCare && !L.foodDrop && !S.ctx?.justice?.isHeld?.(n.id) &&
    S.blockNow(n)?.kind!=='away';
};
function canCollect(care,n,k) {
  const S=care.S;
  if(!available(S,n) || n.age<11 || S.blockNow(n)?.escort)return false;
  if(n.life.collecting && n.life.collecting.child!==k.id)return false;
  if(n.life.today.caring && n.life.today.caring!==k.id)return false;
  for(const [id,who] of care.pickups)if(who===n.id && S.byId.get(id)?.home!==k.home)return false;
  return true;
}

// An adult already on duty comes to the playground and can stay for a
// little while past closing. This is not another paid teaching shift.
function supervise(care,k,h) {
  const S=care.S;
  if(h<15.25 || S.ff || !S.list)return;
  const can=n=>staff(n) && available(S,n) && inSchool(S,n) && !n.life.today.caring &&
    !n.life.collecting && !n.life.today.pickup?.length && !S.blockNow(n)?.escort;
  const n=S.list.find(n=>can(n) && S.blockNow(n)?.act==='gate duty') ||
    S.list.find(n=>can(n) && S.blockNow(n)?.kind==='work');
  if(!n)return;
  const b=S.blockNow(n), extra={act:'gate duty',tag:'supervise'};
  if(b.act!=='gate duty' && b.e-h>=.05)S.replan(n,h,b.e,'work','school',extra);
  if(b.e<=h+.12 && b.e<23.8 && !n.plan.some(x=>x.s===b.e && x.act==='gate duty'))
    S.replan(n,b.e,b.e+.5,'errand','school',extra);
  k.life.today.supervisor=n.id;
  return n;
}

function backup(care,k,h) {
  const S=care.S, adults=[...(S.homes?.get(k.home)||[]),
    ...[...k.kin?.parents||[],...k.kin?.grandparents||[]].map(id=>S.byId.get(id))];
  const family=adults.filter(n=>n?.age>=18 && canCollect(care,n,k) && S.blockNow(n)?.kind!=='sleep');
  // Another adult in the household, then a relative, before interrupting
  // a parent at work. Never take the only supervisor away from other families.
  const free=family.find(n=>S.blockNow(n)?.kind!=='work') ||
    family.find(n=>k.kin?.parents?.includes(n.id));
  if(free || h<17)return free;
  const remaining=[...care.pickups.keys()].some(id=>{
    const child=S.byId.get(id);
    return child && child.home!==k.home && S.blockNow(child)?.act==='waiting';
  });
  return S.list?.find(n=>staff(n) && canCollect(care,n,k) &&
    (!remaining || n.id!==k.life.today.supervisor) && !n.life.today.pickup?.length &&
    (inSchool(S,n) || ['home','leisure','stroll'].includes(S.blockNow(n)?.kind)));
}

function replace(care,k,c,old,h) {
  const S=care.S,t=k.life.today;
  if(old?.life.today.pickup)old.life.today.pickup=old.life.today.pickup.filter(p=>p.child!==k.id);
  const trips=c.life.today.pickup ||= [];
  if(!trips.some(p=>p.child===k.id))trips.push({s:h,child:k.id});
  care.pickups.set(k.id,c.id);
  t.collected=c.id;
  S.log('pickup',c.name+' is going to collect '+k.first+(old?' instead of '+old.name:' from school'),
    {child:k.id,npc:c.id});
}

export function watchGate(care,k) {
  const S=care.S,t=k.life.today,h=S.hour();
  if(t.pickedUp || !care.pickups.has(k.id) || k.life.hospital || k.life.dead || k.life.collapsed ||
      k.override || k.carried || S.ctx?.npcs?.fireClosed?.('school'))return;
  const duty=supervise(care,k,h);
  const wait=S.blockNow(k);
  if(h>=17.45 && wait?.e<23.9) {
    S.replan(k,h,24,'school','school',{act:'waiting',tag:'playground'});
    S.log('pickup',k.first+' is still waiting at school to be collected',{child:k.id});
  }
  let c=S.byId.get(t.collected);
  if(!canCollect(care,c,k)) {
    const next=backup(care,k,h);
    if(!next)return;
    replace(care,k,next,c,h);c=next;
  }
  if(h>=16 && !t.latePickup && duty && duty!==c) {
    t.latePickup=true;
    S.text?.(duty,c,k.first+' is still at school with me. Are you on your way?',{kind:'pickup',child:k.id});
    S.log('pickup',duty.name+' texted '+c.first+' about collecting '+k.first,{child:k.id,npc:c.id});
  }
  const b=S.blockNow(c);
  const atGate=S.ff ? b?.place==='school' && b?.act==='collect' :
    !c.goalBlock || c.goalBlock?.act==='collect' && c.spot?.tag==='playground';
  if(atGate && care.collected(c,k.id))return;
  if(h<15.25 || h>=23.9 || b?.act==='collect' && b.e>h+.25)return;
  // Keep the same journey running if congestion has eaten up its original
  // slot. The walker mustn't turn round for dinner halfway to the gate.
  S.replan(c,h,Math.min(24,h+2),'errand','school',{act:'collect',child:k.id,tag:'playground'});
}
