import assert from 'node:assert/strict';
import { makeWorld } from './play-traffic.mjs';
import { yieldTraffic } from '../src/rural/yielding.js';
import { keepLeft, route } from '../src/rural/routes.js';
import { spine } from '../src/core/countryside.js';

for(const [yaw,dx] of [[0,1],[Math.PI,-1],[Math.PI/2,0],[-Math.PI/2,0]]){
  assert.equal(keepLeft({x:spine,z:0,yaw}).x,spine+dx);
}
const turning=keepLeft({x:spine+.5,z:0,yaw:Math.PI/4});
assert.ok(turning.x>spine+.5&&turning.x<spine+1.5);
const kerb={...route('bakery','depot')[0],yaw:0};
assert.equal(keepLeft(kerb),kerb);

const {ctx,traffic,signals}=makeWorld();
for(const car of traffic.vehicles.slice())traffic._deactivate(car);
const van={id:'van1',driver:'A',mode:'deliver',start:0,end:1000,shiftEnd:1600};
const p={id:van.id,driver:van.driver,x:0,z:0,yaw:Math.PI/2};
const poses=[p];
const R={ctx,fleet:[van],vehicles:()=>poses};
ctx.town={rural:R};
ctx.npcs={list:[]};
let now=10;
yieldTraffic(R,now);
function tick(wait){
  const {start,end,shiftEnd}=van;
  yieldTraffic(R,++now);
  assert.equal(R.waitingTraffic.has(van.id),wait);
  assert.equal(van.start,start+Number(wait));
  assert.equal(van.end,end+Number(wait));
  assert.equal(van.shiftEnd,shiftEnd);
}

ctx.player={position:{x:4,z:0}};
tick(true);
ctx.player.position.z=3;
tick(false);
ctx.npcs.list=[{id:'A',position:{x:2,z:0}},{id:'B',position:{x:3,z:0}}];
tick(true);
ctx.npcs.list[1].inside=true;
tick(false);
ctx.npcs.list.length=0;
van.mode='field';
p.x=-220;p.z=-10;p.yaw=0;
ctx.player.position={x:-220,z:-7};
tick(true);
ctx.player=null;
tick(false);
van.mode='home';
const light=signals.list[0];
Object.assign(p,{x:light.x-13.5,z:light.z-3,yaw:Math.PI/2});
light.ew='red';
tick(true);
light.ew='amber';
tick(true);
light.ew='green';
tick(false);
light.ew='red';
p.x=light.x-8;
tick(false); // already committed

const lane=traffic.G.laneById.get('Rx_1_3+');
const bus=traffic._activate(traffic._free('bus'),lane,25,0);
bus.object3D.visible=false; // off camera, still occupying its lane
Object.assign(p,{x:bus.x-bus.half-4,z:bus.z,yaw:bus.yaw});
tick(true);
traffic._deactivate(bus);
tick(false);
const car=traffic._activate(traffic._free('hatch'),lane,25,6);
van.mode='fetch';
Object.assign(p,{x:car.x-6,z:car.z,yaw:car.yaw});
tick(true);
p.z+=6;
tick(false);
p.z=car.z;
p.x=car.x+10;
tick(false);
ctx.npcs.list=[{driving:{cab:van.id},position:p}];
traffic._gatherPeds();
assert.equal(traffic.hzPeds,0);
assert.ok(traffic.hzN>=3);
traffic._step(car,.05);
assert.equal(car.reason,'player'); // existing road vehicle hazard channel
assert.ok(car.speed<6);
traffic._deactivate(car);

// Oncoming work vehicles cannot simultaneously decide to wait for each other.
const other={...van,id:'van2',driver:'C'};
R.fleet.push(other);
poses.push({...p,id:other.id,driver:other.driver,x:p.x+5,yaw:-Math.PI/2});
tick(false);
assert.ok(R.waitingTraffic.has(other.id));
poses[1].yaw=p.yaw;
tick(true);
assert.ok(!R.waitingTraffic.has(other.id));
van.mode='unload';
tick(false);
van.mode='deliver';
ctx.brain.loadingAway=true;
tick(false);
ctx.brain.loadingAway=false;
const before=van.end;
yieldTraffic(R,now+=180);
assert.equal(van.end,before);
assert.equal(R.trafficPoses,null);
tick(true);
yieldTraffic(R,now);
assert.equal(van.end,before+1);
console.log('Working vehicles yield, queue, obey signals and trigger traffic braking');
