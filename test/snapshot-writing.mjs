import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createSave } from '../src/ui/save.js';
import { browserSlots } from '../src/ui/browser-slots.js';
import { Minds } from '../src/minds/index.js';
import { Persist } from '../src/minds/persist.js';
import { makeRng } from '../src/core/rng.js';

function setup(t){
  const timers=[],log=[],messages=[],data={note:'first visit'},invites=['tea'];
  for(const [key,value] of Object.entries({location:{protocol:'http:'},
    localStorage:{getItem:()=>null,removeItem(){}},document:{createElement:()=>({}),querySelector:()=>null}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  t.mock.method(globalThis,'setInterval',()=>0);
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{
    const h={fn,ms};timers.push(h);return h;
  });
  t.mock.method(globalThis,'clearTimeout',h=>{if(h)h.cleared=true;});
  const advance=ms=>timers.splice(0).forEach(h=>{
    if(!h.cleared){if(h.ms<=ms)h.fn();else {h.ms-=ms;timers.push(h);}}
  });
  const local=new Map();
  t.mock.method(browserSlots,'list',async()=>[]);
  t.mock.method(browserSlots,'remove',async slot=>local.delete(slot));
  t.mock.method(browserSlots,'write',async(slot,entry,json)=>{
    if(local.unavailable)throw Error('no space');
    local.set(slot,JSON.parse(json));
  });
  t.mock.method(globalThis,'fetch',async url=>{
    log.push(url.split('?')[0]);
    if(url==='/api/minds/batch')return {ok:false,status:503};
    if(url.startsWith('/api/load?'))return {ok:true,json:async()=>({minds:{files:{}},player:{id:1}})};
    return {ok:true,json:async()=>({snapshot:true})};
  });
  const M=new Minds({rng:makeRng(68)});
  M.live=true;M.files.set('npc_1',{id:'npc_1',dirty:true});M.disk=()=>data;
  const batch=Promise.withResolvers();
  M.persist={enabled:true,write:files=>Object.keys(files).length?batch.promise:Promise.resolve(0)};
  const minds={onServer:()=>true,serialize:()=>{M.flushNow();return {files:null};},
    snapshotReady:()=>M.snapshotReady(),settled:()=>M.settled(),allFiles:()=>({npc_1:data}),
    dropPending(){log.push('dropped');}};
  const ctx={time:{serialize:()=>({}),clockString:()=>''},brain:{},ui:{},player:{load(){log.push('loaded');}},
    phones:{serialize:()=>({invites})},bus:new EventEmitter(),settings:{get:()=>0},qp:(_,v)=>v,minds};
  ctx.bus.on('game:saved',e=>messages.push(e.where));
  const ui={toast(){}};
  createSave(ctx,ui,{appendChild(){}});
  const turn=()=>new Promise(resolve=>setImmediate(resolve));
  return {local,M,ui,turn,batch,data,invites,log,advance,messages};
}

test('save waits beyond six seconds for the final memory batch, then takes one complete snapshot',async t=>{
  const {ui,advance,log,batch,turn,messages}=setup(t);
  const save=ui.save(1);await turn();
  advance(6800);await turn();
  assert.deepEqual(log,[]);assert.deepEqual(messages,[]);
  batch.resolve(1);assert.equal(await save,'server');
  assert.deepEqual(log,['/api/save-checked']);assert.deepEqual(messages,['server']);
});

test('timeout preserves the initial browser copy, a late write cannot race another slot or trigger a snapshot',async t=>{
  const {ui,advance,turn,batch,log,local,invites,data,messages}=setup(t);
  const save=ui.save(1);await turn();
  data.note='after the save';invites.push('pier');
  advance(30000);
  assert.equal(await save,'this browser');assert.deepEqual(log,[]);
  const saved=local.get('1');
  assert.equal(saved.snap,undefined);
  assert.equal(saved.minds.files.npc_1.note,'first visit');
  assert.deepEqual(saved.phones.invites,['tea']);
  const load=ui.loadGame(2);await turn();advance(30000);
  assert.equal(await load,false);
  assert.deepEqual(log,['/api/load']);
  batch.resolve(1);await turn();
  assert.deepEqual(log,['/api/load']);assert.deepEqual(messages,['this browser']);
  assert.equal(await ui.loadGame(2),true);
  assert.deepEqual(log,['/api/load','/api/load','dropped','loaded']);
});

for(const short of [true,false])test('a '+(short?'short':'failed')+' batch stays dirty and cannot replace a complete server slot',async t=>{
  const {M,ui,batch,log,turn,local,messages}=setup(t);
  const save=ui.save(1);await turn();
  if(short)batch.resolve(0);else batch.reject(Error('connection lost'));
  assert.equal(await save,'this browser');
  assert.equal(M.files.get('npc_1').dirty,true);
  assert.deepEqual(log,[]);assert.equal(local.size,1);assert.deepEqual(messages,['this browser']);
  M.persist.write=async()=>1;
  assert.equal(await ui.save(1),'server');
  assert.equal(local.size,0);assert.deepEqual(log,['/api/save-checked']);
});

test('HTTP failure and unavailable browser storage never signal a successful save',async t=>{
  const {M,ui,log,messages,local}=setup(t);
  const persist=M.persist=new Persist({qp:()=> '1'});
  persist.server=true;persist.probe=async()=>true;
  local.unavailable=true;
  const warn=t.mock.method(console,'warn',()=>{});
  assert.equal(await ui.save(1),false);
  assert.deepEqual(log,['/api/minds/batch']);
  assert.equal(persist.stats.errors,1);assert.equal(warn.mock.callCount(),1);
  assert.equal(M.files.get('npc_1').dirty,true);assert.deepEqual(messages,[]);
});
