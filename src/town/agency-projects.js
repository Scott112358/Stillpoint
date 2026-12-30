// A longer ambition outlives any single errand. An errand can count towards
// it only through an actual shared subject, relationship or group.
const anchor=s=>{
  if(s.kind==='street')return 'street/'+s.place;
  if(s.kind==='supply')return 'supply/'+s.choice.split(/[:/]/).slice(0,2).join('/');
  if(s.lot)return 'lot/'+s.lot;
  if(s.project)return 'joint/'+s.project;
  if(s.kind==='read')return 'subject/reading';
  if(s.kind==='practise')return 'subject/'+s.subject;
  if(s.kind==='found')return 'group/'+s.name;
  if(s.group)return 'group/'+s.group;
  if(s.kind==='hire'||s.kind==='apply')return 'job/'+s.place;
  if(s.person)return 'person/'+s.person;
  if(s.kind==='buy')return 'item/'+s.item;
  return '';
};

export function aligns(project,steps){
  return !!project && steps.some(s=>project.anchors.includes(anchor(s)));
}

// Only a successful foundation gives the group or project an identity.
// Tie later decisions to that register entry, not a potentially reused name.
export function linkFoundation(r,p,result){
  const step=p.steps[p.index],project=r.project;
  const original=anchor(step);
  if(result.group){
    step.group=result.group;
    for(const later of p.steps.slice(p.index+1)){
      if(later.kind==='found')break;
      if(later.group==='mine')later.group=result.group;
    }
  }else step.project=result.project;
  if(!project||project.link!==p.project)return;
  const key=result.group?'group/'+result.group:'joint/'+result.project;
  const matches=k=>k===original || result.group&&k==='group/mine';
  project.anchors=[...new Set(project.anchors.map(k=>matches(k)?key:k))];
}

export function projectFor(r,p,aim){
  const old=r.project;
  const related=aligns(old,p.steps);
  if(old && (aim===old.aim || (!aim&&related))){
    p.project=old.link;
    return;
  }
  // A one-off local errand should never overwrite an independent ambition.
  if(!aim&&old&&p.day-old.updated<7)return;
  const keys=p.steps.map(anchor).filter(Boolean);
  if(!aim&&!keys.some(k=>k.startsWith('subject/')||k.startsWith('group/')||k.startsWith('lot/')))return;
  p.project=p.link;
  r.project={aim:aim||p.goal,link:p.link,source:p.source,day:p.day,updated:p.day,
    anchors:keys,completed:0,setbacks:0,history:[]};
}

export function milestone(r,p,day,text){
  const project=r.project;
  if(!project||project.link!==p.project)return;
  project.updated=day;
  if(p.status==='failed')project.setbacks++;
  else project.completed++;
  project.history.unshift({day,text,source:p.source,status:p.status});
  if(project.history.length>4)project.history.pop();
}

// Preserve complete JSON on the existing server, which caps a user message at
// 6,000 characters. Trim secondary options first. Validation still uses the
// actual simulation, even for a suggestion that no longer appears here.
export function contextText(facts){
  const f=structuredClone(facts),a=f.available;
  if(f.supply)f.supply=f.supply.map(({id,label,site})=>({id,label,site}));
  let text=JSON.stringify(f);
  const trim=(obj,key,min)=>{
    while(text.length>5800 && obj[key]?.length>min){
      obj[key]=obj[key].slice(0,Math.max(min,Math.floor(obj[key].length*.65)));
      text=JSON.stringify(f);
    }
  };
  for(const [key,n] of Object.entries({street:3,purchases:5,jobs:2,slots:2,places:10,pocket:6}))trim(a,key,n);
  trim(f,'readingList',1);
  trim(f,'recent',0); trim(f,'contacts',4); trim(f,'groups',1); trim(f,'evidence',2);
  if(f.shared){
    trim(f.shared,'projects',2);trim(f.shared,'lots',1);
    for(const row of f.shared.projects){
      if(row.business)trim(row.business,'partners',2);
      trim(row,'choices',2);
    }
  }
  trim(f,'supply',2);
  trim(f,'observed',300);
  if(text.length<=5800)return text;
  const minimal={name:f.name,age:f.age,health:f.health,happy:f.happy,work:f.work,neighbourhood:f.neighbourhood,observed:f.observed,
    wants:f.wants,worry:f.worry,interests:f.interests,readingList:f.readingList,project:f.project,shared:f.shared,supply:f.supply,evidence:f.evidence,
    available:{balance:a.balance,street:a.street?.slice(0,3),places:a.places.slice(0,6),contacts:[],pocket:[]}};
  if(JSON.stringify(minimal).length>5900&&minimal.shared)minimal.shared.projects= minimal.shared.projects.slice(0,1);
  if(JSON.stringify(minimal).length>5900)delete minimal.shared;
  if(JSON.stringify(minimal).length>5900)minimal.evidence=minimal.evidence.slice(0,1);
  return JSON.stringify(minimal);
}
