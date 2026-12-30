import test from 'node:test';
import assert from 'node:assert/strict';
import {writeRescue, readRescue, rescueEntry, clearRescue} from '../src/ui/rescue-slot.js';

const name='stillpoint.village.save.2';
function make(){
  const map=new Map();
  return {setItem(k,v){map.set(k,v);},getItem(k){return map.get(k)??null;},removeItem(k){map.delete(k);}};
}
const meta={slot:'2',savedAt:'2026-12-01T15:12:19Z',meta:{day:15}};
const obj={...meta,archive:['Edie’s £1.20 café trip','☃','😀', 'food\n'.repeat(850000)],ties:[[-98.5235613,.01805]]};

test('emergency backup keeps every byte, including Unicode and exact relationships, even above legacy quota',async()=>{
  const storage=make(),json=JSON.stringify(obj);
  storage.setItem(name,'previous legacy data');
  await writeRescue(storage,name,meta,json);
  assert.deepEqual(rescueEntry(storage,name),meta);
  assert.deepEqual(await readRescue(storage,name),obj);
  assert.ok(storage.getItem(name+'.gzip').length<json.length);
  assert.ok(clearRescue(storage,name));
  assert.equal(rescueEntry(storage,name),null);
  assert.equal(await readRescue(storage,name),null);
  assert.equal(storage.getItem(name),'previous legacy data');
});

test('corrupt recovery data or header does not masquerade as a usable game',async()=>{
  const storage=make();
  storage.setItem(name+'.gzip',JSON.stringify(meta)+'\nnot valid');
  await assert.rejects(readRescue(storage,name));
  storage.setItem(name+'.gzip','broken\n');
  assert.equal(rescueEntry(storage,name),null);
});

test('unavailable compression and quota rejection keep a previous recovery copy',async()=>{
  const storage=make(),json=JSON.stringify(meta),old=globalThis.CompressionStream;
  await writeRescue(storage,name,meta,json);
  const original=storage.getItem(name+'.gzip');
  try {
    globalThis.CompressionStream=undefined;
    await assert.rejects(writeRescue(storage,name,meta,json));
  } finally {globalThis.CompressionStream=old;}
  assert.equal(storage.getItem(name+'.gzip'),original);
  storage.setItem=()=>{throw new Error('Storage full');};
  await assert.rejects(writeRescue(storage,name,meta,json),/Storage full/);
  assert.equal(storage.getItem(name+'.gzip'),original);
});

import {createSave} from '../src/ui/save.js';
import {browserSlots} from '../src/ui/browser-slots.js';
import {EventEmitter} from 'node:events';
test('a numbered save can be read or deleted with either the API number or the menu string',async t=>{
  const storage=make(),slots=new Map([['2',{...meta,player:{badge:'kit'}}]]);
  for(const [key,value] of Object.entries({location:{protocol:'file:'},indexedDB:{},localStorage:storage,
    document:{createElement:()=>({}),querySelector:()=>null}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  t.mock.method(globalThis,'setTimeout',()=>0);
  t.mock.method(globalThis,'setInterval',()=>0);
  t.mock.method(browserSlots,'read',async id=>JSON.stringify(slots.get(id)));
  t.mock.method(browserSlots,'list',async()=>Array.from(slots.values()));
  t.mock.method(browserSlots,'remove',async id=>slots.delete(id));
  const player={load(data){this.badge=data.badge;}};
  const ctx={time:{},brain:{},player,bus:new EventEmitter(),settings:{get:()=>0},qp:(_,v)=>v};
  const ui={toast(){}};
  createSave(ctx,ui,{appendChild(){}});
  assert.equal(await ui.loadGame(2),true);
  assert.equal(player.badge,'kit');
  player.badge='different';
  assert.equal(await ui.loadGame('2'),true);
  assert.equal(player.badge,'kit');
  assert.equal(await ui.deleteSlot(2),true);
  assert.equal(slots.size,0);
  assert.equal(await ui.loadGame('2'),false);
  assert.equal(await ui.loadGame(4),false);
});
