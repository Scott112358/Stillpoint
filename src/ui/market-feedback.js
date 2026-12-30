import { add,btn,pounds,period,heading,ask } from './market-kit.js';
import { labelGraphic } from '../pixel/art/market-label.js';

export const trialFirst=lines=>[...lines].sort((a,b)=>Number(b.id==='trial')-Number(a.id==='trial'));
export function brandCard(root,brand){
  if(!brand)return;
  const el=add(root,'div','','mh-seal');
  labelGraphic(el,brand);
  const info=add(el,'div');
  add(info,'b',brand.name);
  add(info,'small','Label by '+brand.artist);
}
function unfold(parent,title){
  const section=add(parent,'details','','mh-fold');
  add(section,'summary',title);
  return section;
}
function askAround(v,showHint){
  const {content,M,row,run}=v;
  const visitors=M.culture.customers('player',row);
  if(!visitors.length){
    if(showHint)add(content,'small','Serve at a stocked counter. When a customer stops in front, open this page to ask their opinion.');
    return;
  }
  const box=add(content,'div','','mh-visitors');
  add(box,'b','At your counter');
  for(const n of visitors){
    if(n.canAsk)btn(box,'Ask '+n.name,()=>run(M.culture.ask('player',row,n.id),'Feedback & trials'));
    else add(box,'small',n.name+(n.asked||M.trade.offers(row).some(p=>p.stock)?' · Already asked':' · No stock to discuss'));
  }
}

export function counterTalk(v,mine){
  const {M,row,content,run}=v;
  brandCard(content,row.brand);
  if(!M.isOpen(row)||!M.seller(row))return;
  if(mine)return askAround(v,false);
  const replies=M.culture.replies('player',row);
  if(!replies.length)return;
  const box=unfold(content,'Give feedback at this counter');
  add(box,'small','Optional · One reply per day at this counter.');
  for(const choice of replies){
    btn(box,choice.label,()=>run(M.culture.feedback('player',row,choice.key)));
  }
}

export function progressLines(d,trial){
  const lines=[];
  if(trial){
    const state=trial.adopted?'House line':trial.ending?'Selling through':'Trial';
    lines.push([state+' · '+trial.name,
      [trial.imitated?'Adapted from a rival’s line':'',trial.sold+' sold of '+trial.made+' made',
        pounds(trial.revenue)+' taken',pounds(trial.cost)+' materials'].filter(Boolean).join(' · ')]);
  }
  const t=d.test;
  if(t)lines.push(['Price test · '+t.name,pounds(t.old)+' → '+pounds(t.price)+' each · '+t.visits+' visits · '+t.sold+' sold for '+pounds(t.revenue)]);
  return lines;
}
export const sourceName=s=>({player:'Player decision',local:'Trader’s decision',jev:'Jev'})[s]||'';
export const responseCounts=d=>d.attempts+(d.attempts===1?' question':' questions')+' asked · '+d.turnouts+' decided to buy or pass · '+d.misses+' passed';
function entry(el,t,title,text){
  const item=add(el,'div','','mh-entry');
  add(item,'small',[period(t),title].filter(Boolean).join(' · '));
  add(item,'div',text);
}

export function feedbackBook(v){
  const {M,row,content,run,choose}=v,C=M.culture;
  const d=C.review(row),trial=row.trade?.trial;
  heading(content,'Customer notebook',responseCounts(d));
  askAround(v,true);
  const [latest,...older]=d.heard;
  if(latest){
    const lead=add(content,'div','','mh-note');
    add(lead,'small',period(latest.t)+' · '+latest.name);
    add(lead,'blockquote','“'+latest.text+'”');
    if(older.length){
      const old=unfold(lead,'Earlier comments ('+older.length+')');
      for(const e of older)entry(old,e.t,e.name,e.text);
    }
  }
  for(const [title,body] of progressLines(d,trial)){
    const box=add(content,'div','','mh-batch');
    heading(box,title,body);
    if(trial&&!title.startsWith('Price test')){
      const p=M.trade.offers(row).find(p=>p.id==='trial');
      if(p)add(box,'p',p.home+' at home · '+p.stock+' on display · '+pounds(p.price)+' each');
      if(!trial.ending)btn(box,trial.made?'Check stock & price':'Make a test batch',()=>choose(row.id,'Workshop'),'mh-go');
    }
  }
  if(d.notes.length){
    const log=unfold(content,'Decision journal ('+d.notes.length+')');
    for(const e of d.notes)entry(log,e.t,sourceName(e.src),e.text);
  }
  heading(content,'What will you try?',trial?.ending?'Sell the remaining batch before starting a new one.':'Try a change, then come back to review the results.');
  for(const o of C.options('player',row)){
    const b=btn(content,'',()=>run(C.choose('player',row,o.key)),'mh-choice');
    if(o.recommended)add(b,'small','Suggested','mh-flag');
    add(b,'b',o.label);
    add(b,'small',o.detail);
  }
}

export function publicity({M,row,content,run}){
  const {brand,job,campaigns,offers}=M.voice.view(row);
  const paid=row.trade?.promotion||0;
  heading(content,'Packaging & publicity',pounds(paid)+' paid so far · Included in Accounts');
  brandCard(content,brand);
  if(job)add(content,'p',job.text,'mh-note');
  if(campaigns.length){
    for(const c of campaigns){
      const box=add(content,'div','','mh-print');
      add(box,'small',c.channel==='paper'?'The Gazette':'Noticeboard','mh-flag');
      add(box,'b',c.line);
      add(box,'small',c.text);
    }
    add(content,'small','Later purchases count readers who went on to buy. They may have had other reasons to visit.');
  }
  const groups=[
    ['design','Commission a label','You need £9 and an available local artist.'],
    ['noticeboard','Village noticeboard','Pin one stocked product for £2 if a board space is free.'],
    ['paper','Newspaper advertising','Gazette bookings need £6, a local publisher and stock on the counter.']
  ];
  for(const [channel,title,hint] of groups){
    if(channel==='design'&&(brand||job)||campaigns.some(c=>c.channel===channel&&c.active))continue;
    const choices=offers.filter(q=>q.channel===channel);
    const section=add(content,'div','','mh-batch');
    heading(section,title,choices.length?choices[0].detail:hint);
    for(const q of choices){
      ask(section,q.label,q.detail,()=>run(M.voice.commit(q)));
    }
  }
}
