import { observerName } from './culture-view.js';

// Only Observer joins these independent recollections. No lookups against
// cases, actual events or the player's file, and no writes to any mind.
const noteKey=(id,a)=>'account/'+a.event+'/'+a.version+'/'+(a.chain.at(-1)||id);
const stamp=a=>'Day '+a.day+' · '+[Math.floor(a.t/3600)%24,Math.floor(a.t/60)%60].map(i=>String(i).padStart(2,'0')).join(':');
const sense=a=>a.mode==='inferred'?'Inferred':a.mode==='seen'?(a.partial?'Glimpsed':'Saw it'):
  a.source==='self'?'Heard it':'Second-hand';
const channel={call:'Phone call',text:'Text',face:'In person',talk:'Conversation',street:'In the street',
  enquiry:'Enquiry',police:'Police report',chat:'Conversation',gossip:'Gossip'};
const join=(...s)=>s.filter(Boolean).join(' · ');
function put(parent,tag,cls,text=''){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);return el;
}
function picker(parent,field,label,rows,value){
  const line=put(parent,'label','ob-view-pick');
  put(line,'span','',label);
  const select=put(line,'select','');
  select.dataset.view=field;
  for(const [id,caption] of rows)select.append(new Option(caption,id));
  select.value=value;
}
function judgement(a){
  if(a.corrected)return a.kind==='street'?'Earlier view':'Since corrected';
  const feeling=a.doubted?'Doubts this':a.confidence>=.8?'Confident':a.confidence>=.55?'Fairly sure':
    a.confidence>=.3?'Unsure':'Very unsure';
  const revised=a.version==='withdrawn'?'Retraction':a.corrects&&(a.kind==='street'?'Update':'Correction');
  return join(feeling,revised,a.conflict&&'Conflicting accounts',a.corroborated&&'Backed up',a.private&&'Private');
}
function account(box,n,a,name,primary){
  const header=put(box,'div','ob-view-info');
  const label=join(stamp(a),sense(a),a.partial&&a.mode!=='seen'&&'Partial');
  if(primary){
    const b=put(header,'button','ob-origin',label+'  ›');
    b.dataset.memory=noteKey(n.id,a);b.title='Open this memory on the map';
  }else put(header,'span','',label);
  put(header,'span','',judgement(a));
  if(a.chain.length)put(box,'div','ob-sub','From '+[...a.chain].reverse().map(name).join(' → '));
  put(box,'p','ob-quote',a.text);
  if(a.reaction){
    const p=put(box,'p','ob-view-feeling');
    put(p,'strong','','Thought  ');
    put(p,'span','',a.reaction);
  }
  if(a.quote&&a.quote!==a.text){
    const more=put(box,'details','ob-more');
    more.dataset.disclosure='words/'+noteKey(n.id,a);
    put(more,'summary','',join(a.channel==='text'?'Message received':'Words heard',channel[a.channel]));
    put(more,'p','','“'+a.quote+'”');
  }
}
function decision(box,r,event,id){
  if(!r)return;
  if([r.inquiry,...(r.inquiries||[])].some(j=>j&&event&&(j.event===event||j.result?.event===event||j.initial?.event===event)))
    Object.assign(put(box,'button','ob-origin','Follow the investigation  ›').dataset,{page:'inquiries',who:id});
  for(const p of [r.plan,r.prior]){
    if(!p?.evidence?.some(m=>m.event===event))continue;
    const line=put(box,'div','ob-view-action');
    const status=p.status==='done'?'Completed':p.status==='failed'?'Blocked':p===r.plan?'Planned':'Earlier plan';
    put(line,'strong','',join('Day '+p.day,status));
    put(line,'div','',p.goal);
    const receipt=p.link&&r.log?.find(l=>l.link===p.link&&l.outcome);
    if(receipt)put(line,'div','ob-sub',receipt.text);
  }
  const report=r.log?.find(l=>l.kind==='report'&&l.link===event);
  if(report)put(box,'div','ob-view-action',join(stamp(report),report.text));
}
function shared(box,n,sent,name){
  if(!sent.length)return;
  const group=put(box,'details','ob-more ob-view-told');
  group.dataset.disclosure='sent/'+n.id+'/'+sent[0].event;
  put(group,'summary','','What '+n.first+' said  ·  '+sent.length);
  for(const s of sent){
    const line=put(group,'div','ob-line');
    put(line,'strong','','To '+name(s.to));
    put(line,'span','ob-sub','  ·  '+join(stamp(s),channel[s.channel]));
    // A refusal can have a spoken line but its stored text is the withheld account.
    if(s.quote)put(line,'p','','“'+s.quote+'”');
    else if(!s.withheld)put(line,'p','',s.text);
    const what=s.withheld?'Held back':s.lie?'Chose to lie':s.version==='withdrawn'?'Took it back':
      s.corrects?'Corrected an earlier account':'';
    const why=s.reason!=='inform'&&s.reason;
    const motive=join(what,s.challenged&&'Challenged',why&&'Motive · '+why);
    if(motive)put(line,'div','ob-sub',motive);
  }
}
function card(ctx,frag,n,accounts,sent,name,primary){
  const box=put(frag,'section','ob-view-card'+(primary?'':' ob-view-peer'));
  const title=put(box,'div','ob-row');
  put(title,'strong','',name(n.id));
  if(!primary){
    const b=put(title,'button','ob-origin','Follow  ›');
    b.dataset.who=n.id;b.dataset.page='memory';b.dataset.account=noteKey(n.id,accounts[0]);
    b.title='Open this memory in '+n.first+'’s mind';
  }
  if(!accounts.length)put(box,'p','ob-sub','No separate account here. The conversation is recorded below.');
  for(const a of accounts)account(box,n,a,name,primary);
  decision(box,ctx.town?.agency?.of(n.id),accounts[0]?.event||sent[0]?.event,n.id);
  shared(box,n,sent,name);
}

export function perspectives(ctx,n,roster,state,note){
  const k=ctx.minds.knowledge,frag=document.createDocumentFragment();
  const top=put(frag,'div','ob-row');
  put(top,'h3','','Perspectives');
  put(top,'button','ob-origin','‹ Mind map').dataset.page='memory';
  const own=k.list(n.id),sent=k.told(n.id);
  const entries=new Map();
  for(const a of [...own,...sent].sort((a,b)=>Number(!!b.mode)-Number(!!a.mode)||b.t-a.t))if(!entries.has(a.event)){
    const line=a.mode?a.text:a.withheld?'Declined to share':a.quote||a.text;
    entries.set(a.event,join(stamp(a),line.length>60?line.slice(0,59)+'…':line));
  }
  if(!entries.size){
    put(frag,'p','ob-sub ob-empty','No personal accounts yet. Check back after '+n.first+' notices something or talks it over.');
    return frag;
  }
  state.event??=own.find(a=>noteKey(n.id,a)===note)?.event||entries.keys().next().value;
  const event=state.event;
  if(!entries.has(event))entries.set(event,'No longer remembered');
  picker(frag,'event','Event',entries,event);
  const accounts=own.filter(a=>a.event===event),told=sent.filter(s=>s.event===event);
  if(!accounts.length&&!told.length){
    put(frag,'p','ob-sub','This account has faded. Choose another event.');
    return frag;
  }
  const name=id=>{
    if(id==='council')return 'Community notice';
    if(id==='player')return 'the visitor';
    const p=roster.find(q=>q.id===id);
    return p?observerName(ctx,p):'someone else';
  };
  // One event only, and only while this inspector is open. The observer
  // roster excludes hidden story encounters. Never scan on a normal tick.
  const minute=Math.floor(ctx.time.worldSeconds/60);
  if(state.minute!==minute||state.roster!==roster){
    state.roster=roster;state.minute=minute;
    state.peers=[];
    for(const p of roster)if(p!==n&&!p.despawned&&!p.life?.dead){
      const other=k.list(p.id,{event,limit:1})[0];
      if(other)state.peers.push([p.id,join(name(p.id),sense(other))]);
    }
  }
  if(state.peers.length){
    const choices=[['','Just '+n.first],...state.peers];
    picker(frag,'other','Compare with',choices,state.other||'');
  }else put(frag,'p','ob-sub','No other personal account is available to compare.');
  card(ctx,frag,n,accounts,told,name,true);
  const peer=state.other&&roster.find(p=>p.id===state.other&&!p.despawned&&!p.life?.dead);
  if(peer){
    const theirs=k.list(peer.id,{event});
    if(theirs.length)card(ctx,frag,peer,theirs,k.told(peer.id,null,event),name,false);
  }
  return frag;
}
