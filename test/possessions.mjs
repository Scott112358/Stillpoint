import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Possessions} from '../src/town/possessions.js';
import {jot,atLeisure} from '../src/town/personal-estates.js';
import {inscribe} from '../src/town/object-stories.js';
import {DAY,hash} from '../src/town/util.js';
import {farewell,enrol} from '../src/generations/roster.js';

function setup(){
  const person=(id,age,home)=>({id,name:id+' Stone',first:id,home,age,position:{x:1,z:1},
    inside:true,at:home,settled:true,role:'townsfolk',life:{today:{},acts:[]},friends:[],needs:{energy:.9},
    kin:{parents:[],children:[],siblings:[],grandchildren:[],flatmates:[]},traits:['nostalgic'],rel:new Map(),
    plan:[{kind:'home',place:home,s:0,e:24}]});
  const a=person('Mo',76,'cottage'),b=person('Gabe',46,'flat'),c=person('Anne',19,'terrace');
  const list=[a,b,c],get=id=>list.find(n=>n.id===id);
  for(const [x,y] of [[a,b],[b,c]]){
    x.kin.children=[y.id];y.kin.parents=[x.id];
    x.rel.set(y.id,{kind:'family'});y.rel.set(x.id,{kind:'family'});
  }
  const time={hour:11,day:1,worldSeconds:39600};
  const day=d=>{time.day=d;time.worldSeconds=DAY*(d-1)+39600;};
  const s={people:Object.fromEntries(list.map(n=>[n.id,{born:-n.age}])),memorial:[]};
  const cash={Mo:80,Gabe:200,Anne:200};
  const ctx={time,town:{awareness:{canSee:()=>true}},world:{playerIndoors:'home'},
    player:{position:{x:2,z:2},stats:{mood:50,energy:60}},
    lives:{mortality(n,dead){n.life.dead=dead;}},generations:{s},
    npcs:{list,get,despawn:id=>list.splice(list.indexOf(get(id)),1)},
    econ:{account:id=>({balance:cash[id]||0}),bequeath(n,to){cash[to.id]+=cash[n.id];cash[n.id]=0;}}};
  const G={ctx,s,cap:3,day:7,people:()=>list,get,record(){},sync(){}};
  const O=ctx.town.possessions=new Possessions(ctx);
  return {O,a,b,c,day,G,ctx,cash};
}

test('a real object acquires meaning over six days, a private wish and a new owner via the census farewell',()=>{
  const {O,a,b,c,day,G,cash}=setup();
  let i;
  do{i=O.create({owner:a,kind:'teapot'});}while(hash(a.id+'/'+i.id+'/pass')%100>=60);
  assert.ok(!i.heirloom);
  for(let d=1;d<=6;d++){
    day(d);
    assert.ok(O.commerce.use(a,i.id).ok);
    assert.equal(O.commerce.use(a,i.id).ok,false);
  }
  assert.ok(i.heirloom);assert.equal(O.value(i,a),36);
  assert.equal(O.preference(a,i),'pass');
  atLeisure(O,a,[i]);
  assert.equal(i.bequest.id,b.id);assert.equal(i.notes.length,1);
  const before=O.all().length;
  farewell(G,a,'old age');
  assert.equal(i.owner,b.id);assert.equal(i.place,b.home);
  assert.equal(O.value(i,b),31);assert.equal(cash.Gabe,280);
  assert.equal(O.all().length,before);
  assert.equal(O.preview(i,b).unread,1);assert.deepEqual(O.preview(i,b).notes,[]);
  assert.equal(O.inspect(i,c).ok,false);
  const save=JSON.parse(JSON.stringify(O.serialize()));
  O.load(save);
  assert.equal(O.inspect(i,b).ok,false);
  const inherited=O.get(i.id);
  assert.equal(O.preview(inherited,b).unread,1);
  b.inside=false;assert.equal(O.inspect(inherited,b).ok,false);
  b.inside=true;
  const first=O.inspect(inherited,b);
  assert.ok(first.notes[0].fresh);assert.equal(first.notes[0].name,'Mo Stone');
  assert.match(first.notes[0].text,/Warm the pot/);
  const meaning=O.value(inherited,b);
  assert.equal(O.inspect(inherited,b).notes[0].fresh,false);assert.equal(O.value(inherited,b),meaning);
  assert.ok(O.move(inherited,c,{kind:'gift'}));
  assert.deepEqual(O.inspect(inherited,c).notes,[]);
  assert.equal(O.inspect(inherited,b).ok,false);assert.equal(inherited.owners,3);
});

test('physically present player writes and gives a story, owner may inspect once, previous owner cannot edit',()=>{
  const {O,c,ctx}=setup();
  const teddy=O.list('player').find(i=>i.kind==='teddy');
  assert.ok(O.treasure(teddy).ok);
  assert.ok(O.write(teddy,'Try this next.').ok);
  assert.ok(O.put(teddy,'carried').ok);
  assert.ok(O.keep(teddy,true).ok);
  c.relationshipWithPlayer=100;c.metPlayer=true;
  assert.equal(O.gift(teddy,c).ok,false);
  O.keep(teddy,false);
  ctx.town.awareness.canSee=()=>false;assert.equal(O.gift(teddy,c).ok,false);
  ctx.town.awareness.canSee=()=>true;assert.ok(O.gift(teddy,c).ok);
  assert.equal(O.removeNote(teddy,0).ok,false);
  assert.equal(O.inspect(teddy,c).notes[0].text,'Try this next.');
});

test('a full trolley, old slot, temporary illness and owner identity cannot mint a second title',()=>{
  const {O,a,b,ctx}=setup();
  const i=O.create({owner:a,kind:'washer',place:'carried'});
  assert.equal(O.fits(a,'carried',{kind:'teddy'}),false);
  ctx.lives.mortality(a,true);ctx.lives.mortality(a,false);
  assert.equal(i.owner,a.id);
  const data=O.serialize();
  assert.ok(O.move(i,b,{kind:'gift'}));
  O.load(data);assert.equal(O.move(i,b,{kind:'gift'}),false);
  const current=O.get(i.id);
  assert.ok(O.owns(current,a));assert.equal(current.owner,a.id);
  ctx.generations.s.people[a.id].born=24;
  assert.equal(O.inspect(current,a).ok,false);assert.equal(O.preference(a,current),'keep');
  assert.equal(O.move(current,b,{kind:'gift'}),false);assert.deepEqual(O.list(a),[]);
  O.load();assert.equal(O.get(i.id),undefined);
});

test('house move keeps goods, personal memories and ownership. Dormant time earns no attachment',()=>{
  const {O,a,ctx,day}=setup();
  O.seeded=true;
  const i=O.create({owner:a,kind:'locket',heirloom:true});
  inscribe(O,i,a,'My locket');
  a.home='newhome';a.at='newhome';a.plan[0].place=a.home;
  ctx.catchingUp=true;day(100);
  O.tick([a]);assert.equal(O.value(i,a),0);assert.equal(i.uses,0);
  ctx.catchingUp=false;O.tick([a]);
  assert.equal(i.place,a.home);assert.ok(O.owns(i,a));assert.equal(O.inspect(i,a).notes[0].text,'My locket');
});

test('a public cook’s note can travel without a named pupil, a private story or another owner’s feelings',()=>{
  const {O,a,b,ctx}=setup();
  ctx.town.heritage={list:()=>[{kind:'recipe',title:'slow stew',step:'turn it down',practised:3,story:'private learner'}]};
  let i;
  do{i=O.create({owner:a,kind:'recipebook'});}while(!jot(O,a,i));
  O.touch(i,a,'My favourite',80);
  assert.ok(O.move(i,'market',{kind:'sold'}));assert.doesNotMatch(JSON.stringify(O.peek(i)),/Mo|stew|learner/);
  assert.ok(O.move(i,b,{kind:'bought'}));
  assert.equal(O.value(i,b),0);assert.doesNotMatch(JSON.stringify(O.preview(i,b)),/stew|learner/);
  const r=O.inspect(i,b);
  assert.match(r.notes[0].text,/stew/);assert.doesNotMatch(r.notes[0].text,/learner/);
});

test('sentiment can reverse a cash-strapped owner’s choice without changing a penny',()=>{
  const {O,b,cash}=setup();
  cash.Gabe=22;
  const i=O.create({owner:b,kind:'ring'});
  assert.equal(O.preference(b,i),'sell');
  O.touch(i,b,'A personal favourite',70);
  assert.notEqual(O.preference(b,i),'sell');
  i.condition=22;cash.Gabe=85;
  assert.equal(O.preference(b,i),'repair');
  assert.equal(cash.Gabe,85);
});

test('decision and conversation clues contain only current ownership, no note contents or former owner',()=>{
  const {O,a,b}=setup();
  const i=O.create({owner:a,kind:'ring'});
  inscribe(O,i,a,'secret message',b);
  O.move(i,b,{kind:'gift'});
  O.inspect(i,b);
  assert.match(O.facts(b),/signet ring \(at home\)/);
  assert.doesNotMatch(O.facts(b),/Mo|secret|message|Stone/);
  assert.equal(O.facts(b,'Going into town?'),'');
  assert.equal(O.facts(a),'');
  O.relocate(i,'carried');
  assert.match(O.facts(b,'Is that a ring?'),/carrying/);
});

test('first inventory has three home pieces and no copies on load, histories stay bounded',()=>{
  const {O}=setup(),origin=O.serialize(),items=O.list('player');
  assert.equal(items.length,3);assert.ok(items.every(i=>i.place==='home'));
  assert.equal(new Set(origin.items.map(i=>i.id)).size,origin.items.length);
  O.load(origin);assert.deepEqual(O.serialize(),origin);
  const i=O.list('player')[0];
  for(let k=0;k<60;k++){O.note(i,'use','test');O.remember('player',i.id,'test','Read');}
  assert.equal(i.history.length,24);assert.equal(i.history.at(-1).kind,'origin');
  assert.equal(O.prior('player').length,10);
});

test('a sole infant heir keeps the same object through care, a move, save and actual school enrolment',()=>{
  const {O,a,G,ctx}=setup();
  const child={id:'maya',first:'Maya',surname:'Stone',parents:[a.id],siblings:[],grandparents:[],
    guardian:'Anne',home:'terrace',age:2,born:23,birthday:1};
  G.s.young=[child];a.kin.children=[child.id];
  const toy=O.create({owner:a,kind:'teddy',heirloom:true});
  const stock=O.commerce.stock('hospiceshop').length;
  a.life.dead=true;O.bequeath(a,null);
  assert.equal(toy.owner,child.id);assert.equal(O.locked(toy),true);
  assert.equal(O.inspect(toy,child).ok,false);
  assert.equal(O.move(toy,'market',{kind:'sold'}),false);
  O.load(JSON.parse(JSON.stringify(O.serialize())));
  const i=O.get(toy.id);
  child.home='new place';O.tick([]);
  assert.equal(i.place,child.home);
  G.person=n=>G.s.people[n.id]??={history:[]};
  G.childhood={enrol(){}};ctx.npcs.replan=()=>{};
  ctx.npcs.spawn=n=>{
    Object.assign(n,{name:n.first+' '+n.surname,rel:new Map(),at:n.home,inside:true});
    ctx.npcs.list.push(n);return n;
  };
  enrol(G,child);
  const pupil=ctx.npcs.get(child.id);
  assert.equal(O.list(pupil)[0],i);assert.equal(O.preview(i,pupil).meaning,0);
  assert.equal(O.inspect(i,pupil).ok,true);assert.equal(O.locked(i),true);
  assert.equal(O.commerce.stock('hospiceshop').length,stock);
  assert.equal(i.owners,2);
});

test('the first suitable relative can receive a voluntary bequest despite a younger or estranged relative',()=>{
  for(const five of [true,false]){
    const {O,a,b,c}=setup();
    a.kin.children=[b.id,c.id];
    if(five)b.age=5;
    else b.rel.set(a.id,{kind:'family',aff:-62});
    let i;
    do{i=O.create({owner:a,kind:'teapot',heirloom:true});}while(hash(a.id+'/'+i.id+'/pass')%100>=60);
    O.touch(i,a,'Family meals',60);
    atLeisure(O,a,[i]);
    assert.equal(i.bequest.id,c.id);
    assert.equal(i.notes[0].for,O.identity(c));
  }
});

test('a sibling may give a treasured piece in person, after a real choice and only with both siblings willing',()=>{
  const {O,a,b,day}=setup();
  a.kin.children=[];b.kin.parents=[];a.kin.siblings=[b.id];b.kin.siblings=[a.id];
  b.home=b.at=a.home;
  let i;
  do{i=O.create({owner:a,kind:'locket',heirloom:true});}while(hash(a.id+'/'+i.id+'/pass')%100>=60);
  O.touch(i,a,'Treasured',70);
  atLeisure(O,a,[i]);assert.equal(i.bequest.id,b.id);
  day(2);b.position.x=20;atLeisure(O,a,[i]);assert.equal(i.owner,a.id);
  b.position.x=1;
  let d=3;while(hash([a.id,b.id,i.id,d])%100>60)d++;
  day(d);atLeisure(O,a,[i]);assert.equal(i.owner,b.id);
  assert.equal(i.history[0].kind,'gift');assert.equal(O.preview(i,b).unread,1);
});
