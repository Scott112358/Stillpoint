import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import { init,ageLabel } from '../src/generations/index.js';
import { emptyKin, farewell, homePlaces, moveTogether } from '../src/generations/roster.js';
import { JOBS } from '../src/npc/jobs.js';
import { makePlan } from '../src/npc/schedule.js';
import { GOODS, SHOPS } from '../src/econ/catalog.js';

function village(){
  const hooks={},events=[],visits=[],sales=[],gifts=[],list=[];
  const time={worldSeconds:11*3600,get hour(){return this.worldSeconds%86400/3600;},get day(){return Math.floor(this.worldSeconds/86400)+1;}};
  const spawn=s=>{
    const first=s.first||s.persona?.first||s.id,surname=s.surname||'Salt';
    const n={role:'townsfolk',name:first+' '+surname,first,surname,persona:{first,surname,name:first+' '+surname,age:s.age,traits:[]},
      life:{health:.9,happy:.8,fitness:.6,conditions:[],today:{},carerTurns:0},friends:[],rel:new Map(),kin:emptyKin(),
      needs:{energy:.7,stress:.1},look:{skin:'#f3cfb2'},jobKey:'office',job:'office worker',home:'cottages',inside:true,at:'cottages',...s};
    list.push(n);return n;
  };
  const a=spawn({id:'a',first:'Anne',sex:'f',age:28}),b=spawn({id:'b',first:'Ben',sex:'m',age:30});
  a.kin.partner=b.id;b.kin.partner=a.id;
  const nan=spawn({id:'nan',sex:'f',age:83,jobKey:'retired',home:'flat'});
  nan.kin.children.push('a');a.kin.parents.push('nan');
  const dr=spawn({id:'dr',age:40,sex:'f',jobKey:'doctor',home:'other'});
  const ctx={time,rng:makeRng(52),layout:{},bus:{emit:(type,e)=>{events.push([type,e]);hooks[type]?.(e);},on:(type,fn)=>hooks[type]=fn},
    npcs:{list,get:id=>list.find(n=>n.id===id),spawn,despawn:id=>list.splice(list.findIndex(n=>n.id===id),1),replan(){}},
    wellbeing:{appearance:{refresh(){}}},player:{inventory:{remove:id=>!!gifts.splice(gifts.indexOf(id),gifts.includes(id)?1:0).length}},
    econ:{refreshRoster(){},account:()=>({balance:150}),buy:(...args)=>{sales.push(args);return {ok:true};},bequeath:(n,x)=>events.push(['estate',n.id,x?.id])},
    lives:{refreshRoster(){},transition(n,k){n.jobKey=k;n.job=JOBS[k].label;},admit(n,reason){n.life.hospital={day:time.day,reason};},
      mortality:n=>n.life.dead=true,divert:(...args)=>visits.push(args),staff:()=>[dr]}};
  const G=init(ctx);G.setRate(7);G.update();
  const step=(days,h=11)=>{time.worldSeconds=(time.day-1+days)*86400+h*3600;G.update();};
  const start=()=>{farewell(G,nan,'old age');step(1);step(1);return G.s.expecting[0];};
  const birth=()=>{start();step(6);step(0,13);return G.s.young[0];};
  return {a,b,nan,dr,ctx,G,events,step,start,birth,visits,sales,gifts};
}

test('loading another village restores its population ceiling, vacant places and shift offsets',()=>{
  const {G,a,nan}=village();
  const cap=G.cap;
  farewell(G,nan,'old age');
  a.rotaOff=3;
  const save=G.serialize();
  G.cap=149;a.rotaOff=5;
  G.load(save);
  assert.equal(G.cap,cap);
  assert.equal(G.occupied(),cap-1);
  assert.equal(G.get(a.id).rotaOff,3);
  delete save.capacity;
  G.cap=99;G.load(save,cap);
  assert.equal(G.cap,cap);
  assert.equal(G.occupied(),cap-1);
});

test('families leave room for children at crowded addresses even before school enrolment',()=>{
  const {G,ctx,a,b,dr,step,nan}=village();
  for(let i=0;i<3;i++)ctx.npcs.spawn({id:'lodger'+i,age:31,home:a.home});
  G.cap=G.occupied();
  farewell(G,nan,'old age');
  step(1);step(1);
  assert.equal(homePlaces(G).get(a.home),5);
  assert.equal(G.s.expecting.length,0);
  dr.home='flat';
  G.get('lodger0').home='flat';
  step(1);
  assert.equal(G.s.expecting.length,1);
  assert.equal(homePlaces(G).get(a.home),5);
  dr.kin.partner='lodger1';
  G.get('lodger1').kin.partner=dr.id;
  moveTogether(G,dr,G.get('lodger1'));
  assert.equal(dr.home,'flat');
  assert.equal(G.get('lodger1').home,'flat');
  assert.equal(homePlaces(G).get(a.home),4);
});

test('full census, frozen time and a reserved place exchanged for a birth',()=>{
  const {G,step,ctx,nan}=village();
  for(let i=0;i<4;i++)step(1);
  assert.equal(G.s.expecting.length,0);
  ctx.time.paused=true;const years=G.s.years;G.update();assert.equal(G.s.years,years);ctx.time.paused=false;
  farewell(G,nan,'old age');
  step(1);step(1);
  assert.equal(G.s.expecting.length,1);assert.equal(G.occupied(),G.cap);
  step(6);assert.equal(G.s.young.length,0);
  step(0,13);assert.equal(G.s.young.length,1);assert.equal(G.occupied(),G.cap);
  assert.equal(G.s.expecting.length,0);
});

test('antenatal care needs actual attendance and a clinician, labour and postnatal care use the ward',()=>{
  const {a,ctx,G,step,start,visits}=village();
  const p=start();step(2);
  assert.equal(a.bump,1);assert.equal(p.visits.length,0);
  assert.ok(visits.some(([id,v])=>id===a.id&&v.reason==='antenatal'));
  const staff=ctx.lives.staff;ctx.lives.staff=()=>[];
  a.at='hospital';step(0,12);assert.equal(p.visits.length,0);
  ctx.lives.staff=staff;step(0,13);assert.equal(p.visits.length,1);
  step(1);assert.equal(a.bump,2);step(2);assert.equal(a.bump,3);
  assert.deepEqual(p.visits.map(x=>x.label),['booking appointment','scan','final check']);
  step(1);assert.match(a.life.hospital.reason,/labour/);
  step(0,13);assert.match(a.life.hospital.reason,/postnatal/);
  assert.equal(a.bump,0);assert.equal(G.s.young[0].id,a.caringFor.id);
  assert.equal(G.s.young[0].feeds,1);
});

test('households purchase supplies, use them once per care slot, and gifts really leave the bag',()=>{
  const {birth,G,step,gifts,sales}=village(),baby=birth();
  for(const id of ['formula','nappies']){
    assert.ok(GOODS[id] && SHOPS.supermarket.items.some(x=>x[0]===id));
    assert.ok(sales.find(x=>x[2]===id));
    const count=baby[id];assert.equal(G.give(baby.id,id),false);
    gifts.push(id);assert.equal(G.give(baby.id,id),true);assert.equal(gifts.length,0);
    assert.ok(baby[id]>count);
  }
  step(0,14);assert.equal(baby.feeds,1);
  step(0,19);assert.equal(baby.feeds,2);
  assert.equal(baby.changes,2);
});

test('family facts and stale live dialogue use the same child after birth',()=>{
  const {a,G,birth}=village(),b=birth();
  const out={say:'We haven’t chosen a name yet.',remember:'Undecided',ai:true};
  G.dialogue(a,'What did you name the little one?',out);
  assert.ok(out.say.includes(b.first));assert.equal(out.remember,null);
  assert.ok(G.fact(a).includes(b.first));assert.doesNotMatch(G.fact(a),/weeks pregnant/);
  const no={say:'I’d rather not say.',ai:true};G.dialogue(a,'What did you name the baby?',no);
  assert.equal(no.say,'I’d rather not say.');
});

test('a saved child grows into the same pupil, student, employee and retiree',()=>{
  const {G,step,birth,a,b,ctx}=village(),original=G.serialize(),baby=birth();
  const checkpoint=G.serialize(),t=ctx.time.worldSeconds;
  step(35);
  const x=G.get(baby.id);assert.equal(x.age,5);assert.equal(x.jobKey,'child');assert.deepEqual(x.kin.parents,[a.id,b.id]);
  assert.equal(x.rel.get(a.id).kind,'family');assert.equal(G.s.young.length,0);
  const school=G.serialize();
  G.load(original);assert.equal(G.get(baby.id),undefined);assert.ok(G.get('nan'));
  G.load(checkpoint);ctx.time.worldSeconds=t;G.update();assert.equal(G.s.young[0].first,baby.first);
  G.load(school);ctx.time.worldSeconds=t+35*86400;G.update();
  const pupil=G.get(baby.id);assert.equal(pupil.name,x.name);
  step(42);assert.equal(pupil.jobKey,'pupil');
  step(42);assert.equal(pupil.jobKey,'student');
  step(28);assert.ok(JOBS[pupil.jobKey].shift);assert.notEqual(pupil.jobKey,'student');
  step(315);assert.equal(pupil.jobKey,'retired');assert.ok(G.occupied()<=G.cap);
});

test('care requires a visit, missed support can lead to a medical admission, and an estate passes on',()=>{
  const {a,nan,G,step,events}=village();
  nan.life.fitness=.1;nan.life.conditions=['arthritis','heart trouble','asthma'];nan.life.health=.65;
  step(1);assert.equal(G.person(nan).helper,a.id);
  step(0,17);assert.equal(G.person(nan).lastHelp,undefined);
  a.at=nan.home;nan.at=nan.home;step(0,18);
  assert.equal(G.person(nan).lastHelp,G.day);assert.equal(a.life.carerTurns,1);
  G.person(nan).unmet=3;step(1);
  assert.match(nan.life.hospital.reason,/Frailty/);assert.equal(G.person(nan).treated,G.day);
  G.person(nan).lifespan=80;step(1);assert.equal(G.get(nan.id),undefined);
  assert.ok(events.some(e=>e[0]==='estate'&&e[2]===a.id));assert.equal(G.s.memorial[0].name,nan.name);
});

test('family members grow up, marry and have children of their own without losing grandparents',()=>{
  const {G,ctx,birth,step,dr,a,b}=village();
  const baby=birth();
  step(35);step(112);
  const grown=G.get(baby.id);
  assert.equal(grown.age,21);
  // Model the wedding event emitted after both partners actually attend Clock Square.
  dr.age=31;G.person(dr).born=G.s.years-31;
  dr.sex=grown.sex==='m'?'f':'m';
  grown.kin.partner=dr.id;dr.kin.partner=grown.id;
  ctx.bus.emit('society:event',{kind:'wedding',npcs:[grown.id,dr.id]});
  assert.equal(dr.home,grown.home);
  const seed=G.seed;
  G.seed=k=>k.startsWith('family:')?1:seed(k);
  farewell(G,a,'illness');
  step(1);step(1);step(6);
  // If the doctor is the mother, the duty team has to take over.
  step(0,17);
  const second=G.s.young[0];
  assert.ok(second.parents.includes(grown.id));
  assert.ok(second.grandparents.includes(a.id));
  assert.ok(b.kin.grandchildren.includes(second.id));
  assert.equal(G.occupied(),G.cap);
  step(35);
  assert.equal(G.get(second.id).rel.get(b.id).kind,'family');
});

test('calendar switches have no retrospective effect and previous saves retain the original clock',()=>{
  const {G,a,step,ctx}=village();
  step(7);
  const age=a.bioAge;
  G.setRate(28);step(0,12);assert.equal(a.bioAge,age);
  G.setRate(0);assert.equal(G.s.rate,28);
  step(28);assert.equal(a.bioAge,age+1);
  G.load(null);ctx.bus.emit('game:loaded');assert.equal(G.s.rate,365);
  assert.equal(a.age,28);
  assert.equal(ageLabel(1/7),'1 month old');
});

test('in the absence of a clinician the duty team covers a delayed birth, once',()=>{
  const {G,ctx,start,step}=village();
  start();ctx.lives.staff=()=>[];step(6);
  step(0,13);assert.equal(G.s.young.length,0);
  step(0,17);assert.equal(G.s.young.length,1);
  step(0,18);assert.equal(G.s.events.filter(e=>e.kind==='birth').length,1);
  assert.equal(G.occupied(),G.cap);
});

test('adoptive parents reserve the same single place and never enter labour',()=>{
  const {G,a,b,step,start}=village();
  b.sex='f';
  const p=start();assert.equal(p.mother,undefined);
  step(4);assert.equal(a.bump+b.bump,0);assert.equal(G.occupied(),G.cap);
  step(2);
  const baby=G.s.young[0];
  assert.equal(baby.adopted,true);assert.equal(G.s.expecting.length,0);
  assert.ok(a.kin.children.includes(baby.id)&&b.kin.children.includes(baby.id));
  assert.ok(!a.life.hospital&&!b.life.hospital);
});

test('a household without money gets help after repeated missed care, not unlimited free stock',()=>{
  const {G,birth,ctx,step}=village();
  ctx.econ.buy=()=>({ok:false,reason:'cannot afford'});
  const baby=birth();baby.formula=0;baby.nappies=0;
  step(0,19);assert.equal(baby.formula,0);assert.equal(baby.missed,1);
  step(1,2);assert.equal(baby.missed,2);
  step(0,8);assert.equal(baby.missed,0);
  assert.equal(baby.formula,4);assert.equal(baby.nappies,4);
  assert.equal(G.s.events.filter(e=>e.kind==='support').length,1);
});

test('rebuilding a carer’s day preserves the pram walk and keeps them home in the rain',()=>{
  const {b}=village();
  b.life.today={caring:'baby',youngCare:{home:b.home,walk:true}};
  const plan=rain=>makePlan(makeRng(17),b,{weekdayIdx:2,rain});
  const dry=plan(false);
  assert.ok(dry.some(x=>x.kind==='stroll'&&x.s===14&&x.act==='pram'));
  assert.ok(dry.some(x=>x.kind==='home'&&x.s===15.5&&x.act==='childcare'));
  assert.ok(!plan(true).some(x=>x.kind==='stroll'));
});
