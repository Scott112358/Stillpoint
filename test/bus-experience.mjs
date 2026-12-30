import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWorld} from './play-traffic.mjs';
import {Awareness} from '../src/town/awareness.js';
import {Knowledge} from '../src/minds/knowledge.js';
import {MindFile} from '../src/minds/store.js';
import {BusRides} from '../src/npc/bus.js';
import {Choices} from '../src/npc/choices.js';
import {busPreference} from '../src/npc/bus-experience.js';

function service(){
  const w=makeWorld(23),{ctx}=w,files=new Map(),list=[];
  const stops=ctx.layout.BUS_STOPS,[from,to]=stops;
  const t=ctx.time;
  Object.assign(t,{worldSeconds:36000,day:1,hour:10});
  const walls=[];
  ctx.world={nearColliders:()=>walls};
  const add=(stop=from)=>{
    const id='n'+list.length;
    const n={id,name:id,role:'townsfolk',age:38,position:{x:stop.x,z:stop.z},nav:{},traits:[],needs:{energy:.8}};
    list.push(n);files.set(id,new MindFile(id,id));return n;
  };
  ctx.life.bus={};ctx.awareness=new Awareness(ctx);
  const get=id=>list.find(n=>n.id===id);
  const K=new Knowledge({npc:get,file:id=>files.get(id),relCount:()=>0,closeness:()=>.4,
    now:()=>({t:t.worldSeconds,day:t.day})});
  ctx.minds={knowledge:K.api};
  const sys={ctx,list,rnd:()=>.45,placeName:id=>id,walker:{stop(){},go(n,x,z){n.nav.dest={x,z};}},
    routine:{queues:new Map(),leaveQueue(n){n.queueStop=null;},isBuilding:()=>true,
      doorOf:id=>stops.find(s=>s.id===id),leave(){},targetFor:()=>to}};
  const rides=sys.busRides=new BusRides(sys),choices=new Choices(sys);
  const cards=n=>K.list(n.id,{topic:'bus'});
  const goal=()=>({kind:'bus',from,to,final:{x:to.x,z:to.z},block:{place:to.id,kind:'work',s:11},place:to.id});
  const arrive=(s=from)=>{const bus={x:s.x+2,z:s.z,dwellT:5,active:true};
    ctx.bus.emit('life:busArrived',{stopId:s.id,bus});return bus;};
  return {w,ctx,sys,K,choices,t,stops,from,to,walls,add,cards,rides,goal,arrive};
}

test('ordinary simulated No 7 arrivals create local sightings, never a passenger or service guarantee',()=>{
  const {w,t,add,stops,cards}=service();
  const watchers=stops.map(stop=>add(stop));
  const far=add();far.position={x:500,z:500};
  let first;
  w.bus.on('life:busArrived',e=>first??=e.stopId);
  for(let i=0;i<3000&&!first;i++){t.worldSeconds++;w.step();}
  assert.ok(first);
  const visible=watchers.filter(n=>cards(n).length>0);
  assert.equal(visible.length,1);
  const [note]=cards(visible[0]);assert.equal(note.version,'arrived');assert.equal(note.place,first);
  assert.doesNotMatch(note.text,/on time|late|driver|boarded/i);
  assert.equal(cards(far).length,0);
});

test('passenger, passer-by, blocked, upstairs, other interior and a late traveller get distinct accounts',()=>{
  const {ctx,from,t,walls,add,cards,rides,goal,arrive}=service();
  const near=add(),blocked=add(),upstairs=add(),indoors=add(),late=add(),rider=add();
  upstairs.position.y=3;indoors.inside=true;indoors.at='cafe';
  blocked.position.x-=2;
  walls.push({minX:from.x-1.2,maxX:from.x-.8,minZ:from.z-2,maxZ:from.z+2,h:3});
  late.goal=goal();late.nav.dest=from;rider.goal=goal();
  t.paused=true;arrive();assert.deepEqual(cards(near),[]);t.paused=false;
  const bus=arrive();rides.arrive(rider);
  ctx.bus.emit('life:busDeparted',{stopId:from.id,bus});
  assert.deepEqual([near,blocked,upstairs,indoors,late,rider].map(n=>cards(n)[0]?.version),
    ['arrived',undefined,undefined,undefined,'missed','boarded']);
  assert.equal(rides.travelling(rider),bus);assert.equal(late.goal.kind,'place');
  assert.equal(cards(rider)[0].conflict,false);assert.notEqual(cards(rider)[0].event,cards(late)[0].event);
  for(let i=0;i<8;i++){t.worldSeconds+=240;arrive();}
  assert.equal(cards(near).length,1);
  near.goal=goal();rides.arrive(near);
  assert.equal(cards(near)[0].version,'boarded');
});

test('a real half-hour wait can tip the next choice at that stop only, unlike hearsay or a stale account',()=>{
  const {K,choices,from,to,t,add,cards,rides,goal}=service();
  const n=add(),friend=add();
  const trip=who=>{
    const block=goal().block;choices.planTrip(who,{place:from.id},block);return choices.tripFor(who,block);
  };
  assert.equal(trip(n).mode,'bus');
  n.queueStop=from;n.queueSince=t.worldSeconds;n.goal=goal();
  t.worldSeconds+=1799;rides.think(n);assert.equal(cards(n).length,0);
  t.worldSeconds+=2;rides.think(n);
  assert.equal(cards(n)[0].version,'waited');assert.equal(n.goal.kind,'place');
  assert.equal(trip(n).mode,'walk');
  assert.equal(rides.maybe(n,to,goal().block),false);
  assert.equal(busPreference(choices.ctx,n,to),undefined);
  K.tell(n.id,friend.id,cards(n)[0]);
  assert.equal(cards(friend)[0].mode,'heard');assert.equal(trip(friend).mode,'bus');
  t.worldSeconds+=31*3600;
  assert.equal(busPreference(choices.ctx,n,from),undefined);assert.equal(trip(n).mode,'bus');
});

test('boarding can encourage a return trip without overriding a closed service or replaying a saved ride',()=>{
  const {ctx,sys,choices,from,to,t,add,cards,rides,goal,arrive}=service();
  const n=add(),block=goal().block;sys.rnd=()=>.64;
  const trip=()=>{choices.planTrip(n,{place:from.id},block);return choices.tripFor(n,block);};
  assert.equal(trip().mode,'walk');
  n.goal=goal();n.plan=[block];sys.byId=new Map([[n.id,n]]);
  const bus=arrive();rides.arrive(n);
  const seat=ctx.life.bus.residents.save(bus);
  assert.equal(seat.length,1);
  n.onBus=n.hidden=false;rides.riders.delete(n);t.worldSeconds+=4*3600;
  ctx.life.bus.residents.restore(bus,seat);
  assert.equal(cards(n).length,1);assert.equal(rides.travelling(n),bus);
  n.onBus=n.hidden=false;rides.riders.delete(n);
  assert.equal(trip().mode,'bus');
  ctx.lives={service:()=>({open:false})};
  assert.equal(trip(),null);
  ctx.life.bus.duty={running:0};
  assert.equal(rides.maybe(n,to,block,true),false);
});
