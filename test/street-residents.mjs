import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeU } from '../src/town/util.js';
import { StreetResidents } from '../src/town/street-residents.js';
import { streetGroup, streetLimits } from '../src/town/street-catalogue.js';
import { Streets } from '../src/town/streets.js';

function fixture() {
  const people=['A','B','C'].map(id=>({id,name:id,home:id,at:id,inside:true,age:30,rel:new Map(),
    life:{hobbies:[]},traits:[],balance:550}));
  const ctx={time:{hour:8,day:1},npcs:{get:id=>people.find(n=>n.id===id)},
    econ:{account:id=>ctx.npcs.get(id),moneyNeed:id=>Math.min(1,ctx.npcs.get(id).balance/500)}};
  const d={name:'Quay',id:'q',solidarity:.2},physical=[],history=[],requests=[];
  let serial=0;
  const S={U:makeU(ctx),T:{},s:{},areas:()=>[d],area:()=>d,people:()=>people,
    available:n=>!n.override,valid:(n,h)=>n?.home===h&&!n.life.dead,
    items:h=>physical.filter(i=>i.home===h),all:()=>physical,get:id=>physical.find(i=>i.id===id),
    condition:()=>({care:.5,neglect:0}),
    canPlace(h,k){
      const g=streetGroup(k);
      return !S.items(h).some(i=>i.kind===k)&&S.items(h).filter(i=>i.group===g).length<streetLimits[g];
    },
    add(home,kind,n=people[0],style=0,source='local',extra={}){
      assert.ok(S.canPlace(home,kind));
      const item={home,kind,by:n.id,name:n.name,id:++serial,group:streetGroup(kind),style,source,condition:100,...extra};
      physical.push(item);return item;
    },
    remove:item=>physical.splice(physical.indexOf(item),1),change:Object.assign,
    supplier:0,pay(n,amount){assert.ok(n.balance>=amount);n.balance-=amount;S.supplier+=amount;return true;},
    record(...args){history.push(args);},
    choose(n,kind,q,options,fallback,details,apply){requests.push({n,options,fallback,details,apply});}
  };
  const R=new StreetResidents(S);
  return {S,R,ctx,people,physical,history,requests};
}

test('every decorative craft can be chosen and supplied once. Tag and mural are distinct',()=>{
  for(const key of ['flowers','herbs','ivy','lights','bunting','wreath','paint','birdbox','chalk','mosaic','tag','mural','drop']){
    const {R,S,people:[a],physical,history}=fixture();
    const action=R.options(a).find(o=>o.key.startsWith(key));
    assert.ok(action,key);
    assert.ok(R.perform(a,action.key,'model'));
    assert.equal(physical.length,1);
    assert.equal(a.balance+S.supplier,550);
    assert.equal(history[0][2],'model');
    if(['tag','mural'].includes(key))assert.equal(physical[0].painted,key==='mural');
    assert.equal(R.perform(a,'ivy','model'),false);
  }
});

test('zero spare money permits free work. Failed purchases never repair damage',()=>{
  const {R,S,people:[a],history}=fixture();
  S.add('A','crack');a.balance=0;
  assert.equal(R.perform(a,'crack','local'),false);
  assert.ok(R.options(a).some(o=>o.key==='ivy'));
  a.balance=50;S.pay=()=>false;
  assert.equal(R.perform(a,'crack','local'),false);
  assert.equal(R.perform(a,'lights','local'),false);
  assert.deepEqual(S.items('A').map(i=>i.kind),['crack']);
  assert.equal(history.length,0);
});

test('maintain inherited decorations without taking credit or disturbing art and public property',()=>{
  const {R,S,people:[a,b]}=fixture();
  const art=S.add('A','graffiti',b,2,'model',{protected:true,condition:23});
  const work=S.add('A','garden',b,2,'model',{condition:42});
  const flowers=S.add('A','flowers',b,2,'model',{condition:39});
  S.add('A','weeds');
  assert.ok(!R.options(a).some(o=>/graffiti|garden|redo_flowers/.test(o.key)));
  assert.ok(R.perform(a,'tend_flowers','local'));
  assert.equal(flowers.condition,100);
  assert.equal(flowers.by,b.id);
  assert.equal(art.condition,23);
  assert.equal(work.condition,42);
});

test('clean-up invitations survive save. Each neighbour may decline or join independently',()=>{
  const {R,S,people:[a,b,c],history}=fixture();
  S.add('B','weeds');S.add('C','litter');S.add('C','graffiti');
  assert.ok(R.perform(a,'invite','model'));
  S.s=structuredClone(S.s);
  assert.ok(R.perform(b,'pass','model'));
  assert.ok(R.perform(c,'litter','local'));
  assert.equal(R.invitation(b,S.area()),undefined);
  assert.equal(S.items('B')[0].kind,'weeds');
  assert.equal(S.items('C')[0].kind,'graffiti');
  assert.deepEqual(history[1].at(-1),[a.id]);
  assert.equal(c.rel.get(a.id).aff,1);
});

test('delayed model choices expire after travel, replacement, reload, death or day change',()=>{
  for(const reason of ['travel','replacement','reload','death','tomorrow','held']){
    const {R,S,people,requests,history,ctx}=fixture();
    for(const n of people)S.add(n.home,'crack');
    R.tick(1,8);
    const {n,apply}=requests[0];
    if(reason==='travel')n.at='park';
    if(reason==='replacement'){S.remove(S.items(n.home)[0]);S.add(n.home,'crack');}
    if(reason==='reload')S.s=structuredClone(S.s);
    if(reason==='death')n.life.dead=true;
    if(reason==='tomorrow')ctx.time.day++;
    if(reason==='held')n.override=true;
    apply('crack','model');
    assert.equal(history.length,0,reason);
    assert.equal(S.supplier,0);
  }
});

test('neighbours inspire imitation or contrast. Personal experience and stress affect the same street',()=>{
  const {S,R,ctx,people:[a,b]}=fixture();
  const style=R.menu(a).choices.find(c=>c.key==='lights').style;
  const lights=S.add('B','lights',b,(style+1)%6);
  S.U.bond(a.id,b.id,80);
  const score=key=>R.menu(a).choices.find(c=>c.key===key).score;
  const mimic=score('echo_lights');
  a.traits=['stubborn'];
  assert.ok(score('echo_lights')<mimic);
  S.condition=()=>({care:.1,neglect:.9});
  a.traits=['anxious'];a.needs={energy:.12,stress:1};
  assert.equal(R.menu(a).fallback,'pass');
  S.add('A','litter');a.traits=['careful'];a.needs={};
  const before=score('litter');
  ctx.minds={recall:()=>[{kind:'street',text:'We cleared the street.',valence:1}]};
  assert.ok(score('litter')>before);
  assert.ok(R.perform(a,'echo_lights','local'));
  assert.equal(S.items('A').find(i=>i.kind==='lights').inspiredBy,lights.id);
});

test('actual street loop resumes a paused answer once and records both sides of a repair order',()=>{
  const {ctx,people:[a]}=fixture();
  a.role='townsfolk';
  const d={name:'Quay',id:'q',homes:[a.home],residents:[a.id]};
  const replies=[];
  ctx.bus={on(){},emit(){}};
  let outside=150;
  ctx.econ.pay=(payer,to,value)=>{
    assert.equal(payer,a.id);assert.equal(to,'outside');
    a.balance-=value;outside+=value;
    return value;
  };
  const S=new Streets({U:makeU(ctx),districts:{forHome:()=>d,list:()=>[d]},
    council:{choose(n,k,q,options,fallback,details,finish){replies.push(finish);}}});
  S.add(a.home,'crack',null,0,'world');
  S.tick();
  ctx.time.paused=true;
  replies[0]('crack','jev');S.tick();
  assert.equal(S.items(a.home).length,1);
  assert.equal(a.balance,550);
  ctx.time.paused=false;
  S.tick();S.tick();
  assert.equal(S.items(a.home).length,0);
  assert.equal(S.s.orders.length,1);
  assert.equal(a.balance,532);
  assert.equal(outside,168);
  assert.equal(S.s.history.q[0].source,'model');
  S.load(S.serialize());
  assert.equal(S.residents.options(a).length,0);
});
