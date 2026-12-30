import { DAY, clamp, hash } from './util.js';
import { isAvailable } from './agency-actions.js';
import { isFree } from '../lives/ambitions-plan.js';
import { careChoices, respondToContact } from './aftercare-contact.js';

const actor=n=>typeof n==='string'?n:n?.id;
const pending=x=>x.state==='pending'||x.state==='deferred';
const first=(s,size)=>typeof s==='string'?s.trim().slice(0,size):'';

// Only a disclosure or observation can add a lead. The caller verifies
// contact and supplies a useful deadline. Never look through other homes.
export function rememberNeed(S,event){
  const id=first(event.id,150),kind=first(event.kind,32),person=actor(event.person),
    who=actor(event.knownBy),t=S.U.now();
  if(!kind||!id||!Number.isFinite(event.until)||event.until<=t||who===person||
    event.sim||S.ctx.catchingUp||!S.alive(event.person)||!S.alive(event.knownBy)||
    !S.adult(person)||!S.adult(who)||who==='player')return;
  const b=S.book(who),rows=b.needs;
  if(rows.some(x=>x.id===id||x.person===person&&x.kind===kind&&
    (x.closed==null||t-x.closed<DAY)))return;
  if(rows.filter(x=>x.closed==null).length>=3)return;
  if(rows.length>=8)rows.splice(rows.findLastIndex(x=>x.closed!=null),1);
  const need={id,kind,person,text:first(event.text,150),t,
    until:Math.min(t+2*DAY,event.until),state:'pending',next:t};
  rows.unshift(need);
  return need;
}
export function closeNeed(S,n,id,state,text){
  const v=S.needs(n).find(x=>x.id===id);
  if(!v||v.closed!=null||!['done','declined','missed','expired','passed'].includes(state))return;
  if(state==='done'&&!v.followup)return;
  Object.assign(v,{state,closed:S.U.now(),result:text});
  if(S.queued.get(n)?.v===v)S.queued.delete(n);
  return v;
}

function available(S,n,v){
  const ctx=S.ctx,r=ctx.town?.agency?.of?.(n.id),b=S.U.blockAt(n,ctx.time.hour);
  if(!S.alive(n)||!S.alive(v.person)||!S.adult(n.id)||!S.adult(v.person)||
    ctx.catchingUp||ctx.time.paused||ctx.time.hold||n.onPhone||n.tableRun||
    n.extHidden||n.life?.holiday?.away||n._promise||!isFree(b)||!isAvailable(ctx,n)||
    n.needs?.energy<.22||n.needs?.hunger>.85||ctx.commitments?.busy?.(n)||
    r?.research?.some(s=>s.plan?.until!=null)||['travelling','considering'].includes(r?.inquiry?.status)||
    v.kind!=='groceries'&&S.pressure(n,v.person)>=6||S.U.aff(n.id,v.person)<-15)return [];
  const choices=v.kind==='aftercare'?careChoices(ctx,n,v):ctx.lives?.supportOptions?.(n,v)||[];
  return choices.filter(a=>/^[a-z_]{1,20}$/.test(a.action)&&!['defer','pass','rest'].includes(a.action)&&a.label);
}

export function willingness(S,n,v,choices){
  const t=S.U.now(),prior=S.open(n,v.person),forward=!prior&&S.open(n);
  const recent=forward&&forward.from!==v.person&&forward.from!==n.id;
  const inspired=prior||recent&&forward;
  const tie=S.U.aff(n.id,v.person),bias=S.bias(n,v.person,v.kind);
  const tired=n.needs?.energy<.4||n.needs?.stress>.72;
  const warm=S.U.has(n,['loyal','friendly','generous','kind']);
  const chance=clamp(36+clamp(tie,-10,45)+(warm?12:0)+bias*2+(recent?14:0)-
    (tired?30:0)-(v.action?5:0),6,93);
  const options=Object.fromEntries(choices.map(o=>[o.action,first(o.label,110)]));
  options.pass='Leave it there without offering.';
  const delay=tired?'rest':'defer';
  if(!v.action&&v.until-t>(tired?3:2)*3600)
    options[delay]=tired?'Rest before reconsidering.':'Reconsider later if it still makes sense.';
  const draw=hash([v.id,n.id,v.state])%100;
  const fallback=draw<chance?choices[0].action:options[delay]&&(tired||draw<chance+25)?delay:'pass';
  const reason=prior?'I remember them helping me.':recent?'Someone helped me. I could do the same for somebody else.':
    bias<0?'I’ve been asked a lot lately.':tie>=25?'We’re close.':'I have an opportunity to help.';
  const disclosed=v.kind==='aftercare'?'A contact asked for support after a difficult day.':
    v.kind==='groceries'?'A contact said they are short of food.':
    v.kind==='company'?'A contact said they would like company.':'I noticed a chance to help.';
  const feasible=v.kind==='groceries'?'Food to spare after keeping enough at home, and a free window for a visit.':
    v.kind==='company'?'A free window for a visit.':'Possible at the moment.';
  return {reason,origin:inspired?.id,chance,query:{
    instructions:'Decide for yourself whether to offer help. Respect your limits. Gratitude creates no debt. The other person may say no.',
    options,fallback,state:{voluntary_support:true,disclosed,feasible,
      relationship:tie>=25?'close':tie<0?'uneasy':'acquaintance',
      helped_me:!!prior,pass_it_on:!!recent,feeling_pressured:bias<0,tired:!!tired,
      considered_before:!!v.action,short_window:v.until-t<7200}}};
}

function apply(S,n,b,q){
  const {v,query,answer}=q,t=S.U.now(),key=answer?.key;
  const model=answer?.src==='jev'&&Object.hasOwn(query.options,key);
  const action=model?key:query.fallback;
  const current=available(S,n,v);
  if(!current.length)return;
  const context=willingness(S,n,v,current);
  if(q.origin!==context.origin||q.reason!==context.reason||
    JSON.stringify(query.state)!==JSON.stringify(context.query.state))return;
  const choice=q.choices.find(c=>c.action===action);
  if(choice&&!current.some(c=>c.action===action&&c.label===choice.label&&c.key===choice.key))return;
  if(!Object.hasOwn(context.query.options,action))return;
  if(v.action)v.earlier={action:v.action,t:v.decided,source:v.source};
  v.decided=t;v.source=model?'jev':'local';v.action=action;
  v.reason=q.reason;v.inspired=q.origin;
  delete v.confidence;
  if(model&&Number.isFinite(answer.conf))v.confidence=answer.conf;
  b.next=t+3600;
  if(action==='pass'){
    S.close(n,v.id,'passed','I chose not to make an offer.');
    return;
  }
  if(!choice){
    v.next=t+(action==='rest'?7200:3600);v.state='deferred';
    return;
  }
  const result=v.kind==='aftercare'?respondToContact(S.ctx,n,v,action):S.ctx.lives.supportTry(n,v,action);
  if(v.closed!=null)return v.state==='done';
  if(result?.state==='started'){
    v.state='started';v.result=first(result.text,140);return true;
  }
  S.close(n,v.id,'missed',result?.text||'I couldn’t make that offer.');
}

// Invoked on the agency's ten-minute clock. Jev receives no contact IDs,
// prior favour text, family circumstances, addresses or finance details.
export function consider(S,n){
  const ctx=S.ctx,b=S.people.get(n.id),t=S.U.now();
  if(!b?.needs.length||ctx.time.paused||ctx.time.hold)return;
  for(const v of b.needs)if(v.closed==null&&(v.until<=t||!S.alive(v.person)))
    S.close(n,v.id,'expired','The opportunity has passed.');
  const ask=S.queued.get(n.id);
  if(ask){
    if(ctx.catchingUp||ask.n!==n||t-ask.t>1200||t<ask.t||!pending(ask.v)||
      !b.needs.includes(ask.v)||ask.day!==ctx.time.day){S.queued.delete(n.id);return;}
    if(!ask.answer)return;
    S.queued.delete(n.id);
    return apply(S,n,b,ask);
  }
  if(b.next>t||ctx.catchingUp||b.needs.some(x=>x.state==='started'))return;
  for(const v of b.needs){
    if(!pending(v)||v.next>t)continue;
    const choices=available(S,n,v);
    if(!choices.length)continue;
    const q={n,v,t,day:ctx.time.day,choices,...willingness(S,n,v,choices)};
    if(!ctx.life?.jev?.available||!ctx.npcs.choose||ctx.brain?.fastForward||
      ctx.qp?.('townai','1')==='0'||S.calls>=6)return apply(S,n,b,q);
    S.calls++;S.queued.set(n.id,q);
    const accept=a=>{q.answer=a||{};};
    try{Promise.resolve(ctx.npcs.choose(n,'support',q.query)).then(accept,()=>accept(null));}
    catch{accept(null);}
    return;
  }
}
