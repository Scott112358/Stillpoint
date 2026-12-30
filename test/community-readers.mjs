import test from 'node:test';
import assert from 'node:assert/strict';
import {makeU} from '../src/town/util.js';
import {Chat} from '../src/town/chat.js';
import {TownAI} from '../src/town/ai.js';
import {TownPlayer} from '../src/town/player.js';

function town(){
  const list=['Joan Lane','Joan King','Liz Owen','Peter Trueman','Dave Oak','Sal Smith','Jill Fox']
    .map((name,i)=>({name,id:'n'+i,first:name.split(' ')[0],age:40,life:{}}));
  const notes=[],events=new Map();
  const ctx={
    time:{hour:11,day:1,worldSeconds:39600,clockString:()=> '11:00'},bus:{emit(){}},
    npcs:{list,get:id=>list.find(n=>n.id===id)},phones:{has:id=>id!=='n4'},
    minds:{add:(id,m)=>notes.push({id,...m}),knowledge:{list:(id,{event})=>events.get(id)===event?[{source:'council'}]:[]}}
  };
  const T={U:makeU(ctx),R:()=>0,projects:{},election:{},recentNews:[],topics:()=>[]};
  const C=T.chat=new Chat(T);
  C.ids=list.slice(0,-1).map(n=>n.id);
  T.ai=new TownAI(T);
  T.player=new TownPlayer(T);
  return {T,C,ctx,list,notes,events};
}

test('player gossip preserves hearsay and a shared first name does not identify anyone',async()=>{
  const {T,C,list,notes}=town();
  list[1].animMode='sleep';
  list[2].life.hospital=true;
  list[3].life.dead=true;
  list[5].driving=true;
  const result=await T.player.post('I heard Joan was leaving.');
  assert.doesNotMatch(result.fact,/Lane|King/);
  assert.deepEqual(notes.map(n=>n.id),['n0']);
  assert.deepEqual(notes[0].about,['player']);
  assert.deepEqual(notes[0].heardFrom,['player']);
  assert.equal(notes[0].source,'player');
  assert.deepEqual(C.queue.map(q=>q.from),['n0']);
  await T.player.post('I heard Joan King was leaving.');
  assert.deepEqual(notes[1].about,['n1','player']);
  await T.player.post('I heard Liz was leaving.');
  assert.deepEqual(notes[2].about,['n2','player']);
  assert.doesNotMatch(T.ai.recent(8,['n2']),/leaving/);
});

test('only actual readers respond to council notices and eligibility is checked again at delivery',()=>{
  const {T,C,ctx,events,list}=town();
  events.set('n1','bulletin/1');
  C.post({text:'Mill shop out of soap.',ref:{news:'shortage'}});
  assert.deepEqual(C.queue.map(q=>q.from),['n1']);
  assert.doesNotMatch(T.ai.recent(8,['n0','n1']),/soap/);
  assert.match(T.ai.recent(8,['n1']),/soap/);
  list[1].life.hospital=true;
  ctx.time.worldSeconds+=400;C.tick();
  assert.equal(C.list().length,1);
  events.set('n2','bulletin/2');
  C.post({text:'Number 7 service suspended.',ref:{news:'bus'}});
  ctx.time.worldSeconds+=400;C.tick();
  assert.equal(C.list().at(-1).from,'n2');
  assert.doesNotMatch(T.ai.recent(8,['n0']),/service|back/);
});

test('loading restores just that conversation, including empty membership and no pending posts from outsiders',()=>{
  const {T,C}=town();
  C.post({text:'Old notice',ref:{news:'bus'}});
  const saved={ids:[],msgs:[{from:'council',id:2,text:'New notice',ref:{news:'weather'},t:1}],
    queue:[{from:'n0',text:'outsider',at:2}]};
  C.load(saved);
  assert.deepEqual(T.recentNews.map(m=>m.text),['New notice']);
  assert.deepEqual(C.ids,[]);
  C.later('n0','outsider','chat',0,null,true);
  assert.equal(C.queue.length,1);
  C.tick();
  assert.deepEqual(C.list().map(m=>m.text),['New notice']);
  C.load();
  assert.deepEqual(T.recentNews,[]);
  assert.deepEqual(C.list(),[]);
});

test('pending group AI posts, replies and offline fallbacks stop on a save change even with the same members',async()=>{
  for(const fail of [false,true]){
    const {C,T,ctx}=town();
    const pending=[];
    ctx.brain={online:true,ask:()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))};
    C.hourly();
    const reply=T.player.post('Hello');
    assert.equal(pending.length,2);
    C.load({ids:C.ids});
    const posts=[{from:'n0',text:'Late words from another day'}];
    for(const p of pending)fail?p.reject(new Error('offline')):p.resolve({json:{posts,replies:posts}});
    await reply;
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(C.queue,[]);
    assert.deepEqual(C.list(),[]);
    assert.equal(C.stats.offline,0);
  }
});
