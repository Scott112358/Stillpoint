import test from 'node:test';
import assert from 'node:assert/strict';
import { village } from './joint-fixture.mjs';
import { Awareness } from '../src/town/awareness.js';
import { Knowledge } from '../src/minds/knowledge.js';
import { MindFile } from '../src/minds/store.js';
import { observations } from '../src/minds/observations.js';
import { wireRural } from '../src/minds/rural-events.js';
import { fieldPreference, pathMemory, roundPreference } from '../src/minds/rural-choices.js';
import { parcels } from '../src/core/woodland.js';
import { Rural } from '../src/rural/index.js';
import { opportunities } from '../src/rural/work.js';
import { put, tickProduction } from '../src/rural/production.js';
import { Households } from '../src/econ/households.js';
import { Market } from '../src/econ/market.js';

function town(){
  const v=village(),{ctx,list,ledger}=v,t=ctx.time;
  let seq=0;
  const files=new Map(list.map(n=>[n.id,new MindFile(n.id,n.id)]));
  const M={ctx,npc:ctx.npcs.get,file:id=>files.get(id),relCount:()=>0,closeness:()=>.5,
    now:()=>({day:t.day,t:t.worldSeconds}),newSid:()=>'s'+seq++};
  ctx.awareness=new Awareness(ctx);
  const K=M.knowledge=new Knowledge(M);
  ctx.minds.knowledge=K.api;
  wireRural(M,observations(M));
  const R=ctx.town.rural=new Rural(ctx);
  t.clockString=()=>String(t.hour);
  R.begin();
  function place(n,p,dx=0){
    Object.assign(n,{inside:false,at:null,position:{x:p.x+dx,z:p.z}});
  }
  const cards=(n,topic)=>K.list(n.id,{topic});
  const emit=(event,data)=>ctx.bus.emit(event,data);
  return {...v,K,R,place,cards,emit,t};
}

test('only a completed harvest creates evidence, pays its worker and moves the crop',()=>{
  const {R,list:[a,b,c,d],t,place,cards,ledger}=town();
  for(const n of [a,b,c,d])place(n,R.location('farm'),1);
  c.hidden=true;d.inside=true;d.at='home';
  const before=ledger.balance(a.id),cash=R.balance('farm'),all=ledger.audit().grand;
  assert.ok(R.produce('farm','harvest',a,'local',true));
  assert.equal(R.produce('farm','harvest',a,'local',true),undefined);
  assert.equal(ledger.balance(a.id),before+4);
  assert.equal(R.balance('farm'),cash-4);
  assert.equal(ledger.audit().grand,all);
  assert.equal(R.stock('farm','wheat'),16);
  assert.deepEqual([a,b,c,d].map(n=>cards(n).length),[1,1,0,0]);
  assert.equal(cards(b)[0].event,cards(a)[0].event);
  assert.doesNotMatch(JSON.stringify(cards(b)),/Jo|earned|£|16/);
  t.paused=true;
  assert.ok(R.produce('farm','sow',a,'local'));
  assert.deepEqual([a,b].map(n=>cards(n).length),[1,1]);
});

test('a spoiled crop favours a real replanting offer locally for a limited time',()=>{
  const {R,ctx,list:[a,b],place,t}=town();
  R.s.production.fields.farm={growth:1,ripe:0,at:0};
  t.day=3;t.worldSeconds+=172800;
  place(a,R.location('farm'));
  tickProduction(R);
  const score=()=>opportunities(R,a,true).find(x=>x.id==='shift/farm/sow').score;
  put(R,'farm','seed',1,'farm');
  const after=score(),knowledge=ctx.minds.knowledge;
  delete ctx.minds.knowledge;
  assert.equal(after-score(),2.5);
  ctx.minds.knowledge=knowledge;
  assert.ok(fieldPreference(ctx,a,'farm','sow')>0);
  assert.equal(fieldPreference(ctx,b,'farm','sow'),0);
  assert.equal(fieldPreference(ctx,a,'allotments','allotments_sow'),0);
  t.worldSeconds+=172800;
  assert.equal(fieldPreference(ctx,a,'farm','sow'),0);
});

test('a passing tractor is not evidence of a harvest or a named driver',()=>{
  const {list:[a,b,c],place,emit,cards}=town();
  const point={x:12,z:55};
  place(b,point,1);place(c,point,13);
  emit('rural:tractor',{actor:a.id,point});
  assert.equal(cards(b)[0].version,'tractor');
  assert.equal(cards(c)[0].mode,'heard');
  assert.doesNotMatch(cards(c)[0].text,/tractor|Jo|harvest/i);
  assert.doesNotMatch(cards(b)[0].text,/Jo|harvest/i);
  emit('land:cleared',{point,site:'wood'});
  assert.equal(cards(b,'woodland')[0].version,'cleared');
  assert.equal(cards(c,'woodland').length,0);
});

test('a stump and its replacement are one event for those who see both, not for a listener',()=>{
  const {R,ctx,list:[a,b,c,d],place,cards,K}=town();
  const p=parcels.find(x=>!x.protected&&x.trees.length>=3);
  const lot={stage:'open',use:'forestry',cuts:{}};
  ctx.town.land={get:id=>id===p.id?lot:null};
  place(a,p.gate);place(b,p.trees[0],1);place(c,p.trees[0],12);place(d,p.trees[0],2);
  b.traits=['kind'];
  assert.ok(R.produce(p.id,'fell',a,'local'));
  const cut=cards(b)[0];
  assert.equal(cut.version,'fell');
  assert.equal(cards(c)[0].mode,'heard');
  assert.equal(cards(c)[0].partial,true);
  assert.equal(cards(c)[0].place,undefined);
  assert.ok(fieldPreference(ctx,b,p.id,'replant')>0);
  assert.equal(fieldPreference(ctx,c,p.id,'replant'),0);
  d.hidden=true;
  assert.ok(put(R,p.id,'seed',1,p.id));
  assert.ok(R.produce(p.id,'replant',a,'local'));
  assert.equal(cards(b)[0].version,'replant');
  assert.ok(cards(b).find(x=>x.version==='fell').corrected);
  assert.equal(fieldPreference(ctx,b,p.id,'replant'),0);
  assert.equal(K.tell(b.id,c.id,cut),null);
  assert.equal(cards(d)[0].version,'fell');
  assert.equal(cards(d)[0].corrected,false);
});

test('van witnesses cannot see delivery terms and only witnesses to repairs revise their judgement',()=>{
  const {ctx,list:[a,b,c],place,emit,cards,K}=town();
  const point={x:10,z:10};
  place(b,point,1);place(c,point,2);b.traits=['careful'];
  const e={actor:a.id,load:7,point,site:'private-marker'};
  emit('rural:drop',{...e,success:false});
  assert.equal(cards(a)[0].private,true);
  assert.equal(K.tell(a.id,b.id,cards(a)[0],{disclose:true}),null);
  assert.doesNotMatch(JSON.stringify(cards(b)),/private-marker|refused|Jo/);
  emit('rural:van',{...e,broken:true});
  assert.ok(roundPreference(ctx,b)<roundPreference(ctx,c));
  c.hidden=true;emit('rural:van',{...e,broken:false});
  assert.ok(roundPreference(ctx,b)>0);
  assert.ok(roundPreference(ctx,c)<0);
});

test('a quiet woodland walk matters only to that visitor, on that parcel, while it is recent',()=>{
  const {ctx,list:[a,b],emit,cards,t}=town();
  emit('land:visit',{actor:a.id,use:'woodland',site:'copse'});
  assert.match(pathMemory(ctx,a,'copse'),/peace/);
  assert.equal(pathMemory(ctx,b,'copse'),undefined);
  assert.equal(pathMemory(ctx,a,'elsewhere'),undefined);
  emit('land:decision',{people:[b.id],result:'lapsed',use:'house'});
  assert.equal(cards(b)[0].private,true);
  assert.doesNotMatch(cards(b)[0].text,/approved/);
  t.worldSeconds+=14*86400;
  assert.equal(pathMemory(ctx,a,'copse'),undefined);
});

test('building sounds do not identify a home, a worker or a completed project',()=>{
  const {list:[a,b,c,d],place,emit,cards}=town();
  const point={x:20,z:10};
  place(b,point,1);place(c,point,12);place(d,point,1);d.animMode='sleep';
  emit('land:build',{actor:a.id,kind:'home',open:true,point});
  assert.equal(cards(a)[0].version,'finished');
  assert.equal(cards(b)[0].version,'finished');
  assert.equal(cards(c)[0].mode,'heard');
  assert.doesNotMatch(JSON.stringify(cards(c)),/Jo|home|finished/);
  assert.equal(cards(d).length,0);
});

test('a deed, overdue rent and actual settlement reach only the parties, without names or addresses',()=>{
  const {ctx,list:[a,b,c],ledger,cards,K,t}=town();
  const E={ctx,ledger,npc:ctx.npcs.get,npcList:()=>ctx.npcs.list,clock:t,powerTariff:1,shockActive:()=>false,
    earns:()=>true,homeName:id=>id,emit(){},stats:{arrears:0},trade:{report(){}}};
  const H=E.households=new Households(E);
  for(const n of [a,b,c]){
    n.home='private-marker-'+n.id;n.jobKey='office';H.join(n);
  }
  for(const id of ['bank','council','power'])ledger.open(id,'org',id);
  const M=(E.market=new Market(E)).living.mortgages;
  assert.equal(M.commission(a.home,'private',b.id),true);
  assert.equal(cards(b)[0].version,'title');
  assert.equal(cards(a).length,0);
  ledger.pay(a.id,'outside',ledger.balance(a.id),'test');
  H.charge(H.get(a.home));
  assert.equal(cards(a)[0].version,'rentLate');
  assert.equal(cards(b)[0].version,'owed');
  ledger.pay('outside',a.id,500,'test');
  for(let i=0;i<4;i++)H.charge(H.get(a.home));
  assert.ok(cards(a).some(x=>x.version==='rentClear'));
  assert.ok(cards(b).some(x=>x.version==='received'));
  for(const x of [...cards(a),...cards(b)]){
    assert.ok(x.private&&x.summary);
    assert.doesNotMatch(JSON.stringify(x),/private-marker|Jo|Sam|£/);
  }
  assert.equal(K.tell(a.id,c.id,cards(a)[0]),null);
  assert.equal(cards(c).length,0);
  assert.equal(ledger.audit().drift,0);
});
