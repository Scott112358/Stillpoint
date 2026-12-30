import { villageText } from '../core/village-name.js';
import { money } from './util.js';

// The council can fund an opportunity. Mentors, applicants and employers
// still decide, and neither a course nor a notice counts as a filled post.
export function workforce(ctx){
  const arrivals=ctx.generations?.immigration;
  return {courses:ctx.econ?.education?.view()||[],notices:arrivals?.view()||[],capacity:arrivals?.capacity()||null};
}

const vital=new Set(['hospital','school','police','bus','firestation']);
const byNeed=(a,b)=>Number(!a.filled)-Number(!b.filled)||Number(vital.has(a.place))-Number(vital.has(b.place))||
  a.missing/a.needed-b.missing/b.needed||a.missing-b.missing;

export function workforcePlans(T,s,sample,requested){
  const ctx=T.U.ctx,r=sample.now,day=r.day;
  const {courses,notices,capacity}=sample.workforce||workforce(ctx);
  const list=[],jobs=new Map(sample.vacancies.map(v=>[v.job,v]));
  const open=(kind,v)=>{
    const j=jobs.get(v.job);
    return j&&(!requested||v.job===requested)&&!j.eligible&&(s.cooldown[kind+'/'+v.job]||0)<=day&&
      !notices.some(a=>a.job===v.job&&a.active)&&!sample.adverts.some(a=>a.job===v.job&&a.active&&!a.cover)&&
      v.fee>=0&&r.cash-v.fee>=r.publicBudget*5;
  };
  const best=rows=>rows.sort((a,b)=>byNeed(jobs.get(b.job),jobs.get(a.job)))[0];
  const training=best((ctx.econ.education?.options()||[]).filter(v=>
    open('study',v)&&v.affordable&&v.eligible>0&&!courses.some(p=>p.job===v.job&&p.active&&p.status==='seeking')));
  if(training){
    const v=training,j=jobs.get(v.job);
    list.push({key:'study/'+v.job,route:'study',job:v.job,fee:v.fee,priority:vital.has(j.place)?9:7,
      title:'Fund an apprenticeship for '+j.label,
      reason:j.filled+' of '+j.needed+' posts filled. '+v.eligible+' potential learners and a suitable mentor in the village.',
      detail:'Offer up to '+money(v.fee)+' from council funds for '+v.duration+' attended sessions of library study and supervised practice. Both people can decline.'});
  }
  if(!capacity?.available||!capacity.homes&&!capacity.shares)return list;
  const post=best((ctx.generations.immigration.options()||[]).filter(v=>{
    if(!open('arrival',v)||v.ready===false)return false;
    // Keep a place for each apprentice. Recruit for additional gaps only.
    return jobs.get(v.job).missing>courses.filter(p=>(p.active||p.awaiting)&&p.job===v.job).length;
  }));
  if(post){
    const j=jobs.get(post.job);
    list.push({key:'arrival/'+j.job,route:'arrival',job:j.job,fee:post.fee,rate:j.rate,
      priority:!j.filled?10:vital.has(j.place)?8:6,
      title:'Recruit a '+j.label+villageText(' from outside Merrowby'),
      reason:j.filled+' of '+j.needed+' posts filled. Nobody local is ready to apply. Housing and a population place are available.',
      detail:'Spend '+money(post.fee)+' on a seven-day advert at '+money(j.rate)+' per hour. Check qualifications, the vacancy, housing and family reservations again before anyone moves.'});
  }
  return list;
}

export function workforceReview(m,sample){
  const w=sample.workforce;
  const course=m.route==='study';
  const p=(course?w.courses:w.notices).find(x=>x.job===m.job&&x.day===m.day&&(!course||x.sponsored));
  if(!p)return {outcome:'No matching report was recorded.',score:0};
  if(p.active||p.awaiting)return;
  if(course){
    const hired=p.status==='hired',qualified=p.status==='qualified';
    const result=hired?'qualified and took the job':qualified?'qualified, without taking this post':'did not complete the course';
    const outcome=p.student?p.student+' '+result+'. '+(p.lessons+p.placements)+' sessions attended.':
      'No apprentice enrolled. '+p.declined+' declined.';
    return {outcome:outcome+' '+money(p.paid)+' paid in bursaries.',score:hired?1:0};
  }
  return {outcome:(p.hires?p.name+villageText(' moved to Merrowby for the job.'):p.status+'.')+
    ' '+money(p.fee)+' spent on advertising.',score:p.hires?1:0};
}
