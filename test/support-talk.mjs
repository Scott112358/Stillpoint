import test from 'node:test';
import assert from 'node:assert/strict';
import { Support } from '../src/town/support.js';
import { thankYou, supportChip, supportQuestion } from '../src/npc/support-talk.js';
import { interview, spoken, stillCurrent, streetReport } from '../src/npc/interview.js';
import { readFavour } from '../src/npc/favours-parse.js';
import { Social } from '../src/npc/social.js';
import { PhoneChat } from '../src/phones/chat.js';

function village(){
  const list=['Anne','Ben','Tom'].map((id,x)=>({id,age:31,role:'townsfolk',traits:['friendly'],life:{},
    relationshipWithPlayer:40,name:id,rel:new Map(),position:{x,y:0,z:0}}));
  const [n,b,c]=list,calls=[];
  const ctx={npcs:{list,get:id=>list.find(x=>x.id===id)},time:{worldSeconds:43200,day:1},
    minds:{knowledge:{}},town:{},player:{},awareness:{sense:()=>'seen',canSee:()=>true},
    brain:{online:true,ask:async req=>{calls.push(req);return {json:{choice:'share'}};}}};
  const s=ctx.town.support=new Support(ctx);
  const gift={id:'secret-id',kind:'gift',from:'player',to:n,item:'apple',text:'secret-note',place:'secret-place',amount:209};
  const ask=(text='Did I help you?',channel='face')=>interview(ctx,n,text,channel);
  return {n,b,c,ctx,s,calls,gift,ask};
}
test('A real shared gift gets one specific delayed greeting, saved on both sides only after delivery',()=>{
  const {n,ctx,s,gift}=village();
  assert.equal(thankYou(ctx,n),undefined);
  const row=s.give(gift);
  assert.equal(thankYou(ctx,n),undefined);
  ctx.time.worldSeconds+=1800;
  const reply=thankYou(ctx,n);
  assert.match(reply.say,/apple earlier/);
  assert.equal(row.thanks,undefined);
  assert.ok(stillCurrent(ctx,reply));
  spoken(ctx,reply);
  assert.equal(row.thanks,ctx.time.worldSeconds);
  assert.equal(s.list('player')[0].thanks,row.thanks);
  assert.equal(supportChip(ctx,n),'Glad I could help.');
  s.load(s.serialize());
  assert.equal(thankYou(ctx,n),undefined);
  assert.equal(stillCurrent(ctx,reply),false);
});
test('A changed day, pressure, recent harm or a changed slot can invalidate a queued greeting',()=>{
  const {n,ctx,s,gift}=village();
  s.give(gift);ctx.time.worldSeconds+=1800;
  const sameDay=thankYou(ctx,n);
  ctx.time.worldSeconds+=86400;
  assert.equal(stillCurrent(ctx,sameDay),false);
  const later=thankYou(ctx,n);
  assert.match(later.say,/apple yesterday/);
  s.load(s.serialize());
  assert.equal(stillCurrent(ctx,later),false);
  ctx.minds.recall=()=>[{source:'self',day:ctx.time.day}];
  assert.equal(thankYou(ctx,n),undefined);
  delete ctx.minds.recall;
  for(let i=0;i<6;i++)s.request({from:'player',to:n,id:'ask/'+i,kind:'gift'});
  assert.equal(thankYou(ctx,n),undefined);
  assert.equal(supportChip(ctx,n),undefined);
});
test('An overheard exchange or child record never becomes a personal adult claim or a model prompt',async()=>{
  const {ctx,n,b,c,gift,s,calls,ask}=village();
  s.give({...gift,to:b,witnesses:[n]});
  assert.equal(s.list(n)[0].status,'witnessed');
  s.give({...gift,id:'other',from:c});
  assert.match((await ask()).say,/can’t say/);
  assert.match((await ask('Who has helped you lately?')).say,/own stories/);
  assert.match((await ask('You owe me a favour.')).say,/doesn’t mean/);
  n.age=13;s.give({...gift,id:'minor'});n.age=19;
  assert.match((await ask()).say,/can’t say/);
  assert.equal(calls.length,0);
  assert.equal(ctx.time.worldSeconds,43200);
});
test('A disclosure only offers safe phrases and rechecks pressure and consent on delivery',async()=>{
  const {ctx,n,s,gift,ask,calls}=village();
  const row=s.give({...gift,item:'secret-item'});
  const reply=await ask();
  assert.ok(stillCurrent(ctx,reply));
  assert.doesNotMatch(JSON.stringify(calls),/secret-|209|Anne|apple|age":|family|health/);
  ctx.brain.ask=async()=>({json:{choice:'decline'}});
  const refusal=await ask();
  assert.equal(row.quietUntil,undefined);
  spoken(ctx,refusal);
  assert.equal(stillCurrent(ctx,reply),false);
  ctx.time.worldSeconds+=3600;
  assert.equal(thankYou(ctx,n),undefined);
  assert.match((await ask('What did that mean to you?','text')).say,/rather keep/);
  assert.equal(row.thanks,undefined);
});
test('Street thanks must reach the right person and survive interruption checks',()=>{
  const {n,b,s,ctx,gift}=village();
  const row=s.give({...gift,from:b});ctx.time.worldSeconds+=1200;
  const lines=[],social=new Social({ctx,say:(actor,line)=>lines.push(line),walker:{}});
  const chat={a:n,b};
  social.chats.add(chat);n.chat=chat;
  const line=streetReport(ctx,n,b,false);
  assert.equal(line[0],n);
  assert.doesNotMatch(line[1],/secret|apple|209/);
  social.say(chat,line);
  assert.equal(row.thanks,undefined);
  b.chat=chat;
  social.say(chat,line);
  assert.equal(row.thanks,ctx.time.worldSeconds);
  assert.equal(lines.length,1);
  social.say(chat,line);
  assert.equal(lines.length,1);
});
test('Express thanks for a delivered gift, never an old request or a speculative question',async()=>{
  const {n,s,gift,ask,ctx}=village();
  const row=s.give({...gift,from:n,to:'player'});
  const check=await ask('Did you return the favour?');
  spoken(ctx,check);
  assert.equal(row.thanks,undefined);
  assert.equal(supportQuestion('Can you do me a favour?'),undefined);
  ctx.commitments={active(){throw Error('Must not touch unrelated commitment');}};
  assert.equal(readFavour(ctx,n,'Did you return the favour?'),undefined);
  const reply=await ask('Thanks for helping me.');
  assert.match(reply.say,/welcome/);spoken(ctx,reply);
  assert.equal(row.thanks,ctx.time.worldSeconds);
});
test('Saved texts retain the receipt check if a new gift arrives before delivery',async()=>{
  const {ctx,n,gift,s,ask}=village();
  const row=s.give(gift);
  const phone=new PhoneChat(ctx,{npc:()=>n,has:()=>true},null,{threads:new Map([[n.id,{msgs:[{who:'me'}]}]])});
  phone.jobs.set(n.id,{id:n.id,state:'typing',replyAt:46000,out:await ask('Did I help you?','text')});
  const saved=structuredClone(phone.pending());
  phone.reset();phone.restore(saved);
  const {out}=phone.jobs.get(n.id);
  assert.equal(stillCurrent(ctx,out),true);
  ctx.time.worldSeconds++;
  s.give({...gift,id:'new'});
  assert.equal(stillCurrent(ctx,out),false);spoken(ctx,out);
  assert.equal(row.thanks,undefined);
});
