import { hash } from '../town/util.js';

// Membership is a chance to read, not proof of having read a post.
export function canRead(ctx,n,hour){
  return !ctx.time.paused&&!ctx.time.hold&&!!n&&n.age>=18&&!n.departed&&!n.despawned&&!n.driving&&!n.carried&&!n.life?.dead&&
    !n.life?.collapsed&&!n.life?.hospital&&!n.life?.holiday?.away&&!n.talkingToPlayer&&
    ctx.phones?.has?.(n.id)!==false&&n.animMode!=='sleep'&&n.goalBlock?.kind!=='sleep'&&
    !n.plan?.some(p=>p.kind==='sleep'&&p.s<=hour&&hour<p.e);
}
export function readers(M){
  if(M.vclock)return [];
  const ctx=M.ctx,hour=M.now().hour;
  return (ctx.town?.chat?.members?.()||[]).map(m=>m.id==='player'?null:M.npc(m.id)).filter(n=>canRead(ctx,n,hour));
}

const topics={fire:'fire',fireOut:'fire',shortage:'shop',advert:'shop',closed:'service',
  weather:'weather',bus:'bus',shock:'trade'};
export function wireCommunity(M,O){
  O.on('town:chat',e=>{
    const m=e?.msg,key=m?.ref?.news;
    if(m?.from!=='council'||!m.id||!m.text||!Object.hasOwn(topics,key))return;
    const event='bulletin/'+m.id;
    for(const n of readers(M)){
      if(hash([event,n.id])%100>=(n.traits?.includes('chatty')?16:7))continue;
      O.record(n,{event,kind:'bulletin',topic:topics[key],version:key,text:m.text,
        mode:'heard',source:'council',channel:'chat',everyday:true,confidence:.58},
        {key:'bulletin',limit:2,interval:7200});
    }
  });
}
