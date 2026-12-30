import {deferredPub} from '../phones/meeting-hazards.js';
// Questions about a plan are read-only. Preserve the actual day and
// destination when only one detail of an arrangement is being changed.
import {clock, hourWords, whenOf, placeOf} from './promises-parse.js';
import {stripAddresses} from './places-vocab.js';

const DAY=86400;

// The ledger is authoritative even when an earlier invitation is still
// visible in a text thread or remembered in the present tense.
export function meetingHistory(ctx,n){
  const recent=ctx.phones?.plans?.past?.findLast(r=>r.npc===n.id&&r.kind==='meet'&&r.result!=='replaced');
  const result={met:'you met',playerCancelled:'they called it off',cancelled:'you called it off',
    npcFailed:'you could not make it',stoodup:'they did not turn up'}[recent?.result];
  if(!result||!recent.place?.name)return;
  const age=Math.floor(ctx.time.worldSeconds/DAY)-Math.floor(recent.endT/DAY);
  return 'Last closed booking ('+(age===0?'today':age===1?'yesterday':age+' days ago')+'): '+
    recent.place.name+' at '+clock(recent.at)+', '+result+'. Do not treat this as a current plan.';
}

// "Shall we cancel?" leaves room to ask why. An action tag alone is
// insufficient. A direct instruction from the player needs no vote.
export function cancellation(text,say){
  const reply=String(say||'').replaceAll('’',"'");
  if(/\b(?:it'?s|that'?s|we'?re|we'?ve|i'?ve) (?:off|cancelled|called it off)\b[^?]*[.!](?:\s|$)/i.test(reply))return 'agreed';
  const agrees=/\b(?:yes|yeah|okay|ok|sure|alright|fair enough|no worries|no problem|another time then|let'?s (?:cancel|call it off)|(?:it'?s|that'?s|we'?re|i'?ve|we'?ve) (?:off|cancelled|called it off)|i'?ll (?:cancel|call it off))\b/i.test(reply);
  const doubts=/\b(?:don'?t|not|rather|prefer|instead|can'?t|won'?t|still on|keep (?:it|our))\b/i.test(reply);
  const asks=/\b(?:shall|should|could|would|can) we\b/i.test(text);
  if(asks&&(!agrees||doubts))return 'ask';
  return agrees&&!doubts?'agreed':'confirm';
}

// A reply can arrive as plain speech. Only an unequivocal answer to
// a specific invitation can stand in for missing structured data.
export function spokenAgreement(spoken,offer,say,ctx,n){
  const target=spoken?.do==='accept'?offer:spoken;
  if(target?.do!=='meet'||!target.place||target.place.unknown||!Number.isFinite(target.at))return;
  const s=String(say||'').replaceAll('’',"'").replace(/\bno (?:bother|problem|worries|trouble)\b/gi,'')
    .replace(/\bdon't (?:skip|miss|forget) your [\w '-]+[.!]/gi,'');
  if(/\?|\b(?:no|not|can'?t|won'?t|wouldn'?t|maybe|might|unless|perhaps|if|but|instead of|don'?t|rather|sorry|busy|unsure|unable|wish|cannot)\b/i.test(s))return;
  // A spoken "seven works" can stand in for a missing plan field. Check
  // the hour and any restated details before accepting the player's edit.
  const when=String.raw`(\d{1,2}(?::\d\d)?(?:\s*[ap]m)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`;
  const works=s.match(new RegExp(String.raw`\b${when}(?: at [\w '&-]{1,42})? (?:works(?: for me)?|suits me|is (?:fine|perfect|good)|sounds (?:great|good|lovely))\b`,'i'));
  if(works&&ctx&&target.revision){
    const now=ctx.time.worldSeconds,day=Math.floor(target.at/DAY)*DAY;
    const matches=text=>whenOf('at '+text,now,{dayAt:day,period:target.at%DAY>=43200?'pm':'am'})?.at===target.at;
    if(!matches(works[1])||/\b(?:or|instead|actually|usually|except|normally|sometimes)\b/i.test(s))return;
    const venue=placeOf(ctx,n,s,null);
    if(/\bat\b/i.test(works[0])&&!venue)return;
    if(venue&&venue.id!==target.place.id)return;
    for(const [word] of s.toLowerCase().matchAll(/\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/g)){
      const stated=word==='today'||word==='tonight'?Math.floor(now/DAY)*DAY:whenOf(word,now)?.dayAt;
      if(stated!==day)return;
    }
    const meeting=s.replace(/\b(?:set off|leave|head off|start walking)\s+(?:at|by|around|about)\s+[^,.!?]+/gi,'');
    for(const [,time] of meeting.matchAll(new RegExp(String.raw`\b(?:at|for|by|around)\s+${when}\b`,'gi'))){
      if(!matches(time))return;
    }
    return target;
  }
  if(/\b(?:i'll (?:see you|meet you|be there)|see you (?:then|there|at|on)|you'?re on|it'?s a (?:date|plan)|that (?:works|suits me)|(?:sounds|looks) (?:good|perfect)|count me in)\b/i.test(s))return target;
}
const pending=(ctx,n)=>n._arr&&ctx.time.worldSeconds>=n._arr.t&&ctx.time.worldSeconds-n._arr.t<10800?n._arr:null;
const recall=/\b(?:where|when|what (?:time|day)|which (?:place|day)|how long).*\b(?:meet|meeting|agreed?|arrange|arranged|said|say|plan|meant to be|supposed to be|seeing each other)\b|\b(?:are we|we) still (?:on|meeting)|\b(?:remind me (?:where|when)|do you remember (?:our plans?|where we|when we)|what (?:are|were) our plans?|what did we agree|did we (?:agree|arrange|plan) to meet)\b/i;
const keep=/\b(?:don'?t|do not|never|didn'?t|can'?t|won'?t|not to|wouldn'?t|did you|did we|did i|if we|if i|why did you) (?:want to )?(?:cancel|call (?:it|that|this) off|call off (?:our|the) (?:meeting|plans?|date)|change (?:it|our plans?))\b/i;
const change=/\b(?:reschedule|move (?:it|that|our|the)|change (?:it|that|our|the)|make (?:it|that)|instead|how about|what about|could we do|can we do|push (?:it|that) back)\b/i;

function details(r,now){
  const d=Math.floor(r.at/DAY)-Math.floor(now/DAY);
  const day=d<=0?'today':d===1?'tomorrow':['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][Math.floor(r.at/DAY)%7];
  return r.place.name+' at '+clock(r.at)+' '+day;
}

// Check only a stated arrival, not a separate time for setting off.
export function meetingReply(out,r,now,offer=false){
  const say=String(out.say||'').toLowerCase();
  if(offer){
    const hour=(r.at%DAY)/3600;
    const stated=say.includes(hourWords(hour))||say.includes(clock(r.at))||
      (Number.isInteger(hour)&&new RegExp('\\b'+(hour%12||12)+'\\s*pm\\b').test(say));
    if(!stated)return 'How about '+details(r,now)+'?';
    return null;
  }
  const arrival=say.match(/\b(?:be there|arrive|get there|meet you|see you there) (?:at |by |about |around |for )?([^.!?,]+)/);
  if(!arrival)return null;
  const w=whenOf('at '+arrival[1],now,{pm:r.at%DAY>=12*3600});
  if(!Number.isFinite(w?.at)||Math.abs(w.at%DAY-r.at%DAY)<=600)return null;
  out.remember=null;
  return "I'll meet you at "+details(r,now)+'.';
}

export function offerGreeting(ctx,n){
  const o=pending(ctx,n)?.offer;
  if(!o?.place||!Number.isFinite(o.at))return;
  return 'I suggested '+details(o,ctx.time.worldSeconds)+'. Does that work for you?';
}

const pubInvite=(ctx,n)=>n.id==='nell'&&ctx.story?.quests?.some?.(q=>q.id==='nell_pub'&&q.state==='active');
const pubDirections='The Stopped Clock is just west of Mill Pond Park.';
const pubLocation=/\b(?:where(?:'s| is)|how (?:do|can) i (?:get to|find)) (?:the )?(?:stopped clock|pub)\b/i;
const pubTime=/\b(?:what time|when|how late).*\b(?:pub|stopped clock|you there|meet(?:ing)?)\b|\b(?:pub|stopped clock).*\b(?:when|what time)\b/i;

// Interpret a short follow-up only with an actual invitation. This feeds
// the usual place lookup, availability, acceptance and confirmation rules.
const followUp=/^(?:(?:does|would)\s+|(?:see you there at|can we do|how about|could we do|shall we say)\s+)(\d{1,2})(?::([0-5]\d))?(?: ?pm)?( work(?: for you)?)?[?!.]*$/i;
function eveningTime(text){
  const line=text.trim(),match=followUp.exec(line);
  if(!match||!!match[3]!==/^(?:does|would)\b/i.test(line))return;
  let hour=+match[1];
  if(hour>=6&&hour<12)hour+=12;
  if(hour<18||hour>23||hour===23&&+match[2]>=30)return;
  return hour+':'+(match[2]||'00');
}
export function invitationRequest(ctx,n,text){
  if(!pubInvite(ctx,n)||deferredPub(ctx)||pending(ctx,n)||ctx.phones?.plans?.openFor(n.id)?.length)return text;
  const time=eveningTime(text);
  return time?'Meet me at the pub at '+time:text;
}

export function reminder(ctx,n,text){
  const s=text.replaceAll('’',"'");
  if(unrelatedBooking(s)||pastMeeting(s))return;
  const invited=pubInvite(ctx,n);
  if(invited&&pubLocation.test(s))return pubDirections;
  const follow=invited&&eveningTime(s);
  const offered=follow&&pending(ctx,n)?.offer;
  if(offered?.do==='meet'&&clock(offered.at)!==follow)return offerGreeting(ctx,n);
  const booked=follow&&ctx.phones?.plans?.openFor(n.id)?.some(r=>r.kind==='meet');
  const decision=/\bwhat (?:did we|have we) decide(?:d)?\b/i.test(s)&&
    (/\b(?:meet|plans?|called (?:it|that) off|cancelled)\b/i.test(s)||placeOf(ctx,n,s,null));
  const asks=decision||invited&&(pubTime.test(s)||booked||follow&&deferredPub(ctx));
  if(!keep.test(s)&&!recall.test(s)&&!asks)return;
  if(!asks&&!keep.test(s)&&/\b(?:what time (?:can|could|should|shall|would)|last time|yesterday|did we meet|when we met)\b/i.test(s))return;
  const now=ctx.time.worldSeconds;
  const current=ctx.phones?.plans?.openFor(n.id)?.find(r=>r.kind==='meet');
  const a=pending(ctx,n);
  const offer=a?.offer?.do==='meet'&&a.offer.place&&Number.isFinite(a.offer.at)?a.offer:null;
  if(current){
    const what=details(current,now);
    if(current.state==='met')return 'We said '+what+'. Good to see you.';
    if(current.state==='travel')return what+". I'm on my way.";
    if(current.state==='waiting')return what+". I'm here now.";
    if(n.traits?.some(t=>['grumpy','blunt','impatient'].includes(t)))return what+'. Same as we said.';
    if(n.traits?.some(t=>['shy','careful','anxious'].includes(t)))return 'I’ve got '+what+'. Is that still OK?';
    return (n.relationshipWithPlayer>25?'Looking forward to it! ':"We're still on for ")+what+'.';
  }
  if(offer)return 'I suggested '+details(offer,now)+'. Does that work for you?';
  if(a?.partial)return a.partial.place?'We talked about '+a.partial.place.name+'. What time?':"We haven't picked a place yet. Where were you thinking?";
  if(invited&&deferredPub(ctx))return "We called tonight off. Let's try The Stopped Clock another evening.";
  const last=ctx.phones?.plans?.past?.findLast(r=>r.npc===n.id&&r.kind==='meet');
  if(last?.result==='playerCancelled'&&Math.floor(last.endT/DAY)===Math.floor(now/DAY))return 'We called off '+details(last,now)+'.';
  if(invited&&!keep.test(s))return pubDirections+" I head there from six in the evening and leave by 11.30. We haven't picked an exact time yet.";
  if(n.conversation?.outing&&n.override?.type==='follow')return;
  return "We haven't set a time and place.";
}

// A disputed purchase can also contain "which did we cancel?".
export const unrelatedBooking=s=>/\b(?:cancel|call (?:it|that|this) off)\b/i.test(s)&&/\b(?:orders?|receipts?|purchases?|refunds?|served?|deliver(?:y|ies))\b/i.test(s)&&
  !/\b(?:meeting|meet|plans?|appointment|date)\b/i.test(s);
export const pastMeeting=s=>/\b(?:did we (?:actually |really )?meet|when we met|we met (?:at|in|by)|remember (?:us|our|when) (?:meeting|we met))\b/i.test(s)&&
  !/\b(?:(?:can|could|shall|should) we meet|let'?s meet|meet me)\b/i.test(s);

export function planChips(ctx,n,latest){
  const a=pending(ctx,n),r=ctx.phones?.plans?.openFor(n.id)?.find(r=>r.kind==='meet');
  if(r?.state==='met'&&!latest?.favour)return ['How’s your day going?', 'What’s on your mind?', 'I need to go.'];
  const active=r&&r.state!=='met';
  if(a?.offer)return ['Yes, that works for me.',active?'No thanks, keep the original time.':'No thanks, another time.', 'What time did you suggest we meet?'];
  if(a?.partial)return a.partial.place?['In an hour?','Tomorrow at noon?', 'Never mind.']:['The park?', 'The pier?', 'Never mind.'];
  if(!active)return latest?.arrangement?['How’s your day going?', 'I need to go.']:undefined;
  if(latest&&!latest.arrangement)return;
  return ['Where are we meeting?',r.state==='agreed'?'Could we make it an hour later instead?':'Where are you?', 'Cancel our plans.'];
}

export function revision(ctx,n,text,base){
  if(!base||base.kind==='wait'||base.state==='met'||!base.place||!Number.isFinite(base.at))return;
  const s=text.replaceAll('’',"'");
  if(!change.test(s)||keep.test(s)||/\b(?:cancel|can'?t make it|if|yesterday|remember|did you|did we|don'?t|do not)\b/i.test(s))return;
  const now=ctx.time.worldSeconds,day=Math.floor(base.at/DAY)*DAY;
  // "I'm at the park at six. Could we do seven instead?" changes
  // the hour, without borrowing a time or a venue from the explanation.
  const correction=s.match(/\b(?:(?:can|could|shall) we (?:do|make (?:it|that))|how about|what about|make (?:it|that))\s+(.+)$/i);
  const proposed=correction?'at '+correction[1]:s;
  if(/\bor\b/i.test(proposed))return;
  const place=placeOf(ctx,n,proposed,ctx.player?.position);
  const later=/\b(?:an?|one) hour later\b/i.test(proposed);
  const explicitDay=/\b(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i.test(proposed);
  const w=later?{at:base.at+3600}:whenOf(stripAddresses(ctx,proposed),now,{period:base.at%DAY>=43200?'pm':'am',
    ...(!explicitDay&&day>now?{dayAt:day}:{})});
  if(!w&&!place)return;
  let at=base.at;
  if(w?.dayOnly)at=w.dayAt+base.at%DAY;
  else if(w?.at!=null)at=w.at;
  return {do:'meet',place:place||base.place,at,now:!!w?.now,revision:true};
}
