import { reliefSlot, invite, recordCover } from './relief.js';
import { researchJob } from '../town/research-goals.js';
import { hashString } from '../core/rng.js';
import { SERVICES, ROLE_OF } from '../lives/data.js';
import { JOBS, worksToday } from '../npc/jobs.js';
import { MUST } from '../npc/population.js';
import { OWNERS, WAGES, fmtH } from './catalog.js';
import { decide } from './decisions.js';
import { expiredAdvert } from './training-retries.js';
import { courses } from './livelihoods.js';
import { available } from './trades.js';
import { lostTime, rememberChoice } from './loyalty.js';

// Permanent vacancies, not absences. Keep the census minima, allowing for
// four shifts a week on continuous rotas. Sample hours when watches don't overlap.
const targets=new Map();
for(const k of MUST())if(!OWNERS[k]&&WAGES[k]?.[0]>0)targets.set(k,(targets.get(k)||0)+1);
for(const [k,h] of Object.entries({nurse:17,nurseNight:23,firefighter:12,firefighterNight:21,
  police:10,policeLate:18,policeNight:23,busdriver:9,busdriverLate:19,smlate:20})){
  const [place,role]=ROLE_OF[k];
  const required=SERVICES[place].roles(h,0).find(([r])=>r===role)[1];
  const shifts=Array.from({length:7},(_,wd)=>worksToday(JOBS[k],wd)).filter(Boolean).length;
  targets.set(k,Math.max(targets.get(k),Math.ceil(required*7/shifts)));
}
const trainable=new Set([...courses,'fashassist','bakeshop','smlate','gymdesk','barstaff','cleaner']);
const live=n=>n.role==='townsfolk'&&!n.despawned&&!n.departed&&!n.life?.dead;
const description=job=>({job,label:JOBS[job].label,place:ROLE_OF[job]?.[0]||JOBS[job].place,
  shift:JOBS[job].shift.map(fmtH).join(' to '),training:trainable.has(job)});
const maxAds=12, maxContacts=18;

export class Recruitment {
  constructor(E){
    this.E=E;this.load();
    E.ctx.bus?.on('lives:shiftEnd',e=>recordCover(this,e));
  }
  get day(){return this.E.clock.day;}
  target(job){return targets.get(job)||0;}
  experienced(n,job){return this.seekers[n.id]?.job===job||!!this.E.education?.qualified(n.id,job);}
  get seekers(){return this.E.trade.work.state.seekers;}
  api(){return {vacancies:()=>this.vacancies(),advertise:(job,until,cover)=>this.advertise(job,until,cover),view:()=>this.view()};}
  save(){return structuredClone(this.ads);}
  load(data){
    this.pending=new Set();
    this.ads=Array.isArray(data)?structuredClone(data.slice(0,maxAds)).filter(a=>targets.has(a?.job)&&
      Number.isInteger(a.until)&&Array.isArray(a.seen)&&a.seen.length<=maxContacts):[];
  }
  people(){return this.E.npcList().filter(n=>live(n)&&this.E.npc(n.id)===n);}
  vacancy(job,people){
    const E=this.E,needed=targets.get(job);
    if(!needed)return;
    const filled=people.filter(n=>n.jobKey===job).length;
    if(filled>=needed)return;
    const d=description(job),rate=E.payroll.rate(job),payer=WAGES[job][1],[start,end]=JOBS[job].shift;
    // Match the three-shift affordability check in town/agency-commerce.
    if(!(rate>0)||!E.trade.hiring(d.place)||E.trade.debt(payer)||E.ledger.balance(payer)<3*rate*(end-start)||
       E.ctx.town?.society?.isClosed(d.place))return;
    return {...d,filled,needed,missing:needed-filled,rate,relief:filled>0&&reliefSlot(job)!=null};
  }
  vacancies(){
    const people=this.people(),seekers=people.filter(n=>n.jobKey==='jobless');
    return Array.from(targets.keys(),job=>this.vacancy(job,people)).filter(Boolean)
      .map(v=>({...v,eligible:seekers.filter(n=>this.eligible(n,v.job)).length}));
  }
  view(){
    const people=this.people();
    return this.ads.map(({seen,shifts,...a})=>({...a,...description(a.job),
      cover:!!shifts,volunteers:shifts?.length||0,hours:+(shifts||[]).reduce((v,b)=>v+b.worked,0).toFixed(2),
      active:!a.closed&&this.day<=a.until&&this.vacancy(a.job,people)?.rate>=a.rate}));
  }
  advertised(job){return this.ads.some(a=>!a.closed&&a.job===job&&a.until>=this.day);}
  advertise(job,until,cover=false){
    const day=this.day,v=this.vacancy(job,this.people());
    if(!v||cover&&!v.relief||this.E.simulating||!Number.isInteger(until)||until<=day||until>day+7||
       this.advertised(job))return false;
    if(this.ads.length>=maxAds){
      const i=this.ads.findLastIndex(a=>a.closed||a.until<day);
      if(i<0)return false;
      this.ads.splice(i,1);
    }
    this.ads.unshift({job,day,until,rate:v.rate,seen:[],applicants:0,declined:0,hires:0,...(cover?{shifts:[]}:null)});
    this.E.trade.report(v.place,'vacancy',cover?'Council appeal for voluntary relief cover by existing staff. '+v.label+'.':'Council noticeboard vacancy for '+v.label+'. '+v.shift+
      ', £'+v.rate.toFixed(2)+' an hour. '+(v.training?'Training offered. ':'Experience required. ')+'Apply by day '+until+'.');
    return true;
  }
  eligible(n,job,ad){
    const E=this.E,j=JOBS[job],a=this.seekers[n.id],t=n.life?.today;
    if(!live(n)||E.education?.studying(n.id)||n.jobKey!=='jobless'||!available(E,n)||!(n.life?.health>.6)||n.age>=66||
       n.age<j.ages[0]||n.age>j.ages[1]||(j.sex&&n.sex!==j.sex)||n.life.shift||n.life.holiday?.away||
       t?.off||t?.holiday||t?.dayTrip||n.caringFor||n.onBus||n.override||n.life.pensioner||
       E.ctx.econ?.ownedBy?.(n.id)||E.ventures?.firms().some(f=>f.owner===n.id||f.staff.includes(n.id)))return false;
    // Someone still considering their options may choose a different subject.
    // Never overwrite an ongoing course, booking or accepted advert.
    if(!ad&&a?.course===job)return false;
    if(a?.course&&(a.adDay!=null||a.lessons>0||a.booked===this.day)&&
       (!ad||a.adDay!==ad.day||a.course!==job))return false;
    if(!trainable.has(job)&&!this.experienced(n,job))return false;
    if(t?.pickup?.some(p=>p.s<j.shift[1]&&p.s+.6>j.shift[0]))return false;
    return !n.plan?.some(b=>b.s<j.shift[1]&&b.e>j.shift[0]&&
      (['patient','work','school','away','visit'].includes(b.kind)||['childcare','caring','collect'].includes(b.act)));
  }
  // Check again after a reply and after the second attended lesson. A job
  // filled elsewhere closes the advert, even if the closing date is later.
  current(ad){
    if(!ad||ad.closed||this.day>ad.until||!this.ads.includes(ad))return false;
    const v=this.vacancy(ad.job,this.people());
    if(v&&v.rate>=ad.rate)return true;
    ad.closed=true;
    return false;
  }
  // Stagger a new rota against colleagues. Only the new starter's days
  // change. Existing staff keep their shifts and their family arrangements.
  rota(job){
    const j=JOBS[job],staff=this.people().filter(n=>n.jobKey===job);
    const days=Array.from({length:7},(_,wd)=>staff.filter(n=>worksToday(j,wd,n)).length);
    const load=rotaOff=>days.reduce((sum,count,wd)=>sum+(worksToday(j,wd,{rotaOff})?count:0),0);
    return days.map((_,i)=>i).sort((a,b)=>load(a)-load(b))[0];
  }
  hire(n,ad){
    if(!this.current(ad)||!this.eligible(n,ad.job,ad)||this.E.npc(n.id)!==n)return;
    const a=this.seekers[n.id];
    if(!this.experienced(n,ad.job)&&!(trainable.has(ad.job)&&a?.course===ad.job&&a.lessons>=2))return;
    const previous=n.rotaOff;
    if(JOBS[ad.job].days==='rota')n.rotaOff=this.rota(ad.job);
    this.E.trade.work.hire(n,ad.job);
    if(n.jobKey!==ad.job){n.rotaOff=previous;return;}
    ad.hires++;
    this.current(ad);
  }
  studying(n,a){
    const ad=this.ads.find(x=>x.job===a.course&&x.day===a.adDay);
    if(this.current(ad)){
      if(a.lessons>=2)this.hire(n,ad);
      return true;
    }
    // Release an expired booking before independent job searches resume.
    expiredAdvert(this.E,n,a,courses);
    delete a.adDay;delete a.booked;delete a.course;a.lessons=0;
    return false;
  }
  offer(n,ad){
    const E=this.E,day=this.day,v=description(ad.job),a=this.seekers[n.id],experienced=this.experienced(n,ad.job);
    const children=E.ctx.lives.dependants?.(n.id)?.length||0;
    const interest=researchJob(E.ctx,n,ad.job);
    const clash=()=>lostTime(E,n,ad.job,ad.rate,E.ctx.town?.attachment&&JOBS[ad.job].days==='rota'?this.rota(ad.job):n.rotaOff);
    const conflict=clash();
    const chance=(interest?.12:0)+(experienced ? .88 : .64)+(E.households.of(n.id)?.arrears>0 ? .1 : 0)-
      (children ? .15 : 0)+(n.traits?.includes('restless') ? .08 : 0)-(conflict?.weight||0);
    const apply=hashString([n.id,n.rngSeed,ad.job,ad.day].join('|'))%100<(conflict?Math.max(.06,chance):chance)*100;
    const pending=this.pending;
    pending.add(n.id);
    return {n,question:'Apply for the advertised post of '+v.label+'?',
      details:{shift:v.shift,days:JOBS[ad.job].days,hourlyPay:ad.rate,children,experienced,until:ad.until,
        ...(conflict?{tradeOff:'The shift overlaps time I usually spend with someone important to me.'}:{}),
        considering:a?.course,...(interest?{motivation:'I have been studying this field in my spare time.'}:{})},
      options:{apply:experienced?'Return to this trade':'Attend two supervised library sessions before starting',pass:'Decline'},
      reasons:['pay','hours','training','family',...(conflict?['friendship']:[])],fallback:apply?'apply':'pass',reason:apply?'pay':conflict?'friendship':'hours',
      apply:(pick,via)=>{
        pending.delete(n.id);
        if(day!==this.day||E.npc(n.id)!==n||!this.current(ad)||!this.eligible(n,ad.job))return;
        const now=clash();
        if(now?.r!==conflict?.r||now?.hour!==conflict?.hour||now?.tight!==conflict?.tight)return;
        if(conflict)rememberChoice(E,n,conflict,pick==='apply',via);
        ad.seen.push(n.id);
        E.ctx.minds?.add?.(n.id,{kind:'career',priority:'low',text:(pick==='apply'?'I applied for':'I decided against')+
          ' the advertised job as '+v.label+' at £'+ad.rate.toFixed(2)+' an hour.'});
        if(pick!=='apply'){ad.declined++;return;}
        ad.applicants++;
        if(experienced)return this.hire(n,ad);
        const s=this.seekers[n.id]??={day};
        Object.assign(s,{course:ad.job,lessons:0,adDay:ad.day,day});
        delete s.booked;
        E.trade.report('library','training',n.name+' applied to train as '+v.label+' after seeing the council notice.',[n]);
      }};
  }
  hour(h){
    if(!this.ads.length||this.E.simulating||!this.E.ctx.lives?.changeTrade)return;
    if(h===11)for(const [id,a] of Object.entries(this.seekers)){
      const n=this.E.npc(id);
      if(a.adDay!=null&&n?.jobKey==='jobless')this.studying(n,a);
    }
    if(h!==8&&h!==16)return;
    const people=this.people(),cases=[];
    for(const ad of this.ads){
      if(!this.current(ad)||ad.seen.length>=maxContacts)continue;
      if(ad.shifts){
        const offer=h===8&&invite(this,ad,people);
        if(offer)cases.push(offer);
        continue;
      }
      const remaining=this.vacancy(ad.job,people).missing-
        people.filter(n=>n.jobKey==='jobless'&&this.seekers[n.id]?.adDay===ad.day&&this.seekers[n.id].course===ad.job).length;
      if(remaining<=0)continue;
      const candidates=people.filter(n=>!this.pending.has(n.id)&&!ad.seen.includes(n.id)&&this.eligible(n,ad.job)&&
        (this.experienced(n,ad.job)||this.day+(h===8?1:2)<=ad.until))
        .sort((a,b)=>Number(this.experienced(b,ad.job))-Number(this.experienced(a,ad.job))||
          Number(researchJob(this.E.ctx,b,ad.job))-Number(researchJob(this.E.ctx,a,ad.job)));
      for(const n of candidates.slice(0,Math.min(remaining,4-cases.length,maxContacts-ad.seen.length)))cases.push(this.offer(n,ad));
    }
    return decide(this.E,cases);
  }
}
