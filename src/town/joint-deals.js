import { adult } from './circles.js';
import { share, pounds, priceInPence } from './joint-assets.js';
import { legacy, milestone, recollect, ties, touch, transfer } from './joint-family.js';
import { done, fail } from './joint-work.js';
import { money } from './util.js';
import { disagreement } from './estrangement.js';

export const management=new Set(['offerShare','counter','acceptShare','declineShare','expand','vote']);
export const upgradeCost=36;
export const cashFloor=40;
const canPay=(B,id,amount)=>B.U.balance(id)>=amount+cashFloor;
const valid=(v,units)=>v>0&&Number.isFinite(v)&&priceInPence(v)<=units*3&&pounds(priceInPence(v))===v;
const family=(n,id)=>n.kin?.children?.includes(id)||n.kin?.parents?.includes(id)||n.kin?.partner===id||n.kin?.siblings?.includes(id);
const partner=(B,p,n,id)=>typeof id==='string'&&id!==n.id&&adult(B.U.npc(id))&&
  (share(p,id)||family(n,id)||(B.U.aff(n.id,id)>=20&&B.U.aff(id,n.id)>=15));
const next=p=>p.ticket=(p.ticket||0)+1;
const ownIds=p=>p.shares.map(s=>s.id);
const total=p=>p.shares.reduce((a,s)=>a+s.pence,0);
const percentage=(p,x)=>(x*100/total(p)).toFixed(1)+'%';
const open=(B,p)=>p.acquired&&!p.due.length&&p.stage!=='closed';
const free=(B,p)=>!p.offer&&!p.motion&&!(p.cooldown>B.U.day());

export function terms(B,p,n){
  const id=n.id,s=share(p,id),t=ties(p,id),o=p.offer,m=p.motion;
  if(!open(B,p)||(!s&&o?.buyer!==id))return;
  const info={capital:pounds(s?.pence||0),attachment:t?.attachment||0,why:t?.why,skill:t?.skill||0,
    deliveries:p.sales,expanded:!!p.upgrade};
  if(s&&t?.inherited)info.legacy=legacy(B,p,n);
  if(o&&[o.buyer,o.seller].includes(id)){
    info.offer={seller:o.seller,buyer:o.buyer,amount:o.amount,stake:percentage(p,o.units),
      basis:pounds(o.units),reply:o.reply===id,ticket:o.ticket,until:o.until,counters:o.round};
  }else if(m){
    info.motion={ticket:m.ticket,sponsor:m.sponsor,until:m.until,canVote:!m.votes.some(v=>v.id===id)};
  }else if(s&&free(B,p)){
    const people=[...(n.kin?.children||[]),...ownIds(p),n.kin?.partner,...(n.kin?.siblings||[]),...(n.kin?.parents||[]),...(n.friends||[]).map(f=>f.id)];
    info.partners=[...new Set(people)].filter(k=>partner(B,p,n,k)).slice(0,9).map(k=>({
      id:k,family:!!family(n,k),owner:!!share(p,k),rapport:B.U.aff(id,k),
      coheir:t?.inheritedFrom&&share(p,k)&&ties(p,k)?.inheritedFrom===t.inheritedFrom}));
    if(p.sales>=2&&!p.upgrade&&canPay(B,id,upgradeCost))info.sponsorCost=upgradeCost;
  }
  return info;
}

export function checkDeal(B,p,n,s){
  if(!open(B,p))return null;
  const {kind,person,amount,ticket,yes}=s,project=p.id,id=n.id,seller=share(p,id);
  if(kind==='offerShare'){
    if(!seller||!free(B,p)||!partner(B,p,n,person)||!['all','half'].includes(s.portion))return null;
    const units=s.portion==='all'?seller.pence:Math.floor(seller.pence/2);
    if(!units||!(valid(amount,units)||amount===0&&family(n,person)))return null;
    if(s.basis!=null&&s.basis!==seller.pence)return null;
    return {kind,project,person,amount,portion:s.portion,basis:seller.pence};
  }
  if(kind==='expand')return seller&&free(B,p)&&p.sales>=2&&!p.upgrade&&canPay(B,id,upgradeCost)?{kind,project}:null;
  if(kind==='vote'){
    const m=p.motion;
    return seller&&m&&m.ticket===ticket&&typeof yes==='boolean'&&m.until>=B.U.day()&&
      !m.votes.some(v=>v.id===id)?{kind,project,ticket,yes}:null;
  }
  const o=p.offer;
  if(!o||o.ticket!==ticket||o.reply!==id||o.until<B.U.day()||
     share(p,o.seller)?.pence!==o.basis||![o.seller,o.buyer].every(i=>adult(B.U.npc(i))))return null;
  if(kind==='declineShare')return {kind,project,ticket};
  if(kind==='counter')return o.round<2&&o.amount>0&&valid(amount,o.units)&&amount!==o.amount&&
    (id===o.buyer?amount<o.amount&&canPay(B,id,amount):amount>o.amount)?{kind,project,ticket,amount}:null;
  return kind==='acceptShare'&&(!o.amount||canPay(B,o.buyer,o.amount))?{kind,project,ticket}:null;
}

function close(B,p){
  delete p.offer;delete p.motion;p.cooldown=B.U.day()+3;
}
export function lapse(B,p,lost){
  const o=p.offer,m=p.motion,q=m||o;
  if(!q)return;
  if(lost ? !(share(p,lost)||o?.buyer===lost) : B.U.day()<=q.until)return;
  close(B,p);
  const reason=lost?'ownership changed':o?'the terms expired':'no majority was reached';
  milestone(B,p,(o?'Proposed transfer':'Expansion vote')+' lapsed at '+p.title+' because '+reason+'.',
    o?[o.seller,o.buyer]:ownIds(p),'local',null,-.1);
}

function decide(B,p,n,s,source){
  const {U}=B,id=n.id;
  if(s.kind==='expand'){
    p.motion={sponsor:id,capital:total(p),ticket:next(p),until:U.day()+5,votes:[],source};
  }
  const m=p.motion,yes=s.kind==='expand'||s.yes;
  m.votes.push({id,yes,source,weight:share(p,id).pence});
  const line=n.name+(s.kind==='expand'?' offered to pay '+money(upgradeCost)+' to expand ':yes?' voted to expand ':' opposed expanding ')+p.title+'.';
  if(!yes){
    U.bond(id,m.sponsor,-2);
    touch(B,p,id,-1,'Disagreed with '+U.name(m.sponsor)+' over expansion');
    if(U.ctx?.town?.attachment)disagreement(U.ctx,U.npc(m.sponsor),n,'business');
  }
  milestone(B,p,line,s.kind==='expand'?ownIds(p):[id,m.sponsor],source,id,yes?.25:-.4);
  const weights=agree=>m.votes.reduce((sum,v)=>sum+(v.yes===agree?share(p,v.id).pence:0),0);
  // Silence, including shares held by children, can never count as consent.
  const agreed=weights(true)*2>total(p)&&m.votes.filter(v=>v.yes).length>=Math.min(2,p.shares.length);
  if(!agreed&&weights(false)*2<total(p)&&m.votes.length<p.shares.length)return done(line);
  close(B,p);
  const paid=agreed&&adult(U.npc(m.sponsor))&&canPay(B,m.sponsor,upgradeCost)&&
    U.pay(m.sponsor,'outside',upgradeCost,'partnership upgrade')===upgradeCost;
  if(paid)p.upgrade={...m,day:U.day(),cost:upgradeCost};
  const result=p.title+(!agreed?' rejected the expansion.':paid?' expanded. '+U.name(m.sponsor)+
    ' paid '+money(upgradeCost)+' for equipment.':' could not expand. The sponsor could no longer pay.');
  milestone(B,p,result,ownIds(p),'local',null,paid?.55:-.2);
  return done(line+' '+result);
}

export function deal(B,p,n,s,source){
  const {U}=B,{kind,amount,person}=s,id=n.id;
  if(kind==='vote'||kind==='expand')return decide(B,p,n,s,source);
  const report=(o,text,valence=.2)=>{
    milestone(B,p,text,[o.seller,o.buyer],source,id,valence);
    return done(text);
  };
  if(kind==='offerShare'){
    const units=s.portion==='all'?s.basis:Math.floor(s.basis/2);
    const o=p.offer={seller:id,buyer:person,basis:s.basis,units,amount,reply:person,round:0,ticket:next(p),until:U.day()+4};
    return report(o,n.name+' offered '+U.name(person)+' '+percentage(p,units)+' of '+p.title+
      (amount?' for '+money(amount):' as a family gift')+'.');
  }
  const o=p.offer;
  if(kind==='counter'){
    o.amount=amount;o.round++;o.ticket=next(p);o.reply=id===o.buyer?o.seller:o.buyer;o.until=U.day()+3;
    return report(o,n.name+' proposed '+money(amount)+' instead for the share in '+p.title+'.');
  }
  if(kind==='declineShare'){
    close(B,p);
    return report(o,n.name+' turned down the proposed transfer at '+p.title+'.',-.1);
  }
  if(o.amount&&U.pay(o.buyer,o.seller,o.amount,'partnership buyout')!==o.amount)return fail('The transfer was not funded.');
  transfer(B,p,o.seller,o.buyer,o.units);
  close(B,p);
  const seller=U.name(o.seller),buyer=U.name(o.buyer);
  U.bond(o.buyer,o.seller,o.amount?1:3);
  touch(B,p,o.buyer,o.amount?1:3,(o.amount?'Bought a stake from ':'Gift from ')+seller);
  const tie=touch(B,p,o.seller,0,(o.amount?'Sold a stake to ':'Passed a stake to ')+buyer);
  if(o.amount&&o.units===o.basis&&tie.attachment>=6){
    const life=U.npc(o.seller).life;
    if(Number.isFinite(life?.happy))life.happy=Math.max(0,life.happy-tie.attachment*.005);
    tie.why='Misses '+p.title+' after selling to '+buyer;
    U.remember(o.seller,'I miss being part of '+p.title+' since selling my share to '+buyer+'.',
      {kind:'project',priority:'high',valence:-.55,about:[o.buyer]});
  }
  const text=seller+(o.amount?' sold ':' gave ')+percentage(p,o.units)+' of '+p.title+' to '+buyer+
    (o.amount?' for '+money(o.amount):' as a family gift')+'.';
  if(tie.inherited||ties(p,o.buyer)?.inherited){
    recollect(B,p,U.npc(o.seller),o.amount?'sold':'gave',text+(tie.why.startsWith('Misses')?' I miss it.':''));
    recollect(B,p,U.npc(o.buyer),o.amount?'bought':'received',text);
  }
  return report(o,text,.6);
}
