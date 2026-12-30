import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EcologyJev } from '../src/animals/ecology-jev.js';
import { JevService } from '../src/life/jev.js';
import { wildlifeFocus, ecosystemView } from '../src/ui/ecosystem-view.js';

function setup(){
  let ms=100;
  const requests=[];
  const ctx={debug:{},qp:(k,d)=>d,time:{day:1,worldSeconds:300},life:{},
    brain:{online:true,decide:q=>new Promise(resolve=>requests.push({q,resolve}))}};
  ctx.life.jev=new JevService(ctx);
  const J=ctx.ecologyJev=new EcologyJev(ctx,()=>ms);
  const facts={day:1,season:'summer',homeName:null,formerHome:'Elder Bank',displaced:true,food:0,hunger:.75};
  const options={relocate:'Move to Badger Hill.',raid:'Visit the hen run at Clover Meadow.'};
  const fox={id:'family1',species:'fox',home:null,members:['v'],leader:'v'};
  const select=(f=fox,c=facts)=>J.select(f,c,options,'relocate');
  const flush=()=>{ctx.life.jev._flush('wildlife');ctx.life.jev._flush('neighbours');};
  async function reply(...choices){
    flush();
    const {q,resolve}=requests.at(-1);
    const answers=Object.fromEntries(Object.keys(q.questions).map((k,i)=>[k,{choice:choices[i]}]));
    resolve({answers,ms:800});
    await Promise.resolve();await Promise.resolve();await Promise.resolve();
  }
  return {ctx,J,fox,facts,requests,select,flush,reply,advance:x=>{ms+=x;}};
}

test('wildlife cases are bounded and independent, and only legal choices change a plan',async()=>{
  const {ctx,fox,requests,select,reply}=setup();
  const families=Array.from({length:4},(_,i)=>({...fox,id:'family'+i}));
  assert.deepEqual(families.map(f=>select(f)),[null,null,null,{choice:'relocate',source:'local'}]);
  assert.equal(requests.length,1);
  const {state,questions}=requests[0].q;
  assert.equal(Object.keys(questions).length,3);
  assert.equal(state.cases.wildlife_1.species,'fox');
  assert.equal(state.cases.wildlife_1.formerHome,'Elder Bank');
  assert.deepEqual(Object.keys(questions.wildlife_1__route.criteria),['relocate','raid']);
  await reply('raid','relocate','teleport');
  assert.deepEqual(select(families[0]),{choice:'raid',source:'jev'});
  assert.deepEqual(select(families[1]),{choice:'relocate',source:'jev'});
  assert.deepEqual(select(families[2]),{choice:'relocate',source:'local'});
  assert.equal(ctx.life.jev.decisions.wildlife.jev,2);
});

test('a resident may decline an intervention, without reserving money or committing the family',async()=>{
  const {J,requests,reply}=setup();
  const f={id:'residents_coop'},facts={resident:'Alex',interest:'gardens',funds:12,report:'One egg missing'};
  const pick=()=>J.select(f,facts,{brace:'Order a plank',wait:'Defer the work'},'brace');
  assert.equal(pick(),null);await reply('wait');
  assert.match(requests[0].q.questions.neighbours_1__route.instructions,/personal experience/);
  assert.deepEqual(pick(),{choice:'wait',source:'jev'});
  assert.equal(facts.funds,12);
  assert.deepEqual(J.history,[]);
});

test('disabled, unavailable, catching up or only one feasible action never calls a provider',()=>{
  for(const reason of ['offline','away','fast','paused','hold','single']){
    const {ctx,J,fox,facts,requests,select,flush}=setup();
    if(reason==='offline')ctx.brain.online=false;
    if(reason==='away')ctx.catchingUp=true;
    if(reason==='fast')ctx.brain.fastForward=true;
    if(reason==='paused'||reason==='hold')ctx.time[reason]=true;
    const result=reason==='single'?J.select(fox,facts,{relocate:'A surviving den.'},'raid'):select();
    assert.deepEqual(result,{choice:'relocate',source:'local'});
    flush();assert.equal(requests.length,0);
  }
});

test('late, invalidated and changed answers cannot cross a load, midnight or time stop',async()=>{
  for(const change of ['deadline','midnight','clock','paused','cancel','reload','home','leader','food']){
    const {ctx,J,fox,facts,select,advance,reply}=setup();
    assert.equal(select(),null);
    if(change==='deadline')advance(3001);
    if(change==='clock')ctx.time.worldSeconds+=200;
    if(change==='midnight')ctx.time.day++;
    if(change==='paused'){ctx.time.paused=true;J.tick();ctx.time.paused=false;}
    if(change==='cancel')J.cancel(fox);
    if(change==='reload')J.load(J.serialize());
    if(change==='home')fox.home='new';
    if(change==='leader')fox.leader='replacement';
    if(change==='food')facts.food=1;
    await reply('raid');
    const pick=select();
    assert.notEqual(pick?.source,'jev',change);
    assert.equal(J.stats.applied,0,change);
  }
});

test('shared cooldown and daily limits reserve a wildlife batch for disruption',async()=>{
  const {ctx,fox,select,reply,advance,requests}=setup();
  const pick=(i,displaced=false)=>select({...fox,id:'v'+i},{displaced});
  assert.equal(pick(0),null);await reply('raid');assert.equal(pick(0).source,'jev');
  advance(1000);assert.equal(pick(1).source,'local');
  for(let i=1;i<=3;i++){advance(15001);assert.equal(pick(i),null);await reply('raid');pick(i);}
  advance(15001);assert.equal(pick(4).source,'local');
  assert.equal(pick(4,true),null);await reply('raid');pick(4,true);
  advance(15001);assert.equal(pick(5,true).source,'local');
  ctx.time.day++;advance(15001);assert.equal(pick(5,true),null);await reply('raid');
  assert.equal(requests.length,6);
});

test('field notes persist across saves and report a sighting without following a stale position',()=>{
  const {ctx,J,fox}=setup();
  const actor={name:'Fox 1',ageDays:33,position:{x:4,z:6}};
  ctx.animals={get:id=>id==='v'?actor:null};
  ctx.ecology={families:[fox],list:()=>[{...fox,homeName:'Elder Bank',season:'summer',action:'raid',source:'jev'}]};
  J.record(fox,'displaced','Housing removed the den.','Elder Bank','local');
  J.record(fox,'decision','Heading for the run.','coop','jev');
  const stored=J.serialize();J.load();assert.deepEqual(J.history,[]);J.load(stored);
  const lines=[];
  const add=(tag,text)=>{lines.push(text);return {dataset:{}};};
  ecosystemView(ctx,'ecosystem/family1',add);
  assert.match(lines.join(' '),/Fox 1.*Jev.*Heading for the run.*Housing removed the den/);
  assert.equal(wildlifeFocus(ctx,fox.id).x,4);
  actor.position.x=13;assert.equal(wildlifeFocus(ctx,fox.id).x,13);
  actor.alive=false;assert.equal(wildlifeFocus(ctx,fox.id),null);
  J.record(fox,'decision','Heading for the run.','coop','jev');
  assert.equal(J.history.length,2);
  for(let i=0;i<110;i++){
    ctx.time.worldSeconds+=60;
    J.record(fox,'decision','Looking for food',null,'local');
  }
  assert.equal(J.history.length,96);
  assert.equal(J.history[0].kind,'displaced');
});