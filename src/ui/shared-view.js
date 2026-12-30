import { observerName } from './culture-view.js';
import { portrait } from '../pixel/art/villager.js';

const join=(...v)=>v.filter(Boolean).join(' · ');
const pad=x=>String(x).padStart(2,'0');
const clock=h=>pad(Math.floor(h)%24)+':'+pad(Math.floor(h*60)%60);
const stamp=t=>'Day '+(1+Math.floor(t/86400))+' · '+clock(t/3600);
const dates=['Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays','Sundays'];
const kinds={date:'A date',wedding:'Wedding',evening:'An evening together',company:'Time together',work:'A helping hand at work',table:'A meal at home',
  reunion:'Reunion',outing:'Day out',place:'Watching birds',recipe:'Cooking together',moment:'A chat to remember'};
const stages={wish:'Hoping to return',proposed:'Invitation sent',agreed:'Agreed to meet',kept:'Met again',
  dormant:'Fallen quiet',ended:'Ended'};
const titles={proposed:'Invitation',agreed:'Agreed',kept:'Together again',recall:'Remembered',
  wish:'An idea',missed:'Missed',declined:'Declined',ended:'Ended',dormant:'Fallen quiet'};
const heading=e=>e.first&&e.kind==='date'?'First date':kinds[e.kind]||'Time together';
const episodes=(ctx,n)=>ctx.town?.memories?.list(n)||[];
const customs=(ctx,n)=>ctx.town?.heritage?.list(n)||[];
const key=item=>item.e?'e/'+item.e.id:'h/'+item.h.id;
const order=(x,y)=>y.t-x.t;
function stories(ctx,n){
  return [...episodes(ctx,n).map(e=>({n,e,t:e.history[0]?.t??e.t})),
    ...customs(ctx,n).map(h=>({n,h,t:Math.max(h.last,h.civicTime||0)}))].sort(order);
}
function add(parent,tag,text,cls=''){
  const node=document.createElement(tag);
  node.textContent=text;node.className=cls;parent.append(node);return node;
}
function button(parent,title,page='shared',cls='ob-origin'){
  const b=add(parent,'button',title,cls);b.dataset.page=page;
  return b;
}
function go(parent,label,who,entry){
  const link=button(parent,label+'  ›');
  Object.assign(link.dataset,{who,entry});
}
function pick(root,title,field,items,selected){
  const s=add(add(root,'label',title,'ob-view-pick'),'select','');
  s.dataset.view=field;
  for(const [id,value] of items)s.add(new Option(value,id,false,id===selected));
}
function when(parent,t,label,text){
  const point=add(parent,'div','','ob-path-note');
  add(point,'time',join(stamp(t),label));
  add(point,'p',text);
  return point;
}
const title=({e,h})=>e?join(heading(e),e.name):h.title;
const preview=({e,h})=>e?join('Day '+e.day,title({e})):join(h.kind==='recipe'?'Recipe':'Favourite place',h.title);
export function memoryLink(root,ctx,n,page){
  if(!ctx.town?.memories)return;
  if(page==='village'||page==='culture'){
    button(root,'Shared memories & traditions  ›','shared','ob-link').dataset.directory='1';
    return;
  }
  const rows=stories(ctx,n);
  if(page==='family'&&!rows.some(x=>x.h))return;
  const b=button(root,'','shared','ob-views');
  add(b,'strong','Shared memories & traditions  ›');
  const item=page==='family'?rows.find(x=>x.h):rows[0];
  if(item)b.dataset.entry=key(item);
  add(b,'span',item?preview(item):'Explore stories from around the village','ob-sub');
}

function index(root,ctx,roster,view){
  const rows=roster.flatMap(n=>stories(ctx,n)).sort(order);
  const filters={
    all:['All accounts',rows],
    dates:['Dates & weddings',rows.filter(x=>['date','wedding'].includes(x.e?.kind))],
    ritual:['Regular meetings',rows.filter(x=>x.e?.tradition)],
    nostalgia:['Recollections',rows.filter(x=>x.e?.recalls)],
    recipe:['Family recipes',rows.filter(x=>x.h?.kind==='recipe')],
    woodland:['Watching birds',rows.filter(x=>x.h?.kind==='place')],
    generations:['Passed down',rows.filter(x=>x.h?.teacher)],
    civic:['Village action',rows.filter(x=>x.h?.civic)],
    visitor:['With the visitor',rows.filter(x=>x.e?.person==='player')]
  };
  pick(root,'Show','filter',Object.entries(filters).map(([id,[label,list]])=>[id,join(label,String(list.length))]),view.filter);
  const list=filters[view.filter]?.[1]||rows;
  if(!list.length){
    add(root,'p',rows.length?'No matching stories yet.':'Watch for time spent together, a family supper or a return to a favourite place.','ob-sub');
    return;
  }
  const offset=Math.min(view.offset||0,Math.floor((list.length-1)/7)*7);
  const bar=add(root,'div','','ob-row');
  if(offset)button(bar,'‹ Back').dataset.offset=offset-7;
  add(bar,'span',(offset+1)+'–'+Math.min(offset+7,list.length)+' of '+list.length+' personal accounts','ob-sub');
  if(offset+7<list.length)button(bar,'More ›').dataset.offset=offset+7;
  for(const x of list.slice(offset,offset+7)){
    const b=button(root,'','shared','ob-views');
    Object.assign(b.dataset,{who:x.n.id,entry:key(x)});
    add(b,'strong',observerName(ctx,x.n)+'  ›');
    add(b,'span',preview(x),'ob-sub');
    add(b,'span',x.h?.civic||x.h?.interpretation||x.e?.text);
    if(x.e?.tradition)add(b,'span',stages[x.e.tradition.state],'ob-path-why');
  }
}

function account(root,n,e,other=false){
  const card=add(root,'section','',other?'ob-view-card ob-view-peer':'ob-view-card');
  const row=add(card,'div','','ob-row');
  add(row,'strong',n.name);
  add(row,'span',e.feeling,'ob-view-feeling');
  add(card,'p',e.text,'ob-quote');
  if(e.recalls)add(card,'div',join('Last remembered',stamp(e.lastRecall),e.recalls+' in all'),'ob-sub');
  if(other)go(card,'Follow '+n.first+'’s memories',n.id,'e/'+e.id);
}
function episode(root,ctx,n,e,people){
  const m=ctx.town.memories,other=people.get(e.person);
  const peer=other&&m.identity(other)===e.identity?other:null;
  const reverse=peer&&m.get(peer,e.id);
  const venue=['recipe','table'].includes(e.kind)?'At home':ctx.layout?.place?.(e.place)?.name;
  const record=add(root,'section','','ob-path-now');
  add(record,'div',join(stamp(e.t),venue),'ob-path-title');
  add(record,'p',heading(e),'ob-quote');
  add(record,'div',n.first+' & '+e.name);
  if(e.detail&&['moment','recipe','place'].includes(e.kind))add(record,'div',e.detail,'ob-path-why');
  add(root,'h3','What stayed with them');
  account(root,n,e);
  // Matching names and dates alone never establish a reciprocal memory.
  if(reverse&&reverse.person===n.id&&reverse.identity===m.identity(n)&&
     reverse.t===e.t&&reverse.place===e.place&&reverse.kind===e.kind){
    account(root,peer,reverse,true);
  }else if(e.person==='player'){
    if(e.visitorView){
      const card=add(root,'section','','ob-view-card ob-view-peer');
      add(card,'strong','The visitor');
      add(card,'p',e.visitorView.text,'ob-quote');
      add(card,'div',join('Shared',stamp(e.visitorView.t)),'ob-sub');
    }else add(root,'p','The visitor hasn’t shared their own impression.','ob-sub');
  }else add(root,'p','Only '+n.first+'’s account is available.','ob-sub');
  if(e.tradition){
    const r=e.tradition,box=add(root,'section','','ob-path-now');
    add(box,'div',join(dates[r.weekday],clock(r.hour)),'ob-path-title');
    add(box,'p',stages[r.state]||'A tradition','ob-quote');
    add(box,'div',join('Meetings kept · '+r.count,'Misses · '+r.misses));
    if(['agreed','proposed','wish'].includes(r.state)&&r.nextDay>=ctx.time.day)
      add(box,'div',(r.state==='agreed'?'Agreed for day ':'Hoping for day ')+r.nextDay,'ob-path-why');
  }
  const heritage=customs(ctx,n).find(h=>h.memory===e.id);
  if(heritage)go(root,'Trace the tradition',n.id,'h/'+heritage.id);
  if(ctx.town.attachment?.get(n,e.person)?.history.length)
    button(root,'See this bond  ›','attachment','ob-link').dataset.peer=e.person;
  if(e.history.length)add(root,'h3','What happened afterwards');
  for(const h of e.history){
    const source=h.source==='jev'?'Jev':h.source==='local'?'Local':'';
    when(root,h.t,join(titles[h.kind],source),h.text);
  }
}

function family(root,ctx,n,h,people){
  const panel=add(root,'section','','ob-path-now');
  const hdr=add(panel,'div','','ob-bond-head');
  if(n.look)portrait(add(hdr,'div','','ob-mini'),n,'neutral');
  const label=add(hdr,'div','');
  add(label,'div',join(h.kind==='recipe'?'Family recipe':'Favourite place',n.first),'ob-path-title');
  add(label,'p',h.title,'ob-quote');
  add(panel,'div',h.story);
  add(panel,'p',h.interpretation,'ob-view-feeling');
  if(h.kind==='recipe'&&h.step&&h.minutes)
    add(panel,'div','After '+h.minutes+' minutes, '+h.step+'.','ob-path-why');
  if(h.memory&&ctx.town.memories.get(n,h.memory))
    go(panel,'Read the shared memory',n.id,'e/'+h.memory);
  if(h.civic){
    add(root,'h3','A reason to act');
    when(root,h.civicTime||h.last,'Village action',h.civic);
  }
  if(h.practised){
    add(root,'h3','Keeping it going');
    when(root,h.last,'Repeated '+h.practised+(h.practised===1?' time':' times'),h.reflection);
  }
  add(root,'h3','How it travelled');
  for(const [i,step] of h.lineage.entries()){
    const holder=people.get(step.id);
    const match=holder&&customs(ctx,holder).find(r=>r.id===h.id&&r.learned===step.t&&r.memory===step.memory);
    const point=when(root,step.t,i?'Passed on':'First recorded',step.name);
    if(match&&holder!==n)go(point,'See '+holder.first+'’s version',holder.id,'h/'+match.id);
  }
  for(const holder of people.values()){
    if(holder===n)continue;
    const taught=customs(ctx,holder).find(r=>r.id===h.id&&r.teacher===n.id&&r.lineage.at(-2)?.t===h.learned);
    if(taught)go(root,'Passed on to '+holder.name,holder.id,'h/'+taught.id);
  }
}
export function sharedView(ctx,n,roster,view){
  const root=document.createDocumentFragment();
  const people=new Map(roster.filter(p=>!p.despawned&&!p.departed&&!p.life?.dead).map(p=>[p.id,p]));
  const top=add(root,'div','','ob-row ob-study-head ob-shared');
  add(top,'h3','Shared memories');
  if(view.directory){
    button(top,'‹ Village','village');
    index(root,ctx,[...people.values()],view);
    return root;
  }
  button(top,'‹ Mind','memory');
  button(top,'Village index ›').dataset.directory='1';
  const rows=stories(ctx,n);
  const entry=view.entry?rows.find(x=>key(x)===view.entry):rows[0];
  if(rows.length>1||!entry&&rows.length){
    const options=rows.map(x=>[key(x),preview(x)]);
    if(!entry)options.unshift(['','Choose a memory']);
    pick(root,'Story','entry',options,entry&&key(entry));
  }
  if(!entry){
    add(root,'p',view.entry?'That account is no longer available.':'No shared memories recorded for '+n.first+' yet.','ob-sub');
    return root;
  }
  view.entry=key(entry);
  if(entry.h)family(root,ctx,n,entry.h,people);
  else episode(root,ctx,n,entry.e,people);
  return root;
}
