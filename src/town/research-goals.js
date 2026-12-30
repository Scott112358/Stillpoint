// The same personal goal can shape an ambition, a training application and
// the choice of what to study. It never grants a course, certificate or job.
import { hash } from './util.js';
import { JOBS } from '../npc/jobs.js';
import { TITLES } from '../lives/data.js';

const paths={
  birds:['vetnurse','scientist','birdlife','learn to look after injured birds'],
  wildlife:['vetnurse','scientist','wildlife','learn to care for animals'],
  history:['librarian','author','local history','help people find the history of this place'],
  architecture:['builder','joiner','architecture','learn how the old buildings fit together'],
  astronomy:['teacher','scientist','astronomy','teach someone to read the night sky'],
  machinery:['builder','bike','machinery','learn to repair things for neighbours'],
  economics:['office','investor','economics','understand how local businesses get started'],
  politics:['newsagent','paper','local politics','report on the decisions the council makes']
};
export const researchLabel=topic=>paths[topic]?.[2];
const retired=n=>n.age>=66||n.life?.pensioner||n.jobKey==='retired';
const canAdvance=(n,job)=>n.life?.career?.level<TITLES[job]?.length-1;

// Observer and conversation are read-only. A job can change between the
// resident's turns, so check the current post before using a saved aim.
export function researchAimStatus(n,s){
  const a=s?.ambition;
  if(!a)return;
  if(a.outcome)return a.outcome;
  if(a.job){
    if(a.goal==='newjob'&&a.job===n.jobKey)return 'achieved';
    if(a.goal==='promotion'&&a.job===n.jobKey&&n.life?.career?.level>a.level)return 'achieved';
    if(retired(n))return 'retired';
    if(a.goal==='promotion'?(n.jobKey!==a.job||!canAdvance(n,a.job)):
      n.age>JOBS[a.job]?.ages?.[1])return 'closed';
  }
  return s.phase==='dormant'?'dormant':'active';
}

// Preserve the result across subsequent jobs and reloads. The town
// emitter fires after the role or career level is actually updated.
export function trackResearchAims(agency){
  const {ctx}=agency;
  function update({npc},promotion){
    const n=ctx.npcs?.get?.(npc);
    if(!n||n.life?.dead||n.departed)return;
    for(const s of agency.of(npc)?.research||[]){
      const a=s.ambition;
      if(!a?.job||a.outcome)continue;
      const status=promotion&&a.goal==='promotion'&&a.job===n.jobKey&&a.level==null?
        'achieved':researchAimStatus(n,s);
      if(!['achieved','closed','retired'].includes(status))continue;
      a.outcome=status;
      a.finished=ctx.time.worldSeconds;
    }
  }
  ctx.bus?.on?.('lives:hired',e=>update(e,false));
  ctx.bus?.on?.('lives:promoted',e=>update(e,true));
  for(const change of ['career','retirement'])ctx.bus?.on?.('generations:'+change,e=>{
    for(const npc of e.ids||[])update({npc},false);
  });
}

// A resident can be pursuing another ambition with the same title.
// Only retire a plan that actually used this research motive.
export function careerResult(ctx,n,plan){
  if(!n||!plan.why||!['newjob','promotion'].includes(plan.id))return;
  const s=ctx?.town?.agency?.of?.(n.id)?.research?.find(s=>
    s.ambition?.job&&s.ambition.goal===plan.id&&s.ambition.why===plan.why);
  const status=researchAimStatus(n,s);
  if(status==='achieved')return ['done'];
  if(status==='retired')return ['gaveup','I’ve retired from that line of work'];
  if(status==='closed')return ['gaveup','that post is no longer an option for me'];
}

export function direction(topic,goal){
  const path=Object.hasOwn(paths,topic)&&paths[topic];
  if(!path)return;
  const wish=goal==='newjob'||goal==='promotion'?path[3]:goal==='mayor'?'stand for mayor':
    goal==='book'?'turn my notes into a book':goal==='friend'?'make a friend who shares this interest':
    goal==='project'?'get involved in local projects':'';
  if(wish)return 'My interest in '+path[2]+' makes me want to '+wish+'.';
}

export function setAim(ctx,n,s){
  const path=paths[s.topic];
  if(!path||s.ambition||s.phase==='dormant'||s.days<3||s.expertise<18||
    !(s.interest>=42)||!(s.readings||s.visits>=2))return;
  const [job,trade]=path;
  const note=s.notes?.find(a=>!a.private&&!a.corrected&&!a.doubted&&['seen','read','published'].includes(a.mode));
  if(!note)return;
  // Some people keep a hobby for its own sake. Others take a longer view.
  const roll=hash([n.id,s.id,'aim'])%100;
  if(roll>=s.interest+30)return;
  const viable=n.jobKey===job?canAdvance(n,job):n.age<=JOBS[job].ages[1];
  const career=viable&&!retired(n)&&(roll<40||
    ['jobless','student'].includes(n.jobKey)||n.traits?.includes('restless'));
  const political=s.topic==='politics'&&n.age>=28;
  const goal=career?(n.jobKey===job?'promotion':'newjob'):
    political&&roll<65?'mayor':s.publications||s.readings>=2?'book':s.peers?.length?'friend':'project';
  const why=direction(s.topic,goal);
  s.ambition={goal,why,started:ctx.time.worldSeconds,event:note.event,...(career?{job,trade}:{})};
  if(goal==='promotion')s.ambition.level=n.life.career.level;
  ctx.town?.agency?.record?.(n.id,why,{kind:'researchAim',link:note.event});
}

function ambitions(ctx,n){
  if(!n||n.departed||n.despawned||n.life?.dead)return [];
  return (ctx?.town?.agency?.of?.(n.id)?.research||[]).filter(s=>
    researchAimStatus(n,s)==='active'&&s.interest>=30&&s.expertise>=18);
}
export function researchMotive(ctx,n,goal){
  return ambitions(ctx,n).find(s=>s.ambition.goal===goal)?.ambition.why;
}
export function researchJob(ctx,n,job){
  return ambitions(ctx,n).some(s=>s.expertise>=30&&s.ambition.goal==='newjob'&&s.ambition.job===job);
}
export function researchTrade(ctx,n,kind){
  return ambitions(ctx,n).some(s=>s.expertise>=30&&s.ambition.trade&&s.ambition.trade===kind);
}
