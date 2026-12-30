import { hash } from './util.js';
import { begin } from './research-journal.js';
import { checkRegister, habitatRisk, wildlife } from './research-wildlife.js';
import { uses } from './land-use.js';
import { canRead } from '../minds/community.js';

// A recollection may prompt a return, but only an actual field observation
// can enter the journal. Childhood entries retain the journal's privacy rule.
export function fieldwork(H,n,r,p){
  const ctx=H.ctx,A=ctx.town.agency,land=ctx.town.land;
  const c=wildlife(ctx,n).find(x=>x.id==='songbird/'+p.id&&x.note.species===r.bird);
  if(!c)return;
  const owner=A?.person?.(n.id);
  const subject=owner&&A.research?.solved&&
    (owner.research?.find(s=>s.id===c.id)||begin(ctx,n,owner,c));
  if(subject)A.research.solved(ctx,n,subject,c.note);
  if(n.age<18||!r.teacher||!r.practised)return;
  const t=H.U.now(),day=H.U.day(),m=land?.s?.pending;
  if(!m||m.id!==p.id||m.by===n.id||m.asked===day||m.day>day||
    day>land.deadline(m)||!ctx.npcs.get(m.by)||ctx.npcs.get(m.by).life?.dead)return;
  // A fresh adult survey is independent of a private childhood origin.
  // Never declassify the childhood journal or pass on a relative's account.
  const survey={topic:c.topic,place:p.id,id:c.id,origin:{...c.note,day,t}};
  const notice=checkRegister(ctx,n,survey);
  if(!notice?.threat||r.considered===notice.event)return;
  survey.risk={...notice,day,t};
  if(!habitatRisk(ctx,survey))return;
  if(subject&&!subject.origin?.private)A.research.solved(ctx,n,subject,notice);
  r.considered=notice.event;
  const keen=n.life.hobbies?.some(h=>h==='birds'||h==='birdwatching')||n.traits?.includes('nature-loving');
  const reluctant=n.traits?.some(x=>['shy','guarded','aloof'].includes(x));
  const chance=43+Math.min(18,r.practised*6)+(keen?22:0)-(reluctant?28:0)-(n.needs?.stress>.55?30:0);
  if(hash([n.id,notice.event,'speak'])%100>=chance){
    r.reflection='I read the proposal. I’m keeping my thoughts to myself for now.';
    return;
  }
  const concerns=m.objections??=[];
  if(concerns.length>=12||concerns.some(o=>o.by===n.id))return;
  concerns.push({by:n.id,day,event:notice.event,site:p.id,use:m.use,application:m.day,applicant:m.by,
    species:r.bird});
  const text='I asked the council to keep '+p.name+' wooded after seeing a '+r.bird+
    ' there and reading the '+uses[m.use].toLowerCase()+' proposal.';
  r.civic=text;r.civicTime=t;
  land.record('A resident asked to retain the trees at '+p.name+' after seeing a '+r.bird+
    ' by the gate.',p.id);
  // A public appeal is a separate choice. The village chat enforces
  // membership. Nobody acquires a sighting or signs by receiving it.
  if(!reluctant&&(keen||n.traits?.includes('chatty'))&&ctx.phones?.has?.(n.id)&&canRead(ctx,n,H.U.hour())){
    const post=ctx.town.chat?.post?.({from:n.id,kind:'news',
      text:'I saw a '+r.bird+' at '+p.name+' today. I’ve asked the council to keep the wood. '+
        'Please read the '+uses[m.use].toLowerCase()+' proposal at the gate and have your say.'});
    if(post)r.civic+=' I asked the village to have a say too.';
  }
  H.ctx.town.memories.recall(n,r.memory,{cue:'planning notice',text});
}

// One modest consideration for councillors, however many residents write.
// Only public observations are included. No names or links to private notes.
export function objections(m,day){
  if(['reserve','forestry'].includes(m.use))return 0;
  return new Set((m.objections||[]).filter(o=>o.site===m.id&&o.use===m.use&&
    o.applicant===m.by&&o.application===m.day&&o.day>=m.day&&o.day<=day&&
    o.event==='notice/'+m.id+'/'+m.use+'/'+m.day&&o.by!==m.by).map(o=>o.by)).size;
}
