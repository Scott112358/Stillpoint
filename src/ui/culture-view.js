import { causes } from '../town/reflection-evidence.js';

function put(parent,tag,text,cls='') {
  const el=document.createElement(tag);
  el.className=cls; el.textContent=text; parent.append(el);
  return el;
}

// Two relatives can have the same full name. Keep their saved identities
// and show their age on links so a family trail remains unambiguous.
export function observerName(ctx,n) {
  const same=ctx.npcs.list.some(p=>p.id!==n.id && p.name===n.name && !p.despawned);
  return same ? n.name+' ('+n.age+')' : n.name;
}

function person(ctx,parent,id,topic) {
  const n=ctx.npcs.get(id);
  if(!n || n.despawned)return;
  const b=put(parent,'button',observerName(ctx,n)+' ›','ob-origin');
  b.dataset.who=id;
  if(topic && ctx.town.society.thoughts.of(id).some(v=>v.topic===topic))b.dataset.topic=topic;
}
const cap=text=>text[0].toUpperCase()+text.slice(1);
const intent={solidarity:'shared groceries with',care:'checked in on',safety:'asked about the journey home for',company:'kept company with'};

export function influences(ctx,frag,n) {
  const c=ctx.town?.society?.culture;
  if(!c)return;
  const own=c.lessons(n.id), views=c.reputation.views(n.id);
  if(own.length)put(frag,'h3','Learned at home');
  for(const l of own) {
    const card=put(frag,'section','','ob-project');
    put(card,'span','Day '+l.day+' · '+l.status,'ob-sub');
    put(card,'p',cap(causes[l.topic].idea),'ob-theme');
    const line=put(card,'div','','ob-names');
    for(const id of l.family)person(ctx,line,id,l.topic);
    if(l.action)put(card,'p','Day '+l.action.day+' · '+n.first+' '+intent[l.topic]+' '+c.U.first(l.action.who)+'.','ob-sub');
  }
  if(views.length)put(frag,'h3','Places and impressions');
  for(const v of views.slice(0,4)) {
    const row=put(frag,'div','','ob-line');
    put(row,'div',cap(c.U.placeName(v.place))+' · Day '+v.day,'ob-theme');
    put(row,'p',v.detail);
    put(row,'span',v.from?'Heard from '+c.U.name(v.from):'First-hand','ob-sub');
  }
}

export function villageCulture(ctx,frag) {
  const c=ctx.town.society.culture, U=c.U, T=c.traditions;
  const traditions=Object.values(T.all), places=c.reputation.list();
  put(frag,'h3','Village traditions');
  if(!traditions.length)put(frag,'p','When neighbours turn up twice for the same cause, they can start a regular rota.','ob-sub');
  for(const t of traditions) {
    const row=put(frag,'section','','ob-project');
    put(row,'div',t.title,'ob-theme');
    put(row,'p','Since day '+t.first+' · '+t.meetings+' gatherings · '+t.handovers+' handover'+(t.handovers===1?'':'s'),'ob-sub');
    if(T.active(t)){
      const plan=c.s.initiatives.data[t.topic];
      const current=plan?.day===U.day() && ['meeting','planned'].includes(plan.status);
      put(row,'p',current?plan.detail:U.day()<t.next?'Next rota from day '+t.next+'.':'Looking for a time that suits the volunteers.');
      const line=put(row,'div','','ob-names');
      put(line,'span','Last organiser','ob-sub');person(ctx,line,t.lead);
      const members=T.members(t).filter(id=>id!==t.lead);
      if(members.length){
        const names=put(row,'div','','ob-names');
        put(names,'span','Volunteers','ob-sub');
        for(const id of members)person(ctx,names,id);
      }
    } else put(row,'p','Fell quiet · last met on day '+t.last);
    put(row,'p','Started by '+t.founders.map(U.name).join(', ')+'.','ob-sub');
  }

  put(frag,'h3','Passed down');
  const recent=Object.keys(c.data.family).flatMap(id=>c.lessons(id).map(l=>({...l,id})))
    .sort((a,b)=>b.day-a.day).slice(0,5);
  if(!recent.length)put(frag,'p','A parent or grandparent can pass on an idea during a visit or a conversation at home.','ob-sub');
  for(const l of recent){
    const row=put(frag,'div','','ob-line');
    put(row,'span','Day '+l.day+' · '+l.status,'ob-sub');
    put(row,'p',cap(causes[l.topic].idea));
    const names=put(row,'div','','ob-names');
    for(const id of l.family)person(ctx,names,id,l.topic);
  }

  put(frag,'h3','Local reputations');
  put(frag,'p','First-hand accounts from the last 28 days. It takes three residents to establish a reputation.','ob-sub');
  for(const v of places) {
    const row=put(frag,'div','','ob-line');
    put(row,'div',cap(U.placeName(v.place)),'ob-theme');
    put(row,'p',v.label+' · '+v.count+' residents');
    put(row,'p','“'+v.latest.detail+'”');
    person(ctx,row,v.id);
  }
  if(c.data.annals.length)put(frag,'h3','Village archive');
  for(const e of c.data.annals) {
    const row=put(frag,'div','','ob-line');
    put(row,'time','Day '+e.day);
    put(row,'p',e.text);
  }
}
