import test from 'node:test';
import assert from 'node:assert/strict';
import { Emergency } from '../src/phones/emergency.js';
import { ambulanceAction } from '../src/phones/casualties.js';
import { Care } from '../src/lives/care.js';
import { createClinic } from '../src/wellbeing/clinic.js';
import { EventEmitter } from 'node:events';
const layout={PLACES:[],OUTDOOR_PLACES:[],RESIDENCES:[]};

function person(id,age=35){
  return {id,first:id,name:id,age,home:'one',position:{x:0,z:0},life:{health:.9,today:{}}};
}
function setup(){
  const list=[],jobs=[],calls=[],toasts=[];
  const npc=id=>list.find(n=>n.id===id);
  const P={list,npc,name:id=>id,first:id=>id,traits:()=>[],remember(){},show(){},contacts:()=>[],
    visible:n=>!n.hidden,critical:()=>false,helpfulness:()=>.55,has:n=>!!n.phone,asleep:()=>false};
  const dispatch={jobs,done:[],request(data){
    const j={...data,id:'j'+jobs.length,stage:'queued'};jobs.push(j);return j;
  }};
  const ctx={life:{dispatch},lives:{life:id=>npc(id)?.life},time:{worldSeconds:5},layout,
    qp:(key,d)=>key==='phonesambient'?'0':d,player:person('player'),
    bus:{emit:(event,o)=>{if(event==='phones:call')calls.push(o)}},ui:{toast:t=>toasts.push(t)}};
  const em=new Emergency(ctx,P,{text(){}},()=>{});
  ctx.phones={emergency:em};
  function collapse(id,passengers=[]){
    const n=person(id);n.life.collapsed={kind:'fall'};list.push(n);
    em.incident({kind:'fall',npc:id,passengers});return n;
  }
  return {ctx,em,list,collapse,calls,toasts,jobs};
}

test('a passenger who saw the collapse can ring before a passer-by arrives',()=>{
  const {em,list,collapse,calls,jobs}=setup();
  const passenger=person('rider');passenger.hidden=true;passenger.phone=true;
  list.push(passenger);
  const n=collapse('driver',['player',passenger.id]);
  em.tick(41);
  assert.deepEqual(calls.map(c=>c.from),[passenger.id]);
  assert.equal(jobs[0].patient,n.id);
  em.loadPatient(jobs[0]);assert.equal(n.life.collapsed.job,jobs[0].id);
  em.tick(500);
  assert.equal(jobs.length,1);
});

test('nearby call is voluntary, specific to the patient, and safe to repeat',()=>{
  const {ctx,em,list,collapse,calls,toasts,jobs}=setup();
  const rider=person('rider');rider.phone=true;rider.life.collapsed={};list.push(rider);
  const first=collapse('one',['player',rider.id]),second=collapse('two');
  em.tick(45);
  assert.deepEqual(calls,[]);
  const act=ambulanceAction(ctx,second);
  assert.match(act.label,/Call 999/);
  ctx.player.position.z=20;act.run();assert.equal(jobs.length,0);
  ctx.player.position.z=0;act.run();
  assert.equal(jobs[0].patient,second.id);
  assert.equal(calls[0].from,'player');
  assert.match(ambulanceAction(ctx,second).label,/Check ambulance/);
  act.run();assert.match(toasts.at(-1),/queued/);
  assert.equal(jobs.length,1);
  em.loadPatient(jobs[0]);assert.equal(ambulanceAction(ctx,second),undefined);
  first.life.hospital={};em.tick(1200);assert.equal(jobs.length,1);
});

test('an approaching witness can notice a patient during the fallback delay',()=>{
  const {ctx,em,list,collapse,calls}=setup();
  collapse('driver');em.tick(45);assert.equal(calls.length,0);
  const witness=person('helper');witness.phone=true;list.push(witness);
  ctx.time.worldSeconds+=62;em.tick(62);
  assert.equal(calls[0].from,witness.id);
});

test('school reassigns the run without asking a patient to text or work',()=>{
  const child=person('child',7),patient=person('driver'),other=person('other');
  patient.life.hospital={phase:'Recovering on the ward'};
  patient.life.today.pickup=[{s:14.95,child:child.id}];
  patient.plan=[{kind:'errand',act:'collect',child:child.id}];
  const family=[child,patient,other],plans=[];
  const care=new Care({ctx:{},byId:new Map(family.map(n=>[n.id,n])),homes:new Map([['one',family]]),
    hour:()=>14.35,log(){},text(){assert.fail('Patient sent a text')},replan:n=>plans.push(n.id)});
  care.pickups.set(child.id,patient.id);
  care.checkPickups();
  assert.deepEqual(plans,[other.id]);
  assert.equal(care.pickups.get(child.id),other.id);
  assert.equal(patient.life.today.pickup.length,0);
  assert.equal(patient.plan[0].kind,'errand');
  assert.equal(care.collected(patient,child.id),false);
});

function ward(){
  const doctor={id:'dr',jobKey:'doctor'},nurse={id:'rn',jobKey:'nurse'};
  const team=[doctor,nurse],r={health:25},patient=person('patient');
  const ctx={time:{worldSeconds:1000},layout:{place:()=>null},bus:new EventEmitter(),player:person('player'),
    lives:{staff:()=>team,service:()=>({open:true})},npcs:{list:[patient]}};
  const c=createClinic(ctx,()=>r,()=>{});
  return {team,ctx,c,r,patient,doctor,nurse};
}

test('a surgical team being interrupted pauses the operation and records the replacement',()=>{
  const {team,ctx,c,patient,nurse}=ward();
  const rec=patient.life.hospital={phase:'In surgery',surgeon:'dr',nurse:'rn',until:1500};
  patient.life.injury=.6;
  team.pop();c.ward(patient);ctx.time.worldSeconds+=900;
  c.ward(patient);assert.equal(patient.life.injury,.6);
  team.push({...nurse,id:'cover'});c.ward(patient);
  assert.equal(rec.phase,'In surgery');
  ctx.time.worldSeconds+=500;c.ward(patient);
  assert.equal(rec.phase,'Recovering on the ward');assert.equal(rec.nurse,'cover');assert.equal(patient.life.injury,.15);
});

test('a lost ambulance ride does not move a patient to hospital',()=>{
  const {ctx,c,r}=ward();
  ctx.phones={dispatch:()=>({jobs:[],request:()=>({id:'replacement'})})};
  ctx.player.teleport=()=>assert.fail('No handover');
  r.case={phase:'In the ambulance',job:'lost',until:500};
  c.update(r);assert.equal(r.case.phase,'Awaiting ambulance');assert.equal(r.case.job,'replacement');
  const vehicle={kind:'ambulance'};
  ctx.player.riding=vehicle;r.case.phase='In the ambulance';ctx.time.worldSeconds+=20000;
  c.update(r);assert.equal(r.case.phase,'In the ambulance');
});
