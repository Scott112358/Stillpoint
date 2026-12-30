import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Initiatives } from '../src/town/initiatives.js';
import { Gatherings } from '../src/town/gatherings.js';
import { Attend } from '../src/town/attend.js';
import { Society } from '../src/town/society.js';
import { makeU } from '../src/town/util.js';
import * as layout from '../src/core/layout.js';

function fixture(topic='safety') {
  const notes=[], props=new Set(), time={day:1,hour:8,worldSeconds:28800};
  const list=['A','B','C','D'].map(id=>({id,first:id,name:id,age:22,rel:new Map(),plan:[],life:{},
    position:{x:0,z:0},needs:{social:.1,stress:.6}}));
  const ctx={time,layout,bus:new EventEmitter(),world:{weather:'clear'},npcs:{list,get:id=>list.find(n=>n.id===id)},
    minds:{add:(id,m)=>notes.push([id,m])}};
  const T=ctx.town={U:makeU(ctx),props:{free:(x,z)=>({x,z}),add:k=>props.add(k),remove:k=>props.delete(k),removePrefix:()=>props.clear()}};
  T.attend=new Attend(T);
  T.gatherings=new Gatherings(T);
  const s=T.society=new Society(T);
  const i=s.initiatives=new Initiatives(s), groups=[{topic,ids:['A','B','C']}];
  function tick(h,day=1,g=groups){
    if(day!==time.day)for(const n of list){n.at=null;n.plan=[];}
    Object.assign(time,{hour:h,day,worldSeconds:T.U.at(day,h)});
    i.tick(g);
  }
  function arrive(n,place=i.list()[0].place){n.at=place;n.position={...T.U.placePos(place)};}
  function complete(day=1){
    tick(8,day);
    const {start}=i.list()[0];
    tick(start-.5,day);
    for (const n of list.slice(0,3))arrive(n);
    for(let k=0;k<=6;k++)tick(start+k/30,day);
    assert.equal(i.list()[0].status,'done');
  }
  return {s,i,T,tick,groups,complete,arrive,list,ctx,props,notes};
}

test('two voices or three with a duplicate, a child or no shared time cannot organise a watch',()=>{
  const {i,tick,list,groups}=fixture();
  tick(8,1,[{topic:'safety',ids:['A','B','A']}]);
  assert.deepEqual(i.list(),[]);
  list[2].age=15;tick(9);
  assert.deepEqual(i.list(),[]);
  list[2].age=30;
  list[0].plan=[{s:0,e:24,kind:'work'}];
  list[1].plan=[{s:0,e:24,kind:'home',act:'caring'}];
  tick(10);assert.deepEqual(i.list(),[]);
  list[1].plan=[];tick(11);
  assert.deepEqual(i.list()[0].ids,['B','C']);
  assert.equal(i.fact('A'),'');
  assert.match(i.fact('B'),/Neighbourhood watch/);
  tick(12,1,[]);assert.equal(i.list()[0].status,'cancelled');
  tick(13,1,groups);assert.equal(i.list()[0].status,'cancelled');
});

test('watch respects late shifts and save reload, deters nearby crime only while neighbours are there',()=>{
  const {s,i,tick,arrive,list:[a,b,c],props}=fixture();
  tick(8);const {start}=i.list()[0];
  c.plan=[{kind:'work',s:0,e:24}];
  tick(start-.5);
  assert.equal(c.plan[0].kind,'work');
  assert.equal(b.plan[0].act,'town:outing');
  const snapshot=JSON.parse(JSON.stringify(s.serialize()));
  a.plan=[];s.load(snapshot);tick(start-.4);
  assert.equal(a.plan[0].place,'square');
  arrive(a);arrive(c);tick(start);assert.equal(i.watching(a.position),false,'a passer-by on duty does not count');
  arrive(b);tick(start+.03);assert.equal(i.watching(a.position),true);
  assert.equal(i.watching({x:900,z:50}),false);
  tick(start+.4);
  assert.equal(i.list()[0].status,'meeting','skipping time is not evidence of continuous attendance');
  b.carried=true;tick(start+.43);assert.equal(i.watching(a.position),false);
  tick(start+.8);assert.equal(i.list()[0].status,'cancelled');
  assert.equal(props.size,0);assert.equal(a.rel.size,0);
});

test('renewing the watch leaves one permanent set of lights and no repeated attendance credit',()=>{
  const {i,complete,tick,list,s,props,notes}=fixture();
  complete();
  const {start}=i.list()[0];
  tick(start+.5);tick(start+1);
  assert.equal(list[0].rel.get('B').aff,2);
  assert.equal(s.state.improvements.length,0);
  tick(8,2);assert.equal(i.list()[0].day,1);
  complete(3);complete(5);tick(22,5);
  assert.equal(s.state.improvements.length,1);
  assert.equal(s.state.improvements[0].kind,'lights');
  assert.equal(props.size,1);
  assert.ok(notes.length && notes.every(([,m])=>m.kind==='initiative'));
});

test('mutual aid redistributes real funds once and leaves uninvolved neighbours out',()=>{
  const {ctx,complete,tick,i}=fixture('solidarity');
  const balances={A:8,B:21,C:38,D:2};
  ctx.econ={account:id=>({balance:balances[id]}),pay:(a,b,amount)=>{balances[a]-=amount;balances[b]+=amount;return amount;}};
  complete();tick(i.list()[0].start+.3);
  assert.deepEqual(balances,{A:11,B:21,C:35,D:2});
  assert.equal(i.fact('D'),'');
  assert.match(i.fact('A'),/£3/);
});

test('check-in only helps after a friend reads it in the same save',async()=>{
  for (const reload of [false,true]){
    const {ctx,s,complete,list:[a,,,d]}=fixture('care');
    let deliver;
    ctx.phones={text:()=>new Promise(resolve=>{deliver=resolve;})};
    a.rel.set('D',{aff:25});
    complete();
    assert.equal(d.needs.social,.1);
    if(reload)s.load(JSON.parse(JSON.stringify(s.serialize())));
    deliver({read:true});await Promise.resolve();
    assert.equal(d.needs.social,reload ? .1 : .25);
  }
});

test('an open invitation builds relationships and relieves loneliness',()=>{
  const {list:[a],complete}=fixture('company');
  complete();
  assert.ok(a.needs.social>.4);
  assert.equal(a.rel.get('B').aff,5);
});

test('changing your mind releases your slot even when the remaining group still wants to meet',()=>{
  const {i,tick,list}=fixture();
  tick(8);
  const {start}=i.list()[0];
  tick(start-.5,1,[{topic:'safety',ids:['B','C','D']}]);
  assert.deepEqual(i.list()[0].ids,['B','C']);
  assert.equal(list[0].plan.length,0);
  assert.equal(list[1].plan[0].place,'square');
  assert.equal(i.fact('A'),'');
});
