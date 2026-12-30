import { finding, inquiries } from '../minds/inquiry-effects.js';
import { decide } from './disclosure.js';

export const curious='Anything you’re curious about?';
const outcome='What did you find out?';
const asksResult=/^(?:and |so )?(?:what (?:did you find out|have you found out|did you learn|did you discover)|did you find (?:anything|out)|what (?:did|does) your (?:check|investigation) (?:show|turn up))[?.! ]*$/i;
const asksProcess=/^(?:and |so )?(?:anything you(?:’re|'re| are) curious about|what (?:are you|were you) (?:curious about|checking|looking into|investigating)|what made you curious|why (?:are you (?:checking|investigating)|did you (?:check|ask|look into))(?: that| it)?|how did you check(?: that| it)?|did you (?:check|investigate|look into) (?:that|it)|how(?:’s|'s| is) (?:your|the) investigation going)[?.! ]*$/i;
export const investigationQuery=text=>asksResult.test(text)?'result':asksProcess.test(text)?'process':null;
const cue=/\b(?:curious|investigat\w*|following up|looking into|check(?:ing|ed)? (?:that|it|the price)|find out|found out)\b/i;

function current(ctx,n){
  const j=ctx.town?.agency?.of?.(n.id)?.inquiry;
  if(!j||!(n.age>=18)||n.departed||n.despawned||n.life?.dead)return;
  const age=ctx.time.worldSeconds-(j.finished??j.started);
  if(age>=0&&age<=2*86400)return j;
}

// No raw rumours, unsent dialogue, places, names or opponent's notes. Only
// the ordinary interview path below can actually transfer an account.
function details(ctx,n,j){
  const a=finding(ctx,n,j);
  if(j.status==='passed')return 'I decided to leave it alone.';
  if(j.status==='considering')return 'I’m still deciding whether it’s worth checking.';
  if(j.status==='travelling')return 'I’m on my way to check something. I don’t know the answer yet.';
  if(j.status==='deferred')return 'I’ve put it off for now. I’d like to check when I get a chance.';
  if(a?.corrects&&a.mode==='heard')return 'Someone gave me a correction. I heard it second-hand.';
  if(a?.conflict||j.result?.state==='conflict')return 'I checked, but the accounts don’t agree.';
  if(a?.mode==='seen')return a.kind==='inspection'&&a.price>0?
    'I checked a price myself. That only tells me what was on the shelf at the time.':
    'I had a look for myself. I can only say what I saw then.';
  if(a?.mode==='heard')return 'I asked around. I’m going on what I was told.';
  if(j.result?.state==='declined')return 'I asked, but they didn’t want to talk about it.';
  return 'I haven’t got a reliable answer.';
}

// Use only known reasons, never arbitrary text from a saved lead.
const reasons=new Set(['That might affect my work.','That’s something I’m interested in.',
  'It could change my plans.','I only caught part of it.','I’m unsure about the source.',
  'A look around can’t settle that story.',
  'I noticed something worth a closer look.','I’d like to check before relying on that.']);
const summary=(ctx,n,j)=>(reasons.has(j.reason)?j.reason+' ':'')+details(ctx,n,j);
const silent=(n,j)=>n.relationshipWithPlayer<0||j.keptPrivate===true;

export function declinedEnquiries(ctx,n){
  const events=new Set();
  for(const j of inquiries(ctx,n.id))if(j.keptPrivate){
    events.add(j.event);
    if(j.result?.event)events.add(j.result.event);
    if(j.initial?.event)events.add(j.initial.event);
  }
  return events;
}

export function enquiryCurrent(ctx,out,delivered=false){
  const e=out?.enquiry;
  if(!e)return true;
  const n=ctx.npcs?.get?.(e.id),j=n&&current(ctx,n);
  if(!j||j.event!==e.event||j.started!==e.started||out.say!==e.quote)return false;
  if(e.declined){
    if(delivered)j.keptPrivate=true;
    return true;
  }
  return !silent(n,j)&&(e.result?finding(ctx,n,j)?.event===out.statement?.event:
    summary(ctx,n,j)===e.quote);
}

export function inquiryContext(ctx,n,text){
  if(!cue.test(text)||n.relationshipWithPlayer<0)return '';
  const j=current(ctx,n);
  if(!j||silent(n,j))return '';
  return 'YOUR OWN ENQUIRY. '+summary(ctx,n,j)+' Keep the details private here. Never supply names, locations, amounts or conclusions.';
}

export function inquiryReply(ctx,n,query,text,channel){
  const j=current(ctx,n);
  const pass=say=>({say,settled:true,interview:true,suggestions:['What have you noticed lately?']});
  if(!j)return pass('Nothing I can tell you about just now.');
  const quiet={choice:'decline',reason:'discretion',quote:'I’d rather keep that to myself.'};
  if(silent(n,j))return pass(quiet.quote);
  const tag={id:n.id,event:j.event,started:j.started};
  if(query==='result'){
    const account=finding(ctx,n,j);
    return account?{account,tag}:pass('I can’t give you a reliable answer to that.');
  }
  const brief={choice:'share',reason:'explain my own decision',quote:summary(ctx,n,j)};
  const shy=n.traits?.includes('shy')&&n.relationshipWithPlayer<20;
  const options=shy?[quiet,brief]:[brief,quiet];
  return decide(ctx,n,'player',options,channel,text).then(reply=>{
    if(j!==current(ctx,n)||summary(ctx,n,j)!==brief.quote||silent(n,j))return pass(quiet.quote);
    const out=pass(reply.quote);
    out.enquiry={...tag,quote:out.say,declined:reply===quiet};
    if(reply===brief&&finding(ctx,n,j))out.suggestions.unshift(outcome);
    return out;
  });
}
