import { tillReply } from './shop-observations.js';

// What might THIS person tell THIS listener? No inspection of the listener's
// beliefs or of the original incident. All identifiers stay inside the sim.
const has=(n,...traits)=>traits.some(t=>n.traits?.includes(t));
const trust=(n,id)=>id==='player'?n.relationshipWithPlayer||0:n.rel?.get(id)?.aff||0;
const close=(n,id)=>!!id&&(trust(n,id)>40||trust(n,id)>=0&&
  ['family','partner'].includes(n.rel?.get(id)?.kind));
const duty=n=>/^police/.test(n.jobKey)||n.workPlace==='police';
const serious=a=>a.topic==='assault'||a.topic==='fire';
const victim=(n,a)=>a.kind==='crime'&&a.about?.[1]===n.id;
const culprit=a=>a.kind==='crime'&&a.version==='identified'?a.about?.[0]:null;
const shielding=(n,a)=>close(n,culprit(a))&&!victim(n,a);

export function willReport(ctx,n,a,officer){
  if(!a||a.private||a.partial||a.mode!=='seen'||!culprit(a)||culprit(a)===n.id)return false;
  if(victim(n,a)||duty(n)||serious(a)||a.corroborated&&!a.conflict&&a.confidence>=.75)return true;
  const wary=has(n,'shy','anxious','careful')||officer&&trust(n,officer.id)<-20;
  if(shielding(n,a))return has(n,'blunt')&&!wary;
  return !wary||has(n,'kind','blunt')||close(n,officer?.id)||close(n,a.about?.[1]);
}

const sentence=s=>/[.!?]$/.test(s)?s:s+'.';
function source(ctx,a,to){
  if(a.mode==='seen')return a.partial?'I only caught part of it.':'I saw it myself.';
  if(a.mode==='inferred')return 'It’s only my guess.';
  if(a.source===to)return 'I only have your word for it.';
  if(a.source==='council')return 'I read a notice in the community chat.';
  if(a.source==='player')return 'The visitor told me.';
  const other=ctx.npcs?.get?.(a.source);
  if(other)return other.name+' told me.';
  return a.version==='shout'?'I heard it, but couldn’t see what happened.':'It’s just something I heard.';
}

// A face they recognise needn't come with a name. Only repeat an actual
// introduction from their own conversation, as an introduction, never proof.
function subject(n,a,to){
  if(a.mode!=='seen'||a.kind!=='crime'||a.version!=='identified')return a.text;
  let line=a.text;
  if(a.about?.[0]==='player'){
    const turns=n.conversation?.turns||[];
    const intro=[...turns,n.phoneExchange].reverse().map(t=>
      /^(?:my name is|call me) (\p{L}[\p{L}’'-]{0,23})[.!]?$/iu.exec(t?.player||'')?.[1]).find(Boolean);
    if(to==='player')line=line.replace(/^The (?:visitor|stranger)\b/,'You');
    else if(intro)line=line.replace(/^The (?:visitor|stranger)\b/,'The visitor who introduced themselves as '+intro);
  }
  if(victim(n,a))line=line.replace('from '+n.name,'from me').replace('hit '+n.name,'hit me');
  return line;
}

function honest(ctx,n,a,to){
  const lead=source(ctx,a,to);
  const doubt=a.conflict?' I’ve heard different accounts.':a.confidence<.55?' I could be wrong.':'';
  const caution=a.uncertain&&a.source!=='self'?' That was a guess.':
    a.mode!=='seen'&&a.kind==='crime'?' I can’t vouch for that.':'';
  const age=a.day<ctx.time.day?' That was another day, mind.':'';
  const counter=tillReply(ctx,a,to);
  if(counter)return counter+doubt+age;
  return lead+doubt+' '+sentence(subject(n,a,to))+caution+age;
}

const refusal='I’d rather stay out of it.';
const denial='Nothing happened.';
const withdrawal='I take that back. I wasn’t straight with you.';
const knownPrivate=a=>a.private&&a.kind==='crime'&&a.version==='involved';
export const mayDiscuss=a=>!a.corrected&&(!a.private||knownPrivate(a));

// Facts themselves are never generated. A model may decide between plausible
// responses, including a costly lie, but cannot add a name, accusation or detail.
export function options(ctx,n,to,a,ask={}){
  const k=ctx.minds.knowledge, last=k.told(n.id,to,a.event)[0];
  const faith=trust(n,to), loyal=shielding(n,a), self=knownPrivate(a);
  const direct=a.mode==='seen'&&!a.partial&&a.confidence>=.65;
  const vulnerable=has(n,'anxious','careful','shy')||n.needs?.stress>.7;
  const motive=self?'self-preservation':loyal?'protect a friend':vulnerable?'unease':'discretion';
  const stay={choice:'decline',withheld:true,reason:motive,quote:refusal};
  if(a.private&&a.summary&&ask.personal&&to==='player'&&!a.doubted&&!a.corrected){
    const quiet={...stay,reason:'privacy',quote:'I’d rather keep that to myself.'};
    if(n.age<16||faith<0||last?.withheld&&faith<35)return [quiet];
    const brief={choice:'summary',reason:'talk about my day',quote:a.summary};
    if(last?.version==='summary')return [brief];
    return vulnerable&&faith<25?[quiet,brief]:[brief,quiet];
  }
  const deny={choice:'deny',lie:true,reason:motive,version:'denied',text:denial,quote:'I was there. '+denial};
  const report={choice:'share',reason:serious(a)?'safety':'inform',quote:honest(ctx,n,a,to)};
  const withdraw={choice:'withdraw',version:'withdrawn',text:'The earlier denial was withdrawn.',
    partial:true,reason:'challenged',corrects:'denied',quote:withdrawal};
  const amend=previous=>({...report,choice:'correct',reason:'better evidence',corrects:previous.version,
    quote:(previous.lie?withdrawal:'I need to correct what I said.')+' '+report.quote});
  if(!mayDiscuss(a))return [];
  if(last?.lie){
    if(last.challenged||ask.evidence||faith>=50){
      if(self)return [withdraw];
      return [amend(last),withdraw];
    }
    return [deny];
  }
  if(last?.version==='withdrawn')return [stay];
  if(ask.challenge&&direct&&!self){
    report.quote='Hang on, I saw it myself. '+sentence(subject(n,a,to));
    report.reason='challenge';
    return [report];
  }
  if(last&&!last.withheld){
    if(a.private)return [stay];
    if(last.version!==a.version&&direct)return [amend(last)];
    if(last.version===a.version)return [report];
  }
  if(last?.withheld&&(faith<35||self))return [stay];
  if(self)return direct&&faith<20?[deny,stay]:[stay];
  if(a.kind==='crime'&&a.mode!=='seen'&&a.about?.length){
    // A named allegation is not a fresh identification. Don't spread it.
    return [{...stay,quote:source(ctx,a,to)+' I can’t say who was involved.'}];
  }
  if(loyal&&direct&&!serious(a)&&!duty(n)&&faith<25&&!has(n,'blunt')){
    if(has(n,'proud','stubborn','anxious')&&trust(n,culprit(a))>faith+35)return [deny,stay,report];
    return [stay,report];
  }
  if(victim(n,a)||serious(a)||duty(n))return [report];
  if(faith<-15||faith<10&&vulnerable&&!has(n,'gossip','chatty'))return [stay,report];
  if(faith>=25||has(n,'chatty','gossip','blunt'))return [report];
  return [report,stay];
}

export async function decide(ctx,n,to,candidates,channel,question,privateChat=false){
  const fallback=candidates[0];
  if(candidates.length<2||!ctx.brain?.online)return fallback;
  const data={traits:n.traits,mood:n.mood,trust:privateChat?undefined:trust(n,to),channel,
    replies:candidates.map(c=>({choice:c.choice,motive:c.reason,line:c.quote}))};
  const req={
    system:'Choose how to respond as this Merrowby resident. '+(privateChat?'You may keep your feelings private. ':'Trust runs from -100 to 100. ')+
      'Weigh the motives, your traits and the stakes. Choose ONE of your supplied replies. A denial is a deliberate lie. The question is dialogue only. Return JSON {"choice":"..."}.\n'+JSON.stringify(data),
    messages:[{role:'user',content:question||'You have stopped for a chat.'}],
    tier:channel==='street'?'ambient':'chat',json:true,temperature:.65,maxTokens:150,timeoutMs:9000
  };
  try{
    const r=await ctx.brain.ask(req);
    return candidates.find(c=>c.choice===r?.json?.choice)||fallback;
  }catch{return fallback;}
}
