import { begin, experience, mature, growUp, express, inclination, favourite, keys } from './development.js';

// The class shares a brief. Each pupil decides which part to take on.
const projects=[
  ['Harbour day','I wrote a tale about a missing boat.','I worked out a route for the rowing race.','I drew the boats at low tide.','I made a list of things to pack for the lifeboat crew.'],
  ['School fair','I wrote clues for a treasure hunt.','I planned an obstacle course.','I drew the posters for the stalls.','I planned a quiet corner for anyone who needs a break.'],
  ['Our village','I made up a legend about the town clock.','I mapped a running trail round the pond.','I drew our street from memory.','I marked the places you can get help on our map.'],
  ['A day at the beach','I wrote a poem about the tide.','I made up a relay game with shells.','I drew the patterns the waves leave.','I designed a sign to help people spot the safe places to swim.']
];
const together={
  reading:'made up a story',sport:'played a running game',art:'drew cartoons',care:'made sure nobody was left out'
};
const home={
  reading:'talked about stories',sport:'planned a kickabout',art:'swapped drawing ideas',care:'talked about helping out'
};
const activities={
  reading:['reading','I found a quiet spot to read.'],'playing football':['sport','I practised football in the park.'],
  sketching:['art','I filled a page of my sketchbook.'],painting:['art','I painted by the sea.'],
  baking:['care','I did some baking at home.'],'reading stories':['reading','I read a story at home.']
};

export function createChildhood(G){
  const {bus}=G.ctx;
  const pupil=n=>n?.life&&!n.life.dead&&n.age>=5&&n.age<18;
  const previous=new WeakMap();
  const name=(n,m)=>n.name===m.name?m.first+' (aged '+m.age+')':n.first===m.first?m.name:m.first;
  function capture(n){
    if(!previous.has(n))previous.set(n,{extro:n.life.extro,reader:n.life.reader,social:n.life.social,
      outlook:n.life.outlook,hobbies:n.life.hobbies?.slice()});
  }
  function profile(n){
    const record=G.person(n);
    if(!pupil(n))return record.childhood;
    if(!record.childhood){
      capture(n);
      record.childhood=begin(G,n);
    }
    return record.childhood;
  }
  function apply(n,d){
    capture(n);
    const prior={want:n.persona.want,values:n.persona.values};
    express(G,n,d);
    if(prior.want!==n.persona.want||prior.values!==n.persona.values)G.stories.childhoodChange(n,d,prior);
  }
  function learn(n,e){
    if(!pupil(n)){
      if(n?.age>=18)G.stories.shared(n,e);
      return;
    }
    const d=profile(n);
    if(experience(G,n,d,e)){
      apply(n,d);
      G.stories.shared(n,e);
    }
  }
  function choice(n,d,topic){
    const seed=G.seed(n.id+'/'+topic+'/'+G.day);
    // Sometimes try a new role regardless of aptitude.
    if(seed%4===0)return keys[Math.floor(seed/4)%keys.length];
    const weight=k=>d.score[k]**2;
    let ticket=(seed%997)/997*keys.reduce((sum,k)=>sum+weight(k),0);
    return keys.find(k=>(ticket-=weight(k))<0)||favourite(d);
  }
  function lesson(n,teacher){
    const d=profile(n);
    if(d.last.lesson===G.day)return;
    const project=projects[G.day%projects.length],k=choice(n,d,'school');
    const boost=G.bonds.school.lesson(n,teacher,k,project[0],project[1+keys.indexOf(k)]);
    learn(n,{kind:'lesson',place:'school',who:teacher.id,teacher:teacher.name,interest:k,gain:7+boost,
      text:project[1+keys.indexOf(k)],topic:project[0]});
    if(d.last.lesson===G.day)G.ctx.bus?.emit?.('school:lesson',{pupil:n.id,teacher:teacher.id,enjoyed:boost>1});
  }
  function play(a,b){
    const k=choice(a,profile(a),'yard');
    for(const [n,other] of [[a,b],[b,a]]){
      const close=n.rel?.get(other.id)?.aff>=25;
      learn(n,{kind:'play',who:other.id,place:'school',interest:k,gain:close?5:3,
        voice:close?2:profile(n).initialVoice<35?-1:1,text:name(n,other)+' and I '+together[k]+' at break.'});
    }
    G.bonds.school.play(a,b,profile(a).friend.text,profile(b).friend.text);
  }
  function school(){
    if(G.hour<9.25||G.hour>=12.75)return;
    const pupils=G.people().filter(n=>pupil(n)&&n.age<17&&!n.life.hospital&&!n.life.collapsed&&
      (!n.plan||G.ctx.lives.currentBlock(n)?.kind==='school')&&
      ['child','pupil'].includes(n.jobKey)&&G.at(n,'school'));
    if(!pupils.length)return;
    const teachers=G.ctx.lives.staff?.('school')?.filter(t=>['teacher','headteacher'].includes(t.jobKey)&&
      !t.life?.dead&&!t.life?.hospital&&G.at(t,'school'))||[];
    if(G.hour<12){
      if(teachers?.length)for(const n of pupils){
        const homeRoom=n.spot?.room;
        const local=homeRoom&&teachers.find(t=>t.spot?.room===homeRoom);
        lesson(n,local||G.pick(teachers,n.id+'class'+G.day));
      }
      return;
    }
    const waiting=pupils.filter(n=>profile(n).last.play!==G.day&&profile(n).last.break!==G.day);
    const rank=n=>G.seed('break'+n.id+'/'+G.day);
    waiting.sort((a,b)=>rank(a)-rank(b));
    while(waiting.length>1){
      const a=waiting.shift();
      const b=G.bonds.school.choose(a,waiting,rank(a),teachers.length>0);
      if(!b)continue;
      waiting.splice(waiting.indexOf(b),1);
      profile(a).last.break=profile(b).last.break=G.day;
      if(!G.bonds.school.dispute(a,b,pupils,teachers))play(a,b);
    }
  }
  // The teacher shares materials from the reception desk. Each pupil
  // chooses whether to use them, independently of their normal lesson.
  function workshop(group, teacher, interest, text) {
    let joined = 0;
    for (const n of group) {
      if (!pupil(n) || n.age >= 17 || n.life.hospital || !G.at(n,'school')) continue;
      const d = profile(n);
      if (d.last.workshop === G.day || choice(n,d,'workshop') !== interest) continue;
      learn(n,{kind:'workshop', place:'school', who:teacher.id, teacher:teacher.name,
        topic:'Class workshop', interest, gain:5, text});
      joined++;
    }
    return joined;
  }
  function advance(n,old){
    if(n.life.dead||n.age>=18&&old>=18)return;
    const d=profile(n);
    if(!d)return;
    mature(n,d);
    n.persona.age=n.age;
    if(n.age!==old)growUp(G,n,d,old);
    else apply(n,d);
    if(!pupil(n)||n.life.hospital||n.life.collapsed||d.last.practice===G.day)return;
    const block=G.ctx.lives.currentBlock?.(n);
    if(!block)return;
    const outside=['park','promenade'].includes(block.place)&&n.at===block.place&&n.settled;
    if(!outside&&!G.at(n,block.place))return;
    const activity=activities[block.kind==='home'?n.life.status?.activity:block.act];
    if(activity)learn(n,{kind:'practice',interest:activity[0],place:block.place,gain:4,text:activity[1]});
  }
  function dinner(n,mates){
    if(!n?.life||n.life.wentWithout||!G.at(n,n.home))return;
    const others=mates.filter(m=>!m.life.wentWithout&&G.at(m,n.home));
    if(!others.length)return;
    G.bonds.home.dinner(n,others);
    if(!pupil(n)){G.stories.dinner(n,others);return;}
    const m=G.pick(others,n.id+'/dinner/'+G.day),d=profile(n);
    const k=G.seed(n.id+'listen'+G.day)%2&&inclination(m)||choice(n,d,'table');
    learn(n,{kind:'home',who:m.id,interest:k,gain:3,voice:d.initialVoice<35?.3:1,
      text:'At dinner '+name(n,m)+' and I '+home[k]+'.'});
    if(d.shortages&&G.day>d.last.scarcity&&(!d.last.support||d.last.support<d.last.scarcity)){
      learn(n,{kind:'support',who:m.id,budget:-4,text:'We had enough for dinner together again.'});
    }
  }
  function scarcity(n,what){
    if(!pupil(n)){G.stories.note(n,'scarcity','security',what);return;}
    const d=profile(n),share=favourite(d)==='care'||d.original.includes('generous');
    learn(n,{kind:'scarcity',interest:share?'care':undefined,budget:share?5:13,major:!d.shortages,
      text:what+(share?' I wanted to share what we had.':' I started thinking about saving up.')});
  }
  function infant(b,carer,short){
    const d=b.childhood??=begin(G,b);
    mature(b,d);
    if(short.length)experience(G,b,d,{kind:'scarcity',voice:-1,text:'There was a shortage of '+short.join(' and ')+'.'});
    else if(carer){
      G.stories.note(carer,'youngCare',b.parents.includes(carer.id)?'family':'care','I looked after '+b.first+'.');
      let k;
      if(b.age>=3&&b.care.endsWith('read a story')){
        k=G.seed(b.id+'home'+G.day)%3===0&&inclination(carer)||choice(b,d,'nursery');
        b.care=carer.first+({reading:' read a story',sport:' played catch',art:' drew pictures',care:' practised tidying up'})[k]+' with '+b.first;
      }
      experience(G,b,d,{kind:'care',who:carer.id,voice:.3,interest:k,gain:2,text:b.care+'.'});
    }
  }
  function enrol(n,b){
    if(b.childhood){
      const d=b.childhood;
      d.original=[...(n.traits||n.persona.traits)];d.reader=n.life.reader;d.values=n.persona.values;d.age=n.age;
      G.person(n).childhood=d;
    }
    apply(n,profile(n));
  }
  bus.on('lives:wentWithout',e=>scarcity(G.get(e.npc),'I missed '+e.meal+'.'));
  bus.on('econ:arrears',e=>{
    for(const n of G.people())if(n.home===e.householdId)scarcity(n,'We fell behind on the bills.');
  });
  bus.on('library:read',e=>learn(G.get(e.reader),{kind:'book',interest:'reading',gain:10,
    place:'library',text:'I read “'+String(e.title).slice(0,65)+'”.'}));
  bus.on('street:lesson',e=>{
    const child=G.get(e.child);
    if(pupil(child))learn(child,{...e,kind:'street',gain:4,voice:1});
  });
  bus.on('lives:childcare',e=>{
    const m=G.get(e.carer);
    if(m&&G.get(e.child))G.stories.note(m,'childcare','care','I made time to look after '+G.get(e.child).first+'.');
    if(m)learn(G.get(e.child),{kind:'care',who:m.id,voice:1,text:m.first+' made time to look after me.'});
  });
  bus.on('npc:chat',({a,b,lines,source})=>{
    if(!(lines?.length>=2))return;
    G.bonds.chat(a,b,source);
    for(const [n,m] of [[a,b],[b,a]]){
      if(!pupil(n)){if(n?.age>=18)G.stories.chat(n,m);continue;}
      if(!m?.life||m.life.dead)continue;
      const liked=(n.rel?.get(m.id)?.aff??0)>=0;
      learn(n,{kind:'chat',who:m.id,voice:liked?1.5:-3,interest:liked?inclination(m):undefined,
        gain:2,text:'I talked to '+name(n,m)+(liked?'.':'. We don’t get on.')});
    }
  });
  bus.on('lives:ambition',e=>{
    const n=G.get(e.npc);
    if(!pupil(n)){if(n?.age>=18)G.stories.goal(n,e);return;}
    if(!e.result)return;
    const won=e.result==='done',friend=profile(n).friend;
    const supported=friend&&n.friends?.some(f=>f.id===friend.who);
    const k={fit:'sport',bike:'sport',friend:'care',dog:'care',book:'reading',instrument:'art',bake:'care'}[e.id];
    const text=e.text?.startsWith(n.name+' ')?'I'+e.text.slice(n.name.length).split(' (')[0]:null;
    if(text)learn(n,{kind:won?'milestone':'setback',major:true,interest:won?k:undefined,gain:12,
      voice:won?9:supported?-2:-7,text:text.replace(/[.!?]+$/,'')+'.'});
  });
  bus.on('lives:admitted',e=>learn(G.get(e.npc),{kind:'hospital',major:true,voice:-4,
    interest:'care',place:'hospital',text:'I had to stay at St Agnes. I remember being looked after.'}));
  bus.on('generations:farewell',({ids})=>{
    const lost=G.get(ids[0]);if(!lost)return;
    G.bonds.loss(lost);
    for(const n of G.people())if(pupil(n)&&[...n.kin.parents,...n.kin.siblings,...n.kin.grandparents,...(n.friends||[]).map(f=>f.id)].includes(lost.id)){
      const k=favourite(profile(n));
      learn(n,{kind:'loss',major:true,who:lost.id,voice:-9,interest:k,gain:8,
        text:'When '+lost.first+' died, '+({art:'drawing',reading:'stories',sport:'going for a run',care:'looking after others'})[k]+' helped me.'});
    }
  });
  function reset(){
    for(const n of G.people()){
      if(previous.has(n))Object.assign(n.life,previous.get(n));
      previous.delete(n);
      delete n.development;delete n.developmentKey;
    }
  }
  function restore(){
    for(const n of G.people()){
      const d=G.s.people[n.id]?.childhood;
      if(d&&n.age>=18){n.development=d;continue;}
      if(d){
        // Other systems (including the saved mind) can load after the census.
        delete n.developmentKey;
        apply(n,d);
      }
    }
  }
  return {advance,school,workshop,dinner,infant,enrol,reset,restore,learn};
}
