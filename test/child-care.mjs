import test from 'node:test';
import assert from 'node:assert/strict';
import { careForChild } from '../src/generations/family.js';

function home(age) {
  const parent={id:'mum',home:'flat',at:'flat',inside:true,age:26,first:'Mary',
    needs:{energy:.8,stress:0},life:{today:{},happy:.5}};
  const child={id:'baby',first:'Erin',home:'flat',born:0,assigned:3,parents:['mum'],guardian:'mum',
    grandparents:[],feeds:0,changes:0,missed:0,formula:8,nappies:8};
  const pantry={food:4},visits=[];
  const G={day:3,s:{years:age},ctx:{npcs:{},econ:{consume(id,{food}){
    assert.equal(id,'flat');
    if(pantry.food<food)return false;
    pantry.food-=food;return true;
  },pantry:()=>pantry}},childhood:{infant(b,n){visits.push(n?.id);}},
  people:()=>[parent],pick:a=>a[0],get:id=>id==='mum'?parent:null,
  at:n=>n.inside&&n.at==='flat',record(){}};
  const at=h=>{G.hour=h;careForChild(G,child);};
  return {at,G,child,visits,parent,pantry};
}

test('a toddler has breakfast, lunch and tea once, with no midnight care reset',()=>{
  const {child,at,pantry}=home(1.7);
  child.missed=2;
  at(0);at(6);
  assert.equal(child.missed,2);
  for(const h of [7.25,12.25,18.25]) { at(h);at(h+.25); }
  assert.equal(child.feeds,3);assert.equal(child.changes,3);
  assert.equal(child.nappies,5);assert.equal(child.formula,8);
  assert.equal(child.missed,0);assert.equal(pantry.food,1);
});

test('a closed home or absent carer cannot consume supplies or complete a feed',()=>{
  for(const unavailable of [
    ({G})=>G.ctx.npcs.fireClosed=()=>true,({parent})=>parent.override={hazard:true},
    ({parent})=>parent.inside=false,({parent})=>parent.life.collapsed=true,
    ({parent})=>parent.life.hospital={reason:'broken arm'}
  ]) {
    const s=home(.5);unavailable(s);s.at(0);
    assert.equal(s.child.feeds,0);assert.equal(s.child.formula,8);
    assert.equal(s.child.nappies,8);assert.equal(s.child.missed,1);
    assert.deepEqual(s.visits,[undefined]);
  }
});

test('night feeds use one bottle and one nappy and cost the actual carer sleep',()=>{
  const {child,parent,visits,at}=home(.2);
  at(1);at(1.25);
  assert.deepEqual(visits,['mum']);
  assert.equal(child.feeds,1);assert.equal(child.changes,1);
  assert.equal(child.formula,7);assert.equal(child.nappies,7);assert.ok(parent.needs.energy<.8);
});
