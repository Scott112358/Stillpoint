import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { traceLane } from '../src/core/lanes.js';
import { sweep, crossing } from '../src/core/lane-plan.js';
import { buildMarkings } from '../src/world/ground.js';

test('roads follow the plot boundaries without repeated mid-block reversals',()=>{
  for(const r of L.ROADS){
    const dir=Math.sign(r.line.at(-1)-r.line[0]);
    for(let j=1;j<r.line.length;j++){
      const d=r.line[j]-r.line[j-1];
      assert.ok(Math.abs(d)<.4&&d*dir>=0&&(!d||dir),r.id);
    }
    for(const p of traceLane(L,r))assert.ok(L.isOnRoad(p.x,p.z),r.id);
  }
  const north=L.ROADS.filter(r=>r.axis==='x'&&r.fixed===L.ZS[0]);
  assert.ok(Math.max(...north.flatMap(r=>r.line))-Math.min(...north.flatMap(r=>r.line))>=6);
  for(const st of L.BUS_STOPS){
    const r=L.ROADS.find(r=>r.id===st.road),mid=st[r.axis];
    for(let i=-12;i<=12;i++)assert.equal(L.centre(r,mid+i),L.centre(r,mid),st.id);
  }
});

test('the quarter turns share one road, two pavements and aligned crossings',()=>{
  const bends=L.INTERSECTIONS.filter(j=>j.radius);
  assert.ok(bends.length>=5);
  for(const j of bends){
    for(let n=0;n<=60;n++){
      for(const offset of [-8.5,-7,-4,0,4,7,8.5]){
        const p=sweep(j,n/60,offset);
        assert.equal(L.isOnRoad(p.x,p.z),Math.abs(offset)<6,j.id);
        assert.equal(L.isOnRoad(p.x,p.z,1.6),Math.abs(offset)<7.6,j.id);
      }
    }
  }
});

test('signed crossings are on the kerb tangents and do not send pedestrians through posts',()=>{
  const beacons=[];
  buildMarkings({L,beacons,dm:{setColor(){},rectXZ(){},quadFacing(){}}});
  assert.ok(beacons.length);
  for(const p of beacons)assert.ok(!L.isOnRoad(p.x,p.z,.32));
  for(const e of L.NAV.edges.filter(e=>e.crossing)){
    const a=L.NAV.nodes[e.a],b=L.NAV.nodes[e.b];
    const r=L.ROADS.find(r=>r.axis===e.crossesAxis&&(r.a===e.intersection||r.b===e.intersection)
      && Math.abs(a[r.axis]-(r.a===e.intersection?r.start+crossing(r,true):r.end-crossing(r,false)))<.01);
    assert.ok(r,e.intersection);
    for(const p of beacons){
      const x=Math.max(Math.min(a.x,b.x),Math.min(Math.max(a.x,b.x),p.x));
      const z=Math.max(Math.min(a.z,b.z),Math.min(Math.max(a.z,b.z),p.z));
      assert.ok(Math.hypot(x-p.x,z-p.z)>.75,e.intersection);
    }
  }
});
