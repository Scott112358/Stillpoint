import { options } from '../npc/disclosure.js';
import { alert, contact, willing, present, subject, checkQuestion, inquiryPlace, look } from './inquiry-site.js';
export { inquiryPlace, inquiryPoint } from './inquiry-site.js';

export function rumourAccounts(ctx,n){return ctx.minds?.personalClaims?.(n.id)||[];}
const restricted=new Set(['health','family','housing','money','gift','tradeReceipt','care','crime','conversation','text']);
const safe=a=>!!a?.event&&!a.private&&!a.corrected&&!a.summary&&!restricted.has(a.kind)&&
  !restricted.has(a.topic)&&!['withdrawn','summary','involved'].includes(a.version);
const root=(n,a)=>a.chain?.at(-1)||n.id;
const fresh=(ctx,a)=>Number.isFinite(a.t)&&ctx.time.worldSeconds>=a.t&&ctx.time.worldSeconds-a.t<=2*86400;
const no=(text,state='unknown')=>({text,state});
// A witness could be anywhere at the venue, not necessarily by its till or pump.
const name=(ctx,place)=>ctx.layout?.place?.(place)?.name||ctx.econ?.shops?.[place]?.title||
  ctx.layout?.BUS_STOPS?.find(p=>p.id===place)?.name||'the site';
const knownSource=(ctx,n,a)=>a.source&&a.source!=='player'&&a.source!=='self'&&a.source!=='council'?
  ctx.npcs.get(a.source):null;
const legacy=a=>a.kind==='rumour'&&a.version==='claim'&&a.event.startsWith('rumour/');

export function leads(ctx,n,a){
  if(!safe(a)||!fresh(ctx,a)||a.investigated||!alert(ctx,n))return [];
  const routes=[],{place,item}=subject(ctx,a,n);
  if(a.kind==='stock'&&!item||place&&['shop','service','trade'].includes(a.topic)&&
     ctx.econ?.shops?.[place]&&!ctx.econ.shops[place].player)return [];
  const local=a.topic==='weather'||a.kind==='street';
  const question=checkQuestion(ctx,n,a,place,item);
  if(question)routes.push({method:'look',...(local?{local:true}:{place}),question});
  const source=knownSource(ctx,n,a);
  if(contact(ctx,n,source))routes.push({method:'ask',target:source.id,question:'Did you see that yourself?'});
  else if(!place&&!local&&(a.partial||a.mode!=='seen')&&ctx.time.worldSeconds-a.t<1800){
    const passer=ctx.npcs.list.find(p=>contact(ctx,n,p));
    if(passer)routes.push({method:'ask',target:passer.id,question:'Did you catch what happened?'});
  }
  if(inquiryPlace(ctx,place)&&!local&&a.topic!=='fire'&&!(a.kind==='stock'&&a.mode==='seen'&&a.version==='available')){
    const question=legacy(a)?'What can someone who works at '+name(ctx,place)+' tell me about that story?':
      'Has anyone at '+name(ctx,place)+' seen what happened?';
    routes.push({method:'ask',place,question});
  }
  return routes;
}

function saw(ctx,n,a){
  const view=look(ctx,n,a);
  if(!view?.text)return no('I couldn’t get a clear look.');
  const event=view.event||['check',view.place||view.topic,view.item||view.version,Math.floor(ctx.time.worldSeconds)].join('/');
  const row=view.event?view:ctx.minds.knowledge.record(n.id,{...view,event,mode:'seen',kind:'inspection',
    investigated:true,confidence:.96,everyday:true,channel:'enquiry',reaction:view.reason});
  if(!row)return no('I’ve already checked that.');
  return {state:row.corrects===a.version?'conflict':'observed',mode:'seen',source:'self',
    place:row.place,topic:row.topic,version:row.version,kind:row.kind,event:row.event,confidence:row.confidence,
    text:row.text,item:row.item,price:row.price,available:row.available,previousPrice:row.previousPrice,
    reason:view.reason||'I could check how things stood then. That leaves the earlier report open.'};
}

function choosePerson(ctx,n,job,a){
  if(job.target){
    const target=ctx.npcs.get(job.target);
    if(contact(ctx,n,target))return target;
    return;
  }
  if(!job.place||!present(ctx,n,job.place))return;
  // Choose by visible availability, never by looking through people's memories.
  const people=ctx.npcs.list.filter(p=>p.id!==job.refused&&contact(ctx,n,p));
  const staff=people.find(p=>p.at===job.place&&(p.workPlace===job.place||p.work===job.place));
  return staff||people.find(p=>p.id!==a.source)||people[0];
}

function ask(ctx,n,job,a){
  const person=choosePerson(ctx,n,job,a);
  if(!person)return no('There was nobody available to ask.');
  const source=person.id,k=ctx.minds.knowledge;
  const intro={source,question:job.question};
  const nothing={...intro,state:'unknown',text:person.first+' couldn’t help with that.',answer:'I can’t say.'};
  const decline={...intro,state:'declined',text:person.first+' preferred not to discuss it.',answer:'I’d rather stay out of it.'};
  if(!willing(person,n))return decline;
  if(legacy(a)){
    const reply=ctx.minds.checkClaim?.(n.id,source,a.event);
    if(!reply)return nothing;
    return {...intro,state:'conflict',mode:'heard',answer:reply.quote,version:reply.version,topic:reply.topic,
      place:reply.place,event:reply.event,kind:reply.kind,text:person.first+' said '+reply.text+'.',
      confidence:reply.confidence,reason:'Someone who works there corrected the story. I heard their explanation second-hand.'};
  }
  const b=k.list(source,{event:a.event}).find(b=>safe(b)&&!b.doubted&&fresh(ctx,b)&&!b.partial&&
    (!a.place||!b.place||b.place===a.place)&&(a.partial||b.topic===a.topic||b.corrects===a.version));
  if(!b)return nothing;
  const reply=options(ctx,person,n.id,b,{})[0];
  if(!reply||reply.lie)return decline;
  const heard=k.tell(source,n.id,b,{...reply,channel:'enquiry'});
  if(reply.withheld)return {...decline,answer:reply.quote};
  const line={...intro,answer:reply.quote};
  if(!heard){
    return {...line,state:'unknown',text:'I didn’t get independent evidence from '+person.first+'.',
      reason:'Another telling of the same story cannot confirm it.'};
  }
  const independent=root(n,a)!==root(n,heard);
  const confirmed=independent&&heard.version===a.version&&heard.corroborated&&
    !heard.uncertain&&!a.uncertain&&!a.partial&&!heard.conflict&&!heard.doubted;
  const conflict=heard.conflict||heard.corrects===a.version||heard.version!==a.version;
  return {...line,state:conflict?'conflict':confirmed?'confirmed':'unknown',mode:'heard',event:heard.event,
    version:heard.version,kind:heard.kind,topic:heard.topic,place:heard.place,confidence:heard.confidence,
    text:person.first+' said “'+reply.quote+'”',reason:conflict?'The accounts differ.':
      confirmed?'Two independent accounts agree.':'I still need independent evidence.'};
}

export function investigate(ctx,n,job){
  if(!alert(ctx,n))return no('This wasn’t a good time to check.');
  const pool=ctx.minds.knowledge.list(n.id,{event:job.event});
  if(job.event?.startsWith('rumour/'))pool.push(...rumourAccounts(ctx,n));
  const a=pool.find(m=>m.event===job.event&&m.version===job.version&&root(n,m)===job.origin&&safe(m));
  if(!a||!fresh(ctx,a)||job.started>ctx.time.worldSeconds)return no('The earlier lead had gone stale.','outdated');
  // On arrival check the intended destination against the resident's own
  // retained account. Never trust a previously planned route as evidence.
  const route=leads(ctx,n,a).find(l=>l.method===job.method&&l.place===job.place&&l.target===job.target);
  if(!route)return no('I couldn’t follow up that lead here.');
  return job.method==='look'?saw(ctx,n,a):ask(ctx,n,{...job,question:route.question},a);
}
