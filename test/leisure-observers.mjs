import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Awareness} from '../src/town/awareness.js';
import {wireLeisure} from '../src/minds/leisure-events.js';
import {wireEvents} from '../src/minds/events.js';
import {Knowledge} from '../src/minds/knowledge.js';
import {MindFile} from '../src/minds/store.js';
import {observations} from '../src/minds/observations.js';
import {evidence,headline} from '../src/story/events/evidence.js';
import {Ledger} from '../src/econ/ledger.js';
import {tip} from '../src/activities/town.js';
import {personalPlans} from '../src/town/personal-evidence.js';

function setup(){
  const bus=new EventEmitter(),position={x:0,y:0,z:0};
  const person=(id,z,role='townsfolk')=>({id,role,age:31,position:{...position,z},traits:[],
    life:{hobbies:[]},name:id,persona:{},at:'park',home:'flat',rel:new Map(),speed:1});
  const list=[person('near',2),person('back',3),person('far',34),person('nell',1,'story'),person('cast',2,'story')];
  const [near,back,far,nell,cast]=list;
  back.yaw=0;
  const ctx={bus,npcs:{list},story:{flags:{prologueDone:true}},
    player:{position,stats:{money:10},addMoney(n){this.stats.money+=n;}},
    time:{day:1,hour:12,worldSeconds:0,clockString:()=> '12:00'}};
  ctx.awareness=new Awareness(ctx);
  const files=new Map(list.map(n=>[n.id,new MindFile(n.id,n.id)]));
  let sid=0;
  const M={ctx,sys:ctx.npcs,file:id=>files.get(id),npc:id=>list.find(n=>n.id===id),
    rnd:()=>0,newSid:()=>('s'+ ++sid),relCount:()=>0,now:()=>({day:1,t:ctx.time.worldSeconds}),closeness:()=>0};
  const K=M.knowledge=new Knowledge(M);
  ctx.minds={knowledge:K.api};
  wireEvents(M);wireLeisure(M,observations(M));
  return {K,ctx,bus,near,back,far,nell,cast,position,rows:(n,topic)=>K.list(n.id,{topic})};
}

test('Only witnesses to both sides of the pause connect the bus and the aftermath',()=>{
  const {ctx,near,back,nell,bus,rows}=setup();
  ctx.story.flags.prologueDone=false;
  bus.emit('story:crossing',nell);
  assert.equal(rows(near)[0].version,'danger');
  ctx.time.paused=true;nell.position.z=-2;back.yaw=Math.PI;
  bus.emit('story:quest',{id:'prologue',state:'done'});
  assert.equal(rows(nell).length,0);
  ctx.time.paused=false;bus.emit('story:quest',{id:'prologue',state:'done'});
  assert.equal(rows(nell)[0].private,true);
  assert.equal(rows(near)[0].version,'safe');
  assert.equal(rows(near)[1].corrected,true);
  assert.equal(rows(back).length,0);
  assert.doesNotMatch(JSON.stringify(rows(near)),/nell|player|stranger|carried/i);
});

test('The football outcome is local. Sound cannot reveal the shot, the children or the pause',()=>{
  const {ctx,near,back,far,nell,cast,bus,rows,position}=setup();
  near.traits=['sporty'];
  const e={id:'football',state:'done',at:far.position,data:{
    to:position,goal:position,ball:{position},kicker:{position:{...position,x:-13}}}};
  const report={id:e.id,state:e.state,...evidence(e)};
  ctx.time.paused=true;bus.emit('story:event',report);
  assert.equal(rows(near).length,0);
  ctx.time.paused=false;bus.emit('story:event',report);bus.emit('story:event',report);
  assert.equal(rows(near).length,1);
  const a=rows(near)[0];
  assert.equal(a.intent,'exercise');assert.equal(a.version,'goal');
  assert.equal(rows(back)[0].mode,'heard');assert.deepEqual(rows(back)[0].about,[]);
  assert.equal(rows(far).length,0);assert.equal(rows(nell).length,1);assert.equal(rows(cast).length,0);
  const offers=[];
  personalPlans(ctx,near,{}, {day:1,available:{},age:12}, [a], (...p)=>offers.push(p));
  assert.equal(offers[0][5][0].subject,'exercise');
  e.data.to={z:4};assert.equal(evidence(e).version,'wide');
});

test('The quiz result is independent of completion, private choices and credit',()=>{
  const {bus,position,near,rows}=setup();
  for(const score of [1,4]){
    const e={id:'quiz',state:'done',at:position,data:{score,cheats:2}};
    const report={id:e.id,state:e.state,...evidence(e)};
    assert.match(headline(report),score<4?/Table four/:/Newcomer/);
    if(score===1)bus.emit('story:event',report);
  }
  assert.match(rows(near)[0].text,/Table four/);
  assert.doesNotMatch(JSON.stringify(rows(near)),/cheat|visitor|player/);
  assert.equal(headline({id:'flight',state:'failed'}),undefined);
});

test('Bakery witnesses need sight of people outside and the bakery. No names or guessed hero',()=>{
  const {near,far,bus,position,rows}=setup();
  const event={id:'fire',state:'done',at:position,focus:position};
  bus.emit('story:event',{...event,outside:[far.position]});
  assert.equal(rows(near).length,0);assert.equal(rows(far).length,0);
  bus.emit('story:event',{...event,outside:[position,position]});
  assert.equal(rows(near).length,1);
  assert.doesNotMatch(JSON.stringify(rows(near)),/kit|ron|lowe|visitor|player|crew/i);
});

test('A quiet handover and private practice do not identify the player or expose a manuscript',()=>{
  const {ctx,near,back,far,bus,rows,position}=setup();
  bus.emit('story:event',{id:'flight',state:'done',focus:position,quiet:true});
  assert.deepEqual(rows(near)[0].about,[]);
  assert.doesNotMatch(rows(near)[0].text,/passports|name|child|visitor/);
  near.life.hobbies=['writing'];far.at=far.home;far.position=position;
  const practise=()=>bus.emit('town:practice',{npc:far,subject:'writing',place:far.at,text:'private-marker'});
  practise();assert.equal(rows(near,'writing').length,0);assert.ok(rows(far)[0].private);
  far.at='park';ctx.time.worldSeconds=2000;practise();
  assert.equal(rows(near,'writing')[0].intent,'writing');
  assert.equal(rows(back).length,0);
  assert.doesNotMatch(JSON.stringify(rows(near)),/private-marker|flat/);
});

test('A real passer-by tips once. No second payout on pause and no change to world cash',()=>{
  const {ctx,near,back,rows}=setup();
  const L=new Ledger(ctx);
  L.open(near.id,'npc',near.name,50);L.open(back.id,'npc',back.name,50);L.seal(149);
  const paid=new Set(),reserve=L.balance('outside');
  ctx.econ={pay:L.pay.bind(L),canTip:n=>n.age>=18};
  assert.equal(tip(ctx,back,paid,1),false);
  ctx.time.paused=true;assert.equal(tip(ctx,near,paid,1),false);ctx.time.paused=false;
  assert.equal(tip(ctx,near,paid,1),true);assert.equal(tip(ctx,near,paid,1),false);
  assert.equal(rows(near)[0].private,true);
  assert.equal(L.balance(near.id),49);assert.equal(L.balance('player'),11);
  assert.equal(L.balance('outside'),reserve);assert.equal(L.audit().drift,0);
  assert.equal(L.audit().grand,1192000);
});

test('Only a clear view reveals a catch. Busking can also be heard without seeing the musician',()=>{
  const {ctx,near,back,far,nell,bus,rows}=setup();
  near.life.hobbies=['music'];back.traits=['grumpy'];nell.at='flat';nell.inside=true;
  const play=(topic,version)=>bus.emit('activity:leisure',{topic,version});
  play('fishing','boot');play('music','busking');
  assert.equal(rows(near,'music')[0].intent,'music');assert.match(rows(near,'fishing')[0].text,/boot/);
  assert.equal(rows(back).length,1);assert.equal(rows(back)[0].intent,'avoid');
  assert.equal(rows(back)[0].mode,'heard');assert.deepEqual(rows(back)[0].about,[]);
  assert.equal(rows(nell).length,0);assert.equal(rows(far).length,0);
  ctx.time.hold=true;play('exercise','cycling');assert.equal(rows(near).length,2);
});

test('Club time belongs to actual participants. A nearby hobbyist sees the activity only',()=>{
  const {back,near,far,bus,position,rows}=setup();
  near.life.hobbies=['gardening'];far.position=position;
  const club=()=>bus.emit('town:clubMet',{place:'park',people:[back.id,far.id]});
  back.hidden=true;club();assert.equal(rows(near).length,0);
  back.hidden=false;club();
  assert.equal(rows(back)[0].private,true);
  assert.equal(rows(far)[0].private,true);
  assert.equal(rows(near)[0].intent,'gardening');
  assert.equal(rows(near)[0].text,'Someone was planting bulbs.');
  assert.deepEqual(rows(near)[0].about,[]);
});

test('Dropped people remember displacement only when play really resumes. Load clears the pending move',()=>{
  const {back,near,ctx,bus,position,rows}=setup();
  const drop=()=>{
    ctx.time.paused=true;
    bus.emit('npc:dropped',{npc:back,from:position,x:0,z:3});
    ctx.time.paused=false;
  };
  drop();bus.emit('time:play',{reason:'load'});bus.emit('time:play',{reason:'player'});
  assert.equal(rows(near).length,0);assert.equal(rows(back).length,0);
  drop();bus.emit('time:play',{reason:'player'});
  assert.equal(rows(back)[0].private,true);
  assert.equal(rows(near)[0].kind,'uncanny');
  assert.deepEqual(rows(near)[0].about,[]);
});

test('A bank alarm carries beyond sight. A purse theft requires sight of both parties',()=>{
  const {bus,near,position,back,far,rows}=setup();
  bus.emit('story:event',{id:'bank',state:'live',at:position});
  assert.equal(rows(back)[0].mode,'heard');assert.equal(rows(back)[0].text,'An alarm sounded.');
  assert.equal(rows(near)[0].topic,'crime');
  bus.emit('story:snatch',{at:position,other:far.position});assert.equal(rows(near,'theft').length,0);
  bus.emit('story:snatch',{at:position,other:{...position,x:1}});assert.equal(rows(near,'theft').length,1);
  assert.equal(rows(back,'theft').length,0);
});

test('Darts placed while time is stopped appear on the board without identifying a thrower',()=>{
  const {ctx,bus,position,near,rows}=setup();
  const board=()=>bus.emit('activity:leisure',{topic:'darts',version:'board',at:position});
  ctx.time.paused=true;board();assert.equal(rows(near).length,0);
  ctx.time.paused=false;board();
  assert.deepEqual(rows(near)[0].about,[]);
  assert.doesNotMatch(rows(near)[0].text,/visitor|threw|player/i);
});
