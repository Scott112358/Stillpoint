import { decide } from './disclosure.js';

const DAY=86400;
const player='player';
const quiet='I’d rather keep that to myself.';
const questions={
  glad:/^(?:i’m )?(?:glad|happy) i could help$/,
  memory:/^(?:did i (?:help you(?: out)?|make a difference|lend you a hand)|have i (?:ever )?helped you(?: out)?|do you remember (?:me helping you|when i helped you)|did (?:that|my (?:help|gift)) help|are you grateful|what did i do for you)$/,
  return:/^(?:did you (?:help me(?: out)?|return the favour)|have you (?:ever )?(?:helped me|returned the favour)|what did you do for me)$/,
  feeling:/^(?:how did (?:that|it) make you feel|what did (?:that|it) mean to you|what are you grateful for)$/,
  thanks:/^(?:thanks|thank you|cheers)(?: again)? for (?:your help|helping me(?: out)?|lending (?:me )?a hand)$/,
  boundary:/^(?:do (?:i owe you|you owe me) (?:one|anything|a favour)|you owe me(?: one| a favour)?|(?:should|will|can) you (?:pay me back|return the favour)|how (?:can|could|do) i (?:return the favour|repay you|pay you back)|you don’t owe me anything)$/,
  others:/^(?:who (?:has )?(?:helped you(?: out)?|been helping you|do you owe|do you help|do you rely on)(?: lately)?|who have you helped(?: lately)?|can you tell me who helped you|do you owe anyone (?:anything|a favour))$/
};
export function supportQuestion(text){
  const q=text.trim().toLowerCase().replace(/[?.! ]+$/,'').replaceAll("'","’").replace('who’s ','who has ');
  return Object.keys(questions).find(k=>questions[k].test(q));
}
const pass=say=>({say,settled:true,interview:true,suggestions:['How have you been?']});
const personal=(ctx,n)=>n?.age>=18&&n.role==='townsfolk'&&!n.despawned&&!n.departed&&
  !n.life?.dead&&ctx.npcs?.get?.(n.id)===n;
const fresh=(r,t)=>!r.child&&r.status!=='witnessed'&&t>=r.t&&t-r.t<14*DAY;
function exchange(ctx,n,key){
  if(!personal(ctx,n))return;
  const incoming=key!=='thanks'&&key!=='return';
  return ctx.town.support.list(n).find(r=>fresh(r,ctx.time.worldSeconds)&&
    r.from===(incoming?player:n.id)&&r.to===(incoming?n.id:player));
}
function wary(ctx,n){
  return n.relationshipWithPlayer<0||ctx.town.support.pressure(n,player)>=4||
    ctx.minds?.recall?.(n.id,{about:player,kind:'crime',n:4})?.some(m=>
      m.source==='self'&&!m.heardFrom?.length&&ctx.time.day-(m.lastDay??m.day)<3);
}
export function supportChip(ctx,n){
  if(!ctx.town?.support||!personal(ctx,n)||wary(ctx,n))return;
  const mine=exchange(ctx,n,'memory'),theirs=exchange(ctx,n,'return');
  if(theirs&&theirs.thanks==null&&!(theirs.quietUntil>ctx.time.worldSeconds)&&(!mine||theirs.t>=mine.t))return 'Thanks for helping me.';
  if(mine&&!(mine.quietUntil>ctx.time.worldSeconds)&&ctx.town.support.grateful(n,mine.id))
    return mine.thanks==null?'Did I help you?':'Glad I could help.';
}

const gifts={apple:'apple',pear:'pear',sandwich:'sandwich',pastry:'pastry',tea:'tea',coffee:'coffee',
  milk:'milk',crisps:'crisps',sausage_roll:'sausage roll',water:'water',bread:'bread',banana:'banana'};
function gift(ctx,r){
  if(r.from!==player||r.kind!=='gift'||!Object.hasOwn(gifts,r.item))return;
  const days=Math.floor(ctx.time.worldSeconds/DAY)-Math.floor(r.t/DAY);
  return 'the '+gifts[r.item]+(days===0?' earlier':days===1?' yesterday':' the other day');
}

// No note, witness, place, money, contact or unrelated favour is available
// to the model. A gesture never grants a new request or promises a return.
function words(ctx,n,r,key){
  if(!r||r.quietUntil>ctx.time.worldSeconds||wary(ctx,n))return;
  if(key==='thanks')return r.thanks==null?'You’re welcome.':'That’s all right, really.';
  if(key==='return')return 'I gave you a hand. You don’t owe me anything for it.';
  if(!ctx.town.support.grateful(n,r.id))return;
  if(key==='glad')return 'That was kind of you.';
  if(key==='feeling')return 'It meant a lot to me that you lent a hand.';
  const what=gift(ctx,r);
  if(what)return 'You did. Thanks for '+what+'.';
  if(r.thanks!=null)return 'You did. I still appreciate it.';
  return r.kind==='gift'?'Yes, thank you for what you gave me.':'You did, thanks. I appreciated the help.';
}
const pending=new WeakMap();
function answer(n,r,key,say,declined=false){
  const out=pass(say);
  out.support={npc:n.id,id:r.id,t:r.t,key,declined};
  pending.set(out,r);
  if(!declined&&key==='memory')out.suggestions.unshift('What did that mean to you?');
  return out;
}
export function supportReply(ctx,n,key,text,channel){
  if(key==='others')return pass('I’ll leave other people to tell their own stories.');
  if(key==='boundary')return pass('Helping each other doesn’t mean either of us owes the other.');
  const r=exchange(ctx,n,key);
  if(!r)return pass('I can’t say I remember that.');
  const quote=words(ctx,n,r,key);
  if(!quote)return pass(quiet);
  if(key==='thanks')return answer(n,r,key,quote);
  const brief={choice:'share',reason:'acknowledge our shared experience',quote};
  const decline={choice:'decline',reason:'privacy',quote:quiet};
  const shy=n.traits?.some(t=>t==='shy'||t==='anxious')&&n.relationshipWithPlayer<20;
  return decide(ctx,n,player,shy?[decline,brief]:[brief,decline],channel,text)
    .then(choice=>answer(n,r,key,choice.quote,choice===decline));
}

// The greeting may wait in a conversation queue. The receipt is still
// unacknowledged if either person moves away before the words are spoken.
function spontaneous(ctx,n,helper){
  const s=ctx.town?.support,t=ctx.time?.worldSeconds;
  if(!s||!personal(ctx,n)||ctx.catchingUp||ctx.time.paused||ctx.time.hold||
    n.life?.collapsed||n.life?.hospital||n.onBus||n.carried||n.driving||n.onPhone||
    n._hzHold||n.override?.hazard||n.animMode==='sleep'||n._topicMem)return;
  if(helper===player){
    if(wary(ctx,n)||ctx.commitments?.active?.(n)||ctx.awareness?.canSee?.(n,ctx.player)===false)return;
  }else if(!personal(ctx,ctx.npcs.get(helper)))return;
  const r=s.list(n).find(x=>x.from===helper&&x.to===n.id&&fresh(x,t));
  if(!r||r.thanks!=null||r.quietUntil>t||t-r.t<900||t-r.t>5*DAY||!s.grateful(n,r.id))return;
  if(s.list(n).some(x=>x.from===helper&&x.to===n.id&&t-x.thanks<DAY))return;
  return r;
}
function greeting(ctx,n,r){
  const what=gift(ctx,r);
  if(what)return 'Thanks for '+what+'. I appreciated it.';
  if(n.traits?.includes('shy'))return 'I just wanted to say thanks. For helping me.';
  return n.traits?.includes('chatty')?'Oh, there you are! Cheers for the hand.':'Thanks for helping me out. I appreciated it.';
}
export function thankYou(ctx,n,helper=player){
  const r=spontaneous(ctx,n,helper);
  if(!r)return;
  const out=answer(n,r,'greeting',greeting(ctx,n,r));
  out.support.helper=helper;
  return out;
}
export function streetThanks(ctx,a,b){
  for(const [n,peer] of [[a,b],[b,a]]){
    const report=thankYou(ctx,n,peer.id);
    if(report)return [n,report.say,{report}];
  }
}
export function supportCurrent(ctx,out,delivered=false){
  const tag=out?.support;
  if(!tag)return true;
  const n=ctx.npcs?.get?.(tag.npc),s=ctx.town?.support;
  if(!s||!personal(ctx,n))return false;
  const hello=tag.key==='greeting';
  const r=hello?spontaneous(ctx,n,tag.helper):exchange(ctx,n,tag.key);
  if(!r||tag.id!==r.id||tag.t!==r.t||pending.has(out)&&pending.get(out)!==r)return false;
  const quote=hello?greeting(ctx,n,r):words(ctx,n,r,tag.key);
  if(!quote||out.say!==(tag.declined?quiet:quote))return false;
  if(delivered){
    if(tag.declined)r.quietUntil=ctx.time.worldSeconds+2*DAY;
    else if(hello||tag.key==='memory'||tag.key==='thanks')s.thank(r.to,r.id);
  }
  return true;
}
