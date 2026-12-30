import { villageText } from '../core/village-name.js';
const themes={safety:'Safer streets',care:'Looking after neighbours',solidarity:'Sharing what we have',company:'Making time for each other'};
const key=r=>r.day+'/'+r.topic;
const percent=v=>Math.round(Math.max(0,Math.min(1,v))*100)+'%';
function put(parent,tag,text,cls=''){
  const el=document.createElement(tag);
  el.className=cls; el.textContent=text; parent.append(el);
  return el;
}
function person(ctx,parent,id,topic,prefix='',full=false){
  const n=ctx.npcs.get(id);
  if(!n || n.despawned || n.role==='story')return;
  const b=put(parent,'button',prefix+(full?n.name:n.first)+' ›','ob-origin');
  b.title='Read '+n.name+'’s reflections';
  b.setAttribute('aria-label',prefix+n.name+' · read reflections');
  b.dataset.who=id; b.dataset.topic=topic;
}

// Navigate by night and theme, rather than list index. A new evening can
// arrive while the observer is still reading an earlier entry.
export function reflections(ctx,n,card,selection,note,archive){
  const journal=ctx.town?.society?.thoughts?.of(n.id) || [];
  if(!journal.length){
    if(!note)put(card,'p','Evening reflections will appear here when something stands out.','ob-sub ob-empty');
    return;
  }
  const i=Math.max(0,journal.findIndex(r=>key(r)===selection || r.topic===selection));
  const r=journal[i], theme=themes[r.topic] || r.topic;
  if(note){
    put(card,'button','‹ Reflection · Day '+r.day+' · '+theme,'ob-origin ob-return').dataset.reflection=key(r);
    return;
  }
  const box=put(card,'section','','ob-reflection');
  const heading=put(box,'div','','ob-row');
  put(heading,'h3','Reflection · Day '+r.day);
  if(journal[i+1])put(heading,'button','‹ Previous','ob-origin').dataset.reflection=key(journal[i+1]);
  if(i)put(heading,'button','Next ›','ob-origin').dataset.reflection=key(journal[i-1]);
  const line=put(box,'div','','ob-row ob-sub');
  put(line,'span',theme,'ob-theme');
  const before=percent(r.strength-r.change), now=percent(r.strength);
  put(line,'span','Conviction '+(before===now?now:before+' → '+now),'ob-strength');
  put(box,'blockquote',r.text);
  if(r.intent)put(box,'p','Next · '+r.intent,'ob-intent');
  if(r.via)person(ctx,box,r.via,r.topic,'Heard from ');

  // A compacted memory may no longer exist in the graph. Keep its original
  // wording visible, but never send a click to an unrelated top-ranked note.
  const source=(parent,m)=>{
    const live=archive.find(a=>a.id===m.id && a.text===m.text) ||
      archive.find(a=>a.id.startsWith('sid:') && a.text===m.text && a.day===m.day);
    const b=put(parent,live?'button':'div','','ob-source');
    if(live)b.dataset.memory=live.id;
    put(b,'span','Day '+m.day+(live?'  ›':''));
    put(b,'span',m.text).title=m.text;
  };
  const notes=r.evidence||[];
  if(notes.length)source(box,notes[0]);
  if(notes.length>1 || r.previous){
    const more=put(box,'details','','ob-more');
    more.dataset.disclosure=key(r);
    put(more,'summary',r.previous?'What changed?':'More memories');
    if(r.previous)put(more,'p','Previously · '+r.previous,'ob-sub');
    for(const m of notes.slice(1))source(more,m);
  }
}

export function sharedBeliefs(ctx,card){
  const s=ctx.town?.society;
  const projects=s?.initiatives?.list() || [], circles=s?.thoughts?.groups() || [];
  const names=(parent,item)=>{
    const row=put(parent,'div','','ob-names');
    for(const id of item.ids){
      const full=item.ids.some(k=>k!==id && ctx.npcs.get(k)?.first===ctx.npcs.get(id)?.first);
      person(ctx,row,id,item.topic,'',full);
    }
  };
  if(projects.length){
    put(card,'h3','Neighbours in action');
    for(const p of projects){
      const box=put(card,'section','','ob-project');
      const where=p.place && villageText(ctx.layout.place(p.place)?.name);
      const status={planned:'Planned',meeting:'Meeting now',done:'Met',cancelled:'Called off'};
      put(box,'div',['Day '+p.day,where && !p.detail.toLowerCase().includes(where.toLowerCase()) && where,status[p.status] || p.status].filter(Boolean).join(' · '),'ob-sub');
      put(box,'p',p.title,'ob-quote');
      put(box,'p',p.detail.replace(/^the /,'The '));
      names(box,p);
    }
  }
  put(card,'h3','Shared beliefs');
  if(!circles.length){
    put(card,'p','When neighbours talk and find they agree, their names will appear here.','ob-sub');
    return;
  }
  put(card,'p','These neighbours have talked and agree. Select a name to read their reflections.','ob-sub');
  for(const c of circles){
    const box=put(card,'section','','ob-line');
    put(box,'div',themes[c.topic]+' · '+c.ids.length,'ob-theme');
    names(box,c);
  }
}
