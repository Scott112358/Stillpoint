import assert from 'node:assert/strict';
import { playerNotes, selectRows, output, relatedRows, NOTE_LIMIT } from '../src/ui/journal-data.js';

const handlers = new Map(), ui = { gameStarted:true };
const ctx = {
  layout:{place:id=>({name:id === 'pier' ? 'West pier' : ''})},
  bus:{on:(name,fn) => handlers.set(name,fn)},
  time:{day:1,clockString:() => '08:45',paused:false},
};
const emit = (name,payload) => handlers.get(name)(payload);
const store = playerNotes(ctx, ui, () => {});
const old = { text:'Café <img> £2.50 ☕', kind:'note', day:1, clock:'08:00', paused:true };
store.load({notes:[null,{},old,{text:9}]});
assert.deepEqual(ui.notes, [old]);
ui.addNote('On the beach');
ui.addNote('On the beach');
assert.equal(ui.notes.length, 2);
ctx.time.day++;
ui.addNote('On the beach');
assert.equal(ui.notes.length, 3);
emit('npc:dialogueEnd', {npc:{name:'Zoë',thoughts:'forbidden'}, transcript:['private text']});
assert.equal(selectRows(ui.notes, {person:'Zoë',search:'zoe SPOKE'}).length, 1);
emit('shop:tookPaused', {price:2.5,id:'Tea',placeId:'pier'});
emit('shop:bought', {price:2.5,id:'Tea',placeId:'pier'});
emit('player:eat',{item:{name:'Bread'}});
emit('player:rested',{sleep:true,hours:8});
assert.equal(selectRows(ui.notes, {kind:'shopping',search:'pier £2.50',from:2,to:2}).length, 2);
assert.equal(selectRows(ui.notes, {search:'cafe stillness',from:1,to:1}).length, 1);
assert.equal(selectRows(ui.notes, {order:'oldest'})[0].text, old.text);
assert.equal(selectRows(ui.notes, {})[0].text,'Slept for 8 hours.');
ui.notes[1].starred = true;
assert.equal(selectRows(ui.notes, {starred:true}).length,1);
assert.equal(ui.notes[0].text, old.text);
const copy = store.save();
emit('game:start',{continued:true});
assert.equal(ui.notes.length,8);
emit('game:start',{continued:false});
assert.equal(ui.notes.length,0);
store.load(JSON.parse(JSON.stringify(copy)));
store.load(copy);
assert.deepEqual(store.save(),copy);
store.load();
assert.equal(ui.notes.length,0);
for(let i=0;i<=NOTE_LIMIT;i++) ui.addNote('Note '+i);
assert.equal(ui.notes.length,NOTE_LIMIT);
assert.equal(ui.notes[0].text,'Note 1');
assert.equal(store.meta().discarded,1);
const extra = {id:'event',...old,related:['story'],source:'public',transcript:'forbidden',memory:'forbidden',text:'Sample token=forbidden'};
const meta = {limit:1000,brain:'forbidden', dropped:0};
for (const format of ['json','txt']) {
  const document = output('player', [...copy.notes,extra],meta,2,format);
  assert.doesNotMatch(document,/forbidden|private text|public|story/);
  assert.ok(document.includes(old.text));
  const chronicle = output('village',[extra],meta,2,format);
  assert.doesNotMatch(chronicle,/forbidden|paused|private text/);
  assert.ok(chronicle.includes('story'));
}
const a = {...old, id:'v1', people:['Zoë'], evidenceCount:3, directCount:0, otherCount:3};
const b = {...old, id:'v2', related:['v1'], day:5};
const c = {...old, id:'v3', people:['Zoë']};
assert.deepEqual(relatedRows([a,b,c],a),[b]);
assert.deepEqual(relatedRows([a,b,c],b),[a]);
assert.deepEqual(relatedRows([a,c],a),[]);
assert.deepEqual(selectRows([b,a,c],{order:'oldest'}),[a,c,b]);
const untimed = {...a,clock:null};
for (const order of ['newest','oldest']) assert.deepEqual(selectRows([untimed,a],{order}),[a,untimed]);
const subset = JSON.parse(output('village',[a],meta,6,'json',{from:1,to:3,search:'forbidden'},3));
assert.equal(subset.entries[0].directCount,0);
assert.equal(subset.entries[0].otherCount,3);
assert.equal(subset.partial,true);
assert.equal(subset.view.textSearchApplied,true);
assert.doesNotMatch(JSON.stringify(subset),/forbidden/);
console.log('Journal save, reset, event capture, filters, reciprocal links, retention and scoped downloads passed.');
