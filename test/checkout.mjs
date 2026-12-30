import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { routeToTill, checkout, personalOrder } from '../src/npc/checkout.js';
import { saveJourney, restoreJourneys } from '../src/npc/journey-state.js';
import { saveMeals, restoreMeals, consumedAtCounter, finishCounterMeal } from '../src/lives/meals.js';

function customer(id,kind='eat'){
  const block={s:12,e:13,kind,place:'cafe'};
  return {id,plan:[block],goalBlock:block,goal:{block,place:'cafe',kind:'place',enter:true},
    role:'townsfolk',nav:{},position:{x:5,z:10},life:{},needs:{hunger:.7}};
}
function room(){
  const list=[customer('bea'),customer('tom')],stats={sales:0,eaten:0,bell:0,finished:0};
  const ctx={npcs:{list},time:{hour:12.3,day:1},bus:new EventEmitter(),
    econ:{shops:{cafe:{}},isOpen:()=>true},staffing:{isDesk:()=>true,present:()=>[{}],ring:()=>stats.bell++},
    world:{interiors:{cafe:{till:{x:1,z:1},center:{x:4,z:4}}},isIndoors:(x,z)=>z<9?'cafe':null}};
  const walker={stop:()=>{},go(n,x,z){n.nav={path:[{x,z}],dest:{x,z},i:0,direct:true};},
    fix:{refine:(x,z,path)=>path}};
  const sys={ctx,list,walker,snapY(){},social:{endChat(){}},resyncAll(){assert.fail('unexpected resync');}};
  const R=sys.routine={ctx,sys,leave(){},arrive(){stats.finished++;}};
  const E={ctx,clock:{hour:12.3}};
  ctx.bus.on('npc:arrived',({npc})=>{
    stats.sales++;
    npc._econVisit='1:12';
    if(npc.goalBlock.kind==='eat'){
      consumedAtCounter(E,npc,'sandwich',false);
      consumedAtCounter(E,npc,'tea',true);
    }
  });
  ctx.bus.on('lives:ateOut',()=>stats.eaten++);
  return {R,sys,ctx,stats,a:list[0],b:list[1]};
}
function reload(sys,n){
  const walk=JSON.parse(JSON.stringify(saveJourney(sys,n)));
  const meals=JSON.parse(JSON.stringify(saveMeals(n)));
  const fresh=customer(n.id,n.goalBlock.kind);
  restoreMeals(fresh,meals);
  fresh._loadedRoutineDay=1;
  sys.loadedWalks=new Map([[n.id,walk]]);
  sys.list.splice(0,sys.list.length,fresh);
  restoreJourneys(sys);
  return fresh;
}

test('two customers can approach separate points without buying anything at the door',()=>{
  const {R,a,b,stats}=room();
  for(const n of [a,b])assert.equal(routeToTill(R,n,n.goal),true);
  assert.ok(Math.hypot(a.goal.x-b.goal.x,a.goal.z-b.goal.z)>.64);
  assert.equal(stats.sales,0);
});

test('no arrival charge after diversion, closing, fire, a failed walk, staff absence or a missed slot',()=>{
  for(const change of [
    ({a})=>a.goalBlock=null,({ctx})=>ctx.econ.isOpen=()=>false,
    ({ctx})=>ctx.npcs.fireClosed=()=>true,({a})=>a._hzHold=true,
    ({a})=>a.nav.gaveUp=true,({a})=>a.position.z=10,({a})=>a.hidden=true,
    ({ctx})=>ctx.staffing.present=()=>[],({ctx})=>ctx.time.hour=13
  ]){
    const scene=room(),{R,a,stats}=scene;
    routeToTill(R,a,a.goal);a.position=a.nav.dest;
    change(scene);checkout(R,a);
    assert.equal(stats.sales,0,String(change));
    assert.equal(stats.finished,1,'no permanent wait');
    assert.equal(a.life.counterMeal,undefined);
  }
});

test('a crowded counter has no invisible payment or stuck queue',()=>{
  const {ctx,R,a,stats}=room();
  ctx.world.blocked=()=>true;
  assert.ok(routeToTill(R,a,a.goal));
  assert.equal(stats.sales,0);assert.equal(stats.finished,1);
});

test('the selected item has its own till visit even after reloading an unfinished walk',()=>{
  const {ctx,R,sys,a,stats}=room();
  const plan={status:'active',index:0,steps:[{kind:'travel',place:'cafe'},{kind:'buy',item:'water',place:'cafe'}]};
  ctx.town={agency:{of:()=>({plan})}};
  Object.assign(a.goalBlock,{kind:'leisure',act:'agency'});
  assert.ok(routeToTill(R,a,a.goal));
  const walking=reload(sys,a);
  assert.equal(walking.goal.order,true);
  walking.position=walking.nav.dest;
  checkout(R,walking);
  assert.equal(walking.settled,true);assert.equal(stats.sales,0);
  plan.index=1;personalOrder(R,walking);
  assert.equal(stats.finished,0);
  plan.status='failed';personalOrder(R,walking);
  assert.equal(stats.finished,1);assert.equal(stats.sales,0);
});

for(const kind of ['eat','shop'])test(kind+' resumes on the way to the till and a paid visit never repeats',()=>{
  const {R,sys,a,stats}=room();
  a.goalBlock.kind=kind;
  routeToTill(R,a,a.goal);
  const walking=reload(sys,a);
  assert.equal(walking.goal.kind,'checkout');assert.equal(stats.sales,0);
  walking.position=walking.nav.dest;
  checkout(R,walking);
  assert.equal(stats.sales,1);assert.equal(stats.eaten,0);
  const paid=reload(sys,walking);
  assert.equal(paid._econVisit,'1:12');
  if(kind==='eat')assert.deepEqual(paid.life.counterMeal.items.map(i=>i.id),['sandwich','tea']);
  else assert.equal(paid.life.counterMeal,null);
  finishCounterMeal(R.ctx,paid);finishCounterMeal(R.ctx,paid);
  assert.equal(stats.eaten,kind==='eat'?1:0);
  assert.equal(!!paid.life.counterMeal,false);
  assert.equal(paid.needs.hunger<.7,kind==='eat');
  routeToTill(R,paid,paid.goal);paid.position=paid.nav.dest;checkout(R,paid);
  assert.equal(stats.sales,1);
});
