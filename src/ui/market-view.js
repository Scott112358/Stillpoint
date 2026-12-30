import { add,pounds,period,hours,traders,pitchNumber,rowName } from './market-kit.js';
import { stallArt } from '../pixel/art/market-stall.js';
import { stallView } from '../pixel/market-hall.js';
import { BUSINESSES,products } from '../town/market-goods.js';
import { progressLines,sourceName,responseCounts } from './market-feedback.js';
import { labelGraphic } from '../pixel/art/market-label.js';

const label=r=>r.premises?'Unit '+(r.id-14):pitchNumber(r.id);
function line(root,label,text){
  const box=add(root,'div','','ob-path-note');
  add(box,'time',label);
  add(box,'p',text);
}
function section(root,view,person){
  const select=add(add(root,'label','Explore ','ob-view-pick'),'select');
  select.dataset.view='marketFocus';
  const focus=view.marketFocus||'stall';
  for(const [key,title] of Object.entries({stall:'Premises & accounts',ideas:'Feedback & trials',ads:'Publicity',people:'Shopping · '+person.name,trends:'Village trends'})){
    select.add(new Option(title,key,false,key===focus));
  }
  return focus;
}
function trends(root,C,n,focus){
  if(focus==='people'){
    add(root,'h3',n.name+' · Shopping history');
    const rows=C.list(n);
    if(!rows.length)add(root,'p','No recent market visits or recommendations recorded.','ob-sub');
    for(const row of rows)line(root,period(row.t),row.text);
    return;
  }
  add(root,'h3','Popular in the last four days');
  add(root,'p','Each person counts once per product. Only lines with at least two buyers appear here.','ob-sub');
  const rows=C.trends();
  if(!rows.length)add(root,'p','No lines have reached two different buyers yet.','ob-sub');
  for(const row of rows)line(root,row.count+' buyers · '+BUSINESSES[row.business]?.name,row.name);
}
function ideas(root,C,r){
  const d=C.review(r);
  line(root,'Customer response',responseCounts(d));
  for(const [title,text] of progressLines(d,r.trade?.trial))line(root,title,text);
  add(root,'h3','Feedback & decisions');
  const events=[...d.heard.map(e=>({...e,comment:true})),...d.notes].sort((a,b)=>b.t-a.t);
  if(!events.length)add(root,'p','No comments or decisions recorded for this business yet.','ob-sub');
  for(const e of events)line(root,[period(e.t),e.comment?e.name:sourceName(e.src)].filter(Boolean).join(' · '),e.comment?'“'+e.text+'”':e.text);
}
function publicity(root,M,r){
  const {brand,job,campaigns}=M.voice.view(r,false);
  if(brand){
    const box=add(root,'div','','ob-row');
    labelGraphic(box,brand);
    add(box,'b',brand.name+' · Label by '+brand.artist);
  }
  if(job)line(root,'Commission',job.text);
  add(root,'h3','Publicity · '+pounds(r.trade?.promotion||0)+' paid');
  if(!campaigns.length)add(root,'p','No advertising has been booked.','ob-sub');
  for(const c of campaigns)line(root,c.line,c.text);
  if(campaigns.length)add(root,'p','Later purchases are by people who saw the advert. Other influences can contribute too.','ob-sub');
}

// Read only. Opening an Observer page must never create accounts,
// negotiate, discover private notes or dispatch the owner's inventory.
export function marketView(ctx,n,view){
  const root=document.createDocumentFragment(),M=ctx.town.market;
  const head=add(root,'div','','ob-row ob-study-head');
  add(head,'b','Covered Market & Arcade');
  add(head,'button','‹ Village','ob-origin').dataset.page='village';
  const focus=section(root,view,n);
  if(focus==='people'||focus==='trends'){
    trends(root,M.culture,n,focus);
    return root;
  }
  const rows=M.list(),row=M.get(Number(view.entry))||M.of(n)||rows.find(r=>r.owner)||rows[0];
  const name=traders(ctx,row.owner),seller=M.seller(row);
  const pick=add(add(root,'label','Premises ','ob-view-pick'),'select');
  pick.dataset.view='entry';
  for(const r of rows){
    const title=label(r)+' · '+(r.premises&&!r.owner?'Available':rowName(r))+(r.sale?' · For sale':'');
    pick.add(new Option(title,String(r.id),false,r===row));
  }
  const info=add(root,'div','','ob-row');
  const state=stallView(ctx,row);
  const art=stallArt(state).canvas;
  art.style.cssText='width:98px;height:auto;image-rendering:pixelated;flex:none;margin-right:10px';
  art.setAttribute('aria-hidden','true');info.append(art);
  const caption=add(info,'div');
  add(caption,'b',rowName(row));
  const type=({lease:'Weekly pitch',casual:'Day pitch',shop:'Permanent shop',established:'Established',keepsake:'Antiques'})[row.type];
  add(caption,'p',[type,BUSINESSES[row.business]?.name].filter(Boolean).join(' · '),'ob-sub');
  if(state.empty)add(caption,'p',row.type==='shop'?'Available to a growing business.':pounds(row.ask)+' rent · Vacant','ob-sub');
  else{
    const who=seller==='player'?'You':seller?.name;
    const status=row.trust?'Held in trust':!state.open?'Closed':!who?'Unattended':'Serving · '+who;
    add(caption,'p',hours(row.open)+'–'+hours(row.close)+' · '+status,'ob-sub');
  }
  if(focus==='ideas'||focus==='ads'){
    if(!row.owner)add(root,'p','Choose a tenant’s business for this view.','ob-sub');
    else if(focus==='ideas')ideas(root,M.culture,row);
    else publicity(root,M,row);
    return root;
  }
  if(name){
    if(row.owner==='player')add(root,'p','Your business','ob-sub');
    else add(root,'button','Follow '+name+'  ›','ob-link').dataset.who=row.owner;
    if(row.sale)line(root,'Business for sale',pounds(row.sale.price));
    if(row.type==='shop')line(root,'Freehold','Shop purchase · '+pounds(row.purchase)+' · No rent');
    else line(root,row.type==='lease'?'Renewal':'Pitch ends',period(row.due)+' · '+pounds(row.rate));
  }
  const t=row.trade;
  if(t&&row.owner){
    const spent=t.costs+row.rent+row.wages+(t.promotion||0);
    line(root,'Trading profit · '+pounds(t.revenue-spent),
      t.sales+' sales · '+pounds(t.revenue)+' taken · '+pounds(spent)+' in supplies, rent, wages and publicity');
    line(root,'Supply chain',t.local+' local units · '+t.imported+' imported'+(t.source?' · Latest from '+t.source:''));
  }
  if(row.staff)line(root,'Counter cover',traders(ctx,row.staff.id)+' · '+hours(row.staff.start)+'–'+hours(row.staff.until)+' · '+pounds(row.staff.wage)+' per shift');
  if(!state.empty&&row.type!=='keepsake'){
    const names=products(row).map(p=>p.name);
    if(names.length)line(root,'Range',names.join(' · '));
  }
  const own=M.history.filter(e=>e.id===row.id||row.serial&&e.serial===row.serial);
  add(root,'h3','Trading history');
  if(!own.length)add(root,'p','No changes recorded here yet.','ob-sub');
  for(const e of own.slice(0,12))line(root,period(e.t),e.text);
  return root;
}
