import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parcels} from '../src/core/woodland.js';
import {buildings,fields,workplace} from '../src/core/development-plan.js';
import {makeDevelopmentWorld} from '../src/world/developments.js';
import {makeDevelopments,plotRecord} from '../src/pixel/developments.js';
import {makeRooms} from '../src/pixel/rooms.js';
import {makeCutaway} from '../src/pixel/cutaway.js';
import {paintBuilding} from '../src/pixel/art/buildings.js';
import {paintInterior} from '../src/pixel/art/interiors.js';
import {paintDwelling} from '../src/pixel/art/dwellings.js';

const p=parcels.find(a=>!a.protected);
function setup(){
  const state={use:'woodland',stage:'wild',work:0,shifts:5}, worker={name:'Jo',life:{}};
  const ctx={layout:{},world:{},npcs:{list:[]},time:{worldSeconds:12},
    town:{land:{get:id=>id===p.id?state:null,occupants:()=>[worker]},rural:{phase:()=>3}}};
  const W={interiors:{}},doors=[];
  const world=makeDevelopmentWorld(ctx,W,doors);
  return {ctx,W,doors,world,state,worker};
}

test('buildings and fields leave the approach and the old paths open',()=>{
  const {W,doors,world,state}=setup();
  for(const use of [...Object.keys(buildings),...Object.keys(fields)]){
    state.use=use;
    state.stage='building';world.update();
    assert.equal(world.blocked(p.x-5,p.z+6),false);
    assert.equal(doors.length,0);
    state.stage='open';world.update();
    assert.equal(doors.length,buildings[use]?1:0);
    // The world uses strict overlap, so sample the wall and the edge with a player radius.
    assert.equal(world.blocked(p.x-5,p.z+5.88),true);
    assert.equal(world.blocked(p.x-5,p.z+6,.35),true);
    assert.equal(world.blocked(p.x-5,p.z+6.45,.35),false);
    for(let z=7;z>=3.5;z-=.125)assert.equal(world.blocked(p.x,p.z+z,.4),false,use+' '+z);
    for(let x=-10;x<=10;x++)assert.equal(world.blocked(p.x+x,p.z+7,.4),false);
    const pos=world.collide({x:p.x-4,z:p.z+6.3},.4);
    assert.ok(pos.z>p.z+6.4);
    if(buildings[use]&&use!=='house')for(const s of workplace(use).spots)
      assert.equal(world.blocked(p.x+s.x,p.z+s.z,.35),false,use+' '+JSON.stringify(s));
  }
  state.stage='wild';world.update();
  assert.equal(world.blocked(p.x-5,p.z+6),false);
  assert.deepEqual(W.interiors,{});
  assert.deepEqual(doors,[]);
});

// The pixel painters only need a byte buffer and the final canvas upload.
class Surface {
  getContext(){
    return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:im=>{this.rgba=im.data;}};
  }
}
test('real cutaways and furnished workplaces unload cleanly between uses',t=>{
  const prior=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=Surface;
  t.after(()=>{if(prior)globalThis.OffscreenCanvas=prior;else delete globalThis.OffscreenCanvas;});
  const {ctx,state,worker}=setup();
  const active=new Set(),assets=new Map();
  const S={atlas:{chunkHeights:new Map()},draw(){},evict(owner){
    for(const [key,a] of assets)if(a.owner===owner)assets.delete(key);
  },asset(key,paint,owner){
    if(!assets.has(key)){
      const a=paint();
      assert.ok(a.canvas.rgba.some(x=>x),key);
      assets.set(key,{...a,owner});
    }
    return assets.get(key);
  },add(){const handle={set(){},remove(){active.delete(handle);}};active.add(handle);return handle;}};
  const skin={building:b=>{
    const art=paintBuilding(b.spec);
    assert.ok(art.doors.some(d=>Math.abs(d.x-art.ax)<4),b.id+' door must align with the path');
    return art;
  },interior:b=>{
    const i=b.units?paintDwelling(b.spec,b.units):paintInterior(b.spec);
    assert.ok(i.furniture.length>=4,b.id);
    return {...i,x0:b.minX,z0:b.minZ};
  }};
  const statics={recs:[],cut:makeCutaway(ctx,S,skin)};
  statics.cut.xray=true;
  ctx.rooms=makeRooms(ctx,[]);
  const draw=makeDevelopments(ctx,S,statics,skin);
  const view={cam:{x:p.x,z:p.z},W:640,H:400,zoom:1};
  const tick=()=>{draw.update(1,view);ctx.rooms.update();statics.cut.update(1,statics.recs,view);};
  for(const use of Object.keys(buildings)){
    state.use=use;state.stage='building';
    for(const work of [0,2,4]){state.work=work;tick();assert.ok(ctx.rooms.visible(worker)?.r.outdoor);}
    assert.equal(statics.recs.length,0);
    state.stage='open';tick();
    assert.equal(statics.recs.length,1);
    assert.equal(statics.recs[0].b.id,plotRecord(p,use).b.id);
    assert.ok(statics.recs[0].int?.hs.length>4);
    if(use==='house')assert.equal(ctx.rooms.addresses.get(p.id).spots.filter(s=>s.kind==='bed').length,4);
    else assert.ok(ctx.rooms.visible(worker),use);
    view.cam.x+=1000;tick();
    assert.equal(active.size,0);
    view.cam.x-=1000;tick();
    assert.ok(active.size>4);
  }
  for(const use of Object.keys(fields)){
    state.use=use;tick();assert.ok(active.size>4);assert.ok(ctx.rooms.visible(worker)?.r.outdoor);
    assert.equal(statics.recs.length,0);
  }
  state.stage='wild';tick();
  assert.equal(active.size,0);
  assert.equal(ctx.rooms.addresses.size,0);
  assert.equal(ctx.rooms.visible(worker),null);
});
