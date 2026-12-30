// Keep a visit at a real place while one person runs an errand. A wait is
// part of the current outing, not a new phone appointment.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const companion=n=>n.override?.type==='follow'&&n.override.target==='player';
const waiting=/\b(?:wait (?:here|there|for me|a (?:minute|moment|sec))|stay (?:here|there|put|seated)|hold (?:on|tight)|don'?t (?:move|get up)|be right back|i'?ll be back|back in a (?:sec|minute|mo|moment))\b/i;
const table=/\b(?:sit(?: at| by| over| on| here| there| while| and| please| for| down|$|(?=[,.!?]))|take a seat|(?:find(?:ing)?|choos(?:e|ing)|pick(?:ing)?|sav(?:e|ing)|grab(?:bing)?|get(?:ting)?|tak(?:e|ing)|bag(?:ging)?|nab(?:bing)?|claim(?:ing)?|hold(?:ing)?|wait(?:ing)? at) (?:us |yourself )?(?:a |the |that |this |a free )?(?:table|seats?|chair))\b/i;
const errand=/\b(?:i'?ll|let me|i'?m (?:going|off) to|i (?:need|have) to) (?:just )?(?:bring|fetch|order|grab|buy|get|collect|pay for|pick up)\b/i;

// Prefer two chairs facing the same tabletop. The player can still choose
// their own seat. Only the NPC's chair is reserved.
export function visitSeat(ctx,n,used,preferred,room=n.inside&&n.at){
  if(!room)return;
  const spots=ctx.world?.interiors?.[room]?.spots||[];
  const player=ctx.player?.sitting||ctx.player?.position;
  const claimed=used||ctx.npcMind?.sys?.routine?.spotUse?.get(room);
  const seats=[];
  spots.forEach((s,i)=>{
    if(!s.table||s.kind!=='seat'||s.outdoor||s.tag==='staff'||Math.abs((s.y||0)-(n.position.y||0))>1.2)return;
    if(claimed?.has(i)&&i!==n.spot?.i)return;
    if(ctx.npcs?.list?.some(a=>a!==n&&a.spot?.place===room&&a.spot.i===i))return;
    seats.push({...s,i,place:room});
  });
  const centre=s=>({x:s.x+.8*Math.sin(s.rotY),z:s.z+.8*Math.cos(s.rotY)});
  let best,score=Infinity;
  for(const s of seats){
    if(player&&distance(s,player)<.65)continue;
    const pair=seats.some(b=>b!==s&&distance(s,b)<2.2&&distance(centre(s),centre(b))<.6);
    const d=distance(s,n.position)+(pair?0:20)-(s.i===preferred?100:0)-
      (ctx.player?.sitting&&distance(s,player)<2.1?40:0);
    if(d<score){score=d;best=s;}
  }
  return best;
}

export function waitRequest(ctx,n,text){
  if(!companion(n)||n.override.until<=ctx.time.worldSeconds||n._hzHold||n.life?.collapsed)return;
  if(/\b(?:tomorrow|yesterday|last time|remember|did|why|don'?t (?:sit|wait|stay|go|find|grab|get|take)|no need to|can'?t|won'?t|what if|suppose|if you|earlier|you said|would have|i (?:was|can|will|should|could)|could i|should i|shall i)\b/i.test(text))return;
  const sit=table.test(text);
  if(!sit&&!waiting.test(text)&&!(errand.test(text)&&n.inside))return;
  const seated=n.animMode==='sit'&&n.spot?.kind==='seat';
  const seat=sit?visitSeat(ctx,n,undefined,seated?n.spot.i:undefined):null;
  const wait={place:n.inside?n.at:null,seat:seat?.i??(seated?n.spot.i:null)};
  const say=seated?"I'll stay here, then.":seat?"I'll get us a table.":sit?
    "I can't see a free table. I'll wait here.":"Alright, I'll wait here.";
  return {say,wait,settled:true};
}

export function holdVisit(n,wait){
  if(!companion(n))return;
  n.override.wait=wait;
  const outing=n.conversation?.outing;
  if(outing&&wait.place)outing.place=wait.place;
}

// Shared by the give menu and dialogue. Only a successful inventory
// transfer can create this fact. Keep it even after the last five turns.
export function recordGift(ctx,n,item,qty){
  const now=ctx.time.worldSeconds;
  const current=n.conversation;
  const received={item,qty,at:now};
  const meeting=ctx.phones?.plans?.openFor?.(n.id)?.find(r=>r.state==='met');
  if(meeting)meeting.received=received;
  if(!companion(n)||n.override.until<=now)return;
  if(current?.outing)current.outing.received=received;
  if(n.inside&&!n.override.wait)holdVisit(n,{place:n.at,seat:n.spot?.kind==='seat'?n.spot.i:null});
}

// Saying goodbye ends the agreement immediately. Let someone already at
// a table finish their break before returning to their ordinary routine.
export function finishingVisit(ctx,n){
  return !n.override&&n.settled&&n.inside&&n.animMode==='sit'&&
    n.conversation?.restUntil>ctx.time.worldSeconds&&!n._hzHold&&!n.life?.collapsed&&
    !ctx.npcs?.fireClosed?.(n.at);
}

// Story beats may be ahead of the actual conversation. Offer actions
// that make sense right now instead of accepting a date never proposed.
export function visitSuggestions(ctx,n){
  if(!n||!companion(n)||!n.inside||n.override.until<=ctx.time.worldSeconds)return;
  const outing=n.conversation?.outing;
  const options=[];
  if(!n.override.wait&&visitSeat(ctx,n))options.push('Find us a table?');
  const item=outing?.activity==='cuppa'?'tea':outing?.activity;
  if(['tea','coffee','pint'].includes(item)&&!outing.received&&ctx.player?.inventory?.has?.(item,1))
    options.push('Here’s your '+item+'.');
  if(!options.length)options.push('How’s your day going?');
  if(options.length<2)options.push('What’s on your mind?');
  return [...options,'I need to go.'];
}
