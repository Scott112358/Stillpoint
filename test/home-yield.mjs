import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { buildHouse } from '../src/world/house.js';
import { makeCat } from '../src/world/cat.js';
import { makeAnimals } from '../src/animals/index.js';
import { Pets } from '../src/life/pets.js';
import { makeRng } from '../src/core/rng.js';

function scene(x,z,level=0) {
  const W={L,colliders:[],reserved:[],chimTops:[],interiors:{},surfaces:{},furniture:[]};
  const H=buildHouse(W,L.PLACES.find(p=>p.id==='home'));
  function point(x,z,level=0) {
    const [u,y,v]=H.F.p(x,level*2.8,z);
    return {x:u,y:H.ground(u,v,y+.3)??y,z:v};
  }
  const position=point(x,z,level);
  const ctx={layout:L,time:{day:1,simDt:1/30,worldDt:1,hour:11},debug:{},camera:{position},
    player:{position},npcs:{list:[]},world:{home:{house:H},blocked:H.blocked,playerIndoors:'home'}};
  const cat=ctx.world.home.cat=makeCat(ctx,W);
  cat.bindView({inside:true});
  Object.assign(cat.st,point(x,z,level),{pose:'sit',spot:null,petT:4});
  const animals=ctx.animals=makeAnimals(ctx);
  function walk(dx,dz) {
    const dt=ctx.time.simDt, p=position, st=cat.st;
    const to={x:p.x+dx*.095,z:p.z+dz*.095};
    const next=animals.collide(H.collide(to.x,to.z,.4,p.y)??to,.4,p);
    Object.assign(p,next);
    p.y=H.ground(p.x,p.z,p.y)??H.K;
    const before={...st};
    cat.update();
    animals.update(dt);
    assert(Math.hypot(st.x-before.x,st.z-before.z)<=dt*2.76+1e-6,'no jumps');
    assert(Math.hypot(Math.max(0,Math.abs(st.x-p.x)-.16),st.z-p.z)>=.64-1e-6,'solid cat');
    assert(Math.abs(st.y-H.ground(st.x,st.z,st.y))<.001,'on the floor');
    for (const offset of [-.16,0,.16]) assert.equal(H.collide(st.x+offset,st.z,.24,st.y),null,'clear of walls and furniture');
  }
  return {ctx,cat,position,point,H,walk};
}

for (const [name,x,z,level,dx,dz] of [
  ['living room door',1.9,6,0,1,0],
  ['hall',2.6,4.6,0,0,1],
  ['kitchen arch',-.9,1.5,0,0,1],
  ['bedroom door',.6,-1.15,1,1,0],
  ['bathroom door',2.55,-1.95,1,0,1],
  ['stairs',2.6,1.4,1,0,1]
]) for (const dir of [-1,1]) test(name+' direction '+dir+' clears with held movement',()=>{
  const {walk,cat,position:p,point,H}=scene(x,z,level);
  const start=point(x-dir*dx*.92,z-dir*dz*.92,level);
  Object.assign(p,start);
  const origin={...cat.st};
  let passed=false;
  for (let i=0;i<100;i++) {
    walk(dx*dir,dz*dir);
    const distance=((p.x-origin.x)*dx+(p.z-origin.z)*dz)*dir;
    if (distance>.45 && i<65) passed=true;
    if (passed && cat.st.state==='rest') {
      const offset=Math.abs((cat.st.x-origin.x)*dz-(cat.st.z-origin.z)*dx);
      assert(offset>.64,'sits off the walking line');
      return;
    }
  }
  assert.fail(JSON.stringify({player:H.local(p.x,p.z),cat:H.local(cat.st.x,cat.st.z),y:cat.st.y}));
});

test('occupied side spots stay clear and time stop suspends an active yield',()=>{
  const {ctx,cat,point,position,walk}=scene(-.9,1.5);
  Object.assign(position,point(-.9,.82));
  const neighbour=point(.05,1.2), dog=point(-1.85,1.3);
  ctx.npcs.list.push({position:neighbour});
  ctx.animals.list.push({kind:'dog',alive:true,position:dog,half:.22,radius:.31});
  walk(0,1);
  const frozen={x:cat.st.x,z:cat.st.z};
  ctx.time.simDt=0; ctx.time.paused=true;
  for(let i=0;i<15;i++) walk(0,1);
  assert.deepEqual({x:cat.st.x,z:cat.st.z},frozen);
  ctx.time.simDt=1/30; ctx.time.paused=false;
  for(let i=0;i<50;i++) {
    walk(0,1);
    for(const [other,r,half] of [[neighbour,.4,0],[dog,.31,.22]]) {
      assert(Math.hypot(Math.max(0,Math.abs(cat.st.x-other.x)-.16-half),cat.st.z-other.z)>=.24+r-1e-6);
    }
    if (cat.st.state==='rest' && position.z>point(-.9,2).z) return;
  }
  assert.fail('no clear route');
});

for(const kind of ['cat','dog']) test('a visiting '+kind+' yields at the same door',()=>{
  const {ctx,cat,point,position:p,H}=scene(1.9,6);
  cat.place('sofa');
  Object.assign(p,point(.98,6));
  ctx.rng=makeRng(1987);
  ctx.world.groundHeight=H.ground;
  const pets=new Pets(ctx,{});
  ctx.life={pets};
  const pet=pets.all.find(a=>a.kind===kind);
  Object.assign(pet,point(1.9,6),{pose:'sit',petT:4});
  pets.all=[pet];
  ctx.animals.update(0);
  for(let i=0;i<50;i++){
    const next={x:p.x+.09,z:p.z};
    Object.assign(p,ctx.animals.collide(H.collide(next.x,next.z,.4,p.y)??next,.4,p));
    const before={...pet};
    pets.update(1/30,1/30);
    assert(Math.hypot(pet.x-before.x,pet.z-before.z)<.095);
    if(p.x>point(2.4,6).x && pet.pose==='sit') return;
  }
  assert.fail('did not clear');
});
