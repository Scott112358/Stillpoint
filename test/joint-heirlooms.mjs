import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { share, turn, wage } from '../src/town/joint-assets.js';
import { ties } from '../src/town/joint-family.js';
import { jointIdeas } from '../src/town/joint-ideas.js';

function skiff(){
  const v=village(6),{list,board,ledger,run,ctx}=v,notes=[];
  ctx.town.possessions={remember:(n,id,kind,text)=>notes.push({who:n.id,id,kind,text})};
  ctx.life={boats:{list:[{model:'motorboat',src:{idx:0},x:24,z:32}]}};
  for(const n of list){n.at='marina';n.inside=false;}
  Object.assign(v.proposal,{lot:'lot-skiff',title:'North Wind'});
  const p=v.start();
  for(const [i,amount] of [[1,120],[2,120],[3,66]])
    assert.equal(run(i,{kind:'back',project:p.id,amount}).status,'done');
  list[0].kin={children:['Kit','Bea']};
  for(const [id,aff,savings] of [['Kit',45,180],['Bea',-5,25]]){
    list.push({...list[0],id,name:id,age:23,persona:{want:'to make music'},kin:{parents:['Jo']},
      rel:new Map([['Jo',{aff}]])});
    ledger.open(id,'npc',id,savings);
  }
  board.inherit('Jo','Sam');
  const ideas=i=>{
    const n=list[i],shared=board.options(n),options=[];
    shared.limit=0;
    jointIdeas(board,n,{}, {facts:{shared,health:100,day:board.U.day(),available:{balance:ledger.balance(n.id)}},
      evidence:[],seed:'family'},(score,goal,motive,risk,fallback,[step])=>options.push({step,motive,score}));
    return options.sort((a,b)=>b.score-a.score);
  };
  return {...v,p,ideas,notes};
}

test('same boat, different plans, consent and an exact transfer after reload',()=>{
  const {board,p,time,list,notes,ideas,run,ledger}=skiff();
  let day=2;
  while(day<20&&turn(p,list[5],day)>=75)day++;
  time(day);
  assert.equal(share(p,'Kit').pence,6000);
  assert.equal(share(p,'Bea').pence,6000);
  assert.equal(ideas(4)[0].step.kind,'restore');
  assert.match(ideas(4)[0].motive,/Jo.*fishing boat/);
  assert.ok(!ideas(4).some(x=>x.step.kind==='offerShare'));
  const {step,motive}=ideas(5)[0];
  assert.match(motive,/everyday costs/);
  assert.equal(step.kind,'offerShare');
  assert.equal(step.person,'Kit');
  assert.equal(run(5,step).status,'done');
  const accept=ideas(4)[0].step;
  assert.equal(accept.kind,'acceptShare');
  assert.equal(run(5,accept).status,'failed');
  assert.equal(share(p,'Bea').pence,6000);
  assert.equal(ledger.bal('Bea'),2500);
  board.load(JSON.parse(JSON.stringify(board.serialize())));
  assert.equal(run(4,accept).status,'done');
  assert.equal(run(4,accept).status,'failed');
  const q=board.find(p.id);
  assert.equal(share(q,'Bea'),undefined);
  assert.equal(share(q,'Kit').pence,12000);
  assert.equal(ledger.bal('Kit'),18000-Math.round(step.amount*100));
  assert.equal(ledger.bal('Bea'),2500+Math.round(step.amount*100));
  assert.equal(ledger.audit().drift,0);
  assert.equal(notes.filter(x=>x.kind==='sold').length,1);
  assert.ok(notes.every(x=>x.id==='asset/'+q.id));
  assert.equal(board.rows.length,1);
  assert.equal(board.location(q.id).x,24);
  assert.equal(ties(q,'Kit').inherited,'Jo');
});

test('a completed marina repair becomes part of the history, without idle wages or inherited skills',()=>{
  const {board,p,time,list,notes,ideas,ledger,work}=skiff();
  time(5);
  assert.equal(p.jobs.length,0);
  assert.equal(ledger.balance('Kit'),180);
  assert.ok(!notes.some(x=>x.kind==='repair'));
  work(p,4,6);
  assert.equal(ledger.balance('Kit'),180+wage);
  assert.equal(ledger.balance(p.id),3*wage);
  assert.match(notes.find(x=>x.kind==='repair').text,/Jo.*Survey and strip/);
  work(p,1,7);work(p,4,8);work(p,4,9);
  assert.equal(board.options(list[4]).projects[0].business.legacy.wish,'keep');
  ledger.pay('outside','Bea',100,'support');
  assert.ok(!ideas(5).some(x=>x.step.kind==='offerShare'));
  list[4].kin.children=['Lou'];
  list.push({...list[4],id:'Lou',name:'Lou',age:12,kin:{parents:['Kit']},rel:new Map()});
  board.inherit('Kit','Lou');
  assert.equal(ties(p,'Lou').skill,0);
  assert.equal(board.options(list[6]),undefined);
  assert.ok(p.history.some(x=>x.text.includes('inherited Kit')));
  assert.ok(p.history.some(x=>x.text.includes('inherited Jo')));
  assert.equal(ledger.audit().drift,0);
});

test('an heir can service the same asset using only the fee retained from actual sales',()=>{
  const {p,board,work,supply,ideas,ledger,time}=skiff();
  for(let day=2;day<=5;day++)work(p,day%2+1,day);
  const fish=supply.item('market','fish');
  for(let day=6;day<=11;day++){fish.stock=0;work(p,1,day,'operate');}
  assert.equal(p.stage,'service');
  time(12);
  assert.equal(ideas(4)[0].step.kind,'restore');
  const cash=ledger.bal('Kit'),before=ties(p,'Kit').attachment;
  assert.equal(ledger.bal(p.id),wage*100);
  work(p,4,12);
  assert.equal(p.stage,'ready');
  assert.equal(ledger.bal(p.id),0);
  assert.equal(ledger.bal('Kit'),cash+wage*100);
  assert.ok(ties(p,'Kit').attachment>before);
  assert.equal(board.rows.length,1);
  assert.equal(ledger.audit().drift,0);
});
