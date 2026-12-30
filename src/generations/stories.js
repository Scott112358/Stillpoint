import { startStory,notice,reflect,logChange,priorities } from './priorities.js';

const activity={
  reading:'reading','reading in bed':'reading',painting:'art',sketching:'art',
  'playing football':'sport','working out':'sport','out for a run':'sport',baking:'care'
};
const ambition={
  book:'reading',instrument:'art',paint:'art',bake:'care',volunteer:'care',fit:'sport',bike:'sport',
  stall:'work',shop:'work',promotion:'work',newjob:'work',friend:'company',project:'company',
  love:'company',quiz:'company',dog:'care',dry:'health'
};
const live=n=>n?.role==='townsfolk'&&n.life&&!n.life.dead&&!n.despawned;
const family=(n,id)=>n.kin.partner===id||['parents','children','siblings','grandchildren','grandparents'].some(k=>n.kin[k]?.includes(id));

export function createStories(G){
  const {bus,lives,minds}=G.ctx;
  const baseline=new WeakMap();
  function attach(n,s){
    if(!baseline.has(n))baseline.set(n,{extro:n.life.extro,reader:n.life.reader,social:n.life.social,
      outlook:n.life.outlook,hobbies:n.life.hobbies?.slice()});
    n.lifeStory=s;
    return s;
  }
  function story(n){
    return n.lifeStory||attach(n,G.person(n).story??=startStory(G,n));
  }
  function note(n,kind,key,text,major=false){
    if(live(n))notice(G,n,story(n),kind,key,text,major);
  }
  function shared(n,e){
    // Childhood's own scores still govern school years. Carry the evidence
    // forward without ever adding adult events to a closed school record.
    const topic={scarcity:'security',hospital:'health',loss:'loss',home:'family',care:'family',
      play:'company',chat:'company',book:'reading',setback:'study',milestone:e.interest}[e.kind];
    if(topic)note(n,e.kind,topic,e.text,e.major);
  }
  function milestone(e){
    const [a,b]=e.ids.map(G.get);
    switch(e.kind){
      case 'career':
        if(a?.jobKey==='student'){
          note(a,'college','study','I started college.',true);
          if(live(a))story(a).leftSchool={day:G.day,age:a.age,text:'I left school and started college.'};
        }
        else if(a?.age>=18)note(a,'job','work','I started work as '+a.job+'.',true);
        break;
      case 'retirement': note(a,'retirement','renewal',e.text,true);break;
      case 'birth': {
        const baby=G.s.young.find(x=>x.id===e.ids[0]);if(!baby)break;
        for(const id of baby.parents)note(G.get(id),'parent','family',baby.first+' joined our family.',true);
        for(const id of baby.grandparents)note(G.get(id),'grandparent','family',baby.first+' became my grandchild.',true);
        break;
      }
      case 'home': case 'wedding':
        for(const id of e.ids)note(G.get(id),e.kind,'family',e.text,true);
        break;
      case 'care':
        note(a,'visit','care',e.text);note(b,'help','health',e.text);break;
      case 'review': note(b,'review','health','I had help with my mobility at St Agnes.');break;
      case 'farewell':
        if(!a)break;
        for(const n of G.people())if(n.age>=18&&(family(n,a.id)||n.friends?.includes(a)))
          note(n,'loss','loss',a.name+' died.',true);
        break;
    }
  }
  function dinner(n,mates){
    const m=mates.find(x=>family(n,x.id))||mates[0];
    if(m)note(n,'meal',family(n,m.id)?'family':'company','I shared dinner with '+m.first+'.');
  }
  function chat(n,m){
    if(!live(n)||!m?.life||m.life.dead||(n.rel?.get(m.id)?.aff??0)<0)return;
    note(n,'chat',family(n,m.id)?'family':'company','I talked to '+m.name+'.');
  }
  function refresh(n,s){
    if(n.age>=18){
      n.life.extro=s.voice/100;
      if(s.reader!=null)n.life.reader=s.reader;
      if(s.assigned&&!n.life.hobbies?.includes(s.assigned)){
        n.life.hobbies=[s.assigned,...(n.life.hobbies||[])].slice(0,4);
      }
      if(n.persona.social)n.life.social=n.persona.social;
      if(n.persona.outlook)n.life.outlook=n.persona.outlook;
    }
    minds?.refreshPersona?.(n);
    lives.refreshInterests?.(n);
  }
  function advance(n,old){
    if(!live(n))return;
    const s=story(n);
    if(n.age>=18&&G.hour>=7&&G.hour<23&&s.last.practice!==G.day&&!n.life.hospital&&!n.life.collapsed){
      const block=lives.currentBlock?.(n);
      const act=block?.kind==='home'?n.life.status?.activity:block?.kind==='leisure'||block?.kind==='stroll'?block.act:null;
      if(activity[act]&&(G.at(n,block.place)||n.at===block.place&&n.settled))
        note(n,'practice',activity[act],'I spent time '+act+'.');
    }
    if(s.day===G.day&&old===n.age)return;
    const d=n.development;
    if(d&&old<18){
      s.interest=d.lead;s.voice=d.outgoing;s.careful=d.careful;
      s.assigned=d.assigned;s.reader=n.life.reader;
    }
    if(old<18&&n.age>=18){
      s.initialVoice=s.voice;
      s.baseReader=d?.reader??n.life.reader;
    }
    if(!s.leftSchool&&n.age>=18&&d?.graduated)
      s.leftSchool={day:d.graduated,age:18,text:'My school days were behind me.'};
    const previous=s.changes[0],interest=s.interest,social=n.persona.social;
    reflect(G,n,s);
    if(n.age>=18){
      if(interest!==s.interest)s.reader=n.life.reader;
      if(s.voice>=74&&s.voice>s.initialVoice)n.persona.social='extrovert';
      else if(s.voice<=29&&s.voice<s.initialVoice)n.persona.social='introvert';
      else if(s.voice>=35&&s.voice<=67&&Math.abs(s.voice-s.initialVoice)>3)n.persona.social='ambivert';
      n.life.extro=s.voice/100;
    }
    if(previous!==s.changes[0]||interest!==s.interest||old!==n.age||social!==n.persona.social)refresh(n,s);
  }
  function childhoodChange(n,d,prior){
    if(!live(n))return;
    const s=story(n);
    s.interest=d.lead;
    const evidence=d.turn||d.moments[0];
    if(!evidence)return;
    for(const field of ['want','values'])if(prior[field]&&prior[field]!==n.persona[field]){
      logChange(s,{age:n.age,day:G.day,field,key:d.lead||'security',from:prior[field],to:n.persona[field],evidence});
    }
  }
  function reset(){
    for(const n of G.people()){
      if(baseline.has(n))Object.assign(n.life,baseline.get(n));
      baseline.delete(n);delete n.lifeStory;
    }
  }
  function restore(){
    for(const n of G.people()){
      if(!live(n))continue;
      const d=G.s.people[n.id];
      if(d?.story)refresh(n,attach(n,d.story));
      else if(d?.childhood&&n.age>=18)refresh(n,story(n));
    }
  }
  bus.on('lives:shiftEnd',e=>{
    const n=G.get(e.npc);
    if(!live(n)||!(e.hours>=2)||n.life.today?.sick||n.jobKey==='retired')return;
    if(n.jobKey==='student')note(n,'shift','study','I put in a day at college.');
    else if(n.age>=18)note(n,'shift','work','I finished a shift as '+n.job+'.');
  });
  bus.on('lives:promoted',e=>note(G.get(e.npc),'promotion','work','I was promoted to '+e.title+'.',true));
  bus.on('lives:hired',e=>{
    const n=G.get(e.npc);if(n)note(n,'job',e.volunteer?'care':'work','I took on a role as '+n.job+'.',true);
  });
  bus.on('library:published',e=>note(G.get(e.author),'publish','reading','My book went on the library shelves.',true));
  bus.on('econ:cantAfford',e=>note(G.get(e.npc),'scarcity','security','I couldn’t afford the shopping.'));
  function goal(n,e){
    const key=ambition[e.id];if(!key||!e.result)return;
    const text=e.text?.startsWith(n.name+' ')?'I'+e.text.slice(n.name.length).split(' (')[0]:null;
    if(text)note(n,'ambition',key,text.slice(0,130)+'.',e.result==='done');
  }
  return {note,shared,milestone,dinner,chat,advance,childhoodChange,reset,restore,goal};
}

export function storyFact(n,cue){
  const s=n.lifeStory;if(!s||n.age<18)return '';
  const point=s.changes.find(x=>x.field==='want');
  const f=priorities[s.focus];
  const lines=[];
  if(f)lines.push('What matters now: '+f.label+'.');
  if(n.development?.graduated)lines.push('Treat details from school and any childhood confidences as memories.');
  if(point&&point.to===n.persona.want)lines.push('What led to this, at age '+point.evidence.age+': '+point.evidence.text);
  if(/\b(used to|changed|younger|growing up|life story)\b/i.test(cue)&&point?.from)
    lines.push('A previous wish, not necessarily achieved: '+point.from+'.');
  return lines.join(' ');
}
