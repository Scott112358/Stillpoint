import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { bus } from '../src/core/events.js';
import { makeRng } from '../src/core/rng.js';
import { InteractRegistry } from '../src/core/interact.js';
import { init as build } from '../src/world/index.js';
import { collectBuildings } from '../src/pixel/statics.js';
import { bakeGroundMap, M } from '../src/pixel/groundmap.js';
import { paintInterior } from '../src/pixel/art/interiors.js';
import { Pix } from '../src/pixel/art/buildings-kit.js';
import { specFromPlace } from '../src/pixel/art/buildings.js';
import { railStops } from '../src/core/rail-line.js';
import { makePlan } from '../src/npc/schedule.js';
import { deskCover } from '../src/npc/desk-cover.js';
import { canReachSeat,standSpot } from '../src/player/seats.js';
import { findSpots } from '../src/activities/spots.js';
import { installPubChurch } from '../src/activities/pubchurch.js';

const ctx = {layout, bus, rng:makeRng(1987), quality:'low', time:{hour:12}, debug:{},
  interact:new InteractRegistry(), npcs:{list:[]}, qp:(_,fallback)=>fallback};
const world = ctx.world = await build(ctx);

// Four-connected flood from the real door. Round corners are passable
// only if the game's body collider accepts an unmoved player there.
function visit(id, step=.2) {
  const {bounds:b, door:d} = world.interiors[id];
  const left = Math.min(b.minX,d.x)-1, top = Math.min(b.minZ,d.z)-1;
  const w = Math.ceil((Math.max(b.maxX,d.x)+1-left)/step), h = Math.ceil((Math.max(b.maxZ,d.z)+1-top)/step);
  const seen = new Uint8Array(w*h), queue = new Int32Array(w*h);
  let front=0, back=0;
  const cell = (x,z) => Math.round((x-left)/step) + Math.round((z-top)/step)*w;
  const x = i => left+(i%w)*step, z = i => top+Math.floor(i/w)*step;
  function push(i) {
    if (i<0 || i>=seen.length || seen[i]) return;
    seen[i]=1;
    const p=world.collide(x(i),z(i),.4,undefined,layout.KERB_H);
    if (Math.hypot(p.x-x(i),p.z-z(i))>1e-6) return;
    seen[i]=2;
    queue[back++]=i;
  }
  push(cell(d.x,d.z));
  while (front<back) {
    const i=queue[front++];
    if (i%w) push(i-1);
    if (i%w<w-1) push(i+1);
    push(i+w); push(i-w);
  }
  return (spot,reach,accept) => {
    const r=Math.ceil(reach/step), c=cell(spot.x,spot.z);
    for(let a=-r;a<=r;a++) for(let k=-r;k<=r;k++) {
      const i=c+a*w+k;
      if (seen[i]===2 && x(i)>b.minX && x(i)<b.maxX && z(i)>b.minZ && z(i)<b.maxZ &&
          Math.hypot(x(i)-spot.x,z(i)-spot.z)<=reach && (!accept || accept({x:x(i),z:z(i),y:layout.KERB_H}))) return true;
    }
    return false;
  };
}

test('a walking player can approach public seating, till and working positions from outside',()=>{
  for (const [id,room] of Object.entries(world.interiors)) {
    if(id==='home')continue; // multi-storey floor and staircase have separate tests
    const near=visit(id,id==='church' ? .08 : .1);
    const b=room.bounds;
    if(room.till)assert.ok(near(room.till,1.1), id+' till');
    for (const s of world.furniture.seats) {
      if (s.place!==id || world.isIndoors(s.x,s.z,s.y)!==id) continue;
      const approach = near(s,s.kind==='armchair'?1.35:1.15,position=>{
        const local={world,player:{position,_sitFrom:position}};
        if (!canReachSeat(local,s)) return false;
        const exit=standSpot(local,s);
        return exit.x===position.x && exit.z===position.z;
      });
      assert.equal(approach,id!=='signals',id+' '+s.kind+' at '+s.x+', '+s.z);
    }
    for (const s of room.spots) {
      if(s.outdoor || s.x<=b.minX || s.x>=b.maxX || s.z<=b.minZ || s.z>=b.maxZ)continue;
      if (id==='signals' && s.tag==='rail') {
        assert.equal(near(s,1.3),false,'gallery cannot reach the operator controls');
      } else assert.ok(near(s,s.kind==='seat'?1.15:1),id+' '+s.kind+' '+s.tag+' at '+s.x+', '+s.z);
    }
  }
  assert.equal(world.interiors.church.spots.filter(s=>s.tag==='pew').length,30);
});

test('pub activities use the painted fixtures and a walkable lane away from occupied seats',()=>{
  const spots=findSpots(ctx),{keys,piano,darts,line,throwAt,boardAt}=spots.pub;
  assert.equal(world.furniture.at(piano.x,piano.z).kind,'piano');
  assert.equal(world.interiors.pub.furniture.filter(f=>f.kind==='piano').length,1);
  const near=visit('pub',.1);
  for (const p of [keys,line,throwAt,boardAt]) {
    assert.ok(near(p,.1));
    assert.equal(world.furniture.seatsNear(p.x,p.z,1.4).length,0);
  }
  for(let z=boardAt.z;z<throwAt.z+1.5;z+=.05)assert.equal(world.blocked(darts.x,z,.4),false);
  const list=world.furniture.seats.filter(s=>s.place==='pub').map(position=>({position,animMode:'sit'}));
  const local={...ctx,npcs:{list},player:{position:throwAt},time:{paused:false}};
  const items={},props=[];
  let active,stop;
  const run={start:def=>active=def,stop:reason=>stop=reason};
  installPubChurch({ctx:local,spots,state:{},run,fx:{prop:o=>props.push(o)},reg:d=>items[d.id]=d,pl:()=>local.player});
  assert.equal(props.find(p=>p.kind==='oche').z,line.z);
  const item=items.act_darts;
  assert.ok(item.when());
  item.acts()[0].run();
  assert.deepEqual(active.spot,{...throwAt,face:'up'});
  list.push({position:{...boardAt,y:layout.KERB_H}});
  assert.equal(item.when(),false);
  active.tick(.1,{t:.1});
  assert.equal(stop,'blocked');
  list.pop();
  local.time.paused=true;
  item.acts()[0].run();
  assert.deepEqual(active.spot,{...boardAt,face:'up'});
  local.player.position=world.interiors.pub.door;
  assert.equal(item.when(),false);
  assert.equal(items.act_piano.when(),false);
});

test('four station doors, no duplicate facades and a physical route through the hall to the tram',()=>{
  const buildings=collectBuildings(ctx);
  const offices=['parcels','mess','signals','stores'];
  for(const id of offices){
    const b=buildings.filter(b=>b.placeId===id);
    assert.equal(b.length,1);
    assert.ok(b[0].enterable && b[0].annex===id);
    assert.equal(ctx.debug.world.doorCheck()[id],'ok');
  }
  assert.equal(buildings.filter(b=>b.blockType==='station' && !b.placeId).length,0);
  const stop=railStops.find(p=>p.id==='tram_central');
  let {x,z}=world.doorOf('station');
  for(let i=0; i<1300 && z>stop.z; i++)({x,z}=world.collide(x,z-.1,.4));
  assert.ok(Math.hypot(stop.x-x,stop.z-z)<2,'blocked at '+x+', '+z);
});

test('station services have their own fittings, a continuous footway and separate parking',()=>{
  const station=layout.place('station'), rooms=world.interiors;
  const lockers=rooms.stores.furniture.filter(f=>f.kind==='lockerBank');
  assert.equal(lockers.length,4);
  assert.equal(new Set(lockers.map(f=>f.px.group)).size,4);
  assert.ok(rooms.stores.furniture.some(f=>f.kind==='suitcase'));
  assert.ok(rooms.parcels.furniture.some(f=>f.kind==='mailRack'));
  assert.ok(rooms.parcels.furniture.some(f=>f.kind==='parcel'));
  const yard=world.parking.filter(p=>p.z0>=rooms.parcels.bounds.maxZ&&p.z1<=rooms.station.bounds.minZ
    && Math.abs(station.x-(p.x0+p.x1)/2)<30);
  assert.equal(yard.length,2);
  assert.ok(yard.every(p=>p.x1<station.x-3||p.x0>station.x+3));
  const {mat,x0,z0,GW}=bakeGroundMap(ctx,collectBuildings(ctx));
  for(let z=Math.floor(rooms.station.bounds.minZ)-1;z>layout.ZS[0];z--){
    const tile=mat[station.x-x0 + (z-z0)*GW];
    assert.ok([M.pave,M.cobble,M.road].includes(tile),'missing pavement at '+z);
  }
});

test('classroom and nave cutaways match the collision walls and leave the yard outdoors',()=>{
  const transfer=Pix.prototype.toCanvas;
  Pix.prototype.toCanvas=function(){return this;};
  try {
    for(const id of ['church','school']){
      const room=world.interiors[id], s=specFromPlace(layout.place(id));
      const walls=paintInterior(s,room).walls;
      const pixel=(x,z)=>{
        const a=Math.round((x-s.x+s.w/2)*16),b=Math.round((z-s.z+s.d/2)*16)+walls.oy;
        return walls.canvas.d[a+b*walls.w];
      };
      const edges=room.structure.filter(c=>c.h>=5);
      assert.ok(edges.length>=10);
      for(const c of edges)assert.ok(pixel((c.minX+c.maxX)/2,(c.minZ+c.maxZ)/2),id+' invisible wall');
      const main=room.footprint[0], entry=room.footprint.at(-1);
      assert.equal(world.isIndoors(s.x-.5,s.z),id);
      assert.equal(world.isIndoors((entry.minX+entry.maxX)/2,main.minZ+.9),null);
      assert.equal(pixel(id==='church'?entry.minX:entry.maxX,s.z),0,'door should be open');
    }
  } finally { Pix.prototype.toCanvas=transfer; }
});

test('desk cover preserves paid time and never takes the only constable off patrol',()=>{
  const worker=(jobKey,i)=>{
    const n={jobKey,id:'person'+i,age:40,traits:[],persona:{},needs:{},friends:[],home:layout.RESIDENCES[0].id};
    n.plan=makePlan(makeRng(101),n,{weekdayIdx:0,rain:0});
    return n;
  };
  const a=worker('police',1), b=worker('police',2);
  const hours=n=>n.plan.filter(q=>q.kind==='work').reduce((v,q)=>v+q.e-q.s,0);
  const total=hours(a)+hours(b);
  deskCover([a],1);assert.ok(a.plan.some(q=>q.patrol));
  deskCover([a,b],1);assert.ok(a.plan.some(q=>q.desk));assert.ok(b.plan.some(q=>q.patrol));
  assert.equal(hours(a)+hours(b),total);
});
