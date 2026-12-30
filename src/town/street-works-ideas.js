import { hash } from './util.js';
import { matches } from './district-profile.js';
import { streetLabels } from './street-catalogue.js';

// Each purchase is a finished piece of work. No subscriptions or cash pot.
export const crafts={
  mural:   ['arts',    'prime the wall',6,'paint the design',9,'painting'],
  garden:  ['gardens', 'fill the beds',7,'plant seedlings',4,'gardening'],
  books:   ['books',   'fit shelves',6,'weatherproof the cabinet',5,'reading'],
  lanterns:['arts',    'hang brackets',5,'wire the lights',9,'knitting'],
  gallery: ['arts',    'mount panels',8,'frame local pictures',6,'sketching'],
  memorial:['books',   'cut the stone',10,'engrave the dedication',7],
  habitat: ['coast',   'plant a hedge',5,'fit nest boxes',5,'birds'],
  market:  ['gardens', 'make trestles',6,'fit a canopy',8,'baking'],
  rain:    ['gardens', 'dig a swale',8,'plant rushes',5,'gardening'],
  stage:   ['arts',    'lay a platform',12,'fit the railings',9,'music'],
};
export const label=kind=>streetLabels[kind]||kind;
export const theme=kind=>crafts[kind]?.[0]||'arts';
export const loud=kind=>['market','stage','lanterns'].includes(kind);
export const cost=k=>crafts[k][2]+crafts[k][4];
export const roll=(S,...parts)=>hash([S.T.society?.state?.variant,...parts])%100;
export const family=(n,id)=>!!id && ['parents','siblings','children','grandparents','grandchildren']
  .some(k=>n.kin?.[k]?.includes(id));
export function dedication(S,n) {
  return S.U.ctx.generations?.s?.memorial?.find(m=>family(n,m.id)||m.heir===n.id)?.name;
}
export function attachment(n,item){
  if(!item)return false;
  return [item.by,item.keeper,...(item.partners||[]).map(p=>p.id)].some(id=>id===n.id||family(n,id));
}

// Local decisions use the same constraints and prices as the model. Affection
// for a maker can survive a move or death, but taste is individual.
export function interest(S,d,n,k,item){
  const U=S.U, key=theme(k), hobbies=n.life?.hobbies||[];
  let score=roll(S,n.id,k,item?.id||'taste')*.48-24;
  if(matches(n,key))score+=22;
  if(hobbies.includes(crafts[k]?.[5]))score+=19;
  if(d.leader===key)score+=6;
  if(loud(k))score+=(U.social(n)-.5)*48-(d.quiet>.7?8:0);
  if(k==='rain' && U.wet())score+=23;
  if(k==='memorial')score+=item||dedication(S,n)?12:-60;
  if(k==='lanterns'&&d.incidents)score+=10;
  if(k==='stage'&&hobbies.includes('choir'))score+=18;
  if(k==='graffiti'){
    score+=item?.painted?12:-16;
    if(U.has(n,['careful','proud']))score-=18;
  }
  if(item && U.has(n,'nostalgic'))score+=12;
  if(attachment(n,item))score+=28;
  return score;
}

export function bids(S,d,n,day){
  const built=S.all(d);
  return Object.keys(crafts).filter(k=>S.canPlace(n.home,k)&&(k!=='memorial'||dedication(S,n)))
    .map(k=>{
      const repeat=built.filter(i=>i.kind===k).length;
      const merit=interest(S,d,n,k)+roll(S,n.id,day,k)*.4-24*repeat;
      return {k,merit:merit-(S.U.has(n,'frugal')?cost(k):0)};
    }).sort((a,b)=>b.merit-a.merit);
}

export function opinion(S,d,n,p,item){
  const U=S.U,s=interest(S,d,n,p.kind,item);
  const goodwill=Math.max(-18,Math.min(12,U.aff(n.id,p.host)*.4));
  if(p.action==='remove')return 4-s+goodwill;
  if(p.action==='protect')return s+goodwill;
  if(p.action==='move'){
    const crowded=S.items(p.home).some(i=>i!==item&&i.group==='public');
    const disruption=n.home===p.home&&attachment(n,item)?22:0;
    return s+goodwill+(crowded?15:0)+(n.id===p.site.id?14:0)-disruption;
  }
  const thrifty=U.has(n,['frugal','careful'])||U.balance(n.id)<60;
  const price=thrifty?(p.action==='build'?cost(p.kind):6):0;
  return s+goodwill+12+12*(d.solidarity||0)-price-8*(d.pressure||0);
}

export function review(S,d,n,item){
  const graffiti=item.kind==='graffiti',newMark=graffiti&&!item.protected;
  const care=interest(S,d,n,item.kind,item);
  const options={leave:'Leave it as it is for now'};
  if(newMark)options.protect='Keep the original graffiti as street art and seal it (£4)';
  else if(item.condition<80)options.restore='Restore it (£6) and take on its care';
  else options.adopt='Keep it and take on its care';
  options.remove=graffiti?'Wash it off (£3)':'Take it down and clear the site (£4)';
  let fallback='leave';
  if(care< (newMark?0:-7))fallback='remove';
  else if(care>=4)fallback=newMark?'protect':item.condition<80?'restore':'adopt';
  return {options,fallback};
}
