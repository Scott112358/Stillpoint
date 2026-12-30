import { placeOf } from './promises-parse.js';
import { reminder } from './arrangements.js';
import { findPlace, allPlaces } from './places-vocab.js';
import { holdVisit, visitSeat, waitRequest } from './visit.js';
import { commerce, commerceContext, menuReply } from './service.js';
import { request as goodsRequest } from './order-words.js';
import { awarenessPrompt, checkPromise } from './favours.js';
import { outingWindow, planChange } from './outing-time.js';

const HOUR=3600, DAY=24*HOUR;
const clean=s=>String(s||'').trim().replace(/[’]/g,"'");
const cancel=/\b(stop following|don'?t follow|leave me alone|go on without me|go away|forget (?:it|that|the plan)|never mind|cancel (?:it|that|our plans?)|changed my mind)\b/i;
// A refusal belongs to the speaker. An aside like "you can't miss it"
// after accepting an invitation isn't a change of mind.
const decline=/(?:^|[.!?,]\s*|\bbut\s+)(?:no(?! problem| worries)|nope|sorry|maybe|can'?t|cannot|won'?t|don'?t)\b|\b(?:i (?:can'?t|cannot|won'?t|don'?t|would rather not|have to stay|need to stay)|not now|rather not|another time|not today|not right now|you go ahead|go without me|too busy|on shift|hang on|wait a minute)\b/i;
const yes=/\b(yes|yeah|yep|aye|okay|ok|sure|alright|all right|i'?d love to|why not|sounds (?:good|great|lovely)|go on then|lead the way|after you|i'?m (?:coming|in|with you)|i'?ll (?:come|follow|join)|let'?s (?:go|get|head|do|have|grab|take)|count me in)\b/i;
const invitation=/\b(follow me|(?:come|walk|go|head|join) (?:along|with me|inside|in\b|together)|coming (?:in\b|inside|with me|along)|join me|(?:let'?s|shall we|can we) (?:go|grab|head|get|pop|walk|play|visit|sit|take a walk|have (?:a |some )?(?:cup|tea|drink|coffee|lunch))|fancy (?:a |some )?(?:walk|cuppa|tea|coffee|drink|pint)|(?:can|could|would|will) you (?:come|join|follow))\b/i;
const future=/\b(tomorrow|tonight|later|next|sometime|another day|after work|(?:mon|tues|wednes|thurs|fri|satur|sun)day|at \d|in (?:an?|one|\d+) (?:hour|minute)|\d+ ?[ap]m)\b/i;
const farewell=/\b(bye|goodbye|ta-?ra|cheerio|gotta (?:run|go)|see (?:you|ya)(?: (?:later|soon|tomorrow|around|again))?[.! ]*$|catch you later|i'?ll leave you (?:to it|be)|i'?m (?:off|leaving|heading (?:off|home|out))|i (?:really )?(?:have|need|ought) to (?:go|leave|run|head (?:off|home|out)|get going)|i(?:'ve|ve| have)? (?:really )?got to (?:go|leave|run|get going)|i (?:must|should|better|best) (?:be off|go|leave|head (?:off|home)|get going)|time for me to go)\b/i;
const leaving=text=>farewell.test(text)&&!/\b(?:do i|if i|before i|when i|did i say|don'?t say|not saying|i said|i thought|can i|hope to|want to|nice to|good to|happy to|glad to) (?:really )?(?:have to|need to|go|say|see|bye|goodbye)|\b(?:be (?:right )?back|back in a|wait (?:here|there)|follow me|come with me|go (?:and|to) (?:grab|get|buy|pay|order|fetch|the (?:till|counter|bar|loo)))\b/i.test(text);
const activity=text=>clean(text).match(/\b(tea|cuppa|coffee|pint|lunch|dinner|breakfast|chips|walk|picnic|shopping|drink|chess|swim)\b/i)?.[1].toLowerCase();
const standing=(ctx,n)=>n.override?.type==='follow'&&n.override.target==='player'&&n.override.until>ctx.time.worldSeconds;
const together=(ctx,n,h)=>h&&ctx.world?.playerIndoors===h&&n.inside&&n.at===h&&n.settled;
const giftName=gift=>gift.item.replaceAll('_',' ');
const departure=/\b(?:i'?d better (?:be off|get going|head (?:off|home)|leave|go|run)|i (?:must|should) dash|i'?ve got (?:a|my|the) (?:bus|train) to catch)\b/i;
const parting=text=>leaving(text)||departure.test(text)&&!/\b(if|thought|said|earlier|tomorrow|yesterday|not|unless|before|when)\b/i.test(text);
const teaTalk=/\b(?:tea|teas|cuppa|coffee|drink|pint|lunch|scone|cake|sandwich)\b/i;
const receipt=/\b(?:did i (?:just |already )?(?:give|hand|pass|bring)|have i (?:just |already )?(?:given|handed|passed|brought)|i(?:'ve|ve| have)? (?:just |already )?(?:gave|given|handed)|you(?:'ve|ve| have)? (?:already )?(?:got|had|received))\b/i;

function activeGreeting(n,outing,arrived){
  if(outing.received)return n.animMode==='sit'?"It's good to have a sit-down.":'Thanks for the '+giftName(outing.received)+'.';
  if(n.override.wait)return n.animMode==='sit'?"There you are. I found us a table.":"There you are.";
  if(arrived)return 'Here we are.';
  return outing.activity?"I'm looking forward to "+outing.activity+'.':"I'm with you.";
}

// Keep the previous exchanges separate from the live transcript. Reopening
// the window must never replay actions or count the same dialogue twice.
export function recallChat(ctx,n){
  const c=n?.conversation,now=ctx.time.worldSeconds;
  if(!c?.turns?.length||!(now>=c.at))return null;
  const gap=now-c.at,days=Math.floor(now/DAY)-Math.floor(c.at/DAY);
  const outing=standing(ctx,n)&&!days?c.outing:null;
  const recent=!days&&!c.ended&&(gap<=HOUR||!!outing);
  const arrived=together(ctx,n,outing?.place);
  const meeting=ctx.phones?.plans?.openFor?.(n.id)?.find(r=>r.kind==='meet');
  const inTouch=n.phoneExchange?.at>=c.at&&n.phoneExchange.at<=now;
  const unfinished=c.left&&!c.ended&&!meeting&&!inTouch;
  const greeting=meeting?.state==='met'?'Good to see you!':
    recent?(outing?activeGreeting(n,outing,arrived):'Where were we?'):
    unfinished?'You disappeared '+(days>1?'a few days ago':days?'yesterday':'earlier')+'. Everything alright?':
    inTouch||meeting||c.visit?.metAt?'Hello again. How are you getting on?':
    !days&&c.ended&&gap<=HOUR?(n.relationshipWithPlayer>30?'Lovely to see you again!':n.relationshipWithPlayer<-25?'Back already?':'Hello again.'):null;
  const facts=recent?'A brief break in this conversation. Pick up the thread without starting over.':
    'A separate encounter '+(days?days+' day(s) ago':'earlier today')+'. '+
    (unfinished?'They left the conversation unfinished.':'The conversation ended.')+
    ' Start fresh. Do not continue the old exchange or reactivate old plans.';
  const history=c.visit?' You remember the completed earlier outing clearly. '+
    (c.visit.metAt?'You met at '+(findPlace(ctx,c.visit.metAt)?.name||c.visit.metAt)+'. ':'')+
    (c.visit.received?'The player brought YOU the '+giftName(c.visit.received)+'. You were the recipient. You did not serve them.':
      'You did not receive any food or drink from them on that outing. Do not say you had one.'):'';
  return {recent,outing,arrived,greeting,scene:recent?c.scene:null,
    prompt:facts+history+' Prior lines below are a record only. Never act again on a previous request.',
    turns:c.turns.slice(recent?-5:-1)};
}

export const outingRule='Only for a fresh invitation to go together RIGHT NOW, if willing, add "action":"follow_player" and "outing":{"place":"known place ID or null","activity":"brief purpose such as tea"}. Never set these for a refusal, hypothetical, future meeting or a recollection. Use "stop_follow" to end an outing. Only claim purchases, payments, orders or transfers confirmed by the current record. Do not restart agreed plans. Respond to the latest remark in character. If already here, talk about the visit or move the conversation on.';

export function chatMessages(previous,transcript){
  if(!previous||transcript.length>=12)return transcript.slice(-12);
  if(!previous.recent)return [{role:'user',content:'Historical record only. '+JSON.stringify(previous.turns)},...transcript];
  const past=previous.turns.flatMap(turn=>[{role:'user',content:turn.player},{role:'assistant',content:turn.reply}]);
  return [...past,...transcript].slice(-12);
}

export function closeChat(ctx,n,why){
  const c=n?.conversation;
  if(!c||c.ended)return;
  c.at=ctx.time.worldSeconds;
  c.left=['player','api'].includes(why)&&!standing(ctx,n);
}

function request(ctx,n,text){
  if(/\b(?:if|imagine|suppose|do not|i thought|earlier|last time|you said|would have|why did|did we|no need to|i(?:'m| am) not)\b/i.test(text))return;
  if(future.test(text)||cancel.test(text)||/\b(don'?t|won'?t|not going|never|let'?s not|did you|remember when|yesterday)\b/i.test(text))return;
  if(invitation.test(text)||/\bfancy (?:popping|going|heading|coming) (?:in|inside|to|along)\b/i.test(text))return text;
  const prev=recallChat(ctx,n);
  const last=prev?.recent&&prev.turns.at(-1).reply;
  if(last&&yes.test(text)&&!decline.test(text)&&invitation.test(last)&&!future.test(last)&&!decline.test(last))return last;
}

// Resolve physical actions before asking for prose. A seat, transferred
// item or definite goodbye cannot depend on an invented model action.
export function directReply(ctx,n,input){
  const text=clean(input);
  const line=reminder(ctx,n,text);
  if(line)return {say:line,settled:true,arrangement:true};
  const active=standing(ctx,n);
  const visit=active?n.conversation?.outing:ctx.phones?.plans?.openFor?.(n.id)?.find(r=>r.state==='met');
  if(active&&cancel.test(text))return {say:"Alright, I'll leave you to it.",action:'stop_follow',settled:true};
  const wait=waitRequest(ctx,n,text);
  if(wait)return wait;
  if(parting(text)){
    const say=visit?.received?'Thanks for the '+giftName(visit.received)+'. Lovely to see you.':
      active?'Glad we got to catch up. See you soon.':'See you later.';
    return {say,action:'end',settled:true};
  }
  const reporting=!/\b(if|would|could|suppose|imagine|yesterday|earlier|last time|didn'?t|never|not)\b/i.test(text);
  if(visit&&!visit.received&&reporting&&receipt.test(text)&&(teaTalk.test(text)||/\b(?:yours|it|one)\b/i.test(text)))
    return {say:"I haven't had mine yet.",settled:true};
  if(visit?.received){
    const name=giftName(visit.received),goods=goodsRequest(text,false);
    const referring=text.toLowerCase().includes(name)||/\b(?:it|that|one|cuppa)\b/i.test(text);
    if(reporting&&referring&&(receipt.test(text)||/\b(?:are we still on for|thanks? for)\b/i.test(text)))
      return {say:'Yes, thanks for the '+name+'.',settled:true};
    if(goods?.kind==='give'&&goods.item===visit.received.item&&!/\b(?:another|more|second|extra)\b/i.test(text))
      return {say:"I've already got mine, thanks. Is that one for you?",settled:true};
  }
  const menu=menuReply(ctx,n,text);
  if(menu)return menu;
  const sale=commerce(ctx,n,input);
  if(sale)return {say:sale.reply,settled:true};
}

export function offlineOuting(ctx,n,input){
  const text=clean(input);
  if(cancel.test(text)&&standing(ctx,n))return {say:"Alright, I'll leave you to it.",action:'stop_follow'};
  const wait=waitRequest(ctx,n,text);
  if(wait)return wait;
  if(parting(text))return {say:'See you later.',action:'end'};
  const prev=recallChat(ctx,n);
  if(prev?.outing&&/\b(remember|forgot|agreed|our plan|where (?:are|were) we going|what (?:are|were) we doing)\b/i.test(text)){
    const {place,activity}=prev.outing;
    if(prev.outing.received)return {say:'You brought me the '+giftName(prev.outing.received)+'. Thank you.'};
    const where=findPlace(ctx,place)?.name;
    return {say:'We said we’d go together'+(where?' to '+where:'')+(activity?' for '+activity:'')+'.'};
  }
  if(prev?.outing?.received&&/\b(tea|coffee|cuppa|drink|pint|nice|lovely|good|enjoy)\b/i.test(text)&&!invitation.test(text))
    return {say:"It's nice to have a bit of time together, isn't it?",settled:true};
  const ask=request(ctx,n,text);
  if(!ask||n.age<18||n.life?.collapsed||n.life?.hospital||n.override?.hazard)return;
  if(!standing(ctx,n)&&n.id!=='nell'&&!(n.relationshipWithPlayer>25))return;
  if(n.relationshipWithPlayer<0)return;
  const check=outingWindow(ctx,n,destination(ctx,n,ask,{},prev));
  if(check.reason)return {say:check.reason,settled:true};
  const what=activity(ask)||prev?.outing?.activity;
  return {say:what?"Yes, I'm up for "+what+'. Lead the way.':'Go on then. Lead the way.',action:'follow_player',rel:1};
}

// Use the physical doorway, even when the story script mentions another
// venue as a future invitation or a shift says the speaker is behind a till.
function location(ctx,n,text){
  const player=ctx.world?.playerIndoors,room=n.inside&&n.at;
  let best=Infinity,near;
  for(const p of allPlaces(ctx)){
    if(!p.enterable||!p.entrance||!n.position)continue;
    const d=Math.hypot(p.entrance.x-n.position.x,p.entrance.z-n.position.z);
    if(d<best){near=p;best=d;}
  }
  const entering=/\b(?:inside|indoors|(?:get|go|come|coming|head|pop) in)\b/i.test(text);
  const door=entering&&(player||room||(best<=12&&near?.id));
  const describe=id=>id?'inside '+(findPlace(ctx,id)?.name||id):'outside';
  const prompt='CURRENT PHYSICAL LOCATION overrides scene notes, shifts and earlier dialogue. You are '+describe(room)+
    '. They are '+describe(player)+'. '+(near?'Closest public door is '+near.name+' ('+near.id+'), '+Math.round(best)+' m away. ':'')+
    (door?'Going inside now means '+describe(door)+' ('+door+'). Stay with this destination and purpose. Do not suggest another venue or move on to a later invitation.':'');
  const seated=room&&room===player&&ctx.player?.sitting&&n.animMode==='sit';
  const pose=seated?' You are both sitting '+(n.spot?.table?'at a table':'near each other')+
    ' right now. You are away from any counter. Speak as their seated companion.':'';
  return {door,prompt:prompt+pose};
}

export function locationPrompt(ctx,n,text){
  const active=standing(ctx,n),o=active&&n.override,outing=active&&n.conversation?.outing;
  const room=n.inside&&n.at;
  const pose=n.animMode==='sit'?'You are seated'+(n.spot?.table?' at a table.':'.'):'You are on your feet.';
  const facts=outing?'Current outing '+JSON.stringify(outing)+'. You are here as their companion, away from work.':'';
  const wait=o?.wait?'You agreed to wait here. Stay here unless invited to go with them again.':'';
  const chairs=active&&room?(visitSeat(ctx,n)?'A table seat is available.':'No free table seat is confirmed.'):'';
  const received=outing?.received||ctx.phones?.plans?.openFor?.(n.id)?.find(r=>r.state==='met')?.received;
  const gift=received?'Already received '+received.qty+' × '+giftName(received)+' during this visit. Do not ask about getting it again.':
    outing?'You have received NOTHING from the player this visit. Do not thank them for drinks, describe drinking or treat an offer, failed attempt or claim as a handover.':'';
  return [location(ctx,n,text).prompt,pose,facts,wait,chairs,gift,commerceContext(ctx,n),awarenessPrompt(ctx,n)].filter(Boolean).join(' ');
}

export function groundReply(ctx,n,text,out){
  if(out.favour)return out.say;
  const reject=say=>{
    out.action=out.plan=out.offer=out.remember=out.outing=null;
    out.settled=true;
    return say;
  };
  const line=clean(out.say),ask=request(ctx,n,clean(text));
  if(typeof out.action==='string'&&out.action.trim().startsWith('change_plan:')){
    const place=out.action.split(':')[1]?.trim();
    if(decline.test(line))return reject(out.say);
    if(!planChange(ctx,n,place))return reject(outingWindow(ctx,n,place).reason||"I can't fit that in at the moment.");
  }
  if(ask&&!out.plan&&!out.offer&&(out.action==='follow_player'||!out.action&&yes.test(line))){
    if(decline.test(line))return reject(out.say);
    const check=outingWindow(ctx,n,destination(ctx,n,ask,out,recallChat(ctx,n)));
    if(check.reason)return reject(check.reason);
  }
  const correction=checkPromise(ctx,n,text,out);
  if(correction)return correction;
  const outing=standing(ctx,n)&&n.conversation?.outing,received=outing?.received;
  // Companions can accept an invitation, but cannot put a round on
  // their account. Keep the acceptance without promising a payment.
  if((outing||out.action==='follow_player'||invitation.test(text))&&
      /\b(i'?ll (?:buy (?:you|us)|pay for|cover the|pick up the bill|get the (?:drinks|round))|my treat|it'?s on me)\b/i.test(clean(out.say))){
    out.remember=null;
    out.say=out.action==='follow_player'&&!decline.test(clean(out.say))?
      "Go on then, lead the way.":"Let's see what's on the menu first.";
  }
  const aboutServing=teaTalk.test(text)&&/\b(?:is your|how(?:'s| is| was) (?:your|the)|do you like (?:your|the)|does (?:your|the) .*taste|enjoying|have you (?:had|got))\b/i.test(text);
  const denies=/\b(?:haven'?t (?:been given|got|had|received)|don'?t (?:think i have|have)|nothing(?:'s| has) (?:come|been)|still waiting|not (?:got|had|yet)|never (?:had|got))\b/i.test(clean(out.say));
  if(outing&&!received&&teaTalk.test(text)&&!denies&&(aboutServing||!/\b(if|suppose|would you like)\b/i.test(text)&&/\b(?:thanks? for (?:the|my)|lovely,? ta|i'?ve (?:got|had) (?:it|mine|my)|just how i like|tastes?|delicious|perfect(?:ly)? (?:hot|brewed))\b/i.test(out.say))){
    out.action=out.plan=out.offer=out.remember=null;
    return "I haven't had mine yet.";
  }
  const past=n.conversation?.visit;
  const days=past&&Math.floor(ctx.time.worldSeconds/DAY)-Math.floor(past.at/DAY);
  const recall=past&&!outing&&(/\blast time\b/i.test(text)||days===1&&/\byesterday\b/i.test(text)||!days&&/\bearlier\b/i.test(text));
  const reversed=/\b(?:i (?:got|gave|sold|brought|served|handed|bought|made|paid for)|you (?:had|got|took|received) .{0,40}from me|my treat)\b/i.test(clean(out.say));
  if(recall&&past.metAt&&past.received&&(reversed||/\b(?:what did we|where did we|remember|what were we)\b/i.test(text)&&
      (!out.say.toLowerCase().includes(giftName(past.received))||/\b(?:not sure|can'?t|forgot|remind me|did we)\b/i.test(clean(out.say))))){
    out.action=out.plan=out.offer=out.remember=null;
    return 'We met at '+(findPlace(ctx,past.metAt)?.name||past.metAt)+'. You brought me the '+giftName(past.received)+'.';
  }
  if(recall&&!past.received&&!denies&&
      /\b(?:had|drank|enjoyed|shared|ate|brought me|gave me)\b/i.test(out.say)&&teaTalk.test(out.say)){
    out.action=out.plan=out.offer=out.remember=null;
    const place=findPlace(ctx,past.metAt)?.name;
    return place?'We met at '+place+'. We had a chat, but I didn’t get a drink.':'We talked, but I didn’t get a drink.';
  }
  if(received&&out.say.toLowerCase().includes(giftName(received))&&/\b(?:still (?:on|up) for|where(?:'s| is) my|when (?:are|will) (?:we|you) (?:getting|get)|shall we (?:get|order|grab))\b/i.test(out.say)){
    out.action=out.plan=out.offer=out.remember=null;
    return 'Thanks for the '+giftName(received)+'. How’s your day been?';
  }
  if(!request(ctx,n,clean(text))||out.plan||out.offer||decline.test(clean(out.say))||
      !(out.action==='follow_player'||!out.action&&yes.test(clean(out.say))))return out.say;
  const {door}=location(ctx,n,text);
  if(!door)return out.say;
  const mentioned=placeOf(ctx,n,out.say,null);
  if(!mentioned?.id||mentioned.id===door||!findPlace(ctx,mentioned.id))return out.say;
  const what=activity(text);
  return "Go on then, let's head inside"+(what?' for '+what:'')+'.';
}

function destination(ctx,n,ask,out,previous){
  const {door}=location(ctx,n,ask);
  if(door)return door;
  const named=placeOf(ctx,n,ask,null);
  if(named?.id&&findPlace(ctx,named.id))return named.id;
  const hint=out.outing?.place;
  if(typeof hint==='string'&&findPlace(ctx,hint))return hint;
  return previous?.outing?.place||null;
}

// Commit only a delivered pair of lines. The caller has already checked
// that a late AI reply still belongs to the open dialogue.
export function exchange(ctx,n,input,out,setOverride,scene){
  const previous=recallChat(ctx,n),text=clean(input),reply=clean(out.say);
  const wait=!out.interview&&!out.favour&&(out.wait||(!decline.test(reply)&&waitRequest(ctx,n,text)?.wait));
  const ended=!out.interview&&!out.favour&&(!out.arrangement&&cancel.test(text)||(!wait&&parting(text))||['stop_follow','walk_away','end'].includes(out.action)||
    ['go_home','cancel'].includes(out.plan?.do));
  let outing=previous?.outing||null;
  const ask=request(ctx,n,text);
  const explicit=out.action==='follow_player'&&ask;
  const agreed=!out.settled&&(explicit||(!out.action&&ask&&yes.test(reply)));
  let follow=false;
  let restUntil,visit=n.conversation?.visit;
  if(ended){
    if(standing(ctx,n)){
      visit={at:ctx.time.worldSeconds,metAt:together(ctx,n,outing?.place)?outing.place:null,received:outing?.received||null};
      if(n.inside&&n.animMode==='sit'&&n.settled)restUntil=ctx.time.worldSeconds+600;
      setOverride(null);
    }
    const plans=ctx.phones?.plans;
    for(const r of plans?.openFor?.(n.id)||[]){
      if(!outing&&r.state==='met'&&r.place?.id)visit={at:ctx.time.worldSeconds,metAt:r.place.id,received:r.received||null};
      if(r.state==='met'||r.kind==='wait'&&r.state==='waiting')plans.finish(r,'met');
    }
    outing=null;
  }else if(wait&&standing(ctx,n)){
    outing={...outing,place:wait.place||outing?.place,activity:outing?.activity||activity(text)};
    holdVisit(n,wait);
    follow=true;
  }else if(agreed&&!out.plan&&!out.offer&&!future.test(text)&&!decline.test(reply)&&
      !n.override?.hazard&&!n.life?.collapsed&&!n.life?.hospital&&!n.carried&&!n.life?.dead&&!n._hzHold&&!n.onBus&&!n.driving){
    const place=destination(ctx,n,ask||text,out,previous);
    const label=typeof out.outing?.activity==='string'?out.outing.activity.trim().slice(0,48):'';
    const purpose=activity(ask||text)||label||outing?.activity||activity(reply)||
      (previous?.recent&&activity(previous.turns.at(-1).player))||null;
    const {until,meeting}=outingWindow(ctx,n,place);
    if(until>ctx.time.worldSeconds){
      // Rejoining after the player fetched something is still the same visit.
      outing={...outing,place,activity:purpose};
      if(meeting){
        if(meeting.received)outing.received={...meeting.received};
        ctx.phones.plans.finish(meeting,'met');
      }
      setOverride({type:'follow',target:'player',dist:2,until,place,activity:purpose});
      follow=true;
    }
  }
  const turns=previous?.recent?previous.turns:[];
  turns.push({player:text.slice(0,400),reply:reply.slice(0,500)});
  n.conversation={at:ctx.time.worldSeconds,turns:turns.slice(-5),outing,visit,ended,left:false,restUntil,scene:scene||previous?.scene};
  return follow;
}
