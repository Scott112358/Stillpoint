// Only decisions made in the open count. A plan to seek shelter is not
// evidence that a shop let us in or that we ever made it home.
const wet=w=>w==='rain'||w==='storm';
export function weatherHistory(ctx,n,shelter){
  const list=ctx.minds?.knowledge?.list?.(n.id)||[];
  const fresh=list.filter(a=>a.mode==='seen'&&!a.partial&&!a.conflict&&!a.doubted&&!a.private&&
    !a.corrected&&a.confidence>=.65&&ctx.time.worldSeconds-a.t<=86400)
    .sort((a,b)=>b.t-a.t);
  const last=fresh.find(a=>a.topic==='weather'&&['carry_on','umbrella','sheltered','lightning'].includes(a.version));
  const closed=shelter&&fresh.find(a=>a.place===shelter&&a.topic==='service'&&a.version==='shut'
    &&ctx.time.worldSeconds-a.t<3600);
  return {
    ...(last?{recent_weather_experience:experience[last.version]}:{}),
    ...(closed?{earlier_experience_here:'I found the door shut earlier. It might have reopened.'}:{})
  };
}

const experience={carry_on:'I carried on without cover last time.',
  umbrella:'I used my umbrella last time.',sheltered:'I got inside out of the rain.',
  lightning:'I saw lightning earlier.'};

export function rememberRain(ctx,n,decision,version,place){
  const k=ctx.minds?.knowledge;
  if(!k||ctx.time.paused||!wet(ctx.world?.weather))return;
  const text={carry_on:'Someone carried on in the rain without cover.',
    umbrella:'An umbrella went up in the rain.',sheltered:'Someone got inside out of the rain.'}[version];
  if(!text)return;
  const old=k.list(n.id,{topic:'weather'}).find(a=>a.version===version&&a.mode==='seen');
  if(old&&ctx.time.worldSeconds-old.t<7200)return;
  // Only the neutral description travels. The owner keeps the reaction.
  const event='rain/'+n.id+'/'+Math.floor(decision.at);
  k.record(n.id,{event,topic:'weather',kind:'event',version,mode:'seen',everyday:true,
    place,text,reaction:experience[version].replace(' last time','').replace(' earlier',''),
    valence:version==='carry_on'?-.2:.12});
}
