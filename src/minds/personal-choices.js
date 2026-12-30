// Only a direct, still credible experience matters here. Do not roll a
// best friend's knowledge or a later retelling into the resident's own.
function own(ctx,n,test,days=5){
  const recent=ctx.minds?.knowledge?.list(n.id)||[];
  return recent.filter(m=>m.private&&m.mode==='seen'&&!m.partial&&!m.corrected&&!m.doubted&&
    !m.conflict&&m.confidence>=.7&&ctx.time.worldSeconds>=m.t&&ctx.time.worldSeconds-m.t<days*86400&&test(m))
    .sort((a,b)=>b.t-a.t)[0];
}

export function meetingMinutes(ctx,n){
  const m=own(ctx,n,a=>a.topic==='meeting'&&a.about.includes('player')&&['met','stoodup'].includes(a.version));
  if(!m)return 0;
  return m.version==='met'?4:n.traits?.includes('kind')?-4:-10;
}

export function company(ctx,n,peer){
  const m=own(ctx,n,a=>['friendship','family','culture','exchange'].includes(a.kind)&&
    a.about.includes(peer.id)&&['welcome','reciprocate','space'].includes(a.intent));
  return m?.intent==='space'?-15:m?.intent==='reciprocate'?16:m?10:0;
}

export function invitation(ctx,n,place,inviter){
  // Several introductions can happen in the same minute. Enjoying one
  // guest's company says nothing about the person inviting me today.
  const m=own(ctx,n,a=>a.topic==='outing'&&a.place===place&&
    (a.intent==='reconsider'||a.about.includes(inviter.id)),7);
  if(m?.intent==='reconsider')return {shift:-.13,impression:'I would double-check the arrangements this time.'};
  if(m?.intent==='space')return {shift:-.16,impression:'I would prefer a smaller group this time.'};
  if(m?.intent==='welcome')return {shift:.13,impression:'I enjoyed the company there last time.'};
}
