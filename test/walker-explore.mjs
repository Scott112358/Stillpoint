import {test} from 'node:test';
import assert from 'node:assert/strict';
import explorer from './walkers/explore.cjs';
import harness from './walkers/tester.cjs';

const start={x:0,z:0},venue={id:'pub',name:'Pub',free:2,open:true,start};
const a={id:'a',venue:'pub',kind:'chair',x:2,y:0,z:1,rotY:0};
const b={...a,x:4,id:'b'};
test('Rotate among open public venues, skipping full rooms and unsafe starts',()=>{
  const venues=[venue,{...venue,id:'cafe'},{...venue,id:'bakery',open:false},
    {...venue,id:'library',free:0},{...venue,id:'church',start:null}];
  assert.equal(explorer.choose(venues,1).id,'pub');
  assert.equal(explorer.choose(venues.reverse(),2).id,'cafe');
  assert.equal(explorer.choose([{...venue,free:0}],1),undefined);
});
test('Consider nearby unclaimed seats on the same floor and vary by seed',()=>{
  const view={...start,y:0,seats:[b,{...a,claimed:'resident'},a,{...a,y:3}]};
  assert.deepEqual(explorer.shortlist(view,1),[a,b]);
  assert.deepEqual(explorer.shortlist(view,7),[b,a]);
});

// Test the decision logic against observations. The live runner has no
// overrides for the controls, environment, messages or seating outcomes.
function walk(fault){
  const t=harness.tester({seed:1,venue,events:[]}),visited=[],keys=[];
  let target,presses=0;
  t.step=(_,fn)=>fn();
  t.wait=async()=>{};
  t.press=async key=>{keys.push(key);presses++};
  t.nav={walk:async goal=>{
    visited.push(goal.id??'street');
    if(fault==='wall')t.check(false,'wall',{},'obstructed');
    target=goal.id?goal:null;
  },face:async()=>{}};
  t.read=async fn=>{
    const seat=target||start;
    if(fn.name==='survey')return {...seat,y:0,seats:[
      target&&fault==='claim'?{...a,claimed:'resident'}:a,b
    ],open:!(target&&fault==='closure')};
    assert.equal(fn.name,'status');
    const sitting=presses===1;
    const actions=[['E',sitting?'Stand up':'Sit']];
    return {...seat,room:target?.venue,enabled:true,target:seat.id,
      clear:!(fault==='trap'&&presses===2),actions,
      shown:fault==='prompt'?[['E','Buy']]:actions,
      seat:sitting?(fault==='wrong'?b.id:seat.id):null,state:sitting?'sit':'idle',
      rotY:sitting&&fault==='facing'?Math.PI:0};
  };
  return {run:()=>explorer.explore(t),visited,keys};
}
test('A seat claimed on approach leads to another seat and a walk back',async()=>{
  const trip=walk('claim');
  await trip.run();
  assert.deepEqual(trip.visited,['a','b','street']);
  assert.deepEqual(trip.keys,['e','e']);
});
for(const [fault,code] of Object.entries({
  prompt:'prompt',wrong:'seat',facing:'seat',trap:'egress',wall:'obstructed',closure:'unavailable'
})){
  test('Report '+fault+' without passing via another seat',async()=>{
    const trip=walk(fault);
    await assert.rejects(trip.run(),{code,status:fault==='closure'?'inconclusive':'failed'});
    assert.deepEqual(trip.visited,['a']);
    if(['prompt','wall','closure'].includes(fault))assert.deepEqual(trip.keys,[]);
  });
}
