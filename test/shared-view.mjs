import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Attachment } from '../src/town/attachment.js';
import { Memories } from '../src/town/memories.js';
import { Heritage } from '../src/town/heritage.js';
import { interview, spoken, stillCurrent } from '../src/npc/interview.js';
import { momentChip, momentGreeting } from '../src/npc/moment-talk.js';
import { requestOf, whenOf, placeOf } from '../src/npc/promises-parse.js';
import { sharedView, memoryLink } from '../src/ui/shared-view.js';

class Element {
  constructor(){this.children=[];this.dataset={};this.textContent='';}
  append(...els){this.children.push(...els);}
  add(el){this.append(el);}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
  read(){return this.all().map(c=>c.textContent).join(' ');}
}
globalThis.document={createElement:()=>new Element(),createDocumentFragment:()=>new Element()};
globalThis.Option=class extends Element{constructor(label,id){super();this.textContent=label;this.value=id;}};
const offer='Shall we remember this moment?',again='Do you remember our time here?';
function village(){
  const list=['Anna','Ben','Cass'].map((id,x)=>({id,name:id,first:id,age:x===2?12:34,role:'townsfolk',
    life:{today:{}},needs:{stress:x?.8:.1,energy:.6},relationshipWithPlayer:55,metPlayer:1,
    transcript:[],traits:['loyal'],rel:new Map(),position:{x,z:0},at:'park'}));
  const [a,b,c]=list,park={id:'park',name:'Mill Pond Park',center:{x:0,z:0}},calls=[];
  const time={day:1,hour:14,worldSeconds:50400};
  const ctx={npcs:{list,get:id=>list.find(p=>p.id===id)},time,town:{},bus:new EventEmitter(),
    world:{isIndoors:()=>null},layout:{ALL_PLACES:[park],place:id=>id==='park'?park:null,
      placePos:id=>id==='park'?park.center:null},player:{position:{x:1,z:1}},
    minds:{knowledge:{}},phones:{plans:{openFor:()=>[]}},
    awareness:{canSee:()=>true},brain:{online:true,ask:req=>{calls.push(req);return {json:{choice:'share'}};}}};
  const A=ctx.town.attachment=new Attachment(ctx),M=ctx.town.memories=new Memories(ctx);
  const H=ctx.town.heritage=new Heritage(ctx);
  const bond=A.contact(a,'player',{kind:'chat',quality:2,place:'park'});
  const ask=(text=offer,channel='face',n=a)=>interview(ctx,n,text,channel);
  const day=()=>{time.day++;time.worldSeconds+=86400;};
  const show=(n=a,v={})=>sharedView(ctx,n,list,v);
  const keep=async()=>{
    const out=await ask();spoken(ctx,out);day();
    return M.list(a).find(e=>e.person==='player');
  };
  return {a,b,c,A,M,H,ctx,day,calls,bond,ask,show,keep};
}
test('Two people can remember their date differently. Paused inspection never recalls or reassigns it',()=>{
  const {ctx,a,b,M,show}=village();
  const [one,two]=M.meeting(a,b,'date','park',true);
  assert.notEqual(one.feeling,two.feeling);
  const before=M.serialize();
  ctx.time.paused=true;
  const link=new Element();memoryLink(link,ctx,a,'memory');
  assert.equal(link.children[0].dataset.entry,'e/'+one.id);
  const index=show(a,{directory:true,filter:'dates'});
  assert.equal(index.all().filter(c=>c.dataset.entry).length,2);
  const page=show();
  assert.match(page.read(),/First date.*What stayed with them/);
  assert.ok(page.read().includes(one.text)&&page.read().includes(two.text));
  assert.ok(page.all().some(c=>c.dataset.who===b.id&&c.dataset.entry==='e/'+two.id));
  assert.deepEqual(M.serialize(),before);
  b.name='Someone else';
  assert.ok(!show().read().includes(two.text));
  assert.match(show(a,{entry:'e/missing'}).read(),/no longer available/);
});
test('A personal account stays distinct from asking, agreeing, keeping and missing a tradition',()=>{
  const {M,a,b,show}=village();
  const [record]=M.share(a,b,{id:'supper',kind:'evening',place:'pub',private:true});
  record.tradition={weekday:4,hour:19.5,count:0,misses:0,state:'wish',nextDay:5};
  M.note(record,'wish','I would like to go back.');
  assert.match(show().read(),/Fridays · 19:30.*Hoping to return.*Meetings kept · 0/);
  record.tradition.state='agreed';
  M.note(record,'agreed','We picked a time.');
  assert.match(show().read(),/Agreed to meet.*Meetings kept · 0/);
  Object.assign(record.tradition,{state:'kept',count:1,misses:1});
  M.note(record,'postponed','We had to postpone this time.','local');
  assert.match(show().read(),/Meetings kept · 1.*Misses · 1.*Local.*postpone/);
});
test('A recipe can be followed through three holders after a teacher leaves, without claiming the child was at the first supper',()=>{
  const {H,a,b,c,ctx,day,show}=village();
  const idea={id:'soup',kind:'recipe',title:'Bean stew',step:'turn the heat down',minutes:7};
  const source=H.adopt(a,idea,null,null,'first','I cooked it.','I warm the bowls.');
  day();
  const taught=H.adopt(b,idea,source,a,'first','I learned it.','I make it spicier.');
  day();
  const next=H.adopt(c,{...idea,minutes:9},taught,b,'second','Ben taught me.','I like it milder.');
  a.life.dead=true;
  const before=H.serialize(),page=show(c);
  assert.match(page.read(),/Ben taught me.*milder.*Anna.*Ben.*Cass/);
  assert.doesNotMatch(page.read(),/I cooked it|warm the bowls|spicier/);
  assert.match(page.read(),/After 9 minutes, turn the heat down/);
  assert.equal(page.all().some(e=>e.dataset.who===a.id),false);
  assert.ok(page.all().some(e=>e.dataset.who===b.id&&e.dataset.entry==='h/soup'));
  assert.deepEqual(H.serialize(),before);
  assert.equal(show(b,{directory:true,filter:'generations'}).all().filter(e=>e.dataset.entry).length,2);
  next.civic='I made a proposal.';next.civicTime=ctx.time.worldSeconds;
  assert.match(show(c,{directory:true,filter:'civic'}).read(),/I made a proposal/);
});
test('Revisiting a shared spot earns a gentle greeting once, separate from choosing to talk about it',async()=>{
  const {ctx,a,M,keep,bond}=village();
  assert.equal(momentGreeting(ctx,a),undefined);
  const e=await keep();
  const out=momentGreeting(ctx,a);
  assert.match(out.say,/back at the park/);
  assert.equal(e.lastHello,undefined);
  a.position.x=21;
  assert.equal(stillCurrent(ctx,out),false);
  a.position.x=0;
  spoken(ctx,out);
  assert.equal(e.recalls,0);
  assert.equal(momentGreeting(ctx,a),undefined);
  assert.equal(momentChip(ctx,a),again);
  M.load(M.serialize());
  assert.equal(momentGreeting(ctx,a),undefined);
  bond.spaceUntil=ctx.time.worldSeconds+86400;
  assert.equal(momentChip(ctx,a),undefined);
});
test('A new conversation, changed slot or full book blocks a delayed promise before delivery',async()=>{
  const {ctx,a,b,M,ask}=village();
  const first=ask();M.load(M.serialize());
  assert.equal(stillCurrent(ctx,await first),false);
  const second=ask();a.transcript=[];
  assert.equal(stillCurrent(ctx,await second),false);
  for(let i=0;i<18;i++){
    const record={text:'I lived it.',meaning:99};
    assert.ok(M.share(a,b,{id:'event-'+i,kind:'date',private:true},[record,record]));
  }
  const before=M.serialize();
  assert.equal(momentChip(ctx,a),undefined);
  assert.match((await ask()).say,/don’t have/);
  assert.deepEqual(M.serialize(),before);
});
test('A visitor can keep one real chat, return, share a different impression and suggest a meeting through the existing planner',async()=>{
  const {ctx,a,M,ask,show,calls,day}=village();
  assert.equal(momentChip(ctx,a),offer);
  const answer=await ask();
  assert.equal(M.list(a).length,0);
  assert.ok(stillCurrent(ctx,answer));spoken(ctx,answer);
  assert.equal(stillCurrent(ctx,answer),false);
  const record=M.list(a)[0];
  assert.equal(record.kind,'moment');
  const invite=answer.suggestions.find(s=>s.includes('tomorrow'));
  assert.equal(requestOf(invite).do,'meet');
  assert.equal(placeOf(ctx,a,invite,ctx.player.position).id,'park');
  assert.equal(whenOf(invite,ctx.time.worldSeconds).at,86400+12*3600);
  day();
  assert.equal(momentChip(ctx,a),again);
  const response=await ask(again);
  assert.match(response.say,/park.*afternoon/);
  assert.equal(record.recalls,0);
  spoken(ctx,response);assert.equal(record.recalls,1);
  const side='For me it was the place.';
  assert.ok(response.suggestions.includes(side));
  const visitor=await ask(side);
  assert.equal(record.visitorView,undefined);
  spoken(ctx,visitor);
  assert.equal(record.visitorView.text,side);
  assert.match(show().read(),/made time|having a bit of time/);
  assert.ok(show().read().includes(side));
  assert.equal(M.list(a).length,1);
  assert.equal(calls.length,2);
});
test('No invented meetings from a schedule, remote request, plan, hearsay or changed location',async()=>{
  const {a,b,c,M,ctx,calls,ask}=village();
  const share=M.meeting(a,b,'date','park',true);
  assert.ok(share);
  assert.match((await ask('Tell me about your first date.')).say,/personal stories/);
  assert.match((await ask(again)).say,/don’t have/);
  assert.match((await ask(offer,'text')).say,/don’t have/);
  assert.match((await ask(offer,'face',c)).say,/rather/);
  ctx.awareness.canSee=n=>n===a;
  assert.equal(momentChip(ctx,a),undefined);
  ctx.awareness.canSee=()=>true;
  ctx.world.isIndoors=()=> 'home';
  assert.equal(momentChip(ctx,a),undefined);
  assert.equal(calls.length,0);
  ctx.world.isIndoors=()=>null;
  const pending=ask();a.position.x=50;
  const out=await pending;
  assert.equal(stillCurrent(ctx,out),false);
  spoken(ctx,out);assert.equal(M.list(a).length,1);
});
test('A resident can decline. No second prompt while quiet and no memory after a slot change',async()=>{
  const {a,ctx,M,A,ask,bond,calls}=village();
  const pending=ask();A.load(A.serialize());
  assert.equal(stillCurrent(ctx,await pending),false);
  const row=A.get(a,'player');
  assert.notEqual(row,bond);
  ctx.brain.ask=req=>{calls.push(req);return {json:{choice:'decline'}};};
  const no=await ask();
  assert.match(no.say,/rather/);
  assert.equal(row.quietUntil,undefined);spoken(ctx,no);
  assert.ok(row.quietUntil>ctx.time.worldSeconds);
  assert.equal(momentChip(ctx,a),undefined);
  assert.match((await ask()).say,/rather/);
  assert.equal(calls.length,2);assert.equal(M.list(a).length,0);
});
test('Private family accounts, other people and free-form notes never reach a visitor or model',async()=>{
  const {a,b,ctx,M,keep,ask,calls}=village();
  const entry=await keep();
  entry.text='private-marker';entry.detail='private-marker';
  M.share(a,b,{id:'abc',kind:'recipe',detail:'private-marker',private:true},[
    {text:'private-marker'},{text:'private-marker'}]);
  const out=await ask(again);
  assert.doesNotMatch(out.say,/private-marker|Ben/);
  assert.doesNotMatch(JSON.stringify(calls),/private-marker|Ben|Anna|recipe|meaning|importance|trust/);
  M.load(M.serialize());
  assert.equal(stillCurrent(ctx,out),false);
  ctx.time.paused=true;
  assert.equal(momentChip(ctx,a),undefined);
});
