import { observerName } from './culture-view.js';

const join=(...parts)=>parts.filter(Boolean).join(' · ');
const stamp=t=>Number.isFinite(t)?'Day '+(Math.floor(t/86400)+1)+' · '+
  [Math.floor(t/3600)%24,Math.floor(t/60)%60].map(v=>String(v).padStart(2,'0')).join(':'):'';
const state={open:'Still on their mind',appreciated:'Help received',returned:'Helped each other',
  forward:'Passed it on',released:'Let it go',witnessed:'Saw someone help'};
const progress={pending:'Considering',started:'In progress',done:'Followed through',deferred:'Waiting',
  missed:'Missed',declined:'Declined',expired:'Time ran out',passed:'Passed up'};
const source=s=>s==='jev'?'Jev':s==='local'?'Local':'';
const proof=r=>r.status==='witnessed';
const role=(n,r)=>r.from===n.id?'Help given':state[r.status];
const help=(s,n)=>s?.list(n)||[];
const latest=r=>Math.max(r.t,r.thanks||0,r.closed||0);
function add(parent,tag,text,cls=''){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);return el;
}
function link(parent,label,cls='ob-origin',page='support'){
  const b=add(parent,'button',label,cls);
  b.dataset.page=page;
  return b;
}
function select(root,title,key,values,current){
  const box=add(root,'label',title,'ob-view-pick');
  const pick=add(box,'select','');
  pick.dataset.view=key;
  for(const [id,label] of values)pick.add(new Option(label,id,false,id===current));
}
export function supportLink(root,ctx,n,page){
  const s=ctx.town?.support;
  if(!s)return;
  if(page==='village'){
    link(root,'Helping hands around the village  ›','ob-link').dataset.directory='1';
    return;
  }
  const b=link(root,'','ob-views'),row=help(s,n)[0];
  add(b,'strong','Helping hands  ›');
  add(b,'span',row?join(role(n,row),stamp(row.t)):'See how help travels through the village','ob-sub');
}

// A shared event is remembered at both ends. Prefer the beneficiary’s
// account and never use a witness to reconstruct a private recipient.
function network(s,people){
  const events=new Map();
  for(const n of people.values())for(const r of help(s,n)){
    if(proof(r)||r.from!==n.id&&r.to!==n.id)continue;
    if([r.from,r.to].some(id=>id!=='player'&&!people.has(id)))continue;
    if(r.to===n.id||!events.has(r.id))events.set(r.id,r);
  }
  return events;
}
function directory(root,s,people,name,v){
  const events=network(s,people);
  const all=[...events.values()].sort((a,b)=>latest(b)-latest(a));
  const filters={all:['All help',all],returned:['Helped each other',all.filter(r=>r.status==='returned')],
    forward:['Passed it on',all.filter(r=>r.status==='forward')],
    visitor:['With the visitor',all.filter(r=>r.from==='player'||r.to==='player')]};
  select(root,'Show','filter',Object.entries(filters).map(([k,[label,items]])=>[k,join(label,String(items.length))]),v.filter);
  const rows=filters[v.filter]?.[1]||all;
  if(!rows.length){
    add(root,'p',all.length?'No matching exchanges yet.':'Once someone lends a hand, follow their story here.','ob-sub');
    return;
  }
  const start=Math.min(v.offset||0,Math.floor((rows.length-1)/8)*8);
  if(rows.length>8){
    const nav=add(root,'div','','ob-row');
    if(start)link(nav,'‹ Back').dataset.offset=start-8;
    add(nav,'span',(start+1)+'–'+Math.min(start+8,rows.length)+' of '+rows.length,'ob-sub');
    if(start+8<rows.length)link(nav,'More ›').dataset.offset=start+8;
  }
  for(const r of rows.slice(start,start+8)){
    const b=link(root,'','ob-views');
    b.dataset.who=r.to==='player'?r.from:r.to;b.dataset.support=r.id;
    const later=events.get(r.followup);
    const third=later?.from===r.to&&later.t>=r.t?later.to:null;
    add(b,'strong',name(r.from)+' → '+name(r.to)+(third?' → '+name(third):''));
    add(b,'span',join(stamp(r.t),state[r.status]),'ob-sub');
  }
}
function timeline(parent,t,title,text){
  const step=add(parent,'div','','ob-path-note');
  add(step,'time',join(stamp(t),title));
  add(step,'div',text);
}
function story(root,n,s,people,name,r){
  const witness=proof(r);
  const box=add(root,'section','','ob-path-now');
  add(box,'div',join(stamp(r.t),role(n,r)),'ob-path-title');
  add(box,'div',witness?name(r.from)+' helped someone':name(r.from)+' → '+name(r.to),'ob-quote');
  add(box,'div',witness?'Saw this first-hand.':r.text);
  if(!witness&&Number.isFinite(r.thanks))add(box,'div',join(stamp(r.thanks),name(r.to)+' said thanks'),'ob-path-why');
  if(!witness&&r.to===n.id&&s.open(n,r.from)?.id===r.id)
    add(box,'div','A reason to help in return, if the chance comes.','ob-path-why');
  for(const id of [r.from,r.to])if(people.has(id)&&id!==n.id){
    const b=link(box,'Follow '+name(id)+'  ›');
    b.dataset.who=id;
    if(!witness)b.dataset.support=r.id;
  }
  if(witness)return;
  const origin=r.origin&&help(s,n).find(x=>x.id===r.origin&&x.to===n.id&&x.followup===r.id);
  if(origin)link(root,'‹ Earlier help from '+name(origin.from)).dataset.support=origin.id;
  const person=people.get(r.to);
  const next=person&&r.followup&&help(s,person).find(x=>x.id===r.followup&&!proof(x)&&
    x.from===r.to&&x.t>=r.t&&(people.has(x.to)||x.to==='player'));
  if(next){
    const title=next.to===r.from?'Later':'Passed on';
    timeline(root,next.t,title,name(next.from)+' → '+name(next.to));
    const b=link(root,next.text+'  ›','ob-link');
    b.dataset.who=next.from;b.dataset.support=next.id;
  }else if(Number.isFinite(r.closed))timeline(root,r.closed,state[r.status],
    r.status==='released'?'No longer feels obliged.':'The later details aren’t available.');
}
function reputation(root,n,s,rows,name){
  const known=new Set(rows.filter(r=>proof(r)||r.to===n.id).map(r=>r.from));
  if(!known.size)return;
  add(root,'h3','Who '+n.first+' has seen help');
  for(const id of known){
    const records=rows.filter(r=>r.from===id);
    const direct=records.some(r=>r.to===n.id),seen=records.some(proof);
    const how=join(direct&&'Helped me',seen&&'Saw them help',s.trust(n,id)>0&&'Builds trust');
    const b=link(root,join(name(id),how)+'  ›','ob-link');
    b.dataset.support=records[0].id;
  }
}
export function supportView(ctx,n,roster,view){
  const root=document.createDocumentFragment(),s=ctx.town.support;
  const people=new Map(roster.filter(x=>!x.despawned&&!x.departed&&!x.life?.dead).map(x=>[x.id,x]));
  const name=id=>id==='player'?'The visitor':people.has(id)?observerName(ctx,people.get(id)):'Someone else';
  const top=add(root,'div','','ob-row ob-study-head');
  add(top,'h3','Helping hands');
  if(view.directory){
    link(top,'‹ Village','ob-origin','village');
    directory(root,s,people,name,view);return root;
  }
  link(top,'‹ People','ob-origin','ties');
  link(top,'Village index ›').dataset.directory='1';
  const rows=help(s,n).filter(r=>(r.from==='player'||people.has(r.from))&&
    (proof(r)||r.to==='player'||people.has(r.to)));
  const row=rows.find(x=>x.id===view.support)||rows[0];
  if(row){
    view.support=row.id;
    if(rows.length>1)select(root,'History','support',rows.map(r=>[r.id,join(stamp(r.t),
      proof(r)?'Saw '+name(r.from):r.from===n.id?'Helped '+name(r.to):'From '+name(r.from))]),row.id);
    story(root,n,s,people,name,row);
  }else add(root,'p',n.first+' hasn’t recorded any help yet.','ob-sub');
  const chances=s.needs(n).filter(q=>people.has(q.person)||q.person==='player');
  if(chances.length){
    add(root,'h3','Chances to help');
    for(const q of chances.slice(0,5)){
      if(q.earlier)timeline(root,q.earlier.t,join('Deferred',source(q.earlier.source)),
        q.earlier.action==='rest'?'Rested before deciding.':'Decided to think it over.');
      timeline(root,q.closed??q.decided??q.t,join(progress[q.state],source(q.source)),
        join(name(q.person),q.text,q.reason,q.result));
      if(q.followup&&rows.some(x=>x.id===q.followup))
        link(root,'See what reached them  ›').dataset.support=q.followup;
    }
  }
  reputation(root,n,s,rows,name);
  return root;
}
