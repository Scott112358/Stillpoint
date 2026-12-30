import test from 'node:test';
import assert from 'node:assert/strict';
import { interview, stillCurrent, spoken } from '../src/npc/interview.js';
import { PhoneChat } from '../src/phones/chat.js';
import { setbacks } from '../src/npc/setback-talk.js';

const result='Did things work out?',tryAgain='What did you try?';
function setup(domain='training',state='started'){
  const n={id:'ben',age:35,traits:['careful'],relationshipWithPlayer:40};
  const row={id:'private-id',domain,updated:950,since:12,state,importance:4,goal:'private-goal',reason:'private-reason',
    history:[{text:'private-text'}],action:'adapt',data:{subject:'private-title',promise:'private-id'}};
  const r={setbacks:[row]},calls=[],records=[];
  const ctx={time:{worldSeconds:1000},minds:{knowledge:{}},town:{agency:{of:()=>r}},
    npcs:{get:()=>n},commitments:{history:()=>records},
    brain:{online:true,async ask(req){calls.push(req);return {json:{choice:'share'}};}}};
  const ask=(q,c='face')=>interview(ctx,n,q,c);
  return {ctx,n,row,r,calls,records,ask};
}
test('A follow-up tracks the delivered answer, even when a different setback becomes newest',async()=>{
  const {ctx,row,r,calls,ask}=setup();
  const first=await ask(setbacks);
  assert.match(first.say,/missed a lesson/);
  assert.equal(r.setbackChat,undefined);
  assert.match((await ask(result)).say,/Nothing/);
  spoken(ctx,first);
  assert.match((await ask(result,'text')).say,/Nothing/);
  assert.match((await ask(result)).say,/still need to attend/);
  r.setbacks.unshift({...row,id:'other',domain:'work',state:'done'});
  assert.match((await ask(tryAgain)).say,/lesson in later/);
  assert.match((await ask('What kept you going?')).say,/high on my list.*lesson in later/);
  const stale=await ask(result);
  row.state='done';
  assert.equal(stillCurrent(ctx,stale),false);
  assert.match((await ask(result)).say,/made it to a lesson/);
  assert.match((await ask('How did your job search go?')).say,/picked a course/);
  assert.doesNotMatch(JSON.stringify(calls),/private-|qualified|hired/i);
  ctx.time.worldSeconds+=3601;
  assert.match((await ask(result)).say,/Nothing/);
});
test('Fresh refusals cannot accidentally reopen a previously discussed case',async()=>{
  const {ctx,row,r,ask}=setup();
  spoken(ctx,await ask(setbacks));
  r.setbacks.unshift({...row,id:'other',domain:'promise'});
  const declined=await ask(setbacks);
  assert.match(declined.say,/rather keep/);
  spoken(ctx,declined);
  assert.match((await ask(result)).say,/rather keep/);
});
test('Each result describes the actual completed step, even when a wider goal remains open',async()=>{
  for(const [domain,expected] of Object.entries({work:/picked a course/,training:/made it to a lesson/,
    social:/meet up/,enterprise:/business started/,ambition:/session towards/,research:/headway/,
    joint:/did my shift/,inquiry:/finished that check/,groceries:/shopping problem sorted/})){
    const {ctx,row,ask}=setup(domain,'waiting');
    spoken(ctx,await ask('Have you had any setbacks?'));
    assert.doesNotMatch((await ask(result)).say,expected);
    row.state='done';
    assert.match((await ask(result)).say,expected);
    row.state='expired';
    assert.match((await ask(result)).say,/ran out of time/);
  }
});
test('No refusal before delivery, no further prompts after a refusal, no slot bleed',async()=>{
  const {ctx,n,row,r,ask}=setup();
  let count=0;
  ctx.brain.ask=async()=>{count++;return {json:{choice:'decline'}};};
  const out=await ask(setbacks);
  assert.equal(row.keptPrivate,undefined);
  spoken(ctx,out);
  assert.equal(row.keptPrivate,true);
  assert.match((await ask(tryAgain)).say,/rather keep/);
  assert.match((await ask(setbacks,'text')).say,/rather keep/);
  assert.equal(count,1);
  const other=structuredClone(r);
  delete other.setbacks[0].keptPrivate;
  ctx.town.agency.of=()=>other;
  assert.equal(stillCurrent(ctx,out),false);
  spoken(ctx,out);
  assert.equal(other.setbacks[0].keptPrivate,undefined);
  n.age=15;
  assert.match((await ask(setbacks)).say,/Nothing/);
  assert.equal(count,1);
});
test('A private research interest or withheld investigation stays private',async()=>{
  for(const domain of ['research','inquiry']){
    const {r,row,calls,ask}=setup(domain,'done');
    r.research=[{id:row.data.subject,quiet:true}];
    r.inquiry={obstacle:row.id,keptPrivate:true};
    assert.match((await ask(setbacks)).say,/rather keep/);
    assert.equal(calls.length,0);
  }
});
test('A promise requires this exact shared record. Collection is separate from delivery',async()=>{
  const {ctx,calls,records,ask}=setup('promise','done');
  const p={id:'private-id',npc:'ben',requester:'player',status:'collected',reason:'private-finances',
    items:[{id:'milk',qty:1,collected:1}],spent:6543};
  records.push({...p,npc:'other'},{...p,requester:'other'},{...p,id:'other',items:[{id:'bread',qty:1}]});
  assert.match((await ask(setbacks)).say,/rather keep/);
  assert.equal(calls.length,0);
  records.push(p);
  const out=await ask('How did the errand go?');
  assert.match(out.say,/milk.*still need to hand/i);
  spoken(ctx,out);
  p.status='done';
  assert.equal(stillCurrent(ctx,out),false);
  assert.match((await ask(result)).say,/handed you.*milk/i);
  assert.doesNotMatch(JSON.stringify(calls),/private-|6543|bread|£/i);
});
test('Queued texts keep their evidence check after save and restore',async()=>{
  const {ctx,n,row,ask}=setup();
  const phone=new PhoneChat(ctx,{npc:()=>n,has:()=>true},null,
    {threads:new Map([[n.id,{msgs:[{who:'me'}]}]])});
  phone.jobs.set(n.id,{id:n.id,state:'typing',replyAt:1234,out:await ask('How did your lesson go?','text')});
  const saved=structuredClone(phone.pending());
  phone.reset();phone.restore(saved);
  const {out}=phone.jobs.get(n.id);
  assert.equal(stillCurrent(ctx,out),true);
  row.state='done';
  assert.equal(stillCurrent(ctx,out),false);
});
