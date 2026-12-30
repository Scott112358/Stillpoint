import test from 'node:test';
import assert from 'node:assert/strict';
import {bus} from '../src/core/events.js';
import * as L from '../src/core/layout.js';
import {makeRng} from '../src/core/rng.js';
import {init} from '../src/world/index.js';
import {InteractRegistry} from '../src/core/interact.js';
import {walkingDirections,walkingLine} from '../src/ui/map-paths.js';
import {buildGraph} from '../src/life/graph.js';
import {busLanding} from '../src/life/bus-journey.js';
import {upgradeJourneys} from '../src/life/lane-upgrade.js';
import {splitBench} from '../src/core/bench.js';

const ctx={layout:L,bus,rng:makeRng(42),quality:'low',time:{hour:12},debug:{},
 interact:new InteractRegistry(),npcs:{list:[]},qp:(_,x)=>x};
const W=ctx.world=await init(ctx);
const destination=id=>({id,...(L.place(id)||L.EXTRA_PLACES.find(p=>p.id===id)).entrance});

test('paths view from Kettle & Crumb ends at Driftwood’s actual door and uses a crossing on the library route',()=>{
  ctx.player={position:{x:-61,z:126.5}};
  for(const id of ['boutique','library']){
    const to=destination(id);
    const pts=walkingDirections(ctx,to);
    assert.ok(pts.length>2);
    const q=pts.at(-1);
    assert.equal(q.x,to.x);assert.equal(q.z,to.z);
    if(id==='library')assert.ok(pts.some(q=>q.edge?.crossing));
  }
  const to=destination('boutique');
  for(const p of [{...to,id:'person'}, {...to,id:null}, {...to,x:to.x-4}])
    assert.deepEqual(walkingDirections(ctx,p),[]);
  const blocked={...ctx,world:{...W,blocked:()=>true}};
  assert.deepEqual(walkingDirections(blocked,to),[]);
  const inside={...ctx,world:{...W,playerIndoors:'cafe'}};
  assert.deepEqual(walkingDirections(inside,to),[]);
  let calls=0;
  const draw=walkingLine({...ctx,layout:{...L,findPath(...args){calls++;return L.findPath(...args);}}});
  const g={save(){},beginPath(){},lineTo(){},stroke(){},setLineDash(){},restore(){}};
  for(let i=0;i<10;i++)draw(g,to,x=>x+i,z=>z+i);
  for(const [W,H] of [[281,154],[348,282],[530,250]]){
    const view={};draw.fit(view,to,W,H);
    for(const q of walkingDirections(ctx,to)) {
      const x=W/2+(q.x-view.cx)*view.s,y=H/2+(q.z-view.cz)*view.s;
      assert.ok(x>=62&&x<=W-62&&y>=27&&y<=H-49);
    }
  }
  assert.equal(calls,1);
});

test('bus and coach waiting spaces, pavement arrivals and public queue are clear of the shelters',()=>{
  for(const st of [...L.BUS_STOPS,L.COACH]){
    const b=W.benches.find(b=>b.busStop===st.id);
    assert.ok(b?.shelter,st.id);
    const a=st.road[1],h=a==='x';
    for(let i=0;i<5;i++){
      const x=st.x+(h?1.2+i*.8:0),z=st.z+(!h?1.2+i*.8:0);
      assert.ok(!W.blocked(x,z,.34)&&!L.isOnRoad(x,z),st.id+' queue '+i);
    }
    assert.ok(busLanding(ctx,st),st.id+' has a clear alighting point');
  }
});

test('all directed lanes and turns have room through the built world, including St Agnes',()=>{
  const G=buildGraph(L);
  for(const l of [...G.lanes,...G.turns])for(let s=0;s<=l.len;s+=.4){
    const {x,z,hx,hz}=l.sample(s,{});
    for(const w of [-.97,0,.97])assert.ok(!W.blocked(x+w*hz,z-w*hx,.25),l.id+' at '+s);
  }
  for(const p of W.lamps)assert.ok(!L.isOnRoad(p.baseX??p.x,p.baseZ??p.z));
});

test('an old High Street passenger keeps the same end of the shelter, away from the newsagent door',()=>{
  const bench=W.benches.find(b=>b.busStop==='stop_highst');
  const seat={x:-39+.62,z:126.8,kind:'busstop',place:null};
  const d={player:{x:-39,z:127.5,seat},npcs:[]};
  upgradeJourneys({...ctx,life:{traffic:{G:buildGraph(L)}}},d);
  assert.equal(seat.x,bench.x+.62);
  assert.ok(splitBench(bench).some(b=>Math.hypot(b.x-seat.x,b.z-seat.z)<.01));
  assert.ok(!W.blocked(-39.96,125.2,.34));
});
