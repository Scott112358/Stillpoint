import { landPage,markWood } from './land-register.js';
import { areaPage } from './districts.js';
import { propertyPage } from './housing.js';
import { esc } from './phone-kit.js';

const pounds = new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
const money = x => pounds.format(x).replace(/\.00$/,'');
const line = (label,value) => `<div class="ec-line"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
const note = text => text ? `<div class="ec-note">${esc(text)}</div>` : '';
const count = (n,label) => n+' '+label+(n===1?'':'s');

function metric(title,key,series,format=String) {
  const values=series.map(x=>x[key]);
  const low=Math.min(...values), high=Math.max(...values);
  const first=values[0], last=values.at(-1);
  const delta=Math.round((last-first)*100)/100;
  const path=values.map((x,i)=>`${i*100/(values.length-1||1)},${high===low?10:18-16*(x-low)/(high-low)}`).join(' ');
  const trend=values.length>1 ? `<div class="ec-trend">
    <svg aria-hidden="true" viewBox="0 0 100 20" preserveAspectRatio="none"><polyline points="${path}"/></svg>
    <span>${delta===0?'Steady':(delta>0?'+':'−')+esc(format(Math.abs(delta)))}</span></div>` : '';
  return `<div class="ec-stat">${esc(title)}<strong>${esc(format(last))}</strong>${trend}</div>`;
}

function indicators({now:n,history}) {
  const series=[...history.filter(d=>d.day<n.day).slice(-6),n];
  return `<div class="ec-stats">${metric('Council funds','cash',series,money)}
    ${metric('Wages owed','owed',series,money)}
    ${metric('Vacancies','vacant',series)}
    ${metric('Homes in arrears','arrears',series)}</div>`+
    note(series.length>1?'Change since day '+series[0].day+' · daily readings and now':'Trends start after the first daily reading.')+
    (n.flowDay==null?note('No completed day of turnover or gross wages yet.'):'');
}

function accounts(n) {
  const pay=n.publicPay;
  return line('Working',n.workers)+line('Jobless',n.jobless)+line('Firms at risk',n.struggling)+
    line('Households in arrears',n.arrears+' of '+n.households)+
    line('Essentials index · base 100',n.index)+line('Public pay adjustment',(pay>0?'+':'')+pay+'%')+
    (n.flowDay==null?'':
      note('Day '+n.flowDay+' · completed payments')+line('Turnover',money(n.flow))+line('Gross wages paid',money(n.wages)))+
    note('Cash in the world')+line('Town including council',money(n.town))+line('Outside reserve',money(n.reserve))+
    line('Fixed total',money(n.total))+line('Difference',money(n.drift));
}

function roll(votes) {
  const labels={yes:'Yes',no:'No',pending:'Pending',abstain:'No response'};
  return votes.map(v=>{
    const source=v.id==='player'?'player':v.source;
    const origin=['yes','no'].includes(v.vote)&&source?' · '+source:'';
    return line(v.name+(v.id==='player'?' (you)':''),(labels[v.vote]||'Pending')+origin);
  }).join('');
}

function motion(m) {
  if(!m)return '';
  return `<div class="ec-proposal"><div class="ec-kicker">Open vote · Day ${esc(m.day)}</div>
    <b>${esc(m.title)}</b>${note(m.reason)}${note(m.detail)}
    ${m.sponsor?note('Proposed by '+m.sponsor+' · '+m.source):''}
    ${note('Closes '+m.closes+' · Two votes in favour needed.')}
    ${roll(m.votes)}
    ${m.canVote?`<div class="ec-actions"><button data-ballot="yes" data-motion="${esc(m.id)}">Vote yes</button>
    <button data-ballot="no" data-motion="${esc(m.id)}">Vote no</button></div>`:''}</div>`;
}

function decisions(records) {
  const sorted=[...records].sort((a,b)=>b.day-a.day||b.id-a.id);
  return sorted.map(r=>`<details data-record="${esc(r.id)}"><summary>Day ${esc(r.day)} · ${esc(r.result)}<br>
    <b>${esc(r.title)}</b>${r.outcome?note((r.reviewed?'Review day '+r.reviewed+' · ':'')+r.outcome):''}</summary>
    ${note((r.opened?'Day '+r.opened+' proposal · ':'')+r.reason)}${note(r.detail)}
    ${r.sponsor?note('Proposed by '+r.sponsor+' · '+r.source):''}
    ${roll(r.votes)}</details>`).join('') || note('No votes have closed yet.');
}

function jobs({vacancies,adverts}) {
  return vacancies.map(v=>line(v.label+' · '+v.place,v.missing+' open')+note(v.filled+' of '+v.needed+' posts filled')+
    (v.eligible==null?'':note(count(v.eligible,'potential applicant')+' available today'))).join('')+
    adverts.map(a=>line(a.label+(a.cover?' relief':' advert'),'Through day '+a.until)+
      note(a.cover?count(a.volunteers,'volunteer')+' · '+a.hours+' hours worked':count(a.applicants,'applicant')+' · '+count(a.hires,'hire'))).join('')||
    note('No open posts or active adverts.');
}

const origin=src=>src==='ai'?'model':src==='local'?'local':'';
function skills(w){
  if(!w)return note('No apprenticeship records yet.');
  const {courses,notices,capacity:c}=w;
  const recent=rows=>[...rows.filter(x=>x.active),...rows.filter(x=>!x.active).slice(0,5)];
  const training=recent(courses).map(p=>{
    const total=p.lessons+p.placements;
    const decision=(by,source,reason)=>source&&by+' · '+origin(source)+(reason?' ('+reason+')':'');
    const label={seeking:'Enrolling',studying:'Studying',qualified:'Qualified',hired:'Hired',expired:'Ended'}[p.status]||p.status;
    return '<div class="ec-course">'+line(p.label,label)+
      note((p.student||(p.active?'Seeking a learner':'No learner enrolled'))+(p.mentor?' · Mentor '+p.mentor:''))+
      '<progress aria-label="Attended sessions" max="'+esc(p.duration)+'" value="'+esc(total)+'"></progress>'+
      note(total+' of '+p.duration+' sessions · '+p.lessons+' at the library · '+p.placements+' on placement')+
      (p.reading?note('Prior reading · '+p.reading):'')+
      (p.next?note(p.next):'')+
      note(p.sponsored?money(p.paid)+' of '+money(p.fee)+' bursary paid':'Independent study')+
      note([decision('Mentor',p.mentorSource,p.mentorReason),decision('Learner',p.source,p.reason),
        decision('Job offer',p.hireSource,p.hireReason)].filter(Boolean).join(' / '))+
      (p.declined?note(p.declined+' declined training.'):'')+'</div>';
  }).join('');
  const arrivals=recent(notices).map(a=>'<div class="ec-course">'+line(a.label,a.status)+
    note('Day '+a.day+' · '+money(a.fee)+' advert · '+a.applicants+' applied · '+a.declined+' declined')+
    note(a.name&&a.name+(a.source?' · '+origin(a.source):'')+(a.reason?' · '+a.reason:''))+'</div>').join('');
  return (c?line('Residents and reserved places',c.occupied+' / '+c.max)+
    note(c.reserved+' places reserved for children · '+c.homes+' empty homes · '+c.shares+' potential flatshares')+
    note(!c.available?'At capacity. No new arrivals until a place opens.':
      !c.homes&&!c.shares?'Waiting for suitable housing.':'The council can invite qualified applicants if a post needs filling.'):'')+
    '<div class="ec-kicker">Apprenticeships</div>'+(training||note('No courses yet. Learners can study independently or apply for council funding.'))+
    '<div class="ec-kicker">Regional recruitment</div>'+(arrivals||note('No regional adverts yet.'));
}

function members(board) {
  return note(board.term?'Elected on day '+board.since+' · '+board.members.length+' of 3 seats filled':'Awaiting the first election.')+
    board.members.map(m=>line((m.role==='mayor'?'Mayor':'Councillor')+' · '+m.name+(m.id==='player'?' (you)':''),
      count(m.votes,'vote'))).join('');
}

export function oversightSections(data,observer=false) {
  const {now,alerts,active,board,records}=data;
  const minutes=Math.floor(data.hour*60);
  const clock=[Math.floor(minutes/60)%24,minutes%60].map(x=>String(x).padStart(2,'0')).join(':');
  return {
    stamp:'Day '+esc(data.day)+' · '+clock,
    brief:note(data.status)+(now.drift?`<div class="ec-warning">Cash discrepancy · ${esc(money(now.drift))}</div>`:'')+
      alerts.map(a=>`<div class="ec-warning">${esc(a)}</div>`).join(''),
    ballot:motion(data.motion),
    stats:indicators(data),
    orders:active.map(a=>line(a.title,'Through day '+a.until)+note(a.detail)).join('')||note('No temporary measures in force.'),
    accounts:accounts(now),
    jobs:jobs(data),
    areas:areaPage(data.areas,{line,note,money},observer,records),
    woods:landPage(data.land,{line,note,money}),
    homes:propertyPage(data.housing,{line,note,money},observer),
    skills:skills(data.workforce),
    members:members(board),
    decisions:decisions(records),
  };
}

// Both hosts already have live refresh loops. Keep their scroll position and
// native disclosures stable while the clock, balances and vote change.
export function mountOversight(host,ctx,phone=false) {
  const root=document.createElement('div');
  root.className='sp-oversight';
  root.innerHTML=`<div class="ec-top"><button ${phone?'data-a="council"':'data-page="village"'}>‹ ${phone?'Town Council':'Village'}</button>
    <time data-part="stamp"></time></div>
    <div class="ec-title" role="heading" aria-level="2">Economic oversight</div>
    <div data-part="brief"></div>
    <div data-part="ballot" aria-live="polite"></div><div role="status"></div>
    <div data-part="stats"></div>
    <div class="ec-kicker">In force</div><div data-part="orders"></div>
    <details><summary>Work, prices and accounts</summary><div data-part="accounts"></div></details>
    <details data-areas><summary>Neighbourhoods and rents</summary><div data-part="areas"></div></details>
    <details data-homes><summary>Housing, planning and pensions</summary><div data-part="homes"></div></details>
    <details data-woods><summary>Woodland and land register</summary><div data-part="woods"></div></details>
    <details data-skills><summary>Education and immigration</summary>
      <div class="ec-growth" hidden>
        <button data-growth="open">Allow growth to 150 residents</button>
        <div hidden><p>This permanently raises the limit for this village. Arrivals still need homes. The money supply stays fixed.</p>
          <div class="ec-actions"><button data-growth="confirm">Raise limit</button><button data-growth="cancel">Cancel</button></div>
        </div>
      </div>
      <div data-part="skills"></div>
    </details>
    <details><summary>Vacancies and adverts</summary><div data-part="jobs"></div></details>
    <details><summary>Council members</summary><div data-part="members"></div></details>
    <div class="ec-kicker">Decisions and outcomes</div><div data-part="decisions"></div>`;
  host.replaceChildren(root);
  const parts=Array.from(root.querySelectorAll('[data-part]'));
  const status=root.querySelector('[role="status"]');
  const growth=root.querySelector('.ec-growth');
  const previous={};
  function refresh(){
    const data=ctx.town.council.oversight();
    growth.hidden=!data.workforce?.capacity?.canExpand;
    if(previous.vote!==data.motion?.id)status.textContent='';
    previous.vote=data.motion?.id;
    data.land=ctx.town.land;
    data.areas=ctx.town.districts?.view();
    if(data.housing){
      data.housing.areas=data.areas;
      if(!phone)data.housing.names=Object.fromEntries((ctx.npcs?.list||[]).map(n=>[n.id,n.name]));
      if(!phone) data.housing.occupants=Array.from(ctx.rooms?.residents||[],([n,v])=>
        v.unit?.loft?{id:n.id,name:n.name,home:v.unit.id,label:v.private?'at home':v.label}:null).filter(Boolean);
    }
    const content=oversightSections(data,!phone);
    for(const part of parts){
      const key=part.dataset.part;
      if(content[key]===previous[key])continue;
      const open=Array.from(part.querySelectorAll('details[open]'),d=>d.dataset.record);
      const focused=part.contains(document.activeElement)?document.activeElement:null;
      part.innerHTML=previous[key]=content[key];
      for(const d of part.querySelectorAll('details'))d.open=open.includes(d.dataset.record);
      if(focused){
        const action=['wood','property','loft','signArea','who','streets'].find(k=>focused.dataset[k]);
        if(action){
          Array.from(part.querySelectorAll('button')).find(b=>b.dataset[action]===focused.dataset[action])?.focus({preventScroll:true});
          continue;
        }
        const target=focused.dataset.ballot?'[data-ballot="'+focused.dataset.ballot+'"]':'[data-record="'+focused.parentElement.dataset.record+'"] summary';
        part.querySelector(target)?.focus({preventScroll:true});
      }
    }
  }
  root.addEventListener('click',event=>{
    const wood=event.target.closest('[data-wood]')?.dataset.wood;
    if(wood){
      status.textContent=markWood(ctx,wood)?'The woodland gate is marked on your map.':'Map unavailable.';
      return;
    }
    const area=event.target.closest('[data-sign-area]')?.dataset.signArea;
    if(area && phone){
      const ok=ctx.town.council.affordable.sign(area);
      refresh();
      status.textContent=ok?'Your name is on the rent petition.':'That petition is no longer open for signatures.';
      return;
    }
    const action=event.target.closest('[data-growth]')?.dataset.growth;
    if(action){
      const opening=action==='open';
      growth.firstElementChild.hidden=opening;
      growth.lastElementChild.hidden=!opening;
      if(action==='confirm'){
        const ok=ctx.town.council.expand();
        refresh();
        status.textContent=ok?'The population limit is now 150.':'The village limit is unchanged.';
      }else growth.querySelector(opening?'[data-growth=cancel]':'[data-growth=open]').focus();
      return;
    }
    const button=event.target.closest('[data-ballot]');
    if(!button)return;
    const ok=ctx.town.council.vote(+button.dataset.motion,button.dataset.ballot);
    refresh();
    status.textContent=ok?'You voted '+button.dataset.ballot+'.':'Vote unavailable. Check the latest decision.';
  });
  refresh();
  return refresh;
}
