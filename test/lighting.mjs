import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSky} from '../src/world/sky.js';
import {bus} from '../src/core/events.js';
import {gradeFor} from '../src/pixel/fx/grade.js';
import {household,premises,torch} from '../src/pixel/fx/local-lights.js';

test('witnesses receive events even if no dedicated handler is present',()=>{
  const seen=[];
  const off=bus.on('*',(event,data)=>seen.push([event,data]));
  try{
    bus.emit('world:lantern',1);
    bus.once('world:lantern',()=>{});
    bus.emit('world:lantern',2);
    assert.deepEqual(seen,[['world:lantern',1],['world:lantern',2]]);
  }finally{off();}
});

test('sunrise, noon and sunset reverse shadows, with distinct grades and cloud cover',()=>{
  const sky=makeSky();
  const sample=h=>{
    sky.update(h);
    const {elev,sunDir}=sky.S;
    return {elev,x:sunDir.x,...gradeFor(h,elev,{})};
  };
  const dawn=sample(6),am=sample(9),noon=sample(12),pm=sample(16),dusk=sample(18),night=sample(22);
  assert.ok(am.x>0 && pm.x<0 && Math.abs(noon.x)<1e-5);
  assert.ok(noon.elev>am.elev && noon.elev>pm.elev);
  assert.notDeepEqual(dawn.key,dusk.key);
  assert.equal(night.night,1);
  assert.equal(night.shadowK,0);
  assert.ok(noon.shadowK>.8);
  assert.equal(gradeFor(12,noon.elev,{overcast:1}).shadowK,0);
});

test('a late reader lights their home until the last person sleeps. A closed shop can have staff inside',()=>{
  const reader={activity:'reading',unit:{id:'house'}};
  const ctx={rooms:{position:n=>n.room,addresses:new Set(['house'])},world:{},
    npcs:{list:[{room:reader},{room:{...reader,activity:'sleep'}},{at:'pub',inside:true}]},
    lives:{service:id=>({open:id==='hospital'})}};
  const level=id=>premises(ctx,id,household(ctx));
  assert.equal(level('house'),1);
  reader.activity='sleep';
  assert.equal(level('house'),0);
  assert.equal(level('hospital'),1);
  assert.equal(level('cafe'),0);
  assert.ok(level('pub')>0 && level('pub')<1);
  ctx.npcs.list[2].inside=false;
  assert.equal(level('pub'),0);
  ctx.world.playerIndoors='home';
  ctx.player={sleeping:false};
  assert.equal(level('home'),1);
  ctx.player.sleeping=true;
  assert.equal(level('home'),0);
});

test('a phone torch needs a walking phone owner on an unlit stretch',()=>{
  const ctx={world:{},phones:{has:id=>id==='owner'},rooms:{position:()=>null,obscured:()=>false}};
  const n={id:'owner',speed:1,position:{x:0,z:0}};
  assert.equal(torch(ctx,n,[]),1);
  assert.equal(torch(ctx,n,[{x:0,z:1}]),0);
  assert.ok(torch(ctx,n,[{x:0,z:4}])<1);
  for(const extra of [{inside:true},{speed:0},{id:'child'},{onPhone:true},{driving:true},{animMode:'sit'}])
    assert.equal(torch(ctx,{...n,...extra},[]),0);
  ctx.player={position:n.position,state:'walk',inventory:new Set(['phone'])};
  assert.equal(torch(ctx,ctx.player,[]),1);
  ctx.player.inventory.clear();
  assert.equal(torch(ctx,ctx.player,[]),0);
});
