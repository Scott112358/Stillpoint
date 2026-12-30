import { available, canMeet } from './attachment-talk.js';
import { decide } from './disclosure.js';

const venues={park:'the park',square:'the square',pier:'the pier',promenade:'the promenade',
  marina:'the marina',pub:'the pub',library:'the library',cafe:'the café'};
const keep='Shall we remember this moment?';
const here='Do you remember our time here?';
const any='What do you remember about us?';
const perspectives={company:'For me it was the company.',setting:'For me it was the place.'};
const quiet='I’d rather keep that to myself.';
const pass=say=>({say,interview:true,settled:true,attachmentPrivate:true,suggestions:[]});
const pending=new WeakMap(),spokenIn=new WeakMap();
const questions={
  keep:/^(?:(?:shall|can|could|will) (?:we|you) remember (?:this|this moment|this day|today)|let’s remember this(?: moment)?)$/,
  here:/^(?:do you remember (?:our time here|the time we spent here|that day here|us here)|does this (?:place )?bring back memories)$/,
  any:/^(?:what do you remember about us|do you remember (?:our time together|our moment)|what’s your favourite memory of us|what memories do we share)$/,
  company:/^for me it was the company$/,
  setting:/^for me it was the place$/,
  others:/^(?:(?:tell me about|do you remember|what do you remember about|who was (?:there )?(?:on|at)) (?:your|our|their|[\p{L}’ -]+’s) (?:first date|wedding|family recipe|family tradition|private memories|memories (?:with|of) .+|grandparents?|grandchildren)|who taught you (?:that|the|your) recipe|who do you share memories with|who (?:did you go on your first date|was your first date) with)$/u
};
export function momentQuestion(text){
  const q=text.trim().toLowerCase().replaceAll("'","’").replace(/[?.! ]+$/,'').replace(/\s+/g,' ');
  return Object.keys(questions).find(k=>questions[k].test(q));
}

// Being scheduled to go somewhere doesn't put either participant there.
function placeNow(ctx,n){
  if(!canMeet(ctx,n)||!ctx.awareness.canSee(ctx.player,n,undefined,5))return;
  const positions=[n.position,ctx.player.position];
  const [a,b]=positions.map(p=>ctx.world?.isIndoors?.(p.x,p.z,p.y));
  if(a||b)return a===b&&n.inside&&n.at===a&&['pub','cafe','library'].includes(a)?a:undefined;
  if(n.inside||ctx.world?.playerIndoors)return;
  return ['park','square','pier','promenade','marina'].find(id=>{
    const p=ctx.layout?.placePos?.(id);
    return p&&positions.every(q=>Math.hypot(p.x-q.x,p.z-q.z)<=8);
  });
}
const dayPart=h=>h<6?'night':h<12?'morning':h<17?'afternoon':h<22?'evening':'night';
function viewpoint(n,bond,hour){
  const when=dayPart(hour);
  if(n.traits?.some(t=>t==='shy'||t==='guarded'))
    return {text:'I liked being able to talk without having to fill every silence.',feeling:'at ease',meaning:48};
  if(bond.importance>=40||n.traits?.some(t=>t==='kind'||t==='loyal'))
    return {text:'It was having a bit of time for each other that stayed with me.',feeling:'grateful',meaning:67};
  return {text:'I remember the place most. It made an ordinary '+when+' feel a bit special.',feeling:'fond',meaning:52};
}
const valid=(n,e)=>e.kind==='moment'&&e.person==='player'&&Object.hasOwn(venues,e.place)&&
  e.id===['visitor',n.id,e.place,e.day].join('/');
function facts(ctx,n,key,channel){
  const bond=available(ctx,n),m=ctx.town?.memories;
  if(!m||!bond||!ctx.town.attachment.running()||n._topicMem||n.onBus||
    ctx.commitments?.active?.(n)||channel==='face'&&!canMeet(ctx,n))return;
  const place=channel==='face'&&placeNow(ctx,n);
  if(key!=='any'&&!place)return;
  const entries=m.list(n).filter(e=>valid(n,e)&&e.t<=ctx.time.worldSeconds);
  const e=key==='any'?entries[0]:entries.find(v=>v.place===place);
  if(!e){
    if(key!=='keep'||n.relationshipWithPlayer<10)return;
    const view=viewpoint(n,bond,ctx.time.hour);
    const event={id:['visitor',n.id,place,ctx.time.day].join('/'),kind:'moment',place,private:true,
      detail:'They agreed to remember a conversation here.'};
    if(!m.share(n,'player',event,[view],{preview:true}))return;
    return {place,bond,view,event,say:'I’d like that. Let’s remember this little chat at '+venues[place]+'.'};
  }
  if(key==='greeting'){
    if(e.day>=ctx.time.day||e.lastHello>=ctx.time.day-6||n.traits?.some(t=>t==='guarded'||t==='aloof'))return;
    return {e,place,bond,say:'Oh, hello! It’s nice to see you back at '+venues[place]+'.'};
  }
  if(Object.hasOwn(perspectives,key)){
    if(!n.transcript||spokenIn.get(n.transcript)!==e)return;
    return {e,place,bond,say:e.feeling==='fond'?(key==='setting'?'Me too. I’ll always picture this spot.':
      'Funny, isn’t it? I picture the place first.'):(key==='company'?'Same here. I’m glad we made the time.':
      'I like that. For me it was the chance to talk.')};
  }
  const when=e.day===ctx.time.day?'today':'that '+dayPart(e.hour);
  // Only our own whitelisted phrases may leave the journal. Never interpolate
  // a name, memory, place label, visitor text or a story someone passed on.
  const feeling=e.feeling==='grateful'?'I still think about how we made time for each other.':
    e.feeling==='at ease'?'I felt quite at ease with you.':'That spot still makes me smile.';
  return {e,place:e.place,bond,say:'I remember our chat at '+venues[e.place]+' '+when+'. '+feeling};
}
export function momentChip(ctx,n){
  if(!ctx.town?.memories||!ctx.minds?.knowledge)return;
  const f=facts(ctx,n,'keep','face');
  if(f?.e)return f.e.day<ctx.time.day?here:undefined;
  if(f)return keep;
  if(facts(ctx,n,'any','face')?.e)return any;
}
function again(ctx,n,place){
  if(!ctx.phones?.plans?.openFor||ctx.phones.plans.openFor(n.id)?.length||n._arr?.offer)return;
  const time=place==='pub'?'7pm':'noon';
  return 'Shall we meet at '+venues[place]+' tomorrow at '+time+'?';
}
function receipt(ctx,n,key,channel,f){
  return {n,key,channel,f,owner:ctx.player,day:ctx.time.day,book:ctx.town.memories.people,chat:n.transcript};
}
export function momentGreeting(ctx,n){
  if(!ctx.town?.memories)return;
  const f=facts(ctx,n,'greeting','face');
  if(!f)return;
  const out={say:f.say,moment:true};
  pending.set(out,receipt(ctx,n,'greeting','face',f));
  return out;
}
export function momentReply(ctx,n,key,text,channel){
  if(key==='others')return pass('Those are personal stories. I’ll leave them there.');
  const f=facts(ctx,n,key,channel);
  if(!f)return pass(available(ctx,n)?'I don’t have a memory like that to share just now.':quiet);
  const share={choice:'share',reason:f.e?'reflect on a shared moment':'keep a moment together',quote:f.say};
  const decline={choice:'decline',reason:'privacy',quote:quiet};
  const wary=n.traits?.some(t=>t==='guarded'||t==='shy'||t==='aloof')&&n.relationshipWithPlayer<30;
  const tag=receipt(ctx,n,key,channel,f);
  const choice=Object.hasOwn(perspectives,key)?Promise.resolve(share):
    decide(ctx,n,'player',wary?[decline,share]:[share,decline],channel,text,true);
  return choice.then(pick=>{
    const out=pass(pick.quote);
    out.moment=true;
    if(pick===share){
      out.attachmentPrivate=false;
      if(f.e&&channel==='face'&&key!=='any'&&!Object.hasOwn(perspectives,key))out.suggestions.push(...Object.values(perspectives));
      const invite=again(ctx,n,f.place);
      if(invite)out.suggestions.push(invite);
      out.suggestions.push('How have you been?');
    }
    pending.set(out,{...tag,declined:pick===decline});
    return out;
  });
}
export function momentCurrent(ctx,out,delivered=false){
  if(!out?.moment)return true;
  const tag=pending.get(out);
  if(!tag)return false;
  const {n,key,channel,f,owner,day,declined}=tag;
  if(ctx.town?.memories?.people!==tag.book||channel==='face'&&n.transcript!==tag.chat)return false;
  const now=facts(ctx,n,key,channel);
  if(owner!==ctx.player||day!==ctx.time.day||!now||now.bond!==f.bond||now.e!==f.e||now.place!==f.place||
    now.say!==f.say||out.say!==(declined?quiet:f.say))return false;
  if(!delivered)return true;
  pending.delete(out);
  const t=ctx.time.worldSeconds,m=ctx.town.memories;
  if(key==='greeting'){f.e.lastHello=day;return true;}
  if(declined){f.bond.quietUntil=t+2*86400;return true;}
  if(!f.e){
    m.share(n,'player',f.event,[f.view]);
  }else if(Object.hasOwn(perspectives,key)){
    f.e.visitorView={t,text:perspectives[key]};
    spokenIn.delete(n.transcript);
  }else{
    if(n.transcript&&channel==='face'&&key!=='any')spokenIn.set(n.transcript,f.e);
    m.recall(n,f.e.id,{cue:'visitor',text:'The visitor and I talked about that day again.'});
  }
  return true;
}
