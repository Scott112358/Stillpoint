import { hash } from '../town/util.js';

// Notes require actual exposure. A quoted line isn't corroboration of a claim.
export function observeDetails(M){
  const ctx=M.ctx;
  function notice(n,channel,place){
    if(!n?.life || n.life.dead || n.age<10 || ctx.time.paused)return;
    const day=M.now().day, ads=ctx.econ?.adverts?.(channel)?.filter(a=>
      a.from<=day && a.until>=day && a.text && (!place || a.placeId===place));
    if(!ads?.length)return;
    const a=ads[hash([day,n.id])%ads.length], source=channel==='paper'?'Gazette':'shop window';
    const key='advert:'+a.id;
    if(M.file(n.id)?.find(key))return;
    M.add(n.id,{kind:'advert',key,source,about:[a.placeId],
      text:'I noticed this in the '+source+' for '+M.first(a.placeId)+'. “'+a.text+'”'}, {quiet:true});
  }
  ctx.bus.on('npc:arrived',({npc:n,place})=>{
    if(!place || n?.role==='story')return;
    if(place==='newsagent'||place==='library')notice(n,'paper');
    notice(n,'window',place);
  });
  ctx.bus.on('time:hour',()=>{
    if(!ctx.econ?.adverts?.('paper')?.length)return;
    for(const n of ctx.npcs.list)if(n.life?.status?.indoor?.activity==='reading' && n.inside && n.at===n.home)
      notice(n,'paper');
  });
  ctx.bus.on('npc:chat',({a,b,lines})=>{
    if(!a||!b||!Array.isArray(lines))return;
    for(const [n,other] of [[a,b],[b,a]]){
      if(n.role==='story'||n.life?.dead)continue;
      const line=lines.find(l=>!l.account && l.who===other.name && l.text?.length>12 && M.links.tags(l).length);
      if(!line)continue;
      const place=n.at && n.at===other.at?n.at:null;
      const key='snippet:'+other.id+':'+M.links.tags(line)[0]+':'+M.now().day;
      if(!M.file(n.id)?.find(key))M.add(n.id,{kind:'snippet',key,source:other.name,heardFrom:[other.id],
        about:[other.id,place],text:other.first+' said “'+line.text.slice(0,125)+'”'}, {quiet:true});
    }
  });
}

// A remembered offer only influences a real errand while the product is available.
export function rememberedAd(E,n,cats,shop){
  const mind=E.ctx?.minds;
  if(!mind?.noticed)return 0;
  const day=E.clock.day;
  for(const ad of E.api?.adverts?.()||[]){
    if(ad.placeId!==shop.id || ad.from>day || ad.until<day || !ad.item ||
      !cats.includes(E.api?.goods?.[ad.item]?.cat) || !shop.items.get(ad.item)?.stock)continue;
    if(mind.noticed(n.id,'advert:'+ad.id))return .85;
  }
  return 0;
}
