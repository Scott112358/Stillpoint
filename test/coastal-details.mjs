import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { bus } from '../src/core/events.js';
import { makeRng } from '../src/core/rng.js';
import { InteractRegistry } from '../src/core/interact.js';
import { init } from '../src/world/index.js';
import { splitBench } from '../src/core/bench.js';
import { facing8 } from '../src/core/gait.js';
import { Pix } from '../src/pixel/art/buildings-kit.js';
import { lighthouse } from '../src/pixel/art/lighthouse.js';
import { roomLights } from '../src/pixel/fx/fixtures.js';
import { paintActProp,wick,flameLight } from '../src/pixel/art/props-acts.js';

test('the eight Clock Square seats are tangent, face the water and have a clear approach',async()=>{
  const ctx={layout,bus,rng:makeRng(1987),quality:'low',time:{hour:12},debug:{},
    interact:new InteractRegistry(),npcs:{list:[]},qp:(_,fallback)=>fallback};
  const world=ctx.world=await init(ctx);
  const benches=world.W.benchSeats.filter(s=>s.radial);
  assert.equal(benches.length,4);
  const fountain=world.W.water.find(w=>w.kind==='disc'&&w.r===3.9);
  const directions=new Set();
  for(const b of benches){
    const seats=splitBench(b);
    assert.equal(seats.length,2);
    for(const s of seats){
      const u=Math.sin(s.rotY),v=Math.cos(s.rotY);
      assert.ok(Math.abs((fountain.x-b.x)*v-(fountain.z-b.z)*u)<1e-6);
      assert.ok((fountain.x-b.x)*u+(fountain.z-b.z)*v>10);
      assert.ok(Math.abs((s.x-b.x)*u+(s.z-b.z)*v)<1e-6);
      assert.ok(world.blocked(s.x,s.z,.03));
      assert.ok(!world.blocked(s.x+u*.9,s.z+v*.9,.28));
      directions.add(facing8(s.rotY));
    }
  }
  assert.deepEqual([...directions].sort(),['downLeft','downRight','upLeft','upRight']);
});

test('each flame frame meets its own wick and a solid wax body at the shared ground anchor',()=>{
  const saved=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class {
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:im=>{this.d=new Uint32Array(im.data.buffer);}};}
  };
  try {
    const rack=paintActProp('candles');
    for(let i=0;i<12;i++){
      const {x,y}=wick(i),fire=paintActProp('flame',{votive:i});
      assert.equal(rack.ax-fire.ax+2,x);assert.equal(rack.ay-fire.ay+5,y);
      assert.deepEqual(flameLight(i),{x:(2.5-fire.ax)/16,z:(3.5-fire.ay)/16});
      assert.equal(fire.frames.length,6);
      for(let j=0;j<5;j++)assert.ok(rack.canvas.d[(y+j)*rack.w+x]);
      for(const f of fire.frames)assert.ok(fire.canvas.d[f.x+2+fire.w*5]);
    }
  }finally{
    if(saved===undefined)delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas=saved;
  }
});

test('the lantern has a hot lens and a continuous path down the tower to the steps',()=>{
  const B={P:new Pix(76,192),G:new Pix(76,192),x0:12,Wpx:51,yG:178,out:{}};
  lighthouse(B);
  const {x,y}=B.out.beacon;
  assert.ok(B.G.get(x,y));
  for(let j=y;j<=B.yG;j++)assert.ok(B.P.get(x,j),'gap at row '+j);
});

test('daytime lighting respects churchyard bounds and only burning wicks add a local pool',()=>{
  let burning=0;
  const ctx={world:{interiors:{church:{footprint:[{minX:3,minZ:4,maxX:9,maxZ:14}]}}},
    activities:{groups:{pubchurch:{votives:{x:4,z:7,lit:()=>burning}}}}};
  const room={b:{minX:0,minZ:0,maxX:20,maxZ:20},int:{a:1,lightPlan:{},hs:[]}};
  const draw=()=>{const pools=[];roomLights(ctx,{},room,'church',()=>1,(...a)=>pools.push(a),0,1,()=>true);return pools;};
  const base=draw();assert.ok(base.length);
  burning=2;
  const lit=draw();assert.equal(lit.length,base.length+1);
  for(const p of lit){assert.deepEqual(p[6],[3,4,9,14]);assert.ok(p[5]>0);}
  ctx.time={worldSeconds:12};ctx.activities.state={candles:[20,12,18]};
  const flames=draw().slice(lit.length);
  assert.equal(flames.length,2);
  assert.equal(flames[1][1]-flames[0][1],10/16);
  assert.ok(flames[0][3]<.5);
  burning=0;
  assert.deepEqual(draw(),base);
});
