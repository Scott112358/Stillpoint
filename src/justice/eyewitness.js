import { willReport } from '../npc/disclosure.js';

const police=n=>/^police/.test(n.jobKey);
const affection=(n,id)=>id==='player'?n.relationshipWithPlayer||0:n.rel?.get(id)?.aff||0;
const knows=(n,p)=>n.rel?.has(p.id)||n.home&&n.home===p.home;
const available=n=>n&&!n.despawned&&!n.departed&&!n.life?.dead&&!n.life?.hospital&&
  !n.life?.collapsed&&!n.carried&&!n.onBus&&!n.driving&&!n.life?.holiday?.away;

function response(ctx,n,c,partial){
  const traits=n.traits||[],past=ctx.minds?.knowledge?.list(n.id,{limit:10})||[];
  const shaken=past.some(m=>m.kind==='crime'&&m.version==='identified'&&m.mode==='seen'&&!m.corrected);
  if(partial){
    if(police(n)||traits.includes('nosy')||traits.includes('sceptical'))
      return {intent:'verify',reaction:'I need to ask what happened before I jump to conclusions.'};
    if(shaken||traits.includes('anxious')||n.needs?.stress>.7)
      return {intent:'avoid',reaction:shaken?'That brought it all back. I need some distance.':'I’d rather steer clear of trouble.'};
    if(traits.includes('kind')||/nurse|doctor|medic/.test(n.jobKey))
      return {intent:'check',reaction:'Someone might need help.'};
    return {intent:'notice',reaction:'I missed the start of that. It could be anything.'};
  }
  if(n.id===c.victim)return {intent:'report',reaction:'I want help with what happened to me.'};
  if(police(n))return {intent:'report',reaction:'I can identify the person. I should call it in.'};
  if(affection(n,c.offender)>25)return {intent:'verify',reaction:'I know them. I want their side before I say anything.'};
  if(affection(n,c.victim)>15||traits.includes('kind'))
    return {intent:'check',reaction:'I’m worried about the person on the receiving end.'};
  if(shaken||traits.includes('anxious'))return {intent:'avoid',reaction:'I don’t want to get mixed up in this.'};
  return {intent:'report',reaction:'I could give the police a description.'};
}

// Capture what was visible at that instant. A later arrival can learn about
// the incident by talking, but cannot be added to the eyewitness list.
export function witnessCrime(ctx,J,P,c){
  const {offender,victim,kind}=c,v=J.person(victim),o=J.person(offender),K=ctx.minds?.knowledge;
  const A=ctx.awareness,hit=kind==='assault',room=A?.room(v);
  const nearest=ctx.layout?.OUTDOOR_PLACES?.find(p=>J.distance(p.center,v)<12);
  const place=room||nearest?.id,where=place?' at '+(ctx.layout?.place?.(place)?.name||place):'';
  const opts={sight:12,detail:hit?7:5,hearing:hit?20:15,peripheral:.35};
  const channel=n=>{
    if(!A?.sense)return P.see(n,v,12)&&P.see(n,o,12)?'seen':null;
    const seen=A.sense(n,v,opts);
    if(seen!=='seen')return seen;
    return A.sense(n,o,opts)==='seen'?'seen':'glimpse';
  };
  const base={event:c.id,kind:'crime',topic:kind,mode:'seen',place,about:[offender,victim]};
  const action=hit?'hit':'stole '+(c.cash?c.goods:'the '+c.goods.toLowerCase())+' from';
  const note=(n,card,delta=0)=>{
    if(K){
      K.record(n.id,card);
      if(offender==='player'&&delta)n.relationshipWithPlayer=Math.max(-100,(n.relationshipWithPlayer||0)+delta);
    }else n.remember?.(card.text,{about:card.about[0],kind:card.kind,rel:delta,key:'incident:'+c.id});
  };
  const who=n=>offender==='player'?(n.metPlayer?'The visitor':'The stranger'):knows(n,o)?o.name:'Someone unfamiliar';
  const names=n=>[offender==='player'||knows(n,o)?offender:null,n===v||knows(n,v)?victim:null].filter(Boolean);
  c.victimSaw=!A?.sense||A.sense(v,o,opts)==='seen';
  if(c.victimSaw)note(v,{...base,version:'identified',confidence:1,valence:-.9,...response(ctx,v,c,false),
    sharedAbout:names(v),text:who(v)+' '+action+' '+v.name+where+'.'},hit?-38:-22);
  else note(v,{event:c.id,topic:hit?'assault':'missing',kind:'event',mode:'seen',version:hit?'hurt':'missing',
    partial:true,confidence:.68,about:[victim],place,intent:'verify',reaction:'I didn’t see who was there.',
    text:hit?v.name+' was struck'+where+'.':v.name+' noticed '+c.goods+' was missing'+where+'.'});
  if(offender!=='player')note(o,{...base,version:'involved',confidence:1,valence:-.6,private:true,
    text:'I '+action+' '+(knows(o,v)?v.name:'someone')+where+'.'});
  v.say?.(hit?'Help! Someone call the police!':c.victimSaw?'Oi! Give that back!':'Where’s it gone?',4);
  c.saw=offender!=='player'&&channel(ctx.player)==='seen';
  if(c.saw){
    c.summary=(o.metPlayer?o.name:'Someone')+(hit?' hit ':' took something from ')+(v.metPlayer?v.name:'a resident')+where+'.';
    K?.record('player',{...base,version:'identified',confidence:.95,text:c.summary,
      sharedAbout:[o.metPlayer&&offender,v.metPlayer&&victim].filter(Boolean)});
  }
  c.witnesses=[];
  for(const n of ctx.npcs.list){
    if(n===o||n===v||!available(n)||n.role==='story'||J.distance(n,v)>opts.hearing)continue;
    const detail=channel(n);
    if(!detail)continue;
    const full=detail==='seen',heard=detail==='heard',reading=response(ctx,n,c,!full);
    if(full){
      c.witnesses.push(n.id);
      const recipient=knows(n,v)?v.name:'another person';
      const act=hit?'hit':'took something from';
      note(n,{...base,...reading,version:'identified',confidence:.94,valence:-.55,
        sharedAbout:names(n),text:who(n)+' '+act+' '+recipient+where+'.'},-8);
    }else{
      const text=heard?'Someone shouted':'There was a commotion';
      note(n,{event:c.id,topic:'commotion',kind:'event',mode:heard?'heard':'seen',place,
        partial:true,version:heard?'shout':'glimpse',text:text+where+'. The cause was unclear.',
        about:[],confidence:heard?.46:.58,valence:-.15,...reading});
    }
    if(!n.override&&!n.chatWith&&!n.talkingToPlayer&&['verify','check'].includes(reading.intent)){
      n.face?.(v.position.x,v.position.z);
      if(!full&&J.distance(n,v)<5)n.say?.(reading.intent==='verify'?'What happened?':'Is everyone all right?',3);
    }
  }
  if(!c.saw&&!c.victimSaw&&!c.witnesses.length){
    c.status='unidentified';c.offender=null;c.closed=J.now();
    c.summary=hit?'Someone was hurt.':'Property went missing.';
  }else c.due=J.now()+(c.saw?180:c.witnesses.length?40:120);
}

// Dispatch only on a surviving first-hand identification, independently of
// how plausible a later rumour sounds. A reluctant witness can reconsider.
export function seekReport(ctx,J,c,call){
  const K=ctx.minds?.knowledge;
  const ids=new Set(c.witnesses||[c.witness]);
  if(c.victimSaw!==false)ids.add(c.victim);
  const people=[...ids].map(J.person).filter(n=>available(n)&&n.age>=14&&
    !J.custody.held(n.id)&&!n.talkingToPlayer&&ctx.phones?.has?.(n.id)!==false&&
    !n.plan?.some(b=>b.kind==='sleep'&&b.s<=ctx.time.hour&&ctx.time.hour<b.e));
  people.sort((a,b)=>Number(police(b))-Number(police(a)));
  for(const n of people){
    if(K&&c.witnesses){
      const account=K.list(n.id,{event:c.id}).find(m=>m.version==='identified'&&m.mode==='seen'&&
        !m.corrected&&!m.partial&&m.about.includes(c.offender)&&m.confidence>=.7);
      if(!account||!willReport(ctx,n,account))continue;
    }
    c.witness=n.id;
    call(c,n.id);
    ctx.town?.agency?.record(n.id,'I called the police about what I saw.',{type:'done',kind:'report',link:c.id});
    return;
  }
  if(J.now()-c.time<86400)c.due=J.now()+300;
  else {c.status='unreported';c.closed=J.now();}
}

export function briefOfficer(ctx,c,officer){
  const K=ctx.minds?.knowledge;
  if(!K||!c.caller||c.caller===officer.id||c.libraryLoan||c.briefed?.includes(officer.id))return;
  const card=K.list(c.caller,{event:c.id}).find(m=>m.mode==='seen'&&m.version==='identified'&&!m.corrected);
  if(!card)return;
  K.tell(c.caller,officer.id,card,{channel:'police',quote:card.text,disclose:true});
  (c.briefed??=[]).push(officer.id);
}
