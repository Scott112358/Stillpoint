import { villageText } from '../core/village-name.js';
import { inquiryLink } from './inquiry-view.js';
import { setbackLink } from './setback-view.js';
import { supportLink } from './support-view.js';
import { attachmentLink } from './attachment-view.js';
import { memoryLink } from './shared-view.js';
import { researchLink } from './research-view.js';
import { jointView, openCount } from './joint-view.js';
import { ruralView } from './rural-view.js';
import { agencyPage } from './agency-view.js';
import { progress } from './awareness-view.js';
import { animalView } from './animal-view.js';
import { ecosystemView } from './ecosystem-view.js';
import { lifeStory } from './life-story.js';
import { peoplePage } from './formative.js';
import { childhood, siblings } from './childhood.js';
import { album } from './family-album.js';
import { styleRecord } from './looking-glass.js';
import { influences, villageCulture, observerName } from './culture-view.js';
import { sharedBeliefs } from './reflection-view.js';
// Render only public simulation state. Villagers' words, including model
// replies and text supplied by a player, are always inserted as plain text.
const clock = h => {
  const m=Math.round(h * 60);
  return String(Math.floor(m/60)%24).padStart(2,'0') + ':' + String(m%60).padStart(2,'0');
};
export function record(ctx,n,page,compare) {
  const frag=document.createDocumentFragment();
  const add=(tag,text,cls='',parent=frag)=>{
    const el=document.createElement(tag); el.className=cls; el.textContent=text; parent.append(el); return el;
  };
  const place=id=>villageText(ctx.layout.place(id)?.name) || '';
  const title=text=>add('h3',text);
  const paragraph=t=>add('p',t);
  const people=(label,ids)=>{
    const group=[...new Set(ids.filter(Boolean))].map(id=>ctx.npcs.get(id)).filter(p=>p && !p.despawned && p.id!==n?.id);
    if(!group.length) return;
    title(label);
    for (const p of group) {
      const roles={parents:'parent',grandparents:'grandparent',siblings:'sibling',children:'child',grandchildren:'grandchild'};
      const kin=label==='Family' && Object.keys(roles).find(k=>n.kin?.[k]?.includes(p.id));
      const name=observerName(ctx,p)+(kin?' · '+roles[kin]:'');
      add('button',name+'  ›','ob-link').dataset.who=p.id;
    }
  };
  const society=ctx.town?.society;
  const entry=(day,t,text)=>{
    const item=add('div','','ob-line');
    add('time','Day '+day+'   ·   '+clock(t/3600),'',item);
    add('p',text,'',item);
  };
  if(page.startsWith('ecosystem')){ecosystemView(ctx,page,add);return frag;}
  if(ctx.town?.market&&['village','day','plans'].includes(page)){
    const row=ctx.town.market.of(n);
    if(page==='village'||row){
      const link=add('button',page==='village'?'Covered Market & Arcade  ›':row.name+' · View business  ›','ob-link');
      link.dataset.page='market';
      if(row)link.dataset.entry=String(row.id);
    }
  }
  if(['village','ties','culture','family'].includes(page))memoryLink(frag,ctx,n,page);
  if(ctx.town?.possessions&&['village','ties','family'].includes(page)){
    const link=add('button','Possessions & family stories  ›','ob-link');
    link.dataset.page='keepsakes';
    if(page==='village')link.dataset.directory='1';
  }
  if(page==='village'||page==='ties'){
    attachmentLink(frag,ctx,n,page);
    supportLink(frag,ctx,n,page);
  }
  if(ctx.town?.agency&&['plans','day','village'].includes(page))setbackLink(frag,ctx,n,page);
  if(page==='village'&&ctx.ecology)add('button','Living ecosystem  ›','ob-link').dataset.page='ecosystem';
  if(page==='village'&&ctx.town?.agency){
    const b=add('button','Interests & research  ›','ob-link');
    b.dataset.page='research';b.dataset.directory='1';
  }
  if(page==='day')researchLink(frag,ctx,n,true);
  if(page.startsWith('rural')){ruralView(ctx,page,add);return frag;}
  if(page.startsWith('projects')){jointView(ctx,n,page,add);return frag;}
  if((page==='plans'||page==='day')&&ctx.town?.agency&&ctx.minds?.knowledge)
    inquiryLink(frag,ctx,n,page==='day');
  if(page==='plans'||page==='groups'){agencyPage(ctx,n,page,add);return frag;}
  const active=page==='day'&&ctx.commitments?.active?.(n);
  if(active)add('button','Promise  ·  '+progress(active.status)+'  ·  '+active.summary+'  ›','ob-link').dataset.page='plans';
  if(page==='day'&&ctx.town?.agency?.of(n.id)?.plan){
    add('button','Plans  ·  '+ctx.town.agency.of(n.id).plan.goal+'  ›','ob-link').dataset.page='plans';
  }
  if(page==='formative'){peoplePage(ctx,n,add);return frag;}
  if(page==='life-story'){lifeStory(n,add);return frag;}
  if(page==='childhood'){childhood(ctx,n,add,compare);return frag;}
  if(page==='family'){album(ctx,n,frag,add);return frag;}
  if(page==='village'&&ctx.town?.streets)add('button','Street life  ›','ob-link').dataset.streets=ctx.town.districts.forHome(n.home)?.id||'all';
  if(page==='village'&&ctx.town?.council?.oversight)add('button','Economic oversight  ›','ob-link').dataset.page='oversight';
  if(ctx.generations?.s && n && ['day','ties','village'].includes(page)){
    if(page==='ties')add('button','People who shaped me  ›','ob-link').dataset.page='formative';
    if(n.development)add('button',siblings(ctx.generations,n).length?'Growing up · compare siblings  ›':'Growing up  ›','ob-link').dataset.page='childhood';
    if(n.age>=18)add('button','Life story  ›','ob-link').dataset.page='life-story';
    add('button','Family register  ·  '+ctx.generations.s.rate+' days per year  ›','ob-link').dataset.page='family';
  }
  if(page==='style'){
    add('button','‹  Back to today','ob-link').dataset.page='day';
    styleRecord(ctx,n,frag);return frag;
  }
  if(page==='culture'){villageCulture(ctx,frag);return frag;}
  if(page==='animals'){animalView(ctx,add);return frag;}
  if(page==='village'){
    const v=society?.summary(), g=ctx.glass;
    if(ctx.animalJev)add('button','Animal encounters  ›','ob-link').dataset.page='animals';
    if(ctx.town?.rural)add('button','West Lane · Supply chains and building  ›','ob-link').dataset.page='rural';
    if(ctx.town?.agency?.joint)add('button','Shared projects  ·  '+openCount(ctx.town.agency.joint)+'  ›','ob-link').dataset.page='projects';
    if(ctx.town?.agency)add('button','Village groups  ·  '+ctx.town.agency.groups.list().length+'  ›','ob-link').dataset.page='groups';
    title('Under glass');
    const seasons=['Summer','Autumn','Winter','Spring'];
    paragraph([seasons[Math.floor(((ctx.time.day+3)%28)/7)], g.temperature+'°C', ctx.world.weather].join('   ·   '));
    if(n?.age>=18&&ctx.town?.council){
      const p=ctx.town.council.profile(n);
      const fact=ctx.town.council.fact(n);
      title('Local politics · '+n.first);
      paragraph(fact||'No strong view on household costs at the moment.');
      for(const event of p.memories)paragraph(event);
    }
    sharedBeliefs(ctx,frag);
    const hall=society?.hall;
    for (const b of hall?.calendar().slice(0,5) || []) {
      title('Village Hall · '+b.title);
      paragraph(hall.when(b)+' · Booked by '+hall.U.name(b.host)+' '+(b.via==='desk'?'at the desk':'by phone'));
      people('Seen in the room', b.guests.filter(g=>g.arrived && g.id!=='player').map(g=>g.id));
    }
    const plan=ctx.town?.gatherings?.plan;
    if(plan){
      title('Word of mouth');
      paragraph((ctx.npcs.get(plan.host)?.first || 'Someone')+' suggested '+plan.idea+' at '+clock(plan.start)+'. '+(plan.change || ''));
      people('Invited',plan.guests.filter(q=>q.from).map(q=>q.id));
    }
    for(const c of v?.clubs || []) {
      title(c.name);
      paragraph(place(c.place)+' · '+c.members.length+' members · '+c.meetings+' meetings');
    }
    const log=[...(v?.history || []),...g.history].sort((a,b)=>b.t-a.t).slice(0,30);
    title('Village history');
    if (!log.length) paragraph('The day is just getting started.');
    for(const e of log) {
      entry(e.day,e.t,e.text);
      if (g.history.includes(e) && e.npcs?.length) {
        const witness=ctx.npcs.get(e.npcs[0]);
        if(witness) add('button','Follow witness · '+witness.first+'  ›','ob-link').dataset.who=witness.id;
      }
    }
    return frag;
  }
  const profile=society?.person(n.id);
  const loan=ctx.library?.loans?.status(n.id)?.loan;
  if(loan){
    title('Library loan');
    paragraph('“'+loan.title+'” · '+(loan.page<0?'not started':'page '+(loan.page+1))+' · due day '+loan.due);
  }
  const draft=ctx.library?.awaitingSubmission?.(n.id);
  const published=ctx.library?.byAuthor?.(n.id)?.filter(b=>!b.seed) || [];
  if(draft || published?.length){
    title(villageText('Merrowby Press'));
    if(draft)paragraph('“'+draft+'” · manuscript ready for a library computer');
    for(const book of published.slice(-3))paragraph('“'+book.title+'” · '+book.reads+' readers · '+book.borrowed+' loans');
  }
  const books=ctx.library?.notebook?.(n.id);
  if(books?.length){
    title('Reading notebook');
    for(const b of books.slice(0,3)){
      paragraph('Day '+b.day+' · “'+b.title+'” by '+b.author);
      paragraph(b.lesson);
      if(b.takeaways?.length){
        const details=add('details','');
        details.dataset.disclosure='reading/'+n.id+'/'+b.id;
        add('summary','More from this book','',details);
        for(const fact of b.takeaways)add('p',fact,'',details);
      }
    }
  }
  const booking=society?.hall?.fact(n.id);
  if(booking){ title('Village Hall'); paragraph(booking); }
  if(page==='ties'){
    influences(ctx,frag,n);
    people(profile?.stage || 'Partner',[profile?.partner]);
    people('Family',[...(n.rel || [])].filter(([,r])=>r.kind==='family').map(([id])=>id));
    people('Close friends',profile?.circle || []);
    people('Friction',profile?.rivals || []);
    const peers = [...(n.rel || [])].filter(([id,r])=>r.aff>0 && !profile?.circle.includes(id) && !['family','partner'].includes(r.kind));
    people('Other friends',peers.sort((a,b)=>b[1].aff-a[1].aff).map(([id])=>id).slice(0,6));
    if(profile?.clubs.length){title('Clubs');paragraph(profile.clubs.join(', '));}
    if(!frag.childElementCount) paragraph('No close ties recorded yet.');
    title('Interests');
    paragraph(n.life?.hobbies?.join(' · ') || 'Still getting to know them.');
    return frag;
  }
  const s=ctx.lives?.status?.(n.id), aim=ctx.lives?.ambitions?.of?.(n.id);
  const destination=place(n.driving?.place||n.goal?.place);
  const job=ctx.life?.roadTrips?.people.get(n);
  const mode=n.goal?.tram?'tram':'bus';
  const fire=n.override?.fireEngine&&ctx.life.traffic.pool.find(v=>v.id===n.override.fireEngine)?.job;
  const activity=n.busVehicle!=null?(n.busReturning?'Returning the 7 to Station Road':'Driving the 7'):
    n.driving?.road?(job?.phase==='waiting'?'Waiting for a fare':job?.phase==='pickup'?'Driving to collect a fare':
    (n.driving.taxi?'In a taxi':n.driving.forHire?'Driving a taxi':'Driving the household car')+(destination?' to '+destination:'')):
    n.goal?.kind==='car'||n.goal?.kind==='taxiDriver'?'Walking to the car':
    n.goal?.kind==='taxi'?'Meeting a taxi':
    n.driving?'Travelling by car':n.sheltering?'Sheltering from the rain':n.chatWith?'Chatting with '+n.chatWith.first:
    n.onBus?'On the '+mode+(n.goal?.to?.name?' to '+villageText(n.goal.to.name):''): 
    n.queueStop?'Waiting for the '+mode+(n.queueStop.name?' at '+villageText(n.queueStop.name):''):
    n.goal?.kind==='bus'&&n.goal.from?.name?'Walking to '+villageText(n.goal.from.name)+' '+mode+' stop':
    n.walkWith && n.speed>0.1?'Walking with '+n.walkWith.first:
    n.carryingBag && n.speed>0.1?'Taking the shopping home':
    n.speed>0.1 && destination?'Walking to '+destination:s?.activity || n.mood || 'Taking a moment';
  title('Now');
  const duty=fire&&(fire.stage==='return'?'Returning to the fire station':fire.stage==='onscene'?'On scene with the fire crew':'In the fire engine, responding to a call');
  const room=!fire&&ctx.rooms?.position(n), now=duty||ctx.town?.rural?.atWork(n)||ctx.town?.agency?.joint?.atWork(n)||room?.label || activity;
  paragraph(now.charAt(0).toUpperCase()+now.slice(1));
  const course=ctx.econ?.education?.fact?.(n.id);
  if(course){title('Apprenticeship');paragraph(course);}
  const mortgage=n.role==='townsfolk'&&n.home&&ctx.econ?.mortgages?.quote(n.home);
  const pension=ctx.econ?.pensions?.fact(n.id),move=ctx.generations?.moves?.fact(n.id);
  if(mortgage){
    title('Home');
    const owner=mortgage.owner===n.id?'Owns this home':mortgage.owner==='bank'?villageText('Rents from Merrowby Savings Bank'):
      (mortgage.owned?'Lives with ':'Rents from ')+(ctx.npcs.get(mortgage.owner)?.name||'a local owner');
    paragraph((ctx.layout.place(n.home)?.name||n.home)+' · '+owner+'.');
    if(mortgage.owner===n.id)paragraph('£'+mortgage.equity.toFixed(2)+' equity · £'+mortgage.debt.toFixed(2)+' owed'+
      (mortgage.debt?' · £'+mortgage.daily.toFixed(2)+' a day.':'.'));
    if(move)paragraph(move.replace(/^You are /,(n.first||n.name)+' is ').replace(/^You can /,(n.first||n.name)+' can '));
    const area=ctx.town?.districts?.forHome(n.home);
    if(area)add('button',area.name+' · '+area.identity+'  ›','ob-link').dataset.area=area.id;
    const feature=ctx.town?.streets?.items(n.home)[0];
    if(area&&feature){
      const button=add('button','Outside their home  ›','ob-link');
      button.dataset.streets=area.id;button.dataset.front=feature.id;
    }
    if(ctx.rooms?.addresses?.get(n.home)?.unit.loft)add('button','Inside loft  ›','ob-link').dataset.loft=n.home;
  }
  if(pension){title('Retirement');paragraph(pension);}
  const vehicle=ctx.town?.rural?.drivers?.get(n.id);
  if(vehicle)add('button',vehicle.kind==='tractor'?'Follow the tractor  ›':'Follow the van  ›','ob-link').dataset.page='rural/fleet/'+vehicle.id;
  const family=ctx.generations?.s,baby=n.caringFor;
  if(baby)paragraph(n.goalBlock?.act==='pram'?'Taking '+baby.first+' out in the pram':baby.care+'.');
  else if(family?.expecting.some(x=>x.mother===n.id))
    paragraph(n.at==='hospital'?'At St Agnes for maternity care':'Expecting a baby');
  const visit=family && Object.entries(family.people).find(([,d])=>d.helper===n.id);
  if(visit && ctx.npcs.get(visit[0]))paragraph((visit[1].lastHelp===ctx.time.day?'Checked on ':'Plans to check on ')+ctx.npcs.get(visit[0]).name+'.');
  if(room) add('p',room.name,'ob-sub');
  else if (n.busVehicle==null && !fire && !n.life?.collapsed?.job && n.hidden && !n.onBus && !n.driving) add('p','Out of sight'+(n.at && !n.driving && place(n.at)?' at '+place(n.at):''),'ob-sub');
  const next=n.plan?.find(b=>b.s>ctx.time.hour && b.place && place(b.place) && b.place!==n.goal?.place);
  const delayed=n.busReturning&&n.plan?.find(b=>b.s<=ctx.time.hour&&ctx.time.hour<b.e&&place(b.place));
  if(delayed)add('p','Scheduled now   ·   '+place(delayed.place),'ob-sub');
  else if(next && !n.life?.collapsed && !n.life?.hospital) add('p',(n.busVehicle!=null?'Planned':'Next')+'   ·   '+clock(next.s)+'   '+place(next.place),'ob-sub');
  const health=ctx.wellbeing?.status(n), law=ctx.justice?.status(n.id);
  if(health) add('p',[health.care || health.condition,'Health '+health.health+'%','Water '+health.water+'%','Clean '+health.cleanliness+'%'].join('  ·  '),'ob-sub');
  const laundry=ctx.econ?.laundryStatus?.(n.id);
  if(laundry) {
    const status=laundry.dirty?'Clothes need washing':laundry.casual?'In home clothes':'Clean clothes';
    const detail=laundry.washing?'Wash in progress':laundry.changed!=null?'Changed on day '+(1+Math.floor(laundry.changed/86400)):'';
    add('p',[status,detail].filter(Boolean).join('  ·  '),'ob-sub');
  }
  if(n.physical)add('button','Portraits & personal style  ›','ob-link').dataset.page='style';
  if(law?.held || law?.wanted || law?.pending || law?.fine)
    paragraph(law.held?'In custody · '+law.minutes+' minutes left':law.fine?'Outstanding fine · £'+law.fine.toFixed(2):law.wanted?'Wanted by police':'Reported to police');
  const ripple=society?.aftercare?.fact(n.id);
  if(ripple){title('On their mind');paragraph(ripple);}
  const incident=ctx.glass.witnesses[n.id];
  const thought=(incident && ctx.time.worldSeconds-incident.t<3600 ? incident.text : '') || profile?.reflection || aim?.why || incident?.theory;
  if(thought) add('blockquote',thought);
  const latest=society?.thoughts?.of(n.id)?.[0];
  if(latest)add('button','Evening reflection · Day '+latest.day+'  ›','ob-link').dataset.reflection=latest.day+'/'+latest.topic;
  const invitation=ctx.town?.gatherings?.fact(n.id);
  if(invitation){title('Invitation');paragraph(invitation);}
  if(profile?.goal || aim?.title){
    title('Personal goal'); const goal=aim?.title || profile.goal;
    paragraph(goal.charAt(0).toUpperCase()+goal.slice(1));
    if(aim?.stuck) add('p',aim.stuck,'ob-sub');
    if(aim?.steps?.length) {
      const meter=add('div','','ob-steps');
      for (const s of aim.steps) add('i','',s.complete?'done':s.done?'started':'',meter);
      meter.setAttribute('aria-label',aim.steps.filter(s=>s.complete).length+' of '+aim.steps.length+' steps complete');
    }
  }
  const household=ctx.econ?.householdInfo?.(n.home);
  if(household){
    title('At home');
    const count=household.members.length;
    const portions=Math.floor(household.pantry.food);
    const transport=household.car?'Car · '+Math.floor(household.tank)+' litres':'No car';
    paragraph(count+' at this address · '+portions+' food '+(portions===1?'portion':'portions')+' · '+transport);
    const needs=ctx.econ.shoppingList(n.home);
    if(needs.some(e=>e.cat==='food' && e.urgent))add('p','The cupboard is running low.','ob-sub');
    const recent=society?.state?.history?.find(e=>['help','supper','visit'].includes(e.kind) && (e.npcs.includes(n.id) || e.place===n.home) && ctx.time.day-e.day<3);
    if(recent)paragraph(recent.text);
  }
  title('Recent memories');
  const memories=ctx.minds?.file?.(n.id)?.memories || [];
  const recent=memories.filter(m=>m.text).sort((a,b)=>b.t-a.t).slice(0,6);
  if(!recent.length)paragraph('No memories recorded yet.');
  for(const m of recent)entry(m.day,m.t,m.text);
  return frag;
}
