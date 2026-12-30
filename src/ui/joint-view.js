// Project register and accounts. Names, proposals and the recorded history
// are plain text, including anything authored by a model.
import { activities, catalogue, outcome } from './joint-catalogue.js';
const cash=value=>'£'+Number(value).toFixed(2);
const state=p=>({raising:'Seeking partners',repair:'Restoring',service:'Service due',ready:'Restored',closed:'Closed'})[p.stage];
const origin=s=>s==='model'?'Model':'Local';
const related=(p,id)=>p.shares.some(s=>s.id===id)||p.jobs.some(j=>j.id===id)||p.invited===id||p.ties?.some(t=>t.id===id)||p.offer?.buyer===id;
export const openCount=b=>b.rows.filter(p=>p.stage!=='closed').length;
export const projectPage=p=>'projects/'+p.id;

export function jointView(ctx,n,page,add){
  const board=ctx.town.agency.joint, rows=board.list();
  const person=id=>ctx.npcs.get(id);
  const who=id=>id==='council'?'The Council':person(id)?.name||ctx.generations?.s?.young?.find(b=>b.id===id)?.first||
    ctx.generations?.s?.memorial?.find(b=>b.id===id)?.name||'Former resident';
  const title=t=>add('h3',t);
  const note=(t,el)=>add('div',t,'ob-sub',el);
  function link(t,target,id,box){
    const btn=add('button',t+'  ›','ob-link',box);
    btn.dataset.page=target;
    if(id)btn.dataset.who=id;
    return btn;
  }
  function follow(id,label,box){
    if(person(id)&&!person(id).despawned)link(label,'plans',id,box);
    else add('div',label,'',box);
  }
  const meter=(box,ratio)=>{
    const bar=add('div','','ob-path-meter',box);
    add('i','','',bar).style.width=Math.min(100,ratio*100)+'%';
  };
  if(page==='projects-catalogue')return catalogue(board,rows,add,link);
  const selected=rows.find(p=>projectPage(p)===page);
  if(!selected){
    link('Back to '+n.name+'’s plans','plans');
    title('Shared projects  ·  '+openCount(board)+' active');
    link('Browse the project catalogue','projects-catalogue');
    const next=rows.filter(p=>p.event).sort((a,b)=>a.event.day-b.event.day||a.event.start-b.event.start);
    if(next.length){
      title('Village diary');
      for(const p of next)link(outcome(p),projectPage(p));
    }
    if(!rows.length)note('No appeals yet. Villagers can look for partners, pool savings and take on paid work. Every share is voluntary.');
    rows.sort((a,b)=>Number(b.stage!=='closed')-Number(a.stage!=='closed')||
      Number(related(b,n.id))-Number(related(a,n.id)));
    for(const p of rows){
      const box=add('div','','ob-path-now');
      add('div',state(p)+'  ·  '+board.U.placeName(p.site),'ob-path-title',box);
      const button=link(p.title,projectPage(p),null,box);
      button.classList.add('ob-joint-name');
      add('div',p.label+'  ·  '+who(p.lead)+'  ·  '+origin(p.source),'',box);
      if(p.stage==='raising'){
        meter(box,p.balance/p.target);
        note(cash(p.balance)+' of '+cash(p.target)+'  ·  Until day '+p.until,box);
      }else if(p.stage==='repair'){
        meter(box,p.jobs.length/p.tasks.length);
        note('Next job  ·  '+p.tasks[p.jobs.length],box);
      }else if(p.stage==='ready'||p.stage==='service'){
        note(outcome(p),box);
      }else note('Returned '+cash(p.returned/100)+' to backers',box);
      if(p.offer||p.motion||p.upgrade)note(p.offer?'Share offer awaiting '+who(p.offer.reply):p.motion?'Expansion vote open':'Expanded capacity',box);
      if(p.slot?.until>ctx.time.worldSeconds)note(who(p.slot.id)+' has the current shift.',box);
    }
    return;
  }
  const p=selected, funding=p.stage==='raising', closed=p.stage==='closed';
  const total=p.shares.reduce((sum,s)=>sum+s.pence,0);
  link('All shared projects','projects');
  const box=add('div','','ob-path-now');
  add('div',state(p)+'  ·  '+board.U.placeName(p.site),'ob-path-title',box);
  add('div',p.title,'ob-quote',box);
  note((p.inspiredBy==='model'?'Model proposal · local follow-up':origin(p.source)+' proposal')+'  ·  '+who(p.lead)+'  ·  Day '+p.started,box);
  add('p',p.aim,'',box);
  add('div',(p.former?'Previously in '+who(p.former)+'’s family  ·  ':'Second-hand  ·  ')+p.label,'ob-path-values',box);
  if(funding){
    meter(box,p.balance/p.target);
    add('p',cash(p.balance)+' raised of '+cash(p.target),'',box);
    note('Open until day '+p.until+(p.extended?'  ·  Extended':''),box);
  }else if(closed)note(cash(p.returned/100)+' returned to backers.',box);
  else {
    meter(box,p.jobs.length/p.tasks.length);
    note('Purchased on day '+p.acquired+'  ·  '+p.jobs.length+' of '+p.tasks.length+' jobs complete',box);
  }
  activities(board,p,add,follow);
  if(p.offer||p.motion||p.upgrade){
    title('Partnership decisions');
    const o=p.offer,m=p.motion||p.upgrade;
    if(o){
      const card=add('div','','ob-path-now');
      add('div',(100*o.units/total).toFixed(1)+'%  ·  '+(o.amount?cash(o.amount):'Family gift'),'ob-path-title',card);
      add('div',who(o.seller)+'  →  '+who(o.buyer),'',card);
      note((o.round?'Counteroffer '+o.round+'  ·  ':'')+'Awaiting '+who(o.reply)+' by day '+o.until,card);
    }
    if(m){
      const card=add('div','','ob-path-now');
      add('div',p.motion?'Vote by day '+m.until:'Expanded on day '+m.day,'ob-path-title',card);
      add('p',who(m.sponsor)+(p.motion?' offers to fund a £36 upgrade.':' paid '+cash(m.cost)+' for equipment.'),'',card);
      const backing=m.votes.reduce((sum,v)=>sum+(v.yes?v.weight:0),0);
      note('Batch capacity '+p.batch+' → '+(p.batch+Math.ceil(p.batch/2))+
        (m.capital?'  ·  '+(backing*100/m.capital).toFixed(1)+'% of shares in favour':''),card);
      if(p.motion)note('Needs more than half the capital and two backers where there are several owners.',card);
      for(const v of m.votes){
        const row=add('div','','ob-joint-pair',card);
        follow(v.id,who(v.id),row);
        note((v.yes?'In favour':'Against')+'  ·  '+origin(v.source),row);
      }
    }
  }
  title('Accounts');
  for(const [label,value] of [
    [funding||closed?'Asking price':'Paid to the seller',p.price],
    ['Labour budget',p.target-p.price],['Fees paid',p.jobs.length*(p.target-p.price)/p.tasks.length],
    ['Held in the project account',p.balance],
    ...(p.revenue?[['Sales',p.revenue/100],['Servicing paid',(p.serviced||0)*(p.target-p.price)/p.tasks.length],['Service reserve',(p.reserve||0)/100],['Distributed to owners',p.distributed/100]]:[])
  ]){
    const row=add('div','','ob-joint-pair');
    add('div',label,'ob-sub',row);add('strong',cash(value),'',row);
  }
  if(p.pastIncome)note('Includes '+cash(p.pastIncome/100)+' paid to previous owners.');
  if(!funding&&!closed)note('Stakes are shown at original capital value. Sale prices appear in the history.');
  title((funding||closed?'Backers':'Co-owners')+'  ·  '+p.shares.length);
  for(const s of p.shares){
    const row=add('div','','ob-joint-pair');
    follow(s.id,who(s.id),row);
    add('span',cash(s.pence/100)+'  ·  '+(s.pence/total*100).toFixed(1)+'%','ob-sub',row);
    if(s.income)note('Received '+cash(s.income/100)+' in proceeds');
  }
  if(!closed&&p.ties?.length){
    title('Personal ties');
    for(const t of p.ties){
      const row=add('div','','ob-joint-pair');
      follow(t.id,who(t.id),row);
      add('span','Skill '+t.skill+'/3  ·  Attachment '+t.attachment+'/10','ob-sub',row);
      const teacher=t.teacher&&!t.why.includes('from '+t.teacher)?'Learnt from '+t.teacher:null;
      note([...new Set([t.inherited&&'Inherited from '+t.inherited,teacher,t.why].filter(Boolean))].join('  ·  '));
    }
  }
  if(!closed){
    title('Work at '+board.U.placeName(p.site));
    for(const [i,task] of p.tasks.entries()){
      const j=p.jobs[i],row=add('div','','ob-plan-step');
      add('span',j?'✓':i+1,'ob-path-values',row);
      const cell=add('div',task,'',row);
      if(j)note(j.name+'  ·  Day '+j.day+'  ·  '+origin(j.source),cell);
    }
    if(p.lastService)note('Serviced by '+p.lastService.name+' on day '+p.lastService.day);
    if(p.stage==='service')note('Waiting for a worker to complete a service and safety check.');
    if(p.stage==='ready'&&!p.event)note('Next use  ·  '+p.activity+(p.buyer?' for '+board.U.placeName(p.buyer):''));
  }
  const earlier=p.history?.filter(e=>!p.log.some(l=>l.day===e.day&&l.text===e.text));
  if(earlier?.length){
    title('Earlier turning points');
    for(const e of earlier)note('Day '+e.day+'  ·  '+origin(e.source)+'  ·  '+e.text);
  }
  title('Project history');
  for(const e of p.log){
    const line=add('div','','ob-line');
    add('time','Day '+e.day+'  ·  '+origin(e.source),'',line);
    add('p',e.text,'',line);
  }
}
