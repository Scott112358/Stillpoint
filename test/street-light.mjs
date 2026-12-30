import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SpriteSystem } from '../src/pixel/sprites.js';
import { surface } from '../src/pixel/fx/surfaces.js';
import { makeWorldPass } from '../src/pixel/fx/world.js';
import { makeReflection, mirrorSize } from '../src/pixel/fx/reflection.js';
import { makeCanopy } from '../src/pixel/fx/canopy.js';
import { makeFootfalls, vapour } from '../src/pixel/fx/footfalls.js';
import { makeWakes } from '../src/pixel/fx/wakes.js';
import { makeWindows, unobstructed } from '../src/pixel/fx/windows.js';
import { M } from '../src/pixel/groundmap.js';
import { atCurtain } from '../src/pixel/village-life.js';
import { makeWeather } from '../src/world/weather.js';
import { makeRng } from '../src/core/rng.js';
import { Terrarium } from '../src/core/terrarium.js';
import { paintBuilding, clearBuildingCache } from '../src/pixel/art/buildings.js';

const stub=()=>{
  const calls=[];
  const renderer={setRenderTarget(){},setClearColor(){},clear(){},render(scene){calls.push(scene.children.filter(m=>m.visible));}};
  const uniforms={uCamPx:{value:new THREE.Vector2(0,0)},uRes:{value:new THREE.Vector2(400,240)},
    uPPM:{value:16},uVScale:{value:.75},uSimTime:{value:0},uWeather:{value:new THREE.Vector4()},
    uWet:{value:1},uSunDir:{value:new THREE.Vector3(.65,.5,.55)}};
  const view={W:800,H:480,RW:400,RH:240,zoom:2,U:uniforms,cam:{x:12,z:7},rt:{textures:[{},{},{}]}};
  const px={PPM:16,VSCALE:.75,uniforms,view,sprites:new SpriteSystem(view),statics:{recs:[],trees:[]}};
  return {ctx:{renderer,world:{},npcs:{list:[]},rooms:{position:()=>null}},px,calls};
};
const tile={w:8,h:12,ax:4,ay:12,canvas:{__cv:true,w:8,h:12,d:new Uint8ClampedArray(8*12*4).fill(255).buffer}};

test('art metadata survives batching, mirroring restores the original visible materials',()=>{
  const {ctx,px,calls}=stub();
  const S=px.sprites;
  const house=S.asset('bld:house',{...tile,facadeY:4});
  const h=S.add(house,{x:1,z:2});
  S.draw(S.asset('veh:ferry',tile),0,1,0,1,{surface:surface.boat});
  S.add(S.asset('bld:lm0_pier_deck',tile),{x:2,z:3,ground:true});
  S.sync();
  assert.equal(h.slots[0].b.geo.attributes.iSurface.getX(0),surface.masonry);
  assert.equal(h.slots[0].b.geo.attributes.iSurface.getY(0),8);
  assert.equal(S.dyn[0].geo.attributes.iSurface.getX(0),surface.boat);
  const m=makeReflection(ctx,px,{});
  m.render(0,true,false);m.render(2,false,false);assert.equal(calls.length,0);
  m.render(1,true,false);assert.deepEqual(calls.map(c=>c.length),[1,2]);
  m.render(2,false,true);assert.equal(calls.length,3);
  for(const list of [S.gnd,S.stat,S.dyn])assert.equal(list[0].mesh.material,list[0].mat);
  assert.deepEqual(mirrorSize(1,400,240),[200,120]);
  assert.deepEqual(mirrorSize(3,3840,2160),[1536,864]);
  m.render(0,false,false);assert.equal(m.rt.width,1);
});

test('canopy drops absent and shaded trees, works in rain, and skips the dry night',()=>{
  const {ctx,px,calls}=stub(),dir=new THREE.Vector2(.9,.42);
  const c=makeCanopy(ctx,px),art=px.sprites.asset('tree:pine',tile);
  px.statics.trees.push({x:10,z:8,h:{alive:true,asset:art,o:{}},shade:true});
  c.tree(12,7,art);c.tree(200,200,art);
  c.update(2,dir,2,1,0);c.render();assert.equal(c.count,1);assert.equal(c.rt.width,200);
  c.update(2,dir,2,1,0);c.render();assert.equal(c.count,0);
  px.statics.trees[0].shade=false;
  c.update(2,dir,2,0,0);c.render();assert.equal(c.count,0);
  c.update(2,dir,2,0,1);c.render();assert.equal(c.count,1);
  c.update(0,dir,2,1,1);c.render();assert.equal(calls.length,2);
  assert.equal(c.rt.width,1);
});

test('sunlight stops at a partition except where the plan contains a real opening',()=>{
  const wall={r:[0,2,6,2.2],gaps:[[2,2,3,2.2]]};
  assert.equal(unobstructed(1,0,0,4,[wall]),.5);
  assert.equal(unobstructed(2.5,0,0,4,[wall]),1);
  assert.equal(unobstructed(2.5,0,2,4,[wall]),.5);
  const {px}=stub(),scene=new THREE.Scene();
  const r={b:{minX:4,minZ:1,maxX:15,maxZ:9,side:'S',placeId:'pub'},x:9.5,z:9,
    h:{},alpha:0,mode:'open',int:{a:1,floor:0,lightPlan:{windows:[],parts:[wall]}},
    meta:{ax:88,ay:126,glazing:[{x:48,w:18,y:100,h:16}]}};
  px.statics.recs.push(r);
  const panes=makeWindows(px,scene,{},{});
  assert.ok(panes.update(px.view,1));
  assert.equal(panes.count,1);assert.ok(scene.children[0].geometry.attributes.iCast.getY(0)<0);
  assert.equal(panes.update(px.view,0),false);
  r.mode='full';r.alpha=1;
  assert.equal(panes.update(px.view,0,()=>0),false);
  assert.ok(panes.update(px.view,0,id=>Number(id==='pub')));
  assert.ok(scene.children[0].geometry.attributes.iCast.getY(0)>0);
});

test('the painted café windows align with both daylight and evening spill',()=>{
  const canvas=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class {
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};}
  };
  try{
    const {px}=stub(),scene=new THREE.Scene();
    const spec={id:'cafe',type:'cafe',facing:'s',name:'Café',w:12,d:9,h:7,x:12,z:5};
    const meta=paintBuilding(spec),windows=meta.glazing.filter(p=>p.display);
    assert.equal(windows.length,2);
    const b={minX:6,maxX:18,minZ:.5,maxZ:9.5,side:'S',placeId:spec.id};
    const r={meta,b,x:spec.x,z:b.maxZ,h:{},alpha:0,mode:'open',int:{a:1,floor:0}};
    px.statics.recs.push(r);
    const beams=makeWindows(px,scene,{},{});
    for(const daytime of [true,false]){
      if(!daytime){r.mode='full';r.alpha=1;}
      assert.ok(beams.update(px.view,daytime?1:0,id=>Number(id==='cafe')));
      const {iPane,iCast}=scene.children[0].geometry.attributes;
      assert.equal(beams.count,2);
      for(const [i,p] of windows.entries()){
        assert.equal(iPane.getX(i),spec.x+(p.x+p.w*.5-meta.ax)/16);
        assert.equal(iPane.getZ(i),p.w/32);
        assert.equal(iCast.getY(i)<0,daytime);
      }
    }
  }finally{
    clearBuildingCache();
    if(canvas===undefined)delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas=canvas;
  }
});

test('surface tracks depend on travel, skip teleports and interiors, and expire in sim time',()=>{
  const {ctx,px}=stub();
  const p={x:10,y:0,z:5};
  ctx.player={position:p};
  px.ground={matAt:()=>M.road};
  px.sprites={asset:id=>id,draw:()=>{}};
  const fx=makeFootfalls(ctx,px);
  const step=(x,t)=>{p.x=x;px.uniforms.uSimTime.value=t;fx.update(2);return {...fx.stats};};
  assert.equal(step(10,0).marks,0);
  assert.equal(step(10.6,.14).marks,1);
  assert.equal(step(10.6,.14).sprays,1);
  assert.equal(step(10.6,.44).sprays,0);
  assert.equal(step(18,.54).marks,1);
  ctx.world.playerIndoors='home';assert.equal(step(18.8,.64).marks,1);
  assert.equal(step(18.8,5).marks,0);
  ctx.world.playerIndoors=null;
  step(18.8,5.1);assert.equal(step(19.6,5.3).marks,1);
  px.uniforms.uWet.value=0;assert.equal(step(19.6,5.4).marks,0);
  px.uniforms.uWet.value=1;assert.equal(step(19.6,5.5).marks,0);
  ctx.life={traffic:{vehicles:[{x:7,z:7,len:4,wid:2}]}};
  step(19.6,5.6);ctx.life.traffic.vehicles[0].z=8;
  assert.equal(step(19.6,5.7).sprays,1);
  fx.update(0);assert.equal(step(19.6,5.8).sprays,0);
});

test('the wake pass ignores moored boats and off-screen vessels',()=>{
  const {ctx,px,calls}=stub();
  const vessel={x:12,z:3,len:7,wid:2.4,yaw:0,src:{amp:.6}};
  ctx.life={boats:{list:[vessel,{...vessel,x:180,src:{}}]}};
  const wakes=makeWakes(ctx,px,{});
  wakes();assert.equal(calls.length,0);
  ctx.life.boats.list.push({...vessel,src:{w:.012}});
  wakes();assert.equal(calls[0][0].geometry.instanceCount,1);
});

test('a wet approach can carry a few prints through the threshold, never a splash',()=>{
  const {ctx,px}=stub(),p={x:9,y:.15,z:5};
  ctx.player={position:p};ctx.rooms.indoorAt=v=>v.x>=10?'home':null;
  px.ground={matAt:x=>x>=10?M.floor_wood:M.road};
  px.sprites={asset:id=>id,draw:()=>{}};
  const fx=makeFootfalls(ctx,px);
  function walk(x){
    p.x=x;ctx.world.playerIndoors=ctx.rooms.indoorAt(p);
    px.uniforms.uSimTime.value+=.2;fx.update(2);
    return {...fx.stats};
  }
  walk(9);walk(9.6);
  assert.equal(walk(10.3).indoors,1);
  assert.equal(walk(11).sprays,0);
  for(let i=1;i<=7;i++)walk(11+i*.7);
  assert.equal(fx.stats.indoors,4);
  ctx.observer={active:true};
  assert.equal(walk(16.1).indoors,0);
});

test('winter and rain can show breath using actual jar temperatures without changing the simulation',()=>{
  const weatherState={rain:0};
  const ctx={time:{day:11,daylight:0},world:{weatherState}};
  ctx.glass=new Terrarium(ctx);
  assert.equal(ctx.glass.temperature,11);
  assert.ok(vapour(ctx)>0);
  ctx.time.day=1;assert.equal(vapour(ctx),0);
  weatherState.rain=1;assert.ok(vapour(ctx)>0);
  ctx.time.daylight=1;assert.equal(vapour(ctx),0);
});

test('wetness builds in rain, pauses, then dries without altering weather from the renderer',()=>{
  const {ctx,px}=stub();
  const weather=makeWeather({rng:makeRng(42),bus:{emit(){}}});
  const fx=makeFootfalls(ctx,px);
  function advance(dt){
    weather.update(dt);
    const before={...weather.st};
    px.uniforms.uSimTime.value+=dt;
    px.uniforms.uWet.value=weather.st.wet;
    px.uniforms.uWeather.value.x=weather.st.rain;
    fx.update(2);
    assert.deepEqual(weather.st,before);
    return weather.st.wet;
  }
  weather.setWeather('rain',.01);
  const initial=advance(1);
  for(let i=0;i<65;i++)advance(1);
  const wet=weather.st.wet;assert.ok(wet>.8&&initial<.05);
  weather.setWeather('clear',.01);
  assert.equal(advance(0),wet);
  assert.ok(advance(1)>.8);
  for(let i=0;i<480;i++)advance(1);
  assert.ok(weather.st.wet<.08);
});
test('a curtain shadow requires a present, awake resident and excludes private activities',()=>{
  const n={inside:true,at:'flat'},v={x:10,z:4,unit:{id:'flat'},pose:'sit',activity:'reading'};
  assert.ok(atCurtain(n,v));
  for(const changed of [{inside:false},{hidden:true},{extHidden:true},{at:'work'},{despawned:true},{life:{dead:true}}])
    assert.equal(atCurtain({...n,...changed},v),false);
  for(const changed of [{activity:'sleep'},{pose:'lie'},{private:true},{unit:null},{patient:true},{x:NaN}])
    assert.equal(atCurtain(n,{...v,...changed}),false);
});

test('live quality switches keep a single world pass and reuse the previous program',()=>{
  const passes=new Set();
  const px={addPass(o){const p={...o,remove(){passes.delete(p);}};passes.add(p);return p;}};
  const w=makeWorldPass(px,0,{}),flags={SEA:true,SUN:true};
  w.use(flags,true,0);const low=w.pass;
  for(const q of [1,2,3,0]){
    w.use(flags,true,q);
    assert.match(w.pass.fragment,new RegExp('#define FX_Q '+q));
    assert.deepEqual([...passes].filter(p=>p.enabled),[w.pass]);
  }
  assert.equal(w.pass,low);
});
