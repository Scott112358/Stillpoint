import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { init } from '../src/generations/index.js';
import { emptyKin, farewell } from '../src/generations/roster.js';
import { makeRng } from '../src/core/rng.js';
import { makeU } from '../src/town/util.js';
import { Society } from '../src/town/society.js';
import { Gatherings } from '../src/town/gatherings.js';
import { Attend } from '../src/town/attend.js';
import { Shoppers } from '../src/econ/shoppers.js';
import { goalBias } from '../src/generations/priorities.js';
import * as layout from '../src/core/layout.js';

function setup(){
  function person(id,age,jobKey,traits=[]){
    const name=id+' Vale';
    return {id,first:id,name,surname:'Vale',age,sex:'f',role:'townsfolk',home:'home',jobKey,job:jobKey,traits,
      persona:{name,age,traits,first:id,surname:'Vale',values:'family and honesty',want:'a dog'},
      at:'school',inside:true,look:{},rel:new Map(),friends:[],kin:emptyKin(),needs:{stress:.1,social:.3},
      life:{today:{},reader:.4,hobbies:[],health:1,happy:.6,fitness:1,conditions:[],extro:.5}};
  }
  const a=person('Jo',8,'child',['careful']),b=person('Izzy',10,'child',['proud','stubborn','generous']);
  const t=person('Pat',38,'teacher'),c=person('Mo',11,'pupil',['blunt']);
  c.home='flat';
  t.kin.children=[a.id,b.id];
  a.kin.parents=b.kin.parents=[t.id];
  a.kin.siblings=[b.id];b.kin.siblings=[a.id];
  const list=[a,b,t,c],time={day:1,hour:8,get worldSeconds(){return (this.day-1)*86400+this.hour*3600;}};
  const ctx={bus:new EventEmitter(),rng:makeRng(14),layout,time,world:{weather:'clear'},
    npcs:{list,get:id=>list.find(n=>n.id===id),despawn:id=>list.splice(list.findIndex(n=>n.id===id),1),replan(){}},
    lives:{staff:()=>[t],currentBlock:n=>n.block,transition:(n,k)=>n.jobKey=k,refreshRoster(){},mortality:n=>n.life.dead=true},
    econ:{account:()=>({balance:0}),refreshRoster(){},bequeath(){}},wellbeing:{appearance:{refresh(){}}}};
  const T=ctx.town={U:makeU(ctx),R:()=>.25};
  T.attend=new Attend(T);T.gatherings=new Gatherings(T);
  const s=T.society=new Society(T);
  const G=ctx.generations=init(ctx);
  const step=(day,hour=10)=>{time.day=day;time.hour=hour;G.update();};
  const reload=()=>{
    const save=JSON.parse(JSON.stringify({g:G.serialize(),s:s.serialize()}));
    for(const n of list)n.plan=[];
    G.load(save.g);s.load(save.s);ctx.bus.emit('game:loaded',{});
  };
  function tick(day,h){
    if(day!==time.day)for(const n of list){n.at=null;n.inside=false;n.plan=[];}
    time.day=day;time.hour=h;s.meetings.tick();
  }
  function arrive(n,place){n.position={...layout.placePos(place)};n.at=place;}
  function chat(a,b){ctx.bus.emit('npc:chat',{a,b,lines:['Hi','Hello']});}
  step(1,8);
  // Let the term begin just after everyone's birthday.
  for(const n of list)G.person(n).born=-n.age;
  return {G,ctx,s,a,b,c,t,step,reload,tick,arrive,chat};
}

function friends(){
  const f=setup(),{G,s,a,b,c,step}=f;
  b.at='home';
  s.U.bond(a.id,c.id,34);
  step(2,12);step(2,12.5);step(3,12);
  assert.equal(G.person(a).best,undefined);
  step(4,12);
  assert.equal(G.person(a).best,c.id);assert.equal(G.person(c).best,a.id);
  return f;
}

test('childhood best friends share a history, with their own ages, voices and original break',()=>{
  const {G,a,c,reload}=friends();
  assert.equal(G.bonds.get(a,c).days,3);
  const history=G.bonds.views(a);
  assert.equal(history.ties[0].age,8);assert.equal(G.bonds.views(c).ties[0].age,11);
  assert.ok(history.ties[0].moments.some(m=>m.text.startsWith('Mo and I')));
  assert.ok(G.bonds.views(c).ties[0].moments.some(m=>m.text.startsWith('Jo and I')));
  const out={};G.dialogue(c,'Who was your best friend at school?',out);
  assert.match(out.say,/Jo Vale/);
  assert.match(G.fact(a,'Tell me about your best friend'),/Mo Vale/);
  assert.equal(G.bonds.exchange(a,c),undefined);
  reload();assert.deepEqual(G.bonds.views(a),history);
});

test('a school friendship lasts to retirement, with actual overlapping attendance every Thursday',()=>{
  const {G,s,a,c,reload,tick,arrive,step}=friends();
  for(const [n,age] of [[a,78],[c,81]]){G.person(n).born=G.s.years-age;G.person(n).lifespan=93;}
  step(5,10);
  assert.equal(a.jobKey,'retired');assert.equal(c.jobKey,'retired');
  assert.match(G.bonds.exchange(a,c)[0][1],/at break/);
  assert.match(G.bonds.views(a).ties[0].plan,/Thursdays/);
  tick(11,7);const m=s.state.sessions[0];assert.equal(m.event,'reunion');
  tick(11,m.start-.45);assert.equal(m.routed.length,2);
  arrive(a,m.place);tick(11,m.start);tick(11,m.start+.25);
  assert.equal(G.bonds.get(a,c).ritual.meetings,0);
  arrive(c,m.place);tick(11,m.start+.3);tick(11,m.start+.42);
  assert.equal(G.bonds.get(a,c).ritual.meetings,0);
  reload();tick(11,m.start+.5);tick(11,m.start+.75);
  assert.equal(G.bonds.get(a,c).ritual.meetings,1);
  tick(18,7);const next=s.state.sessions[0];assert.equal(next.place,m.place);
  tick(18,next.start-.45);
  arrive(a,next.place);arrive(c,next.place);tick(18,next.start);tick(18,next.start+.2);
  assert.equal(G.bonds.get(a,c).ritual.meetings,2);
  assert.match(G.fact(c,'best friend'),/2 catch-ups/);
  assert.equal(G.bonds.views(a).ties[0].age,8);
  farewell(G,c,'old age');
  assert.equal(G.person(a).best,undefined);assert.match(G.fact(a,'best friend'),/died/);
  tick(25,7);assert.equal(s.state.sessions.length,0);
});

test('school routines, illness, commitments, a cancelled visit and rain give no reunion credit',()=>{
  const {G,ctx,s,a,c,tick}=friends();
  tick(11,7);assert.equal(s.state.sessions.length,0);
  a.age=c.age=42;
  a.life.today.sick=true;tick(18,7);assert.equal(s.state.sessions.length,0);
  a.life.today.sick=false;tick(25,6.5);
  a.plan=[{s:7,e:23,kind:'work'}];tick(25,7);
  assert.equal(s.state.sessions.length,0);
  ctx.world.weather='rain';tick(32,7);tick(32,12.75);
  assert.equal(s.state.sessions.length,0);
  ctx.world.weather='clear';tick(39,7);c.life.hospital={};tick(39,12.75);
  assert.equal(s.state.sessions.length,0);
  assert.equal(G.bonds.get(a,c).ritual.meetings,0);
});

test('only lessons actually attended can make a favourite teacher. The memory outlives the teacher',()=>{
  const {G,a,t,step}=setup();
  t.at='home';step(2);step(3);assert.equal(G.bonds.views(a).teacher,undefined);
  t.at='school';
  for(let d=4;d<=9;d++){step(d);step(d,11);}
  const r=G.bonds.views(a).teacher;
  assert.equal(r.lessons,6);assert.ok(r.turn.day>=6);
  farewell(G,t,'old age');
  const answer={};G.dialogue(a,'Who was your favourite teacher?',answer);
  assert.match(answer.say,/Pat Vale/);assert.match(G.fact(a,'Favourite teacher?'),/Pat Vale/);
  assert.equal(G.bonds.views(a).teacher.turn.text,answer.say);
});

test('exclusion needs a pattern, protection needs presence and repair takes more than an apology',()=>{
  const {G,a,b,c,t,step,s}=setup();
  const ordinary=G.seed;
  G.seed=k=>/break|sorry|peace/.test(String(k))?0:ordinary(k);
  const school=G.bonds.school;
  s.U.bond(c.id,a.id,-8);
  const incident=()=>school.dispute(c,a,[a,b,c],[t]);
  assert.equal(incident(),true);
  const p=G.bonds.get(c,a);
  assert.equal(p.hurt.kind,'rivalry');
  step(2,9);incident();
  assert.equal(p.hurt.kind,'bullying');
  assert.ok(G.bonds.get(b,a).protection);
  assert.ok(a.development.outgoing<50);
  assert.ok(b.development.times.care);
  assert.match(G.fact(a,'Who bullied you?'),/kept leaving me out/);
  step(3,9);incident();assert.ok(p.apology);assert.ok(p.hurt);
  step(4,9);incident();step(5,9);incident();assert.ok(p.hurt);
  step(6,9);incident();assert.ok(p.peace);assert.equal(p.hurt,undefined);
  assert.ok(p.notes.find(m=>m.kind==='bullying'));
});

test('different children can adopt and resist the same parent’s lived experience of hardship',()=>{
  const {G,a,b,t,ctx,step,reload}=setup();
  const seed=G.seed;
  G.seed=k=>String(k).startsWith('example/')?30:seed(k);
  a.at=b.at=t.at='home';
  for(let i=1;i<=9;i++){
    step(i,8);
    ctx.bus.emit('lives:wentWithout',{npc:t.id,meal:'lunch'});
    ctx.bus.emit('lives:wentWithout',{npc:t.id,meal:'lunch'});
  }
  assert.ok(t.lifeStory.careful>60);
  assert.equal(G.bonds.views(a).examples.length,0);
  for(let d=10;d<=21;d++){
    step(d,18);G.childhood.dinner(t,[a,b]);G.childhood.dinner(t,[a,b]);
  }
  const r=G.bonds.views(a).examples[0],x=G.bonds.views(b).examples[0];
  assert.equal(r.follows,true);assert.equal(x.follows,false);
  assert.equal(r.days,12);assert.equal(x.days,12);assert.equal(r.source.text,'I missed lunch.');
  assert.ok(a.development.careful>60);assert.ok(b.development.careful<25);
  assert.match(G.fact(b,'How do you feel about money?'),/every penny/);
  assert.match(G.fact(b,'How do you feel about money?'),/at age 38.*I missed lunch.*pushed back/);
  const request={say:'Sorry, I can’t.'};
  G.dialogue(a,'Can you lend me some money?',request);
  assert.equal(request.say,'Sorry, I can’t.');
  const live={ai:true,say:'Mum missed lunch when she was little. I don’t feel the same.',
    remember:'She went without when she was a child.'};
  G.dialogue(b,'What did you learn about money at home?',live);
  assert.equal(live.say,'Mum missed lunch when she was 38. I don’t feel the same.');
  assert.equal(live.remember,'She went without when she was 38.');
  live.remember='Mum told me she missed lunch as a kid.';
  G.dialogue(b,'Did your mum talk to you about money?',live);
  assert.equal(live.remember,'Mum told me she missed lunch at age 38.');
  reload();assert.deepEqual(G.bonds.views(a).examples[0],r);
  const shop=new Shoppers({supply:{item:()=>({price:1.2,base:1})},moneyNeed:()=>.7,buy:()=>({ok:true})},()=>.75);
  assert.equal(shop.buy(a,'cafe','cake',1,{optional:true}).ok,false);
  assert.equal(shop.buy(b,'cafe','cake',1,{optional:true}).ok,true);
  assert.ok(goalBias(a,'promotion')>goalBias(b,'promotion'));
  assert.ok(goalBias(b,'friend')>goalBias(a,'friend'));
});

test('evenings at home teach real habits. A child who is away learns nothing from that evening',()=>{
  const {G,a,b,t,c,step,ctx}=setup();
  for(const n of [a,b,t]){n.at='home';n.block={kind:'home',place:'home'};}
  b.at='school';
  for(let d=1;d<=12;d++){
    step(d,9);
    ctx.bus.emit('lives:shiftEnd',{npc:t.id,hours:5});
    step(d,17);step(d,18);step(d,19);
  }
  const work=G.bonds.views(a).examples.find(x=>x.topic==='work');
  assert.ok(work);assert.equal(work.days,9);
  assert.equal(G.bonds.views(b).examples.length,0);
  assert.equal(G.bonds.views(c).examples.length,0);
  b.at='home';
  for(let d=13;d<=28;d++){
    step(d,9);G.record('care','Pat brought supper to Mo.',[t.id,c.id],c.home);step(d,18);
  }
  assert.ok(G.bonds.views(a).examples.find(x=>x.topic==='care'));
  assert.ok(G.bonds.views(b).examples.find(x=>x.topic==='care'));
  assert.equal(G.bonds.views(b).examples.find(x=>x.topic==='care').follows,undefined);
  assert.equal(b.development.homeValues?.care,undefined);
  assert.ok(a.development.homeValues.care);
});

test('support is not invented for absent relatives or teachers and an old save starts without a backstory',()=>{
  const {G,a,b,c,step,ctx}=setup();
  const old=G.serialize();
  b.at='home';G.seed=()=>0;
  G.bonds.school.dispute(c,a,[c,a],[]);step(2,8);
  G.bonds.school.dispute(c,a,[c,a],[]);
  assert.equal(G.bonds.get(c,a).hurt.kind,'bullying');
  assert.equal(G.bonds.get(c,a).supported,false);
  assert.equal(G.bonds.get(a,b),undefined);
  G.load(old);ctx.bus.emit('game:loaded',{});
  assert.equal(G.bonds.views(a).ties.length,0);
  assert.equal(G.bonds.views(a).teacher,undefined);
  assert.equal(G.bonds.views(a).examples.length,0);
});

test('a financial lesson can reach a grandchild without claiming their parent went hungry',()=>{
  const {G,a,t,c,ctx,step}=setup();
  const seed=G.seed;
  G.seed=k=>String(k).startsWith('example/')?60:seed(k);
  a.at=t.at='home';
  for(let d=2;d<=20;d++){
    step(d,18);
    if(d<10)ctx.bus.emit('lives:wentWithout',{npc:t.id,meal:'dinner'});
    G.childhood.dinner(a,[t]);
  }
  assert.ok(a.development.careful>=60);
  G.person(a).born=G.s.years-33;
  step(21,8);
  const archive=structuredClone(a.development);
  assert.equal(archive.age,18);
  assert.equal(a.lifeStory.hardship,undefined);
  assert.ok(a.lifeStory.careful>=60);
  c.kin.parents=[a.id];a.kin.children=[c.id];c.home=c.at=a.at=a.home;
  for(let d=22;d<=34;d++){step(d,18);G.childhood.dinner(c,[a]);}
  const example=G.bonds.views(c).examples.find(x=>x.topic==='money');
  assert.equal(example.id,a.id);
  assert.match(example.turn.text,/learnt to put money aside at home/);
  assert.doesNotMatch(example.turn.text,/remembers going without/);
  assert.equal(c.development.shortages,undefined);
  assert.deepEqual(a.development,archive);
});

test('a genuine disagreement can interrupt an old friendship without erasing its beginning',()=>{
  const {G,a,c,s}=friends();
  const pair=G.bonds.get(a,c);
  const first=pair.first;
  s.U.bond(a.id,c.id,-75);
  G.seed=()=>0;
  assert.equal(G.bonds.school.dispute(a,c,[a,c],[]),true);
  assert.equal(pair.hurt.kind,'rivalry');
  assert.equal(G.person(c).best,undefined);assert.equal(G.person(a).best,undefined);
  assert.equal(pair.ritual,undefined);
  assert.ok(G.bonds.views(a).ties[0].moments.some(x=>x.kind==='best'));
  assert.deepEqual(pair.first,first);
});

test('an overlooked sibling can stay hurt for decades, then gradually make peace after losing a parent',()=>{
  const {G,a,b,t,step,chat,s}=setup();
  const seed=G.seed;
  G.seed=k=>/leftout|sorry|peace/.test(String(k))?0:seed(k);
  G.bonds.home.attention(t,a,[a,b]);
  step(2,9);G.bonds.home.attention(t,a,[a,b]);
  const p=G.bonds.get(a,b);
  assert.equal(p.hurt.kind,'jealousy');
  for(const [n,age] of [[a,55],[b,57]])G.person(n).born=G.s.years-age;
  G.person(t).born=G.s.years-84;G.person(t).lifespan=92;
  step(3,9);assert.ok(p.hurt);assert.equal(p.peace,undefined);
  const prior=s.U.aff(a.id,b.id);
  farewell(G,t,'old age');
  assert.ok(p.grief);assert.equal(p.comfort,undefined);assert.equal(s.U.aff(a.id,b.id),prior);
  step(4,9);chat(a,b);chat(a,b);
  assert.ok(p.comfort);assert.ok(p.apology);assert.ok(p.hurt);
  step(5,9);chat(a,b);
  assert.equal(p.hurt,undefined);assert.ok(p.peace);assert.ok(s.U.aff(a.id,b.id)>prior);
  assert.match(G.fact(a,'What happened with your sibling?'),/made peace/);
});
