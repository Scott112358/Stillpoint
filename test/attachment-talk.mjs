import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Attachment } from '../src/town/attachment.js';
import { welcome, attachmentChip } from '../src/npc/attachment-talk.js';
import { interview, stillCurrent, spoken } from '../src/npc/interview.js';
import { PhoneChat } from '../src/phones/chat.js';
import { attachmentLink, attachmentView } from '../src/ui/attachment-view.js';

function village(){
  const list=['Ada','Beth'].map((id,x)=>({id,first:id,name:id,age:35,role:'townsfolk',
    traits:['loyal'],relationshipWithPlayer:70,metPlayer:3,position:{x,z:1},at:'park',
    life:{today:{}},speed:0,settled:true,rel:new Map(),plan:[{s:0,e:24,kind:'leisure',place:'park'}]}));
  const [a,b]=list,calls=[],time={};
  const ctx={time,town:{},bus:new EventEmitter(),player:{position:{x:1,z:1}},
    minds:{knowledge:{}},npcs:{get:id=>list.find(n=>n.id===id),list},awareness:{canSee:()=>true},
    brain:{online:true,ask:req=>{calls.push(req);return {json:{choice:'share'}};}}};
  const A=ctx.town.attachment=new Attachment(ctx);
  const at=(day,hour=10)=>Object.assign(time,{day,hour,worldSeconds:(day-1)*86400+hour*3600});
  const meet=d=>{
    at(d);
    ctx.bus.emit('npc:dialogueEnd',{npc:a,transcript:[{role:'player',text:'Hello!'},{role:'npc',text:'Hi.'}]});
  };
  const miss=()=>{
    ctx.player.position.x=40;
    for(let d=4;d<=5;d++)for(let k=0;k<6;k++){at(d,10+k/6);A.observe([a]);}
    ctx.player.position.x=1;
  };
  for(let d=1;d<=3;d++)meet(d);
  const ask=(text,channel='face')=>interview(ctx,a,text,channel);
  return {A,a,b,ctx,r:A.get(a,'player'),ask,miss,at,calls};
}
test('Three real chats and an observed gap earn one greeting, then a willing answer relieves worry',async()=>{
  const {ctx,A,a,r,miss,ask,calls}=village();
  assert.equal(welcome(ctx,a),undefined);
  miss();assert.equal(r.misses,2);
  const hello=welcome(ctx,a);
  assert.match(hello.say,/missed/);
  assert.equal(r.greeted,undefined);
  ctx.player.position.x=20;
  assert.equal(stillCurrent(ctx,hello),false);
  ctx.player.position.x=1;
  spoken(ctx,hello);
  assert.ok(r.greeted);assert.ok(r.worry>=50);
  assert.equal(welcome(ctx,a),undefined);
  assert.equal(attachmentChip(ctx,a),'I missed you too.');
  r.reason='private-mark';r.loyalty={letter:{reply:'private-mark'}};
  const response=await ask('I missed you too.');
  assert.ok(stillCurrent(ctx,response));
  spoken(ctx,response);
  assert.equal(r.worry,0);assert.equal(r.phase,'close');
  assert.equal(stillCurrent(ctx,response),false);
  assert.match((await ask('Were you worried about me?')).say,/drifting apart/);
  assert.equal(calls.length,2);
  assert.doesNotMatch(JSON.stringify(calls),/private-mark|importance|park|Ada|Beth|trust|loyalty|spaceUntil|noticed/);
  A.load(A.serialize());
  assert.equal(welcome(ctx,a),undefined);
});
test('The resident or visitor can decline. Disclosure requires a current account and an adult',async()=>{
  const {A,ctx,a,r,miss,ask,calls}=village();miss();
  assert.match((await ask('Do you miss Beth?')).say,/other people/);
  for(const value of [17,12]){
    a.age=value;
    assert.equal(welcome(ctx,a),undefined);
    assert.match((await ask('Did you miss me?')).say,/rather/);
  }
  a.age=35;assert.equal(calls.length,0);
  ctx.brain.ask=()=>({json:{choice:'decline'}});
  const out=await ask('Did you miss me?','text');
  assert.ok(out.attachmentPrivate);assert.equal(r.quietUntil,undefined);
  spoken(ctx,out);
  assert.ok(r.quietUntil>ctx.time.worldSeconds);
  ctx.brain.ask=()=>assert.fail('repeat disclosure');
  assert.match((await ask('Were you worried?')).say,/rather/);
  assert.equal(welcome(ctx,a),undefined);
  a.relationshipWithPlayer=-5;r.excusedUntil=ctx.time.worldSeconds+3600;
  const space=await ask('I need some space.');
  assert.match(space.say,/give you some room/);
  spoken(ctx,space);assert.ok(r.spaceUntil>ctx.time.worldSeconds);
  a.relationshipWithPlayer=60;ctx.time.worldSeconds+=3*86400;
  assert.equal(attachmentChip(ctx,a),undefined);
  assert.equal(A.get(a,'player').phase,'missing');
});
test('Space at first contact is remembered only after delivery and cannot create closeness',async()=>{
  const {ctx,A,b}=village();
  b.metPlayer=0;
  const asking=()=>interview(ctx,b,'Please give me space.');
  const stale=await asking();
  assert.equal(A.get(b,'player'),undefined);
  A.load(A.serialize());
  assert.equal(stillCurrent(ctx,stale),false);
  const answer=await asking();
  assert.equal(stillCurrent(ctx,answer),true);
  spoken(ctx,answer);
  const r=A.get(b,'player');
  assert.ok(r.spaceUntil>ctx.time.worldSeconds);
  A.contact(b,'player',{kind:'chat',quality:2});
  assert.equal(r.days,0);
});
test('A text can reassure without becoming an in-person reunion or a new sighting',async()=>{
  const {ctx,r,miss,ask,a}=village();miss();
  ctx.player.position.x=100;
  const out=await ask('Are you afraid of losing me?','text');
  assert.match(out.say,/drifting apart/);
  spoken(ctx,out);
  assert.equal(r.worry,0);
  assert.equal(r.history[0].kind,'replied');
  assert.ok(!r.history.some(e=>e.kind==='reunited'));
  assert.deepEqual(r.pattern.days,[1,2,3]);
  ctx.player.position.x=1;
  assert.equal(welcome(ctx,a),undefined);
});
test('A late answer cannot cross a slot, a changed boundary or a replaced resident',async()=>{
  const {ctx,A,a,r,ask,miss}=village();miss();
  const pending=ask('Did you miss me?','text');
  A.load(A.serialize());
  const out=await pending;
  assert.equal(stillCurrent(ctx,out),false);
  spoken(ctx,out);assert.equal(A.get(a,'player').worry,r.worry);
  const reply=await ask('Did you miss me?','phone');
  const row=A.get(a,'player');
  row.noContactUntil=ctx.time.worldSeconds+10;
  assert.equal(stillCurrent(ctx,reply),false);
  delete row.noContactUntil;
  ctx.npcs.list[0]={...a};
  assert.equal(stillCurrent(ctx,reply),false);
});

test('A queued private text never exports an unspoken answer into another slot',async()=>{
  const {ctx,a,ask,miss,r}=village();miss();
  const phone=new PhoneChat(ctx,{npc:()=>a,has:()=>true},null,{threads:new Map([[a.id,{msgs:[{who:'me'}]}]])});
  const out=await ask('Were you worried about me?','text');
  phone.jobs.set(a.id,{id:a.id,state:'typing',replyAt:ctx.time.worldSeconds+300,out});
  const saved=structuredClone(phone.pending());
  assert.ok(!JSON.stringify(saved).includes(out.say));
  phone.reset();phone.restore(saved);
  assert.match(phone.jobs.get(a.id).out.say,/another time/);
  assert.equal(r.phase,'missing');
});

class Element {
  constructor(){this.dataset={};this.children=[];this.textContent='';this.style={};}
  append(...children){this.children.push(...children);}
  add(child){this.append(child);}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
  read(){return this.all().map(c=>c.textContent).join(' ');}
}
globalThis.document={createElement:()=>new Element(),createDocumentFragment:()=>new Element()};
globalThis.Option=class extends Element{constructor(label,id){super();this.textContent=label;this.value=id;}};
test('Paused Observer keeps separate sides, actions, loss and absence without revealing unread requests',()=>{
  const {ctx,A,a,b,r,miss}=village();miss();
  ctx.time.paused=true;
  r.contact={reply:'secret'};r.loyalty={letter:{yes:'secret'}};
  const row=A.contact(a,b,{kind:'help',text:'I lent a hand.'});
  A.contact(b,a,{kind:'help',text:'They helped me.'});
  row.jobChoice={applied:false};
  A.note(row,'loyalty','I decided against the post.',{source:'jev'});
  const view=(person,data={})=>attachmentView(ctx,person,ctx.npcs.list,data);
  const snapshot=A.serialize(),link=new Element();
  attachmentLink(link,ctx,a,'ties');
  assert.equal(link.children[0].dataset.page,'attachment');
  const index=view(a,{directory:true,filter:'missing'});
  assert.equal(index.all().filter(x=>x.dataset.peer).length,1);
  assert.doesNotMatch(index.read(),/secret|lent a hand/);
  const main=view(a,{peer:'player'});
  assert.match(main.read(),/Worry.*days 1, 2, 3/);
  assert.doesNotMatch(main.read(),/secret|lent a hand/);
  const story=view(a,{peer:b.id});
  assert.match(story.read(),/decided against.*Jev.*I lent a hand/);
  assert.ok(story.all().some(c=>c.dataset.who===b.id&&c.dataset.peer===a.id));
  assert.match(view(b,{peer:a.id}).read(),/They helped me/);
  assert.deepEqual(A.serialize(),snapshot);
  b.life.dead=true;
  A.change(a,b,'grieving','I miss Beth.');
  row.loyalty={loss:{name:'Beth'}};
  const grief=view(a,{peer:b.id});
  assert.match(grief.read(),/Grieving.*Beth/);
  assert.equal(grief.all().some(c=>c.dataset.who===b.id),false);
});
