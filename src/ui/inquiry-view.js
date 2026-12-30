import { villageText } from '../core/village-name.js';
import { inquiries, finding } from '../minds/inquiry-effects.js';
import { observerName } from './culture-view.js';
import { researchLink } from './research-view.js';

const status={
  considering:'Weighing it up',deferred:'Waiting',passed:'Left alone',travelling:'On the way',
  checking:'Checking',resolved:'Checked',unresolved:'Still uncertain',interrupted:'Interrupted'
};
const outcomes={observed:'Seen first-hand',confirmed:'Supporting account',conflict:'Accounts differ',
  declined:'Declined to say',unknown:'No answer',outdated:'No longer current'};
const basis={sound:'Heard nearby',glimpse:'Glimpsed',direct:'Saw it',inference:'Inferred',report:'Told'};
const active=j=>j&&['travelling','checking','considering','deferred'].includes(j.status);
const join=(...parts)=>parts.filter(Boolean).join(' · ');
const stamp=t=>Number.isFinite(t)?'Day '+(1+Math.floor(t/86400))+' · '+
  [Math.floor(t/3600)%24,Math.floor(t/60)%60].map(i=>String(i).padStart(2,'0')).join(':'):'';
function add(parent,tag,text,cls=''){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);return el;
}
export function inquiryLink(parent,ctx,n,onlyActive=false){
  const j=ctx.town?.agency?.of?.(n.id)?.inquiry;
  if(onlyActive&&!active(j))return;
  const link=add(parent,'button','','ob-views');
  link.dataset.page='inquiries';
  add(link,'strong','Investigations  ›');
  add(link,'span',j?join(status[j.status],j.question):'Follow a question around the village','ob-sub');
}

// Observer can follow a trail, but opening this page never gives a resident
// (or the visiting player) new information or advances the investigation.
export function inquiryView(ctx,n,roster){
  const root=document.createDocumentFragment(),agency=ctx.town.agency,r=agency.of(n.id);
  const top=add(root,'div','','ob-row');
  add(top,'h3','Investigations');
  add(top,'button','‹ Mind map','ob-origin').dataset.page='memory';
  researchLink(root,ctx,n);
  const name=id=>{
    if(id==='player')return 'the visitor';
    if(id==='council')return 'a public notice';
    const p=roster.find(p=>p.id===id);
    return p?observerName(ctx,p):'someone else';
  };
  function evidence(box,a,title){
    if(!a||a.private)return;
    const line=add(box,'div','','ob-view-info');
    const link=add(line,'button',title+'  ›','ob-origin');
    link.dataset.perspective=a.event;
    add(line,'span',a.corrected?'Since corrected':a.doubted?'Doubted':a.conflict?'Disputed':
      a.confidence>=.8?'Confident':a.confidence>=.55?'Fairly sure':'Uncertain');
    add(box,'p',a.text,'ob-quote');
  }
  function card(j,i,parent=root){
    const box=add(parent,'section','','ob-view-card'+(i?' ob-view-peer':''));
    const heading=add(box,'div','','ob-view-info');
    add(heading,'strong',status[j.status]||'Question');
    add(heading,'span',join(stamp(j.started),j.source==='jev'?'Jev':'Local'));
    add(box,'p',j.question,'ob-quote');
    const base=ctx.minds.knowledge.list(n.id,{event:j.event});
    const original=base.find(a=>
      a.version===j.version&&a.source===j.trigger&&!a.private);
    const source=join(basis[j.basis],j.trigger&&j.trigger!=='self'?'via '+name(j.trigger):'');
    if(original)evidence(box,original,source||'First account');
    else {
      const claim=j.kind==='rumour'&&ctx.minds.personalClaims?.(n.id).find(a=>a.event===j.event);
      const corrected=j.result?.version==='correction';
      add(box,'div',join(source,corrected?'Earlier claim · corrected':claim||j.claim?'Unverified claim':'Original note no longer available'),'ob-sub');
      if(claim||j.claim)add(box,'p',claim?.text||j.claim,'ob-quote');
    }
    if(j.reason)add(box,'p',j.reason,'ob-view-feeling');
    const steps=add(box,'div','','ob-view-action');
    const where=j.place&&villageText(ctx.layout?.place(j.place)?.name);
    const route=j.status==='passed'||!j.attempts?'':j.method==='ask'?'Ask'+(j.target?' '+name(j.target):' nearby'):j.method==='look'?'Look in person':'';
    const attempts=j.attempts||0;
    add(steps,'strong',join(route,where,attempts+' '+(attempts===1?'attempt':'attempts')));
    for(const h of j.history||[])if(h.text!==j.result?.text&&h.text!==j.initial?.text)add(steps,'p',join(stamp(h.t),h.text),'ob-sub');
    const ids=[j.event];
    function result(v){
      if(!v)return;
      const a=finding(ctx,n,j,v);
      if(v.event)ids.push(v.event);
      if(v===j.initial&&v.question&&v.question!==j.question){
        add(box,'p',join(stamp(v.t),v.question),'ob-sub');
        if(v.reasonForCheck&&v.reasonForCheck!==j.reason)add(box,'p',v.reasonForCheck,'ob-view-feeling');
      }
      const label=v.version==='correction'?'Correction':outcomes[v.state];
      const title=join(label,v.source&&v.source!=='self'?'via '+name(v.source):'');
      if(a)evidence(box,a,title||'New account');
      else add(box,'p',join(title,v.event&&v.state!=='unknown'?'No current supporting note':v.text),'ob-sub');
      if(v.answer)add(box,'p','“'+v.answer+'”','ob-view-feeling');
      if(v.reason)add(box,'p',v.reason,'ob-sub');
      if(a){
        const shared=ctx.minds.knowledge.told(n.id,null,a.event).filter(row=>!row.withheld&&!row.lie&&row.version===a.version);
        if(shared.length)add(box,'div','Passed on to '+[...new Set(shared.map(x=>name(x.to)))].join(', '),'ob-sub');
      }
    }
    result(j.initial);
    if(!j.initial?.event||j.initial.event!==j.result?.event)result(j.result);
    if(j.status==='deferred'&&j.next)add(box,'p','Reconsider from '+stamp(j.next));
    if(j.status==='travelling'&&j.until)add(box,'p','Time to check until '+stamp(j.until));
    if(j.keptPrivate)add(box,'p','Chose to keep this enquiry private when the visitor asked.','ob-sub');
    const actions=r?.log?.filter(l=>l.kind==='inquiryEffect'&&ids.includes(l.link))||[];
    for(const action of actions)add(box,'div',join(stamp(action.t),action.text),'ob-view-action');
    for(const plan of [r?.plan,r?.prior])if(plan?.evidence?.some(m=>ids.includes(m.event)))
      add(box,'button',join(plan===r.plan?'Plan':'Earlier plan',plan.goal)+'  ›','ob-link').dataset.page='plans';
  }
  const jobs=inquiries(ctx,n.id);
  if(!jobs.length)add(root,'p',n.first+' hasn’t picked up a question yet.','ob-sub');
  if(jobs[0])card(jobs[0],0);
  if(jobs.length>1){
    const past=add(root,'details','','ob-more');
    past.dataset.disclosure='inquiries/'+n.id;
    add(past,'summary',join('Earlier questions',jobs.length-1));
    jobs.slice(1).forEach((job,i)=>card(job,i+1,past));
  }
  const others=roster.filter(p=>p!==n&&!p.despawned&&!p.life?.dead).map(p=>[p,agency.of(p.id)?.inquiry])
    .filter(([,j])=>j).sort(([,a],[,b])=>Number(active(b))-Number(active(a))||b.started-a.started);
  if(others.length)add(root,'h3','Elsewhere in the village');
  for(const [p,j] of others.slice(0,6)){
    const link=add(root,'button',join(name(p.id),status[j.status],j.question)+'  ›','ob-link');
    link.dataset.who=p.id;link.dataset.page='inquiries';
  }
  return root;
}
