import { inView } from '../town/sight.js';

// Only intervene for a current location question or a positive direction
// about a resident. Leave arrangements, memories and unrelated chat alone.
const question=/\b(where(?:'s| is| are| can i find| do i find| would i find)|have you seen|can you see|looking for|which one(?:'s| is)|point me (?:to|towards)|what(?:'s| is) .{1,35} doing)\b/i;
const history=/\b(yesterday|last (week|night|month|time)|tomorrow|earlier|used to|ago|normally|usually|this morning|this afternoon|last saw|i saw|shall|going to|weekend)\b/i;
const decline=/\b(won't|not telling|rather not|can't (?:say|tell)|not my place|none of your|private|no idea|couldn't tell|don't know|can't see|haven't seen|not sure)\b/i;
const referral=/\b(?:speak to|talk to|ask|try|see|look for|find|go to|point you to)\s*$/i;
const position=/^(?:(?:right|just|over|still|currently|there|now|back)\s+)*(?:(?:by|beside|at|near|behind|in|inside|on|opposite|past|next to|across from|in front of)\s+(?:(?:the|a|an|that|those|her|his|their|my|our|your)\s+)?(?!(?:work|job|school|home|weekend|some point|theory)\b)[\w-]+|sitting|seated|standing|sat|walking|running|over there|over here|downstairs|upstairs|here|far corner)\b/i;
const clean=s=>s.replaceAll('’',"'").replaceAll('‘',"'");
const words=s=>' '+s.toLowerCase().replace(/[^\p{L}-]+/gu,' ')+' ';

function named(ctx,n,text) {
  const key=words(text),full=[],short=[];
  for(const m of ctx.npcs.list){
    if(!m.name||m===n)continue;
    const first=m.first||m.name.split(' ')[0];
    const name=key.includes(words(m.name))?m.name:key.includes(words(first))?first:null;
    if(!name)continue;
    (name===m.name?full:short).push({m,name,known:n.rel?.has?.(m.id)||m.chatWith===n});
  }
  const matches=full.length?full:short;
  const known=matches.filter(a=>a.known);
  return known.length?known:matches;
}

function describe(ctx,n,{m,known,name},before,match){
  if(!known)return 'I’m not sure who that is.';
  const now=inView(ctx,n,m.name).find(r=>r.known&&r.m===m);
  const label=name===m.name?m.name:m.first||name;
  if(now){
    const where=now.place||', '+now.relative;
    const lead=match?.directing?match.lead+label+', the one ':label+' is ';
    return (match&&!match.directing?match.prefix:'')+lead+now.pose+where+(match?.suffix||'.');
  }
  const old=before?.find(r=>r.known&&r.m===m);
  if(old)return 'I could see '+label+' '+old.pose+old.place+' a moment ago, but I can’t see them now.';
  return 'I can’t see '+label+' from here just now.';
}

// Only bind a location directly to the name or to a linked pronoun.
// "Ask Leah about the printer. She's great at her job" has neither.
const bridge=/^[\s,.:;!?\u2013\u2014-]*(?:(?:she|he|who|they)(?:'s|'re|\s+is|\s+are)|you(?:'ll| will| can)\s+(?:see|find|spot) (?:her|him|them))\s+/i;
const separator=/[.!?;:,\u2013\u2014-]+\s*/g;
function claim(line,name) {
  const lower=line.toLowerCase(),key=name.toLowerCase();
  let start=lower.indexOf(key);
  while(start>=0&&(/[\p{L}]/u.test(line[start-1]||'')||/[\p{L}]/u.test(line[start+name.length]||'')))
    start=lower.indexOf(key,start+1);
  if(start<0)return;
  const lead=line.slice(0,start),after=line.slice(start+name.length);
  let directing=referral.test(lead),head=after.match(/^(?:'s|'re| is| are)\s+/i)||after.match(bridge);
  let prefix=lead.replace(/[^.!?]*$/,'');
  let rest=head?after.slice(head[0].length):after.replace(/^[\s,:\u2013\u2014-]+/,'');
  if(!head&&!directing||!position.test(rest)){
    // A short explanatory clause can precede the direction. Retain it.
    const breakAt=after.search(separator);
    if(breakAt<1||breakAt>95)return;
    head=after.slice(breakAt).match(bridge);
    if(!head)return;
    rest=after.slice(breakAt+head[0].length);
    if(!position.test(rest))return;
    prefix=line.slice(0,start+name.length+breakAt)+'. ';
    directing=false;
  }
  const tail=rest.search(/[.!?;]|\s+(?:because|if|for help|for advice|who can|and (?:she|he|they|we) can)\b/i);
  if(history.test(tail<0?rest:rest.slice(0,tail)))return;
  const suffix=tail<0?'.':rest.slice(tail);
  return {prefix,lead,directing,suffix};
}

export function directions(ctx,n,input,out,before) {
  if(!ctx.awareness?.canSee||!ctx.npcs?.list||out?.favour)return;
  const text=clean(input),say=clean(out?.say||'');
  if(decline.test(say))return;
  if(question.test(text)&&!history.test(text)) {
    const people=named(ctx,n,text);
    if(people.length>1)return 'Which one do you mean?';
    if(people.length&&!/\b(?:birthday|house|home|address|shift|appointment|meeting|family|job)\b/i.test(text))
      return describe(ctx,n,people[0],before,false);
  }
  if(!out?.ai)return;
  const people=named(ctx,n,say);
  for(const person of people){
    const match=claim(say,person.name);
    if(!match)continue;
    if(people.some(p=>p!==person&&p.name===person.name))return 'Which '+person.name+' do you mean?';
    return describe(ctx,n,person,before,match);
  }
}

