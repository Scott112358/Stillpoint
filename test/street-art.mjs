import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/world/index.js';
import { collectBuildings } from '../src/pixel/statics.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { buildingSpec } from '../src/pixel/artlink.js';
import { paintBuilding } from '../src/pixel/art/buildings.js';
import { paintStreet, sizes } from '../src/pixel/art/street-art.js';
import { StreetLife } from '../src/pixel/street-life.js';

globalThis.OffscreenCanvas=class {
  getContext(){return {
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{this.pixels=new Uint32Array(image.data.buffer);}
  };}
};
for(const kind of Object.keys(sizes)){
  for(let style=0;style<6;style++){
    const a=paintStreet({kind,style});
    assert.ok(a.canvas.pixels.filter(Boolean).length>15,kind);
    assert.equal(!!a.glow,['lights','stage','gallery','lanterns','memorial'].includes(kind),kind);
    if(a.glow)assert.ok(a.glow.pixels.every((p,i)=>!p || a.canvas.pixels[i]));
  }
}
const tag={kind:'graffiti',style:3};
const art=paintStreet({...tag,painted:true});
assert.notDeepEqual(art.canvas.pixels,paintStreet(tag).canvas.pixels);
assert.notDeepEqual(art.canvas.pixels,paintStreet({...tag,painted:true,protected:true}).canvas.pixels);

const ctx={layout,bus:new EventEmitter(),debug:{},time:{worldSeconds:0},npcs:{list:[]},
  interact:{register(){}},qp:(k,d)=>d,rng:makeRng(42),quality:'low'};
ctx.world=await init(ctx);
const recs=collectBuildings(ctx).map(b=>({b,h:{},alpha:1,mode:'full',x:b.minX+b.w/2,z:b.maxZ}));
ctx.town={council:{stage:()=>4}};
const rooms=ctx.rooms=makeRooms(ctx,recs);
const drawn=[];
ctx.pixel={statics:{recs},sprites:{asset:(key,f)=>f(),draw:(...args)=>drawn.push(args)}};
const life=new StreetLife(ctx);
const view={cam:{x:0,z:0},W:20000,H:20000,zoom:1};
for(const {r} of rooms.addresses.values())r.meta??=paintBuilding(buildingSpec(ctx,r.b));
const homes=[...rooms.addresses.keys()];
for(const p of [...layout.RESIDENCES,...layout.FLATS,...layout.HOUSING_SITES.map(s=>s.address)]){
  assert.ok(rooms.addresses.has(p.id),p.id);
}
// Reproduce the clipped hedge at 17 Saltash Street in the conservation playtest.
ctx.world.W.hedges.push({minX:-117,maxX:-101,minZ:33.2,maxZ:33.7});
const make=(home,kind)=>({id:home+kind,home,kind,style:3,condition:85});
for(const kinds of [['flowers','ivy','bunting','crack','graffiti','market'],
  ['paint','wreath','mosaic','litter','weeds','garden'],['birdbox','lights','herbs','crack','weeds','stage']]){
  const items=homes.flatMap(home=>kinds.map(k=>make(home,k)));
  life.sync(items);
  life.update(view);
  assert.equal(drawn.length,items.length);
  for(const item of items){
    const a=rooms.addresses.get(item.home),b=a.r.b;
    const {x,z}=life.point(item.id);
    assert.ok(x>=b.minX+a.unit.x0 && x<=b.minX+a.unit.x1,item.id);
    const p=life.groups.get(item.home).placed.find(q=>q.item.id===item.id);
    if(['garden','stage','market','litter','weeds'].includes(item.kind)){
      const north=layout.place(item.home).side==='N';
      const gap=north?b.minZ-p.z:p.z-b.maxZ;
      assert.ok(gap>0 && gap<3,item.id+' frontage '+gap);
      assert.ok(!ctx.world.W.coll.blocked(x,p.z,.15),item.id+' inside collider');
      assert.equal(p.y,0);
    }else assert.ok(z>=b.minZ && z<=b.maxZ+3,item.id);
    if(item.kind==='graffiti' && p.panel && item.home==='res_0_1_S3'){
      assert.ok(p.z>=34,'17 Saltash Street painting hidden behind the hedge');
    }
    if(item.kind==='graffiti' && !p.panel){
      for(const join of a.r.meta.joins || []){
        const seam=Math.round(a.r.x*16)-a.r.meta.ax+join;
        assert.ok(Math.abs(x*16-seam)>=(sizes.graffiti[0]>>1)+3,item.id+' crosses a terrace join');
      }
    }
    if(item.kind==='crack'){
      if(a.unit.loft)assert.ok(z<b.maxZ-(a.r.meta.ay-a.r.meta.facadeY)/16);
      else assert.ok(a.r.meta.glazing.some(p=>{
        const mx=Math.round(a.r.x*16)-a.r.meta.ax+p.x;
        const my=Math.round(a.r.z*16)-a.r.meta.ay+p.y;
        return x*16>=mx && x*16<mx+p.w && z*16>=my && z*16<my+p.h;
      }),item.id);
    }
  }
  drawn.length=0;
}
// The same placement is available to the simulation with or without a streamed
// building. A moved board remains an actual board at a free wall address.
for(const kind of ['mural','graffiti']){
  const frame=paintStreet({kind,painted:true,style:2},true);
  assert.equal(frame.ay,frame.h);
  const row=y=>frame.canvas.pixels.slice(y*frame.w,(y+1)*frame.w);
  const feet=row(frame.h-1);
  assert.ok(feet[5]&&feet[frame.w-5]&&!feet[frame.w>>1]);
  assert.ok(row(12).every(Boolean));
  const sites=homes.map(home=>({...make(home,kind),mount:life.mount(home,kind)}));
  assert.ok(sites.some(i=>i.mount==='wall'));
  assert.ok(sites.some(i=>i.mount==='board'));
  life.sync(sites);life.update(view);
  assert.equal(drawn.length,sites.length);
  for(const i of sites){
    const p=life.groups.get(i.home).placed[0],{r}=rooms.addresses.get(i.home);
    assert.equal(i.mount,p.panel?'board':'wall');
    if(p.panel){
      assert.equal(p.y,0);assert.ok(!ctx.world.W.coll.blocked(p.x,p.z,.15));
    }else{
      assert.equal(p.z,r.z);assert.ok(p.y>0);
      for(const x of r.meta.joins||[]){
        assert.ok(Math.abs(16*p.x-Math.round(16*r.x)+r.meta.ax-x)>=(sizes[kind][0]>>1)+3);
      }
    }
  }
  const to=sites.find(i=>i.mount==='wall'&&life.mount(i.home,i.kind,true)==='board');
  life.sync([{...to,mount:'board'}]);life.update(view);
  assert.ok(life.groups.get(to.home).placed[0].panel);
  assert.equal(life.groups.get(to.home).placed[0].y,0);
  drawn.length=0;
}
const piece=make(homes[0],'graffiti');
life.sync([piece]);life.update(view);
const where=life.point(piece.id);
life.sync([{...piece,protected:true}]);life.update(view);
assert.deepEqual(life.point(piece.id),where);
drawn.length=0;
ctx.pixel.xray=true;life.update(view);assert.equal(drawn.length,0);
ctx.pixel.xray=false;
const {r}=rooms.addresses.get(piece.home);
r.mode='open';life.update(view);assert.equal(drawn.length,0);
r.mode='full';r.h=null;life.update(view);assert.equal(drawn.length,0);
life.sync([]);assert.equal(life.point(piece.id),null);
console.log('Street painters, cutaway, placement and conservation checked across', homes.length, 'homes');
