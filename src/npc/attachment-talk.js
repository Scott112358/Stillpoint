import { decide } from './disclosure.js';

const DAY=86400,visitor='player';
const quiet='I’d rather keep that to myself.';
const next='How have you been?';
const questions={
  missed:/^(?:did you (?:miss me|notice (?:my absence|i wasn’t (?:there|around)|i was (?:away|gone)))|have you (?:missed me|noticed my absence)|do you miss me|were you thinking (?:of|about) me)$/,
  worried:/^(?:(?:were|are) you (?:worried|scared|afraid)(?: about me| (?:of|about) losing me| (?:that )?we(?:’re| are| were) drifting apart)?|did you worry(?: about me)?|have you been worried about me|did you think (?:we’d|we would) (?:drift apart|lose touch))$/,
  return:/^(?:i(?:’ve| have)? missed you(?: too)?|i missed our chats(?: too)?)$/,
  bond:/^(?:are we (?:still )?friends|do you (?:care about me|enjoy (?:our chats|my company))|do i matter to you|what do i mean to you)$/,
  space:/^(?:please[, ]+)?(?:i(?:’d like| need| want) (?:some |a bit of )?space|give me (?:some )?space|(?:stop asking|don’t ask)(?: me)? about (?:that|it|my absence))(?:,? please)?$/,
  other:/^(?:who (?:else )?(?:do you (?:miss|care about|worry about)|are you (?:missing|worried about|close to|loyal to)|did you miss|have you missed)|(?:do|did|have|are|were) you (?:miss(?:ing|ed)?|worried about|close to|loyal to) .+|who (?:misses|missed|is missing) me)$/
};
export function attachmentQuestion(text){
  const q=text.trim().toLowerCase().replace(/[?.! ]+$/,'').replaceAll("'","’").replace(/\s+/g,' ');
  return Object.keys(questions).find(key=>questions[key].test(q));
}
const pending=new WeakMap();
const response=(say,stop=true)=>({say,settled:true,interview:true,attachmentPrivate:stop,suggestions:[next]});
export function available(ctx,n,key){
  const t=ctx.time.worldSeconds;
  if(n?.role!=='townsfolk'||!(n.age>=18)||ctx.npcs?.get?.(n.id)!==n||
    n.life?.dead||n.life?.hospital||n.life?.collapsed||n.despawned||n.departed||
    n.carried||n.driving||n._hzHold||n.override?.hazard||ctx.catchingUp||!ctx.player)return;
  const r=ctx.town?.attachment?.get(n,visitor);
  // A request for space does not depend on willingness to confide.
  if(key==='space')return r||ctx.town?.attachment?.people;
  if(!r||!n.metPlayer||!['close','missing'].includes(r.phase)||r.spaceUntil>t||r.noContactUntil>t||
    r.excusedUntil>t||r.quietUntil>t||!r.days||r.last>t||n.relationshipWithPlayer<0||
    ctx.town.support?.pressure?.(n,visitor)>=4||ctx.minds?.avoids?.(n.id,visitor)||
    ctx.minds?.recall?.(n.id,{about:visitor,kind:'crime',n:4})?.some(m=>
      m.source==='self'&&!m.heardFrom?.length&&ctx.time.day-(m.lastDay??m.day)<3))return;
  return r;
}
function gap(ctx,r){
  const t=ctx.time.worldSeconds;
  if(!(r?.noticed<=t&&t-r.noticed<=3*DAY&&r.days>=3&&
    r.history.some(e=>e.kind==='missed'&&e.t===r.noticed&&e.worry>0)))return;
  if(r.phase==='missing')return r.worry;
  if(r.relief>=r.noticed&&r.relief<=t&&t-r.relief<DAY&&
    r.history.some(e=>e.kind==='reunited'&&e.t===r.relief))return r.lastWorry;
}
export function canMeet(ctx,n){
  return n.position&&ctx.player?.position&&!n.hidden&&!n.extHidden&&!n.onPhone&&!n.onBus&&n.animMode!=='sleep'&&
    ctx.awareness?.canSee?.(n,ctx.player,undefined,5)===true&&
    Math.hypot(n.position.x-ctx.player.position.x,n.position.z-ctx.player.position.z)<=5;
}
function words(ctx,n,r,key,channel){
  const face=channel==='face';
  if(face&&!canMeet(ctx,n))return;
  if(key==='space')return 'Of course. I’ll give you some room.';
  const worry=gap(ctx,r);
  if(key==='bond'&&r.days>=3&&r.importance>=25)return n.traits?.includes('shy')?
    'I’m not great at saying it, but I like having you around.':'I look forward to the time we spend together.';
  if(!worry)return;
  if(key==='greeting'){
    if(r.greeted>=r.noticed||r.last>=r.noticed||ctx.time.paused||ctx.time.hold||n._topicMem||
      ctx.commitments?.active?.(n)||n.traits?.some(x=>x==='guarded'||x==='aloof'))return;
    if(n.traits?.includes('shy'))return 'Oh, hello. I was hoping I’d see you again.';
    return worry>=45?'There you are. I’ve missed seeing you. It’s good to have you here.':
      'Oh, hello! I missed you at our usual spot. Lovely to see you.';
  }
  if(key==='missed')return worry>=45?'I did. It felt strange being there without you.':
    'I did notice. I’ve got used to seeing you there.';
  if(key==='worried')return worry>=45?'A bit. I wondered if we were drifting apart.':
    'A little. I thought you might just have other things on.';
  if(key==='return')return face?'I’m glad we’ve got a moment together.':'I’m glad we’re back in touch.';
}
export function attachmentChip(ctx,n){
  if(!ctx.town?.attachment||!ctx.minds?.knowledge)return;
  const r=available(ctx,n);
  if(!r||!canMeet(ctx,n))return;
  if(gap(ctx,r))return r.greeted>=r.noticed?'I missed you too.':'Did you miss me?';
  if(r.days>=3&&r.importance>=25)return 'Do you enjoy my company?';
}

// Only the supplied words can be shared. Keep the identity of the live
// resident and memory outside the response, including while a text waits.
function prepare(ctx,n,r,key,channel,quote){
  const tag={n,r,key,channel,quote,noticed:r.noticed,last:r.last,player:ctx.player};
  return declined=>{
    const out=response(declined?quiet:quote,declined||key==='space');
    out.attachment=true;
    if(!declined&&['return','missed'].includes(key))out.suggestions.unshift('Were you worried about me?');
    if(key==='space')out.suggestions=[];
    pending.set(out,{...tag,declined});
    return out;
  };
}
export function welcome(ctx,n){
  if(!ctx.town?.attachment)return;
  const r=available(ctx,n),quote=r&&words(ctx,n,r,'greeting','face');
  if(quote)return prepare(ctx,n,r,'greeting','face',quote)(false);
}
export function attachmentReply(ctx,n,key,text,channel){
  if(key==='other')return response('I’ll keep other people out of it.');
  const r=available(ctx,n,key);
  if(!r)return response(key==='space'?'Of course. I’ll give you some room.':quiet);
  const quote=words(ctx,n,r,key,channel);
  if(!quote)return response(key==='return'?'That’s kind of you to say.':'I wouldn’t want to give you the wrong idea.');
  const answer=prepare(ctx,n,r,key,channel,quote);
  if(key==='space')return answer(false);
  const share={choice:'share',reason:'say how I feel',quote};
  const decline={choice:'decline',reason:'privacy',quote:quiet};
  const wary=n.traits?.some(x=>x==='guarded'||x==='aloof'||x==='shy')&&n.relationshipWithPlayer<25;
  return decide(ctx,n,visitor,wary?[decline,share]:[share,decline],channel,text,true)
    .then(choice=>answer(choice===decline));
}
export function attachmentCurrent(ctx,out,delivered=false){
  if(!out?.attachment)return true;
  const tag=pending.get(out);
  if(!tag)return false;
  const {n,r,key,channel,quote,declined}=tag;
  if(ctx.player!==tag.player||available(ctx,n,key)!==r||key!=='space'&&(tag.noticed!==r.noticed||tag.last!==r.last)||
    out.say!==(declined?quiet:quote)||words(ctx,n,r,key,channel)!==quote)return false;
  if(delivered){
    pending.delete(out);
    const t=ctx.time.worldSeconds;
    if(declined)r.quietUntil=t+2*DAY;
    else if(key==='space'){
      const a=ctx.town.attachment;
      a.outcome(n,a.start(n,visitor),'space','They asked for space. I’ll respect that.');
    }
    else if(key==='greeting')r.greeted=t;
    else if(gap(ctx,r)&&r.last<r.noticed)ctx.town.attachment.contact(n,visitor,{
      kind:channel==='face'?'welcome':'reply',id:'hello/'+r.noticed,
      text:channel==='face'?'We caught up.':'It was good to hear from them.',place:channel==='face'?n.at:null,quality:1});
  }
  return true;
}
