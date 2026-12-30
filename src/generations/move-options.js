import { homePlaces } from './roster.js';
import { JOBS } from '../npc/jobs.js';
import { housingOffers, openLet, permitted, shelter, tenure } from './housing.js';

const adult=n=>n.age>=18;
const fit=n=>n&&!n.departed&&!n.despawned&&!n.life?.dead&&!n.life?.hospital&&!n.life?.collapsed;
export const relative=(n,x)=>n.kin.partner===x.id||
  ['parents','children','siblings','grandparents','grandchildren'].some(k=>n.kin[k].includes(x.id));
const likes=(a,b)=>a.friends?.some(x=>x.id===b.id)||(a.rel?.get(b.id)?.aff??0)>=30;
const tie=(n,x)=>relative(n,x)||relative(x,n)?'family':likes(n,x)&&likes(x,n)?'friends':null;
const address=h=>h&&h!=='home'&&h!=='nell_home';

function commute(G,n,home){
  const door=id=>G.ctx.layout.place?.(id)?.entrance;
  const work=door(n.workPlace||JOBS[n.jobKey]?.place),start=door(home);
  return work&&start?Math.round(Math.hypot(start.x-work.x,start.z-work.z)):0;
}

// Build only feasible offers. Rebuilt after a vote so a changed job, sale,
// pregnancy, new tenant or different relationship can invalidate the offer.
export function market(G){
  const {econ}=G.ctx,places=homePlaces(G),groups=new Map();
  const homes=G.availableHomes().filter(h=>address(h)&&!G.moves.busy(h));
  const empty=homes.filter(h=>!places.has(h));
  const cash=n=>econ.account(n.id)?.balance||0;
  const quote=h=>econ.mortgages?.quote(h);
  const rent=(h,count)=>econ.rent?.(h,count)??0;
  const areas=G.ctx.town?.districts;
  const preference=(people,h)=>people.reduce((sum,n)=>sum+(areas?.preference?.(n,h)??0),0)/people.length;
  function strained(home,adults,deed){
    const bill=econ.bill?.(home),funds=adults.reduce((s,x)=>s+cash(x),0);
    return !!(bill?.arrears||adults.some(x=>x.id===deed?.owner)&&deed.overdue||funds<3*(bill?.total||0));
  }
  for(const n of G.people()){
    if(!groups.has(n.home))groups.set(n.home,[]);
    groups.get(n.home).push(n);
  }
  function proposal(n,to,kind,returnHome){
    const from=n.home;
    if((!homes.includes(from)&&!shelter(from))||(!homes.includes(to)&&!shelter(to))||
        from===to||!adult(n)||G.moves.busy(from)||G.moves.busy(to))return;
    const old=groups.get(from),hosts=groups.get(to)||[],wedding=kind==='wedding';
    const temporary=kind==='stay',sharing=kind==='share'||temporary;
    if(!old?.includes(n)||[...old,...hosts].some(x=>x.life?.dead||x.departed||x.despawned||G.ctx.justice?.isHeld?.(x.id)))return;
    const partner=G.get(n.kin.partner);
    if(wedding&&(!partner||partner.home!==to||partner.kin.partner!==n.id||!adult(partner)))return;
    const host=hosts.find(x=>adult(x)&&tie(n,x));
    if(sharing?!host:!wedding&&places.has(to))return;
    // A couple lodging with parents can start their own household without
    // moving the hosts or selling the parents' home. Don't separate children.
    const independent=old.every(adult)&&places.get(from)===old.length;
    const pair=partner&&partner.kin.partner===n.id&&old.includes(partner)&&partner!==n&&
      old.length>2&&independent&&(kind==='couple'||kind==='commission');
    if(kind==='couple'&&!pair)return;
    const split=pair||kind==='leave'||wedding||kind==='commission'&&!partner&&old.length>1&&independent;
    const movers=pair?[n,partner]:split?[n]:old;
    const needed=split?movers.length:places.get(from);
    if(!permitted(G,to,movers,needed,kind))return;
    if(![...movers,...hosts].every(fit))return;
    const adults=movers.filter(adult);
    const babies=G.s.young.filter(b=>b.home===from);
    const linked=b=>b.parents.includes(n.id)||b.guardian===n.id;
    if(split&&(babies.some(linked)||G.s.expecting.some(linked)||
        old.some(x=>x.age<18&&(x.kin.parents.includes(n.id)||n.kin.children.includes(x.id)))||
        old.length>1&&!old.some(x=>x!==n&&adult(x))))return;
    if(!wedding&&adults.some(x=>x.kin.partner&&!movers.includes(G.get(x.kin.partner))))return;
    if(temporary&&babies.some(b=>!adults.some(x=>b.parents.includes(x.id))))return;
    if((places.get(to)||0)+needed>G.beds(to))return;
    const deed=quote(from),sale=movers.some(x=>x.id===deed?.owner)&&(!temporary||returnHome!==from);
    if(sale&&(!deed.canSell||old.length!==movers.length))return;
    if(temporary&&sale&&(!empty.includes(returnHome)||!openLet(G,returnHome)))return;
    if(temporary&&!sale&&returnHome!==from)return;
    if(temporary&&G.beds(returnHome)<places.get(from))return;
    // Former flatmates do not have a veto over an independent owner's
    // departure. A partner or a family still affected by the move does.
    const voters=[...old,...hosts].filter(x=>adult(x)&&
      (kind!=='commission'||!split||movers.includes(x)||movers.some(y=>relative(x,y)||relative(y,x))));
    if(sharing&&hosts.some(x=>adults.some(y=>(x.rel.get(y.id)?.aff??0)<0||(y.rel.get(x.id)?.aff??0)<0)))return;
    const bill=econ.bill?.(from),arrears=bill?.arrears||0;
    const funds=adults.reduce((s,x)=>s+cash(x),0)+(sale?deed.equity:0);
    const rentAfter=shelter(to)||kind==='commission'?0:rent(to,adults.length+hosts.filter(adult).length);
    const nextRent=temporary&&sale?rent(returnHome,adults.length):0;
    if((!wedding&&!sharing&&rentAfter&&kind!=='social'&&funds-arrears<3*rentAfter)||(nextRent&&funds-arrears<3*nextRent))return;
    if(kind==='leave'&&(old.length<2||n.age<21||!econ.payRate?.(n.jobKey)||arrears))return;
    const facts={kind,from,to,returnHome,people:old.map(x=>x.id),hosts:hosts.map(x=>x.id),
      moving:movers.map(x=>x.id),jobs:voters.map(x=>x.jobKey),reservedAtOrigin:places.get(from),
      babies:babies.map(b=>b.id),partners:voters.map(x=>x.kin.partner),hostArrears:econ.bill?.(to)?.arrears||0,
      reservedAtDestination:places.get(to)||0,relationship:host&&tie(n,host),
      sale:sale?{owner:deed.owner,price:deed.price,equity:deed.equity,debt:deed.debt}:null,
      owner:deed?.owner,landlord:quote(to)?.owner,arrears,previousRent:bill?.rent,rentAfter,nextRent,
      cheaperShare:rentAfter/(adults.length+hosts.filter(adult).length)<bill?.rent/old.filter(adult).length,
      tenure:tenure(G,to)?.kind,struggling:strained(from,old.filter(adult),deed)};
    return {facts,voters,movers,babies:split?[]:babies,hosts,n};
  }

  function candidates(){
    const offers=housingOffers(G,groups,empty,proposal);
    for(const [from,old] of groups){
      if(!homes.includes(from))continue;
      const adults=old.filter(adult);
      if(!adults.length||adults.some(x=>G.day-(G.s.people[x.id]?.lastMove??-100)<21))continue;
      const deed=quote(from),owner=adults.find(x=>x.id===deed?.owner);
      const n=owner||adults[0],tight=strained(from,adults,deed);
      const roll=G.seed('move:'+from+':'+G.day);
      const leaving=adults.find(x=>!x.kin.partner&&x.age>=21&&econ.payRate?.(x.jobKey)&&
        (x.kin.parents.some(id=>G.get(id)?.home===from)||x.kin.flatmates.length));
      const best=(x,count,people)=>{
        const funds=people.reduce((s,y)=>s+cash(y),0)+(people.includes(owner)?deed.equity:0)-(econ.bill?.(from)?.arrears||0);
        const options=[],current=rent(from,people.length);
        const weight=tight||funds<14*current?18:3;
        const score=(h,cost)=>commute(G,x,h)+(areas?weight*cost-130*preference(people,h):0);
        const relocating=areas&&!owner&&people===adults;
        const stay=relocating?score(from,current):Infinity;
        for(const h of empty){
          if(G.beds(h)<count||!openLet(G,h))continue;
          const cost=rent(h,people.length);
          if(funds<3*cost)continue;
          // A household with under two weeks in reserve gives a lower rent
          // more weight. Everyone moving contributes to the local preference.
          const value=score(h,cost);
          if(relocating&&(tight?cost>=current:value>=stay))continue;
          options.push({h,score:value,cost});
        }
        return options.sort((a,b)=>tight&&areas?a.cost-b.cost||a.score-b.score:a.score-b.score)[0]?.h;
      };
      if(leaving&&leaving!==owner&&roll%5===0){
        const p=proposal(leaving,best(leaving,1,[leaving]),'leave');
        if(p)offers.push({...p,priority:2,reason:'independence'});
      }
      if(adults.length>2&&roll%4===0){
        const x=adults.find(x=>x!==owner&&x.kin.partner&&x.kin.parents.some(id=>G.get(id)?.home===from));
        const partner=x&&G.get(x.kin.partner);
        if(partner&&partner!==owner&&partner.home===from){
          const p=proposal(x,best(x,2,[x,partner]),'couple');
          if(p)offers.push({...p,priority:2.5,reason:'independence'});
        }
      }
      if(!tight&&roll%21!==0)continue;
      const rental=best(n,places.get(from),adults);
      const closer=rental&&commute(G,n,from)-commute(G,n,rental)>60;
      const saving=rental&&areas&&!owner?rent(from,adults.length)-rent(rental,adults.length):0;
      const cheaper=saving>(tight?0:3);
      const preferred=rental&&areas&&preference(adults,rental)-preference(adults,from)>.2;
      if(rental&&(owner&&tight||!owner&&(closer||cheaper||preferred))){
        const p=proposal(n,rental,'rent');
        if(p)offers.push({...p,priority:tight?4:1,reason:tight||cheaper?'bills':closer?'work':'neighbourhood'});
      }
      for(const [to,hosts] of groups){
        if(to===from||!hosts.some(x=>adult(x)&&tie(n,x)))continue;
        const stay=roll%2===0;
        const p=(stay&&proposal(n,to,'stay',owner&&tight?rental:from))||proposal(n,to,'share');
        if(p)offers.push({...p,priority:tight?3+roll%3:1,reason:tight?'bills':p.facts.relationship});
      }
    }
    return offers.sort((a,b)=>b.priority-a.priority||G.seed(a.n.id+a.facts.to+G.day)-G.seed(b.n.id+b.facts.to+G.day));
  }
  return {proposal,candidates};
}
