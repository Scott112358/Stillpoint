import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHomeLife } from '../src/world/homelife.js';
import { makeCat } from '../src/world/cat.js';

function flat(){
  const controls={},served=[],bag=[],resident={id:'miggles'};
  const ctx={
    time:{simDt:.05,worldDt:1,hour:10},debug:{},camera:{position:{x:0,z:0}},
    player:{stats:{mood:50},position:{x:1.9,y:0,z:-3.8},inventory:{
      has:id=>bag.includes(id),remove:id=>bag.includes(id)&&!!bag.splice(bag.indexOf(id),1).length
    }},
    animals:{get:id=>id===resident.id?resident:null},
    animalCare:{info:()=>({fed:!!served.length}),meal:(animal,id)=>served.push([animal.id,id])},
    interact:{register:d=>controls[d.id]=d}
  };
  const point={x:0,y:.4,z:3},W={house:{F:{p:(x,y,z)=>[x,y,z],rot:0},K:0,
    sill:point,bedCat:point,sofaCat:point,sofa:{...point,rotY:0},level:y=>y>1.6?1:0,ground:()=>0}};
  const cat=makeCat(ctx,W),view={inside:true};
  cat.bindView(view);
  const life=makeHomeLife(ctx,W,view,cat),tick=()=>{cat.update();life.update(.05);};
  const give=()=>controls.home_bowl.actions()[0].run();
  tick();
  return {ctx,cat,life,tick,bag,served,give,controls};
}

test('an empty bowl gives no meal or mood, food waits for the cat and cannot be given twice',()=>{
  const {ctx,life,cat,tick,bag,served,give,controls}=flat();
  give();assert.equal(cat.st.fedT<=0,true);assert.equal(ctx.player.stats.mood,50);
  bag.push('catfood','catfood');
  give();give();
  assert.equal(life.state.bowl,'catfood');assert.equal(bag.length,1);assert.equal(served.length,0);
  for(let i=0;i<300&&!served.length;i++)tick();
  assert.equal(cat.spot,'bowl');assert.equal(life.state.bowl,null);
  assert.deepEqual(served,[['miggles','catfood']]);assert.equal(ctx.player.stats.mood,52);
  give();assert.equal(bag.length,1);
  assert.deepEqual(controls.home_bowl.actions().map(a=>a.key),['E','G']);
});

test('a stopped clock cannot turn a stroke into free mood or a meal on another floor',()=>{
  const {ctx,life,cat,tick,bag,served,give,controls}=flat();
  cat.place('bowl');tick();bag.push('cat_treats');
  ctx.time.paused=true;
  give();controls.home_cat.actions()[0].run();
  assert.equal(bag.length,1);assert.equal(served.length,0);
  assert.equal(ctx.player.stats.mood,50);assert.equal(cat.st.petT,0);
  ctx.player.position.y=2.8;
  assert.equal(life.stroke('G').length,0);assert.equal(controls.home_cat.actions().length,0);
});
