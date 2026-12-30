import { homePlaces } from './roster.js';

// One household per emergency room. These are existing destinations, never
// transferable properties. A park address records where someone beds down.
const rooms=['townhall','church'];
export const shelter=h=>rooms.includes(h)||h==='park';
export const tenure=(G,h)=>G.ctx.town?.council?.tenure?.(h);
export function openLet(G,h){
  const t=tenure(G,h);
  return !shelter(h)&&!['retirement','social'].includes(t?.kind)&&
    !(t?.kind==='self'&&G.day-t.day<14);
}

export function saving(G,id){
  const n=G.get(id),econ=G.ctx.econ;
  if(!n||n.age<18||n.age>=36||n.life?.dead||!openLet(G,n.home)||G.moves.busy(n.home)||
      econ.bill?.(n.home)?.arrears||!econ.payRate?.(n.jobKey))return 0;
  const q=econ.mortgages?.quote(n.home);
  return q&&!q.owned&&q.owner!==id&&!q.debt?q.deposit||0:0;
}
export function housing(G){
  const rows=[],groups=new Map();
  for(const n of G.people()){
    if(!groups.has(n.home))groups.set(n.home,[]);
    groups.get(n.home).push(n);
  }
  for(const [home,list] of groups){
    const since=G.s.risk?.[home];
    if(shelter(home)||since!=null){
      const status=home==='park'?'homeless':shelter(home)?'temporary':'at risk';
      const start=shelter(home)?Math.min(...list.map(n=>G.s.people[n.id]?.lastMove??G.day)):since;
      rows.push({home,status,ids:list.map(x=>x.id),days:G.day-start+1});
      continue;
    }
    for(const n of list){
      const target=saving(G,n.id);
      if(target)rows.push({home,status:'saving',ids:[n.id],days:0,target,saved:G.ctx.econ.account(n.id)?.balance||0});
    }
  }
  return rows;
}

// Only count observed days of unresolved arrears. A missed tick or a move
// must not turn one late payment into a week of housing distress.
export function reviewRisk(G){
  const risk={},econ=G.ctx.econ;
  for(const h of new Set(G.people().map(n=>n.home))){
    if(shelter(h)||G.moves.busy(h))continue;
    const bill=econ.bill?.(h),deed=econ.mortgages.quote(h);
    if(bill?.arrears>0||deed?.owned&&deed.overdue>0)
      risk[h]=(G.s.moveDay===G.day-1?G.s.risk?.[h]:null)??G.day;
  }
  G.s.risk=risk;
}

function social(G,people){
  const h=people[0].home,adults=people.filter(n=>n.age>=18);
  const econ=G.ctx.econ;
  return shelter(h)||G.s.risk?.[h]!=null||
    adults.reduce((s,n)=>s+(econ.payRate?.(n.jobKey)||0),0)<=13*adults.length&&
    adults.reduce((s,n)=>s+(econ.account(n.id)?.balance||0),0)<350*adults.length;
}

export function permitted(G,h,people,count,kind){
  const t=tenure(G,h);
  if(shelter(h)){
    if(!G.ctx.layout.place?.(h))return false;
    if(h!=='park')return kind==='temporary';
    return kind==='homeless'&&count===people.length&&people.every(n=>n.age>=18);
  }
  if(t?.kind==='retirement')return count===people.length&&people.every(n=>n.age>=60);
  if(t?.kind==='social')return social(G,people);
  if(kind==='commission'){
    if(t?.kind!=='self'||G.day-t.day>=14)return false;
    const applicant=t.applicant||t.owner;
    return people.some(n=>n.id===applicant)&&(!t.owner||G.ctx.econ.mortgages?.quote(h)?.owner===applicant);
  }
  return openLet(G,h);
}

export function housingOffers(G,groups,empty,proposal){
  const econ=G.ctx.econ,places=homePlaces(G),offers=[];
  const special=empty.filter(h=>['self','social','retirement'].includes(tenure(G,h)?.kind));
  for(const [from,people] of groups){
    const adults=people.filter(n=>n.age>=18);
    if(!adults.length||G.moves.busy(from))continue;
    const displaced=shelter(from),since=G.s.risk?.[from],days=since==null?0:G.day-since+1;
    const origin=tenure(G,from)?.kind;
    const add=(h,kind,priority,reason='bills',n=adults[0])=>{
      const p=proposal(n,h,kind);
      if(p)offers.push({...p,priority,reason});
      return !!p;
    };
    for(const h of special){
      const t=tenure(G,h);
      if(t.kind==='self'){
        const applicant=adults.find(n=>n.id===(t.applicant||t.owner));
        if(applicant)add(h,'commission',11,'independence',applicant);
      }else if(t.kind==='retirement'&&origin!=='retirement'&&(displaced||G.beds(from)>G.beds(h))){
        add(h,'retirement',displaced?10:6,'family');
      }else if(t.kind==='social'&&origin!=='social'&&
          (displaced||days||econ.rent?.(from,adults.length)>econ.rent?.(h,adults.length))){
        add(h,'social',displaced?10:days?8:5);
      }
    }
    if(displaced){
      const lets=empty.filter(h=>openLet(G,h)).sort((a,b)=>econ.rent(a,adults.length)-econ.rent(b,adults.length));
      for(const h of lets)if(add(h,'rehouse',9))break;
    }
    if(from==='park'||(!displaced&&days>=7)){
      const bill=econ.bill?.(from);
      if(!displaced&&(bill?.arrears||0)<3*(bill?.total||1))continue;
      const priority=from==='park'?8:places.get(from)>adults.length?4.9:3.8;
      if(!rooms.some(h=>add(h,'temporary',priority))&&!displaced&&days>=14)add('park','homeless',3.2);
    }
  }
  return offers;
}
