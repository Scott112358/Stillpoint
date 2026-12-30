// Read only this person's recent, first-hand experience. The normal offer
// still checks availability, the site's actual needs and ability to pay.
function recent(ctx,n,topic,test,days){
  const now=ctx.time?.worldSeconds;
  return ctx.minds?.knowledge?.list?.(n.id,{topic}).filter(a=>a.mode==='seen'&&!a.partial&&
    !a.corrected&&!a.conflict&&!a.doubted&&a.confidence>=.7&&now>=a.t&&now-a.t<days*86400&&test(a))
    .sort((a,b)=>b.t-a.t)[0];
}

export function roundPreference(ctx,n){
  const m=recent(ctx,n,'deliveries',a=>a.private||['broken','fixed'].includes(a.version),2);
  if(!m)return 0;
  if(m.version==='broken')return n.traits?.some(t=>['anxious','careful','cautious'].includes(t))?-2:-.8;
  return m.valence<0?-1:.6;
}

export function fieldPreference(ctx,n,site,job){
  if(!job.includes('sow')&&job!=='replant')return 0;
  const tree=job==='replant';
  const a=recent(ctx,n,tree?'forestry':'farming',a=>a.place===site,2);
  return a?.version===(tree?'fell':'lost')?a.valence<0?2.5:1:0;
}

export function pathMemory(ctx,n,site){
  return recent(ctx,n,'woodland',a=>a.version==='walk'&&a.place===site,14)?.reaction;
}
