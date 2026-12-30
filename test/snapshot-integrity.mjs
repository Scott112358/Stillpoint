import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSnapshots} from '../server-snapshots.mjs';

const parts=['minds','library'];
async function make(t){
  const saveDir=mkdtempSync(join(tmpdir(),'stillpoint-snapshot-'));
  t.after(()=>rmSync(saveDir,{force:true,recursive:true}));
  const mindDir=join(saveDir,'minds'),libDir=join(saveDir,'library');
  mkdirSync(mindDir);mkdirSync(libDir);
  const store=createSnapshots({saveDir,mindDir,libDir});
  const minds=join(mindDir,'npc_7.json'),book=join(libDir,'jetty.json');
  const file=join(saveDir,'snapshots','manual2-approved.json');
  const set=title=>{
    writeFileSync(minds,JSON.stringify({name:'Cora',note:title}));
    writeFileSync(book,JSON.stringify({id:'jetty',title,pages:[title]}));
  };
  const read=()=>[JSON.parse(readFileSync(minds)).note,JSON.parse(readFileSync(book)).title];
  set('Previous town');
  assert.equal(await store.take('manual2',{id:'approved',minds:true,library:true}),'approved');
  set('Current town in winter');
  const bundle=JSON.parse(readFileSync(file));
  const restore=()=>store.restore('manual2','approved',parts,true);
  return {store,read,restore,file,book,bundle};
}

test('a missing, malformed or incomplete named snapshot leaves both live folders unchanged',async t=>{
  const {store,read,restore,file,bundle}=await make(t);
  const saved=read();
  await assert.rejects(store.restore('manual2','missing',parts));
  for(const replacement of ['{',JSON.stringify({...bundle,library:undefined}),JSON.stringify({...bundle,minds:{}}),
    JSON.stringify({...bundle,library:{'jetty.json':'{}'}}),JSON.stringify({...bundle,minds:{'npc_7.json':'malformed'}})]){
    writeFileSync(file,replacement);
    await assert.rejects(restore());
    assert.deepEqual(read(),saved);
  }
});

test('legacy bundles still restore and the client gets the exact records that were committed',async t=>{
  const {read,restore,file,bundle}=await make(t);
  delete bundle.counts;writeFileSync(file,JSON.stringify(bundle));
  const res=await restore();
  assert.equal(res.written,2);
  assert.deepEqual(read(),['Previous town','Previous town']);
  assert.equal(res.records.minds.npc_7.note,'Previous town');
  assert.equal(res.records.library[0].title,'Previous town');
  assert.equal((await restore()).written,0);
});

test('a late book write failure rolls back the changed memories and keeps the snapshot intact',async t=>{
  const {read,restore,file,book}=await make(t);
  const before=read();
  // A directory at the staging path makes the second write fail on every platform.
  mkdirSync(book+'.tmp');
  await assert.rejects(restore());
  assert.deepEqual(read(),before);assert.ok(existsSync(file));
  rmSync(book+'.tmp',{recursive:true});
  assert.equal((await restore()).written,2);
});

import {createSave} from '../src/ui/save.js';
import {browserSlots} from '../src/ui/browser-slots.js';
import {EventEmitter} from 'node:events';
test('failed or partial named restore stops before applying player, memories or books',async t=>{
  for(const [key,value] of Object.entries({location:{protocol:'http:'},
    localStorage:{getItem:()=>null},document:{createElement:()=>({}),querySelector:()=>null}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  t.mock.method(globalThis,'setInterval',()=>0);
  t.mock.method(globalThis,'setTimeout',()=>0);
  t.mock.method(browserSlots,'list',async()=>[]);
  const d={snap:{id:'both',minds:true,library:true},minds:{files:null},library:{state:{}},player:{badge:'new'}};
  let response,loads=0,drops=0,prepared=0;
  const requests=[];
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url.split('?')[0]);
    if(url.startsWith('/api/load?'))return {ok:true,json:async()=>structuredClone(d)};
    if(response instanceof Error)throw response;
    return {ok:!!response,status:response?200:409,json:async()=>response};
  });
  const module={dropPending(){drops++},prepareLoad(){prepared++}};
  const ctx={time:{},brain:{},player:{load(){loads++}},bus:new EventEmitter(),settings:{get:()=>0},
    qp:(_,v)=>v,minds:module,library:module};
  const ui={toast(){}};
  createSave(ctx,ui,{appendChild(){}});
  for(const failure of [null,new Error('offline'),{ok:true,minds:true,library:false},{ok:true,minds:true,library:true,records:{library:[]}}]){
    response=failure;
    assert.equal(await ui.loadGame('1'),false);
  }
  delete d.snap.library;
  assert.equal(await ui.loadGame('1'),false);
  assert.equal(drops+prepared+loads,0);
  assert.equal(requests.filter(x=>x==='/api/restore-checked').length,4);
  delete d.snap;
  d.library.shelf={books:[]};d.minds.files={};
  assert.equal(await ui.loadGame('1'),true);
  assert.equal(loads,1);assert.equal(prepared,2);
  assert.equal(requests.filter(x=>x==='/api/restore-checked').length,4);
});
