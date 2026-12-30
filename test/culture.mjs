import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { makeU } from '../src/town/util.js';
import { Gatherings } from '../src/town/gatherings.js';
import { Attend } from '../src/town/attend.js';
import { Society } from '../src/town/society.js';
import { chooseLeisure } from '../src/npc/schedule.js';

function setup() {
  const mem=[], time={day:1,hour:9,worldSeconds:32400};
  const list=['Jo','Sid','Ellie','Dot','Mo','Will','Tess'].map((id,i)=>({
    id,name:id,first:id,age:[63,37,10,48,32,33,9][i],role:'local',life:{extro:.6},
    kin:{parents:[],grandparents:[]},home:'house',rel:new Map(),traits:[],persona:{social:'extrovert'},
    plan:[],needs:{energy:.8,social:.2,stress:.2,hunger:.2},position:{x:0,z:0}
  }));
  const [gran,dad,kid]=list;
  dad.kin.parents=[gran.id];kid.kin.parents=[dad.id];kid.kin.grandparents=[gran.id];
  function friends(a,b) {
    a.rel.set(b.id,{aff:95,fam:.8});
    b.rel.set(a.id,{aff:95,fam:.8});
  }
  friends(gran,dad);friends(dad,kid);
  const ctx={time,layout,bus:new EventEmitter(),world:{weather:'clear'},
    npcs:{list,get:id=>list.find(n=>n.id===id)},minds:{add:(id,m)=>mem.push({id,...m})}};
  const T=ctx.town={U:makeU(ctx),R:()=>.1};
  T.attend=new Attend(T); T.gatherings=new Gatherings(T);
  const s=T.society=new Society(T), c=s.culture;
  const clock=(day,h=10)=>Object.assign(time,{day,hour:h,worldSeconds:T.U.at(day,h)});
  const night=day=>{clock(day,22);s.thoughts.tick();c.tick();};
  const teach=(n,topic='company')=>{
    s.thoughts.person(n.id).views[topic]={topic,strength:.94,day:1,approach:'share',
      text:'Something private.',evidence:[{root:'event-1',text:'Private details',hops:0}]};
  };
  return {ctx,T,s,c,clock,list,mem,teach,night,gran,dad,kid,friends};
}
test('family advice needs contact and their own reflection, survives a save and helps a lonely peer',()=>{
  const {s,c,teach,night,clock,gran,dad,kid,list,mem,ctx}=setup();
  s.state.variant=1; // Jo chooses to share on day one in this village.
  teach(gran);
  ctx.time.paused=true;c.meet(gran,dad);ctx.time.paused=false;
  assert.deepEqual(c.lessons(dad.id),[]);
  c.meet(gran,dad);
  assert.equal(c.lessons(dad.id)[0].status,'Thinking it over');
  assert.equal(c.preferences(dad.id).park,undefined);
  night(1);clock(2);
  c.meet(gran,dad);c.meet(dad,kid);
  assert.equal(s.thoughts.person(dad.id).inbox.length,0,'the same family story cannot count twice');
  assert.equal(s.thoughts.person(kid.id).inbox.length,1);
  assert.ok(mem.every(m=>!m.text.includes('Private details')));
  night(2);
  assert.deepEqual(c.lessons(kid.id)[0].family,['Jo','Sid','Ellie']);
  assert.equal(c.lessons(kid.id)[0].status,'Taken to heart');
  assert.ok(c.preferences(kid.id).park>1);
  s.load(JSON.parse(JSON.stringify(s.serialize())));
  clock(3);const peer=list.at(-1);
  c.meet(kid,peer);c.meet(kid,peer);
  assert.equal(peer.needs.social,.32);
  assert.equal(c.lessons(kid.id)[0].action.who,peer.id);
  night(7);
  assert.ok(c.lessons(kid.id)[0].confidence>=.42,'the habit can outlive the original enthusiasm');
  night(32);assert.deepEqual(c.lessons(kid.id),[]);
});
test('family membership is not enough, and an argument or reconsideration can change a mind',()=>{
  const {s,c,teach,night,clock,dad,kid}=setup();
  teach(dad);
  kid.rel.get(dad.id).aff=-20;
  c.meet(dad,kid);
  assert.deepEqual(c.lessons(kid.id),[]);
  kid.rel.get(dad.id).aff=80;
  c.meet(dad,kid);night(1);
  assert.equal(c.lessons(kid.id)[0].status,'Taken to heart');
  clock(2);
  s.ctx.minds.review=id=>id===kid.id?[{id:'row',m:{day:2,kind:'argument',priority:'high',text:'An argument',valence:-.9}}]:[];
  night(2);
  assert.equal(c.lessons(kid.id)[0].status,'Unconvinced');
  assert.equal(c.preferences(kid.id).park,undefined);
});
test('actual time at home is necessary, without sleep, private activity or a skipped supper',()=>{
  const {c,teach,clock,dad,kid}=setup();
  teach(dad,'care');
  for(const n of [dad,kid])Object.assign(n,{inside:true,at:n.home,settled:true,plan:[{kind:'home',place:n.home,s:0,e:24}]});
  const run=(from,count)=>{for(let i=0;i<count;i++){clock(1,from+i*121/3600);c.tick();}};
  run(9,1);run(15,3);
  assert.deepEqual(c.lessons(kid.id),[]);
  dad.life.acts=[{s:15,e:17,act:'in the shower'}];
  run(15.3,10);assert.deepEqual(c.lessons(kid.id),[]);
  dad.life.acts=[];run(17.1,6);
  assert.equal(c.lessons(kid.id)[0].topic,'care');
});
test('a place needs three independent accounts. Reputation can recover and later fade',()=>{
  const {ctx,c,clock,list,s}=setup(), r=c.reputation;
  const visit=n=>ctx.bus.emit('econ:soldOut',{placeId:'cafe',npc:n.id});
  for(let i=0;i<50;i++)visit(list[0]);
  ctx.bus.emit('econ:sale',{buyer:list[0].id,placeId:'cafe'});
  visit(list[1]);
  ctx.bus.emit('econ:sale',{buyer:list[2].id,placeId:'cafe',sim:true});
  assert.equal(r.summary('cafe'),null);
  visit(list[2]);
  assert.equal(r.summary('cafe').label,'Losing trust');
  assert.equal(c.preferences('Tess').cafe,undefined);
  assert.ok(c.preferences('Jo').cafe<1);
  for(let day=2;day<=5;day++) {
    clock(day);
    for(const n of list.slice(0,3))ctx.bus.emit('econ:sale',{buyer:n.id,placeId:'cafe'});
  }
  assert.equal(r.summary('cafe').label,'Well regarded');
  const restored=JSON.parse(JSON.stringify(s.serialize()));
  s.load(restored);assert.ok(c.preferences('Jo').cafe>1);
  clock(35);c.tick();
  assert.equal(r.list().length,0);
  assert.ok(c.data.annals.some(e=>e.text.includes('losing trust')));
  assert.ok(c.data.annals.some(e=>e.text.includes('well regarded')));
});
test('recommendations influence leisure, never create fake reviewers or spread indefinitely',()=>{
  const {c,ctx,list,friends,clock}=setup(), r=c.reputation, [a,b,d]=list;
  c.s.state.variant=1; // Jo recommends the library to Sid.
  friends(a,b);friends(b,d);
  ctx.bus.emit('library:borrowed',{borrower:a.id});
  for(let day=1;day<=5;day++){clock(day);r.meet(a,b);}
  assert.equal(r.experience(b.id,'library').from,a.id);
  assert.ok(c.preferences(b.id).library<c.preferences(a.id).library);
  r.meet(b,d);
  assert.equal(r.experience(d.id,'library'),undefined);
  assert.equal(r.summary('library'),null);
  const visits=preferences=>Array.from({length:1000},(_,i)=>
    chooseLeisure(()=>i/1000,a,11,{preferences})?.place).filter(p=>p==='library').length;
  assert.ok(visits(c.preferences(a.id))>visits({}));
  ctx.bus.emit('lives:turnedAway',{npc:b.id,placeId:'library'});
  assert.ok(c.preferences(b.id).library<1);
});
test('new volunteers actually staff the watch without its founders or any old beliefs',()=>{
  const {s,c,T,list,clock,ctx,friends}=setup(), i=s.initiatives, t=c.traditions;
  const [a,b,kid,d,e,f]=list, group={topic:'safety',ids:[a.id,b.id,d.id]};
  function run(day,groups) {
    for(const n of list){n.at=null;n.plan=[];}
    const step=h=>{clock(day,h);i.tick(groups??t.groups());};
    step(8);
    const m=i.data.safety;
    assert.equal(m.day,day);
    step(m.start-.5);
    for(const id of m.ids) {
      const n=T.U.npc(id);
      n.at=m.place;n.position={...T.U.placePos(m.place)};
    }
    step(m.start);
    assert.equal(i.watching(T.U.placePos(m.place)),true);
    for(let k=1;k<=6;k++)step(m.start+k/30);
    assert.equal(m.status,'done');
    step(m.end+.01);
    assert.equal(i.watching(T.U.placePos(m.place)),false);
  }
  run(1,[group]);assert.equal(t.all.safety,undefined);
  run(3,[group]);assert.equal(t.all.safety.meetings,2);
  friends(a,kid);t.meet(a,kid);assert.ok(!t.members(t.all.safety).includes(kid.id));
  for(const [day,n] of [[4,e],[5,f]]) {
    clock(day);friends(n,a);t.meet(a,n);
  }
  s.load(JSON.parse(JSON.stringify(s.serialize())));
  for(const n of [a,b,d])n.despawned=true;
  assert.deepEqual(s.thoughts.groups(),[]);
  run(7);run(11);run(15);run(19);
  assert.equal(t.all.safety.meetings,6);
  assert.ok([e.id,f.id].includes(t.all.safety.lead));
  assert.ok(c.data.annals.some(e=>e.text.includes('took over')));
  assert.deepEqual(t.members(t.all.safety).sort(),[e.id,f.id].sort());
  clock(40);assert.deepEqual(t.groups(),[]);
  assert.equal(t.all.safety.lapsed,40);
  assert.equal(i.watching(T.U.placePos('square')),false);
  assert.equal(ctx.npcs.list.length,7);
});
test('a pre-culture save starts clean. A missed or imaginary rota cannot create a tradition',()=>{
  const {s,c,clock}=setup();
  const old=structuredClone(s.serialize());delete old.state.culture;
  c.reputation.visit('Sid','library',.7,'Helpful');
  s.load(old);assert.deepEqual(c.reputation.list(),[]);
  clock(2);
  c.traditions.credit({topic:'safety',day:2,last:{day:1,ids:['Sid','Mo']}},['Jo','Will']);
  assert.deepEqual(c.traditions.groups(),[]);
  assert.deepEqual(c.data.annals,[]);
});

test('an inherited habit can tip a later decision to share actual groceries',()=>{
  const {s,c,ctx,teach,night,clock,gran,dad,list}=setup();
  s.state.variant=2;
  const neighbour=list[3];
  neighbour.home='cottage';dad.carryingBag=true;
  const shelves={house:{food:7},cottage:{food:0}};
  ctx.econ={pantry:h=>shelves[h]};
  teach(gran,'solidarity');c.meet(gran,dad);night(1);night(9);clock(10);
  assert.ok(s.thoughts.strength(dad.id,'solidarity')<.42);
  assert.ok(c.lessons(dad.id)[0].confidence>.42);
  const saved=structuredClone(s.serialize());
  delete c.data.family[dad.id];
  s.neighbours.chat(neighbour,dad);
  assert.equal(shelves.cottage.food,0);
  s.load(saved);s.neighbours.chat(neighbour,dad);
  assert.equal(shelves.cottage.food,2);
  assert.equal(shelves.house.food,5);
  assert.deepEqual(c.lessons(dad.id)[0].action,{day:10,who:neighbour.id});
});
test('advice at precisely 22:00 survives either order of conversation and reflection',()=>{
  for(const after of [false,true]) {
    const {c,teach,dad,kid,night,clock}=setup();
    teach(dad);clock(1,22);
    if(after)night(1);
    c.meet(dad,kid);
    assert.equal(c.lessons(kid.id)[0].status,'Thinking it over');
    night(after?2:1);
    assert.equal(c.lessons(kid.id)[0].status,'Taken to heart');
  }
});
test('a volunteer who is ill or has doubts does not recruit their friends',()=>{
  const {c,s,clock,gran,dad,list,friends}=setup(),t=c.traditions;
  const m={topic:'safety',day:3,place:'square',title:'Neighbourhood watch',last:{day:1,ids:['Jo','Sid']}};
  clock(3);t.credit(m,['Jo','Sid']);
  const friend=list[4];friends(friend,gran);clock(4);
  gran.life.today={sick:true};t.meet(gran,friend);
  assert.equal(t.members(t.all.safety).length,2);
  gran.life.today.sick=false;
  const views=s.thoughts.person(gran.id).views;
  views.safety={approach:'doubt',day:4};
  t.meet(gran,friend);assert.deepEqual(t.members(t.all.safety),[dad.id]);
  delete views.safety;
  t.meet(gran,friend);assert.ok(t.members(t.all.safety).includes(friend.id));
});
