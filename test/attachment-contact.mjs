import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Network } from '../src/phones/core.js';
import { People } from '../src/phones/people.js';
import { patchPlan } from '../src/npc/schedule.js';
import { Attachment } from '../src/town/attachment.js';
import { Support } from '../src/town/support.js';
import { tryContact, tickContact, contactOptions } from '../src/town/attachment-contact.js';

function scene(){
  const list=['Alice','Bert','Carla'].map(id=>({id,first:id,name:id,role:'townsfolk',age:33,
    life:{today:{},acts:[],health:.88},home:id,at:id,inside:true,settled:true,hidden:true,
    rel:new Map(),needs:{energy:.75,hunger:.2,social:.28,stress:.2},
    plan:[{s:0,e:24,kind:'home',place:id}]}));
  const [a,b,c]=list;
  for(const n of list){
    n.friends=list.filter(x=>x!==n);
    for(const p of n.friends)n.rel.set(p.id,{aff:85,kind:'friend'});
  }
  const food={food:4},money={balance:3};
  const time={worldSeconds:36000,day:1,hour:10};
  const ctx={time,town:{},bus:new EventEmitter(),npcs:{list,get:id=>list.find(n=>n.id===id)},
    econ:{pantry:()=>food,account:()=>money},lives:{divert(id,o){
      const n=ctx.npcs.get(id);
      n.plan=patchPlan(n.plan,o.from,o.until,o.kind,o.place,{act:o.reason});
      return true;
    }}};
  const P=new People(ctx),net=new Network(ctx,P,()=>{});
  ctx.phones={people:P,network:net,has:id=>P.has(id),contacts:id=>P.contacts(id),text:net.text.bind(net)};
  const A=ctx.town.attachment=new Attachment(ctx),S=ctx.town.support=new Support(ctx);
  Object.assign(A.start(a,b),{phase:'missing',worry:64,misses:2,importance:70});
  const row=()=>A.get(a,b);
  const reload=()=>{
    const [saved,receipts,book]=JSON.parse(JSON.stringify([A.serialize(),net.saveRequests(),S.serialize()]));
    A.load(saved);net.loadRequests(receipts);S.load(book);
  };
  const tick=(dt=600)=>{
    time.worldSeconds+=dt;time.hour=(time.worldSeconds/3600)%24;time.day=1+Math.floor(time.worldSeconds/86400);
    net.tick();tickContact(ctx,a,row());
  };
  const send=(key='check')=>assert.equal(tryContact(ctx,a,row(),key).state,'sent');
  return {ctx,a,b,c,time,A,S,net,food,money,row,reload,tick,send};
}

test('Two actual receipts across save and reload. Only the trusted reader learns about loneliness',()=>{
  const {ctx,a,b,c,time,A,S,net,row,reload,tick,send}=scene();
  send();tick(1);
  assert.equal(tryContact(ctx,a,row(),'visit').state,'blocked');
  assert.equal(net.stats.texts,1);assert.equal(row().worry,64);
  reload();time.paused=true;tick(1100);assert.equal(net.stats.read,0);
  time.paused=false;tick(1);
  assert.equal(net.stats.read,1);assert.equal(net.stats.texts,2);
  assert.equal(A.get(b,a).lastKind,'reply');
  assert.equal(row().worry,64);assert.deepEqual(S.needs(a),[]);
  assert.doesNotMatch(JSON.stringify(net.saveRequests()),/lonely|company/);
  reload();tick(1100);tick(1);
  assert.equal(net.requests.size,0);assert.equal(row().contact,undefined);
  assert.equal(row().worry,0);assert.equal(row().lastKind,'reply');
  assert.equal(S.needs(a).length,1);assert.equal(S.needs(a)[0].kind,'company');
  assert.equal(S.needs(a)[0].state,'pending');assert.deepEqual(S.needs(c),[]);
  assert.equal(b.needs.social,.28);assert.equal(S.list(a).length,0);
  assert.equal(b.life.today.confided.id,S.needs(a)[0].id);
  assert.equal(net.box('player').length,0);
});

test('Read a reply on a busy shift without writing another text or abandoning work',()=>{
  const {a,b,net,A,S,tick,row,send,reload}=scene();
  send();
  b.plan[0].kind='work';tick(1100);
  assert.equal(net.stats.read,1);assert.equal(net.stats.texts,1);
  assert.equal(row().worry,64);assert.equal(A.get(b,a),undefined);
  b.plan[0].kind='home';tick(600);
  assert.equal(net.stats.texts,2);assert.equal(row().worry,64);
  a.plan[0].kind='work';reload();
  tick(1);assert.equal(row().worry,64);assert.deepEqual(S.needs(a),[]);
  tick(1100);assert.equal(net.stats.read,2);assert.equal(row().worry,0);
  assert.equal(row().history[0].kind,'replied');assert.equal(net.stats.texts,2);
  assert.equal(S.needs(a)[0].kind,'company');assert.equal(a.plan[0].kind,'work');
});

test('A visit agreed by text does not pull the reader off a new shift',()=>{
  const {a,b,tick,row,send}=scene();
  send('visit');tick(1100);
  assert.equal(row().worry,64);
  a.plan[0].kind='work';tick(1100);
  assert.equal(row().worry,0);assert.equal(row().history[0].kind,'cancelled');
  assert.equal(a.plan[0].kind,'work');assert.equal(b.life.today.expecting,undefined);
});

test('Money trouble is volunteered without revealing savings, creating help or changing balances',()=>{
  const {send,food,money,a,b,S,tick,row}=scene();
  food.food=0;send();tick(1100);
  assert.equal(S.needs(a).length,0);tick(1100);
  const [need]=S.needs(a);
  assert.equal(need.kind,'groceries');assert.equal(need.person,b.id);
  assert.match(row().reason,/Money/);assert.doesNotMatch(row().reason,/3|£/);
  assert.equal(money.balance,3);assert.equal(food.food,0);
});

test('Unanswered or mismatched messages survive neither slot swaps nor expired deadlines',()=>{
  for(const outcome of ['slot','work','edited']){
    const {net,a,b,S,tick,row,send}=scene();
    send();
    if(outcome==='work')b.plan[0].kind='work';
    tick(1100);
    if(outcome==='slot')net.loadRequests();
    if(outcome==='edited')row().contact.reply='money';
    tick(1100);tick(18*3600);
    assert.equal(row().worry,64);assert.equal(row().contact,undefined);
    assert.equal(S.needs(a).length,0);assert.equal(net.requests.size,0);
    assert.doesNotMatch(row().reason,/lonely|Money|work|read/);
  }
});

test('Adults can ask for space. Sick or caring people can explain an absence in private',()=>{
  for(const mode of ['space','sick','caring']){
    const {ctx,a,b,tick,send,row,time}=scene();
    if(mode==='space')b.rel.get(a.id).aff=-1;
    else {b.life.today[mode]=true;b.plan[0].act=mode;}
    send();tick(1100);
    assert.equal(row().spaceUntil,0);assert.equal(row().excusedUntil,undefined);
    tick(1100);
    if(mode==='space'){
      assert.ok(row().spaceUntil>time.worldSeconds);assert.equal(row().worry,64);
      assert.deepEqual(contactOptions(ctx,a,row()),[]);
    }else{
      assert.ok(row().excusedUntil>time.worldSeconds);assert.equal(row().worry,0);
      assert.equal(b.life.today[mode],true);
    }
  }
});

test('A yes is an arrangement. A reunion needs ten minutes together and no gap in observations',()=>{
  const {a,b,send,row,tick,reload,A}=scene();
  send('visit');tick(1100);reload();tick(1100);
  assert.equal(row().history[0].kind,'arranged');assert.equal(a.at,a.home);
  assert.equal(row().lastKind,'reply');assert.equal(a.rel.get(b.id).aff,85);
  tick();a.at=b.home;tick();reload();tick(1200);
  assert.equal(row().lastKind,'reply');
  tick();assert.equal(row().lastKind,'visit');assert.equal(A.get(b,a).lastKind,'visit');
  assert.equal(a.rel.get(b.id).aff,87);assert.equal(b.rel.get(a.id).aff,87);
  assert.equal(row().history.filter(x=>x.kind==='met').length,1);
  assert.equal(b.life.today.expecting,undefined);assert.equal(row().contact,undefined);
});

test('Refusal, new care needs, changed plans or a rift cancel a visit without overwriting a new shift',()=>{
  for(const why of ['decline','ill','work','rift','left']){
    const {a,b,A,tick,row,send}=scene();
    send('visit');if(why==='decline')b.needs.energy=.2;
    tick(1100);tick(1100);
    if(why==='decline')assert.match(row().reason,/rather leave/);
    if(why==='ill')b.life.today.sick=true;
    if(why==='work')a.plan=[{s:0,e:24,kind:'work',place:'clinic'}];
    if(why==='rift')A.change(b,a,'distant','I’m not ready.');
    if(why==='left')b.inside=false;
    tick();
    assert.equal(row().contact,undefined);assert.equal(b.life.today.expecting,undefined);
    assert.equal(a.rel.get(b.id).aff,85);
    assert.equal(a.plan.find(x=>x.s<=11&&x.e>11).kind,why==='work'?'work':'home');
  }
});

test('Changed identity, death, a minor, grief and lack of a number all stop an exchange',()=>{
  for(const why of ['replaced','dead','minor','grief','number']){
    const {a,b,A,ctx,send,tick,row,S,net}=scene();
    send();
    if(why==='replaced')ctx.npcs.list[0]={...a};
    if(why==='dead')b.life.dead=true;
    if(why==='minor')b.age=17;
    if(why==='grief')A.change(a,b,'grieving','I heard the news.');
    if(why==='number'){a.friends=[];a.rel.clear();}
    tick(1100);assert.equal(net.stats.texts,1);assert.equal(net.requests.size,0);
    assert.equal(row().contact,undefined);assert.deepEqual(S.needs(a),[]);
    if(why==='grief')assert.equal(row().reason,'I heard the news.');
  }
});
