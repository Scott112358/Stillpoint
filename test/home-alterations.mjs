import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/world/index.js';
import { collectBuildings } from '../src/pixel/statics.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { updateAlterations } from '../src/pixel/housing-sites.js';
import { paintDwelling } from '../src/pixel/art/dwellings.js';
import { buildingSpec } from '../src/pixel/artlink.js';

globalThis.OffscreenCanvas=class {
  getContext(){return {
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{assert.ok(image.data.some(Boolean));}
  };}
};
let stage=0;
const ctx={layout,bus:new EventEmitter(),debug:{},time:{worldSeconds:0},npcs:{list:[]},
  interact:{register(){}},qp:(k,d)=>d,rng:makeRng(42),quality:'low'};
ctx.world=await init(ctx);
ctx.town={council:{stage:id=>layout.HOME_ALTERATIONS.some(a=>a.id===id)?stage:0}};
const recs=collectBuildings(ctx).map(b=>({b,h:{},split:false,alpha:1,chunk:{key:'test'},z:b.maxZ}));
const rooms=ctx.rooms=makeRooms(ctx,recs);
const S={asset:(key,paint)=>paint(),add:()=>({remove(){}})};
assert.equal(rooms.alterations.length,6);
const count=rooms.addresses.size;
for(stage of [1,2,3,4,0]){
  ctx.bus.emit('game:loaded');
  rooms.update();
  ctx.bus.emit('generations:roster');
  updateAlterations(rooms.alterations,S,r=>{r.split=r.b.split;r.h={};});
  assert.equal(rooms.addresses.size,count+(stage===4?3:0));
  for(const {site:s,r} of rooms.alterations){
    const a=rooms.addresses.get(s.parent),split=s.kind==='split';
    assert.equal(!!r.alterationArt,stage>0&&(!split||stage<4));
    assert.equal(!!r.b.flats,!split&&stage===4);
    if(split)assert.equal(rooms.addresses.has(s.home),stage===4);
    if(stage!==4)continue;
    const p=layout.place(s.home),{x,z}=p.entrance;
    assert.equal(p,s.address);
    assert.ok(layout.NAV.nodes[p.navNode].adj.length);
    assert.ok(!ctx.world.blocked(x,z,.22));
    assert.equal(a.spots.filter(q=>q.kind==='bed').length,s.beds);
    const spec=buildingSpec(ctx,r.b);
    if(split){
      const b=rooms.addresses.get(s.home);
      assert.equal(a.unit.x1,b.unit.x0);
      assert.equal(b.spots.filter(q=>q.kind==='bed').length,3);
      assert.ok(spec.doors.includes(x-r.b.minX));
    }else{
      const upper=paintDwelling(spec,r.b.flats);
      assert.equal(upper.furniture.filter(q=>q.kind==='bed').length,3);
      assert.equal(a.spots.filter(q=>q.kind==='bed'&&q.floor===2).length,3);
      const home=s.parent;
      ctx.npcs.list=Array.from({length:6},(_,id)=>({
        id,home,inside:true,at:home,plan:[{s:0,e:24,place:home,kind:'home'}],
        life:{acts:[{s:0,e:24,act:'asleep'}]}
      }));
      ctx.bus.emit('game:loaded');
      rooms.update();
      const people=()=>ctx.npcs.list.map(n=>rooms.position(n));
      assert.equal(people().filter(v=>v.floor===2&&v.pose==='lie').length,3);
      for(const n of ctx.npcs.list)n.life.acts[0].act='eating breakfast';
      for(let i=0;i<12;i++){ctx.time.worldSeconds+=20;rooms.update();}
      assert.ok(people().every(v=>v.floor===0&&v.spot.kind==='table'&&v.pose==='sit'));
      ctx.npcs.list=[];
    }
  }
}
console.log('Terrace alterations, separate doors, upper bedrooms and save rollback passed');
