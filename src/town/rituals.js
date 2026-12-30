import { fmtH, hash, OUTDOOR, clamp } from './util.js';
import { venues, distant } from './reminiscence.js';
import { isOpen } from '../npc/schedule.js';
import { free } from './persistence-meet.js';
import { canWrite } from './attachment-visit.js';
import { closeRequest, contactable, readRequest, sendRequest } from './persistence-contact.js';

const hasPlans=e=>e.tradition&&!['ended','dormant'].includes(e.tradition.state);
function releaseGuest(M,e){
  const other=M.get(e.person,e.id);
  if(!other?.tradition||other.tradition.host!==e.tradition.host)return;
  // Stop reserving a place in their diary without disclosing a private decision.
  other.tradition.state='ended';
}
const safe=(M,n,p,e)=>contactable(M.ctx,n,p)&&e.identity===M.identity(p)&&
  !distant(M.ctx,n,p)&&!distant(M.ctx,p,n)&&!M.ctx.generations?.bonds?.get?.(n,p)?.hurt;
const available=(ctx,n)=>!n.life?.hospital&&!n.life?.collapsed&&!n.life?.today?.patient&&!n.life?.today?.sick&&
  !n.life?.today?.caring&&!n.life?.today?.youngCare&&!n.life?.holiday?.away&&!n.override&&!n._promise&&
  !n.caringFor&&!n.life?.collecting&&!n.life?.foodDrop&&!ctx.justice?.isHeld?.(n.id);
function open(M,place,h){
  const {ctx,U}=M;
  if(!venues.has(place)||!U.placePos(place)||ctx.town.society.isClosed(place)||
    ctx.npcs.fireClosed?.(place)||U.weather()==='storm')return false;
  return OUTDOOR.has(place)?!U.wet():[h,h+1.2].every(t=>isOpen(place,t,U.wd()===6,U.wd()));
}
function skip(M,e,text,source){
  const t=e.tradition,d=M.U.day();
  if(t.state==='ended')return;
  t.nextDay=d+((t.weekday-M.U.wd()+7)%7||7);
  t.state=++t.misses>=3?'dormant':t.count?'kept':'wish';
  M.note(e,t.state==='dormant'?'dormant':'postponed',text,source);
}
export function startRitual(M,a,b,out){
  const {U}=M;
  if(!venues.has(out[0].place)||[a,b].some(n=>M.list(n).some(e=>e.person===(n===a?b:a).id&&e.tradition)))return;
  const ranked=[a,b].map((n,i)=>({n,p:i?a:b,e:out[i]})).sort((x,y)=>y.e.meaning-x.e.meaning);
  for(const {n,p,e} of ranked){
    if(!safe(M,n,p,e)||e.meaning<41||U.aff(n.id,p.id)<15||M.list(n).filter(hasPlans).length>=2)continue;
    const hour=clamp(Math.round(U.hour()*2)/2,10.5,21);
    e.tradition={host:n.id,state:'wish',count:0,misses:0,hour,weekday:U.wd(),
      nextDay:U.day()+7,lastDay:U.day(),started:U.now()};
    M.note(e,'wish','I’d like another '+U.dayName(U.day())+' like that.');
    break;
  }
}
function propose(M,n,e){
  const {ctx,U}=M,t=e.tradition,h=U.hour(),p=U.npc(e.person);
  if(!M.live()||!t||t.host!==n.id||!['kept','wish'].includes(t.state)||U.day()<t.nextDay||
    t.weekday!==U.wd()||h<t.hour-6||h>t.hour-.9||!safe(M,n,p,e)||!available(ctx,n)||
    !canWrite(ctx,n)||U.aff(n.id,p.id)<0||M.pending.length>=8||
    M.pending.some(q=>q.host===n.id||q.to===n.id||q.host===p.id&&q.to===n.id))return;
  const start=[t.hour,t.hour-1,t.hour+1].find(s=>s>=h+1.25&&s<=21.5&&
    open(M,e.place,s)&&free(ctx,n,s));
  if(!start)return;
  const stressed=n.needs?.stress>.7||n.needs?.energy<.28;
  const fondness=e.lastRecall!=null&&e.lastRecall>U.now()-86400?8:0;
  const chance=clamp(10+e.meaning*.55+U.aff(n.id,p.id)*.45+U.social(n)*12+fondness+
    Math.min(t.count*3,12)-(stressed?40:0)-t.misses*9,5,93);
  const draw=hash([n.id,e.id,U.day(),'again'])%100;
  const fallback=draw<chance?'invite':draw>96&&t.misses?'end':'wait';
  const options={invite:'Invite them back today',wait:'Leave it for another week',end:'Let the custom end'};
  const query={options,fallback,instructions:'Consider returning to a familiar public place with a friend. No obligations. Ask first.',
    state:{meaning:e.meaning,previous_returns:t.count,under_strain:stressed,changed_time:start!==t.hour,
      recently_reminded:!!fondness,missed_opportunities:t.misses,mutual_consent_required:true}};
  return {n,p,e,start,t:U.now(),query};
}
function act(M,{n,p,e,start,query,answer}){
  const U=M.U,model=answer?.src==='jev'&&Object.hasOwn(query.options,answer.key);
  const key=model?answer.key:query.fallback,source=model?'jev':'local';
  if(key==='end'){M.note(e,'decision',query.options.end,source);M.retire(e);releaseGuest(M,e);return;}
  if(key==='wait'){skip(M,e,query.options.wait,source);return;}
  const q={host:n.id,to:p.id,id:'again/'+e.id+'/'+U.day(),episode:e.id,start,
    day:U.day(),place:e.place,until:U.at(U.day(),start-.5)};
  const line='Fancy going back to '+U.placeName(q.place)+' at '+fmtH(start)+' today? No pressure.';
  M.pending.push(q);
  sendRequest(M.ctx,q,n.id,p.id,line,'outing',q.until);
  e.tradition.state='proposed';M.note(e,'proposed',line,source);
  return true;
}
export function consider(M,n){
  if(!M.people.has(n.id))return;
  const {ctx,U}=M,queued=M.queued.get(n.id);
  if(queued){
    const q=propose(M,n,queued.e);
    if(!q||queued.n!==n||q.p!==queued.p||q.t<queued.t||q.t-queued.t>1200||q.start!==queued.start||
      M.get(n,q.e.id)!==queued.e||ctx.brain?.fastForward||JSON.stringify(q.query)!==JSON.stringify(queued.query)){
      M.queued.delete(n.id);return;
    }
    if(!queued.answer&&q.t-queued.t<1200)return;
    M.queued.delete(n.id);return act(M,queued);
  }
  for(const e of M.list(n)){
    const q=propose(M,n,e);
    if(!q)continue;
    if(M.calls>=4||ctx.brain?.fastForward||!ctx.life?.jev?.available||!ctx.npcs.choose||
        ctx.qp?.('townai','1')==='0')return act(M,q);
    M.calls++;M.queued.set(n.id,q);
    try{Promise.resolve(ctx.npcs.choose(n,'tradition',q.query)).then(x=>q.answer=x||{},()=>q.answer={});}
    catch{q.answer={};}
    return;
  }
}
function answer(M,q){
  const {ctx,U}=M,n=U.npc(q.host),p=U.npc(q.to),e=M.get(n,q.episode),other=M.get(p,q.episode);
  const stop=why=>{
    closeRequest(ctx,q);
    if(e?.tradition?.state==='proposed'){
      if(q.replied&&!q.yes){M.note(e,'unconfirmed',why);M.retire(e);}
      else skip(M,e,why);
    }
    return false;
  };
  const fail='We couldn’t confirm a time.';
  if(!e||e.tradition?.state!=='proposed'||!other||!safe(M,n,p,e)||q.day!==U.day())return stop(fail);
  const read=readRequest(ctx,q,q.replied?p.id:n.id,q.replied?n.id:p.id,'outing',q.until);
  if(read===undefined)return true;
  if(!read)return stop(fail);
  if(!q.replied){
    if(!canWrite(ctx,p,true))return true;
    const fond=U.aff(p.id,n.id);
    closeRequest(ctx,q);
    q.replied=true;
    q.yes=available(ctx,p)&&fond>=0&&p.needs?.energy>=.2&&!(p.needs?.stress>.85)&&
      free(ctx,p,q.start)&&open(M,q.place,q.start)&&
      hash([p.id,q.id,'answer'])%100<clamp(30+other.meaning*.5+fond*.55+U.social(p)*12,5,95);
    sendRequest(ctx,q,p.id,n.id,q.yes?'Yes, see you there at '+fmtH(q.start)+'.':'I’ll pass, thanks.','outing',q.until);
    M.note(other,q.yes?'reply':'declined',q.yes?'I said I’d like to go back.':'I decided against going back.');
    if(!q.yes)releaseGuest(M,e);
    return true;
  }
  if(!q.yes){closeRequest(ctx,q);M.note(e,'declined','They declined. I’ll leave it there.');M.retire(e);return false;}
  if(![n,p].every(x=>available(ctx,x)&&free(ctx,x,q.start))||!open(M,q.place,q.start))return stop(fail);
  closeRequest(ctx,q);
  const m={id:q.id,episode:e.id,day:q.day,place:q.place,start:q.start,event:'tradition',ids:[q.host,q.to],
    arrivals:[],routed:[],together:[],credited:false};
  ctx.town.society.state.sessions.push(m);
  e.tradition.state='agreed';
  other.tradition={...e.tradition};
  for(const x of [e,other])M.note(x,'agreed','We agreed to return at '+fmtH(m.start)+'.');
  return false;
}
export function progress(M){
  M.pending=M.pending.filter(q=>answer(M,q));
  for(const f of M.people.values())for(const e of f.entries){
    const t=e.tradition;
    if(!t||!['wish','kept'].includes(t.state)||t.nextDay>=M.U.day())continue;
    if(M.U.day()-t.nextDay>21)t.state='dormant';
    else skip(M,e,'That week passed without a plan.');
  }
}
export function validSession(M,m){
  const [n,p]=m.ids.map(id=>M.U.npc(id)),e=M.get(n,m.episode);
  return M.live()&&e?.tradition?.state==='agreed'&&M.get(p,m.episode)?.tradition?.state==='agreed'&&
    safe(M,n,p,e)&&open(M,m.place,m.start)&&[n,p].every(x=>available(M.ctx,x)&&
      (m.routed.includes(x.id)?x.plan?.some(b=>b.act==='town:outing'&&b.place===m.place&&b.e===m.start+1.5):
        free(M.ctx,x,m.start,m.id)));
}
export function finishRitual(M,m,met){
  for(const id of m.ids){
    const e=M.get(id,m.episode),t=e?.tradition;
    if(t?.state!=='agreed')continue;
    if(!met){skip(M,e,'We didn’t manage our return this time.');continue;}
    t.count++;t.misses=0;t.state='kept';t.lastDay=M.U.day();t.nextDay=t.lastDay+7;
    if(m.start!==t.hour){t.hour=m.start;M.note(e,'changed','We found a better time, '+fmtH(m.start)+'.');}
    M.recall(id,e.id,{cue:'return',text:'Back at '+M.U.placeName(m.place)+' with '+e.name+'.'});
    M.note(e,'kept','We made time for each other again.');
    M.ctx.town.attachment?.contact(M.U.npc(id),M.U.npc(e.person),{kind:'visit',place:m.place,id:m.id,quality:2});
  }
}
