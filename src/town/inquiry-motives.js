import { inclination } from '../generations/development.js';
import { leads, rumourAccounts } from '../minds/investigate.js';
import { DAY, hash } from './util.js';

const interests={
  reading:/library|study|reading|writing|policy|election|planning/,
  art:/culture|music|sketching|seaside|wildlife|woodland/,
  sport:/exercise|football|darts|fishing|park|promenade/,
  care:/missing|street|emergency|pets|service|shortage|wildlife/
};
const curious=n=>['logical','philosophical','curious'].includes(n.persona?.outlook)||
  n.traits?.some(t=>['nosy','sceptical','careful','bookish'].includes(t));
const origin=(a,n)=>a.chain?.at(-1)||n.id;
const basis=a=>a.mode==='inferred'?'inference':a.source!=='self'?'report':
  a.mode==='heard'?'sound':a.partial?'glimpse':'direct';
const eligible=a=>a.event&&!a.private&&!a.corrected&&!a.investigated&&
  !['resolved','withdrawn','summary'].includes(a.version);
function accounts(ctx,n,event){
  const rows=ctx.minds.knowledge.list(n.id,{event});
  if(!event||event.startsWith('rumour/'))rows.push(...rumourAccounts(ctx,n));
  return rows.filter(a=>eligible(a)&&(!event||event===a.event));
}
export function recall(ctx,n,j){
  return accounts(ctx,n,j.event).find(a=>a.version===j.version&&origin(a,n)===j.origin);
}
function relation(n,id){
  const r=n.rel?.get?.(id);
  const aff=id==='player'?n.relationshipWithPlayer:r?.aff;
  return aff<0?'uneasy':aff>22||r?.fam>.6||['family','partner'].includes(r?.kind)?'close':'unfamiliar';
}
function importance(ctx,n,a){
  const now=ctx.time.worldSeconds,age=now-(a.t??now);
  if(age<0||age>2*DAY)return;
  const topic=[a.kind,a.topic,a.place,a.version].join(' ');
  const interest=interests[inclination(n)]?.test(topic)||n.life?.hobbies?.includes(a.topic);
  const own=a.place&&a.place===n.workPlace;
  const publicInterest=a.kind==='rumour'&&a.place&&ctx.econ?.shops?.[a.place]?.player&&
    (['reporter','newsagent','journalist','banker'].includes(n.jobKey)||ctx.econ.ventures?.localFirms?.()
      .some(f=>f.owner===n.id&&['paper','investor'].includes(f.kind)));
  const friend=a.about?.some(id=>relation(n,id)==='close');
  const relevant=interest||own||friend||publicInterest;
  const uneasy=relation(n,a.source)==='uneasy';
  const high=a.intent==='verify'||a.kind==='rumour'||/missing|shortage|soldout|damage|closed/.test(topic);
  const doubt=a.conflict||a.doubted;
  const direct=basis(a)==='direct';
  const surprise=hash(n.id+'?'+a.event)%100;
  if(a.kind==='stock'&&a.role==='counter'&&a.version==='available'&&!doubt&&surprise>18)return;
  if(direct&&!high&&!relevant&&!doubt&&surprise>(curious(n)?34:12))return;
  const score=(doubt?5:high?3:!direct?1.5:0)+(relevant?2:0)+(curious(n)?1.2:0)+
    (uneasy ? .6 : 0)+Math.abs(a.valence||0)+(a.partial ? .55 : 0)+
    (1-(a.confidence??.55))+(a.corroborated&&!doubt?-1:0)-age/DAY+surprise/200;
  const reason=doubt?'The accounts don’t agree.':own?'That might affect my work.':
    publicInterest?'I need more than shop gossip to rely on at work.':
    friend?'Someone close to me could be affected.':interest?'That’s something I’m interested in.':
    high?'It could change my plans.':a.partial?'I only caught part of it.':
    uneasy?'I’m unsure about the source.':direct?'I noticed something worth a closer look.':
    'I’d like to check before relying on that.';
  return {score,reason,basis:basis(a),origin:origin(a,n),trigger:a.source,trust:relation(n,a.source)};
}
export function routes(ctx,n,a,previous){
  const social=n.persona?.social==='extrovert'||n.traits?.includes('chatty');
  const weight=l=>(l.target&&relation(n,l.target)==='close'?2:0)+
    (l.method===(social?'ask':'look')?1:0)+(l.place&&l.place!==n.at?0:.5);
  const all=leads(ctx,n,a).filter(l=>l.question&&['ask','look'].includes(l.method)&&
    (!previous?.followup||l.method===previous.followup)&&
    !(l.target&&previous?.refused===l.target));
  const changed=l=>l.method!==previous?.method||l.target!==previous?.target||l.place!==previous?.place;
  return all.sort((a,b)=>Number(changed(b))-Number(changed(a))||weight(b)-weight(a));
}
export function question(ctx,n,r,feasible=()=>true){
  const recent=[r.inquiry,...(r.inquiries||[])].filter(Boolean);
  const options=[];
  for(const a of accounts(ctx,n)){
    if(recent.some(old=>old.event===a.event))continue;
    const motive=importance(ctx,n,a);
    if(motive)options.push({a,motive});
  }
  for(const {a,motive} of options.sort((a,b)=>b.motive.score-a.motive.score)){
    const choices=routes(ctx,n,a).filter(l=>feasible(l,a));
    if(!choices.length)continue;
    const {event,topic,kind,version}=a;
    return {job:{event,topic,kind,version,...motive,started:ctx.time.worldSeconds,
      ...(kind==='rumour'?{claim:a.text.slice(0,180)}:{}),
      status:'considering',source:'local',attempts:0,history:[]},choices};
  }
}

export function decision(n,j,available,minutes){
  const options={};
  for(const l of available)options[l.method]??=l.method==='ask'?
    'Ask a person who may know, respecting a refusal':'Go and look for a clue myself';
  options.defer='Leave the question for a better time';
  options.pass='Let it go and carry on with my day';
  const ration=hash([n.id,j.event,j.attempts])%100;
  const stress=(n.needs?.stress||0)>.65;
  const pursue=available.length&&j.score+(j.attempts ? .7 : 0)-(stress?1:0)>.9+ration/32;
  const fallback=pursue?available[0].method:!j.deferred&&(j.score>2||ration<32)?'defer':'pass';
  return {options,fallback,instructions:'Is this personal question worth following up? Treat it as uncertain. Choose only for yourself.',
    state:{question:j.question,basis:j.basis,reason:j.reason,
      ...(j.basis==='report'?{relationship_to_source:j.trust}:{}),minutes_free:minutes,previous_attempts:j.attempts}};
}
