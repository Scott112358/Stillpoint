import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { init } from '../src/wellbeing/index.js';
import { Ledger } from '../src/econ/ledger.js';
import * as layout from '../src/core/layout.js';
import { hospitalStations } from '../src/core/hospital-plan.js';

function setup() {
  const bus = new EventEmitter(), actions = new Map(), toasts = [], choices = [], bag = [];
  const time = { worldSeconds: 0, livedSeconds: 0, paused: false, day: 1, clockString: () => '09:00' };
  const player = { position: { x: 0, z: 0 }, stats: { money: 20 }, inventory: { add: x => bag.push(x) },
    addMoney(amount) { this.stats.money += amount; },
    teleport(x,z) { this.position = {x,z}; this.riding = null; bus.emit('player:exitVehicle'); } };
  const staff = ['doctor', 'nurse', 'hca'].map((jobKey,i) => ({ id:i+1, jobKey, first: jobKey }));
  const ctx = {
    time, bus, layout, player, npcs: { list: [] }, staff,
    interact: { register: it => actions.set(it.id, it) },
    world: { isIndoors: (x,z) => x > 110 && z < -56 && z > -87 ? 'hospital' : null },
    lives: { staff: () => ctx.staff, service: () => ({ open: true, quality: ctx.staff.length ? 1 : .12, waitMinutes: 30 }) },
    ui: { toast: msg => toasts.push(msg), showChoice({ options }) {
      const value = choices.shift();
      assert.ok(options.some(x => x.value === value), 'Unavailable choice ' + value + ' in ' + JSON.stringify(options));
      return value;
    } },
  };
  const ledger = new Ledger(ctx);
  ledger.open('hospital','org','St Agnes',100);
  ctx.econ = { inHours: () => true, price: () => 2.5,
    buy: (from,to) => ({ ok: ledger.pay(from,to,2.5,'medicine') === 2.5 }) };
  const w = ctx.wellbeing = init(ctx), v = ctx.hospitalVisit;
  const move = key => { player.position = {...hospitalStations[key]}; w.update(); };
  const advance = sec => { time.livedSeconds += sec; time.worldSeconds += sec; w.update(); };
  const use = async (key,...values) => {
    move(key);
    choices.push(...values);
    const action = actions.get('wellbeing:'+(key==='reception'?'desk':key)).actions()[0];
    assert.equal(action.key,'E');
    await action.run();
    assert.deepEqual(choices,[]);
  };
  player.rest = async hours => advance(hours*3600);
  return { ctx, player, time, bag, ledger, toasts, actions, v, w, advance, use, move };
}

test('reported reason, waiting and triage require attendance, then treatment and discharge exactly once',async()=>{
  const { ctx, w, v, player, use, advance, move, ledger } = setup();
  let discharged = 0;
  ctx.bus.on('wellbeing:discharged',()=>discharged++);
  const desks = v.staff();
  assert.deepEqual([desks.reception.id,desks.triage.id,desks.ward.id],[3,2,1]);
  w.injure(player,.25,'Bad fall');
  await use('reception','injury');
  assert.equal(v.active().reason,'I’ve hurt myself');
  assert.equal(v.minutes(v.active()),20);
  advance(60);
  move('exit');
  advance(3600);
  w.load(w.serialize());
  move('reception');
  assert.equal(v.minutes(v.active()),19);
  await use('reception','wait');
  advance(1800);
  assert.equal(v.active().phase,'Waiting for triage');
  await use('triage','assess');
  assert.equal(v.active().triageBy,2);
  assert.match(v.active().findings,/Bad fall/);
  assert.equal(v.active().assessment,'Injury treatment');
  advance(600);
  assert.ok(w.status(player).health < 85);
  await use('ward','treat');
  assert.equal(v.active().treatedBy,1);
  assert.equal(v.active().phase,'Checking out');
  w.load(w.serialize());
  await use('reception','out');
  advance(600);
  assert.equal(discharged,1);
  assert.equal(v.active(),null);
  assert.equal(ledger.transfers.moved,0);
});

test('an examination cannot finish under an absent clinician when a shift ends',async()=>{
  const {ctx,w,v,player,use,advance}=setup();
  w.injure(player,.25,'A fall');
  await use('reception','injury');
  advance(1800);
  await use('triage','assess');
  player.rest=()=>{};
  await use('ward','treat');
  assert.equal(v.active().treatedBy,1);
  ctx.staff=[];
  advance(600);
  assert.equal(v.active().treatedBy,'agency');
  assert.equal(v.active().phase,'Being examined');
  assert.equal(v.active().treated,undefined);
  w.load(w.serialize());
  advance(1201);
  assert.equal(v.active().phase,'Checking out');
});

test('thin shifts, theatre interlock, surgery interrupted and resumed after reload, then ward recovery',async()=>{
  const { ctx, w, v, player, use, advance, move } = setup();
  move('reception');
  w.injure(player,.65,'Injury');
  const patient = {id:40,position:{x:0,z:0},life:{hospital:{phase:'In surgery',surgeon:1,nurse:2}}};
  ctx.npcs.list.push(patient);
  assert.deepEqual([v.staff().triage,v.staff().ward],[null,null]);
  ctx.staff=[];
  await use('triage','assess');
  assert.equal(v.active().triageBy,'agency');
  await use('ward','treat');
  assert.equal(v.active().phase,'Waiting for surgery');
  assert.equal(w.theatre(),patient);
  ctx.npcs.list.length=0;
  advance(301);
  const rest = player.rest;
  player.rest=()=>{};
  await use('ward','treat');
  assert.equal(w.theatre(),player);
  assert.equal(v.minutes(v.active()),90);
  move('exit');
  assert.equal(w.theatre(),undefined);
  w.load(w.serialize());
  move('ward');
  player.rest=rest;
  await use('ward','treat');
  assert.equal(v.active().phase,'Recovering on the ward');
  const treated = v.active().treated;
  w.load(w.serialize());
  await use('ward','wait');
  assert.equal(v.active().treated,treated);
  assert.equal(v.active().phase,'Checking out');
  await use('reception','out');
  assert.equal(v.active(),null);
});

test('pharmacy uses the same ledger once, even when returning to an active case',async()=>{
  const { ctx, ledger, bag, use, v }=setup();
  await use('reception','review');
  const c=v.active();
  await use('reception','pharmacy','plasters');
  assert.equal(v.active(),c);
  assert.equal(ledger.balance('player'),17.5);
  assert.equal(ledger.balance('hospital'),102.5);
  assert.deepEqual(bag.map(i=>i.id),['plasters']);
  ctx.econ.inHours=()=>false;
  await use('reception','cancel','end');
  assert.equal(v.active(),null);
  assert.equal(ledger.transfers.moved,250);
});

test('time stop, line of sight, cancelled or stale dialogue and empty visitor board',async()=>{
  const {ctx, w, v, move, time, use, actions, toasts}=setup();
  move('reception');
  time.paused=true;
  await w.clinic();
  assert.equal(v.active(),null);
  time.paused=false;
  ctx.world.blocked=()=>true;
  assert.deepEqual(actions.get('wellbeing:desk').actions(),[]);
  ctx.world.blocked=()=>false;
  await use('reception',null);
  await use('reception','visit');
  assert.match(toasts.at(-1),/No patients/);
  ctx.ui.showChoice=()=>{w.load(w.serialize());return 'urgent';};
  await w.clinic();
  assert.equal(v.active(),null);
  ctx.ui.showChoice=()=>{move('exit');return 'urgent';};
  await w.clinic();
  assert.equal(v.active(),null);
});

test('describing a fall at the staffed desk checks in once and the discharge slip survives a reload',async()=>{
  const {ctx,w,v,player,move,use,advance}=setup();
  const {reception,triage}=v.staff();
  for (const n of ctx.staff)n.at='hospital';
  w.injure(player,.3,'A fall');move('reception');
  const chat=v.conversation(reception);
  for(const text of ['I don’t want to see a doctor','If I fell','I’m visiting my friend, I hurt him','My mum said I feel sick']){
    chat.reply(text);assert.equal(v.active(),null);
  }
  chat.reply('I fell and hurt my ankle.');
  const c=v.active();
  assert.equal(c.reason,'I’ve hurt myself');assert.equal(c.receivedBy,reception.id);
  chat.reply('I fell and hurt my ankle.');assert.equal(v.active(),c);
  move('triage');const tri=v.conversation(triage);
  tri.reply('My ankle hurts');assert.equal(c.assessment,undefined);
  advance(1800);tri.reply('My ankle hurts');
  assert.equal(c.assessment,'Injury treatment');assert.equal(c.treated,undefined);
  await use('ward','treat');await use('reception','out');w.load(w.serialize());
  chat.reply('I fell again.');assert.equal(v.active(),null);
  const after=v.conversation(reception);
  assert.match(after.greeting,/discharged.*physio/i);
  ctx.staff=[];after.reply('I fell again.');assert.equal(v.active(),null);
});

test('ambulance handover skips the queue, including when the player is just outside the doors',async()=>{
  const { ctx, w, v, player, use }=setup();
  const job={id:'a',service:'ambulance',at:{x:0,z:0},v:{}};
  ctx.phones={ dispatch:()=>({jobs:[job]}) };
  player.enterVehicle=()=>player.riding={kind:'ambulance'};
  w.injure(player,.61,'Collision');
  ctx.bus.emit('phones:dispatch',{...job,stage:'onscene'});
  ctx.bus.emit('phones:dispatch',{...job,stage:'handover'});
  assert.equal(v.active().urgent,true);
  assert.equal(v.active().phase,'Waiting for triage');
  assert.equal(v.minutes(v.active()),0);
  await use('triage','assess');
  assert.equal(v.active().assessment,'Surgical review');
});

test('optional physio needs a live referral, time at the mats and one residual injury',async()=>{
  const {ctx,w,v,player,actions,use,advance,ledger}=setup();
  const indoor = ctx.world.isIndoors;
  ctx.world.isIndoors = (x,z)=> z < -90 ? 'physio' : indoor(x,z);
  const mats = actions.get('wellbeing:physio');
  assert.deepEqual(mats.actions(),[]);
  w.injure(player,.44,'Fall');
  await use('reception','urgent');
  await use('triage','assess');
  await use('ward','treat');
  assert.equal(v.referral(),null);
  await use('reception','out');
  const save=w.serialize();
  w.load(save);
  assert.ok(v.referral());
  player.position={x:152,z:-109};
  const exercise=mats.actions()[0].run;
  const injury=()=>w.serialize().records[0][1].injury;
  const before=injury();
  ctx.ui.showChoice=()=> 'start';
  const rest=player.rest;
  player.rest=()=>false;
  await exercise();
  assert.equal(injury(),before);
  player.rest=rest;
  await exercise();
  assert.ok(Math.abs(injury()-(before-.009/3)*.8)<1e-8);
  assert.equal(v.referral(),null);
  const after=injury();
  await exercise();
  assert.equal(injury(),after);
  assert.equal(ledger.transfers.moved,0);
  w.load(save);
  w.injure(player,.02,'A different injury');
  assert.equal(v.referral(),null);
  w.load(save);
  advance(48*3600);
  assert.equal(v.referral(),null);
});
