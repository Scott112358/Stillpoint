// Run with node --test test/review.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { Routine } from '../src/npc/routine.js';
import { Walker } from '../src/npc/walker.js';
import { Social } from '../src/npc/social.js';
import { BusRides } from '../src/npc/bus.js';
import { Bubbles } from '../src/npc/bubbles.js';
import { collectSeats, seatTaker } from '../src/player/seats.js';
import { scanBenches } from '../src/player/benches.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { Rhythm } from '../src/lives/rhythm.js';
import { Services } from '../src/lives/services.js';
import { Loans } from '../src/library/loans.js';
import { Attend } from '../src/town/attend.js';
import { Society } from '../src/town/society.js';
import { Gatherings } from '../src/town/gatherings.js';

const park = layout.place('park').center;
function setup() {
  const pending = [], events = [];
  const list = ['A','B','C'].map(id=>({
    id, first:id, age:67, home:layout.RESIDENCES[0].id, traits:[], persona:{style:'quiet'}, nav:{}, rel:new Map(), needs:{social:.3},
    position:{...park, y:0, set(x,y,z){Object.assign(this,{x,y,z});}}, life:{today:{},timeline:[]},
    goal:{kind:'place', place:'park', block:{kind:'leisure',place:'park',act:'town:outing'}},
  }));
  const ctx = {layout, npcs:{list}, time:{worldSeconds:0,hour:10}, bus:{on(){},emit(e){events.push(e);}},
    world:{weather:'clear',benches:[{x:park.x-4,z:park.z,rotY:-.37},{x:park.x+12,z:park.z}]}};
  const sys = {ctx,list,walker:new Walker(ctx), rnd:()=>0, infoFor:()=>({hour:10}),distToPlayer:()=>100,
    snapY(){},later(t,f){pending.push(f);}};
  const r = sys.routine = new Routine(sys), social = sys.social = new Social(sys), bus = sys.busRides = new BusRides(sys);
  return {r,social,ctx,bus,list,pending,events};
}

test('a park reunion reserves adjacent seats, waits to sit until arrival and respects capacity',()=>{
  const {r,social,ctx,list:[a,b,c]}=setup();
  for(const n of [a,b]){
    r.arrive(n);
    assert.equal(n.goal.kind,'bench');
    assert.notEqual(n.animMode,'sit');
    assert.ok(n.nav.dest);
    Object.assign(n.position,n.nav.dest);
    r.settleAtSpot(n);
    assert.equal(n.animMode,'sit');
    assert.equal(n.position.x,n.bench.x);
    assert.equal(n.bench.taken,n);
  }
  assert.notEqual(a.bench,b.bench);
  assert.equal(a.position.z,b.position.z);
  r.arrive(c);
  assert.equal(c.animMode,'idle');
  assert.ok(!c.bench,'a distant spare bench would take the guest away from the meeting');
  ctx.generations={bonds:{exchange:()=>[[a,'Hello']]}};
  social.bond(a,b,60,'friend');
  social.sys.walker.fix.clear=()=>false;
  social.scan([a,b],1);
  assert.equal(a.chatWith,b);
  assert.equal(a.animMode,'sit');
  assert.equal(b.yaw,b.bench.rotY);
  social.endChat(a);
  const old=a.bench;
  r.startOverride(a,{type:'goTo',x:park.x,z:park.z});
  assert.ok(!old.taken && !a.bench && a.animMode==='walk');
  assert.equal(a.floorY,null);
});

test('a seated speaker clears the observer marker and a private occupant has no floating speech',()=>{
  const p={x:0,y:0,z:0,distanceTo:()=>1};
  const npc={position:p,animMode:'sit',pose:{sitY:.45}},el={style:{}};
  const ctx={camera:{position:{}},observer:{target:{position:p}},pixel:{project:(x,y)=>({visible:true,x:100,y:200-y*32})}};
  const bubbles=Object.assign(Object.create(Bubbles.prototype),{ctx,list:[{npc,el,life:5}],max:10});
  bubbles.update(.1,.1);
  const bottom=Number(el.style.transform.match(/,([\d.-]+)px/)[1]);
  assert.ok(bottom<=ctx.pixel.project(0,2.15).y-35);
  ctx.rooms={position:()=>({private:true})};
  bubbles.update(.1,.1);
  assert.equal(el.style.visibility,'hidden');
});

test('a blocked approach releases the seat instead of snapping through the obstacle',()=>{
  const {r,list:[a]}=setup();
  r.arrive(a);
  const seat=a.bench;
  r.settleAtSpot(a);
  assert.equal(a.animMode,'idle');
  assert.equal(a.position.x,park.x);
  assert.ok(!a.bench && !seat.taken);
});

test('the player and NPCs share reservations, including benches on curved paths',()=>{
  const {r,ctx,list:[a,b]}=setup();
  const seats=collectSeats(ctx,scanBenches(ctx));
  assert.equal(seats.length,4);
  ctx.player={sitting:seats[0]};
  r.arrive(a);
  assert.equal(a.bench.x,seats[1].x);
  assert.equal(seatTaker(ctx,seats[1]),a);
  r.arrive(b);assert.equal(b.animMode,'idle');
  r.leave(a);assert.equal(seatTaker(ctx,seats[1]),null);
  ctx.world.benches=[];
  assert.equal(collectSeats(ctx,scanBenches(ctx)).length,0);
});

test('a wander on a path is not a new visit or a reason to sit in mid-air',()=>{
  const {r,events,ctx,list:[a,b]}=setup();
  ctx.world.benches=[];
  a.goal.block.act='reading';
  r.arrive(a);r.arrive(a);
  assert.equal(a.animMode,'idle');
  assert.deepEqual(events,['npc:arrived']);
  b.goal={kind:'place',enter:true,place:'cafe',block:{kind:'eat'}};
  ctx.lives={turnedAway:()=>true};
  r.arrive(b);
  assert.equal(events.length,1,'a locked cafe must not trigger purchases');
});

function trip(n){
  const [from,to]=layout.BUS_STOPS;
  n.goal={kind:'bus',from,to,block:{kind:'leisure'},place:'park',final:{...park}};
}
test('a delayed boarding callback cannot put a waiting villager on a departed bus',()=>{
  const {bus,ctx,r,pending,list:[a]}=setup();
  trip(a);
  const stop=a.goal.from, arrival={stopId:stop.id,bus:{dwellT:3}};
  ctx.world.benches=[{...stop,busStop:stop.id,width:3}];
  bus.arrive(a);
  const seat=a.bench;
  bus.onArrived(arrival);bus.onDeparted(arrival);pending.shift()();
  assert.ok(!a.onBus && a.queueStop===stop && seat.taken===a);
  ctx.time.worldSeconds=1801;
  bus.think(a);
  assert.ok(!a.queueStop && !seat.taken && !a.bench);
  assert.equal(r.queues.get(stop.id).length,0);
  assert.deepEqual(a.nav.dest,park);
});

test('one overdue rider cannot force everyone else off at the same stop',()=>{
  const {bus,ctx,list:[a,b]}=setup();
  trip(a);trip(b);
  bus.board(a);ctx.time.worldSeconds=5300;bus.board(b);
  ctx.time.worldSeconds=5401;bus.think(a);
  assert.ok(!a.onBus && b.onBus && b.hidden && bus.riders.has(b));
  assert.deepEqual(a.nav.dest,park);
  bus.onArrived({stopId:b.goal.to.id,bus:{dwellT:4}});
  assert.ok(!b.onBus && !b.hidden);
});

test('X-ray shows a standing resident beside the bed and a single user at the sink',()=>{
  const {ctx,list:[a,b,c]}=setup();
  const home=a.home,p=layout.place(home);
  const room={b:{minX:p.entrance.x-5,minZ:0,w:10,d:14,residences:[home]}};
  for(const n of [a,b,c]){
    n.inside=true;n.at=home;n.plan=[{s:0,e:24,place:home,kind:'home'}];
    n.life.acts=[{s:n===b?7:8,e:12,act:n===a?'changing the beds':'washing up'}];
  }
  const rooms=makeRooms(ctx,[room]);
  ctx.time.worldSeconds=9*3600;rooms.update();
  assert.equal(rooms.position(a).spot.kind,'bedside');
  assert.equal(rooms.position(a).pose,'idle');
  assert.equal(rooms.position(b).spot.kind,'sink');
  assert.equal(rooms.position(c).label,'waiting for the sink');
  assert.equal(rooms.position(c).activity,'rest');
  b.inside=false;ctx.time.worldSeconds+=120;rooms.update();
  assert.equal(rooms.position(c).activity,'washingUp');
  assert.equal(rooms.position(c).spot.kind,'sink');
});

test('custody interrupts a paid shift and removes the employee from service cover',()=>{
  const {ctx,list:[a]}=setup();
  let held=false;
  const paid=[];
  ctx.justice={isHeld:()=>held};
  a.jobKey='teacher';a.at='school';
  a.plan=[{s:0,e:24,place:'school',kind:'work'}];
  const S={ctx,blockNow:()=>a.plan[0],now:()=>ctx.time.worldSeconds,hour:()=>10,placeName:id=>id,
    emit(){},clock:()=>'',services:{},food:{afterWork(){}},econ:()=>({wage:(id,h)=>paid.push(h)})};
  const rhythm=new Rhythm(S);
  rhythm.step(a);
  assert.ok(a.life.shift);
  ctx.time.worldSeconds=3600;held=true;rhythm.step(a);
  assert.equal(a.life.status.kind,'custody');
  assert.equal(Services.prototype.onShift.call({S},a),false);
  ctx.time.worldSeconds=7200;rhythm.step(a);
  assert.deepEqual(paid,[1]);
  held=false;rhythm.step(a);
  assert.equal(a.life.shift.t,7200);
});

test('town events and bus journeys have readable activity descriptions',()=>{
  const {ctx,list:[a]}=setup();
  const rhythm=new Rhythm({ctx,hour:()=>10,placeName:id=>layout.place(id).name});
  a.at='park';a.plan=[{s:0,e:24,...a.goal.block}];
  assert.match(rhythm.activity(a).activity,/meeting up at Mill Pond Park/);
  a.goal.block=a.plan[0];a.goal.block.act='town:meeting:3';
  assert.doesNotMatch(rhythm.activity(a).activity,/town:/);
  a.queueStop={id:'stop',name:'High Street'};
  assert.match(rhythm.activity(a).activity,/waiting for the bus at High Street/);
});

test('the election crowd cannot take someone away from a booked reunion before departure',()=>{
  const {ctx,list:[a,b]}=setup();
  const U={ctx,hour:()=>8,day:()=>18,npc:id=>ctx.npcs.list.find(n=>n.id===id),busy:()=>false};
  const T={U,ctx,R:()=>0};
  const session={day:18,start:10,id:'bond:A/B',ids:[a.id,b.id]};
  const none={reserved:()=>false};
  T.society={U,hall:none,initiatives:none,state:{sessions:[session]},reserved:Society.prototype.reserved};
  const attend=T.attend=new Attend(T);
  const meetings=new Gatherings(T);
  assert.deepEqual(attend.gather([[a.id,1],[b.id,1]],'square',10.6,11.8,'result'),[]);
  assert.ok(meetings.free(a.id,9.5,11.5,session.id),'the reunion must not block itself');
  assert.ok(attend.free(a.id,11.5,12),'a later invitation still fits');
});

test('a departed borrower releases the sole copy without a fine or theft report',()=>{
  const {ctx,events}=setup();
  ctx.time.day=16;ctx.npcs.get=id=>ctx.npcs.list.find(n=>n.id===id);
  const desk=new Loans({ctx,state:{},bus:ctx.bus,store:{get:()=>({})}});
  desk.data.members.gone={book:'one',debt:0};
  desk.data.out.one={borrower:'gone',book:'one',due:2};
  desk.tick();desk.tick();
  assert.equal(desk.out('one'),null);
  assert.equal(desk.data.members.gone.debt,0);
  assert.deepEqual(events,['library:returned']);
});
