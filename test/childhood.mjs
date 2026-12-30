import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/generations/index.js';
import { emptyKin } from '../src/generations/roster.js';
import { preferredJob, experience, interests } from '../src/generations/development.js';
import { makePlan } from '../src/npc/schedule.js';
import { distinctChildName } from '../src/npc/persona.js';
import { makeRng } from '../src/core/rng.js';

function village(variant=21){
  const time={day:1,hour:10,get worldSeconds(){return (this.day-1)*86400+this.hour*3600;}};
  const hooks={},messages=[],relations=[],files=new Map();
  function person(id,age,jobKey,first=id){
    const traits=['curious'],name=first+' Salt';
    return {id,role:'townsfolk',name,first,surname:'Salt',home:'home',age,jobKey,at:'school',inside:true,
      life:{extro:.5,hobbies:[],reader:.3,health:1,happy:.7,today:{}},friends:[],kin:emptyKin(),rel:new Map(),
      persona:{traits,age,name,first,surname:'Salt',want:'a puppy',values:'family and honesty',style:'kid'},
      look:{},needs:{money:.4,stress:.1,hunger:.5,energy:.8},traits};
  }
  const a=person('a',10,'child','Sam'),b=person('b',9,'child','Ellie'),adult=person('p',38,'teacher','Anne');
  adult.kin.children=['a','b'];
  for(const [x,y] of [[a,b],[b,a]]){x.kin.siblings=[y.id];x.kin.parents=['p'];}
  const list=[a,b,adult];
  const ctx={time,rng:makeRng(11),layout:{},bus:{on:(k,fn)=>hooks[k]=fn,emit:(k,e)=>hooks[k]?.(e)},
    minds:{refreshPersona:n=>files.set(n.id,structuredClone(n.persona))},
    npcs:{list,get:id=>list.find(n=>n.id===id),replan(){}},wellbeing:{appearance:{refresh(){}}},
    town:{society:{state:{variant},U:{remember:(...msg)=>messages.push(msg),bond:(...args)=>relations.push(args)},syncFriends(){},record(){}}},
    econ:{refreshRoster(){},account:()=>({balance:0})},lives:{refreshRoster(){},transition:(n,k)=>n.jobKey=k,
      currentBlock:n=>n.block,staff:()=>adult.at==='school'?[adult]:[]}};
  const G=init(ctx);
  const step=(day,hour=10)=>{time.day=day;time.hour=hour;G.update();};
  const emit=(k,e)=>ctx.bus.emit(k,e);
  return {G,ctx,step,emit,a,b,adult,relations,messages,files};
}

test('one classroom, individual choices, attendance and a shared break with real ties',()=>{
  const {a,b,adult,step,relations}=village();
  adult.at='home';step(1);
  assert.equal(a.development.lessons,0);
  adult.at='school';b.at='home';step(1,11);
  assert.equal(a.development.lessons,1);assert.equal(b.development.lessons,0);
  step(1,11.5);step(1,12.25);
  assert.equal(a.development.lessons,1);assert.equal(relations.length,0);
  b.at='school';step(2,10);
  assert.equal(a.development.lesson.topic,b.development.lesson.topic);
  assert.equal(a.development.lesson.who,adult.id);
  step(2,12.25);step(2,12.5);
  assert.equal(relations.length,1);
  assert.equal(a.development.friend.who,b.id);assert.equal(b.development.friend.who,a.id);
  assert.equal(a.development.friend.interest,b.development.friend.interest);
  b.life.hospital={};step(3,10);
  assert.equal(b.development.lessons,1);
});

test('same household and starting traits can diverge, repeatably within a village',()=>{
  function run(variant){
    const {a,b,step}=village(variant);
    for(let day=1;day<=20;day++){step(day);step(day,12.25);}
    assert.equal(a.home,b.home);assert.deepEqual(a.development.original,b.development.original);
    return [a,b].map(n=>[n.development.lead,n.development.score,n.persona.want,n.traits,n.development.outgoing]);
  }
  const first=run(21);
  assert.deepEqual(first,run(21));assert.notDeepEqual(first,run(77));
  assert.notDeepEqual(first[0][1],first[1][1]);
  assert.notEqual(first[0][2],first[1][2]);
});

test('different real pursuits can reverse an initial preference and change leisure and ambitions',()=>{
  const {a,b,step,emit,adult,G,files}=village();
  a.at=b.at=adult.at='home';step(1);
  for(let day=1;day<=14;day++){
    step(day);
    emit('library:read',{reader:'a',title:'Salt Marshes'});
    b.at='park';b.settled=true;b.block={kind:'leisure',act:'playing football',place:'park'};
    step(day,16);
  }
  assert.equal(a.development.lead,'reading');assert.equal(b.development.lead,'sport');
  assert.ok(a.life.hobbies.includes('reading'));assert.ok(b.life.hobbies.includes('football'));
  assert.ok(a.traits.includes('bookish'));assert.ok(b.traits.includes('sporty'));
  assert.match(G.fact(a),/Salt Marshes/);assert.doesNotMatch(G.fact(b),/Salt Marshes/);
  assert.notEqual(a.persona.values,b.persona.values);
  assert.equal(files.get(a.id).want,interests.reading.want);
  const plans=n=>Array.from({length:15},(_,i)=>makePlan(makeRng(i+1),n,{weekdayIdx:1,rain:false})).flat();
  assert.ok(plans(a).some(p=>p.act==='reading'&&p.place==='library'&&p.e<=17));
  assert.ok(plans(b).some(p=>p.act==='playing football'&&p.place==='park'));
  a.life.today.collected=adult.id;
  assert.ok(!plans(a).some(p=>p.act==='reading'&&p.s<16));
  for(let day=15;day<65;day++){
    a.block={kind:'home',place:'home',act:'sketching'};a.life.status={activity:'sketching'};step(day,16);
  }
  assert.equal(a.development.lead,'art');
  assert.equal(a.life.hobbies[0],'sketching');assert.ok(!a.traits.includes('bookish'));
  assert.equal(preferredJob(a.development,['nurse','baker']),'baker');
  assert.equal(preferredJob(a.development,['nurse']),undefined);
  assert.ok(a.development.moments.length<=10);
});

test('experienced hardship, recovery, conversations and loss leave personal traces',()=>{
  const {a,b,adult,step,emit,G}=village();
  a.at=b.at=adult.at='home';step(1);
  const saved=a.development.careful;
  emit('lives:wentWithout',{npc:'a',meal:'lunch'});
  emit('lives:wentWithout',{npc:'a',meal:'dinner'});
  assert.ok(a.development.careful>saved);assert.equal(a.development.shortages,1);
  assert.equal(b.development.shortages,undefined);
  emit('econ:arrears',{householdId:'home'});
  assert.equal(b.development.shortages,1);
  step(2,18);
  G.childhood.dinner(a,[adult]);
  assert.equal(a.development.home.who,adult.id);assert.equal(a.development.money.kind,'support');
  emit('npc:chat',{a,b,lines:['Hello']});assert.equal(a.development.company,0);
  emit('npc:chat',{a,b,lines:['Hello','Hi']});assert.equal(a.development.company,1);
  emit('generations:farewell',{ids:['p']});assert.equal(a.development.loss.who,'p');
  assert.ok(a.development.outgoing<50);
});

test('save slots keep childhood history separate, including after the transition to adulthood',()=>{
  const {a,step,emit,G,ctx}=village();
  const old=G.serialize();step(1);
  for(let i=1;i<=10;i++){step(i);emit('library:read',{reader:a.id,title:'The Pier'});}
  const child=G.serialize(),before=structuredClone(a.development);
  G.person(a).born=G.s.years-13;step(11);
  assert.equal(a.persona.style,'teen');assert.equal(a.persona.want,interests.reading.want);
  G.person(a).born=G.s.years-18;step(12);
  assert.equal(a.development.graduated,12);assert.equal(a.jobKey,'student');
  const grown=structuredClone(a.development);step(13);
  emit('library:read',{reader:a.id,title:'Book as adult'});
  assert.deepEqual(a.development,grown);assert.match(G.fact(a),/YOUR CHILDHOOD/);
  G.load(child);ctx.bus.emit('game:loaded');assert.deepEqual(a.development,before);
  assert.equal(a.life.extro,before.outgoing/100);
  G.load(old);assert.equal(a.development,undefined);assert.equal(a.life.extro,.5);
  assert.equal(a.persona.want,'a puppy');
});

test('early care follows the same child into school without first-person infant memories',()=>{
  const {G,adult,a}=village();
  const baby={id:'a',parents:['p'],age:.8,care:'Anne gave a bottle and changed a nappy'};
  G.childhood.infant(baby,adult,[]);G.childhood.infant(baby,adult,[]);
  assert.equal(baby.childhood.cared,1);
  a.age=5;G.childhood.enrol(a,baby);
  assert.equal(a.development.cared,1);assert.doesNotMatch(G.fact(a),/bottle/);
  for(let i=0;i<25;i++)experience(G,a,a.development,{kind:'event'+i,interest:'reading',text:'Event '+i});
  assert.equal(a.development.moments.length,10);
});

test('projects stay separate in live prompts, and the offline answer remembers the original teacher',()=>{
  const {G,a,adult,step}=village();
  step(1);
  const fair=a.development.lesson;
  step(2);step(3);step(4);
  const latest=a.development.lesson;
  adult.name='A new teacher';
  const prompt=G.fact(a,'What did you do for the school fair?');
  assert.match(prompt,/Anne Salt/);
  assert.ok(prompt.includes(fair.text));
  assert.ok(!prompt.includes(latest.text));
  assert.ok(G.fact(a,'What was your last school project?').includes(latest.text));
  const offline={say:'Hello'};
  G.dialogue(a,'Tell me about your school fair',offline);
  assert.ok(offline.say.includes(fair.text));
  const live={ai:true,say:'I’m busy.'};
  G.dialogue(a,'Tell me about your school fair',live);
  assert.equal(live.say,'I’m busy.');
  const unrelated={say:'Here by the sea.'};
  G.dialogue(a,'Tell me about our village',unrelated);
  assert.equal(unrelated.say,'Here by the sea.');
});

test('a teenage success builds confidence and a setback leaves a distinct trace',()=>{
  const {a,b,G,step,emit}=village();
  for(const n of [a,b])G.person(n).born=-15;
  step(1);
  emit('lives:ambition',{npc:'a',id:'bike',result:'done',text:'Sam Salt managed to save up for a new bike'});
  emit('lives:ambition',{npc:'b',id:'bike',result:'failed',text:'Ellie Salt tried and failed to save up for a new bike'});
  assert.ok(a.life.extro>b.life.extro);
  assert.equal(a.development.ambition.kind,'milestone');
  assert.equal(b.development.ambition.kind,'setback');
  assert.equal(a.development.ambition.interest,'sport');
});

test('generated names can avoid a sibling collision without consuming another random roll',()=>{
  const other={first:'Noah',surname:'Williams',name:'Noah Williams'};
  const child={...other};
  distinctChildName(child,'m',[other]);
  assert.notEqual(child.first,other.first);assert.equal(child.name,child.first+' Williams');
  assert.equal(other.name,'Noah Williams');
});

test('whole school careers at each calendar speed close once, with bounded histories and a choice of work',()=>{
  for(const rate of [7,28,365]){
    const {G,a,b,step,emit,adult}=village();
    G.setRate(rate);
    for(const n of [a,b]){n.age=5;G.person(n).born=-5;}
    for(let day=1;day<=rate*16+1;day++){
      const weekday=(day-1)%7;
      for(const n of [a,b,adult])n.at=weekday<5?'school':n.home;
      step(day,10);
      if(weekday<5)step(day,12.25);
      if(weekday===5)emit('library:read',{reader:a.id,title:'The Lighthouse'});
      for(const n of [a,b,adult])n.at=n.home;
      G.childhood.dinner(a,[adult,b]);G.childhood.dinner(b,[a,adult]);
    }
    for(const n of [a,b]){
      const d=n.development;
      assert.equal(n.age,21);assert.equal(d.graduated,13*rate+1);
      assert.ok(!['child','pupil','student'].includes(n.jobKey));
      assert.ok(d.lessons>0&&d.company>0&&d.lead);
      assert.ok(d.moments.length<=10&&d.projects.length<=4);
      assert.ok(Object.values(d.score).every(x=>x>0&&x<=100));
      assert.ok(JSON.stringify(d).length<10000);
    }
  }
});
