import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Attachment } from '../src/town/attachment.js';
import { knownLoss } from '../src/town/attachment-loyalty.js';
import { DAY } from '../src/town/util.js';

function village(){
  const list=['Ada','Bert','Cory'].map((id,x)=>({
    id,first:id,name:id,role:'townsfolk',age:34,home:id,at:'park',settled:true,
    position:{x,y:0,z:0},speed:0,inside:false,traits:x===0?['loyal','sensitive']:['guarded'],
    plan:[{s:0,e:24,kind:'leisure',place:'park'}],rel:new Map(),
    needs:{energy:.7,stress:.1,hunger:.22},life:{health:1,today:{}}
  }));
  const [a,b,c]=list;
  for(const n of list)for(const p of list)if(n!==p)n.rel.set(p.id,{aff:70,kind:'friend'});
  const time={day:1,hour:10,worldSeconds:36000};
  const ctx={time,bus:new EventEmitter(),town:{},player:{position:{x:1,y:0,z:0}},
    awareness:{canSee:(n,p)=>!n.blocked&&!p.hidden},
    npcs:{list,get:id=>list.find(n=>n.id===id)},
    phones:{has:()=>true,contacts:id=>list.filter(n=>n.id!==id),text:()=>true}};
  const A=ctx.town.attachment=new Attachment(ctx);
  const at=(d,h)=>Object.assign(time,{day:d,hour:h,worldSeconds:(d-1)*DAY+h*3600});
  const sample=(day,h=10,who=list)=>{
    for(let k=0;k<6;k++){at(day,h+k/6);A.observe(who);}
  };
  const regular=()=>{for(let d=1;d<=3;d++)sample(d);};
  const miss=()=>{b.position.x=15;b.at=b.home;sample(4);};
  const row=()=>A.get(a,b);
  return {A,a,b,c,ctx,list,at,sample,regular,miss,row};
}

test('regular companions can experience the same gap differently. The absent friend cannot observe it',()=>{
  const {A,a,b,c,ctx,regular,miss,row,sample}=village();
  regular();assert.deepEqual(row().pattern.days,[1,2,3]);assert.equal(row().pattern.interval,1);
  assert.ok(row().importance>A.get(c,b).importance);
  miss();assert.equal(row().misses,1);assert.equal(row().phase,'missing');
  assert.ok(row().worry>A.get(c,b).worry);assert.equal(A.get(b,a).misses,0);
  assert.equal(row().history[0].place,'park');
  const saved=JSON.parse(JSON.stringify(A.serialize()));
  A.load(saved);assert.equal(row().misses,1);
  sample(4);assert.equal(row().misses,1);
  b.position.x=1;b.at='park';sample(4,11);
  assert.equal(row().worry,0);assert.equal(row().phase,'close');
  assert.ok(row().relief>0);assert.equal(a.rel.get(b.id).aff,70);
  A.load();assert.equal(row(),undefined);assert.equal(A.get(c,b),undefined);
});

test('the same day repeated, unrelated hours and inconsistent intervals never establish a routine',()=>{
  for(const runs of [[[1,10],[1,10],[1,10]],[[1,10],[2,14],[3,19]],[[1,10],[2,10],[6,10]]]){
    const {sample,row}=village();for(const [d,h] of runs)sample(d,h);
    assert.equal(row().pattern.interval,0);
  }
});

test('earlier irregular encounters cannot hide a genuine afternoon routine or pay twice for it',()=>{
  const {a,b,row,sample}=village();
  for(let d=1;d<=3;d++){
    a.at=b.at='bakery';sample(d,7+d);
    const before=row().importance;
    a.at=b.at='park';sample(d,16);
    assert.equal(row().importance,before);
  }
  assert.equal(row().pattern.place,'park');assert.equal(row().pattern.interval,1);
  assert.equal(row().days,3);
  b.at='library';b.position.x+=20;sample(4,16);
  assert.equal(row().phase,'missing');
});

test('no absence without fresh sustained observation at the right place and time',()=>{
  for(const why of ['elsewhere','blocked','paused','away','sick','caring','onBus','hidden','absent','weekend','short','unknown','stale']){
    const {A,a,b,ctx,regular,miss,row,sample,at}=village();
    regular();
    if(why==='elsewhere')a.at='library';
    if(why==='blocked')a.blocked=true;
    if(why==='paused')ctx.time.paused=true;
    if(why==='away')ctx.catchingUp=true;
    if(why==='sick'||why==='caring')a.life.today[why]=true;
    if(why==='onBus'||why==='hidden')a[why]=true;
    if(why==='absent')a.position.z=20;
    if(why==='unknown')ctx.npcs.get=id=>id===a.id?a:undefined;
    if(why==='stale')ctx.world={isIndoors:()=>null},a.inside=true;
    if(why==='short'){b.position.x=20;at(4,10.75);A.observe([a]);}
    else if(why==='weekend'){b.position.x=20;sample(6);}
    else miss();
    assert.equal(row().misses,0,why);
  }
});

test('a school day at a desk differs from the playground, a holiday or a weekend',()=>{
  for(const why of ['ordinary','playground','holiday','weekend']){
    const {a,b,list,regular,sample,row}=village();
    for(const n of list){
      n.age=12;n.at='school';
      Object.assign(n.plan[0],{kind:'school',place:'school',tag:'desk'});
    }
    regular();assert.equal(row().pattern.session,'desk');
    b.at=b.home;b.position.x=30;
    if(why==='holiday')Object.assign(a.plan[0],{kind:'away',act:'holiday'});
    if(why==='playground')a.plan[0].tag='playground';
    sample(why==='weekend'?6:4);
    assert.equal(row().misses,why==='ordinary'?1:0,why);
  }
});

test('a changed plan suppresses worry until a routine really resumes, including player plans',()=>{
  const {A,a,b,ctx,row,regular,sample}=village();
  a.relationshipWithPlayer=55;
  for(let d=1;d<=3;d++){
    sample(d);
    ctx.bus.emit('npc:dialogueEnd',{npc:a,transcript:[{role:'player',text:'How’s it going?'},{role:'npc',text:'Lovely, thanks.'}]});
  }
  assert.equal(A.get(a,'player').pattern.interval,1);
  ctx.bus.emit('phones:plan',{npc:a.id,state:'done',result:'playerCancelled'});
  A.excuse(a,b,ctx.time.worldSeconds+DAY,'They said they’re away.');
  b.position.x=ctx.player.position.x=30;sample(4);sample(5);sample(8);
  assert.equal(A.get(a,'player').misses,0);assert.equal(row().misses,0);
});

test('children can miss companions, but can never initiate an adult welfare visit',()=>{
  const {A,a,b,c,regular,miss,row}=village();
  a.age=b.age=c.age=10;regular();miss();assert.ok(row().worry>0);
  A.tick(a);assert.equal(row().decision,undefined);assert.equal(row().contact,undefined);
});

test('a real response, slot change or new duty invalidates a pending check-in',async()=>{
  for(const why of ['load','duty','heard','cancel','deadline','apply']){
    const {A,a,b,ctx,regular,miss,row,at}=village();
    regular();miss();
    let answer,request;
    ctx.life={jev:{available:true}};ctx.npcs.choose=(n,k,q)=>new Promise(resolve=>{answer=resolve;request=q;});
    A.tick(a);
    assert.ok(request?.options.check,why);assert.doesNotMatch(JSON.stringify(request),/Bert|Cory/);
    if(why==='load')A.load(A.serialize());
    if(why==='duty')a.plan[0].kind='work';
    if(why==='heard')A.contact(a,b,{kind:'reply'});
    if(why==='cancel')A.excuse(a,b,ctx.time.worldSeconds+DAY,'A change of plans.');
    if(why==='deadline')at(4,12);
    answer({src:'jev',key:'wait',conf:.5});await Promise.resolve();
    ctx.life.jev.available=false;
    if(why!=='load')A.tick(a);
    if(why==='apply'){
      assert.equal(row().decision.source,'jev');
      assert.equal(row().next,ctx.time.worldSeconds+10800);
    }else assert.equal(row().decision,undefined,why);
  }
});

test('an unanswered concern eventually quietens without damaging the relationship',()=>{
  const {A,a,b,regular,miss,row,sample}=village();
  regular();miss();sample(5);sample(10);
  assert.equal(row().phase,'close');assert.equal(row().worry,0);
  assert.equal(row().pattern.suspended,true);assert.equal(a.rel.get(b.id).aff,70);
  const stale=row().history.length;sample(11);assert.equal(row().history.length,stale);
  for(let day=12;day<45;day++){sample(day);A.contact(a,b,{kind:'reply'});}
  assert.ok(row().history.length<=12);assert.ok(row().recent.length<=6);
});

test('observer movement still supplies evidence, using local choices. Travel, catch-up and Q freezes do not',()=>{
  const {ctx,regular,miss,row,A,a,b}=village();
  ctx.brain={fastForward:true};ctx.observer={rate:50};ctx.life={jev:{available:true}};
  ctx.npcs.choose=()=>assert.fail('accelerated activity cannot call Jev');
  regular();miss();assert.equal(row().misses,1);
  A.tick(a);assert.equal(row().decision.source,'local');
  for(const flag of ['travelRun','hold','paused']){
    ctx.time[flag]=true;
    assert.equal(A.running(),false);
    delete ctx.time[flag];
  }
  ctx.catchingUp=true;assert.equal(A.running(),false);
  assert.equal(A.contact(a,b,{id:'fiction',kind:'chat'}),undefined);
});

test('adult player recognition needs a real exchange and a gap at the usual place. A denial and a childhood interaction stay out',()=>{
  const {ctx,a,A,at,sample}=village();
  const talk=(attachmentPrivate=false)=>ctx.bus.emit('npc:dialogueEnd',{npc:a,attachmentPrivate,
    transcript:[{role:'player',text:'Hello again.'},{role:'npc',text:'Good to see you.'}]});
  const row=()=>A.get(a,'player');
  a.relationshipWithPlayer=55;
  a.age=15;talk();assert.equal(row(),undefined);
  a.age=32;talk(true);assert.equal(row(),undefined);
  for(let day=1;day<=3;day++){at(day,10);talk();talk();}
  assert.equal(row().days,3);assert.equal(row().importance,55);
  ctx.player.position.x=25;sample(4);assert.equal(row().phase,'missing');
  assert.equal(a.needs.stress,.1);
  A.tick(a);assert.equal(row().decision,undefined);
  ctx.player.position.x=1;talk();assert.equal(row().phase,'close');assert.ok(row().relief);
});

test('a known relocation excuses only those involved. Only notified friends learn of a loss',()=>{
  const {a,b,c,A,ctx,regular,miss,row}=village();
  regular();ctx.bus.emit('generations:home',{ids:[a.id,b.id],move:{movers:[b.id]}});
  miss();assert.equal(row().phase,'close');assert.equal(A.get(c,b).misses,1);
  b.life.dead=true;ctx.bus.emit('generations:farewell',{ids:[b.id,c.id]});
  assert.equal(A.get(c,b).phase,'grieving');assert.equal(row().phase,'close');
  assert.equal(A.get(c,b).loyalty.loss.place,'park');
  b.life.dead=false;
  A.contact(c,b,{kind:'chat'});
  assert.equal(A.get(c,b).phase,'grieving');
});

test('a temporary loss ends only on direct evidence of a return, keeping both sides through reload',()=>{
  const {A,a,b,ctx,row,regular,sample}=village();
  regular();b.life.dead=true;knownLoss(ctx,a,b,'friend');
  const before=A.get(b,a).days;
  sample(4);assert.equal(A.get(b,a).days,before);
  A.load(A.serialize());b.life.dead=false;
  ctx.bus.emit('wellbeing:return',{npc:b.id});
  assert.equal(row().phase,'grieving');
  sample(5);assert.equal(row().phase,'close');
  assert.ok(row().history.some(h=>h.kind==='returned'));
  assert.equal(row().loyalty.loss,undefined);
});

test('a request for space prevents routine growth even if sharing the same place',()=>{
  const {A,a,b,row,regular,sample}=village();
  regular();A.outcome(a,row(),'space','Please leave it.');
  const before=structuredClone(row());
  sample(4);A.contact(a,b,{kind:'chat',quality:3,place:'park'});
  assert.deepEqual(row(),before);
});

test('a returned relative can be recognised at home without learning a domestic attendance routine',()=>{
  const {A,a,b,ctx,row,regular,sample}=village();
  regular();b.life.dead=true;knownLoss(ctx,a,b,'family');b.life.dead=false;
  a.at=b.at=a.home;a.inside=b.inside=true;
  a.blocked=true;sample(4);assert.equal(row().phase,'grieving');
  a.blocked=false;sample(5);assert.equal(row().phase,'close');
  assert.equal(row().pattern.place,'park');assert.equal(row().extra,undefined);
});

test('sharing a workplace distinguishes strangers, familiar colleagues and a close friend',()=>{
  const {A,a,b,c,row,sample}=village();
  for(const n of [a,b,c]){
    n.at='bakery';n.life.shift={place:n.at};n.goalBlock={kind:'work',place:n.at};
  }
  a.rel.delete(c.id);c.rel.delete(a.id);a.rel.get(b.id).aff=15;
  for(let d=1;d<=40;d++)sample(d);
  assert.equal(A.get(a,c),undefined);assert.ok(row().importance<=27);
  assert.ok(A.get(b,a).importance>row().importance);
  b.at=b.home;b.position.x+=15;sample(43);sample(44);
  assert.ok(row().worry>0);assert.ok(row().worry<45);
  assert.equal(a.needs.stress,.1);
});

test('new residents who reuse an id never inherit old expectations or trigger relief',()=>{
  const {a,b,A,ctx,regular,row,miss}=village();
  regular();miss();
  const old=A.serialize();b.name='Drew';
  A.load(old);assert.equal(row(),undefined);
  A.observe(ctx.npcs.list);assert.ok(!A.list(a).some(r=>r.person===b.id));
  assert.equal(A.list(b).length,0);
});

test('repeated unexplained gaps unsettle a close friend. Contact can ease the worry without changing affinity',()=>{
  const {a,b,A,regular,row,miss,sample}=village();
  regular();miss();sample(5);
  assert.ok(row().worry>=45);assert.match(row().reason,/drifting/);assert.ok(a.needs.stress>.1);
  A.contact(a,b,{kind:'reply',quality:1});
  assert.equal(row().history.filter(h=>h.kind==='replied').length,1);
  assert.ok(!row().history.some(h=>h.kind==='reunited'));
  assert.ok(Math.abs(a.needs.stress-.1)<1e-8);
  assert.equal(a.rel.get(b.id).aff,70);
});
