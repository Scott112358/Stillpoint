// Direct consequences already on this person's bill or payslip can make
// hearing the debate worthwhile. Attend.gather still enforces availability.
export function interestInDebate(U,id,field){
  const n=U.npc(id),now=U.ctx.time?.worldSeconds;
  if(!(n?.age>=18)||!Number.isFinite(now))return 0;
  const history=U.ctx.minds?.knowledge?.list(id,{topic:'policy'})||[];
  for(const a of history){
    if(!a.private||a.source!=='self'||a.mode!=='seen'||a.corrected||a.conflict||a.partial||
      a.confidence<.65||now<a.t||now-a.t>=14*86400)continue;
    const issue=a.version==='affordable'?'rent':a.version.split(':')[0];
    if(field.some(k=>k.platform?.some(pid=>pid.split(':')[0]===issue)))return .32;
  }
  return 0;
}

export function hearHustings(U,c){
  const H=c.hustings,ctx=U.ctx;
  H.heard={};
  if(ctx.time.paused||ctx.time.hold||H.day!==U.day()||U.hour()<H.h||U.hour()>H.h+1.5)return;
  const hall=id=>{
    const n=U.npc(id);
    return n?.position&&n.at==='townhall'&&n.inside&&!n.hidden&&!n.extHidden&&!n.life?.collapsed&&n;
  };
  for(const id of H.ids||[]){
    const n=hall(id);
    if(!n)continue;
    const heard=[];
    for(const k of c.candidates){
      const speaker=hall(k.npcId);
      if(speaker&&ctx.awareness?.sense(n,speaker,{sight:0,hearing:15})==='heard')heard.push(k.npcId);
    }
    if(!heard.length)continue;
    H.heard[id]=heard;
    ctx.bus.emit('town:attended',{id,version:'hustings',place:'townhall'});
  }
}
