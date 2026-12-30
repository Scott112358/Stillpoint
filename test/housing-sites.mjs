import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/world/index.js';
import { collectBuildings } from '../src/pixel/statics.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { buildingSpec } from '../src/pixel/artlink.js';
import { paintBuilding } from '../src/pixel/art/buildings.js';
import { paintDwelling } from '../src/pixel/art/dwellings.js';
import { paintSpill } from '../src/pixel/art/props-door.js';
import { loftFocus } from '../src/pixel/art/lofts.js';
import { makeLocalLights } from '../src/pixel/fx/local-lights.js';
import { makeCutaway } from '../src/pixel/cutaway.js';
import { updateSites } from '../src/pixel/housing-sites.js';

// The rasterisers only need a destination for their finished pixel buffers.
globalThis.OffscreenCanvas=class {
  getContext(){return {
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{assert.ok(image.data.some(v=>v));this.pixels=new Uint32Array(image.data.buffer);}
  };}
};
// A lit canopy must keep its fabric visible. Light can fall on the path beyond.
for(const cover of [0,14]){
  const spill=paintSpill({facing:'n',w:26,cover});
  for(const {pixels} of [spill.canvas,spill.glow]){
    const below=pixels.subarray((spill.h-14)*spill.w);
    assert.equal(below.some(Boolean),!cover);
  }
}
const S={
  asset(key,paint){ return {key,...paint()}; },
  add(asset,o){return {asset,o,set(p){Object.assign(this.o,p);},remove(){this.removed=true;}};}
};
const cut={drop(r){r.int=null;}};
const ctx={layout,bus:new EventEmitter(),debug:{},time:{worldSeconds:0},npcs:{list:[]},
  interact:{register(){}},qp:(k,d)=>d,rng:makeRng(42),quality:'low'};
ctx.world=await init(ctx);
const recs=collectBuildings(ctx).map(b=>({b,x:(b.minX+b.maxX)/2,z:b.maxZ,alpha:1,chunk:{key:'test'},h:{set({alpha}){this.alpha=alpha;}}}));
const rooms=makeRooms(ctx,recs);
ctx.rooms=rooms;
function checkRoof(r,stage) {
  const {asset,o}=r.siteArt, b=r.b, focus=loftFocus(b);
  assert.equal(o.z,b.maxZ,'loft must sort with its host');
  assert.equal(o.x,focus.x);
  const top=o.z-asset.ay/16, left=o.x-asset.ax/16;
  const art=paintBuilding(buildingSpec(ctx,b));
  assert.ok(left>=b.minX && left+asset.w/16<=b.maxX);
  assert.ok(top>=b.minZ && top+asset.h/16<=b.maxZ-(art.ay-art.facadeY)/16, b.placeId);
  assert.ok(Math.abs(top+asset.h/32-focus.z)<.04);
  assert.ok(focus.pinZ<focus.z && focus.pinZ>b.minZ);
  assert.equal(!!asset.glow,stage===4);
  if(stage!==4)return;
  const [day,night]=asset.frames;
  assert.equal(night.x,day.w);
  const pixels=asset.glow.pixels;
  for(let row=0;row<day.h;row++){
    const offset=row*2*day.w;
    assert.ok(!pixels.subarray(offset,offset+day.w).some(Boolean),'no emitted light on the daytime glass');
  }
}
const sync=()=>{rooms.update();updateSites(rooms.sites,S,cut);};
sync();
assert.equal(rooms.sites.length,7);
const original=rooms.addresses.size;
const before=[...layout.RESIDENCES,...layout.FLATS];
for(const {site} of rooms.sites){
  const p=layout.place(site.home), {x,z}=p.entrance;
  assert.ok(!before.includes(p));
  assert.equal(rooms.addresses.has(site.home),false);
  assert.ok(ctx.world.blocked(p.x,p.z) || p.flat);
  if(!p.flat)assert.ok(!ctx.world.W.gardens.some(g=>g.kind==='canopy'&&Math.abs(g.x-x)<17&&g.z>=z&&g.z<z+41));
  const path=layout.findPath(-45,0,x,z);
  assert.ok(path.length>2);
  const from=path.at(-3);
  for(let i=0;i<=40;i++){
    assert.ok(!ctx.world.blocked(x+(from.x-x)*i/40,z+(from.z-z)*i/40,.4),site.home);
  }
}
const stages=new Map();
ctx.town={council:{stage:id=>stages.get(id)}};
for(const {site,r} of rooms.sites){
  for(let stage=1;stage<=3;stage++){
    const old=r.siteArt;
    stages.set(site.id,stage);
    sync();
    if(old)assert.ok(old.removed);
    assert.ok(r.siteArt.asset.key.endsWith(':'+stage));
    assert.ok(!rooms.addresses.has(site.home));
    if(!site.over)assert.equal(r.h.alpha,0);
    else checkRoof(r,stage);
  }
  stages.set(site.id,4);
  sync();
  const a=rooms.addresses.get(site.home);
  assert.equal(a.floor,site.over?2:0);
  assert.equal(a.spots.filter(p=>p.kind==='bed').length,site.beds);
  for(const kind of ['door','cook','wash','desk'])assert.ok(a.spots.some(p=>p.kind===kind));
  const spec=buildingSpec(ctx,r.b);
  if(!site.over){
    assert.equal(r.h.alpha,1);
    const art=paintBuilding(spec);
    assert.equal(art.doors.length,1);
    assert.equal(art.doors[0].x,art.ax);
  } else {
    checkRoof(r,4);
    const px={statics:{recs:[r]},entrances:{list:[]},sprites:S};
    const lights=makeLocalLights(ctx,px,{add(){}},{},{},[]);
    const view={W:800,H:600,zoom:1,cam:loftFocus(r.b)};
    const tenant={inside:true,at:site.home,goalBlock:{kind:'rest'}};
    ctx.npcs.list.push(tenant);
    lights.update(view,1);
    assert.ok(r.siteArt.o.glow>0);
    assert.equal(r.siteArt.o.frame,1);
    lights.update(view,0);
    assert.equal(r.siteArt.o.frame,0,'daylight returns even after a time skip');
    lights.update(view,1);
    assert.equal(r.siteArt.o.frame,1);
    tenant.goalBlock.kind='sleep';
    lights.update(view,1);
    assert.equal(r.siteArt.o.glow,0);
    assert.equal(r.siteArt.o.frame,0);
    ctx.npcs.list.pop();
    ctx.lives={service:()=>({open:true})};
    lights.update(view,1);
    assert.equal(r.siteArt.o.glow,0,'public opening hours cannot light an empty loft');
    delete ctx.lives;
    const interior=()=>({...paintDwelling(spec,[a.unit]),x0:r.b.minX,z0:r.b.minZ,d:r.b.d});
    const camera=makeCutaway(ctx,S,{interior});
    camera.xray=true;
    rooms.upper=true;
    camera.update(.1,[r],view);
    assert.equal(r.int.floor,2);
    assert.equal(r.siteArt.o.alpha,0);
    camera.xray=false;
    camera.update(1,[r],view);
    assert.equal(r.siteArt.o.alpha,1);
  }
  assert.ok(paintDwelling(spec,[a.unit]).furniture.length>10);
}
assert.equal(rooms.addresses.size,original+7);
ctx.bus.emit('generations:roster');
for(const {site} of rooms.sites)assert.equal(rooms.addresses.get(site.home).unit.beds,site.beds);
ctx.town={};
ctx.bus.emit('game:loaded');
sync();
assert.equal(rooms.addresses.size,original);
for(const {site,r} of rooms.sites){
  if(site.over)assert.ok(!r.b.flats && !r.siteArt);
  else assert.ok(!r.b.units && r.b.noCut && r.h.alpha===0 && r.siteArt);
}
console.log('Housing sites: seven clear approaches, construction, skylights, occupancy, cutaways, rooms, beds and legacy restore passed.');
