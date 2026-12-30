import { hash } from './util.js';
import { closeRequest, contactable, readRequest, sendRequest } from './persistence-contact.js';

const ready=(care,n)=>care.ready(n)&&!n.departed&&!n.onPhone&&!n.chatWith&&!n.talkingToPlayer&&
  !n.life.collapsed&&!n.life.hospital&&!n.override&&!n.driving&&!n.carried&&!care.U.asleep(n);
const terms=(care,n)=>care.U.balance(n.id)<20&&!care.data.loans.some(l=>l.id===n.id);
const willingToAsk=(care,n,other)=>care.U.aff(n.id,other.id)>=12&&
  hash(['reach',n.id,other.id,care.U.day()])%100<60+care.U.aff(n.id,other.id)+
    care.s.ctx.town.support.trust(n,other)-(care.U.has(n,['proud','guarded'])?20:0);
const current=(care,n,v)=>care.data.requests.find(r=>
  r.id===v.person&&r.contact?.helper===n.id&&r.contact.id===v.id);

// First the affected person asks a known friend. No one can inspect the
// other household's finances to select a lender. A personal request is
// optional, never broadcasting the underlying event to the contact list.
function start(care,r,n){
  const {U}=care,{ctx}=care.s,s=ctx.town.support;
  if(!ready(care,n)||n.age<18)return false;
  const rank=p=>U.aff(n.id,p.id)+s.trust(n,p);
  const friend=(ctx.phones?.contacts?.(n.id)||[]).map(c=>U.npc(c.id))
    .filter(p=>p&&p.id!==r.offender&&contactable(ctx,n,p)&&willingToAsk(care,n,p))
    .sort((a,b)=>rank(b)-rank(a))[0];
  if(!friend)return true;
  const loan=terms(care,n);
  const q=r.contact={id:['after',n.id,r.day,friend.id].join('/'),helper:friend.id,
    day:U.day(),until:U.now()+8*3600,loan};
  sendRequest(ctx,q,n.id,friend.id,loan?
    'I’ve had a rough day. Could I borrow £6 for three days? A chat would also help.':
    'I’ve had a rough day. Could you check in when you have a moment?','support',q.until);
  return false;
}

export function reachOut(care,r){
  const {U}=care,{ctx}=care.s,s=ctx.town.support,n=U.npc(r.id),q=r.contact;
  if(!q)return start(care,r,n);
  if(q.complete)return true;
  const helper=U.npc(q.helper),v=s.needs(helper).find(x=>x.id===q.id);
  if(!contactable(ctx,n,helper)||v?.closed!=null||U.now()>=q.until||r.day+5<U.day()){
    closeRequest(ctx,q);
    if(v)s.close(helper,v.id,'expired','We didn’t manage to make contact.');
    return true;
  }
  if(q.shared&&!q.replied)return !v;
  const read=readRequest(ctx,q,q.replied?helper.id:n.id,q.replied?n.id:helper.id,'support',q.until);
  if(read===undefined||read&&!ready(care,q.replied?n:helper))return false;
  closeRequest(ctx,q);
  if(!read)return true;
  if(!q.replied){
    q.shared=true;
    s.request({id:q.id,from:n,to:helper,kind:'aftercare',essential:true});
    return !s.need({id:q.id,knownBy:helper,person:n,kind:'aftercare',until:q.until,
      text:'They asked me for support after a difficult day.'});
  }
  if(!v||v.state!=='started')return true;
  record(care,n,helper,q,0);
  return true;
}

export function careChoices(ctx,n,v){
  const care=ctx.town.society?.aftercare;
  if(!care)return [];
  const r=current(care,n,v),p=care.U.npc(v.person);
  if(!r?.contact.shared||r.contact.replied||!contactable(ctx,p,n)||!ready(care,n)||
    r.offender===n.id||care.U.aff(n.id,p.id)<0||care.data.last['help/'+n.id]===care.U.day())return [];
  const options=[{action:'check',label:'Send a personal note of encouragement.'}];
  if(r.contact.loan&&care.U.balance(n.id)>=32&&!care.data.loans.some(l=>l.friend===n.id)){
    const generous=care.U.has(n,['kind','generous'])||care.U.aff(n.id,p.id)>=30;
    const lend={action:'lend',label:'Lend the requested £6 for three days, keeping enough for myself.'};
    if(generous&&!care.U.has(n,'frugal'))options.unshift(lend);
    else options.push(lend);
  }
  return options;
}

export function respondToContact(ctx,n,v,key){
  const care=ctx.town.society.aftercare,U=care.U,p=U.npc(v.person);
  const refused={state:'blocked',text:'The opportunity passed.'};
  if(!careChoices(ctx,n,v).some(x=>x.action===key))return refused;
  const r=current(care,n,v),q=r.contact;
  if(key==='lend'){
    if(!terms(care,p)||!care.ready(p)||U.pay(n.id,p.id,6,'Agreed three-day loan')!==6)return refused;
    care.data.loans.push({id:p.id,friend:n.id,amount:6,due:U.day()+3,reason:'a difficult day',agreed:true});
    record(care,p,n,q,6);
    return {state:'done',text:'Sent the agreed loan.'};
  }
  q.replied=true;
  sendRequest(ctx,q,n.id,p.id,'I’m sorry things are hard. I’m thinking of you. No need to reply.','support',q.until);
  return {state:'started',text:'I sent a note of encouragement.'};
}

function record(care,n,f,q,amount){
  const {U}=care,ctx=care.s.ctx,what=amount?'lent £6 for three days to ':'checked in on ';
  q.complete=true;care.data.last['help/'+f.id]=U.day();
  ctx.town.support.give({id:'received/'+q.id,kind:'aftercare',from:f,to:n,needId:q.id,
    ...(amount?{amount,noObligation:true}:{}),text:amount?'Lent £6 for three days.':'Sent a note of encouragement.'});
  U.bond(n.id,f.id,amount?6:4);
  if(n.needs)n.needs.stress=Math.max(0,(n.needs.stress||0)-.12);
  care.s.record('support',f.name+' '+what+n.name+'.',[n.id,f.id],null,true);
  care.inspire(f.id,'friend','I want to make time for the people I care about.');
}
