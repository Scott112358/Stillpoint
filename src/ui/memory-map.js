import { inquiryLink } from './inquiry-view.js';
import { researchLink } from './research-view.js';
import { reflections } from './reflection-view.js';
import { memoryLink } from './shared-view.js';
const palette={people:'#94d5b0',event:'#f2a98c',work:'#8bc7ec',detail:'#c2b7e8',other:'#e5d4ae'};
const stamp=m=>m.day?'Day '+m.day+' · '+[Math.floor(m.t/3600)%24,Math.floor(m.t/60)%60].map(i=>String(i).padStart(2,'0')).join(':'):'Profile';
const topic=t=>t.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()).slice(0,14);
export function memoryMap(ctx,n,selected,slice,reflection){
  const card=document.createDocumentFragment();
  const add=(tag,cls,text='',parent=card)=>{
    const e=document.createElement(tag); e.className=cls;e.textContent=text;parent.append(e);return e;
  };
  const journal=ctx.town?.society?.thoughts?.of(n.id)||[];
  const view=journal.find(r=>r.topic===reflection || r.day+'/'+r.topic===reflection)||journal[0];
  const focus=selected || (view && 'insight:'+view.topic+':'+view.day);
  const {nodes=[],edges=[],count=0,archive=[]}=ctx.minds?.graph?.(n.id,focus)||{};
  memoryLink(card,ctx,n,'memory');
  if(ctx.minds?.knowledge){
    const link=add('button','ob-views');
    link.dataset.page='perspectives';
    add('strong','','Perspectives  ›',link);
    add('span','ob-sub',selected?.startsWith('account/')?'Compare accounts of this event':'Compare what people noticed and said',link);
  }
  if(ctx.town?.agency&&ctx.minds?.knowledge)inquiryLink(card,ctx,n);
  if(ctx.town?.agency)researchLink(card,ctx,n);
  reflections(ctx,n,card,reflection,selected,archive);
  if(!nodes.length){add('p','ob-sub','No notes yet. Follow them as they go about their day.');return card;}
  const current=nodes[0], links=edges.filter(e=>!e.i);
  const label=add('div','ob-notehead');
  add('span','',stamp(current),label);add('span','',current.day?'Recall '+current.weight.toFixed(2):'Current fact',label);
  if(selected || !view || current.source!=='Reflection')add('p','ob-quote',current.text);
  add('div','ob-sub',current.why.join('  ·  '));
  const map=add('div','ob-net');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 400 210'); svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');map.append(svg);
  // Keep the selected note and its neighbours in predictable keyboard order.
  const slots=[[200,98],[100,58],[300,58],[104,143],[296,143],[200,25],[200,178],
    [36,103],[364,103],[45,20],[355,20],[40,173],[360,173],[150,36],[250,164]];
  for(const {i,j} of edges){
    const l=document.createElementNS(svg.namespaceURI,'line');
    for(const [k,v] of Object.entries({x1:slots[i][0],y1:slots[i][1],x2:slots[j][0],y2:slots[j][1],stroke:i?'#9ec7bd42':'#e7c88f99'}))l.setAttribute(k,v);
    svg.append(l);
  }
  nodes.forEach((m,i)=>{
    const [x,y]=slots[i], point=add('button','ob-bead','',map);
    point.title=m.text;point.setAttribute('aria-label',stamp(m)+' · '+m.text);
    point.dataset.memory=m.id;
    point.style.cssText=`left:${x/4}%;top:${y/2.1}%;--dot:${palette[m.kind]};--size:${Math.min(21,7+m.weight*3)}px`;
    if(!i)point.setAttribute('aria-current','true');
    if(i<7)add('span','',topic(m.topic),point);
  });
  add('div','ob-sub','Select a dot to follow a memory. Larger dots are easier to recall.');
  for(const id of current.people){
    const p=ctx.npcs.get(id);if(p&&!p.despawned)add('button','ob-link','Follow '+p.name+'  ›').dataset.who=id;
  }
  const link=(m,why,parent=card)=>{
    const b=add('button','ob-backlink','',parent);b.dataset.memory=m.id;
    add('span','',why,b);add('div','',m.text,b);
  };
  if(links.length){
    add('h3','','Connected through');
    for(const e of links)link(nodes[e.j],e.via.join(' · '));
  }
  const box=add('div','ob-archive'), pos=Math.min(slice,Math.max(0,Math.floor((count-1)/10)*10));
  add('h3','','Notebook · '+count,box);
  const controls=add('div','ob-notehead','',box);
  if(pos)add('button','ob-link','‹ Previous',controls).dataset.slice=pos-10;
  if(count>pos+10)add('button','ob-link','Next ›',controls).dataset.slice=pos+10;
  for(const m of archive.slice(pos,pos+10))link(m,m.day?'Day '+m.day:'Profile',box);
  return card;
}
