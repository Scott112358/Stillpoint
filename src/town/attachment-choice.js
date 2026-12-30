import { DAY, hash } from './util.js';
import { isAvailable } from './agency-actions.js';
import { contactOptions, tryContact } from './attachment-contact.js';
import { loyaltyOptions, tryLoyalty } from './attachment-loyalty.js';

function ready(A,n){
  const t=A.U.hour(),c=A.ctx;
  return A.running()&&n.age>=18&&t>=8&&t<20&&!n.onPhone&&!n.tableRun&&!n._promise&&
    !n.life?.foodDrop&&!n.life?.supportVisit&&!c.commitments?.busy?.(n)&&
    !n.life?.today?.off&&!n.departed&&!n.life?.holiday?.away&&
    n.needs?.energy>.24&&n.needs?.hunger<.88&&isAvailable(c,n);
}
function plan(A,n,r){
  const ctx=A.ctx,t=A.U.now(),missing=r.phase==='missing';
  if(r.person==='player'||r.contact||r.next>t||r.noContactUntil>t||r.spaceUntil>t||
    r.excusedUntil>t||!missing&&!['distant','grieving'].includes(r.phase))return;
  const p=A.actor(r.person);
  if(missing&&(!p||p.age<18||p.life?.dead||p.departed||r.worry<22||r.tries>=2))return;
  const choices=missing?contactOptions(ctx,n,r):loyaltyOptions(ctx,n,r);
  if(!choices?.length)return;
  const options=Object.fromEntries(choices.map(c=>[c.action,c.label]));
  const loss=r.phase==='grieving';
  options.wait='Carry on for now and reconsider later.';
  options.space=loss?'Keep this memory private for now.':'Give them space. Don’t pursue this.';
  const wary=A.U.has(n,['shy','guarded','proud','aloof']);
  const loyal=A.U.has(n,['loyal','kind','friendly','sensitive']);
  const strained=n.needs?.stress>.66||n.needs?.energy<.4;
  const urgency=r.importance*.55+r.worry*.6+(loyal?16:0)-(wary?14:0)-(strained?30:0);
  const first=options.visit&&urgency>64&&hash([n.id,r.person,r.last,'visit'])%2?'visit':choices[0].action;
  const draw=hash([n.id,r.person,r.last,A.U.day(),r.tries||0])%100;
  const fallback=draw<Math.min(88,urgency)?first:draw<urgency+28?'wait':'space';
  const reason=missing?'I didn’t see them during our usual time together.':
    loss?'We used to spend time there.':'Things have been difficult between us.';
  return {n,r,t,day:A.U.day(),reason,choices,last:r.last,query:{options,fallback,
    instructions:'Decide what you want to do. You cannot infer a cause from a missed routine. Allow room to decline or wait.',
    state:{personal_tie:true,context:missing?'missed a familiar routine':loss?'a known bereavement':'a disagreement',
      importance:r.importance,worry:r.worry,observed_gaps:r.misses,under_strain:!!strained,
      reconsidering:!!r.tries,usual_setting:missing?r.pattern?.kind:undefined,
      prior_shared_days:r.days,pattern_days:missing?r.pattern?.days.length:undefined,
      connection:missing?(A.U.aff(n.id,r.person)>=45?'close friend or family':r.importance>35?'familiar companion':'acquaintance'):undefined,
      under_no_obligation:true}}};
}
function apply(A,q){
  const {r,n,answer,query}=q,t=A.U.now();
  const model=answer?.src==='jev'&&Object.hasOwn(query.options,answer.key);
  const action=model?answer.key:query.fallback;
  r.tries=(r.tries||0)+1;r.next=t+DAY;
  r.decision={t,action,reason:q.reason,source:model?'jev':'local'};
  if(model&&Number.isFinite(answer.conf))r.decision.confidence=answer.conf;
  const missing=r.phase==='missing';
  const result=action==='wait'||action==='space'?null:
    missing?tryContact(A.ctx,n,r,action):tryLoyalty(A.ctx,n,r,action);
  if(action==='wait')r.next=t+(missing?3*3600:DAY);
  if(action==='space'){
    r.next=t+(missing?7:30)*DAY;
    if(missing){r.spaceUntil=r.next;if(r.pattern)r.pattern.suspended=true;}
  }
  A.note(r,result?.state||action,result?.text||query.options[action],r.decision);
  return ['sent','started','arranged'].includes(result?.state);
}

export function decide(A,n){
  const rows=A.list(n),q=A.queued.get(n.id),ctx=A.ctx,t=A.U.now();
  if(!rows.length||!q&&!rows.some(r=>r.phase!=='close'&&r.next<=t))return;
  if(!ready(A,n)||rows.some(r=>r.contact||r.loyalty?.letter||r.loyalty?.loss?.walk)){
    A.queued.delete(n.id);return;
  }
  if(q){
    if(q.n!==n||t-q.t>1200||q.t>t||q.day!==A.U.day()||!rows.includes(q.r)){
      A.queued.delete(n.id);return;
    }
    if(ctx.brain?.fastForward){A.queued.delete(n.id);return;}
    if(!q.answer)return;
    A.queued.delete(n.id);
    const now=plan(A,n,q.r);
    if(!now||q.last!==now.last||JSON.stringify(q.query)!==JSON.stringify(now.query)||
      q.choices.some((v,i)=>v.key!==now.choices[i]?.key))return;
    return apply(A,q);
  }
  if(rows.some(r=>r.decision?.t>t-3600))return;
  for(const r of [...rows].sort((a,b)=>b.worry-a.worry||b.importance-a.importance)){
    const entry=plan(A,n,r);
    if(!entry)continue;
    if(A.calls>=6||ctx.brain?.fastForward||!ctx.life?.jev?.available||!ctx.npcs?.choose||ctx.qp?.('townai','1')==='0')
      return apply(A,entry);
    A.queued.set(n.id,entry);A.calls++;
    const accept=x=>{entry.answer=x||{};};
    try{Promise.resolve(ctx.npcs.choose(n,'attachment',entry.query)).then(accept,()=>accept(null));}
    catch{accept(null);}
    return;
  }
}
