// A priority is a bias, never a replacement for eligibility, commitments or needs.
// Concerns can move first. Goals and values take longer to follow.
import { interests, keys, inclination } from './development.js';

export const priorities={
  reading:{label:'Stories',value:'quiet',worry:'not finding enough quiet time to read',
    want:'to write something that means as much to someone as my favourite books do',goals:['book','quiz']},
  art:{label:'Making things',value:'freedom',worry:'losing the knack if I stop practising',
    want:'to make something of my own that people here will remember',goals:['paint','instrument']},
  sport:{label:'Keeping active',value:'fairness',worry:'not being able to keep up with people',
    want:'to make time for the outdoor things I enjoy',goals:['fit','bike']},
  care:{label:'Looking after others',value:'loyalty',worry:'not being there when someone needs me',
    want:'to be useful to people without wearing myself out',goals:['volunteer','bake','friend']},
  security:{label:'Making ends meet',value:'security',worry:'how to cover an unexpected bill',
    want:'to put enough by to feel safe for a while',goals:['promotion','newjob','stall']},
  family:{label:'Family life',value:'family',worry:'missing important moments at home',
    want:'to make time for the people closest to me',goals:['bake','holiday','veg']},
  company:{label:'Friendship',value:'loyalty',worry:'losing touch with friends as life changes',
    want:'to have someone I can talk to about the little things',goals:['friend','quiz','project']},
  work:{label:'Work and purpose',value:'getting on',worry:'whether all that effort will count for something',
    want:'to be trusted with more responsibility at work',goals:['promotion','newjob','stall']},
  study:{label:'Finding my way',value:'independence',worry:'how to turn what I enjoy into a living',
    want:'to find a way to use what I’ve learnt',goals:['newjob','book','instrument']},
  renewal:{label:'A different routine',value:'freedom',worry:'losing the everyday company I used to have',
    want:'to find a new rhythm and pass on what I know',goals:['volunteer','project','friend']},
  health:{label:'Keeping independent',value:'independence',worry:'having to rely on others more than I’d like',
    want:'to keep doing the everyday things I can manage myself',goals:['fit','friend','dry']},
  loss:{label:'Remembering someone',value:'family',worry:'forgetting the little details about someone I miss',
    want:'to keep the stories of someone I loved alive',goals:['book','friend','project']}
};
const clamp=x=>Math.max(0,Math.min(100,x));
const afterSchool={
  'spelling tests':'getting the words wrong in front of people',
  'the big kids at the bus stop':'being pushed around by people who seem more confident',
  'being called on to speak in class':'having to speak up in a group',
  'finding a place among the older pupils':'finding my feet among people I don’t know',
  'whether the family can afford school trips':'being left out because money is tight',
  'what to do after school':'finding a direction of my own'
};

// The same change of circumstances has a different meaning to someone who
// has spent years drawing, organising games, caring for others or reading.
const hopes={
  renewal:{reading:'to put my memories down on paper while I still remember the details',
    sport:'to start a walking group so we’ve got a reason to meet up',
    art:'to draw the village as I remember it',care:'to be the neighbour who has time to stop and listen'},
  family:{reading:'to make reading together a family tradition',art:'to keep a sketchbook of our days together',
    care:'to make home somewhere people can always come for help',sport:'to get everyone out for a walk together more often'},
  work:{care:'to help someone new find their feet at work',reading:'to learn the parts of the job nobody has shown me yet',
    art:'to have a bit more room for my own ideas at work',sport:'to help the people I work with feel like a team'},
  company:{reading:'to find someone who’ll swap favourite books with me',sport:'to get a few friends together for a regular kickabout',
    art:'to find someone to sketch with down by the water',care:'to check in on friends before they have to ask'},
  health:{reading:'to keep getting out to the library on my own',art:'to keep making time for drawing, even on difficult days',
    sport:'to get back to regular walks at my own pace',care:'to accept a little help and still do my bit for others'}
};

export function startStory(G,n){
  const d=n.development,p=n.persona;
  const voice=d?.outgoing??(n.life.extro??.5)*100;
  return {since:G.day,age:n.age,day:G.day,topics:{},last:{},changes:[],chapters:{},
    before:{want:p.want,worry:p.worry,values:p.values},interest:d?.lead||null,
    initialVoice:voice,voice,careful:d?.careful??(n.traits?.includes('frugal')?65:35),
    reader:n.life.reader,baseReader:d?.reader??n.life.reader,assigned:d?.assigned,focus:null};
}

// Only credit a kind of experience once a day. A life event has more staying
// power than a routine encounter, but cannot rewrite a person on the spot.
export function notice(G,n,s,kind,key,text,major=false){
  if(!priorities[key]||s.last[kind]===G.day)return;
  s.last[kind]=G.day;
  const t=s.topics[key]??={strength:0,pending:0,count:0};
  const connection=key===s.interest||n.persona.values?.split(' and ').includes(priorities[key].value);
  const response=(.88+(G.seed(n.id+'|response|'+key)%25)/100)*(connection?1.18:1);
  const routine={shift:.72,chat:.85,meal:1.1,play:.9,home:1,practice:1.7};
  const amount=major?12:routine[kind]??2.3;
  t.pending=Math.min(20,t.pending+amount*response*(major?1:Math.min(1,28/G.s.rate)));
  const note={day:G.day,age:n.age,text,kind};
  if(['youngCare','childcare','visit'].includes(kind)&&s.caring?.day!==G.day){
    s.caring={...note,count:(s.caring?.count||0)+1};
  }
  if(kind==='scarcity'){
    s.hardship=note;
    if(n.age>=18)s.careful=clamp(s.careful+(100-s.careful)*.085*Math.min(1,28/G.s.rate));
  }
  if(!t.latest||t.latest.day!==G.day)t.count++;
  t.latest=note;
  if(major)t.milestone=note;
  if(!t.first)t.first=note;
}

function change(G,n,s,key,field,value,evidence){
  const p=n.persona;
  if(!value||p[field]===value)return;
  const point={day:G.day,age:n.age,key,field,from:p[field],to:value,evidence};
  p[field]=value;
  logChange(s,point);
  if(field==='want')G.soc?.U.remember(n.id,'I realised I wanted '+value+'.',
    {kind:'reflection',priority:'high',about:[],valence:.35});
}

export function logChange(s,point){
  s.changes.unshift(point);s.changes.length=Math.min(12,s.changes.length);
  // Keep an early turning point from each period even after the recent list rolls over.
  const age=point.age;
  const chapter=age<13?'school':age<18?'teens':age<30?'startingOut':age<50?'middle':age<66?'maturity':'later';
  if(!s.chapters[chapter]||s.chapters[chapter].field!=='want'&&point.field==='want')s.chapters[chapter]=point;
}

function practise(n,s,key){
  s.interest=key;
  const skill=interests[key],L=n.life;
  const hobby=key==='sport'&&n.age>30?'park':skill.hobby;
  L.hobbies=[hobby,...(L.hobbies||[]).filter(k=>k!==hobby&&k!==s.assigned)].slice(0,4);
  s.assigned=hobby;
  L.reader=key==='reading'?.9:(s.baseReader??L.reader);
  const traits=(n.traits||[]).filter(x=>x!==s.learned);
  s.learned=null;
  if(!traits.includes(skill.trait)){
    traits.push(skill.trait);s.learned=skill.trait;
  }
  n.traits=n.persona.traits=traits;
}

export function reflect(G,n,s){
  if(s.day>=G.day)return;
  const dt=G.day-s.day;
  s.day=G.day;
  const pace=Math.min(1,28/G.s.rate);
  const candidates=[];
  for(const [key,t] of Object.entries(s.topics)){
    // No credit for skipped days of work or imagined visits. Deliberately
    // let one event take several separate reflections to sink in.
    const gain=Math.min(t.pending,2.6*Math.max(.4,pace));
    t.pending-=gain;
    t.strength=Math.min(32,t.strength*Math.pow(.945,dt*pace)+gain);
    if((t.strength<.15&&!t.pending)||(key==='work'&&n.jobKey==='retired')||(key==='study'&&n.jobKey!=='student')){
      delete s.topics[key];continue;
    }
    // Leaving school preserves the archive. A playground conversation on
    // its own cannot become a new adult ambition on the eighteenth birthday.
    if(n.age<18||t.latest.age>=18||key==='study'||t.milestone)candidates.push([key,t]);
  }
  if(s.leftSchool&&G.day-s.leftSchool.day>=2&&afterSchool[n.persona.worry]){
    change(G,n,s,'study','worry',afterSchool[n.persona.worry],s.leftSchool);
    return;
  }
  if(!candidates.length)return;
  candidates.sort((a,b)=>b[1].strength-a[1].strength);
  const [key,t]=candidates[0],topic=priorities[key];
  const evidence=t.milestone&&t.milestone.day>=t.latest.day-3?t.milestone:t.latest;
  const held=s.topics[s.focus]?.strength??0;
  if(t.strength<4||s.focus&&s.focus!==key&&t.strength<held+2)return;
  const adult=n.age>=18;
  const ageOfIdea=G.day-t.first.day;
  const concern=key==='company'&&s.voice<35?'finding someone I can talk to without feeling on show':
    key==='work'&&s.voice<35?'speaking up when I have an idea':
    key==='family'&&s.careful>=60?'making sure there’s enough to go round':
    key==='renewal'&&s.voice<35?'how to give my days some structure':topic.worry;
  if(!adult){
    // The school system owns interests and goals. Worries can still change
    // through repeated experiences, without assigning a new secret or past.
    if(n.age>=10&&t.strength>=6&&ageOfIdea>=2&&s.worry!==key){
      s.worry=key;change(G,n,s,key,'worry',concern,evidence);
    }
    return;
  }
  if(n.development?.graduated===G.day)return;
  if(s.worry!==key&&ageOfIdea>=2){
    s.worry=key;change(G,n,s,key,'worry',concern,evidence);
    return;
  }
  const inherited=t.first.age<18&&key!=='study'&&n.development?.graduated!=null;
  if(t.strength<8||ageOfIdea<4||(inherited&&G.day-n.development.graduated<4))return;
  if(s.focus!==key){
    s.focus=key;
    const hope=hopes[key]?.[s.interest||inclination(n)]||topic.want;
    change(G,n,s,key,'want',hope,evidence);
    return;
  }
  if(t.count<3||t.strength<11||ageOfIdea<6)return;
  if(keys.includes(key)&&s.interest!==key)practise(n,s,key);
  const direction={company:18,care:8,family:4,reading:-8,art:-4,loss:-10}[key]||0;
  s.voice=clamp(s.voice+(s.initialVoice+direction-s.voice)*.04*pace);
  if(key==='security')s.careful=clamp(s.careful+(1-s.careful/100)*3*pace);
  else s.careful+=((n.development?.careful??35)-s.careful)*.015*pace;
  const first=n.persona.values?.split(' and ')[0];
  if(first&&first!==topic.value&&t.strength>=15&&ageOfIdea>=9)
    change(G,n,s,key,'values',first+' and '+topic.value,evidence);
}

export function currentPriority(n){
  return n.lifeStory?.interest||n.development?.lead;
}

export function goalBias(n,id){
  const mood=priorities[n.lifeStory?.focus],interest=priorities[currentPriority(n)];
  const home=Object.values(n.development?.homeValues||{}).some(key=>priorities[key]?.goals.includes(id));
  return mood?.goals.includes(id)?1.9:interest?.goals.includes(id)?1.75:home?1.3:1;
}
