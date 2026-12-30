import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as layout from '../src/core/layout.js';
import { bus } from '../src/core/events.js';
import { makeRng } from '../src/core/rng.js';
import { InteractRegistry } from '../src/core/interact.js';
import { init } from '../src/world/index.js';
import { makeLocalLights } from '../src/pixel/fx/local-lights.js';
import { makeEntrances } from '../src/pixel/entrances.js';
import { makeStreetProps } from '../src/pixel/streetprops.js';
import { seaFront } from '../src/pixel/art/landmarks-town.js';
import { Img } from '../src/pixel/art/tiles-img.js';
import { paintBusShelter,paintLamp } from '../src/pixel/art/props-street.js';

const ctx={layout,bus,rng:makeRng(1987),quality:'low',time:{hour:12},debug:{},
  interact:new InteractRegistry(),npcs:{list:[]},qp:(_,fallback)=>fallback};
const world=ctx.world=await init(ctx);

test('The painted rail stops at the promenade boundary and only breaks for the real pier mouth',()=>{
  const parts=seaFront(world);
  const wall=parts.filter(p=>p.id==='seawall'),rail=parts.filter(p=>p.id==='prom_rail');
  assert.equal(wall.reduce((n,p)=>n+p.len,0),440-(world.pier.x1-world.pier.x0));
  for (const p of wall)assert.ok(p.wx+p.len<=world.pier.x0||p.wx>=world.pier.x1);
  assert.equal(rail.reduce((n,p)=>n+p.len,0),427);
  for(const p of parts){
    assert.ok(p.len>0&&p.len<=60&&p.wx>=-220&&p.wx+p.len<=220);
    if(p.id==='prom_rail')assert.ok(p.wx+p.len<=-51.5||p.wx>=-38.5);
  }
  for(let i=-220;i<220;i++){
    const x=i+.25;
    const drawn=rail.some(p=>x>=p.wx&&x<p.wx+p.len);
    assert.equal(drawn,world.blocked(x,171.65,.03),'rail at '+x);
  }
  for(let z=170;z<178;z+=.25)assert.equal(world.blocked(-45,z,.36),false,'pier at '+z);
});

test('All physical lamp poles line up with colliders and retain the correct lamp heads',()=>{
  const {W}=world, lamps=W.lamps.filter(l=>l.r>=6);
  assert.ok(lamps.length>100);
  for(const l of lamps)assert.ok(W.colliders.some(c=>Math.abs((c.maxX+c.minX)/2-(l.baseX??l.x))<.001&&
    Math.abs((c.maxZ+c.minZ)/2-(l.baseZ??l.z))<.001&&Math.abs(c.maxX-c.minX-.4)<.001));
  for(const l of W.lampAt)assert.ok(lamps.some(o=>o.x===l.x&&o.z===l.z&&o.style===(l.style||'heritage')));
  assert.ok(lamps.some(l=>l.style==='prom'&&l.y===world.pier.deckY));
});

test('Shelters share their centre and rotation with all physical waiting places',()=>{
  const {W}=world;
  const seats=W.benchSeats.filter(s=>s.busStop);
  assert.equal(seats.length,layout.BUS_STOPS.length+1);
  for(const {x,z,rotY,shelter} of seats){
    assert.equal(rotY,shelter.rot);
    assert.ok(Math.abs(x+.5*Math.sin(rotY)-shelter.x)<1e-6);
    assert.ok(Math.abs(z+.5*Math.cos(rotY)-shelter.z)<1e-6);
  }
});

test('Real shelter props stay centred and open in both orientations without duplicating seats',()=>{
  const sites=world.W.benchSeats.filter(b=>b.busStop);
  const shown=[];
  const S={asset:(key,paint)=>({key}),add:(a,o)=>{
    const rec={...o,set(q){Object.assign(this,q);}};
    if(a.key.startsWith('bus_shelter:'))shown.push(rec);
    return rec;
  }};
  const testCtx={...ctx,player:{position:{x:0,z:0}}};
  const street=makeStreetProps(testCtx,S,{});
  for(const b of sites){
    testCtx.player.position=b;
    street.update(.03,{W:640,H:480,zoom:2,cam:b});
    const s=shown.find(s=>s.x===b.shelter.x&&s.z===b.shelter.z);
    assert.ok(s);
    assert.equal(s.frame,1);
    assert.ok(s.z+s.bias<b.z);
    testCtx.player.position={x:b.x+5,z:b.z};
    street.update(.03,{W:640,H:480,zoom:2,cam:b});
    assert.equal(s.frame,0);
  }
  assert.equal(shown.length,sites.length);
});

test('The two lamp globes and long north arm fit onscreen, and shelters have a roof-off view',()=>{
  const old=Img.prototype.toCanvas;
  Img.prototype.toCanvas=function(){return this};
  try{
    const l=paintLamp('prom'),glow=l.glow;
    for(const sign of [-1,1]){
      assert.ok(glow.get(l.ax+sign*18,l.head.y));
      assert.equal(glow.get(l.ax+sign*20,l.head.y),0);
    }
    for(const face of ['s','n']){
      const m=paintLamp('modern',face);
      assert.ok(m.glow.get(m.head.x,m.head.y));
    }
    for(const face of ['s','n','e','w']){
      const shelter=paintBusShelter(face);
      assert.equal(shelter.frames.length,2);
      assert.ok(shelter.canvas.get(shelter.ax,8));
      assert.equal(shelter.canvas.get(shelter.ax+shelter.w,8),0);
    }
  } finally {Img.prototype.toCanvas=old;}
});

test('The hospital has a single steady approach. Separate shop hints stay under people and off roads',()=>{
  const make=(id,x)=>({id,type:id==='hospital'?'hospital':'shop',door:{x,z:0}});
  const enterables=[make('hospital',0),make('other',8)];
  const statics={recs:enterables.map(({id,door:{x}})=>({
    x,z:0,b:{minX:x-3,maxX:x+3,minZ:-8,maxZ:0,placeId:id},meta:{ax:48,doors:[{x:48,w:20,h:30}]}
  }))};
  const view={W:640,H:480,zoom:2,cam:{x:0,z:0}};
  const calls=[],placed=[];
  const S={asset:key=>key,add:(asset,o)=>{placed.push({asset,...o});return {set(q){Object.assign(o,q);},o};},
    draw:(a,f,x,y,z,o)=>calls.push({a,x,y,z,...o})};
  const sim={world:{enterables,W:{}},npcs:{list:[]},rooms:{addresses:new Map(),residents:new Map()},econ:{isOpen:()=>true},player:{position:{x:0,z:2}}};
  const entrances=makeEntrances(sim,S,{useArt:true},statics);
  sim.pixel={ground:{matName:()=> 'road'}};
  entrances.update(.3,view);
  assert.equal(placed.filter(o=>o.asset==='hospital:approach'&&o.ground).length,1);
  assert.equal(placed.filter(o=>o.asset.startsWith('a_board:')).length,0);
  assert.equal(calls.length,0);
  sim.player.position.x=8;
  entrances.update(.3,view);
  assert.ok(calls.some(o=>o.a.startsWith('hint:arrow:')&&o.bias<0));
  const light=makeLocalLights(sim,{entrances,statics:{recs:[]},sprites:S},new THREE.Scene(),{},{},[]);
  assert.ok(light.update(view,1));
  const [hospital,shop]=entrances.list;
  assert.equal(hospital.spillA,0);
  assert.ok(shop.spillA>0);
  assert.equal(light.stats.entrances,3);
  assert.equal(light.update(view,0),false);
  assert.equal(shop.spillA,0);
});
