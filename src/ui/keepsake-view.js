import { observerName } from './culture-view.js';
import { add,goods,stamp,icon,recorded,recordText } from './keepsake-kit.js';

function link(parent,text,fields,cls='ob-origin') {
  const b=add(parent,'button',text,cls);
  Object.assign(b.dataset,{page:'keepsakes',...fields});
  return b;
}
function line(parent,t,label,text) {
  const box=add(parent,'div','','ob-path-note');
  add(box,'time',stamp(t)+' · '+label);
  add(box,'p',text);
}
const description=i=>[i.heirloom?'Family treasure':goods(i).category,
  i.equipped?'Worn':i.place==='carried'?'Carried':'At home', Math.round(i.condition)+'% condition'].join(' · ');
const filters={all:'All possessions',treasures:'Family treasures',passed:'Changed hands',worn:'In need of care'};
function directory(ctx,root,roster,v) {
  const O=ctx.town.possessions;
  const select=add(add(root,'label','Show ','ob-view-pick'),'select');
  select.dataset.view='group';
  const filter=v.group||'treasures';
  for(const [key,title] of Object.entries(filters))select.add(new Option(title,key,false,key===filter));
  const rows=[];
  for(const n of roster)for(const item of O.list(n)){
    if(filter==='treasures'&&!item.heirloom||filter==='passed'&&item.owners<2||filter==='worn'&&item.condition>=40)continue;
    rows.push({n,item});
  }
  rows.sort((a,b)=>(b.item.history[0]?.t||0)-(a.item.history[0]?.t||0));
  const offset=Math.min(v.offset||0,Math.max(0,Math.floor((rows.length-1)/8)*8));
  const nav=add(root,'div','','ob-row ob-study-head');
  add(nav,'span',rows.length?(offset+1)+'–'+Math.min(offset+8,rows.length)+' of '+rows.length:'No items in this group yet.');
  if(offset)link(nav,'‹ Back',{offset:offset-8});
  if(offset+8<rows.length)link(nav,'More ›',{offset:offset+8});
  for(const {n,item} of rows.slice(offset,offset+8)){
    const b=link(root,'',{who:n.id,entry:item.id},'ob-views');
    add(b,'b',goods(item).name+' · '+observerName(ctx,n));
    add(b,'span',description(item));
  }
}

export function keepsakeView(ctx,n,roster,v) {
  const root=document.createDocumentFragment(),O=ctx.town.possessions;
  const head=add(root,'div','','ob-row ob-study-head');
  add(head,'b','Possessions & family stories');
  if(v.directory){
    link(head,'‹ Village',{page:'village'});
    directory(ctx,root,roster,v);
    return root;
  }
  link(head,'Across the village',{directory:'1'});
  const own=O.list(n),item=own.find(x=>x.id===v.entry)||own[0];
  add(root,'p',observerName(ctx,n)+' · '+own.length+' owned','ob-sub');
  if(item){
    const select=add(add(root,'label','Look at ','ob-view-pick'),'select');
    select.dataset.view='entry';
    for(const i of own)select.add(new Option((i.heirloom?'★ ':'')+goods(i).name+' · '+Math.round(i.condition)+'%',i.id,false,i===item));
    const card=O.preview(item,n);
    if(card.ok){
      const top=add(root,'div','','ob-row ob-study-head');
      icon(top,item);
      top.firstChild.style.cssText='image-rendering:pixelated;width:42px;height:42px';
      add(top,'b',goods(item).name);
      add(root,'p',description(item),'ob-sub');
      if(card.reason)add(root,'p',card.reason,'ob-q');
      if(card.unread)add(root,'p','There’s something tucked inside. '+n.first+' hasn’t read it yet.','ob-sub');
      for(const note of card.notes)line(root,note.t,'A note from '+note.name,'“'+note.text+'”');
      add(root,'h3','The object’s history');
      for(const e of card.history)line(root,recorded(e),'On record',recordText(e).replace(/^Family history · /,''));
    }
  }else add(root,'p','No recorded possessions right now.','ob-sub');
  const prior=O.prior(n);
  if(prior.length){
    add(root,'h3','What '+n.first+' remembers');
    for(const e of prior){
      line(root,e.t,'Personal account',e.text);
      if(e.id!==item?.id&&own.some(i=>i.id===e.id))link(root,'See the item ›',{entry:e.id});
    }
  }
  link(root,'Shared memories & traditions ›',{page:'shared'},'ob-link');
  return root;
}
