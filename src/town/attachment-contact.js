import { closeRequest, contactable, readRequest, sendRequest } from './persistence-contact.js';
import { estranged } from './estrangement.js';
import { canWrite, leaveVisit, setOut, visitProgress, visitWindow } from './attachment-visit.js';
import { DAY, hash, makeU } from './util.js';

const paused=ctx=>ctx.time.paused||ctx.time.hold||ctx.catchingUp||ctx.lives?.inFastForward?.();
const boundary=(r,t)=>r&&(r.spaceUntil>t||r.noContactUntil>t||['grieving','away','distant'].includes(r.phase));
function allowed(ctx,n,p,r){
  const t=ctx.time.worldSeconds,A=ctx.town.attachment;
  if(!contactable(ctx,n,p)||A.get(n,p)!==r||boundary(r,t)||estranged(ctx,n,p)||
    estranged(ctx,p,n)||ctx.generations?.bonds?.get?.(n,p)?.hurt)return false;
  return !boundary(A.get(p,n),t);
}
export function contactOptions(ctx,n,row){
  const p=ctx.npcs.get(row.person);
  if(paused(ctx)||row.contact||row.phase!=='missing'||!allowed(ctx,n,p,row)||!canWrite(ctx,n)||
    ctx.town.attachment.get(p,n)?.contact||n.life?.today?.expecting?.until>ctx.time.worldSeconds)return [];
  const options=[{action:'check',key:p.id,label:'Send a quiet message asking how they are'}];
  if(n.home!==p.home&&ctx.lives?.divert&&visitWindow(ctx,n,2.5))
    options.push({action:'visit',key:p.id,label:'Ask if they would like a visit today'});
  return options;
}
export function tryContact(ctx,n,row,action){
  const no={state:'blocked',text:'It wasn’t a good time to get in touch.'};
  if(!contactOptions(ctx,n,row).some(x=>x.action===action))return no;
  const t=ctx.time.worldSeconds,visit=action==='visit';
  const q={id:['check',n.id,row.person,action,Math.floor(t)].join('/'),from:n.id,to:row.person,
    action,day:ctx.time.day,until:t+(visit?3600:18*3600)};
  sendRequest(ctx,q,n.id,row.person,visit?
    'I’ve missed you. Would you like me to pop round for a chat in the next hour or so? No pressure.':
    'I’ve been thinking about you. How are you doing? No rush to reply.','checkin',q.until);
  if(ctx.phones.network?.request&&!q.sms)return no;
  row.contact=q;
  return {state:'sent',text:visit?'I asked if they’d like a visit.':'I sent a message to see how they were.'};
}

const responses={
  space:'I need some space, please. Let me get in touch when I’m ready.',
  visit:'Yes please, I’m at home. Come round for a chat.',
  decline:'Thanks for thinking of me. I’d rather leave the visit for now.',
  sick:'I’ve been under the weather. I’m taking a couple of days to rest.',
  short:'I’m short of food at the moment.',
  money:'Money’s tight and I’m short of food at home.',
  lonely:'I’ve been feeling a bit lonely. I could do with some company.',
  care:'I’ve been looking after someone. I’ll be busy for the rest of today.',
  hello:'It’s good to hear from you. Thanks for checking in.'
};

// Only the person writing the answer can decide what to disclose.
// The private reply is held in the exchange until the other phone reads it.
function answer(ctx,p,n,q){
  const U=makeU(ctx),aff=p.rel?.get(n.id)?.aff||0,t=p.life.today;
  const trust=aff+(ctx.town.support?.trust(p,n)||0);
  const guarded=U.has(p,['guarded','proud','aloof']);
  const draw=hash([p.id,n.id,q.day,'answer'])%100;
  if(aff<0||p.needs?.stress>.92&&trust<25)return 'space';
  if(draw>=68+trust-(guarded?18:0))return;
  const confide=trust>=(guarded?45:24)&&draw<48+trust;
  const home=p.inside&&p.at===p.home;
  if(q.action==='check'&&confide&&home&&!t?.confided&&p.home!==n.home){
    const shortage=ctx.econ?.pantry?.(p.home)?.food<(ctx.econ?.householdInfo?.(p.home)?.members?.length||1);
    if(shortage)return p.life.borrowDay===U.day()||ctx.econ?.account?.(p.id)?.balance<10?'money':'short';
  }
  if(confide&&(t?.sick||p.life.ill))return 'sick';
  if(confide&&t?.caring)return 'care';
  if(q.action==='visit')return trust>=20&&draw<40+trust&&visitWindow(ctx,p,2.5)?'visit':'decline';
  if(confide&&!t?.confided&&p.needs?.social<.45&&p.home!==n.home)return 'lonely';
  return 'hello';
}

function sharedConcern(ctx,n,p,q){
  const s=ctx.town.support,U=makeU(ctx),t=p.life.today;
  if(!s||!t||t.confided&&t.confided.id!==q.id||!['short','money','lonely'].includes(q.reply))return;
  const kind=q.reply==='lonely'?'company':'groceries';
  const evening=U.hour()>=17,until=evening?U.at(U.day()+1,15):U.now()+8*3600;
  const v=s.need({id:q.id,person:p.id,knownBy:n.id,kind,text:responses[q.reply],until});
  if(!v)return;
  t.confided={id:v.id,to:n.id,kind};
  p.life.eveningConfidence=evening?{...t.confided,until,home:p.home}:null;
}

export function tickContact(ctx,n,row){
  const q=row.contact;
  if(!q)return;
  if(paused(ctx)){if(ctx.catchingUp||ctx.lives?.inFastForward?.())delete q.since;return;}
  const A=ctx.town.attachment,p=ctx.npcs.get(row.person),t=ctx.time.worldSeconds;
  function end(state,text){
    closeRequest(ctx,q);
    if(state==='cancelled')leaveVisit(ctx,n,q);
    if(p?.life?.today?.expecting?.id===q.id)delete p.life.today.expecting;
    delete row.contact;
    if(q.reply==='space')row.noContactUntil=t+30*DAY;
    if(state&&!['grieving','distant','away'].includes(row.phase))A.outcome(n,row,state,text);
  }
  if(q.from!==n.id||q.to!==row.person||!Number.isFinite(q.until)||!allowed(ctx,n,p,row))
    return end('cancelled','I left things there.');
  if(q.visiting){
    const result=visitProgress(ctx,n,p,q);
    if(!result)return;
    if(result!=='met')return end('cancelled','The visit fell through.');
    const met={id:'met/'+q.id,kind:'visit',quality:3,place:q.place,text:'We spent time together at home.'};
    A.contact(n,p,met);A.contact(p,n,met);
    return end('met','We had time for a proper chat.');
  }
  if(t>=q.until)return end('silence','I didn’t hear back in time.');
  if(q.waiting)return;
  const writer=q.replied?p:n,reader=q.replied?n:p;
  const read=readRequest(ctx,q,writer.id,reader.id,'checkin',q.until);
  // Finding out how a friend is only takes a read. Composing a first
  // reply still takes free time, and a visit has its own diary checks.
  if(read===undefined||read&&!q.replied&&!canWrite(ctx,reader,true))return;
  if(!read)return end('silence','I didn’t hear back in time.');
  closeRequest(ctx,q);
  if(!q.replied){
    const reply=answer(ctx,p,n,q);
    if(!reply){q.waiting=true;return;}
    q.reply=reply;q.replied=true;q.yes=reply==='visit';
    q.id+='/'+hash(reply);
    if(q.yes)q.place=p.home;
    if(reply==='sick')q.excused=t+2*DAY;
    if(reply==='care')q.excused=ctx.time.day*DAY;
    sendRequest(ctx,q,p.id,n.id,responses[reply],'checkin',q.until);
    if(ctx.phones.network?.request&&!q.sms){q.waiting=true;return;}
    if(p.life.today&&['short','money','lonely'].includes(reply))p.life.today.confided={id:q.id,to:n.id};
    if(reply!=='space')A.contact(p,n,{id:'reply/'+q.id,kind:'reply',quality:1,text:'I replied to their message.'});
    return;
  }
  if(!Object.hasOwn(responses,q.reply)||!q.id?.endsWith('/'+hash(q.reply))||q.yes!==(q.reply==='visit'))
    return end('cancelled','We lost touch.');
  if(q.reply==='space')return end('space','They asked for space. I’ll respect that.');
  const line='They replied, “'+responses[q.reply]+'”';
  A.contact(n,p,{id:'reply/'+q.id,kind:'reply',quality:1,text:line});
  if(q.excused>t)A.excuse(n,p,q.excused,line);
  sharedConcern(ctx,n,p,q);
  if(!q.yes)return end();
  if(q.action!=='visit'||!setOut(ctx,n,p,q))return end('cancelled','We couldn’t fit the visit in.');
  A.outcome(n,row,'arranged','They said yes. I set out to see them.');
}
