import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { attend } from '../src/lives/outpatients.js';
import { Hospital } from '../src/lives/hospital.js';
import { householdMedicine } from '../src/wellbeing/household-medicine.js';
import { Ledger } from '../src/econ/ledger.js';
import { hospitalStations } from '../src/core/hospital-plan.js';
import { Households } from '../src/econ/households.js';

function waitingRoom(){
  const n={id:'visitor',home:'flat',at:'hospital',name:'Sam',inside:true,settled:true,
    life:{health:.53,injury:.32,happy:.55},position:{x:3,z:4},spot:{x:3,z:4,tag:'waiting'}};
  const block={s:8,e:12,kind:'visit',place:'hospital',act:'a&e'};
  n.plan=[block];
  let t=9*3600;
  const sv={open:true,quality:.95,staffed:5,needed:5,waitMinutes:30};
  const plans=[],notes=[];
  const S={now:()=>t,hour:()=>t/3600,day:()=>1,services:{service:()=>sv},rng:()=>.5,
    ctx:{world:{isIndoors:()=>n.inside?'hospital':null},time:{paused:false}},
    log(){},remember:(n,text)=>notes.push(text),replan:(...a)=>plans.push(a)};
  const hospital=new Hospital(S);
  const step=minutes=>{t+=minutes*60;attend(hospital,n,block);};
  return {n,block,S,sv,hospital,plans,notes,step};
}

test('a real wait on a chair, interrupted by leaving and closure, survives a save and treats once',()=>{
  const {n,sv,hospital,plans,step}=waitingRoom();
  n.at='flat';step(10);
  n.at='hospital';n.settled=false;step(10);
  n.settled=true;n.spot.tag='visit:1';step(10);
  assert.equal(hospital.queue,0);
  n.spot.tag='waiting';step(0);step(10);
  assert.equal(hospital.queue,1);assert.equal(n.life.walkIn,20);
  n.inside=false;step(5);step(40);
  assert.equal(n.life.injury,.32);
  n.inside=true;step(0);step(5);
  assert.equal(n.life.walkIn,15);
  sv.open=false;step(5);step(35);
  hospital.load(hospital.serialize());
  sv.open=true;step(0);step(14);
  assert.equal(n.life.injury,.32);
  step(1);step(10);
  assert.equal(n.life.injury,.08);assert.equal(hospital.stats.treated,1);
  assert.equal(hospital.queue,0);
  assert.equal(plans.at(-1)[4],'flat');
});

test('a cancelled visit never credits a treatment, and scheduled catch-up still spends the wait',()=>{
  const {S,n,block,hospital,step,notes}=waitingRoom();
  step(0);step(10);
  block.act='visiting';step(30);
  assert.equal(hospital.queue,0);assert.match(notes.at(-1),/left/);
  assert.equal(n.life.injury,.32);assert.equal(n.life.health,.53);
  S.ff=true;n.inside=false;block.act='a&e';step(0);step(29);
  assert.equal(n.life.injury,.32);step(1);assert.equal(n.life.injury,.08);
});

function pharmacy(){
  const time={hour:10,worldSeconds:36000,day:1};
  const block={s:9,e:12,kind:'home',place:'flat'};
  const n={id:'patient',age:30,home:'flat',at:'flat',inside:true,position:{x:0,z:0},goalBlock:block,
    life:{today:{},status:{home:true,place:'flat'},ill:{mult:1,t0:0}}};
  const till=hospitalStations.reception;
  const pantry={medicine:0,health:3};
  const ctx={bus:new EventEmitter(),time,npcs:{list:[n]},player:{stats:{money:10}},
    world:{interiors:{hospital:{till}},isIndoors:()=>n.at}};
  const ledger=new Ledger(ctx);
  ledger.open('patient','npc','Resident',10);ledger.open('hospital','org','Hospital',20);
  let r={},stock=2,open=true;
  ctx.econ={isOpen:()=>open,pantry:()=>pantry,consume:()=>{if(!pantry.medicine)return false;pantry.medicine--;return true;},
    buy:(payer,to,id,qty)=>{
      assert.equal(id,'paracetamol');assert.equal(qty,1);
      if(!stock)return {ok:false,reason:'sold out'};
      if(ledger.pay(payer,to,.6,'medicine')===.6){stock--;return {ok:true};}
    }};
  ctx.lives={currentBlock:()=>block,divert:(id,o)=>{
    assert.equal(id,n.id);
    Object.assign(block,{act:o.reason,place:o.place,kind:o.kind,s:o.from??time.hour+.02,e:o.until});
    return true;
  }};
  const update=householdMedicine(ctx,()=>r);
  const arrive=()=>ctx.bus.emit('npc:arrived',{npc:n,place:'hospital'});
  return {ctx,n,block,till,pantry,ledger,arrive,stock:()=>stock,close:()=>open=false,
    reload:()=>r=structuredClone(r),tick:()=>update(n,r,false)};
}

test('paid at the pharmacy, carried home through a reload, taken once without a second evening debit',()=>{
  const {ctx,n,block,till,pantry,ledger,arrive,stock,reload,tick}=pharmacy();
  const opening=ledger.audit().grand;
  tick();
  assert.equal(block.act,'pharmacy');
  ctx.time.hour+=.1;
  n.at='hospital';arrive();assert.equal(stock(),2);
  n.position={...till};arrive();arrive();
  assert.equal(stock(),1);assert.equal(block.place,'flat');
  assert.equal(ledger.bal('patient'),940);assert.equal(ledger.bal('hospital'),2060);
  assert.equal(ledger.audit().grand,opening);
  reload();tick();assert.equal(n.life.ill.mult,1);assert.equal(pantry.medicine,0);
  n.at='flat';tick();assert.equal(n.life.ill.mult,.8);assert.equal(pantry.medicine,0);
  pantry.medicine=1;tick();assert.equal(pantry.medicine,1);
  ctx.wellbeing={};
  const hh=new Households({ctx,shockActive:()=>false,livesReal:()=>true});
  ctx.lives.health=()=>({score:.3});
  hh.wearAndTear({members:[n.id],wear:{},pantry},()=>0);
  assert.equal(pantry.medicine,1);
});

test('a shut pharmacy, time stop or a failed walk never charges or fills a prescription',()=>{
  for(const change of [f=>f.close(),f=>f.ctx.time.paused=true,f=>f.n.nav={gaveUp:true}]){
    const f=pharmacy();
    f.tick();f.n.at='hospital';f.n.position={...f.till};change(f);f.arrive();
    f.n.at='flat';f.tick();
    assert.equal(f.stock(),2);assert.equal(f.ledger.bal('patient'),1000);
    assert.equal(f.n.life.ill.mult,1);
  }
});
