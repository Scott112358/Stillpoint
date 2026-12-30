import { workforcePlans, workforceReview } from './workforce.js';
import { money } from './util.js';


const critical=new Set(['hospital','fire','firestation','police','school','bus','depot','busdepot']);
const due=(s,key,day)=>(s.cooldown[key]||0)<=day;
const treasuryRisk=r=>r.publicDebt>0||r.cash<r.publicBudget*5;
const squeezed=r=>r.arrears>=Math.max(2,Math.ceil(r.households*.12));
const shortOfFood=r=>r.absentFood>=Math.max(3,Math.ceil(r.households*.2));

export function briefing(r,history){
  const out=[];
  const previous=history.filter(x=>x.flowDay!=null&&x.flowDay<r.flowDay).slice(-7);
  const mean=previous.reduce((sum,x)=>sum+x.flow,0)/previous.length;
  const slow=r.flowDay!=null&&previous.length>=3&&mean>0&&r.flow<mean*.7;
  if(r.drift)out.push('Cash does not reconcile. New measures are suspended.');
  if(treasuryRisk(r))out.push('Council funds are short of five typical payroll days or public wages are overdue.');
  if(r.owed>0)out.push(money(r.owed)+' in wages still owed.');
  if(slow)out.push('Payments fell over 30% below the recent daily average.');
  if(r.vacant)out.push(r.vacant+' unfilled posts on the staffing plan.');
  if(r.index>=105)out.push('Essentials cost '+Math.round(r.index-100)+'% more than the base basket.');
  if(r.struggling)out.push(r.struggling+' high-street businesses under pressure.');
  if(squeezed(r))out.push(r.arrears+' households behind on bills.');
  if(shortOfFood(r))out.push(r.absentFood+' homes have no food in the pantry.');
  return {alerts:out,slow};
}

// Alternatives are drawn only from measured problems and existing, funded
// powers. A member can put another eligible response first or decline to act.
export function proposals(T,s,sample,requestedJob){
  const {now:r,vacancies,adverts,slow}=sample,day=r.day;
  const list=[],urgent=treasuryRisk(r),healthy=r.cash>Math.max(250,10*r.publicBudget)&&!r.publicDebt;
  const add=m=>{
    if(!due(s,m.key,day))return;
    if(m.rule){
      const [key]=m.rule.split(':');
      if(T.policy.get(key)!=='normal'||T.council.state.review?.pid.split(':')[0]===key)return;
      if(T.election.mayorRec?.reversed?.includes(m.rule))return;
      // Leave room for the newly elected mayor to enact a mandate.
      const mayor=T.election.mayorRec;
      if(mayor?.platform?.some(pid=>pid.startsWith(key+':')&&!mayor.applied?.includes(pid)))return;
    }
    list.push(m);
  };
  if(r.drift)return list;
  if(urgent){
    if(r.publicWorkers)add({key:'publicPay',rule:'publicPay:cut',priority:r.publicDebt?10:8,
      title:'Limit council pay for a week',reason:'The council holds '+money(r.cash)+' against about '+money(r.publicBudget)+' of daily payroll.',
      detail:'Reduce new council pay by 5% of base for seven days. Protect rates up to £12.50 and all money already owed. Staff have less to spend.'});
    add({key:'tax',rule:'tax:levy',priority:7,title:'Collect a rental levy',
      reason:'The council needs income to cover services.',
      detail:'For seven days collect 20p per pound of rent paid to local landlords. Tenants pay no extra. Receipts depend on occupied homes.'});
    if(!r.struggling)add({key:'rates',rule:'rates:raise',priority:6,title:'Raise business rates temporarily',
      reason:'Public funds are low and no monitored shop is under pressure.',
      detail:'For seven days collect 40% more business rates. Shopkeepers will have less for wages and stock.'});
  }
  // Fully funded private work can continue without drawing on the council.
  const development=T.council.office?.planning?.plan(sample);
  if(development&&(!urgent||development.fee===0))add(development);
  const petition=!urgent&&T.council.affordable?.plan();
  if(petition)add(petition);
  if(!urgent&&vacancies.length)
    for(const m of workforcePlans(T,s,sample,requestedJob))add(m);
  const noCampaign=v=>!adverts.some(a=>a.job===v.job&&a.active);
  const recruitment=vacancies.filter(v=>noCampaign(v)&&due(s,'hire/'+v.job,day))
    .sort((a,b)=>Number(!!b.eligible)-Number(!!a.eligible)||Number(critical.has(b.place))-Number(critical.has(a.place))||
      a.filled/a.needed-b.filled/b.needed||b.missing-a.missing);
  const post=requestedJob?recruitment.find(v=>v.job===requestedJob):recruitment.find(v=>v.eligible);
  const room=adverts.filter(a=>a.active).length<2;
  if(room){
    const watch=recruitment.filter(v=>!v.eligible&&v.relief)
      .sort((a,b)=>Number(!due(s,'cover/'+a.job,day))-Number(!due(s,'cover/'+b.job,day))||
        (s.cooldown['cover/'+a.job]||0)-(s.cooldown['cover/'+b.job]||0))
      .find(v=>!requestedJob||v.job===requestedJob);
    if(watch){
      add({key:'cover/'+watch.job,job:watch.job,cover:true,priority:6,
        title:'Seek relief cover for '+watch.label,reason:watch.filled+' of '+watch.needed+' posts filled. No eligible jobseekers today.',
        detail:'Invite qualified staff for six days. One voluntary shift of two to four hours each, only when short. The employer pays the usual rate for time worked.'});
    }
  }
  if(post&&room){
    const label=post.label;
    add({key:'hire/'+post.job,job:post.job,rate:post.rate,priority:7,
      title:'Advertise for '+label,reason:post.filled+' of '+post.needed+' posts filled. '+post.eligible+' possible applicants today.',
      detail:'Six days on the free community noticeboard. '+post.shift+' at '+money(post.rate)+' per hour. '+
        (post.training?'Offer supervised training.':'Require previous experience.')+' Candidates may decline.'});
  }
  if(!urgent&&(slow||r.struggling>=2||r.owed>0))add({key:'rates',rule:'rates:cut',priority:r.owed?8:5,
    title:'Give the high street rates relief',reason:slow?'Payments fell sharply against the recent average.':
      r.struggling+' firms under pressure. '+money(r.owed)+' in outstanding wage claims.',
    detail:'Cut business rates by 40% for seven days. Shops keep more of their takings and the council takes less.'});
  if(healthy&&(r.index>=105||squeezed(r))&&r.publicWorkers)add({key:'publicPay',rule:'publicPay:raise',priority:5,
    title:'Supplement council wages',reason:'Essentials index '+r.index+' and '+r.arrears+' homes behind on bills.',
    detail:'Add 5% of base pay for seven days to council shifts. Budget about '+money(Math.round(r.publicBudget*.35))+' extra at the present staffing level.'});
  if(squeezed(r))add({key:'rent',rule:'rent:cap',priority:6,title:'Cap rents for seven days',
    reason:r.arrears+' households have unpaid bills.',detail:'Tenant rent falls to 90% of the base bill for a week. Landlords may receive less.'});
  if((shortOfFood(r)||squeezed(r))&&!T.projects.cur&&healthy&&T.policy.get('festival')!=='cut')
    add({key:'food',priority:7,title:'Back the Tidemark Food Bank Drive',
      reason:r.absentFood+' empty pantries and '+r.arrears+' households behind on bills.',
      detail:'Open a voluntary community appeal and move £45 from the council to the Community Fund. The project still needs local help.'});
  return list.sort((a,b)=>b.priority-a.priority);
}

export function enact(T,s,m,sample){
  const {U,policy:P}=T,day=U.day();
  // Never execute a stale promise. A missing job can have been filled,
  // a competing policy enacted or a new appeal started during the ballot.
  const valid=proposals(T,s,sample,m.job).find(v=>v.key===m.key&&v.rule===m.rule);
  if(!valid||m.rate!=null&&valid.rate<m.rate)return false;
  if(m.route){
    if(m.fee!==valid.fee)return false;
    if(m.route==='affordable')return T.council.affordable.enact(m);
    if(m.route==='housing')return T.council.office.planning.enact(m);
    if(m.route==='study')return U.ctx.econ.education.sponsor(m.job);
    if(m.route==='arrival')return U.ctx.generations.immigration.invite(m.job);
    return false;
  }
  if(m.rule){
    const [key,value]=m.rule.split(':');
    if(!P.set(key,value,'council','economic vote '+m.id))return false;
    const h=P.hist.at(-1);
    s.orders.push({id:m.id,key,value,enacted:h.t,why:h.why,until:day+6,title:m.title,detail:m.detail});
    T.reactPolicy?.(key,value,false,'The elected council');
  }else if(m.job){
    if(!U.ctx.econ.recruitment.advertise(m.job,day+5,!!m.cover))return false;
  }else if(m.key==='food'){
    if(U.balance('council')<45||T.projects.cur)return false;
    const drive=T.projects.start('foodbank');
    if(!drive)return false;
    m.project=drive.id;
    m.grant=T.projects.give(T.projects.cur,'council',45,'council food appeal');
    if(m.grant!==45)return false;
  }else return false;
  return true;
}

export function reviewOutcome(T,m,sample){
  const b=m.before,r=sample.now;
  const delta=(label,old,value,direction=1)=>({
    outcome:value===old?label+' stayed at '+value+'.':label+' moved from '+old+' to '+value+'.',score:Math.sign(value-old)*direction});
  if(m.route==='housing')return T.council.office.planning.review(m);
  if(m.route==='affordable')return T.council.affordable.review(m);
  if(m.route)return workforceReview(m,sample);
  if(m.job){
    const ad=sample.adverts.find(a=>a.job===m.job&&a.day===m.day);
    if(!ad)return {outcome:'No campaign report available.',score:0};
    if(m.cover){
      const outcome=ad.volunteers?ad.volunteers+' volunteered. '+ad.hours+' hours of relief worked.':
        ad.declined?ad.declined+' declined. No relief shifts worked.':'No eligible staff had a free slot when cover was needed.';
      return {outcome,score:ad.hours?1:0};
    }
    return {outcome:ad.applicants+' applied and '+ad.hires+' joined after the notice.',score:ad.hires?1:0};
  }
  if(m.key==='food'){
    const run=T.projects.hist.find(h=>h.id===m.project);
    if(run)return {outcome:money(run.raised)+' raised. '+run.present+' attended the drive.',score:run.present>0?1:0};
    if(T.projects.cur?.id===m.project)return;
    return {outcome:'The drive ended without a return.',score:0};
  }
  if(m.rule==='rates:cut')return delta('Firms under pressure',b.struggling,r.struggling,-1);
  if(m.key==='rent')return delta('Homes in arrears',b.arrears,r.arrears,-1);
  if(m.key==='publicPay'){
    const v=m.rule==='publicPay:raise'?delta('Homes in arrears',b.arrears,r.arrears,-1):
      delta('Overdue council wages',b.publicDebt,r.publicDebt,-1);
    if(m.rule==='publicPay:cut'){
      v.outcome='Overdue council wages were '+money(b.publicDebt)+' at the vote and '+money(r.publicDebt)+' at review.';
    }
    const change=(m.payPence||0)/100;
    v.outcome='From day '+m.day+' · '+(change?'Council staff received '+money(Math.abs(change))+(change>0?' more':' less')+
      ' in gross pay on these shifts. ':'No measured change to pay on completed shifts. ')+v.outcome;
    return v;
  }
  const v=delta('Council balance',b.cash,r.cash);
  v.outcome='Council funds were '+money(b.cash)+' at the vote and '+money(r.cash)+' at review.';
  return v;
}
