import { JOBS } from '../npc/jobs.js';
import { researchAimStatus } from '../town/research-goals.js';
import { observerName } from './culture-view.js';

const stages={curious:'Curious',exploring:'Exploring',committed:'Committed',expert:'Expert',dormant:'Dormant'};
const actions={field:'Field visit',study:'Library study',meet:'Compare notes',publish:'Prepare a manuscript',defer:'Taking a break'};
const statuses={travelling:'On the way',working:'In progress',done:'Finished',interrupted:'Interrupted',
  inconclusive:'No new findings',deferred:'Put aside'};
const kinds={seen:'Observed',read:'Read',heard:'Heard',discussed:'Discussion',submitted:'Submitted',published:'Published',inferred:'Inferred'};
const join=(...parts)=>parts.filter(Boolean).join(' · ');
const day=t=>Number.isFinite(t)?'Day '+(1+Math.floor(t/86400)):'';
const clock=t=>[Math.floor(t/3600)%24,Math.floor(t/60)%60].map(i=>String(i).padStart(2,'0')).join(':');
const label=topic=>topic[0].toUpperCase()+topic.slice(1);
const active=s=>['travelling','working'].includes(s.plan?.status);
const current=p=>p&&!p.despawned&&!p.departed&&!p.life?.dead;
const subjects=(ctx,n)=>ctx.town?.agency?.of?.(n.id)?.research||[];
const main=rows=>rows.find(active)||rows.find(s=>s.phase!=='dormant')||rows[0];
const place=(ctx,id)=>id&&ctx.layout?.place?.(id)?.name;
function put(root,tag,text='',cls=''){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;root.append(el);return el;
}
function link(root,text,page='research',cls='ob-origin'){
  const b=put(root,'button',text,cls);
  b.dataset.page=page;return b;
}
function picker(root,field,text,items,value){
  const box=put(root,'label','','ob-view-pick');
  put(box,'span',text);
  const select=put(box,'select');
  select.dataset.view=field;
  for(const [key,title] of items)select.append(new Option(title,key));
  select.value=value;
}
export function researchLink(root,ctx,n,onlyActive=false){
  const s=main(subjects(ctx,n));
  if(onlyActive&&(!s||!active(s)))return;
  const b=link(root,'','research','ob-views');
  put(b,'strong',onlyActive?actions[s.plan.action]+'  ›':'Interests & research  ›');
  put(b,'span',s?join(active(s)?statuses[s.plan.status]:stages[s.phase],s.title):
    'Explore what other villagers are studying','ob-sub');
}

// Browse only the Observer roster. Cache for one simulation minute while
// this index is open. No scans on the Mind page or during ordinary play.
function directory(root,ctx,roster,state){
  const minute=Math.floor(ctx.time.worldSeconds/60);
  if(state.roster!==roster||state.minute!==minute){
    state.roster=roster;state.minute=minute;
    const entries=roster.filter(current).flatMap(p=>subjects(ctx,p).map(s=>({p,s})));
    state.entries=entries.sort((a,b)=>Number(active(b.s))-Number(active(a.s))||
      Number(a.s.phase==='dormant')-Number(b.s.phase==='dormant')||b.s.last-a.s.last);
  }
  const entries=state.entries.filter(({p})=>current(p));
  if(!entries.length){
    put(root,'p','No research notes yet. An ordinary walk or a visit to the library can spark an interest.','ob-sub');
    return;
  }
  const fields=[...new Set(entries.map(({s})=>s.topic))].sort();
  if(!fields.includes(state.field))state.field='';
  const list=entries.filter(({s})=>!state.field||s.topic===state.field);
  picker(root,'field','Browse',[['','All interests'],...fields.map(f=>[f,label(f)])],state.field);
  const size=8,start=state.offset<list.length?state.offset:0;
  const line=put(root,'div','','ob-row');
  put(line,'span',(start+1)+'–'+Math.min(start+size,list.length)+' of '+list.length,'ob-theme');
  if(start)put(line,'button','‹ Previous','ob-origin').dataset.offset=start-size;
  if(list.length>start+size)put(line,'button','Next ›','ob-origin').dataset.offset=start+size;
  for(const {p,s} of list.slice(start,start+size)){
    const b=put(root,'button','','ob-backlink');
    b.dataset.who=p.id;b.dataset.subject=s.id;
    put(b,'span',join(observerName(ctx,p),active(s)?statuses[s.plan.status]:stages[s.phase],
      s.publication&&'Published',day(s.last)));
    put(b,'div',s.title+'  ›');
  }
}

function snapshot(root,s){
  const card=put(root,'section','','ob-path-now');
  const line=put(card,'div','','ob-row');
  put(line,'span',join(label(s.topic),stages[s.phase]),'ob-path-title');
  put(line,'span','Since '+day(s.started).toLowerCase(),'ob-sub');
  put(card,'p',s.title,'ob-quote');
  const bars=put(card,'div','','ob-study-levels');
  for(const [key,title] of [['interest','Interest'],['expertise','Expertise']]){
    const level=Math.round(s[key]);
    const item=put(bars,'div',title+'  '+level+'/100','ob-path-values');
    put(put(item,'div','','ob-path-meter'),'i').style.width=level+'%';
  }
  const count=(n,word)=>n+' '+word+(n===1?'':'s');
  put(card,'div',join(count(s.days,'day')+' of study',count(s.visits,'visit'),count(s.readings,'reading'),
    s.publication?'Published':s.submission?.failed?'Submission failed, can try again':s.submission?'Submitted, waiting':''),'ob-sub');
  if(s.resumed)put(card,'div','Interest revived · '+day(s.resumed),'ob-path-why');
  if(s.bookmark)put(card,'div',join('Private bookmark · '+day(s.bookmark.stopped),
    s.bookmark.finished?'Returned to reading · '+day(s.bookmark.finished):'Reading interrupted'),'ob-path-why');
}
function plan(root,ctx,s){
  const p=s.plan;
  if(!p)return;
  const row=put(root,'section','','ob-view-card');
  put(row,'strong',join(actions[p.action],statuses[p.status]));
  put(row,'div',join(day(p.started),place(ctx,p.place),
    active(s)&&p.until?'Until '+clock(p.until):clock(p.started),p.source==='jev'?'Jev':p.source==='local'?'Local':''),'ob-sub');
  if(p.reason)put(row,'p',p.reason,'ob-view-feeling');
  if(p.text&&p.status!=='done')put(row,'div',p.text);
}
function connections(root,ctx,n,s,roster){
  const people=(s.peers||[]).map(id=>roster.find(p=>p.id===id)).filter(current);
  const g=s.society&&ctx.town.agency.groups.list().find(g=>g.id===s.society);
  const position=g&&(g.leader===n.id?'Chair':g.members.includes(n.id)?'Member':g.invited.includes(n.id)?'Invited':'');
  if(!people.length&&!position)return;
  put(root,'h3','Shared interests');
  if(position)link(root,join(g.name,position)+'  ›','groups','ob-link');
  const circle=ctx.town.society?.person?.(n.id)?.circle;
  for(const p of people){
    const c=s.contacts?.find(c=>c.person===p.id);
    const role=c?.role==='mentor'?'Mentored':c?.role==='learner'?'Learned from':'Compared notes with';
    const other=subjects(ctx,p);
    const same=other.find(a=>a.id===s.id)||other.find(a=>a.topic===s.topic);
    const row=put(root,'div','','ob-row');
    const b=put(row,'button',role+' '+observerName(ctx,p)+'  ›','ob-origin');
    b.dataset.who=p.id;
    if(same)b.dataset.subject=same.id;
    else b.dataset.page='ties';
    put(row,'span',join(circle?.includes(p.id)&&'Close friend',day(c?.t),place(ctx,c?.place)),'ob-sub');
  }
}
function journal(root,ctx,n,s,roster){
  function entry(parent,a){
    const row=put(parent,'div','','ob-path-note');
    const source=['discussed','heard'].includes(a.mode)&&roster.find(p=>p.id===a.source&&current(p));
    const mode=a.failed?'Submission failed':typeof a.threat==='boolean'?'Register check':kinds[a.mode];
    put(row,'time',join(day(a.t),mode,source&&observerName(ctx,source),
      a.age&&a.age!==n.age&&'Age '+a.age,a.private&&'Private',a.corrected?'Corrected':a.doubted?'Doubted':''));
    put(row,'p',a.text);
    if(a.event===s.origin?.event&&s.reason)put(row,'div',s.reason,'ob-view-feeling');
    if(a.event===s.publication?.event&&!a.private){
      // Preview the author's published finding without borrowing the copy
      // or recording a library visit, a page turn or a reader.
      const book=ctx.library?.get?.(a.book);
      const finding=book?.pages?.[0]?.split('What I found\n\n')[1];
      if(book?.published&&book.authorId===n.id&&finding)put(row,'p',finding,'ob-view-feeling');
    }
  }
  if(s.origin){
    put(root,'h3','How it began');
    entry(root,s.origin);
  }
  if(s.ambition){
    const a=s.ambition,status=researchAimStatus(n,s);
    const outcome={achieved:'Achieved',retired:'Retired',closed:'No longer pursuing',dormant:'On hold'}[status];
    const row=put(root,'section','','ob-view-card ob-view-peer');
    put(row,'strong',join('Ambition',day(a.started)));
    put(row,'p',a.why,'ob-view-feeling');
    const job=JOBS[a.job]?.label;
    if(job)put(row,'div',join(a.goal==='promotion'?'Promotion goal':'Career interest',job),'ob-sub');
    if(outcome)put(row,'div',join(outcome,day(a.finished)),'ob-path-why');
  }
  connections(root,ctx,n,s,roster);
  const notes=[...s.notes].reverse().concat(s.study,s.risk,s.submission,s.publication)
    .filter(a=>a&&a.event!==s.origin?.event).sort((a,b)=>a.t-b.t);
  const rows=[...new Map(notes.map(a=>[a.event,a])).values()];
  if(!rows.length)return;
  put(root,'h3','Research journal');
  if(rows.length>6){
    const older=rows.splice(0,rows.length-5);
    const more=put(root,'details','','ob-more');
    more.dataset.disclosure='journal/'+n.id+'/'+s.id;
    put(more,'summary','Earlier notes · '+older.length);
    for(const a of older)entry(more,a);
  }
  for(const a of rows)entry(root,a);
}

export function researchView(ctx,n,roster,state){
  const root=document.createDocumentFragment(),rows=subjects(ctx,n);
  const top=put(root,'div','','ob-row ob-study-head');
  put(top,'h3','Interests & research');
  link(top,'‹ Mind map','memory');
  if(state.directory||!rows.length){
    if(!rows.length)put(root,'p',n.first+' hasn’t started a research journal yet.','ob-sub');
    else link(root,'‹ '+n.first+'’s journal');
    put(root,'h3','Around the village');
    directory(root,ctx,roster,state);
    return root;
  }
  link(top,'Village index ›').dataset.directory='1';
  const s=rows.find(a=>a.id===state.subject)||main(rows);
  state.subject=s.id;
  if(rows.length>1)picker(root,'subject','Subject',rows.map(a=>[a.id,a.title]),s.id);
  snapshot(root,s);
  plan(root,ctx,s);
  journal(root,ctx,n,s,roster);
  return root;
}
