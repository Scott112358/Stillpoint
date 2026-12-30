import { researchQuestion, researchReply, studyCurrent } from './research-talk.js';
import { setbackQuestion, setbackReply, setbackCurrent } from './setback-talk.js';
import { supportQuestion, supportReply, supportCurrent, streetThanks } from './support-talk.js';
import { attachmentQuestion, attachmentReply, attachmentCurrent } from './attachment-talk.js';
import { momentQuestion, momentReply, momentCurrent } from './moment-talk.js';
import { followUp } from '../minds/inquiry-effects.js';
import { declinedEnquiries, enquiryCurrent, inquiryReply, investigationQuery } from './inquiry-talk.js';
import { decide, mayDiscuss, options } from './disclosure.js';

export const askAround='What have you noticed lately?';
const news='What else have you heard?';
const follow=['How do you know?', 'Are you certain about that?', news];
const kinds={
  arcade:/\b(arcade|claw machine)\b/i,
  birds:/\bbirdwatching\b/i,
  seaside:/\b(seaside|seagulls?|stones?|pebbles?|skimming)\b/i,
  emergency:/\b(siren|emergency|fire engine|police car|ambulance)\b/i,
  farming:/\b(farm(?:s|ing|er)?|crops?|harvest|tractors?)\b/i,
  forestry:/\b(forestry|felling|woodcutting|sawmill|logging)\b/i,
  deliveries:/\b(deliver(?:y|ies)|shipments?)\b/i,
  building:/\b(building|construction|builders?)\b/i,
  planning:/\b(planning|development|permission)\b/i,
  housing:/\b(housing|tenants?|rent)\b/i,
  woodland:/\b(woodland|woods|forest)\b/i,
  fire:/\b(fire|flames?|smoke)\b/i,
  rescue:/\b(rescue|rescued|saved)\b/i,
  kindness:/\b(kindness|good deed|lost dog)\b/i,
  crime:/\b(crime|robbery)\b/i,
  quiz:/\b(quiz|quizzes)\b/i,
  football:/\b(football|match)\b/i,
  wedding:/\b(wedding|marriage)\b/i,
  fishing:/\b(fishing|caught a fish)\b/i,
  exercise:/\b(exercise|gym|running)\b/i,
  sketching:/\b(sketch(?:ing)?|drawing|art)\b/i,
  writing:/\b(writing|poem|poetry)\b/i,
  reading:/\b(reading)\b/i,
  darts:/\bdarts\b/i,
  study:/\b(study|studying)\b/i,
  gardening:/\b(gardening|garden)\b/i,
  weather:/\b(weather|rain(?:ing)?|storm|thunder|lightning|umbrella|shelter)\b/i,
  traffic:/\b(traffic|road|crash|near miss|horn|breakdown)\b/i,
  tram:/\b(tram|rail|train|railway|platform)\b/i,
  pets:/\b(pets?|dogs?|cats?)\b/i,
  wildlife:/\b(wildlife|animals?|birds?|ducks?|pigeons?|gulls?)\b/i,
  work:/\b(work|shift|job|payday|wages?)\b/i,
  trade:/\b(trade|trading|market|business)\b/i,
  election:/\b(vote|voting|election|hustings)\b/i,
  policy:/\b(policy|council)\b/i,
  project:/\b(projects?)\b/i,
  family:/\b(family|home life)\b/i,
  home:/\bat home\b/i,
  school:/\b(school|class)\b/i,
  care:/\b(care|caring|appointment)\b/i,
  health:/\b(health|illness|hospital|being ill)\b/i,
  friends:/\b(friends?|friendships?)\b/i,
  meeting:/\b(meeting|gathering)\b/i,
  music:/\b(music|piano|concert)\b/i,
  bells:/\b(bells?|ringing)\b/i,
  outing:/\b(outing|excursion)\b/i,
  library:/\b(library|books?|reading)\b/i,
  service:/\b(services?|customer service)\b/i,
  gift:/\b(gifts?|presents?)\b/i,
  bus:/\b(bus(?:es)?|bus stop|bus service)\b/i,
  theft:/\b(theft|thief|stole[n]?|steal(?:ing)?|robbed|pickpocket|nicked)\b/i,
  assault:/\b(hit|assault(?:ed)?|attack(?:ed)?|fight|punch(?:ed)?)\b/i,
  commotion:/\b(commotion|shout(?:ing)?|noise|rumpus)\b/i,
  shop:/\b(shop[s]?|stock|sold out|till|shelves)\b/i
};
const ask=/\b(?:(?:what|who|which|where) (?:did|have|do|could|can) you (?:hear[d]?|seen?|notice[d]?|witness(?:ed)?|observe[d]?)|(?:did|could|have|can) you (?:hear[d]?|seen?|notice[d]?|witness(?:ed)?)|(?:heard|seen|noticed) anything|any (?:news|rumours|gossip)|what happened (?:here|there|at|outside|in)|what (?:do you know|have you been told) about)\b/i;
const source=/^(?:and |but )?(?:how (?:do you know|did you (?:hear|find out)|can you be (?:certain|sure))|who (?:told you|said (?:so|that))|(?:did you|have you) (?:see|hear|seen|heard) (?:it|that) (?:for )?yourself|what(?:’s|'s| is) your source)\b/i;
const challenge=/^(?:but |no[,! ]+|hang on[,! ]+)?(?:are you (?:certain|sure)(?: about that)?|is that (?:really )?true|i (?:saw it myself|was there|don't believe you|heard (?:otherwise|different))|you(?:'re| are) lying|that(?:'s| is) (?:not|a lie)|did you lie|do you (?:still )?stand by that|you said (?:nothing happened|it was))\b/i;
const factual=/\b(?:what happened|what else|who (?:did|was|stole|hit)|anything (?:about|happen)|tell me about|heard about|know (?:who|anything)|what about|were you (?:there|involved)|was it you)\b/i;

const newest=(a,b)=>b.t-a.t||b.confidence-a.confidence;
export const asksForAccount=(ctx,n,text)=>!!(ctx.minds?.knowledge&&n&&text&&question(ctx,n,text,ctx.minds.knowledge));
const words=s=>s.toLowerCase().match(/[a-z]{3,}/g)||[];
function question(ctx,n,text,k){
  const moment=ctx.town?.memories&&momentQuestion(text);
  if(moment)return {moment};
  const attachment=ctx.town?.attachment&&attachmentQuestion(text);
  if(attachment)return {attachment};
  const support=ctx.town?.support&&supportQuestion(text);
  if(support)return {support};
  const setback=setbackQuestion(text);
  if(setback&&ctx.town?.agency)return {setback};
  const study=researchQuestion(text.trim());
  if(study)return {study};
  const inquiry=investigationQuery(text.trim());
  if(inquiry)return {inquiry};
  const input=text.trim().replace(/[’]/g,"'");
  const prior=k.told(n.id,'player').find(s=>!s.legacy);
  const more=/^what else have you (heard|seen)/i.test(input);
  const check=prior&&!more&&!n._topicMem&&(source.test(input)||challenge.test(input))&&
    !/\b(?:plan|meeting|order|meet|time|arrange|tomorrow|appointment|coming|bread|coffee|tea)\b/i.test(input);
  if(check){
    // Never turn a leading question or a repeated accusation into evidence.
    const dispute=prior.lie&&/\bi (?:saw it|was there)\b/i.test(input);
    const evidence=dispute&&k.list('player',{event:prior.event}).find(a=>
      a.mode==='seen'&&!a.partial&&!a.corrected&&a.version!==prior.version);
    return {event:prior.event,evidence,prior,personal:prior.version==='summary'||prior.reason==='privacy'};
  }
  const topics=Object.keys(kinds).filter(id=>kinds[id].test(input)),topic=topics[0];
  const personal=/^(?:how (?:are things|is it going|have things been)(?: with you| for you| at (?:work|home|school))?|how(?:'s| is) (?:your )?(?:family|work|school|home life)|anything on your mind)[?.! ]*$/i.test(input);
  if(personal)return {topic,personal,prior};
  if(!more&&!ask.test(input)&&!(topic&&factual.test(input)))return;
  if(/\b(?:999|ring (?:the )?police|call (?:the )?police|(?:call|send|need|get) (?:me )?(?:an |the )?ambulance|can you hear me|see my|see me|hear me|my order|our plans|our date)\b/i.test(input))return;
  return {topic,topics,more,prior};
}

// A question about lightning is not answered by having an umbrella.
// Match narrower claims against the words the resident could repeat.
const detail=[
  /\blightning\b/i,/\bthunder\b/i,/\bumbrella\b/i,/\bsirens?\b/i,/\bambulance\b/i,
  /\bfire engine\b/i,/\bhorn\b/i,/\b(?:crash(?:ed)?|collision|hit something)\b/i,
  /\btractors?\b/i,/\b(?:harvest\w*|picked|gathered)\b/i,/\b(?:sow\w*|plant(?:ed|ing))\b/i,
  /\bappointments?\b/i,/\b(?:operat(?:ion|ed)|surgery)\b/i,/\b(?:discharged|left hospital)\b/i,
  /\b(?:meeting|meetings)\b/i,/\bpiano\b/i,/\b(?:cats?|kittens?)\b/i,/\b(?:dogs?|puppies)\b/i,
  /\bducks?\b/i,/\bpigeons?\b/i,/\b(?:seagulls?|gulls?)\b/i
];
function find(ctx,n,k,text,q){
  const privateEvents=declinedEnquiries(ctx,n);
  const recent=k.list(n.id,{event:q.event}).filter(a=>!a.doubted&&!a.corrected&&!privateEvents.has(a.event));
  if(q.personal)return recent.filter(a=>a.summary&&a.private&&(!q.topic||a.topic===q.topic))
    .sort(newest)[0];
  const visible=recent.filter(mayDiscuss);
  if(q.event)return visible[0];
  const cue=words(text).filter(w=>!common.has(w));
  const requested=detail.filter(rx=>rx.test(text));
  const score=a=>words([a.topic,a.kind,a.place,a.private?'':a.text].join(' ')).filter(w=>cue.includes(w)).length;
  const match=a=>{
    if(!a.private&&requested.some(rx=>!rx.test(a.text)))return false;
    if(!q.topic)return !cue.length||score(a)>0;
    return q.topics.includes(a.topic)||a.kind==='stock'&&q.topic==='shop'||
      a.kind==='crime'&&q.topic==='crime'||a.topic==='library'&&q.topic==='reading';
  };
  return visible.filter(a=>match(a)&&(!a.private||q.topic)&&
    (!q.more||!k.told(n.id,'player',a.event).length)).sort((a,b)=>
      score(b)-score(a)||newest(a,b))[0];
}
const common=new Set(words('who what how why where when did have do can could you your seen see heard hear witness witnessed notice noticed observed observe know told find out about the here there this that anything anyone any strange odd unusual new happening happened has any news gossip rumour rumours around lately recently today earlier else was involved'));

const empty=()=>({say:'I can’t tell you anything reliable about that.',settled:true,interview:true,suggestions:[news]});
function prepare(n,to,a,reply,channel,q={}){
  const {event,version,t,source}=a;
  const statement={from:n.id,to,event,version,t,source,reply,channel};
  if(q.evidence)statement.challenge=q.evidence.version;
  return {say:reply.quote,settled:true,interview:true,statement,
    suggestions:reply.withheld?[news]:follow};
}

// May be asked on any channel. Looking something up and choosing an answer
// are read-only. No transfer until the channel actually delivers the words.
export function interview(ctx,n,text,channel='face'){
  const k=ctx.minds?.knowledge;
  if(!k||!n||!text)return;
  const q=question(ctx,n,text,k);
  if(!q)return;
  if(q.moment)return momentReply(ctx,n,q.moment,text,channel);
  if(q.attachment)return attachmentReply(ctx,n,q.attachment,text,channel);
  if(q.support)return supportReply(ctx,n,q.support,text,channel);
  if(q.setback)return setbackReply(ctx,n,q.setback,text,channel);
  if(q.study)return researchReply(ctx,n,q.study,text,channel);
  const process=q.inquiry&&inquiryReply(ctx,n,q.inquiry,text,channel);
  if(process&&!process.account)return process;
  const a=process?.account||find(ctx,n,k,text,q);
  if(!a)return empty();
  const choices=options(ctx,n,'player',a,q);
  if(!choices.length)return empty();
  return decide(ctx,n,'player',choices,channel,text).then(reply=>{
    const out=prepare(n,'player',a,reply,channel,q);
    if(process?.tag)out.enquiry={...process.tag,result:true,quote:out.say};
    return out;
  });
}

function original(k,s){
  return k.list(s.from,{event:s.event}).find(a=>!a.corrected&&a.version===s.version&&
    a.source===s.source&&a.t===s.t);
}
export function stillCurrent(ctx,out){
  if(!momentCurrent(ctx,out))return false;
  if(!attachmentCurrent(ctx,out))return false;
  if(!supportCurrent(ctx,out))return false;
  if(!setbackCurrent(ctx,out))return false;
  if(!studyCurrent(ctx,out)||!enquiryCurrent(ctx,out))return false;
  const s=out?.statement;
  if(!s)return true;
  const k=ctx.minds?.knowledge;
  if(!k||out.say!==s.reply.quote)return false;
  const a=original(k,s);
  if(!a)return false;
  const evidence=s.challenge&&k.list('player',{event:s.event}).some(x=>
    !x.corrected&&!x.partial&&x.mode==='seen'&&x.version===s.challenge);
  if(s.challenge&&!evidence)return false;
  const n=ctx.npcs?.get?.(s.from);
  if(!n||n.despawned||n.life?.dead)return false;
  if(s.to==='player'&&declinedEnquiries(ctx,n).has(s.event))return false;
  // A text may have been queued before a correction arrived by phone.
  const canSay=options(ctx,n,s.to,a,{evidence,personal:s.reply.choice==='summary'||s.reply.reason==='privacy',
    challenge:s.reply.reason==='challenge'});
  return canSay.some(o=>o.quote===s.reply.quote&&o.choice===s.reply.choice);
}
export function spoken(ctx,out){
  if(!momentCurrent(ctx,out,true))return;
  if(!attachmentCurrent(ctx,out,true))return;
  if(!supportCurrent(ctx,out,true))return;
  if(!setbackCurrent(ctx,out,true))return;
  if(!studyCurrent(ctx,out,true)||!enquiryCurrent(ctx,out,true))return;
  const s=out?.statement;
  if(!s||out.say!==s.reply.quote)return;
  const k=ctx.minds.knowledge, a=original(k,s);
  if(!a)return;
  if(s.challenge)k.record(s.from,{event:s.event,topic:a.topic,version:s.challenge,
    text:'The visitor said they were there and disputed my account.',mode:'heard',
    source:'player',channel:s.channel,private:true});
  k.tell(s.from,s.to,a,{...s.reply,channel:s.channel});
  return !!(s.reply.corrects||s.reply.reason==='challenge'||k.doubts(s.to,s.from,s.event));
}

export function canFinish(sys,c,out){
  const {a,b}=c;
  if([a,b].some(n=>n.chat!==c||n.talkingToPlayer||n.despawned||n.life?.dead||
    n.life?.collapsed||n.hidden||n.carried)||!stillCurrent(sys.ctx,out))return false;
  const bench=a.bench?.benchIndex;
  return bench!=null&&bench===b.bench?.benchIndex||
    sys.walker.fix?.clear?.(a.position.x,a.position.z,b.position.x,b.position.z)!==false;
}
// A hearer can query the original teller next time they meet. Only a
// conflicting direct account is offered as a correction, never a rumour.
function offer(ctx,n,other){
  const k=ctx.minds?.knowledge;
  if(!k)return;
  const recent=k.list(n.id).filter(a=>mayDiscuss(a)&&!a.private&&a.chain.length<8&&
    !a.chain.includes(other.id)&&!a.doubted&&a.version!=='withdrawn');
  const update=followUp(ctx,n,other);
  const rank=a=>a.conflict?3:a.kind==='crime'?2:
    a.event===update?.event&&a.version===update.version&&a.source==='self'?1.5:a.kind==='stock'||a.everyday?0:1;
  recent.sort((a,b)=>rank(b)-rank(a)||newest(a,b));
  for(const a of recent){
    const last=k.told(n.id,other.id,a.event)[0];
    const challenge=a.mode==='seen'&&!a.partial&&k.doubts(n.id,other.id,a.event);
    if(last&&(last.withheld||last.version===a.version&&(!challenge||last.reason==='challenge')||
      last.lie&&!last.challenged))continue;
    if(!challenge&&(a.conflict&&a.mode!=='seen'||a.confidence<.38))continue;
    const choices=options(ctx,n,other.id,a,{challenge});
    if(!choices.length||choices[0].withheld&&choices.length===1)continue;
    return {n,other,a,choices};
  }
}
export function streetReport(ctx,a,b,live){
  const thanks=streetThanks(ctx,a,b);
  if(thanks)return thanks;
  const match=offer(ctx,a,b)||offer(ctx,b,a);
  if(!match)return;
  const {n,other,a:account,choices}=match;
  const line=reply=>{
    // If they decide to stay quiet in casual conversation, no one hears a claim.
    if(reply.withheld)return null;
    const out=prepare(n,other.id,account,reply,'street');
    return [n,out.say,{report:out}];
  };
  if(live&&choices.length>1)return decide(ctx,n,other.id,choices,'street').then(line);
  return line(choices[0]);
}

// The off-camera social simulation selected this speaker for a real chat.
// Never turn a planned activity or the other person's diary into a meeting.
export function localReport(ctx,n,other,place){
  const k=ctx.minds?.knowledge;
  if(!k||ctx.time.paused||ctx.time.hold||!place||n===other)return false;
  for(const p of [n,other]){
    if(p.at!==place||p.talkingToPlayer||p.chatWith||p.chat||p.carried||p.onBus||p.driving||
      p.life?.dead||p.life?.collapsed||p.life?.hospital||p.life?.holiday?.away||p.departed||p.despawned||
      p.animMode==='sleep'||p.goalBlock?.kind==='sleep')return false;
  }
  const home=n.inside&&other.inside&&n.hidden&&other.hidden&&(place===n.home||place===other.home);
  if(!home&&!ctx.awareness?.canSee?.(n,other,null,3))return false;
  const match=offer(ctx,n,other),reply=match?.choices[0];
  if(!reply||reply.withheld)return false;
  const {a}=match;
  if(a.kind==='stock' && (a.mode!=='seen'||ctx.time.worldSeconds-a.t>7200))return false;
  const heard=k.tell(n.id,other.id,a,{...reply,channel:'gossip'});
  if(heard&&!home)ctx.town?.agency?.curiosity?.conversation(other,n);
  return true;
}
