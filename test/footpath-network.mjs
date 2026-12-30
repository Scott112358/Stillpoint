import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import * as L from '../src/core/layout.js';
import {nearWalk} from '../src/core/green.js';
import {railStops} from '../src/core/rail-line.js';
import {makeRng} from '../src/core/rng.js';
import {init} from '../src/world/index.js';
import {bakeGroundMap,M} from '../src/pixel/groundmap.js';
import {workAccess} from '../src/pixel/art/flat-bell.js';
import {installNeighbourhood} from '../src/activities/neighbourhood.js';
import {isOpen} from '../src/npc/schedule.js';
import {Walker} from '../src/npc/walker.js';
import {Routine} from '../src/npc/routine.js';
import {makeAnimals} from '../src/animals/index.js';
import {restoreJourneys,saveJourney} from '../src/npc/journey-state.js';

const {nodes,edges}=L.NAV;
const projects=L.FRONTAGES.filter(t=>t.site);
const route=t=>[t.start,...(t.via||[]),t.end];
const sites=projects.map(route);
const addresses=[...L.PLACES,...L.EXTRA_PLACES,...L.RESIDENCES,...L.FLATS,
  ...[...L.HOUSING_SITES,...L.HOME_ALTERATIONS.filter(t=>t.kind==='split')].map(t=>t.address)];
const near=(p,q,r=.05)=>Math.hypot(p.x-q.x,p.z-q.z)<r;
function sample(a,b,fn){
  const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*6));
  for(let j=0;j<=n;j++)fn(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n);
}
async function build(seed){
  const ctx={layout:L,bus:new EventEmitter(),rng:makeRng(seed),time:{hour:19,day:1,worldSeconds:68400,timeScale:1},
    qp:(_,d)=>d,debug:{},interact:{register(){}},quality:'low',npcs:{list:[]}};
  ctx.world=await init(ctx);
  return ctx;
}

test('extra trail bends preserve the original wildlife slots and family order',()=>{
  const ctx={layout:L,seed:1987,rng:makeRng(1987),time:{day:1,hour:12,worldSeconds:43200}};
  const animals=makeAnimals(ctx);
  const leaders=ctx.ecology.families.map(f=>f.leader);
  const ids=(route,count)=>Array.from({length:count},(_,i)=>'wild:'+route+':'+(i*2+1));
  assert.deepEqual(leaders,[...ids(0,19),...ids(1,14),'west:fox','west:hare','west:doe']);
  const fox=animals.get('west:fox');
  assert.equal(ctx.ecology.byId.get(fox.familyId).members.length,2);
  // The original range by Beech Halt, before its nearby kerb was moved.
  assert.ok(near(animals.get('wild:0:13').origin,{x:-81.29743,z:-151.54274}));
});

test('every public walk leads to an address or a recognised destination with no orphan or duplicate links',()=>{
  const seen=new Set([0]),keys=new Set();
  for(const id of seen)for(const i of nodes[id].adj){
    const {a,b}=edges[i];assert.ok(a===id||b===id);
    seen.add(a);seen.add(b);
  }
  assert.equal(seen.size,nodes.length);
  for(const [index,{a,b,len}] of edges.entries()){
    const key=[a,b].sort().join('/');
    assert.ok(len>0&&!keys.has(key),key);keys.add(key);
    for(const id of [a,b])assert.ok(nodes[id].adj.includes(index));
  }
  for(const p of addresses)assert.ok(nodes[p.navNode]&&near(nodes[p.navNode],p.entrance),p.id);
  for(const p of nodes)if(p.adj.length===1){
    assert.ok(/^(door|place|bus):/.test(p.tag)||railStops.some(q=>near(p,q)),JSON.stringify(p));
  }
  assert.ok(nodes.some(p=>p.z>=L.SEA_Z+L.PIER_LENGTH+30));
});

test('centre lines and real approaches clear solid obstacles, hidden flower beds and grass gaps',async()=>{
  const forbidden=new Set([M.lawn,M.grass,M.flowerbed,M.water_shallow,M.water_deep,M.void]);
  for(const seed of [1,42,1987,2027]){
    const ctx=await build(seed),w=ctx.world,map=bakeGroundMap(ctx);
    const check=(x,z)=>{
      if(w.blocked(x,z,.34))assert.fail('solid '+[seed,x,z]);
      const mat=map.mat[Math.floor(x-map.x0)+Math.floor(z-map.z0)*map.GW];
      if(forbidden.has(mat)&&!nearWalk(sites,x,z,.08))assert.fail('surface '+[mat,seed,x,z]);
    };
    for(const e of edges)sample(nodes[e.a],nodes[e.b],check);
    for(const t of L.FRONTAGES){
      const pts=route(t);
      for(let j=1;j<pts.length;j++)sample(pts[j-1],pts[j],check);
    }
    for(const p of w.W.gardens)assert.equal(nearWalk(L.MEWS,p.x,p.z,2.6),false,'plant '+JSON.stringify(p));
    for(const {door,id} of w.enterables)assert.equal(w.blocked(door.x,door.z,.34),false,id);
    assert.ok(near(nodes.find(p=>p.tag==='door:flat3-landing'),w.doorOf('home')));
  }
});

test('above-shop flats each have a short landing joined to exactly one street approach',()=>{
  for(const home of L.FLATS.filter(f=>f.over!=='home')){
    const frontage=L.FRONTAGES.filter(t=>t.id===home.over);
    assert.equal(frontage.length,1,home.id);
    const p=L.FRONTAGES.find(t=>t.id===home.id);
    assert.equal(p.shared,home.over);
    assert.deepEqual(p.start,frontage[0].end);
    assert.deepEqual(p.end,home.entrance);
    const way=L.findPath(frontage[0].start.x,frontage[0].start.z,p.end.x,p.end.z);
    assert.ok(way.some(q=>near(q,p.start)),p.id);
  }
});

test('works and additional home access follow the saved stage in either direction',()=>{
  let stage,draws;
  const ctx={layout:L,town:{council:{stage:()=>stage}}};
  const S={asset:key=>key,draw:(key,_,x,y,z)=>draws.push({key,x,z})};
  for(const stageValue of [0,1,4,2,0]){
    stage=stageValue;
    draws=[];
    workAccess(ctx,S,{cam:{x:0,z:0}},500,500);
    if(!stage){assert.equal(draws.length,0);continue;}
    for(const t of projects){
      const title=stage!==4?'WORKS':t.shared?'LOFT':'B';
      assert.ok(draws.some(p=>p.key==='flat-bell:'+title&&near(p,t.end)),t.id);
      for(let i=1,r=route(t);i<r.length;i++)sample(r[i-1],r[i],(x,z)=>{
        assert.ok(near(t.start,{x,z},1.01)||draws.some(p=>p.key==='access-step'&&near(p,{x,z},.55)),t.id);
      });
    }
  }
});

test('a Driftwood resident gets home after closing, keeps their walk after reload and answers their own bell',async()=>{
  const ctx=await build(42),home=L.FLATS.find(f=>f.over==='boutique'),d=home.entrance;
  assert.equal(isOpen('boutique',ctx.time.hour),false);
  const b={kind:'home',place:home.id,s:18,e:21};
  const person={id:'resident',age:34,home:home.id,_loadedRoutineDay:1,plan:[b],goalBlock:b,
    goal:{kind:'place',place:home.id,block:b,x:d.x,z:d.z},nav:{},position:{x:-45,z:43},
    yaw:0,walkSpeed:1.4,speed:0,life:{today:{},acts:[]}};
  const sys={ctx,list:[person],walker:new Walker(ctx),social:{endChat(){}},rnd:()=>.5,
    snapY(){},resyncAll(){assert.fail('lost active journey')}};
  sys.routine=new Routine(sys);
  ctx.npcs={list:sys.list,answerDoor:(n,line)=>sys.routine.answerDoor(n,line)};
  sys.walker.go(person,d.x,d.z);
  for(let i=0;i<1600&&!person.nav.arrived;i++){
    sys.walker.processQueue();
    sys.walker.step(person,.05,false);
    if(i===30){
      const old={...person.position};
      sys.loadedWalks=new Map([[person.id,JSON.parse(JSON.stringify(saveJourney(sys,person)))]]);
      person.position.x=0;
      restoreJourneys(sys);
      assert.ok(near(old,person.position));
    }
  }
  assert.ok(person.nav.arrived&&!person.nav.gaveUp&&near(d,person.position,.52));
  Object.assign(person,{at:home.id,inside:true,hidden:true});
  ctx.player={position:{...d}};ctx.pixel={statics:{recs:[]}};
  const doors={};
  const A={ctx,state:{},reg:o=>doors[o.id]=o,free:()=>true,say(){},onUpdate:fn=>A.tick=fn};
  installNeighbourhood(A);
  const bell=doors['knock_'+home.id];
  assert.deepEqual(bell.pos,d);
  bell.acts()[0].run();A.tick(1.7);
  assert.equal(person.doorScene?.place,home.id);
  assert.equal(person.hidden,false);
  assert.equal(ctx.world.blocked(person.position.x,person.position.z,.34),false);
});
