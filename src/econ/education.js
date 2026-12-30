import { fmtH } from './catalog.js';
import { JOBS } from '../npc/jobs.js';
import { hashString } from '../core/rng.js';
import { inclination } from '../generations/development.js';
import { decide } from './decisions.js';
import { ambition, compatible, duration, eligible, grant, interest, lessons, live, mentorFit, placements, session } from './education-placements.js';

const active=p=>['seeking','studying'].includes(p.status);
const amount=p=>p.sponsored?(p.lessons+p.placements)*grant:0;
const fee=p=>p.sponsored?duration(p.job)*grant:0;
const roll=(p,n,key,chance)=>hashString([p.day,n.id,n.rngSeed,p.job,key].join('|'))%100<chance;
const name=(E,id)=>id&&E.npc(id)?.name||'';

export class Education {
  constructor(E){this.E=E;this.load();}
  get day(){return this.E.clock.day;}
  save(){return structuredClone({programmes:this.rows,awards:this.awards,last:this.last});}
  load(data){
    this.pending=new Set();
    this.last=data?.last;
    this.awards=structuredClone(data?.awards||{});
    this.rows=structuredClone((data?.programmes||[]).filter(p=>this.requiresTraining(p?.job)&&
      Number.isInteger(p.day)&&Number.isInteger(p.until)&&Array.isArray(p.seen)&&Array.isArray(p.asked)&&
      Number.isInteger(p.lessons)&&p.lessons>=0&&p.lessons<=lessons&&
      Number.isInteger(p.placements)&&p.placements>=0&&p.placements<=duration(p.job)-lessons).slice(0,24));
  }
  requiresTraining(job){return Object.hasOwn(placements,job);}
  qualified(id,job){return this.requiresTraining(job)&&Number.isInteger(this.awards[id]?.[job]);}
  subject(id){return this.rows.find(p=>p.id===id&&p.status==='studying'&&p.until>=this.day)?.job;}
  studying(id){return !!this.subject(id);}
  // Let a new graduate answer a relevant offer before automatic staffing or
  // another retraining scheme assigns them elsewhere. Release on refusal.
  awaiting(p){
    return p.status==='qualified'&&!p.refused&&this.day-this.awards[p.id]?.[p.job]<=4+(p.defer||0);
  }
  reserved(id){
    return this.studying(id)||this.rows.some(p=>p.id===id&&this.awaiting(p));
  }
  note(n,text){this.E.ctx.minds?.add?.(n.id,{kind:'career',priority:'normal',text});}
  next(p){
    if(p.status==='qualified')return p.refused?'Declined the job offer.':'Qualified and waiting for a suitable opening.';
    if(!active(p))return '';
    if(!p.supervisor)return 'Looking for a mentor.';
    if(!p.id)return 'Inviting applicants.';
    if(p.last===this.day)return 'Attended today.';
    if(p.breakDay===this.day)return 'On leave today. Place held.';
    const where=p.lessons<lessons?'library study':'supervised placement';
    if(p.booking?.day===this.day&&this.E.ctx.time.hour<p.booking.check)return 'Booked today for '+where+'.';
    return 'Waiting for a free slot for '+where+'.';
  }
  fact(id){
    const p=this.rows.find(p=>(p.id===id||p.supervisor===id)&&active(p)&&p.until>=this.day);
    if(!p){
      const jobs=Object.keys(this.awards[id]||{}).filter(k=>this.qualified(id,k));
      return jobs.length?'Qualified for '+jobs.map(k=>JOBS[k].label).join(', ')+'.':'';
    }
    const role=p.id===id?'Learner':'Mentor',other=name(this.E,p.id===id?p.supervisor:p.id);
    return role+' on the '+JOBS[p.job].label+' course'+(other?' with '+other:'')+'. '+
      (p.lessons+p.placements)+' of '+duration(p.job)+' sessions completed. '+this.next(p);
  }
  view(){
    return this.rows.map(p=>({job:p.job,label:JOBS[p.job].label,place:JOBS[p.job].place,
      student:name(this.E,p.id),mentor:name(this.E,p.supervisor),day:p.day,until:p.until,status:p.status,
      active:active(p)&&p.until>=this.day,awaiting:this.awaiting(p),lessons:p.lessons,placements:p.placements,duration:duration(p.job),
      next:this.next(p),paid:amount(p),fee:fee(p),sponsored:p.sponsored,considered:p.seen.length,declined:p.declined,
      source:p.source,mentorSource:p.mentorSource,hireSource:p.hireSource,
      reason:p.reason,reading:p.reading,mentorReason:p.mentorReason,hireReason:p.hireReason}));
  }
  affordable(extra=0){
    const committed=this.rows.filter(active).reduce((s,p)=>s+fee(p)-amount(p),0);
    return !this.E.trade.debt('council')&&this.E.ledger.balance('council')>=committed+extra;
  }
  mentors(job,people){
    return people.filter(n=>mentorFit(this.E,n,job)&&!this.rows.some(p=>active(p)&&p.supervisor===n.id));
  }
  candidates(job,people,mentors=this.mentors(job,people)){
    return people.filter(n=>eligible(this,n,job,people)&&mentors.some(m=>compatible(n,m)))
      .map(n=>({n,score:interest(this.E,n,job)*3+(n.jobKey==='jobless'?2:n.jobKey==='student'?1:0)}))
      .sort((a,b)=>b.score-a.score);
  }
  options(){
    const E=this.E;
    if(E.simulating||!E.ctx.lives?.changeTrade||this.rows.filter(active).length>=5)return [];
    const people=E.recruitment.people();
    if(!people.some(n=>n.jobKey==='librarian'))return [];
    return E.recruitment.vacancies().filter(v=>this.requiresTraining(v.job)&&
      !this.rows.some(p=>p.status==='seeking'&&p.job===v.job)&&
      this.rows.filter(p=>(active(p)||this.awaiting(p))&&p.job===v.job).length<v.missing&&
      this.mentors(v.job,people).length).map(v=>{
        const candidates=this.candidates(v.job,people),days=duration(v.job);
        return {...v,eligible:candidates.length,duration:days,fee:days*grant,affordable:this.affordable(days*grant),
          interested:candidates.filter(c=>c.score>=3).length};
      }).filter(v=>v.eligible>0);
  }
  opening(p,people){
    const E=this.E,j=JOBS[p.job];
    if(p.status==='qualified'||p.sponsored&&p.status==='seeking')return E.recruitment.vacancy(p.job,people);
    if(E.ctx.town?.society?.isClosed(j.place))return;
    return {job:p.job,label:j.label,place:j.place,rate:E.payroll.rate(p.job),shift:j.shift.map(fmtH).join(' to ')};
  }
  independent(){
    const people=this.E.recruitment.people();
    if(!people.some(n=>n.jobKey==='librarian'))return;
    const openings=new Map(this.E.recruitment.vacancies().map(v=>[v.job,v.missing]));
    let best=0,choice;
    for(const job of Object.keys(placements)){
      if(this.rows.some(p=>p.job===job&&active(p))||!this.mentors(job,people).length)continue;
      const v=this.opening({job},people);
      if(!v)continue;
      const c=this.candidates(job,people)[0];
      if(!c||c.score<3)continue;
      const score=c.score+(openings.get(job)||0);
      if(score>best){choice=v;best=score;}
    }
    if(choice)this.start(choice,false);
  }
  sponsor(job){
    const v=this.options().find(v=>v.job===job);
    if(!v?.affordable||this.rows.some(p=>p.job===job&&p.status==='seeking'))return false;
    this.start(v,true);
    return true;
  }
  start(v,sponsored){
    const day=this.day,p={job:v.job,day,until:day+7,sponsored,seen:[],asked:[],declined:0,
      lessons:0,placements:0,status:'seeking'};
    if(this.rows.length>=24)this.rows.splice(this.rows.findLastIndex(x=>!active(x)),1);
    this.rows.unshift(p);
    this.E.trade.report(v.place,'training',(sponsored?'Council bursary of £'+v.fee+' for':'Local apprenticeship for')+
      ' '+v.label+'. Seeking a volunteer mentor and learner.',[]);
  }
  graduate(p,n){
    p.status='qualified';
    (this.awards[n.id]??={})[p.job]=this.day;
    this.note(n,'I qualified as '+JOBS[p.job].label+' after library study and supervised placements.');
    this.E.trade.report(JOBS[p.job].place,'qualified',n.name+' qualified as '+JOBS[p.job].label+
      ' with supervision from '+name(this.E,p.supervisor)+'.',[n]);
  }
  offer(p,n,key,v,cases){
    const E=this.E,day=this.day,pending=this.pending,prior=n.jobKey;
    const mentor=key==='mentor',hire=key==='accept',fit=interest(E,n,p.job);
    const reading=E.ctx.library?.occupation?.(n.id,p.job);
    const children=E.ctx.lives.dependants?.(n.id)?.length||0;
    const chance=mentor?85:hire?82+fit*5:30+fit*17+(p.sponsored?18:0)+(prior==='jobless'?15:0);
    const yes=roll(p,n,key,chance-(children?12:0));
    pending.add(n.id);pending.add(p);
    cases.push({n,question:mentor?'Supervise a learner on your regular shifts?':hire?
      'Take this vacancy now that you are qualified?':'Apply to train alongside your current commitments?',
      details:{post:v.label,shift:v.shift,hourlyPay:v.rate,children,interest:inclination(n),goal:ambition(E,n),reading,
        vacancy:!!v.missing,librarySessions:lessons,supervisedSessions:duration(p.job)-lessons,bursary:fee(p),mentor:name(E,p.supervisor)},
      options:{[key]:mentor?'Volunteer to supervise':hire?'Accept the job':'Join the course',pass:'Decline'},
      reasons:['interest','family','pay','hours','workload'],fallback:yes?key:'pass',reason:yes?'interest':'hours',
      apply:(pick,source,reason)=>{
        pending.delete(n.id);pending.delete(p);
        if(day!==this.day||E.simulating||!this.rows.includes(p)||E.npc(n.id)!==n||n.jobKey!==prior)return;
        const people=E.recruitment.people(),now=this.opening(p,people);
        if(!now||now.rate<v.rate||!people.includes(n))return;
        if(hire){
          if(p.status!=='qualified'||!this.qualified(n.id,p.job)||!eligible(this,n,p.job,people,true))return;
          p.hireSource=source;p.hireReason=reason;
          if(pick!==key){
            p.refused=true;
            this.note(n,'I decided against taking the job as '+v.label+'.');
            return;
          }
          const previous=n.rotaOff;
          if(JOBS[p.job].days==='rota')n.rotaOff=E.recruitment.rota(p.job);
          E.trade.work.hire(n,p.job);
          if(n.jobKey!==p.job){n.rotaOff=previous;return;}
          p.status='hired';
          this.note(n,'I took the job as '+v.label+' after my apprenticeship.');
          return;
        }
        if(!active(p)||day>p.until||p.sponsored&&!this.affordable())return;
        if(mentor){
          if(p.supervisor||!this.mentors(p.job,people).includes(n))return;
          p.asked.push(n.id);
          if(pick!==key)return;
          p.supervisor=n.id;p.mentorSource=source;p.mentorReason=reason;
          this.note(n,'I agreed to supervise placements for '+v.label+'.');
          return;
        }
        if(p.id||!mentorFit(E,E.npc(p.supervisor),p.job)||!eligible(this,n,p.job,people)||!compatible(n,E.npc(p.supervisor)))return;
        p.seen.push(n.id);p.source=source;
        if(pick!==key){p.declined++;this.note(n,'I passed up training as '+v.label+'.');return;}
        p.id=n.id;p.reason=reason;p.reading=reading?.title;p.status='studying';p.until=day+42;
        this.note(n,'I chose to study for work as '+v.label+'. My mentor is '+name(E,p.supervisor)+'.');
        E.trade.report('library','training',n.name+' is training as '+v.label+' with '+name(E,p.supervisor)+'.',[n]);
      }});
  }
  hour(h){
    const E=this.E;
    if(E.simulating||!E.ctx.lives?.changeTrade)return;
    for(const p of this.rows){
      if(!active(p)){
        if(h===12&&this.awaiting(p)&&p.deferredDay!==this.day&&(p.defer||0)<10){
          const life=E.npc(p.id)?.life,t=life?.today;
          if(life?.hospital||t?.sick||t?.patient||t?.caring){
            p.deferredDay=this.day;p.defer=(p.defer||0)+1;
          }
        }
        continue;
      }
      const n=p.id&&E.npc(p.id),m=p.supervisor&&E.npc(p.supervisor);
      if(this.day>p.until||p.id&&(!live(n)||n.age>JOBS[p.job].ages[1]||n.jobKey===p.job)){
        p.status='expired';continue;
      }
      if(p.supervisor&&(!live(m)||!placements[p.job].includes(m.jobKey)))delete p.supervisor;
      const today=n?.life.today;
      if(n&&(n.life.hospital||today?.patient||today?.sick||today?.caring)){
        // One day of protected leave per missed day, up to a fortnight. No credit or pay.
        if(h===12&&p.breakDay!==this.day&&p.last!==this.day&&(p.leave||0)<14){
          p.breakDay=this.day;p.until++;p.leave=(p.leave||0)+1;
        }
        continue;
      }
      if(n&&p.supervisor&&p.breakDay!==this.day)session(this,p,h);
    }
    if(h!==8&&h!==17)return;
    // Unfunded applications arise from an interest, even with no council action.
    if(h===8&&this.day%4===2&&this.last!==this.day&&this.rows.filter(active).length<3){
      this.last=this.day;
      this.independent();
    }
    if(!this.rows.some(p=>active(p)||p.status==='qualified'&&!p.refused))return;
    const people=E.recruitment.people(),cases=[];
    for(const p of this.rows){
      if(cases.length>=5)break;
      if(this.pending.has(p)||!active(p)&&p.status!=='qualified'||p.refused||p.id&&this.pending.has(p.id))continue;
      const v=this.opening(p,people);
      if(!v){if(p.status==='seeking')p.status='expired';continue;}
      const free=n=>!this.pending.has(n.id)&&!E.recruitment.pending.has(n.id);
      if(p.status==='qualified'){
        const n=E.npc(p.id);
        if(n&&free(n)&&eligible(this,n,p.job,people,true))this.offer(p,n,'accept',v,cases);
      }else if(!p.supervisor){
        const list=this.mentors(p.job,people).filter(n=>free(n)&&!p.asked.includes(n.id));
        const learner=p.id?E.npc(p.id):this.candidates(p.job,people,list)[0]?.n;
        const m=learner&&list.find(n=>compatible(learner,n));
        if(m)this.offer(p,m,'mentor',v,cases);
      }else if(!p.id&&mentorFit(E,E.npc(p.supervisor),p.job)){
        const c=this.candidates(p.job,people,[E.npc(p.supervisor)]).find(({n,score})=>free(n)&&!p.seen.includes(n.id)&&(p.sponsored||score>=3));
        if(c)this.offer(p,c.n,'apply',v,cases);
      }
    }
    return decide(E,cases);
  }
}

