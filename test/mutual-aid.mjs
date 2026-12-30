import test from 'node:test';
import assert from 'node:assert/strict';
import { classroom } from '../src/generations/playground.js';
import { Rhythm } from '../src/lives/rhythm.js';
import { jointIdeas } from '../src/town/joint-ideas.js';
import { Support } from '../src/town/support.js';
import { village } from './joint-fixture.mjs';

function shift(day=1,place='office'){
  const v=village(149),{ctx,list}=v,[n,p,w,hidden]=list;
  const support=ctx.town.support=new Support(ctx);
  for(const a of list){
    Object.assign(a,{first:a.id,jobKey:place==='cafe'?'barista':'office',at:place,
      needs:{stress:a===n?.5:.2,energy:.7,hunger:.3,social:.5},
      plan:[{s:9,e:14,kind:'work',place}]});
    Object.assign(a.life,{today:{},timeline:[],shift:{t:(day-1)*86400+9*3600,place}});
    a.rel.set(p.id,{aff:10});
  }
  p.rel.set(n.id,{aff:10});
  ctx.awareness={canSee:()=>true,sense:x=>x===hidden?'heard':'seen'};
  const S={ctx,byId:new Map(list.map(a=>[a.id,a])),blockNow:a=>a.plan[0],
    services:{staffBy:new Map([[place,[n,p]]])},clock:()=>'10:00',placeName:()=>place,
    hour:()=>ctx.time.hour,day:()=>day,now:()=>ctx.time.worldSeconds};
  const rhythm=new Rhythm(S);
  function tick(t){
    Object.assign(ctx.time,{day,hour:10+t/3600,worldSeconds:(day-1)*86400+36000+t});
    rhythm.step(n);
  }
  return {...v,n,p,w,hidden,S,tick,support};
}

test('the colleague actually takes the extra work before a break helps, without extra pay',()=>{
  const {n,p,w,hidden,support,tick,ledger}=shift(1,'cafe');
  const before=ledger.audit(),balances=[n,p].map(a=>ledger.balance(a.id));
  tick(0);
  assert.equal(support.book(p).asks[0].from,n.id);
  assert.equal(n.life.today.breather.helper,p.id);
  tick(299);
  assert.equal(n.needs.stress,.5);
  assert.deepEqual(support.list(n),[]);
  tick(300);
  assert.equal(n.needs.stress,.43);
  assert.ok(p.needs.energy<.7&&n.needs.energy>.7);
  assert.equal(support.list(n)[0].from,p.id);
  assert.equal(support.list(p)[0].to,n.id);
  assert.equal(support.list(w)[0].status,'witnessed');
  assert.equal(support.list(w)[0].to,null);
  assert.deepEqual(support.list(hidden),[]);
  tick(600);
  assert.equal(support.list(n).length,1);
  assert.equal(support.book(p).asks.length,1);
  assert.deepEqual(n.life.shift,{t:32400,place:'cafe'});
  assert.deepEqual(p.life.shift,n.life.shift);
  assert.deepEqual([n,p].map(a=>ledger.balance(a.id)),balances);
  assert.equal(before.grand,1192000);
  assert.deepEqual(ledger.audit(),before);
});

test('a promise, an interrupted handover or paid relief never earns credit',()=>{
  for(const stop of [
    ({p})=>p.at='library',({p})=>p.life.shift=null,({p})=>p.needs.energy=.15,
    ({p})=>p.plan[0].cover=true,({S})=>S.ff=true,({ctx})=>ctx.awareness.canSee=()=>false
  ]){
    const v=shift(),{n,p,tick,support}=v;
    tick(0);
    assert.ok(n.life.today.breather);
    stop(v);
    const before=p.needs.energy;
    tick(300);
    assert.equal(n.life.today.breather,undefined);
    assert.equal(n.needs.stress,.5);
    assert.equal(p.needs.energy,before);
    assert.deepEqual(support.list(n),[]);
  }
  for(const stop of [
    ({n})=>n.plan[0].act='covering',({n})=>n.plan[0].cover=true,({p})=>p.age=17,
    ({n})=>n.jobKey='freelance',({p})=>p.settled=false,({n})=>n.needs.stress=.1
  ]){
    const v=shift(1,'cafe');
    stop(v);v.tick(0);
    assert.deepEqual(v.support.book(v.p).asks,[]);
  }
});

test('a quiet moment after relief permits real spoken thanks, then either person can ask for help',()=>{
  const {n,p,S,tick,support,ledger}=shift(1,'cafe'),spoken=[];
  const rhythm=new Rhythm(S);
  n.say=text=>spoken.push(text);
  tick(0);tick(300);tick(930);
  assert.deepEqual(spoken,[]);
  p.tableRun=true;tick(1300);assert.deepEqual(spoken,[]);
  p.tableRun=false;tick(1600);tick(2100);
  assert.equal(spoken.length,1);assert.match(spoken[0],/thanks/i);
  assert.equal(support.list(n)[0].thanks,support.list(p)[0].thanks);
  assert.ok(support.list(p)[0].thanks>0);
  p.needs.stress=.48;
  rhythm.step(p);assert.ok(!p.life.today.breather);
  tick(5600);rhythm.step(p);assert.equal(p.life.today.breather.helper,n.id);
  tick(5930);rhythm.step(p);
  assert.equal(support.list(n)[1].status,'returned');
  assert.equal(ledger.audit().drift,0);
  const quiet=shift(5);quiet.n.say=text=>spoken.push(text);
  quiet.tick(0);quiet.tick(300);quiet.tick(1600);
  assert.equal(quiet.support.list(quiet.n)[0].thanks,undefined);
  assert.equal(spoken.length,1);
});

test('a past lesson changes a borderline choice, but even a grateful colleague can pass',()=>{
  for(const [day,prior,accepted] of [[6,false,false],[6,true,true],[2,true,false]]){
    const {ctx,n,p,w,tick,support}=shift(day);
    if(prior)support.give({from:n,to:p,id:'lesson',kind:'mentoring',text:'A lesson.'});
    tick(0);
    assert.equal(!!n.life.today.breather,accepted);
    tick(300);
    assert.equal(support.list(n).some(r=>r.kind==='work'),accepted);
    if(prior)assert.equal(support.list(p).find(r=>r.id==='lesson').status,accepted?'returned':'open');
    assert.deepEqual(support.list(w),[],'office work stays private');
    assert.equal(ctx.time.day,day);
  }
});

test('a child who wants a turn can lead a game, with no obligation or audience',()=>{
  for(const outcome of ['played','private','declined','dispute','content']){
    const {ctx,n,p,w,support}=shift();
    n.at=p.at='school';n.age=p.age=11;
    n.needs.social=outcome==='content'?.8:.2;
    if(outcome==='private')ctx.awareness.canSee=()=>false;
    const pair={first:true,game:true,hurt:outcome==='dispute'},learned=[];
    const B={pair:()=>pair,affinity:()=>10,bond(){},contact(){}};
    const school=classroom({ctx,day:1,childhood:{learn:(a,e)=>learned.push(e)},
      seed:keys=>keys[0]==='include'&&outcome==='declined'?99:1},B);
    school.play(n,p);school.play(n,p);
    if(outcome==='played'){
      assert.equal(n.needs.social,.32);
      assert.equal(learned.length,1);
      assert.equal(support.list(n)[0].from,p.id);
      assert.equal(support.open(n),undefined);
      assert.equal(support.trust(n,p),0);
      assert.deepEqual(support.list(w),[]);
    }else assert.deepEqual(support.list(n),[]);
  }
});

test('a previous favour can make a current reading invitation worth considering',()=>{
  const {board:B,n,p,support}=shift();
  const project={id:'project',type:'storybox',title:'Reading',shares:[],stage:'ready'};
  B.rows.push(project);
  const row={project:project.id,volunteer:true,mine:true,task:'operate',
    choices:[{id:'read',person:p.id,label:'Read together'}]};
  const facts={day:4,health:95,available:{balance:200},shared:{limit:0,projects:[row]}};
  function proposals(){
    const out=[];
    jointIdeas(B,n,{}, {facts,evidence:[],seed:4},(...args)=>out.push(args[5]));
    return out;
  }
  assert.deepEqual(proposals(),[]);
  support.give({id:'lesson',from:p,to:n,kind:'mentoring',text:'A lesson.'});
  assert.deepEqual(proposals(),[[{kind:'operate',project:project.id,choice:'read'}]]);
  assert.equal(support.list(n).length,1);
  assert.equal(support.list(n)[0].status,'open');
});
