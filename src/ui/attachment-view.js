import { observerName } from './culture-view.js';
import { portrait } from '../pixel/art/villager.js';

const join=(...parts)=>parts.filter(Boolean).join(' · ');
const clock=h=>[Math.floor(h)%24,Math.floor(h*60)%60].map(x=>String(x).padStart(2,'0')).join(':');
const stamp=t=>'Day '+(1+Math.floor(t/86400))+' · '+clock(t/3600);
const labels={
  missed:'Missed a routine',reunited:'Together again',met:'Visited',replied:'Heard back',
  sent:'Reached out',arranged:'Visit agreed',cancelled:'Plans changed',blocked:'Couldn’t go ahead',
  space:'Giving space',silence:'No reply',wait:'Waiting',explained:'Plans changed',letGo:'Letting go',
  work:'Applied for work',loyalty:'Kept time free',grieving:'Grieving',remembered:'Remembering',
  distant:'Pulled away',answered:'Answered',declined:'Asked for space',close:'Talking again',
  started:'Made a start',away:'Time apart',contact:'Time together'
};
const events={help:'Helping hand',visit:'Met up',chat:'Conversation',reply:'Replied',welcome:'Caught up'};
const mood=r=>({missing:r.worry>=45?'Worried':'Missing someone',distant:'Drifted apart',
  grieving:'Grieving',away:'Time apart'})[r.phase]||
  (r.loyalty?.thaw?'Talking again':r.relief?'Back in touch':r.pattern?.interval&&!r.pattern.suspended?'Shared routine':
    r.days>1?'Getting to know each other':'First memories');
const alive=n=>n&&!n.despawned&&!n.departed&&!n.life?.dead;
const valid=(a,n,r)=>r.history.length&&a.get(n,r.person)===r;
const latest=r=>r.history[0]?.t||0;
const rank=r=>r.phase==='missing'?4:r.phase!=='close'?3:r.jobChoice||r.loyalty?.thaw||r.relief?2:r.pattern?.interval?1:0;
const order=(a,b)=>rank(b)-rank(a)||latest(b)-latest(a)||b.importance-a.importance;
function add(root,tag,text,cls=''){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;root.append(el);return el;
}
function button(root,text,cls='ob-origin',page='attachment'){
  const b=add(root,'button',text,cls);b.dataset.page=page;return b.dataset;
}
function select(root,title,key,values,selected){
  const el=add(add(root,'label',title,'ob-view-pick'),'select','');
  el.dataset.view=key;
  for(const [id,label] of values)el.add(new Option(label,id,false,selected===id));
}
export function attachmentLink(root,ctx,n,page){
  const a=ctx.town?.attachment;
  if(!a)return;
  if(page==='village'){
    button(root,'Personal bonds around the village  ›','ob-link').directory='1';
    return;
  }
  const r=a.list(n).filter(x=>valid(a,n,x)).sort(order)[0];
  const b=add(root,'button','','ob-views');b.dataset.page='attachment';
  add(b,'strong','Personal bonds  ›');
  add(b,'span',r?join(mood(r),stamp(latest(r))):'Follow a friendship around the village','ob-sub');
}

// One row per observer. A missed encounter for one of them can be an
// entirely ordinary day for the other.
function directory(root,a,people,name,v){
  const all=[];
  for(const n of people.values())for(const r of a.list(n)){
    if(valid(a,n,r))all.push({n,r});
  }
  all.sort((x,y)=>order(x.r,y.r));
  const filters={
    all:['All perspectives',all],
    missing:['Noticing an absence',all.filter(({r})=>r.phase==='missing')],
    routine:['Shared routines',all.filter(({r})=>r.pattern?.interval&&!r.pattern.suspended)],
    help:['Help given or received',all.filter(({r})=>r.history.some(e=>e.context==='help'))],
    job:['Work & loyalty',all.filter(({r})=>r.jobChoice)],
    rift:['Rifts & repairs',all.filter(({r})=>r.phase==='distant'||r.loyalty?.thaw)],
    grief:['Grieving',all.filter(({r})=>r.phase==='grieving')],
    back:['Back in touch',all.filter(({r})=>r.relief&&r.phase==='close')],
    visitor:['With the visitor',all.filter(({r})=>r.person==='player')]
  };
  select(root,'Show','filter',Object.entries(filters).map(([id,[title,list]])=>[id,join(title,String(list.length))]),v.filter);
  const rows=filters[v.filter]?.[1]||all;
  if(!rows.length){
    add(root,'p',all.length?'No matching stories yet.':'A conversation or a helping hand can start a story here.','ob-sub');
    return;
  }
  const start=Math.min(v.offset||0,8*Math.floor((rows.length-1)/8));
  if(rows.length>8){
    const nav=add(root,'div','','ob-row');
    if(start)button(nav,'‹ Back').offset=start-8;
    add(nav,'span',(start+1)+'–'+Math.min(start+8,rows.length)+' of '+rows.length,'ob-sub');
    if(start+8<rows.length)button(nav,'More ›').offset=start+8;
  }
  add(root,'p','The first name is the person whose memories you’ll see.','ob-sub');
  for(const {n,r} of rows.slice(start,start+8)){
    const b=add(root,'button','','ob-views');
    Object.assign(b.dataset,{page:'attachment',who:n.id,peer:r.person});
    add(b,'strong',name(n.id)+' → '+name(r.person,r));
    add(b,'span',join(mood(r),stamp(latest(r))),'ob-sub');
    add(b,'span',r.history[0].text);
  }
}
function story(root,ctx,n,r,peer,name){
  const box=add(root,'section','','ob-path-now');
  const head=add(box,'div','','ob-bond-head');
  if(peer?.look)portrait(add(head,'div','','ob-mini'),peer,'neutral');
  const caption=add(head,'div','');
  add(caption,'div',join(n.first+'’s view',mood(r)),'ob-path-title');
  add(caption,'p',name(r.person,r),'ob-quote');
  const [now,...earlier]=r.history;
  add(box,'div',now.text);
  add(box,'div',join(stamp(now.t),source(now)),'ob-sub');
  const levels=add(box,'div','','ob-study-levels');
  for(const [title,value] of [['Closeness',r.importance],['Worry',r.worry]]){
    const el=add(levels,'div',title+' · '+value+'/100','ob-path-values');
    add(add(el,'div','','ob-path-meter'),'i','').style.width=value+'%';
  }
  const p=r.pattern;
  if(p?.interval){
    const place=ctx.layout?.place?.(p.place)?.name;
    const cadence=p.weekdays?'Weekdays':p.interval===1?'Daily':p.interval===7?'Weekly':'Every '+p.interval+' days';
    add(box,'div',join(p.suspended?'Past routine':cadence,place,'around '+clock(p.hour)),'ob-path-why');
    add(box,'div','Seen together on days '+p.days.join(', ')+'.','ob-sub');
  }
  if(r.days)add(box,'div',join(r.days+' day'+(r.days===1?'':'s')+' in touch','Last contact '+stamp(r.last)),'ob-sub');
  if(peer){
    if(ctx.town.attachment.get(peer,n)?.history.length){
      Object.assign(button(box,'See '+peer.first+'’s side  ›'),{who:peer.id,peer:n.id});
    }else add(box,'div','No matching memory from '+peer.first+' yet.','ob-sub');
  }
  const shared=ctx.town.memories?.list(n).find(e=>e.person===r.person&&
    (r.person==='player'||peer&&e.identity===ctx.town.memories.identity(peer)));
  if(shared)button(root,'Explore a shared memory  ›','ob-link','shared').entry='e/'+shared.id;
  if(r.history.some(e=>e.context==='help')){
    const help=ctx.town.support?.list(n).find(x=>x.status!=='witnessed'&&
      (x.from===r.person&&x.to===n.id||x.from===n.id&&x.to===r.person));
    if(help)button(root,'Follow the help they shared  ›','ob-link','support').support=help.id;
  }
  if(earlier.length)add(root,'h3','How it unfolded');
  for(const e of earlier){
    const item=add(root,'div','','ob-path-note');
    const label=e.kind==='missed'&&e.worry==null?'Plans fell through':events[e.context]||labels[e.kind];
    add(item,'time',join(stamp(e.t),label,source(e)));
    add(item,'div',e.text);
  }
}
const source=e=>e.source==='jev'?'Jev':e.source==='local'?'Local':'';
export function attachmentView(ctx,n,roster,view){
  const a=ctx.town.attachment,root=document.createDocumentFragment();
  const people=new Map(roster.filter(alive).map(p=>[p.id,p]));
  const name=(id,r)=>id==='player'?'The visitor':r?.phase==='grieving'?r.loyalty?.loss?.name||'Someone remembered':
    people.has(id)?observerName(ctx,people.get(id)):'Someone away';
  const top=add(root,'div','','ob-row ob-study-head');
  add(top,'h3','Personal bonds');
  if(view.directory){
    button(top,'‹ Village','ob-origin','village');
    directory(root,a,people,name,view);
    return root;
  }
  button(top,'‹ People','ob-origin','ties');
  button(top,'Village index ›').directory='1';
  const rows=a.list(n).filter(r=>valid(a,n,r)).sort(order);
  const row=view.peer?rows.find(r=>r.person===view.peer):rows[0];
  if(rows.length>1||!row&&rows.length){
    const options=rows.map(r=>[r.person,join(name(r.person,r),mood(r))]);
    if(!row)options.unshift(['','Choose someone']);
    select(root,'With','peer',options,row?.person);
  }
  if(!row){
    add(root,'p',view.peer?'This memory is no longer available.':n.first+' has no shared memories here yet. Look in after a conversation or a helping hand.','ob-sub');
    return root;
  }
  view.peer=row.person;
  story(root,ctx,n,row,row.phase==='grieving'?null:people.get(row.person),name);
  return root;
}
