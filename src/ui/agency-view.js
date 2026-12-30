import { villageText } from '../core/village-name.js';
import { openCount, projectPage } from './joint-view.js';
import { awarenessPanel } from './awareness-view.js';
// These are saved intentions and world receipts. Never render model HTML.
const money=x=>'£'+Number(x||0).toFixed(2);
const clock=h=>[Math.floor(h)%24,Math.floor(h*60)%60].map(i=>String(i).padStart(2,'0')).join(':');
const origin=d=>d.source==='model'?'Model':'Local';
const summary=p=>p.status==='failed'?'Blocked':p.status==='done'?'Steps complete':'In progress';
const funds={tea:'Refreshments',aid:'Mutual aid',lifeboat:'Lifeboat',hospice:'Hospice'};

export function agencyPage(ctx,n,page,add){
  const a=ctx.town?.agency;
  if(!a)return;
  const r=a.of(n.id),p=r?.plan,groups=a.groups.list();
  const person=id=>ctx.npcs.get(id);
  const name=id=>person(id)?.name||'a former resident';
  const jump=(label,page,who,parent)=>{
    const b=add('button',label+'  ›','ob-link',parent);
    b.dataset.page=page;
    if(who)b.dataset.who=who;
    return b;
  };
  const title=t=>add('h3',t);
  const note=(text,parent)=>add('div',text,'ob-sub',parent);
  function evidence(plan){
    if(!plan.evidence.length)return;
    title(plan.source==='model'?'Memories cited by the model':'Memories behind this choice');
    for(const m of plan.evidence){
      const item=add('div','','ob-line');
      const origin=m.mode==='inferred'?'Inferred':m.mode==='seen'?'Saw it':
        m.heard?(m.source==='self'?'Heard it':'Heard from someone else'):'';
      add('time',(m.day?'Day '+m.day:'Profile')+(origin?' · '+origin:''),'',item);
      const link=add('button',m.text+'  ›','ob-link',item);
      link.dataset.memory=m.id;link.dataset.evidence='1';
    }
  }
  if(page==='groups'){
    jump('Back to plans','plans');
    title('Village groups  ·  '+groups.length);
    if(!groups.length)note('Nobody has formed a group yet. Villagers can find others who share an interest, invite them and arrange a meeting at the Hall.');
    for(const g of groups.sort((a,b)=>Number(b.members.includes(n.id))-Number(a.members.includes(n.id)))){
      const box=add('div','','ob-path-now');
      add('div',g.members.length+(g.members.length===1?' member':' members')+(g.members.includes(n.id)?'   ·   Includes '+n.name:''),'ob-path-title',box);
      add('div',g.name,'ob-quote',box);
      add('p',g.purpose,'',box);
      note('Every '+g.every+' days  ·  '+g.tradition,box);
      add('p',g.booking?'Hall booked for day '+g.booking.day+' at '+clock(g.booking.start):
        g.members.length===1?'Looking for company':'No booking confirmed','ob-path-values',box);
      if(g.lastMeeting)note('Day '+g.lastMeeting.day+'  ·  '+g.lastMeeting.ids.map(name).join(', ')+' attended. '+g.meetings+' held so far.',box);
      add('p',funds[g.fund]+'  ·  '+money(g.balance)+' held','',box);
      note(money(g.raised)+' raised  ·  '+money(g.spent)+' spent',box);
      if(g.lastExpense)note(g.lastExpense,box);
      for(const id of g.members)if(person(id)&&!person(id).despawned)
        jump(name(id)+(id===g.leader?'  ·  Chair':''),'plans',id,box);
    }
    return;
  }
  awarenessPanel(ctx,n,add);
  const stepLabel=s=>{
    const who=name(s.person), where=s.place&&(villageText(ctx.layout.place(s.place)?.name)||s.place);
    const group=groups.find(g=>g.id===s.group)?.name||s.name||'the group';
    const title=a.joint?.find(s.project)?.title||'the project';
    return ({read:s.edition?'Read “'+s.topic+'” at the library':'Look up '+s.topic+' at the library',
      street:s.label&&'At home · '+s.label,
      supply:s.label,offerShare:'Offer '+(s.portion==='half'?'half my stake':'my stake')+' in '+title+' to '+who+(s.amount?' for '+money(s.amount):' as a gift'),
      counter:'Counter at '+money(s.amount)+' for '+title,acceptShare:'Agree the transfer at '+title,
      declineShare:'Decline the transfer at '+title,expand:'Sponsor expansion at '+title,
      vote:(s.yes?'Support':'Oppose')+' expansion at '+title,enrol:'Enrol on the university enterprise course',
      launch:'Seek partners for '+s.title+'  ·  '+money(s.amount),
      back:'Invest '+money(s.amount)+' in '+title,withdraw:'Withdraw from '+title,
      restore:'Take a paid shift on '+title,operate:s.label?s.label+' · '+title:'Use the equipment at '+title,travel:'Travel to '+where,buy:'Buy '+s.item+' at '+where,give:'Give '+s.item+' to '+who,
      sell:'Offer '+s.item+' to '+who+' for '+money(s.amount),practise:'Spend 20 minutes on '+s.subject,
      text:'Text '+who,talk:'Speak to '+who,compare:'Ask '+who+' what they noticed',hire:'Offer '+who+' work',apply:'Apply for work at '+where,
      book:'Request the Hall for '+s.title,found:'Start '+group,invite:'Invite '+who+' to '+group,join:'Join '+group,
      decline:'Decline an invitation to '+group,contribute:'Give '+money(s.amount)+' to '+group,
      leave:'Leave '+group,convene:'Arrange a meeting of '+group})[s.kind]||s.kind;
  };
  const involved=a.joint?.rows.filter(j=>j.stage!=='closed'&&(j.shares.some(s=>s.id===n.id)||j.jobs.some(s=>s.id===n.id)||
    j.ties?.some(t=>t.id===n.id)||j.offer?.buyer===n.id||j.event?.guests.includes(n.id)||j.events?.some(e=>e.arrived?.includes(n.id)||e.person===n.id)));
  for(const j of involved||[]){
    jump('Shared project  ·  '+j.title,projectPage(j));
    const tie=j.ties?.find(t=>t.id===n.id);
    if(tie)note(tie.why+'  ·  Skill '+tie.skill+'/3  ·  Attachment '+tie.attachment+'/10');
    if(j.offer?.reply===n.id)note('Waiting for a reply by day '+j.offer.until);
  }
  const course=a.joint?.courses?.find(c=>c.id===n.id);
  if(course)note('University  ·  Enterprise  ·  '+(course.finished?'Completed on day '+course.finished:course.lessons+'/3 study days'));
  if(p){
    const head=add('div','','ob-path-now');
    add('div',origin(p)+'  ·  Day '+p.day+'  ·  '+summary(p),'ob-path-title',head);
    add('div',p.goal,'ob-quote',head);
    add('p',p.motive,'',head);
    if(p.reason)note('Decision source  ·  '+p.reason,head);
    const meter=add('div','','ob-path-meter',head);
    add('i','','',meter).style.width=(100*p.index/p.steps.length)+'%';
    if(r.feeling)note('Review on day '+r.feeling.day+'  ·  Happiness '+r.feeling.happy+'%  ·  Health '+r.feeling.health+'%');
    title('Steps  ·  '+p.index+' of '+p.steps.length);
    p.steps.forEach((s,i)=>{
      const row=add('div','','ob-plan-step');
      const flag=i<p.index?'✓':i===p.index?p.status==='failed'?'×':'→':i+1;
      add('span',flag,'ob-path-values',row);
      const label=add('div',stepLabel(s),'',row);
      if(s.text)note('“'+s.text+'”',label);
    });
    if(p.wait||p.block)add('p',p.wait||p.block,'ob-plan-outcome');
    add('p','Possible difficulty  ·  '+p.obstacle);
    if(p.helper&&person(p.helper)&&!person(p.helper).despawned)jump('Could ask '+name(p.helper),'plans',p.helper);
    add('p','Tomorrow  ·  '+p.tomorrow);
    evidence(p);
    if(r.project){
      const j=r.project;
      title('Longer ambition');
      note(origin(j)+'  ·  Since day '+j.day+'  ·  '+j.completed+' plans completed  ·  '+j.setbacks+' setbacks');
      add('p',j.aim,'ob-quote');
      for(const m of j.history)note('Day '+m.day+'  ·  '+origin(m)+'  ·  '+m.text);
    }
  }else if(n.role!=='story')note('Waiting for a first review. Residents take turns between 06:00 and 23:00, wherever you are.');
  const work=ctx.town?.rural?.s.workers[n.id];
  if(work)jump(ctx.town.rural.name(work.site)+' · '+work.shifts+' West Lane shifts · '+money(work.earned)+' earned','rural/'+work.site);
  if(a.joint)jump('Shared projects  ·  '+openCount(a.joint),'projects');
  jump('Village groups  ·  '+groups.length,'groups');
  if(r?.prior){
    const prev=r.prior;
    title('Previous intention');
    note(origin(prev)+'  ·  Day '+prev.day+'  ·  '+(prev.status==='active'?'Reconsidered':summary(prev)));
    add('p',prev.goal);
    if(prev.block)note(prev.block);
    evidence(prev);
  }
  if(r?.log.length){
    title('Decisions and consequences');
    for(const e of r.log){
      const item=add('div','','ob-line');
      add('time','Day '+e.day+'  ·  '+clock(e.t/3600)+'  ·  '+origin(e)+
        (e.type==='review'?' review':' plan · '+({effect:'from another villager',joint:'shared project',group:'group',done:'completed',failed:'blocked',step:'step'})[e.type]),'',item);
      add('p',e.text,'',item);
      if(e.goal&&e.link!==p?.link)note(e.goal,item);
      if(e.person&&person(e.person)&&!person(e.person).despawned)jump(name(e.person),'plans',e.person,item);
    }
  }
  title(villageText('Across Merrowby'));
  const c=a.counters;
  note('Reviews in this save  ·  '+c.model+' model  ·  '+c.local+' local');
  note('The source identifies who chose a plan. The simulation checks every step.');
  const seen=new Set([n.id]);
  const show=id=>{
    if(seen.has(id)||!person(id)||person(id).despawned)return;
    const plan=a.of(id)?.plan;
    if(!plan)return;
    seen.add(id);
    jump(name(id)+'  ·  '+origin(plan)+'  ·  '+plan.goal,'plans',id);
  };
  for(const [id,row] of a.people)if(row.plan?.source==='model'&&seen.size<4)show(id);
  for(const e of a.recent)if(seen.size<8)show(e.id);
}
