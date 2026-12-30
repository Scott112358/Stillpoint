import test from 'node:test';
import assert from 'node:assert/strict';
import {saveTies,restoreTies} from '../src/minds/ties.js';

const people=()=>['A','B','C','D'].map((name,i)=>({id:'n'+i,name,rel:new Map(),friends:[]}));
const restore=(list,s)=>restoreTies({npc:id=>list.find(n=>n.id===id)},s);

test('friendship, ambivalence, hostility and ordering survive repeated slot restores without rounding',()=>{
  const list=people(),[a,b,c,d]=list;
  a.rel.set(b.id,{aff:44.9,fam:.999,kind:'friend'});
  b.rel.set(a.id,{aff:10.001,fam:.49,kind:'colleague'});
  a.rel.set(c.id,{aff:-91.171,fam:1,kind:'acquaintance'});
  a.rel.set(d.id,{aff:30,fam:.5,kind:'neighbour'});
  a.friends=[d,b];
  const saved=saveTies(list);
  for(let i=0;i<20;i++){
    a.rel.get(b.id).aff=51;
    c.rel.set(d.id,{aff:80,fam:.8});
    restore(list,JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(saveTies(list),saved);
    assert.equal(a.friends[0],d);
  }
});

test('a different slot has its own friends, even when ids match',()=>{
  const list=people(),[a,b]=list;
  const old=saveTies(list);
  a.rel.set(b.id,{aff:55,fam:.8,kind:'friend'});
  a.friends=[b];
  const newer=saveTies(list);
  restore(list,old);assert.equal(a.rel.size,0);assert.equal(a.friends.length,0);
  restore(list,newer);assert.equal(a.rel.get(b.id).aff,55);
  restore(list,undefined);assert.equal(a.rel.get(b.id).aff,55);
  const fresh=people();fresh[1].name='Different';
  restore(fresh,newer);assert.equal(fresh[0].friends.length,0);assert.equal(fresh[0].rel.size,0);
});
