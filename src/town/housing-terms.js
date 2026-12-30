import { hash, money } from './util.js';
import { specification } from './housing-work.js';

export const adult=n=>n?.role==='townsfolk'&&n.age>=18&&!n.despawned&&!n.departed&&!n.life?.dead;
export function demand(P,c){
  const {U}=P,moves=U.ctx.generations?.moves,counts=new Map();
  let saving=0,unhoused=0;
  for(const n of U.list()){
    if(!adult(n))continue;
    counts.set(n.home,(counts.get(n.home)||0)+1);
    if(moves?.shelter?.(n.home))unhoused++;
    else if(n.age<36&&moves?.saving?.(n.id))saving++;
  }
  const crowded=[...counts.values()].filter(q=>q>=3).length;
  // Empty market lets don't measure the need for independent, affordable homes.
  const shortage=c.homes<1||c.homes<2&&c.available>0||!!unhoused||
    c.homes<5&&(crowded+saving>c.homes||c.reserved>c.homes);
  return {counts,shortage,crowded,saving,unhoused};
}
export const purpose={
  social:'Council social housing',retirement:'Council retirement home',market:'Bank rental',
  self:'Self-build to live in',private:'Private development to let',extension:'Family extension',split:'Two independent flats'
};

export function terms(P,n,site,kind){
  const {budget}=specification(site);
  if(kind==='market')return {kind,fee:budget/4,bank:budget*.75,land:0,
    funding:'The council pays '+money(budget/4)+' and the bank '+money(budget*.75)+'. The bank can rent or sell it.'};
  if(kind==='social'||kind==='retirement')return {kind,fee:budget,bank:0,land:0,
    funding:'The council pays '+money(budget)+' and receives reduced rent.'};
  const price=P.U.ctx.econ.mortgages.price(site.home);
  const land=kind==='extension'?0:kind==='split'?400:Math.round(price*.75);
  return {kind,fee:0,bank:0,land,owner:n.id,
    funding:n.name+' pays '+money(budget)+' for building'+(land?' plus '+money(land)+' to the council for '+
      (kind==='split'?'conversion rights':'the site'):'')+'. Unspent building money goes back.'};
}

export function occupied(P,home){
  return P.U.ctx.generations?.occupancy?.(home)??P.U.list().filter(n=>!n.departed&&!n.life.dead&&n.home===home).length;
}

export function eligible(P,n,site,t){
  const {U}=P,{kind,owner,land}=t,E=U.ctx.econ;
  if(!adult(n)||site.parent&&kind!==site.kind)return false;
  if(!owner)return kind==='market'||['social','retirement'].includes(kind);
  if(n.id!==owner||!E.mortgages||E.householdInfo?.(n.home)?.arrears>0||
    U.balance(owner)<land+specification(site).budget+(kind==='private'?500:150))return false;
  if(!site.parent){
    if(kind==='private')return true;
    if(kind!=='self'||E.mortgages.quote(n.home).owner===owner||U.ctx.generations?.moves?.busy?.(n.home))return false;
    // A sole applicant can leave adult flatmates. Partners, children and
    // reserved family places need to fit into the new home together.
    const size=occupied(P,n.home);
    if(size<=site.beds)return true;
    const atHome=U.list().filter(x=>x.home===n.home&&adult(x));
    return size===atHome.length&&(!n.kin?.partner||site.beds>=2&&atHome.some(x=>x.id===n.kin.partner&&x.kin.partner===n.id));
  }
  const deed=E.mortgages.quote(site.parent);
  return n.home===site.parent&&deed.owner===owner&&!deed.overdue&&!U.ctx.generations?.moves?.busy?.(site.parent)&&
    (kind==='extension'?occupied(P,site.parent)>=3:occupied(P,site.parent)<=3);
}

// Give different households a turn. A councillor can put forward a public
// scheme. Only a named resident can offer their own savings or property.
export function invite(P,list,cap,{counts,shortage,unhoused}){
  const {U,T}=P,E=U.ctx.econ,s=P.state;
  const members=T.election.board().members,retired=U.list().some(n=>adult(n)&&n.age>=60);
  const recent=Object.values(s.finished).slice(-3).map(r=>r.kind||'market');
  const bids=[];
  for(const n of list){
    const choices={},add=(site,kind,priority)=>{
      if(!site)return;
      const t=terms(P,n,site,kind);
      if(!eligible(P,n,site,t))return;
      const key=(site.parent||kind==='market')?site.id:kind+'_'+site.id;
      const score=priority+hash(n.id+key+U.day())/4294967296-(recent.includes(kind)?5:0);
      choices[key]={...t,site:site.id,key,score};
    };
    const sites=shortage?P.options(n):[],house=sites.find(x=>x.kind==='cottage'),flat=sites.find(x=>x.kind==='flat');
    const crowded=counts.get(n.home)>2;
    const preferred=(cap.reserved>0||crowded?house:flat)||sites[0];
    if(shortage){
      for(const site of sites)add(site,'market',site===preferred?2:0);
      if(E.mortgages){
        const member=members.some(x=>x.id===n.id);
        for(const site of [flat,house]){
          if(member){
            add(site,'social',unhoused?9:3+Number(!!cap.reserved));
            if(retired)add(site,'retirement',site===flat?4:2);
          }
          add(site,'self',crowded?5:counts.get(n.home)>1?4:3);
          add(site,'private',U.balance(n.id)>2400?4:2);
        }
      }
    }
    if(E.mortgages){
      const changes=P.alterations(n.home);
      const size=changes.length?occupied(P,n.home):0;
      for(const x of changes){
        if(x.kind==='extension'&&size>=3)add(x,x.kind,size>=5?8:4);
        if(x.kind==='split'&&shortage&&size<=3)add(x,x.kind,5);
      }
    }
    const best=Object.values(choices).sort((a,b)=>b.score-a.score)[0];
    if(best)bids.push({n,choices,best});
  }
  return bids.sort((a,b)=>b.best.score-a.best.score)[0];
}
