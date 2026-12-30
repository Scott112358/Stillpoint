import test from 'node:test';
import assert from 'node:assert/strict';
import {init} from '../src/generations/index.js';
import {emptyKin,farewell} from '../src/generations/roster.js';
import {goalBias,currentPriority} from '../src/generations/priorities.js';
import {makeRng} from '../src/core/rng.js';
import {JOBS} from '../src/npc/jobs.js';
import {personaCard,speech} from '../src/npc/persona.js';

function setup(age=36){
  const bus=new Map(),emit=(key,e)=>bus.get(key)?.(e),memories=new Map();
  const time={day:1,hour:10,get worldSeconds(){return (this.day-1)*86400+this.hour*3600;}};
  function resident(id,age,key){
    const name=id+' Dale',job=JOBS[key].label,traits=['gentle'];
    return {id,first:id,surname:'Dale',name,role:'townsfolk',age,sex:'f',home:'cottage',jobKey:key,job,
      traits,look:{},kin:emptyKin(),friends:[],rel:new Map(),at:'cottage',inside:true,
      life:{reader:.4,hobbies:['crosswords'],today:{},extro:.5,fitness:.8,happy:.7,health:.9,conditions:[],carerTurns:0},
      needs:{energy:.8,stress:.1},persona:{name,age,job,traits,first:id,surname:'Dale',values:'fairness and fun',
        social:'ambivert',outlook:'curious',style:age<13?'kid':'welsh',worry:age<13?'spelling tests':'the sea wall',
        secret:'keeps a journal nobody has seen',want:'to find a real fossil on the beach',backstory:'I grew up by the pier.'}};
  }
  const a=resident('Sam',age,age<11?'child':age<17?'pupil':age<21?'student':age>=66?'retired':'office');
  const b=resident('Kit',37,'teacher'),other=resident('Eve',39,'doctor');
  a.kin.siblings=[b.id];b.kin.siblings=[a.id];other.home='hill';
  const list=[a,b,other];
  const ctx={time,rng:makeRng(1),layout:{},bus:{on:(k,f)=>bus.set(k,f),emit},
    minds:{refreshPersona:n=>memories.set(n.id,structuredClone(n.persona))},
    npcs:{list,get:id=>list.find(x=>x.id===id),replan(){},despawn:id=>list.splice(list.findIndex(x=>x.id===id),1)},
    econ:{refreshRoster(){},account:()=>({balance:100}),bequeath(){}},
    lives:{transition(n,key){n.jobKey=key;n.persona.job=n.job=JOBS[key].label;},refreshRoster(){},
      currentBlock:n=>n.block,staff:()=>[b],mortality:n=>n.life.dead=true,divert(){},admit(n,reason){n.life.hospital={reason};}},
    wellbeing:{appearance:{refresh(){}}}};
  const G=init(ctx);
  G.setRate(28);G.update();
  const day=(count=1)=>{for(let i=0;i<count;i++){time.day++;G.update();}};
  const birthday=age=>{G.person(a).born=G.s.years-age+1/G.s.rate;day();};
  return {G,a,b,other,day,birthday,ctx,emit,memories};
}

test('birthdays keep secrets, outlook, backstory and wishes while school worries mature in context',()=>{
  const {a,G,birthday,day}=setup(12);
  const {secret,want,outlook,worry,backstory}=a.persona;
  birthday(13);assert.equal(a.persona.worry,worry);assert.equal(a.persona.want,want);
  birthday(17);assert.equal(a.persona.worry,worry);
  birthday(18);assert.equal(a.persona.worry,worry);assert.equal(a.persona.want,want);
  day();assert.match(a.persona.worry,/words wrong/);
  assert.equal(a.lifeStory.changes[0].from,worry);
  assert.match(a.lifeStory.changes[0].evidence.text,/college/);
  assert.match(personaCard(a.persona),/remembered from age 12/);
  const archived=structuredClone(a.development);
  for(const age of [21,37,55,66,75]){
    birthday(age);
    assert.equal(a.persona.secret,secret);assert.equal(a.persona.backstory,backstory);
    assert.equal(a.persona.outlook,outlook);assert.deepEqual(a.development,archived);
  }
  assert.equal(a.jobKey,'retired');assert.doesNotMatch(speech(a.persona),/teenage/);
  assert.match(G.fact(a),/YOUR CHILDHOOD/);
});

test('a graduation record and a private history survive repeated adult experiences and restoration',()=>{
  const {G,a,day,birthday,ctx,emit,memories}=setup(12);
  for(let i=0;i<9;i++){emit('library:read',{reader:a.id,title:'Salt'});day();}
  assert.equal(a.development.lead,'reading');
  birthday(18);
  const archive=structuredClone(a.development);
  a.block={kind:'leisure',place:'promenade',act:'painting'};a.at='promenade';
  for(let i=0;i<30;i++)day();
  assert.equal(currentPriority(a),'art');
  assert.equal(a.life.hobbies[0],'painting');assert.ok(a.traits.includes('dreamy'));
  assert.equal(goalBias(a,'paint'),1.9);
  assert.deepEqual(a.development,archive);
  const save=JSON.parse(JSON.stringify(G.serialize())),before=JSON.stringify(a.lifeStory);
  a.block=null;day(6);
  ctx.time.day=save.state.day;G.load(save);emit('game:loaded');
  assert.equal(JSON.stringify(a.lifeStory),before);
  assert.equal(a.lifeStory,G.person(a).story);
  assert.equal(a.persona.want,memories.get(a.id).want);
  assert.equal(a.life.hobbies[0],'painting');
  assert.equal(a.development.lead,'reading');assert.equal(currentPriority(a),'art');
  assert.match(G.fact(a),/You were drawn to stories/);
});

test('a single promotion settles over several days and cannot overwrite values, even at slow speed',()=>{
  for(const speed of [7,28,365]){
    const {a,day,G,emit,ctx}=setup();G.setRate(speed);
    const original={...a.persona};
    const promote=()=>emit('lives:promoted',{npc:a.id,title:'team leader'});
    promote();promote();const t=a.lifeStory.topics.work;
    assert.equal(t.count,1);assert.equal(t.strength,0);
    ctx.time.hold=true;G.update();assert.equal(t.strength,0);ctx.time.hold=false;
    day();assert.equal(a.persona.want,original.want);assert.equal(a.persona.worry,original.worry);
    day(14);assert.notEqual(a.persona.want,original.want);assert.notEqual(a.persona.worry,original.worry);
    assert.equal(a.persona.values,original.values);assert.equal(a.persona.style,'welsh');
    assert.equal(a.lifeStory.focus,'work');
    assert.ok(a.lifeStory.changes[0].day>a.lifeStory.changes[1].day);
    assert.match(G.fact(a,'What changed?'),/team leader/);
    assert.doesNotMatch(G.fact(a),/journal/);
  }
});

test('daily choices and finances respond to real experience without inventing memories for other adults',()=>{
  const {a,b,other,day,emit}=setup();
  const first=other.persona.want;
  for(let i=0;i<26;i++){
    emit('lives:wentWithout',{npc:a.id,meal:'lunch'});
    emit('library:read',{reader:b.id,title:'Shorelines'});
    day();
  }
  assert.equal(a.lifeStory.focus,'security');assert.ok(a.lifeStory.careful>=60);
  assert.equal(b.lifeStory.focus,'reading');assert.equal(b.life.hobbies[0],'reading');
  assert.notEqual(a.persona.values,b.persona.values);assert.equal(other.persona.want,first);
  assert.equal(other.development,undefined);assert.equal(other.lifeStory.changes.length,0);
  assert.ok(goalBias(a,'promotion')>goalBias(b,'promotion'));
});

test('parents and grandparents remember a birth, the attending doctor is not a relative',()=>{
  const {a,b,other,G}=setup();
  const baby={id:'baby',first:'Pip',parents:[a.id],grandparents:[b.id]};
  G.s.young.push(baby);
  G.record('birth','Pip was born.',[baby.id,a.id,b.id,other.id],'hospital');
  assert.match(a.lifeStory.topics.family.latest.text,/Pip joined/);
  assert.match(b.lifeStory.topics.family.latest.text,/grandchild/);
  assert.equal(other.lifeStory.topics.family,undefined);
});

test('family care and loss affect different people, with a legacy in the register',()=>{
  const {a,b,other,G,day,emit}=setup(75);
  for(let i=0;i<10;i++){
    G.record('care','Kit brought supper to Sam.',[b.id,a.id],a.home);day();
  }
  assert.equal(a.lifeStory.focus,'health');assert.equal(b.lifeStory.focus,'care');
  assert.equal(other.lifeStory.focus,null);
  farewell(G,a,'old age');
  assert.equal(G.s.memorial[0].legacy.want,a.persona.want);
  assert.equal(G.s.people[a.id],undefined);
  assert.match(b.lifeStory.topics.loss.latest.text,/Sam Dale died/);
  assert.equal(other.lifeStory.topics.loss,undefined);
  emit('library:read',{reader:a.id,title:'Late callback'});
  assert.equal(G.s.people[a.id],undefined);
});

test('retirement changes routines immediately but people carry different pastimes into their plans',()=>{
  const result=[];
  for(const hobby of ['painting','reading']){
    const {a,day,birthday}=setup(64);a.life.hobbies=[hobby];
    const before=a.persona.want;
    birthday(66);
    assert.equal(a.jobKey,'retired');assert.equal(a.persona.want,before);
    day(6);
    assert.equal(a.lifeStory.focus,'renewal');
    result.push(a.persona.want);
  }
  assert.notEqual(result[0],result[1]);
});

test('an older save begins with the actual adult and no fabricated childhood or unseen shifts',()=>{
  const {a,G,day,ctx,emit}=setup(42);
  const before=G.serialize();delete before.state.people[a.id].story;
  for(let i=0;i<32;i++){emit('library:read',{reader:a.id,title:'Low Tide'});day();}
  assert.ok(a.lifeStory.changes.length);
  ctx.time.day=before.state.day;G.load(before);emit('game:loaded');G.update();
  assert.equal(a.development,undefined);
  assert.equal(a.lifeStory.changes.length,0);assert.equal(a.persona.want,before.roster[0].persona.want);
  assert.equal(a.life.extro,.5);
  day(40);assert.equal(a.lifeStory.changes.length,0);
});

test('recent stories and the earlier turning points remain bounded over decades',()=>{
  const {a,G,day,emit}=setup(21);G.setRate(7);
  for(let i=0;i<14;i++){
    for(let j=0;j<23;j++){
      if(i%2)emit('library:read',{reader:a.id,title:'Stories'});
      else emit('lives:wentWithout',{npc:a.id,meal:'dinner'});
      day();
    }
  }
  assert.ok(a.age>=66);assert.ok(a.lifeStory.changes.length<=12);
  assert.ok(Object.keys(a.lifeStory.chapters).length>=3);
  assert.ok(Object.values(a.lifeStory.chapters).some(c=>c.age<30));
  assert.ok(JSON.stringify(a.lifeStory).length<13500);
});
