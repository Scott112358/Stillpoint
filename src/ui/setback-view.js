import { observerName } from './culture-view.js';

const areas={work:'Looking for work',training:'Vocational training',social:'Meeting up',promise:'Shopping promise',
  groceries:'Household shopping',enterprise:'Starting a business',inquiry:'Investigation',research:'Research',
  ambition:'Personal goal',joint:'Shared project'};
const obstacles={vacancy:'The vacancy closed',lesson:'A lesson was missed',postponed:'A meeting fell through',
  errand:'The errand stalled',shortage:'Shopping fell short',funding:'Funding fell through',site:'A shift fell through',
  schedule:'Plans clashed',missed:'A session was missed',funds:'The cost was too high',unseen:'Nothing to observe',
  no_peer:'Nobody available',press:'Publication held up',no_page:'No useful reading',work:'Work took priority',
  school:'School took priority',sleep:'Time for sleep',promise:'An existing commitment',transit:'Delayed in transit',
  short:'Too little time on site',journey:'Ran out of time',conversation:'Stopped to talk',meeting:'A meeting took priority',
  energy:'Too tired to continue',away:'Away from the village',diverted:'Called away'};
const progress={work:'Choosing a course',training:'Time set aside for a lesson',social:'Waiting to meet',
  promise:'Trying to fulfil the errand',groceries:'Trying to get supplies',enterprise:'Trying to open a business',
  inquiry:'Following a lead',research:'Time set aside for research',ambition:'Session planned',joint:'Shift planned'};
const results={work:'Chose a course',training:'Attended a lesson',social:'Met in person',promise:'Shopping handed over',
  groceries:'Food supplies restored',enterprise:'Opened a business',inquiry:'Completed the check',
  research:'Made progress on the research',ambition:'Completed one session',joint:'Completed a shift'};
const decisions={retry:'Try again',adapt:'Change approach',help:'Ask for help',rest:'Rest first',defer:'Think it over',drop:'Let it go'};
const states={waiting:'Waiting',started:'In progress',done:'Step completed',dropped:'Set aside',expired:'Time ran out'};
const active=r=>['waiting','started'].includes(r.state);
const rows=(ctx,n)=>(ctx.town?.agency?.of?.(n.id)?.setbacks||[]).filter(r=>Object.hasOwn(areas,r.domain)&&Object.hasOwn(states,r.state));
const join=(...parts)=>parts.filter(Boolean).join(' · ');
const count=(i,s)=>i+' '+s+(i===1?'':'s');
const stamp=t=>'Day '+(Math.floor(t/86400)+1)+' · '+[Math.floor(t/3600)%24,Math.floor(t/60)%60].map(x=>String(x).padStart(2,'0')).join(':');
const obstacle=c=>Object.hasOwn(obstacles,c)?obstacles[c]:'Plans interrupted';
const source=s=>s==='jev'?'Jev':s==='local'?'Local':'';
const outcome=(d,s)=>s==='done'?results[d]:s==='started'?progress[d]:states[s];

function add(parent,tag,text,cls=''){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);return el;
}
function link(parent,label,cls='ob-origin',page='setbacks'){
  const b=add(parent,'button',label,cls);
  b.dataset.page=page;
  return b;
}
export function setbackLink(parent,ctx,n,page){
  const all=rows(ctx,n),current=all.find(active);
  if(page==='day'&&!current)return;
  if(page==='village'){
    link(parent,'Setbacks around the village  ›','ob-link').dataset.directory='1';
    return;
  }
  const r=current||all[0];
  const b=link(parent,'','ob-views');
  add(b,'strong','Setbacks & resolve  ›');
  add(b,'span',r?join(areas[r.domain],outcome(r.domain,r.state)):'See how the village handles obstacles','ob-sub');
}
function directory(root,ctx,roster,view){
  const all=[];
  for(const n of roster)if(!n.despawned&&!n.departed&&!n.life?.dead)
    for(const r of rows(ctx,n))all.push({n,r});
  all.sort((a,b)=>b.r.updated-a.r.updated);
  const open=all.filter(x=>active(x.r)),past=all.filter(x=>!active(x.r));
  const line=add(root,'div','','ob-row');
  add(line,'h3','Across the village');
  link(line,'‹ Village','ob-origin','village');
  const label=add(root,'label','Show','ob-view-pick'),select=add(label,'select','');
  select.dataset.view='filter';
  for(const [id,title,number] of [['all','Open first',all.length],['active','Still open',open.length],['recent','Closed',past.length]]){
    select.add(new Option(join(title,String(number)),id,false,view.filter===id));
  }
  const list=view.filter==='recent'?past:view.filter==='active'?open:open.concat(past);
  if(!list.length){add(root,'p','No matching setbacks yet.','ob-sub');return;}
  const offset=Math.min(view.offset||0,Math.floor((list.length-1)/8)*8);
  if(list.length>8){
    const nav=add(root,'div','','ob-row');
    if(offset)link(nav,'‹ Back').dataset.offset=offset-8;
    add(nav,'span',(offset+1)+'–'+Math.min(offset+8,list.length)+' of '+list.length,'ob-sub');
    if(offset+8<list.length)link(nav,'More ›').dataset.offset=offset+8;
  }
  for(const {n,r} of list.slice(offset,offset+8)){
    const b=link(root,'','ob-views');
    b.dataset.who=n.id;b.dataset.setback=r.id;
    add(b,'strong',join(observerName(ctx,n),areas[r.domain])+'  ›');
    add(b,'span',join(outcome(r.domain,r.state),stamp(r.updated)),'ob-sub');
  }
}

// The Observer can inspect a decision. The conversation path never
// reuses these notes. Enquiry evidence belongs in its own guarded view.
function story(root,row,now){
  const {domain:d,state:s,history=[]}=row;
  const card=add(root,'section','','ob-path-now');
  add(card,'div',join(areas[d],states[s]),'ob-path-title');
  add(card,'p',s==='waiting'?obstacle(row.code):outcome(d,s),'ob-quote');
  if(row.goal)add(card,'div','Goal · '+row.goal,'ob-path-why');
  add(card,'div',join(count(row.attempts,'attempt'),count(row.deferrals,'delay'),'Priority '+row.importance+'/5'),'ob-sub');
  if(Number.isFinite(row.determination)){
    add(card,'div','Determination at last choice · '+row.determination+'/100','ob-path-why');
    add(add(card,'div','','ob-path-meter'),'i','').style.width=row.determination+'%';
  }
  if(active(row)){
    const gate=now>=row.until?'Time is up':s==='started'?'Awaiting the result':
      row.next>=row.until?'No further attempt due':row.next>now?'Reconsider from '+stamp(row.next):'Waiting for a free moment';
    add(card,'div',gate,'ob-path-why');
    add(card,'div','Deadline · '+stamp(row.until),'ob-sub');
  }
  add(root,'h3','What happened');
  for(const [i,h] of history.entries()){
    if(i&&h.text===history[i-1].text&&h.state==='dropped')continue;
    const note=add(root,'div','','ob-path-note');
    const label=h.code?'Obstacle':Object.hasOwn(decisions,h.action)?decisions[h.action]:states[h.state];
    add(note,'time',join(stamp(h.t),label,source(h.source)));
    const line=d==='inquiry'&&h.state==='done'?results.inquiry:h.text||outcome(d,h.state);
    add(note,'div',line);
  }
}
export function setbackView(ctx,n,roster,view){
  const root=document.createDocumentFragment(),all=rows(ctx,n);
  const top=add(root,'div','','ob-row ob-study-head');
  add(top,'h3','Setbacks & resolve');
  link(top,'‹ Plans','ob-origin','plans');
  if(view.directory||!all.length){
    if(!all.length&&!view.directory)add(root,'p','No setbacks recorded for '+n.first+' yet.','ob-sub');
    directory(root,ctx,roster,view);
    return root;
  }
  link(top,'Village index ›').dataset.directory='1';
  const row=all.find(r=>r.id===view.setback)||all.find(active)||all[0];
  view.setback=row.id;
  if(all.length>1){
    const select=add(add(root,'label','Follow','ob-view-pick'),'select','');
    select.dataset.view='setback';
    for(const r of all)select.add(new Option(join(areas[r.domain],states[r.state],stamp(r.since)),r.id,false,r===row));
  }
  story(root,row,ctx.time.worldSeconds);
  if(row.domain==='research'){
    const b=link(root,'Research journal ›','ob-link','research');
    if(row.data?.subject)b.dataset.subject=row.data.subject;
  }
  if(row.domain==='inquiry')link(root,'Investigations ›','ob-link','inquiries');
  return root;
}
