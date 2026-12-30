import { inclination } from '../generations/development.js';
import { DAY, clamp, hash } from './util.js';

const affinities={
  art:['architecture','astronomy','birds'],reading:['history','politics','astronomy'],
  sport:['machinery','wildlife'],care:['wildlife','birds','politics']
};
const hobbies={reading:'history',painting:'architecture',gardening:'wildlife',birdwatching:'birds',fishing:'wildlife'};

// No subject exists until the resident has noticed something. Temperament,
// previous interests and a short enquiry affect which experience sticks.
export function affinity(n,r,c){
  const curious=n.traits?.some(t=>['bookish','nosy','dreamy','sceptical'].includes(t));
  const related=affinities[inclination(n)]?.includes(c.topic)||
    n.life?.hobbies?.some(h=>h===c.topic||hobbies[h]===c.topic);
  const checked=[r.inquiry,...(r.inquiries||[])].some(j=>j&&
    [j.event,j.result?.event,j.initial?.event].includes(c.note.lead||c.note.event));
  const familiar=r.research?.some(s=>s.topic===c.topic);
  const rare=c.topic==='economics'?-11:c.topic==='birds'||c.topic==='wildlife'?12:0;
  const spark=hash([n.id,'notice',c.id,c.note.event])%100;
  const chance=23+rare+(curious?12:0)+(related?18:0)+(checked?23:0)+(familiar?9:0)+(n.age<18?22:0);
  const reason=checked?'A question I followed up left me wanting to know more.':
    related?'It touches on something I already enjoy.':familiar?'It reminds me of my other observations.':
    'I noticed something I want to understand.';
  return {score:chance-spark,reason};
}

export function phase(s){
  if(s.interest<=8)return 'dormant';
  if(s.expertise>=65&&s.days>=8&&(s.readings||s.details?.length>=3))return 'expert';
  return s.expertise>=24?'committed':s.days>=2?'exploring':'curious';
}

export function fade(s,now){
  const since=Math.max(s.faded||0,s.last);
  const quiet=Math.floor((now-since)/DAY);
  if(quiet<=0)return;
  s.faded=since+quiet*DAY;
  s.interest=Math.max(0,s.interest-quiet*(s.expertise>=30?3:5));
  s.phase=phase(s);
}

export function begin(ctx,n,r,c){
  if(c.note.mode!=='seen'||c.note.private||c.note.source&&c.note.source!=='self')return;
  const t=ctx.time.worldSeconds;
  const {score,reason}=affinity(n,r,c);
  if(score<0||t-r.newSubject<DAY)return;
  const rows=r.research||=[];
  if(rows.length>=3){
    const old=rows.find(s=>s.phase==='dormant'&&s.expertise<18&&!s.peers.length&&
      !s.publications&&!s.submission&&!s.ambition&&!s.society&&!s.plan?.until);
    if(!old)return;
    rows.splice(rows.indexOf(old),1);
  }
  r.newSubject=t;
  const {id,topic,title,place}=c;
  const s={id,topic,title,place,started:t,last:t,reason,notes:[],peers:[],keys:[],
    interest:Math.min(50,20+Math.round(score*.65)),expertise:0,
    visits:0,readings:0,publications:0,days:0};
  rows.unshift(s);
  return s;
}

// Retain the origin, a citable study, any risk update and publication outside
// the recent notes. Count practice on different days, not samples per frame.
export function append(ctx,s,note){
  if(!note?.event||!note.text||note.private||note.doubted||note.corrected||
    !['seen','heard','read','discussed','submitted','published'].includes(note.mode))return;
  const {day,worldSeconds:t}=ctx.time,mode=note.mode;
  if(t<s.last||note.t>t||mode==='published'&&s.publication||mode==='submitted'&&s.submission&&!s.submission.failed)return;
  const id=hash(note.event);
  if(s.keys.includes(id)||s.notes.some(a=>a.event===note.event))return;
  if(mode==='seen'&&s.fieldDay===day&&typeof note.threat!=='boolean')return;
  if(mode==='read'&&(s.study?.day===day||s.pages?.includes(id)))return;
  const a={...note,t,day};
  const returning=s.phase==='dormant';
  s.origin??=a;
  if(returning)s.resumed=t;
  s.last=t;
  s.notes.unshift(a);
  if(s.notes.length>10)s.notes.pop();
  const sight=mode==='seen',reading=mode==='read';
  if(typeof a.threat==='boolean')s.risk=a;
  if(sight&&s.fieldDay!==day){s.visits++;s.fieldDay=day;}
  if(reading){s.study=a;s.readings++;(s.pages??=[]).unshift(id);if(s.pages.length>32)s.pages.pop();}
  if(mode==='submitted')s.submission=a;
  if(mode==='published'){s.publication=a;s.publications++;}
  // Permanent bounded deduplication for every event that earns expertise.
  // Thereafter the journal can still change but no old event can earn again.
  if(sight||reading){
    if(day!==s.practiceDay){s.days++;s.practiceDay=day;}
  }
  // A return survey is useful. The same result every day, by itself,
  // can build familiarity but cannot make someone an expert.
  const detail=hash([a.version,a.degrees,a.price,a.count,
    a.version?null:a.text.replace(/^\d\d:\d\d · /,'')]);
  const newDetail=sight&&!(s.details||[]).includes(detail);
  if(newDetail&&(s.details?.length||0)<24)(s.details??=[]).push(detail);
  if(s.keys.length<80){
    s.keys.push(id);
    if(sight||reading){
      const gain=reading?9:s.observedDay===day?0:newDetail?6:s.expertise<18?2:0;
      if(sight)s.observedDay=day;
      s.expertise=Math.min(100,s.days*10+4,s.expertise+gain);
    }else if(mode==='discussed'&&s.socialDay!==day){
      s.expertise=Math.min(100,s.days*10+4,s.expertise+3);
    }
  }
  if(mode==='discussed')s.socialDay=day;
  s.interest=clamp(Math.max(returning?26:0,s.interest)+(a.threat?22:sight?9:7),0,100);
  s.phase=phase(s);
  return a;
}
