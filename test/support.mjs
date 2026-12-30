import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { Agency } from '../src/town/agency.js';
import { willingness } from '../src/town/reciprocity.js';
import { DAY } from '../src/town/util.js';
import { TimeSystem } from '../src/core/time.js';
import { bus } from '../src/core/events.js';
import { catchUp } from '../src/ui/away-simulation.js';
import { Network } from '../src/phones/core.js';
import { Aftercare } from '../src/town/aftercare.js';
import { Ledger } from '../src/econ/ledger.js';
import { shareConcern } from '../src/town/support-actions.js';
import { checkOffer, supportOptions, supportTry } from '../src/lives/food-offer.js';

function village(){
  const time={hour:9,day:1,worldSeconds:9*3600};
  const list=['a','i','c','w','x'].map(id=>({id,age:24,role:'townsfolk',rel:new Map(),
    plan:[{s:0,e:24,kind:'home'}],life:{health:1},needs:{energy:.8},traits:[]}));
  const [a,b,c,w,x]=list,calls=[],attempts=[];
  const options=[{action:'offer',key:'current',label:'Offer company'}];
  const ctx={time,npcs:{list,get:id=>list.find(n=>n.id===id)},bus:new EventEmitter(),town:{},
    lives:{supportOptions:()=>options,supportTry(n,v,key){
      attempts.push({n:n.id,v:v.id,key});return {state:'started',text:'I sent a message.'};
    }}};
  const A=ctx.town.agency=new Agency(ctx),S=ctx.town.support=A.support;
  S.daily();
  const wait=t=>{time.worldSeconds+=t;time.hour=time.worldSeconds%DAY/3600;
    time.day=Math.floor(time.worldSeconds/DAY)+1;S.daily();};
  const gift={id:'gift',from:a,to:b,kind:'errand',text:'Collected a private parcel.'};
  const ask={id:'ask',person:c,knownBy:b,kind:'company',text:'I feel lonely.',until:time.worldSeconds+8*3600};
  function model(){ctx.life={jev:{available:true}};
    ctx.npcs.choose=(n,kind,q)=>new Promise(resolve=>calls.push({kind,q,resolve}));}
  return {ctx,A,S,a,b,c,w,x,calls,model,options,gift,ask,attempts,wait};
}
test('only the recipient decides to return a kindness, once, without creating another debt',()=>{
  const {S,a,b,c,A,wait,gift}=village();
  assert.equal(S.give(gift).status,'open');
  assert.equal(S.list(a)[0].grateful,undefined);assert.equal(S.list(a)[0].status,'appreciated');
  assert.equal(S.give(gift),undefined);
  assert.equal(S.trust(b,a),4);assert.equal(S.bias(b,a,'company'),9);
  assert.equal(S.thank(c,'gift'),false);
  assert.equal(S.thank(b,'gift'),true);assert.equal(S.thank(b,'gift'),false);
  const saved=A.serialize();A.load(saved);
  assert.equal(S.list(a)[0].thanks,S.list(b)[0].thanks);
  wait(DAY);
  S.give({id:'return',from:b,to:a,kind:'visit'});
  assert.equal(S.list(b)[1].status,'returned');
  assert.equal(S.list(b)[1].followup,'return');assert.equal(S.list(a)[0].status,'appreciated');
  assert.ok(!S.open(b,a)&&!S.open(a,b));
  assert.equal(saved.support.people.find(([id])=>id===b.id)[1].rows[0].status,'open');
  assert.equal(S.give(gift),undefined);
});
test('same free time, same opportunity, different personal experience, or no spare resources',()=>{
  const {S,ctx,A,wait,gift,b,a,c,ask,options,attempts}=village();
  const v=S.need(ask),empty=A.serialize();
  assert.equal(willingness(S,b,v,options).chance,36);
  S.tick(b);assert.equal(v.state,'deferred');assert.equal(attempts.length,0);
  A.load(empty);
  S.give(gift);const saved=A.serialize();
  ctx.lives.supportOptions=()=>[];S.tick(b);assert.equal(attempts.length,0);
  ctx.lives.supportOptions=()=>options;b.plan[0].kind='work';S.tick(b);assert.equal(attempts.length,0);
  b.plan[0].kind='home';
  A.load(saved);wait(1200);
  const row=S.needs(b)[0];
  assert.equal(willingness(S,b,row,options).chance,50);
  S.tick(b);assert.equal(attempts.length,1);assert.equal(row.inspired,'gift');
  assert.equal(S.list(c).length,0);assert.equal(row.state,'started');
  assert.equal(S.close(b,'ask','done','A promise.'),undefined);
  S.give({from:b,to:c,kind:'company',id:'visit',needId:row.id});
  assert.equal(row.state,'done');assert.equal(row.followup,'visit');
  assert.equal(S.list(b)[1].status,'forward');assert.equal(S.list(b)[1].followup,'visit');
  assert.equal(S.list(a).length,1);assert.equal(S.list(c)[0].origin,undefined);
  assert.equal(S.trust(c,a),0);assert.equal(S.list(a)[0].followup,undefined);
});
test('personal dependability never travels through a wall or gives away who needed help',()=>{
  const {ctx,S,a,b,w,x,gift}=village();
  ctx.awareness={sense:(who,what)=>who===x&&what===b?'heard':'seen'};
  for(const n of [w,x])n.rel.set(a.id,{aff:15});
  S.give({...gift,witnesses:[w,x,b,w]});
  assert.equal(S.trust(w,a),1);assert.equal(S.trust(x,a),0);
  assert.deepEqual(S.list(w).map(v=>v.to),[null]);
  assert.doesNotMatch(JSON.stringify(S.list(w)),/private|parcel|gift/);
  S.give({...gift,kind:'care',id:'care',witnesses:[w]});assert.equal(S.trust(w,a),1);
  b.age=12;S.give({...gift,id:'play',witnesses:[w]});
  assert.equal(S.trust(w,a),1);assert.equal(S.list(b)[0].status,'appreciated');
  assert.equal(S.need({id:'school',person:b,knownBy:w,kind:'company',until:DAY}),undefined);
});
test('requests never count as help, repeated discretionary asks can tire someone, essentials cannot',()=>{
  const {S,a,b,c,wait}=village();
  for(let i=0;i<5;i++){
    const req={id:'q'+i,from:a,to:b,kind:'errand'};
    S.request(req);assert.equal(S.request(req),undefined);
    S.request({...req,id:'food'+i,from:c,kind:'groceries'});
  }
  assert.equal(S.pressure(b,a),6);assert.equal(S.bias(b,a,'errand'),-6);
  assert.equal(S.bias(b,a,'groceries'),0);assert.equal(S.pressure(b,c),0);
  assert.equal(S.pressure(a,b),0);assert.equal(S.list(b).length,0);
  wait(5*DAY);assert.equal(S.pressure(b,a),0);
});
test('an opportunity is personal and expires, an acknowledged gift need not be repaid',()=>{
  const {S,ask,b,a,wait,gift}=village();
  S.give(gift);S.need(ask);S.need({...ask,id:'copy'});assert.equal(S.needs(b).length,1);
  wait(31*DAY);S.tick(b);
  assert.equal(S.list(b)[0].status,'released');assert.equal(S.trust(b,a),1);
  assert.equal(S.needs(b)[0].state,'expired');
  wait(20*DAY);assert.equal(S.trust(b,a),0);
});
test('a personal decision can defer an offer, decline gracefully or start real contact',async()=>{
  const {S,b,a,wait,gift,ask,model,calls,attempts}=village();
  model();S.give(gift);const v=S.need({...ask,person:a});S.tick(b);
  assert.equal(calls[0].q.state.helped_me,true);assert.equal(calls[0].kind,'support');
  assert.doesNotMatch(JSON.stringify(calls[0].q),/private|parcel|gift|lonely/);
  calls[0].resolve({src:'jev',key:'defer'});await Promise.resolve();S.tick(b);
  wait(3500);S.tick(b);assert.equal(calls.length,1);
  wait(100);S.tick(b);assert.equal(calls.length,2);
  assert.ok(!calls[1].q.options.defer);calls[1].resolve({src:'jev',key:'offer',conf:.64});
  await Promise.resolve();S.tick(b);
  assert.equal(v.source,'jev');assert.equal(v.earlier.action,'defer');assert.equal(attempts.length,1);
  S.close(b,v.id,'declined','No thank you.');wait(3601);S.tick(b);
  assert.equal(attempts.length,1);assert.equal(S.list(b)[0].status,'open');
  assert.equal(S.needs(a).length,0);assert.equal(S.pressure(b,a),0);
});
test('a late model answer cannot replace current consent, duties, resources or a loaded save',async()=>{
  for(const cause of ['deadline','death','work','care','slot','supplies','changed','departed']){
    const {S,A,b,c,ask,options,model,calls,attempts,wait}=village();
    model();S.need(ask);S.tick(b);
    if(cause==='deadline')wait(2000);
    if(cause==='death')c.life.dead=true;
    if(cause==='work')b.plan[0].kind='work';
    if(cause==='care')b.life.today={caring:true};
    if(cause==='slot'){const save=A.serialize();A.load();A.load(save);}
    if(cause==='supplies')options.length=0;
    if(cause==='changed')options[0]={...options[0],key:'other'};
    if(cause==='departed')b.departed=true;
    calls[0].resolve({src:'jev',key:'offer'});await Promise.resolve();S.tick(b);
    assert.equal(attempts.length,0,cause);
  }
});
test('ordinary help, duplicate callbacks and brief sightings keep bounded history across slots',()=>{
  const {S,A,a,b,x,w,gift,wait,ctx}=village();
  const initial=A.serialize();
  S.give(gift);
  ctx.awareness={sense:()=> 'seen'};b.rel.set(x.id,{aff:50});
  for(let i=0;i<100;i++){
    wait(3800);
    S.give({from:x,to:w,kind:'mentor',id:'work'+i,witnesses:[b]});
    S.give({...gift,from:'player',id:'small'+i,noObligation:true});
  }
  assert.equal(S.list(b).length,20);assert.equal(S.list('player').length,20);
  assert.equal(S.book(b).seen.length,64);assert.equal(S.list(b).filter(r=>r.status==='witnessed').length,0);
  assert.equal(S.open(b,a).id,'gift');
  A.load(initial);assert.equal(S.list(b).length,0);assert.equal(S.list('player').length,0);
});

test('ninety daily catch-up budgets and reloads release an intention, preserving acknowledged help without invented returns',()=>{
  const {ctx,A,S,a,b,options,ask,gift,attempts}=village();
  const time=ctx.time=new TimeSystem({startHour:9}),step=()=>{};
  Object.assign(ctx,{bus,brain:{},settings:{get:()=>24},ui:{pushModal:step,popModal:step},
    generations:{update:step},econ:{update:step},minds:{update:step},phones:{update:step}});
  ctx.npcs.resync=step;
  let slices=0;
  ctx.lives.runSchedules=run=>run(()=>{
    slices++;
    S.daily();S.tick(b);
    S.give({id:'fabricated',from:b,to:a,kind:'company'});
    S.need({...ask,id:'fabricated',until:time.worldSeconds+3600});
  });
  ctx.town.update=step;
  S.give(gift);
  S.thank(b,'gift');
  const v=S.need({...ask,person:a});
  assert.ok(willingness(S,b,v,options).query.state.helped_me);
  for(let day=0;day<90;day++){
    const t0=Date.parse('1987-01-01T12:00:00Z')+day*DAY*1000;
    const save={savedAt:new Date(t0).toISOString(),awayHours:24,time:time.serialize(),
      agency:JSON.parse(JSON.stringify(A.serialize()))};
    A.load();A.load(save.agency);time.load(save.time);
    const r=catchUp(ctx,save,t0+DAY*1000);
    assert.equal(r.minutes,1440);assert.equal(S.list(b).length,1);
    assert.equal(S.needs(b).length,1);
    assert.equal(S.needs(b)[0].state,'expired');
    assert.equal(attempts.length,0);
  }
  assert.equal(slices,12960);assert.equal(time.day,91);
  const snapshot=JSON.parse(JSON.stringify(A.serialize()));
  A.load();A.load(snapshot);
  assert.equal(S.list(b)[0].status,'released');assert.equal(S.trust(b,a),1);
  const {send,read}=aftercare(ctx,a,b);
  send();time.update(1200/time.timeScale);read();
  const fresh=S.needs(b)[0];
  const response=willingness(S,b,fresh,options);
  assert.equal(fresh.kind,'aftercare');
  assert.equal(response.query.state.helped_me,false);
  assert.equal(response.chance,83); // 36 + 45 for friendship and 2 for faded trust
  assert.equal(S.bias(b,a,'aftercare'),1);
  assert.equal(S.list(b).length,1);
});

function aftercare(ctx,n,m){
  const P={npc:ctx.npcs.get,has:()=>true,name:x=>x,show(){},asleep:()=>false,atWork:()=>false};
  const network=new Network(ctx,P,()=>{});
  ctx.phones={network,has:P.has,contacts:()=>[{id:m.id}],text:network.text.bind(network)};
  n.rel.set(m.id,{aff:60});m.rel.set(n.id,{aff:60});
  const ledger=new Ledger(ctx);
  ledger.open(n.id,'npc',n.id,3);ledger.open(m.id,'npc',m.id,54);ledger.seal(149);
  ctx.econ={account:id=>({balance:ledger.balance(id)}),pay:ledger.pay.bind(ledger)};
  const society=ctx.town.society={ctx,U:ctx.town.support.U,state:{},record(){}};
  const c=society.aftercare=new Aftercare(society);
  function send(){c.setback(n.id,'a private medical event');c.data.requests[0].due=c.U.now();c.tick();}
  const read=()=>{network.tick();c.tick();};
  const funds=()=>[ledger.balance(n.id),ledger.balance(m.id),ledger.audit().grand,ledger.audit().drift];
  return {network,ledger,society,c,send,read,funds};
}

test('a £6 loan needs an actual private request, read receipt and agreement. Payment and repayment each happen once',async()=>{
  const {ctx,A,S,a,b,c,wait,model,calls}=village();
  const {send,read,network,society,ledger,funds}=aftercare(ctx,a,b);
  model();send();
  const msgs=network.saveRequests();
  assert.equal(msgs.length,1);assert.doesNotMatch(JSON.stringify(msgs),/medical/);
  assert.equal(S.needs(b).length,0);
  assert.deepEqual(funds(),[3,54,1192000,0]);
  network.loadRequests(msgs);
  wait(1200);read();S.tick(b);
  assert.equal(calls.length,1);assert.ok(calls[0].q.options.lend);
  assert.doesNotMatch(JSON.stringify(calls[0].q),/medical|54/);
  assert.equal(S.needs(c).length,0);
  assert.deepEqual(funds(),[3,54,1192000,0]);
  calls[0].resolve({src:'jev',key:'lend'});await Promise.resolve();S.tick(b);S.tick(b);read();
  assert.equal(S.needs(b)[0].state,'done');
  assert.equal(S.list(a)[0].status,'appreciated');assert.equal(S.list(a)[0].amount,6);
  assert.deepEqual(funds(),[9,48,1192000,0]);
  society.state=structuredClone(society.state);
  A.load(A.serialize());ledger.pay('outside',a.id,12,'a shift');
  wait(3*DAY);read();read();
  assert.deepEqual(funds(),[15,54,1192000,0]);
  assert.equal(society.aftercare.data.loans.length,0);
  assert.equal(S.list(a).length,1);assert.equal(S.list(b).length,1);
});

test('saying no, a lost opportunity, or choosing to check in all leave the borrower and helper wallets alone',async()=>{
  for(const key of ['pass','check','lost']){
    const {ctx,S,a,b,wait,model,calls}=village();
    const {send,read,funds,ledger,c}=aftercare(ctx,a,b);
    model();send();wait(1200);read();S.tick(b);
    if(key==='lost')ledger.pay(b.id,'outside',30,'food');
    const before=funds();
    calls[0].resolve({src:'jev',key:key==='lost'?'lend':key});await Promise.resolve();S.tick(b);
    assert.equal(S.list(a).length,0);
    wait(1200);read();
    assert.equal(S.list(a).length,key==='check'?1:0);
    assert.deepEqual(funds(),before);assert.equal(c.data.loans.length,0);
    assert.equal(S.pressure(b,a),0);
  }
});

test('evening confidence survives the night but a new disclosure, restock or revoked consent prevents a visit',()=>{
  for(const mode of ['yes','new','restock','changed','revoke']){
    const {ctx,S,a,b,wait,A}=village(),{network}=aftercare(ctx,a,b);
    ctx.phones.contacts=id=>[{id:id===b.id?a.id:b.id}];
    const stock={a:{food:0},i:{food:9}};
    ctx.econ.pantry=id=>stock[id];
    for(const n of [a,b]){
      Object.assign(n,{home:n.id,inside:true,at:a.id,position:{x:0,z:0}});
      n.life={health:1,today:{}};n.plan[0].place=n.id;n.needs.hunger=.2;
    }
    const L={ctx,now:()=>ctx.time.worldSeconds,hour:()=>ctx.time.hour,day:()=>ctx.time.day,
      homes:new Map([[a.id,[a]],[b.id,[b]]]),byId:new Map([[a.id,a],[b.id,b]]),hash:()=>5,
      door:()=>({x:0,z:0}),blockNow:n=>n.plan[0],home:{st:()=>({})},econ:()=>ctx.econ};
    wait(11*3600);
    const lead=shareConcern(ctx,a,b);b.at=b.home;
    assert.deepEqual(supportOptions(L,b,lead),[]);
    wait(13*3600);a.life.today={};A.load(JSON.parse(JSON.stringify(A.serialize())));
    const v=S.needs(b)[0];assert.equal(supportOptions(L,b,v).length,1);
    assert.equal(supportTry(L,b,v,'offer').state,'started');v.state='started';
    if(mode==='new')a.life.today.confided={id:'new',to:'other',kind:'groceries'};
    if(mode==='restock')stock.a.food=2;
    wait(1200);network.tick();checkOffer(L,b);
    assert.equal(b.life.supportVisit.yes,!['new','restock'].includes(mode));
    if(mode==='changed')stock.a.food=4;
    if(mode==='revoke')delete a.life.today.invite;
    if(mode!=='yes'){
      wait(1200);network.tick();checkOffer(L,b);
      assert.equal(stock.i.food,9);assert.equal(S.list(a).length,0);
      assert.equal(b.life.supportVisit,undefined);
    }
  }
});
