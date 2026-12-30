import { villageText } from '../core/village-name.js';
import { BUSINESSES, special } from './market-goods.js';
import { hash } from './util.js';
import { actorId } from './market-leases.js';

const themes=['pier','robin','orchard','lighthouse'];
export async function suggest(M,actor,business){
  if(!M.adult(actor)||!Object.hasOwn(BUSINESSES,business))return {ok:false,msg:'Choose a trade first.'};
  const {ctx,U}=M,id=actorId(actor),day=U.day(),t=U.now(),rows=M.rows;
  const designs=BUSINESSES[business].products.filter(p=>!p.used),seed=hash([id,day,business]),jev=ctx.life?.jev;
  if(M.callDay!==day){M.calls=0;M.callDay=day;}
  const neighbours=rows.filter(r=>r.business===business&&r.owner!==id);
  const choices=Object.fromEntries(designs.map(p=>[p.id,p.name+' · '+p.source+' · £'+p.price]));
  const state={business,base_products:choices,interest:actor.life?.hobbies?.slice(0,3),competition:neighbours.length,
    nearby_specials:neighbours.map(x=>special(x.business,x.variant)?.name).filter(Boolean)};
  let answer;
  if(M.calls<6&&jev?.available&&!ctx.brain?.fastForward&&ctx.qp?.('marketai','1')!=='0'){
    M.calls++;
    const choose=(instructions,criteria)=>({type:'choice',instructions,criteria});
    try{
      answer=await jev.ask('market_design','maker'+M.calls,state,{
        base:choose('Design one distinctive local product for this stall. Select a feasible base recipe.',choices),
        motif:choose(villageText('Choose a Merrowby motif to distinguish the new design.'),{pier:'The pier',robin:'Garden robin',orchard:'Orchard blossom',lighthouse:'The lighthouse'}),
        style:choose('Choose a batch size and finish that can compete with the other stalls.',{pair:'Double batch, 10% cheaper per piece',deluxe:'More materials per piece, premium finish, 25% higher price'})
      });
    }catch{}
  }
  if(rows!==M.rows||!M.adult(actor)||t>U.now()||U.now()-t>1800||day!==U.day())return {ok:false,msg:'The opportunity has passed.'};
  let variant={base:answer?.base?.choice,motif:answer?.motif?.choice,style:answer?.style?.choice};
  const valid=!!special(business,variant);
  if(!valid)variant={base:designs[seed%designs.length].id,motif:themes[(seed>>>5)%themes.length],style:seed%2?'deluxe':'pair'};
  const product=special(business,variant),src=valid?'jev':'local';
  return {ok:true,variant,product,src,msg:product.name+' · '+product.source+' ('+(valid?'Jev':'local idea')+')'};
}
