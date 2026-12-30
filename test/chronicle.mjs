import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createChronicle } from '../src/core/chronicle.js';
import { dayAccounts } from '../src/minds/day-accounts.js';
import { catchUp } from '../src/ui/away-simulation.js';

function village(files=[]) {
  const bus=new EventEmitter(), time={day:1,clockString:()=> '09:40'};
  bus.on=(key,fn)=>{bus.addListener(key,fn);return ()=>bus.off(key,fn);};
  const ctx={bus,time,npcs:{get:id=>({name:id,age:35})},
    minds:{dayAccounts:d=>dayAccounts(files,d)}};
  return {ctx,bus,time,c:createChronicle(ctx)};
}
const event=(id,kind,link,text)=>({id,kind,link,text,source:'local',type:'joint'});

test('public proposal, co-owner broadcast, reload and sale form one project history',()=>{
  const {c,bus,time}=village();
  const emit=e=>bus.emit('agency:record',e);
  const link='partnership-12';
  emit({id:'May',kind:'launch',source:'model',outcome:'done',type:'step',
    project:link,text:'May proposed an orchard.',goal:'SECRET'});
  emit({id:'May',type:'review',text:'SECRET'});
  emit({id:'May',kind:'launch',type:'failed',text:'SECRET'});
  time.day=2;
  for(const id of ['May','Jo','Jo'])emit(event(id,'bought',link,'They bought the land.'));
  const copy=JSON.parse(JSON.stringify(c.save()));
  assert.equal(JSON.stringify(copy).includes('SECRET'),false);
  c.load(copy);
  time.day=3;
  emit(event('Jo','sale',link,'The first apples sold.'));
  emit(event('Jo','sale','partnership-13','The first apples sold.'));
  const [a,b,d,e]=c.list();
  assert.equal(a.origin,'model');
  assert.deepEqual(b.people,['May','Jo']);
  assert.deepEqual(b.related,[a.id]);
  assert.deepEqual(d.related,[b.id]);
  assert.equal(e.related,undefined);
  assert.equal(c.list().length,4);
  copy.rows[0].text='changed';
  assert.notEqual(c.list()[0].text,'changed');
  bus.emit('game:start',{continued:true});
  assert.equal(c.list().length,4);
  c.load();
  assert.deepEqual(c.list(),[]);
  c.load(copy);
  bus.emit('game:start',{continued:false});
  assert.deepEqual(c.list(),[]);
});

test('daily review groups viewpoints by event, never copies private notes or promotes a report to fact',()=>{
  const m={day:1,kind:'rescue',priority:'high',sid:'s21',text:'SECRET',source:'saw it'};
  const account={day:1,kind:'rescue',event:'s21',mode:'heard',text:'SECRET'};
  const files=[{id:'a',mems:[m],accounts:[account]},
    {id:'b',mems:[],accounts:[account,{...account,private:true}]},
    {id:'c',mems:[],accounts:[{...account,private:true},{...account,corrected:true}]}];
  const before=structuredClone(files);
  const {c,bus,time}=village(files);
  time.day=2;
  bus.emit('time:day',{day:2});
  c.load(c.save());
  bus.emit('time:day',{day:2});
  bus.emit('time:day',{day:3});
  assert.equal(c.list().length,1);
  const [row]=c.list();
  assert.equal(row.evidenceCount,2);
  assert.equal(row.clock,null);
  assert.equal(row.day,1);
  assert.equal(row.observedDay,2);
  assert.equal(row.eventId,'story:s21');
  assert.match(row.text,/1 recorded a direct sighting/);
  assert.equal(JSON.stringify(c.save()).includes('SECRET'),false);
  assert.deepEqual(files,before);
});

test('quiet days, habitual activity, speculation and simulation previews stay out',()=>{
  const {c,bus}=village();
  for(const kind of ['shopping','sick','chat','rumour','health','home','money'])
    bus.emit('diary:changed',{what:'add',item:{kind,w:10,text:'SECRET'}});
  bus.emit('society:event',{kind:'wedding',text:'Preview',sim:true});
  bus.emit('agency:record',event('May','meeting','association-1','Weekly meeting'));
  bus.emit('time:day',{day:2});
  assert.deepEqual(c.list(),[]);
  bus.emit('diary:changed',{what:'add',item:{kind:'fire',w:5,text:'A fire broke out.',key:'fire:12',clock:'15:10'}});
  bus.emit('research:published',{id:'Bo',topic:'birds'});
  bus.emit('society:event',{kind:'wedding',text:'They married.'});
  assert.deepEqual(c.list().map(x=>x.kind),['Fire','Research','Family']);
});

test('offline catch-up crosses midnight and records developments synchronously',()=>{
  const {ctx,bus,time,c}=village();
  const now=Date.now();
  const saved={time:{paused:false,worldSeconds:86100},awayHours:6,savedAt:new Date(now-600000).toISOString()};
  Object.assign(time,{worldSeconds:86100,timeScale:20,update(dt){
    this.worldSeconds+=dt*20; this.day=2; bus.emit('time:day',{day:2});
  }});
  const empty={update(){}};
  Object.assign(ctx,{settings:{get:()=>6},brain:{fastForward:false},ui:{pushModal(){},popModal(){}},
    lives:{runSchedules:fn=>fn(()=>{})},generations:empty,econ:empty,minds:empty,phones:empty,
    town:{update(){bus.emit('society:event',{kind:'startup',text:'The workshop opened.'});}}});
  ctx.npcs.resync=()=>{};
  assert.equal(catchUp(ctx,saved,now,()=>0).minutes,10);
  assert.equal(c.meta().reviewedThrough,1);
  assert.equal(c.list()[0].day,2);
  assert.equal(ctx.brain.fastForward,false);
});

test('bounded storage, detached exports and stable identifiers',()=>{
  const {c,bus,time}=village();
  for(let i=1;i<=1005;i++){
    time.day=i;
    bus.emit('society:event',{kind:'arrival',text:'Arrival '+i});
  }
  c.load(c.save());
  const rows=c.list();
  assert.equal(rows[0].id,'v6');
  assert.equal(rows.length,1000);
  assert.equal(c.meta().dropped,5);
  rows[0].text='changed';
  assert.equal(c.list()[0].text,'Arrival 6');
});

test('midnight accounts sort before new events, public links avoid guessing at identities',()=>{
  const account={event:'case-10',place:'park',kind:'crime',mode:'seen',topic:'theft',day:1};
  const {c,bus,time,ctx}=village(['a','b'].map(id=>({id,mems:[],accounts:[account]})));
  ctx.layout={OUTDOOR_PLACES:[{id:'park',name:'Mill Pond Park'}]};
  bus.emit('justice:report',{caseId:'case-10',offender:'SECRET'});
  time.day=2;
  bus.emit('society:event',{kind:'retirement',text:'May kept working (work).'});
  bus.emit('time:day',{day:2});
  const [first,review,later]=c.list();
  assert.equal(review.day,1);
  assert.deepEqual(review.related,[first.id]);
  assert.equal(review.place,'Mill Pond Park');
  assert.equal(review.directCount,2);
  assert.equal(review.otherCount,0);
  assert.equal(later.text,'May kept working.');
  assert.ok(!JSON.stringify(c.save()).includes('SECRET'));
  for(const key of ['fire:1','fire:2','fire:2'])
    bus.emit('diary:changed',{what:'add',item:{kind:'fire',w:5,text:'Fire at the pier.',place:'Pier',key}});
  const fires=c.list().filter(r=>r.kind==='Fire');
  assert.equal(fires.length,2);
  assert.deepEqual(fires[1].related,[fires[0].id]);
  const before=c.list();
  c.load(JSON.parse(JSON.stringify(c.save())));
  assert.deepEqual(c.list(),before);
});

test('crossing witnesses distinguish present danger from a later near miss',()=>{
  const crossing={event:'story/crossing',kind:'rescue',topic:'traffic',version:'danger',mode:'seen',day:1};
  const files=['a','b'].map(id=>({id,mems:[],accounts:[{...crossing}]}));
  const [danger]=dayAccounts(files,1);
  assert.match(danger.text,/a person in danger on the road/);
  assert.doesNotMatch(danger.text,/rescue|safe|near miss/);
  for(const f of files)Object.assign(f.accounts[0],{version:'safe',corrects:'danger'});
  const [safe]=dayAccounts(files,1);
  assert.match(safe.text,/a near miss on the road/);
  assert.doesNotMatch(safe.text,/rescue/);
});

test('separate smoke sightings survive identical summaries without exporting the raw event IDs',()=>{
  const files=['a','b'].map(id=>({id,mems:[],accounts:['park','pier'].map((place,i)=>({
    event:'fire/'+place+'/'+(1000+i),place,topic:'fire',version:'smoke',kind:'event',mode:'seen',day:1
  }))}));
  const {ctx,c,bus,time}=village(files);
  ctx.layout={OUTDOOR_PLACES:[{id:'park',name:'Mill Pond Park'},{id:'pier',name:'Merrowby Pier'}]};
  time.day=2;
  bus.emit('time:day',{day:2});
  c.load(JSON.parse(JSON.stringify(c.save())));
  bus.emit('time:day',{day:2});
  const rows=c.list();
  assert.deepEqual(rows.map(r=>r.place),['Mill Pond Park','Merrowby Pier']);
  assert.equal(rows[0].text,rows[1].text);
  assert.match(rows[0].text,/smoke/);
  assert.notEqual(rows[0].id,rows[1].id);
  assert.ok(rows.every(r=>r.directCount===2 && !r.eventId && !r.related));
  assert.doesNotMatch(JSON.stringify(rows),/fire\//);
});

test('different versions do not become consensus or expose private wording',()=>{
  const files=['identified','denied'].map((version,i)=>({id:String(i),mems:[],accounts:[{
    event:'case-41',kind:'crime',topic:'theft',mode:i?'heard':'seen',version,day:1,text:'SECRET'
  }]}));
  const [row]=dayAccounts(files,1);
  assert.equal(row.direct,1);
  assert.equal(row.count,2);
  assert.match(row.text,/accounts differ in detail/);
  assert.doesNotMatch(row.text,/SECRET|theft|identified|denied/);
});
