import test from 'node:test';
import assert from 'node:assert/strict';
import { Routine } from '../src/npc/routine.js';
import { Awareness } from '../src/town/awareness.js';

const chair = (x,rotY=Math.PI/2) => ({x,z:0,kind:'seat',table:true,rotY});
const pair = x => [chair(x),chair(x+1.6,-Math.PI/2)];
const stand = x => ({x,z:0,kind:'stand',tag:'bar'});
function scene(spots=[...pair(0),...pair(12)],place='pub') {
  const meeting = {event:'tradition',day:12,start:19,ids:['a','b'],place,routed:['a','b'],credited:false};
  const block = {kind:'leisure',place,act:'town:outing',s:18.52,e:20.5};
  const list = meeting.ids.map((id,i)=>({id,role:'townsfolk',age:33,pubSeat:i*2,position:{x:4,z:8},
    at:place,inside:false,settled:false,goal:{kind:'door',place,enter:true,block},plan:[block]}));
  const ctx = {layout:{XS:[],ZS:[],place:()=>({})},time:{day:12,hour:18.8},player:{},
    world:{interiors:{[place]:{spots}}},town:{society:{state:{sessions:[meeting]}}},
    npcs:{get:id=>list.find(p=>p.id===id)}};
  ctx.awareness = new Awareness(ctx);
  const walks = [];
  const R = new Routine({ctx,list,rnd:()=>.7,walker:{go:(n,x,z,opts)=>walks.push([n.id,x,z,opts])}});
  const [a,b] = list;
  return {ctx,R,list,a,b,meeting,block,walks,claim:n=>R.claimSpot(n,place,'seat')};
}

test('Either visitor can arrive first. Both walk to opposite chairs and keep their old pub favourites',()=>{
  for (const first of ['a','b']) {
    const {R,a,b,walks,meeting} = scene();
    const [one,two] = first==='a' ? [a,b] : [b,a];
    R.arrive(one);
    assert.equal(R.spotUse.get('pub').size,1);
    assert.equal(two.spot,undefined);
    R.arrive(two);
    assert.equal(one.spot.i,one.pubSeat);
    assert.equal(two.spot.i,one.pubSeat+1);
    assert.deepEqual([a.pubSeat,b.pubSeat],[0,2]);
    assert.deepEqual(walks,[one,two].map(n=>[n.id,n.spot.x,0,{direct:true,room:'pub'}]));
    for (const n of [a,b]) {
      assert.deepEqual(n.position,{x:4,z:8});
      assert.equal(n.settled,false);
      R.releaseSpot(n);
    }
    assert.equal(R.spotUse.get('pub').size,0);
    assert.equal(meeting.credited,false);
  }
});

test('First arrival finds room for two away from occupied tables, a player and a reserved chair',()=>{
  const {a,b,ctx,R,list,claim} = scene([...pair(0),...pair(12),...pair(24),...pair(36)]);
  ctx.player.sitting = chair(1.6);
  R.spotUse.set('pub',new Set([2]));
  list.push({at:'pub',inside:true,position:{x:24,z:0}});
  assert.equal(claim(a).i,6);
  assert.equal(claim(b).i,7);
  assert.deepEqual([...R.spotUse.get('pub')],[2,6,7]);
});

test('A latecomer rechecks availability and can stand by their friend if someone took the last nearby chair',()=>{
  const {a,b,ctx,claim} = scene([...pair(0),...pair(12),stand(2.4)]);
  claim(a);
  ctx.player.sitting = chair(1.6);
  assert.equal(claim(b).i,4);
  assert.equal(a.spot.i,0);
});

test('A wall obstructing the nearer table rules it out when a clear pair exists',()=>{
  const {a,b,ctx,claim} = scene();
  ctx.world.nearColliders = ()=>[{minX:.65,maxX:.95,minZ:-1,maxZ:1,h:2}];
  assert.equal(claim(a).i,2);
  assert.equal(claim(b).i,3);
});

test('A distant chair is still a separate visit and a full room never steals seats or staff spots',()=>{
  const {a,b,claim,meeting,R} = scene([chair(0),chair(12),{...stand(1),tag:'queue'},
    {...chair(2),outdoor:true},{...stand(3),kind:'counter',tag:'staff'}]);
  assert.equal(claim(a).i,0);
  assert.equal(claim(b).i,1);
  assert.equal(meeting.credited,false);
  R.releaseSpot(b);
  R.spotUse.get('pub').add(1);
  assert.equal(claim(b),null);
  assert.equal(b.spot,null);
});

test('Other outings, different days and unrelated visitors retain independent pub preferences',()=>{
  for (const edit of [{event:'date'},{day:11},{place:'cafe'},{start:20},{routed:['a']},
    {ids:['a','c']},{credited:true}]) {
    const {a,b,meeting,claim} = scene();
    Object.assign(meeting,edit);
    claim(a);
    assert.equal(claim(b).i,2);
  }
  const {a,b,block,claim} = scene();
  delete block.act;
  claim(a);
  assert.equal(claim(b).i,2);
});

test('A planned library visit favours company over solo computer use. Ordinary library visits still use computers',()=>{
  const {a,b,block,ctx,claim,R} = scene([...pair(0),{...chair(12),tag:'computer'}],'library');
  ctx.library = {wantsComputer:()=>true};
  assert.equal(claim(a).i,1); // nearer the entrance at x=4
  assert.equal(claim(b).i,0);
  R.releaseSpot(b);
  delete block.act;
  assert.equal(claim(b).i,2);
});
