import { DAY,hash,makeU } from './util.js';
import { contactable,sendRequest,readRequest,closeRequest } from './persistence-contact.js';
import { canWrite } from './attachment-visit.js';

const id=n=>typeof n==='string'?n:n?.id;
const rowOf=(ctx,a,b)=>ctx?.town?.attachment?.get?.(a,b);
const adult=n=>n?.role==='townsfolk'&&n.age>=18&&!n.life?.dead&&!n.despawned&&!n.departed;
const rift=r=>r?.phase==='distant'&&r.loyalty?.rift;
export function estranged(ctx,a,b){
  return !!rift(rowOf(ctx,a,b));
}

// Both participants heard the argument or took part in the wage dispute.
// Hurt is personal. A witness, an unsigned petition or a business loss alone
// cannot create a rift. A quiet friendship can survive a disagreement too.
export function disagreement(ctx,a,b,kind){
  const A=ctx?.town?.attachment;
  if(!A||!adult(a)||!adult(b)||a===b||!A.running()||
      ctx.npcs.get(a.id)!==a||ctx.npcs.get(b.id)!==b||!['pay','business','argument'].includes(kind))return;
  const t=ctx.time.worldSeconds,left=rowOf(ctx,a,b),right=rowOf(ctx,b,a);
  const school=!!ctx.generations?.bonds?.get?.(a,b)?.best;
  if(!school&&Math.min(left?.importance||0,right?.importance||0)<45)return;
  if([left,right].some(r=>rift(r)||r?.phase==='grieving'||r?.phase==='away'||r?.loyalty?.thaw>t-14*DAY))return;
  const key=[a.id,b.id,ctx.time.day,kind].join('/');
  const stress=Math.max(a.needs?.stress||0,b.needs?.stress||0);
  const bitter=[a,b].some(n=>n.traits?.includes('stubborn'));
  const x=A.start(a,b),y=A.start(b,a);
  if(!x||!y||x.strain?.day===ctx.time.day)return;
  const repeated=x.strain?.day>ctx.time.day-45;
  for(const r of [x,y])r.strain={day:ctx.time.day,kind};
  if(!repeated&&stress<.65)return;
  if(hash(key)%100>=15+(bitter?15:0)+stress*35+(repeated?25:0))return;
  const U=makeU(ctx),why=kind==='pay'?'the pay dispute at work':
    kind==='business'?'our disagreement about expanding the business':'our argument';
  for(const [n,p] of [[a,b],[b,a]]){
    const text=(school?'We were best friends at school. ':'')+'I pulled away from '+p.first+' after '+why+'.';
    const row=A.change(n,p,'distant',text);
    if(!row)continue;
    const state=row.loyalty??={};
    state.rift={key,kind,since:t,school,canOffer:n===a};
    row.next=t+3*DAY;
    U.remember(n.id,text,{kind:'attachment',about:[p.id],priority:'high',valence:-.55});
  }
  if(kind!=='argument')U.bond(a.id,b.id,-12);
}

const quiet=(ctx,n)=>canWrite(ctx,n)&&!n.life?.today?.caring&&!n.life?.today?.sick;
const space=(r,t)=>!!(r.noContactUntil>t||r.spaceUntil>t);
function pair(ctx,n,row){
  const p=ctx.npcs.get(row.person),other=p&&rowOf(ctx,p,n),t=ctx.time.worldSeconds;
  if(!rift(row)||!adult(n)||!adult(p)||rift(row).key!==rift(other)?.key||rowOf(ctx,n,p)!==row||
     space(row,t)||space(other,t)||!contactable(ctx,n,p))return;
  return {p,other};
}
export function apologyOption(ctx,n,row){
  const r=rift(row),t=ctx.time.worldSeconds;
  if(!r?.canOffer||r.tried||t-r.since<3*DAY||!quiet(ctx,n)||!pair(ctx,n,row))return;
  return {action:'reconcile',label:'Apologise once and leave them free to say no.',key:r.key};
}
export function apologise(ctx,n,row){
  if(!apologyOption(ctx,n,row))return;
  const r=rift(row),t=ctx.time.worldSeconds;
  r.tried=t;
  const q=row.loyalty.letter={id:'sorry/'+r.key,until:t+10*3600};
  const words=r.kind!=='argument'?'I’m sorry for my part in how things went at work.':'I’m sorry about our row.';
  sendRequest(ctx,q,n.id,row.person,words+' Would you be open to talking again? It’s fine to say no.','apology',q.until);
  if(ctx.phones.network?.request&&!q.sms){
    delete row.loyalty.letter;delete r.tried;
    return {state:'blocked',text:'I couldn’t send my apology.'};
  }
  return {state:'started',text:'I sent an apology. I’ll leave it up to them.'};
}

export function readApology(ctx,n,row){
  const q=row.loyalty?.letter,t=ctx.time.worldSeconds,A=ctx.town.attachment;
  if(!q||ctx.catchingUp||ctx.time.hold||ctx.time.paused)return;
  const end=()=>{closeRequest(ctx,q);delete row.loyalty.letter;};
  const both=pair(ctx,n,row);
  if(!both||q.id!=='sorry/'+rift(row).key||t>=q.until){
    end();
    if(rift(row))A.outcome(n,row,'missed','We didn’t manage to speak. I’ll leave it there.');
    return;
  }
  const {p,other}=both;
  const read=readRequest(ctx,q,q.replied?p.id:n.id,q.replied?n.id:p.id,'apology',q.until);
  if(!read||!quiet(ctx,q.replied?n:p))return;
  if(!q.replied){
    closeRequest(ctx,q);
    const tie=p.rel?.get(n.id)?.aff??0;
    const willing=36+Math.min(30,tie/2)+(p.traits?.includes('kind')?12:0)-
      (p.traits?.includes('stubborn')?20:0)-(p.needs?.stress>.7?20:0);
    q.yes=tie>=0&&hash([q.id,p.id,'answer'])%100<willing;
    q.replied=true;
    const answer=q.yes?'I’m willing to try talking again. Let’s take it slowly.':'I’m not ready. Please give me space.';
    A.outcome(p,other,q.yes?'answered':'declined',answer);
    sendRequest(ctx,q,p.id,n.id,answer,'apology',q.until);
    return;
  }
  end();
  if(!q.yes){
    A.outcome(n,row,'declined','They asked me to give them space. I won’t ask again.');
    return;
  }
  // A reply permits contact. The old affection score is never restored.
  for(const [person,peer,r] of [[n,p,row],[p,n,other]]){
    delete r.loyalty.rift;r.loyalty.thaw=t;
    const text='We agreed to start talking again, a little at a time.';
    A.change(person,peer,'close',text);
    r.next=t+2*DAY;
    makeU(ctx).remember(person.id,text,{kind:'attachment',about:[peer.id],valence:.3});
  }
  makeU(ctx).bond(n.id,p.id,3);
}
