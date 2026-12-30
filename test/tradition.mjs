import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Network } from '../src/phones/core.js';
import { People } from '../src/phones/people.js';
import { Memories } from '../src/town/memories.js';
import { Meetings } from '../src/town/meetings.js';
import { Attend } from '../src/town/attend.js';
import { makeU } from '../src/town/util.js';

function scene(){
  const list=['Alice','Bert','Carla'].map(id=>({id,first:id,name:id,role:'townsfolk',age:33,
    life:{today:{},acts:[],health:.88},home:id,at:'pub',inside:true,settled:true,position:{x:0,z:0},
    rel:new Map(),needs:{energy:.75,hunger:.2,social:.28,stress:.2},
    plan:[{s:0,e:24,kind:'pub',place:'pub'}]}));
  const [a,b,c]=list;
  c.at=c.home;
  b.needs.social=.5;b.persona={social:'introvert'};
  for(const n of list){
    n.friends=list.filter(x=>x!==n);
    for(const p of n.friends)n.rel.set(p.id,{aff:85,kind:'friend'});
  }
  const time={},ctx={time,town:{},bus:new EventEmitter(),npcs:{list,get:id=>list.find(n=>n.id===id)},
    generations:{s:{years:0}},world:{isIndoors:x=>x<5?'pub':null,doorOf:()=>({x:4,z:0})}};
  const P=new People(ctx),net=new Network(ctx,P,()=>{});
  ctx.phones={people:P,network:net,has:id=>P.has(id),contacts:id=>P.contacts(id),text:net.text.bind(net)};
  const M=ctx.town.memories=new Memories(ctx),U=makeU(ctx);
  const T={ctx,U}; T.attend=new Attend(T);T.gatherings=T.attend;
  const state={sessions:[],clubs:[],couples:[],contacts:{}};
  const soc=ctx.town.society=T.society={ctx,T,U,state,reserved:()=>false,isClosed:()=>false,met:()=>{}};
  const meetings=soc.meetings=new Meetings(soc);
  const at=(day,hour)=>{
    time.day=day;time.hour=hour;time.worldSeconds=U.at(day,hour);
    ctx.generations.s.years=day/28;state.planned=day;
  };
  at(5,19);
  const reload=()=>{
    const [saved,receipts]=JSON.parse(JSON.stringify([M.serialize(),net.saveRequests()]));
    M.load(saved);net.loadRequests(receipts);
  };
  const next=(h,d=12)=>{at(d,h);net.tick();M.observe(list);meetings.tick();};
  const first=()=>{
    M.observe(list);at(5,19+1/6);M.observe(list);
    assert.equal(M.list(a)[0]?.tradition?.state,'wish');
    for(const n of [a,b]){n.at=n.home;n.plan=[{kind:'home',place:n.home,s:0,e:24}];}
  };
  return {ctx,M,a,b,c,net,state,soc,at,reload,first,next,meetings};
}
test('An attended first date has two private accounts, no other listeners and no duplicate',()=>{
  const {M,a,b,c,ctx,meetings,reload,at}=scene();
  const m={event:'date',place:'pub',together:[a.id,b.id]};
  meetings.credit({a:a.id,b:b.id,since:5,dates:0},m);
  const [x]=M.list(a),[y]=M.list(b);
  assert.equal(x.id,y.id);assert.equal(x.first,true);assert.equal(y.private,true);
  assert.notEqual(x.text,y.text);assert.notEqual(x.feeling,y.feeling);assert.deepEqual(M.list(c),[]);
  assert.equal(M.meeting(a,b,'date','pub'),undefined);
  reload();at(33,10);a.at=a.home;M.observe([a]);
  assert.equal(M.get(a,x.id).cue,'anniversary');
  assert.equal(M.get(b,x.id).recalls,0);assert.equal(M.get(a,x.id).text,x.text);
  ctx.time.paused=true;assert.equal(M.recall(b,y.id),undefined);
});
test('Two reads and a scheduled journey still need ten actual minutes together',()=>{
  const {M,a,b,first,next,reload,net,state}=scene();
  first();reload();next(13);M.tick(a);
  assert.equal(M.pending.length,1);
  assert.equal(M.list(b)[0].tradition,undefined);
  reload();next(13.5);next(13.7);
  assert.equal(net.stats.texts,2);
  assert.equal(state.sessions.length,0);
  reload();next(14.1);next(14.4);
  assert.equal(net.stats.read,2);assert.equal(state.sessions.length,1);
  assert.equal(M.list(a)[0].tradition.state,'agreed');
  next(18.5);
  assert.ok(a.plan.some(x=>x.act==='town:outing'&&x.place==='pub'));
  next(19);a.at=b.at='pub';b.position.x=20;
  next(19.1);next(19.25);b.position.x=1;next(19.4);
  assert.equal(M.list(a)[0].tradition.count,0);
  next(19.5);next(19.6);next(19.7);
  assert.equal(M.list(a)[0].tradition.count,1);assert.equal(M.list(b)[0].tradition.count,1);
  assert.equal(M.list(a)[0].tradition.nextDay,19);
  next(21);assert.equal(state.sessions.length,0);assert.equal(net.requests.size,0);
});
test('Shift and school protections, mutual sight and interrupted observations',()=>{
  const {M,a,b,at,ctx}=scene();
  const watch=(h)=>{at(5,h);M.observe([a,b]);};
  watch(17);watch(17.5);a.plan[0].kind='work';watch(17.67);
  a.plan[0].kind='pub';watch(17.84);ctx.catchingUp=true;watch(18);
  ctx.catchingUp=false;watch(18.16);b.age=17;watch(18.33);
  assert.equal(M.list(a).length,0);b.age=32;watch(18.5);
  ctx.awareness={canSee:()=>false};watch(18.67);assert.equal(M.list(b).length,0);
});
test('An actual refusal closes invitations, and a venue closure credits no visit',()=>{
  for(const declined of [true,false]){
    const {M,a,b,first,next,net,soc,state}=scene();
    first();next(13);M.tick(a);
    if(declined)b.needs.energy=.1;
    for(const h of [13.4,13.6,14,14.4])next(h);
    assert.equal(net.stats.read,2);
    soc.isClosed=()=>true;next(18.5);
    assert.equal(state.sessions.length,0);
    const t=M.list(a)[0].tradition;assert.equal(t.count,0);
    if(declined){assert.equal(t.state,'ended');next(13,19);M.tick(a);assert.equal(net.stats.texts,2);}
    else assert.equal(t.misses,1);
  }
});
test('Jev receives no names or texts. A late answer cannot cross a save or replace work',async()=>{
  for(const mode of ['reload','work','wait','offline']){
    const {M,ctx,a,first,next,reload,net}=scene();
    first();next(13);
    let respond;
    ctx.life={jev:{available:true}};
    ctx.npcs.choose=(_,k,q)=>{
      assert.equal(k,'tradition');assert.doesNotMatch(JSON.stringify(q),/Bert|Alice|Clock|\bpub\b/);
      return new Promise(resolve=>respond=resolve);
    };
    M.tick(a);
    if(mode==='reload')reload();
    if(mode==='work')a.plan[0].kind='work';
    respond(mode==='offline'?null:{src:'jev',key:mode==='wait'?'wait':'invite'});await Promise.resolve();
    next(13.17);M.tick(a);
    assert.equal(net.stats.texts,mode==='offline'?1:0);
    const [note]=M.list(a)[0].history;
    if(mode==='wait')assert.equal(note.source,'jev');
    if(mode==='offline')assert.equal(note.source,'local');
  }
});

test('A familiar place revives a faded custom after 20 game years. Calendar jumps do not add visits',async()=>{
  const {a,b,c,M,first,next,ctx,reload,net,state}=scene();
  first();
  next(13);M.tick(a);
  const visit=d=>{
    for(const h of [13.4,13.6,14,14.4,18.5])next(h,d);
    assert.equal(state.sessions.length,1);
    a.at=b.at='pub';next(19,d);next(19.1,d);next(19.2,d);next(21,d);
    for(const n of [a,b]){n.at=n.home;n.plan=[{kind:'home',place:n.home,s:0,e:24}];}
  };
  visit(12);
  const key=M.list(a)[0].id;
  for(let i=0;i<40;i++){
    M.share(a,c,{id:'filler/'+i,kind:'company',place:'park',private:true},
      [{text:'At the park together.',meaning:100},{text:'I remember the park.',meaning:100}]);
  }
  assert.equal(M.list(a).length,18);
  reload();next(12,565);
  const e=M.get(a,key);
  assert.equal(ctx.generations.s.years-e.year,20);
  assert.equal(e.tradition.state,'dormant');assert.equal(e.tradition.count,1);assert.equal(net.stats.texts,2);
  ctx.life={jev:{available:true}};
  ctx.npcs.choose=async()=>({src:'jev',key:'invite'});
  a.at='pub';
  let d=566;
  for(;d<625&&e.tradition.state==='dormant';d++)next(13,d);
  assert.equal(e.tradition.state,'wish');
  assert.equal(e.cue,'place');
  a.at=a.home;
  d=e.tradition.nextDay;
  assert.equal((d-1)%7,4);
  next(13,d);M.tick(a);await Promise.resolve();next(13.17,d);M.tick(a);
  assert.equal(e.tradition.state,'proposed');
  visit(d);
  assert.equal(e.tradition.count,2);
  assert.equal(M.get(b,key).tradition.count,2);
  d+=7;
  next(13,d);M.tick(a);await Promise.resolve();next(13.17,d);M.tick(a);
  b.needs.energy=.1;
  for(const h of [13.4,13.6,14,14.4])next(h,d);
  assert.equal(e.tradition.state,'ended');assert.equal(M.get(b,key).tradition.state,'ended');
  assert.equal(net.stats.texts,6);
  assert.equal(net.stats.read,6);
});
test('An unresolved hurt or a boundary prevents a new fond tradition',()=>{
  for(const cause of ['hurt','avoids']){
    const {ctx,a,b,at,M}=scene();
    if(cause==='hurt')ctx.generations.bonds={get:()=>({hurt:true})};
    else ctx.minds={avoids:id=>id===a.id};
    M.observe([a,b]);at(5,19.16);M.observe([b,a]);
    assert.equal(M.list(a).length,0);assert.equal(M.list(b).length,0);
  }
});
test('Only the participants in a genuine accepted handover keep a private work memory',()=>{
  const {ctx,a,b,c,M}=scene();
  const e={from:a.id,to:b.id,id:'relief',kind:'work'};
  ctx.bus.emit('town:support',e);assert.equal(M.list(a).length,0);
  ctx.town.support={list:()=>[{...e,grateful:true}]};
  ctx.awareness={canSee:()=>true};
  ctx.bus.emit('town:support',e);
  assert.equal(M.list(a)[0].kind,'work');assert.equal(M.list(a)[0].tradition,undefined);
  assert.equal(M.list(b)[0].private,true);assert.equal(M.list(c).length,0);
  assert.notEqual(M.list(a)[0].text,M.list(b)[0].text);
});
test('Dinner needs two served plates from the same tray. Everyday memories leave space for a date',()=>{
  const {M,a,b,c,at}=scene();
  const place='home';
  for(const n of [a,b]){
    n.home=n.at=place;
    n.life.acts=[{s:18,e:20,eat:'sunday'}];
  }
  const tray={cook:b.id};
  M.dinner(a,'sunday',place,tray);
  M.dinner(b,'sunday',place,{...tray});
  assert.equal(M.list(a).length,0);
  M.dinner(b,'sunday',place,tray);
  assert.equal(M.list(a).length,1);assert.equal(M.list(c).length,0);
  at(6,19);
  const second={...tray};
  M.dinner(a,'sunday',place,second);M.dinner(b,'sunday',place,second);
  assert.equal(M.list(b)[0].cue,'dinner');
  assert.equal(M.list(a)[0].recalls,0);
  for(let i=0;i<30;i++)M.share(a,b,{id:'help'+i,kind:'work',private:true},
    [{text:'A break.'},{text:'I helped.'}]);
  assert.equal(M.list(a).length,4);
  assert.equal(M.list(b).length,4);
  a.at=b.at='pub';M.meeting(a,b,'date','pub',true);
  assert.ok(M.list(a)[0].first);
  assert.ok(M.list(b)[0].first);
});



