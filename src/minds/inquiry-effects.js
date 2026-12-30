// Follow a specific resident's evidence back to their own memory. A saved
// conclusion on its own cannot outlive a correction or a forgotten source.
export function inquiries(ctx,id){
  const r=ctx?.town?.agency?.of?.(id);
  if(!r)return [];
  return [r.inquiry,...(r.inquiries||[])].filter((j,i,all)=>j&&
    all.findIndex(b=>b?.event===j.event&&b.started===j.started)===i);
}
export function finding(ctx,n,job,v=job?.result){
  if(!v?.event||!['observed','confirmed','conflict'].includes(v.state))return;
  return ctx.minds?.knowledge?.list(n.id,{event:v.event})?.find(a=>
    !a.private&&!a.corrected&&!a.doubted&&!a.partial&&a.source===v.source&&
    (v.version?a.version===v.version:a.text===v.text));
}
const owns=(ctx,n,kind)=>ctx.econ?.ventures?.localFirms?.().some(f=>f.owner===n.id&&f.kind===kind);
const direct=a=>a&&a.mode==='seen'&&a.source==='self'&&!a.conflict&&!a.uncertain&&a.confidence>=.75;
const recent=(ctx,a,hours)=>ctx.time.worldSeconds>=a.t&&ctx.time.worldSeconds-a.t<3600*hours;
export function inspected(ctx,n){
  const notes=[];
  if(!ctx||ctx.time?.paused||ctx.time?.hold||n.age<18||n.life?.dead||n.departed||n.despawned)return notes;
  for(const j of inquiries(ctx,n.id))for(const v of [j.result,j.initial]){
    if(v?.kind!=='inspection')continue;
    const a=finding(ctx,n,j,v);
    if(!direct(a)||!a.place||a.kind!=='inspection'||!recent(ctx,a,12))continue;
    if(notes.some(b=>b.place===a.place))continue;
    notes.push(a);
  }
  return notes;
}

// Only compare an item the shop carries and the shopper needs. The real
// stock and opening checks still decide which shops are viable.
export function shelfBias(n,a,shop,wanted){
  if(!a?.item||!wanted(a.item))return 0;
  const item=shop.items.get(a.item);
  if(!item)return 0;
  const careful=n.traits?.some(t=>t==='frugal'||t==='careful');
  if(a.version==='soldout')return item.stock>0?0:careful?-1.1:-.6;
  if(a.version!=='available'||item.stock<1||item.price!==a.price)return 0;
  if(a.previousPrice>0&&a.price!==a.previousPrice){
    const change=(a.previousPrice-a.price)/a.previousPrice;
    return Math.max(-1.2,Math.min(1.2,change*(careful?5:2.2)));
  }
  return .35;
}

export function backerInterest(ctx,n,id){
  const a=inspected(ctx,n).find(a=>a.place===id);
  if(!a||n.jobKey!=='banker'&&!owns(ctx,n,'investor'))return;
  // This is familiarity with the premises, never a claim about its books.
  if(a.version==='available'||a.version==='open')return {weight:.65,note:a};
}
export function changedPlan(ctx,n,link,text){
  if(!link||ctx.time.paused||ctx.time.hold)return;
  const agency=ctx.town?.agency;
  if(agency?.of(n.id)?.log?.some(l=>l.kind==='inquiryEffect'&&l.link===link&&l.text===text))return;
  agency?.record?.(n.id,text,{kind:'inquiryEffect',link,type:'step'});
}

// During an existing conversation a resident might prefer the answer they
// checked themselves. No new gossip or message is sent just by finding out.
export function followUp(ctx,n,other){
  const jobs=inquiries(ctx,n.id);
  if(!jobs.length)return;
  const reporter=['journalist','reporter','newsagent'].includes(n.jobKey)||owns(ctx,n,'paper');
  for(const j of jobs){
    const a=finding(ctx,n,j.result?.source==='self'?j:null);
    if(!direct(a)||a.kind==='crime'||a.about?.some(id=>id!==a.place)||!recent(ctx,a,a.kind==='inspection'?2:12))continue;
    if(reporter||j.trigger===other.id||ctx.minds.knowledge.told(n.id,other.id,j.event)
      .some(x=>!x.withheld&&!x.lie))return a;
  }
}
