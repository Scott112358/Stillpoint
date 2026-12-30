// A fresh unsuccessful wait can put someone off that platform for a
// few hours. Seeing the tram pass is weaker than their own next ride.
export function tramPreference(ctx,n,stop){
  const recent=(ctx.minds?.knowledge?.list(n.id,{topic:'tram'})||[])
    .filter(a=>a.place===stop.id&&a.mode==='seen'&&a.source==='self'&&!a.partial&&
      !a.corrected&&!a.doubted&&!a.conflict&&a.confidence>=.65&&ctx.time.worldSeconds>=a.t)
    .sort((a,b)=>b.t-a.t);
  const a=recent.find(a=>a.version!=='arrived')||recent[0];
  if(!a)return;
  const age=(ctx.time.worldSeconds-a.t)/3600;
  if(age>=12)return;
  const reluctant=n.traits?.some(t=>['anxious','careful','impatient'].includes(t));
  const weight=reluctant?.78:n.age>65||n.needs?.energy<.3?.25:.5;
  return {chance:a.version==='waited'?weight*a.confidence*(1-age/12):0,
    state:{experience:a.text,reaction:a.reaction,hours_ago:Math.floor(age),confidence:a.confidence}};
}
