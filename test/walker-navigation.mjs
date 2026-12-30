import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {makeWorld} from './play-traffic.mjs';
import {init} from '../src/world/index.js';
import {createNavigation,plan} from './walkers/navigation.cjs';

// Exercise the same serialisable planner used by the browser on the real
// house, its corner furniture and both 90 cm doorways.
test('routes leave the kitchen, reach two tills, and connect both ends of the bus ride',async()=>{
  const {ctx:g}=makeWorld(1987);
  g.interact={register(){},add(){}};
  const w=g.world=await init(g);
  const [x,y,z]=w.home.house.F.p(1,0,-3.55);
  const home=w.doorOf('home'),shop=w.interiors.cornershop,cafe=w.interiors.cafe;
  const [high,,,,,,,alma]=g.layout.BUS_STOPS;
  for(const [from,goal] of [[{x,y,z},home],[home,shop.till],[shop.till,shop.door],
    [shop.door,cafe.till],[cafe.till,cafe.door],[cafe.door,{x:high.x-2.85,z:high.z}],
    [{x:alma.x,z:alma.z+3.15},home]]){
    g.player={position:from};
    const result=plan({goal,radius:.46,game:g});
    assert.ok(result.path,JSON.stringify({from,goal,result}));
    let p=from;
    for(const a of result.path){
      const count=Math.ceil(Math.hypot(a.x-p.x,a.z-p.z)/.08);
      for(let i=1;i<=count;i++){
        const x=p.x+(a.x-p.x)*i/count,z=p.z+(a.z-p.z)*i/count;
        assert.ok(!w.blocked(x,z,.395),'wall at '+x+', '+z);
      }
      p=a;
    }
    assert.ok(Math.hypot(goal.x-p.x,goal.z-p.z)<=.461);
  }
});

function fixture(){
  const position={x:0,y:0,z:0},goal={x:3,z:0};
  const g={player:{position,forward:{x:1,z:0},controlsEnabled:true,acts:[]},
    npcs:{list:[]},stats:{frame:0},ui:{},layout:{BOUNDS:{x0:-5,x1:5,z0:-5,z1:5},isOnRoad:()=>false},
    world:{nearColliders:()=>[],blocked:()=>false,groundHeight:()=>0,isIndoors:()=>null},
    life:{solid:{overlaps:()=>null}}};
  const t={read:(fn,arg)=>runInNewContext('('+fn.toString()+')(arg)',{g,arg,document:{querySelector:()=>null}}),
    hold(){g.stats.frame+=9},wait(){},note(){},
    check(ok,message,data,code){if(!ok)throw Object.assign(Error(message),{data,code})},
    defer(message,data){throw Object.assign(Error(message),{data,code:'inconclusive'})}};
  return {g,t,position,goal,nav:createNavigation(t)};
}

test('blocked and trapped goals, legitimate detours and movable vehicles give distinct results',async()=>{
  const {g,goal,nav}=fixture();
  g.world.blocked=(x,z,r)=>Math.abs(x-1.5)<.1+r;
  await assert.rejects(nav.walk(goal),e=>e.code==='obstructed'&&e.data.history.at(-1).closest.x<1.5);
  g.world.blocked=(x,z,r)=>Math.abs(x-1.5)<.1+r&&Math.abs(z)<1+r;
  const route=plan({game:g,goal,radius:.5});
  assert.ok(route.path.some(p=>Math.abs(p.z)>1.39));
  g.world.blocked=()=>false;
  g.life.solid.overlaps=x=>Math.abs(x-1.5)<.6?{id:'vehicle'}:null;
  await assert.rejects(nav.walk(goal),e=>e.code==='inconclusive'&&/Vehicle/.test(e.message));
});

test('no motion despite inputs has trace evidence, a nearby person or slow frame is inconclusive',async()=>{
  const {g,nav,goal,t}=fixture();
  await assert.rejects(nav.walk(goal),e=>e.code==='stuck'&&e.data.history.length===4);
  g.npcs.list.push({id:'person',position:{x:.6,z:0}});
  await assert.rejects(nav.walk(goal),e=>e.code==='inconclusive'&&e.data.obstacles[0].people.includes('person'));
  g.npcs.list=[];t.hold=()=>{};
  await assert.rejects(nav.walk(goal),e=>e.code==='inconclusive'&&/frames/.test(e.message));
});

test('a valid approach around a solid seat succeeds, wrong floor and wrong prompts fail',async()=>{
  const {g,position,nav,goal}=fixture();
  g.world.blocked=(x,z,r)=>Math.hypot(x-3,z)<.35+r;
  position.x=2;
  g.player.promptTarget={id:'seat'};
  await nav.walk(goal,{radius:1.2,target:['seat','another-seat']});
  await assert.rejects(nav.walk(goal,{radius:.13}),{code:'obstructed'});
  await assert.rejects(nav.walk({...goal,y:3},{radius:1.2}),{code:'wrong-floor'});
  await assert.rejects(nav.walk(goal,{radius:1.2,target:'till'}),{code:'prompt'});
});
