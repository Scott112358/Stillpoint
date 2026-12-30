import { villageText } from '../core/village-name.js';
// An inclination makes a choice more likely. Only lived experiences build on it.
export const interests={
  reading:{label:'Stories',trait:'bookish',hobby:'reading',want:'to write a story people will borrow from the library',
    jobs:['librarian','teacher','newsagent','clerk','office','postie'],places:['library']},
  sport:{label:'Sport',trait:'sporty',hobby:'football',want:'to organise a kickabout where everyone gets a turn',
    jobs:['trainer','gymdesk','firefighter','firefighterNight','lifeboatvol','police'],places:['park','promenade','gym']},
  art:{label:'Art',trait:'dreamy',hobby:'painting',get want(){return villageText('to put on a little exhibition of my pictures of Merrowby');},
    jobs:['outfitter','outfitassist','fashassist','baker','bakeshop','trader'],places:['promenade','pier','marina']},
  care:{label:'Helping',trait:'kind',hobby:'baking',want:'to be the person neighbours know they can turn to',
    jobs:['hca','nurse','nurseNight','vetnurse','doctor','registrar','teacher','hospicevol'],places:['square','cafe']}
};
export const keys=Object.keys(interests);
const clamp=x=>Math.max(0,Math.min(100,x));
const map=fn=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
const traitsOf=n=>n?.traits||n?.persona?.traits||[];
const hobbiesOf=n=>n?.life?.hobbies||[];
export const inclination=n=>n?.lifeStory?.interest||n?.development?.lead||keys.find(k=>traitsOf(n).includes(interests[k].trait))||
  keys.find(k=>hobbiesOf(n).includes(interests[k].hobby))||
  keys.find(k=>interests[k].jobs.includes(n?.jobKey));

export function begin(G,n){
  const traits=traitsOf(n);
  const family=(n.parents||n.kin?.parents||[]).map(G.get).filter(Boolean);
  const roll=(key,span)=>G.seed('child/'+n.id+'/'+key)%span;
  const start=map(k=>17+roll(k,22)+(traits.includes(interests[k].trait)?10:0)+
    (hobbiesOf(n).includes(interests[k].hobby)?5:0)+family.filter(x=>inclination(x)===k).length*3);
  const outgoing=Math.round(100*(n.life?.extro??(.24+roll('voice',53)/100)));
  return {start,score:{...start},times:map(()=>0),outgoing,initialVoice:outgoing,
    careful:traits.includes('frugal')?60:24+roll('plan',20),original:[...traits],since:G.day,
    reader:n.life?.reader,values:n.persona?.values,last:{},moments:[],evidence:{},age:n.bioAge??n.age,lessons:0,company:0,practice:0,lead:null};
}

export function favourite(d){
  return keys.reduce((a,b)=>d.score[b]>d.score[a]?b:a);
}

// Changing direction takes more than one afternoon. Retain the reason for each
// interest even after it has dropped out of the recent memories list.
export function experience(G,n,d,e){
  if(!d||n.age>=18||n.life?.dead||d.last[e.kind]===G.day)return false;
  d.last[e.kind]=G.day;
  const k=e.interest,day=G.day,age=Math.floor(n.age);
  const sensitivity=.86+(G.seed(n.id+'/'+e.kind)%35)/100;
  const pace=Math.min(1,28/G.s.rate);
  const weight=sensitivity*(e.major?1:pace);
  const point={day,age,kind:e.kind,text:e.text,topic:e.topic,teacher:e.teacher,interest:k,who:e.who};
  if(k){
    const previous=d.score[k];
    d.score[k]=clamp(previous+(e.gain||5)*weight*(1-previous/105));
    d.times[k]++;
    d.evidence[k]=point;
    d.practice++;
  }
  if(e.voice){
    const limit=d.initialVoice+Math.sign(e.voice)*28;
    d.outgoing=clamp(d.outgoing+(limit-d.outgoing)*Math.min(1,Math.abs(e.voice)*weight/40));
  }
  if(e.budget)d.careful=clamp(d.careful+e.budget*weight*(e.budget>0?1-d.careful/105:d.careful/100));
  if(e.kind==='lesson')d.lessons++;
  if(e.kind==='play'||e.kind==='chat')d.company++;
  if(e.kind==='care' || e.kind==='support')d.cared=(d.cared||0)+1;
  if(e.kind==='scarcity')d.shortages=(d.shortages||0)+1;
  if(e.kind==='loss')d.loss=point;
  if(e.kind==='milestone'||e.kind==='setback')d.ambition=point;
  if(e.kind==='play')d.friend=point;
  if(e.kind==='lesson'){
    d.lesson=point;
    d.projects=[point,...(d.projects||[]).filter(x=>x.topic!==point.topic)].slice(0,4);
  }
  if(e.kind==='home')d.home=point;
  if(e.kind==='scarcity'||e.kind==='support')d.money=point;
  const best=favourite(d);
  if(d.times[best]>=2 && (!d.lead || d.score[best]>d.score[d.lead]+5)){
    d.lead=best;d.turn=d.evidence[best];
  }
  // A busy timetable shouldn't fill the archive with copies of the same scene.
  d.moments=[point,...d.moments.filter(x=>x.kind!==point.kind||x.interest!==point.interest)].slice(0,10);
  if(n.life && !e.quiet && (e.major||day-(d.noteDay??-5)>=3)){
    d.noteDay=day;
    const text=e.topic?e.topic+' at school. '+e.text:e.text;
    G.soc?.U.remember(n.id,text,{kind:'childhood',priority:e.major?'high':'low',
      about:[e.who,e.place].filter(Boolean),valence:e.voice<0||e.kind==='scarcity'?-.45:.45});
  }
  return true;
}

export function mature(n,d){
  // Gradual fading towards the starting temperament gives new interests room.
  const age=Math.min(18,n.bioAge??n.age);
  const years=Math.max(0,age-d.age);
  if(years<=0)return;
  const factor=.55**years;
  for(const k of keys)d.score[k]=d.start[k]+(d.score[k]-d.start[k])*factor;
  d.outgoing=d.initialVoice+(d.outgoing-d.initialVoice)*factor;
  const reserve=d.savingsHabit??35;
  d.careful=reserve+(d.careful-reserve)*factor;
  d.age=age;
}

function interestsAt(age,k){
  if(k==='art'&&age<14)return 'sketching';
  if(k==='reading'&&age<8)return 'stories';
  if(k==='sport'&&age<7)return 'park';
  return interests[k].hobby;
}

export function express(G,n,d){
  if(!d||!n.life)return;
  const p=n.persona,L=n.life;
  const chosen=d.lead&&interests[d.lead];
  if(n.age<18&&p.secret&&!p.confidenceAge)p.confidenceAge=n.age;
  n.development=d;
  const voice=d.outgoing>=72?'extrovert':d.outgoing<31?'introvert':'ambivert';
  L.extro=d.outgoing/100;
  if(p.outlook)L.outlook=p.outlook;
  p.social=L.social=voice;
  const traits=[...d.original];
  const add=(t,conflicts=[])=>{
    for(const c of conflicts)if(traits.includes(c))traits.splice(traits.indexOf(c),1);
    if(!traits.includes(t))traits.push(t);
  };
  if(chosen){
    const trait=chosen.trait;
    if(d.times[d.lead]>=3)add(trait,trait==='dreamy'?['sceptical']:[]);
    p.want=chosen.want;
    if(d.times[d.lead]>=5){
      const value={reading:'quiet',sport:'fairness',art:'freedom',care:'loyalty'}[d.lead];
      const first=d.values?.split(' and ').find(x=>x!==value);
      p.values=first?first+' and '+value:value;
    }
    const hobby=interestsAt(n.age,d.lead);
    if(d.assigned!==hobby||!L.hobbies?.includes(hobby)){
      const original=(L.hobbies||[]).filter(h=>h!==hobby&&h!==d.assigned);
      L.hobbies=[hobby,...original].slice(0,4);
      d.assigned=hobby;
    }
    L.reader=d.lead==='reading'?.9:(d.reader??.3);
  }
  if(d.careful>=60)add('frugal',['generous']);
  else if(d.careful<28&&d.last.example_money!=null&&traits.includes('frugal'))traits.splice(traits.indexOf('frugal'),1);
  if(d.company>=3&&d.outgoing>=72)add('chatty',['shy']);
  if(d.company>=3&&d.outgoing<31)add('shy',['chatty','gossip']);
  n.traits=p.traits=traits;
  const signature=[n.age,traits.join(),p.social,p.want,p.style,p.values,p.outlook,L.hobbies?.join()].join('|');
  if(n.developmentKey===signature)return;
  n.developmentKey=signature;
  G.ctx.minds?.refreshPersona?.(n);
  G.ctx.lives?.refreshInterests?.(n);
}

export function growUp(G,n,d,old){
  const p=n.persona;
  if(!d)return;
  // A different speech register doesn't require a new identity.
  if(old<13&&n.age>=13&&p.style==='kid')p.style='teen';
  express(G,n,d);
  if(old<18&&n.age>=18){
    d.graduated=G.day;
    d.atEighteen={want:p.want,values:p.values};
  }
}

export function preferredJob(d,jobs){
  if(!d?.lead)return;
  // The vacancy list is already filtered for qualifications, age and availability.
  return interests[d.lead].jobs.find(job=>jobs.includes(job));
}

// A question about a particular project should retrieve that occasion alone.
// Other experiences may have happened on the same day but belong to a different story.
export function schoolMemory(d,cue=''){
  if(!d?.lesson||!cue)return;
  const school=/\b(schoolwork|class project|school project|last project|lesson|teacher|school fair|project at school|project in class|school assignment)\b/i.test(cue);
  if(!school&&!/\b(project|school|class)\b/i.test(cue))return;
  const named=(d.projects||[d.lesson]).find(p=>cue.toLowerCase().includes(p.topic.toLowerCase()));
  if(named)return named;
  if(school&&!/school fair/i.test(cue))return d.lesson;
}
export function childhoodFact(n,G,cue=''){
  const d=n?.development;if(!d)return '';
  const favouriteNow=interests[d.lead||favourite(d)];
  const project=schoolMemory(d,cue);
  const notes=(project?[project]:[d.ambition,d.evidence[d.lead],d.friend,d.home,d.loss,d.lesson]).filter(p=>p?.age>=5);
  const personal=[...new Set(notes.map(p=>{
    const who=p.kind==='lesson'&&(p.teacher||G?.get(p.who)?.name);
    return (p.topic?'School project “'+p.topic+'”'+(who?' with teacher '+who:'')+' (day '+p.day+'). ':'')+p.text;
  }))].slice(0,4);
  const manner=d.outgoing>=72?'You like making the first move.':d.outgoing<31?'You prefer talking one to one.':'You warm up in familiar company.';
  const aim=d.lead?'Drawn to '+favouriteNow.label.toLowerCase()+'.':'Still trying different things.';
  const age=n.age<18?'GROWING UP':'YOUR CHILDHOOD (in the past, not your current routine)';
  const childhood=n.age<18?aim+' '+manner+(d.careful>=60?' You like keeping a little in reserve.':''):
    (d.lead?'You were drawn to '+favouriteNow.label.toLowerCase()+'.':'You were still exploring.');
  return age+' · '+childhood+
    (personal.length?' Things you actually did: '+personal.join(' '):'')+
    (project?' This was your single contribution to that project. Stick to it even if other memories mention similar work.':
      ' These recollections are separate events. When relevant, use only known names and your own actions. Unknown details can simply be left out.');
}
