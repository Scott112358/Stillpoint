import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Social } from '../src/npc/social.js';
import { Awareness } from '../src/town/awareness.js';
import { Commitments } from '../src/town/commitments.js';
import { purchases } from '../src/town/agency-commerce.js';
import { Agency } from '../src/town/agency.js';
import { contextText } from '../src/town/agency-projects.js';

function scene(){
  const resident=(id,x)=>({id,name:id,first:id,role:'townsfolk',age:30,
    pocket:[],traits:[],rel:new Map(),persona:{},nav:{},at:'park',settled:true,
    needs:{hunger:.25,energy:.8,social:.7},position:{x,z:0,y:0},
    plan:[{s:8,e:10,act:'work',place:'library'},{s:11,e:12,kind:'visit',place:'cafe'}]});
  const a=resident('Ann',0),b=resident('Ben',2),list=[a,b];
  a.rel.set(b.id,{aff:18,fam:.4});b.rel.set(a.id,{aff:18,fam:.4});
  a.needs.hunger=.75;
  b.pocket.push({id:'apple',owner:b.id});
  const spoken=[],wall=[],ctx={time:{day:2,hour:9,worldSeconds:118800},
    npcs:{list,get:id=>list.find(n=>n.id===id)},
    world:{nearColliders:()=>wall,enterables:[{id:'cafe',door:{x:3,z:1},name:'Cafe'}]},
    layout:{place:id=>({name:id==='cafe'?'Cafe':id})},
    furniture:{seats:[{kind:'parkbench',x:-1,z:0}]},
    econ:{account:()=>({balance:2}),shops:{cafe:{}},isOpen:()=>true,
      price:(p,i)=>i==='apple'?1.2:3,stock:()=>4},
    bus:{emit(){}},town:{}};
  ctx.town.agency=new Agency(ctx);
  ctx.commitments=new Commitments(ctx);
  const A=ctx.awareness=new Awareness(ctx);
  const S=new Social({ctx,infoFor:()=>({}),walker:{stop(){}},rnd:()=>.5,say:(n,text)=>spoken.push([n.id,text])});
  return {a,b,A,S,ctx,wall,spoken};
}

test('observations follow sight lines, floors, rooms, transport, range and familiarity',()=>{
  const {a,b,A,ctx,wall}=scene();
  assert.equal(A.snapshot(a).people[0].name,'Ben');
  a.rel.clear();
  assert.equal(A.snapshot(a).people[0].name,'another resident');
  assert.doesNotMatch(A.describe(a),/\bBen\b|apple/i);
  wall.push({minX:.9,maxX:1.1,minZ:-3,maxZ:3,h:3});
  assert.equal(A.canSee(a,b),false);
  assert.ok(!A.snapshot(a).nearby.some(x=>x.id==='cafe'));
  wall[0].h=.7;
  assert.equal(A.canSee(a,b),true);
  b.position.y=2;
  assert.equal(A.canSee(a,b),false);
  b.position.y=0;
  for(const f of ['onBus','hidden','despawned','inside','driving','carried']){
    b[f]=true;assert.equal(A.canSee(a,b),false,f);b[f]=false;
  }
  ctx.world.isIndoors=x=>x>1?'cafe':null;
  assert.equal(A.canSee(a,b),false);
  b.position.x=-9.1;
  assert.equal(A.canSee(a,b),false);
  assert.ok(A.snapshot(a).nearby.some(x=>x.kind==='seat'));
  b.bench=ctx.furniture.seats[0];
  assert.ok(!A.snapshot(a).nearby.some(x=>x.kind==='seat'));
});

test('only affordable stock is shown at a staffed, working shop and no stock leaks into distant plans',()=>{
  const {a,A,ctx}=scene();
  let checks=0;
  ctx.econ.stock=()=>{checks++;return 4;};
  assert.deepEqual(purchases(ctx,['cafe'],2,A.room(a)),[{item:'apple',amount:1.2,place:'cafe',stock:'unknown'}]);
  const shop=()=>A.snapshot(a).nearby.find(x=>x.id==='cafe');
  assert.deepEqual(shop().offers,[]);
  assert.equal(checks,0);
  a.inside=true;a.at='cafe';
  assert.deepEqual(shop().offers,[{id:'apple',name:'Apple',stock:4,price:1.2}]);
  ctx.econ.stock=()=>0;
  assert.deepEqual(shop().offers,[]);
  ctx.staffing={isDesk:()=>true,present:()=>[]};
  assert.deepEqual(shop().actions,['No one at the till']);
  ctx.npcs.fireClosed=()=>true;
  assert.deepEqual(shop().actions,['Closed']);
});

test('schedule, personal cash, private and reserved goods and verified outcomes stay distinct',()=>{
  const {a,A,ctx}=scene();
  a.pocket=[{id:'apple',owner:a.id,commitment:'promise_1'},{id:'water',owner:a.id},
    {id:'pear',owner:'Ben'},{id:'pastry',revealing:true}];
  const agency=ctx.town.agency,r=agency.person(a.id);
  r.plan={status:'active',goal:'Meet a friend',steps:[{kind:'travel'},{kind:'talk'}],index:0};
  agency.complete(a,r,{status:'done',text:'Arrived at the square.'});
  agency.complete(a,r,{status:'wait',text:'Waiting for Ben.'});
  let s=A.snapshot(a.id);
  assert.equal(s.now.act,'work');assert.equal(s.next.place,'Cafe');
  assert.equal(s.cash,2);assert.equal(s.needs.hunger,.75);
  assert.equal(s.carrying.length,2);assert.equal(s.carrying[0].reserved,1);
  assert.equal(s.plan.reason,'Waiting for Ben.');
  assert.deepEqual(s.recent.map(x=>x.text),['Arrived at the square.']);
  agency.complete(a,r,{status:'failed',text:'The square closed.'});
  s=A.snapshot(a);
  assert.equal(s.plan.status,'failed');
  assert.equal(s.recent[0].text,'The square closed.');
  const compact=contextText({available:{places:[]},observed:A.describe(a),evidence:[],
    recent:Array(50).fill('x'.repeat(250))});
  assert.ok(compact.length<=5900);
  assert.match(JSON.parse(compact).observed,/1 promised/);
});

test('a real social exchange reserves one portion only when heard, then hands over once and satisfies hunger',()=>{
  const {a,b,A,ctx,S,spoken}=scene(),C=ctx.commitments;
  S.startChat(a,b);
  S.updateChats(1);S.updateChats(8);
  assert.equal(C.active(b),null);assert.match(spoken.at(-1)[1],/eat/);
  S.updateChats(8);
  assert.match(spoken.at(-1)[1],/my apple/);
  const spokenDuration=Math.min(5.5,1.8+spoken.at(-1)[1].length*.055);
  assert.ok(a.chat.t>spokenDuration,'The answer stays up for its full length before the next turn');
  assert.equal(A.snapshot(b).carrying[0].reserved,1);
  assert.match(A.describe(a),/Ben for Ann/);
  const saved=C.serialize();
  C.load(saved);
  ctx.time.hold=true;C.tick();assert.equal(a.pocket.length,0);
  ctx.time.hold=false;C.tick();C.tick();
  assert.equal(C.active(b),null);
  assert.equal(C.history(a)[0].status,'done');
  assert.equal(b.pocket.length,0);assert.equal(a.pocket.length,1);
  assert.equal(a.pocket[0].owner,a.id);assert.equal(a.pocket[0].receivedFrom,b.id);
  S.updateChats(8);
  const agency=ctx.town.agency;
  A.snack(a,agency.person(a.id));A.snack(a,agency.person(a.id));
  assert.equal(a.pocket.length,0);
  assert.equal(a.needs.hunger,.61);
  assert.match(A.describe(a),/Finished my apple from Ben/);
  agency.load(agency.serialize());
  assert.equal(A.share(a,b),undefined);
  assert.equal(C.history(a)[0].spent,0);
});

test('absence, interruption, refusal and another reservation prevent a transfer',()=>{
  for(const mode of ['interrupted','left','hungry','promised']){
    const {a,b,A,ctx,S,spoken}=scene();
    S.startChat(a,b);S.updateChats(1);S.updateChats(8);
    if(mode==='interrupted')S.endChat(a);
    if(mode==='left')b.position.x=3;
    if(mode==='hungry')b.needs.hunger=.9;
    if(mode==='promised')b.pocket[0].commitment='other';
    S.updateChats(8);ctx.commitments.tick();
    assert.equal(ctx.commitments.history(a).length,0);
    assert.equal(b.pocket.length,1);assert.equal(a.pocket.length,0);
    if(mode==='hungry'||mode==='promised')assert.match(spoken.at(-1)[1],/can’t spare/);
    assert.equal(A.share(a,b),undefined);
  }
});
