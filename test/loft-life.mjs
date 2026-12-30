import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { dwellingPlan, homeRoute } from '../src/core/home-spots.js';
import { makeRooms } from '../src/pixel/rooms.js';
import { makeCutaway } from '../src/pixel/cutaway.js';
import { collectBuildings } from '../src/pixel/statics.js';
import { makeRng } from '../src/core/rng.js';
import { init } from '../src/world/index.js';
import { EventEmitter } from 'node:events';

const ctx={layout,bus:new EventEmitter(),debug:{},time:{worldSeconds:0},npcs:{list:[]},
  interact:{register(){}},qp:(k,d)=>d,rng:makeRng(42),quality:'low'};
ctx.world=await init(ctx);
const buildings=collectBuildings(ctx);
ctx.town={council:{stage:()=>4}};
const S={asset:(k,f)=>f(),add:(asset,o)=>({o,set(p){Object.assign(o,p);},remove(){}})};
const skin={interior:b=>({floor:{},walls:{},front:{},furniture:[],x0:b.minX,z0:b.minZ,d:b.d})};
const inside=(p,b,r=0)=>Math.abs(p.x-b.x)<b.w/2+r && Math.abs(p.z-b.z)<b.d/2+r;

for(const site of layout.HOUSING_SITES.filter(s=>s.over)){
  const b=buildings.find(b=>b.placeId===site.over);
  const r={b,h:{asset:{},set(){}},chunk:{key:'test'},x:b.minX+b.w/2,z:b.maxZ,alpha:1};
  const n={id:'tenant',home:site.home,at:site.home,inside:true,hidden:true,
    plan:[{kind:'home',place:site.home,s:0,e:24}],life:{acts:[]}};
  const other={...n,id:'partner',life:{acts:[]}};
  ctx.npcs.list=[n,other];
  const rooms=ctx.rooms=makeRooms(ctx,[r]);
  const {unit,spots}=rooms.addresses.get(site.home);
  assert.equal(unit.x1-unit.x0,12);
  assert.equal(unit.z1-unit.z0,10);
  assert.ok(unit.x0>0 && unit.x1<b.w && unit.z0>1.75 && unit.z1<b.d);
  const {pieces,walls}=dwellingPlan(unit);
  // Walk every approach to the common passage, allowing for the destination
  // fixture itself. Every route between two activities uses these same legs.
  for(const spot of spots){
    let a=spot;
    const obstacles=[...walls,...pieces.filter(p=>!inside(spot,p))];
    for(const q of homeRoute(unit,spot,spots[0])){
      const steps=Math.ceil(Math.hypot(q.x-a.x,q.z-a.z)*20);
      for(let i=0;i<=steps;i++){
        const p={x:a.x+(q.x-a.x)*i/steps,z:a.z+(q.z-a.z)*i/steps};
        const hit=obstacles.find(o=>inside(p,o,.21));
        assert.ok(!hit,site.name+' '+spot.kind+' blocked by '+(hit?.kind||'wall'));
      }
      a=q;
    }
  }
  const camera=makeCutaway(ctx,S,skin);
  const staff={inside:true,at:site.over,position:{x:r.x,z:b.minZ+2,y:0}};
  ctx.observer={target:staff,site:{loft:site.home}};
  camera.xray=rooms.upper=true;
  const act=(who,act)=>{who.life.acts=[{act,s:0,e:24}];};
  act(n,'asleep');act(other,'asleep');
  rooms.update();camera.update(1,[r]);
  assert.equal(rooms.visible(n).pose,'lie');
  assert.notEqual(rooms.visible(n).spot,rooms.visible(other).spot);
  assert.ok(rooms.obscured(staff));
  act(n,'making breakfast');
  ctx.time.worldSeconds+=1;rooms.update();
  assert.equal(rooms.visible(n).pose,'walk');
  for(const [actName,kind] of [['making breakfast','cook'],['eating breakfast','table'],
    ['washing up','sink'],['reading','chair'],['studying','desk'],['in the shower','wash']]){
    act(n,actName);
    ctx.time.worldSeconds+=180;rooms.update();
    const v=rooms.visible(n);
    assert.equal(v.spot.kind,kind);
    assert.equal(v.private,kind==='wash');
    assert.equal(v.x,b.minX+v.spot.x);
    assert.equal(v.z,b.minZ+v.spot.z);
  }
  rooms.upper=false;camera.update(1,[r]);
  assert.equal(r.int.floor,0);
  assert.equal(rooms.visible(n),null);
  assert.ok(!rooms.obscured(staff));
  n.inside=other.inside=false;rooms.update();
  assert.equal(rooms.residents.size,0);
}
console.log('All three lofts passed route, routine, occupancy and floor visibility checks.');
