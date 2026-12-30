import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import {bus} from '../src/core/events.js';
import {initialTime} from '../src/core/time.js';
import {makeRng} from '../src/core/rng.js';
import {InteractRegistry} from '../src/core/interact.js';
import {init as build} from '../src/world/index.js';
import {separate,beside} from '../src/player/clearance.js';
import {standSpot,seatTaker} from '../src/player/seats.js';
import bakery from './walkers/bakery.cjs';
import {Narrator} from '../src/story/narrator.js';

const ctx={layout,bus,rng:makeRng(1987),quality:'low',time:{hour:12},
  debug:{},interact:new InteractRegistry(),npcs:{list:[]},qp:(_,fallback)=>fallback};
const w=ctx.world=await build(ctx);
const p=(x,z,y=.15)=>({x,z,y});
const patron=position=>({position,object3D:{visible:true}});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('both sides of the bakery doorway update synchronously with a single event per crossing',()=>{
  const events=[];
  const off=bus.on('world:indoors',e=>events.push(e.place));
  try{
    const {x}=w.interiors.bakery.door;
    for(const z of [126,124,123.89,123.22,123.99,124,123.7,124,126]){
      ctx.player={position:p(x,z)};
      w.syncPlayerRoom();
      assert.equal(w.playerIndoors,w.isIndoors(x,z,.15));
    }
    assert.deepEqual(events,['bakery',null,'bakery',null]);
  }finally{off?.()}
});

test('Rise pastry chair on a rainy morning: someone occupies the approach and leaves again',()=>{
  const seat=w.furniture.seats.find(s=>s.place==='bakery'&&s.x> -23&&s.z>122);
  const from=p(-21.6171,122.0487);
  const n=patron(from);
  const c={world:w,player:{_sitFrom:from},npcs:{list:[n]}};
  const exit=standSpot(c,seat);
  assert(dist(exit,from)>.62);
  assert.equal(w.isIndoors(exit.x,exit.z,.15),'bakery');
  for(let i=0;i<=10;i++){
    const x=from.x+(exit.x-from.x)*i/10,z=from.z+(exit.z-from.z)*i/10;
    assert(dist({x,z},w.collide(x,z,.4,undefined,.15))<.0001);
  }
  n.position=p(from.x,from.z,3.5);
  assert.equal(dist(standSpot(c,seat),from),0);
  n.position=p(seat.x,seat.z,3.5);
  assert(!seatTaker(c,seat));
  n.position.y=seat.y;
  assert.equal(seatTaker(c,seat),n);
  n.hidden=true;
  assert(!seatTaker(c,seat));
});

test('blocked exits cannot jump across a partition or change floors to dodge a queue',()=>{
  const from=p(1,0),seat=p(0,0);
  const c={world:{blocked:(x,z)=>Math.abs(z)>.05&&Math.abs(z)<.3,
    isIndoors:x=>x<1.2?'shop':null,groundHeight:x=>x<.96?3.5:.15},
    life:{solid:{overlaps:()=>true}}};
  assert.equal(dist(beside(c,seat,from),from),0);
  c.life=null;c.npcs={list:[patron(from)]};
  assert.equal(dist(beside(c,seat,from),from),0);
  c.world.blocked=()=>false;
  const exit=beside(c,seat,from);
  assert(dist(exit,from)>.62&&Math.abs(exit.x-from.x)<.01);
});

test('foot traffic cannot push a player into the bakery wall or from the floor above',()=>{
  const from=p(-21.25,123.299),n=patron(p(-21.25,122.87));
  const c={world:w,npcs:{list:[n]}};
  const step=separate(c,{x:from.x,z:from.z},from);
  assert(dist(step,w.collide(step.x,step.z,.4,undefined,from.y))<1e-6);
  n.position=p(-21.5,123.299,3.5);
  assert.equal(dist(separate(c,{...from},from),from),0);
  n.position.y=from.y;
  assert(separate(c,{...from},from).x>from.x);
  c.life={solid:{overlaps:()=>true}};
  assert.equal(dist(separate(c,{...from},from),from),0);
});

test('after-hours check rejects debit, open till, world drift or a free loaf',()=>{
  const a={open:false,wallet:4250,items:2,shop:false,total:66400000,grand:66400000};
  assert(bakery.refused(a,a));
  for(const patch of [{open:true},{shop:true},{wallet:4130},{items:3},{total:66399999}])
    assert(!bakery.refused(a,{...a,...patch}));
});

test('resume retires the current and queued pause lines but preserves ordinary narration',async()=>{
  const seen=[],cleared=[];
  const narrator=new Narrator({ctx:{ui:{subtitle:(...args)=>seen.push(args),clearSubtitles:p=>cleared.push(p)}},
    bus:{emit(){}},log(){}});
  const done=narrator.say(['Stopped','Still stopped'],{pauseOnly:true});
  narrator.say('A story continues');
  narrator.update();
  assert.equal(seen[0][2].pauseOnly,true);
  narrator.endPause();
  await done;
  assert.deepEqual(cleared,[{pauseOnly:true}]);
  narrator.update();
  assert.deepEqual(seen.map(x=>x[0]),['Stopped','A story continues']);
  narrator.endPause();
  assert.equal(narrator.cur.text,'A story continues');
});

test('invalid diagnostic clocks fall back before commissioning a village',()=>{
  for(const s of ['--native','24:80','10:71','x','-2','Infinity',''])
    assert.deepEqual(initialTime(s,'bad'),{startHour:7+38/60,timeScale:20});
  assert.deepEqual(initialTime('07:30','0'),{startHour:7.5,timeScale:0});
  assert.deepEqual(initialTime(16.25,'30'),{startHour:16.25,timeScale:30});
});
