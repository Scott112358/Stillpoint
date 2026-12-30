import test from 'node:test';
import assert from 'node:assert/strict';

import {PerspectiveCamera} from 'three';
import {frameCamera,insideVillage,initial} from '../src/ui/terrarium/view.js';
import {flight} from '../src/ui/terrarium/voyage-path.js';

test('defer only above the interior, never at the edge, in the room or in reverse',()=>{
  for(const [W,H] of [[700,464],[390,844],[1280,720]]){
    const cam=new PerspectiveCamera(27,1,.02,60);
    const local=(n,x=0,z=0)=>flight(n,{W,cam:{x,z}},W,H);
    const check=pose=>insideVillage(cam,pose,frameCamera(cam,pose,W,H).open);
    assert.ok(check(local(1)));
    assert.ok(check(local(1.62)));
    for(const p of [initial(),local(4.85),local(6.8),local(1.62,0,295),
      local(1.62,-281,0),local(1,0,-287),{...local(1),yaw:Math.PI},
      {...local(1),tilt:.4}])assert.equal(check(p),false);
  }
});

test('a reversal or resize recomputes visibility from the current lens',()=>{
  const cam=new PerspectiveCamera(27,1,.02,60);
  const check=(n,W,H,drift)=>{
    const pose=flight(n,{W,cam:{x:0,z:0}},W,H,drift);
    return insideVillage(cam,pose,frameCamera(cam,pose,W,H).open);
  };
  for(const [W,H] of [[700,464],[375,812],[1920,1080],[700,464]]){
    assert.ok(check(1,W,H));
    assert.equal(check(4.85,W,H),false);
    assert.equal(check(3,W,H,{x:.77}),false);
    assert.equal(check(6.8,W,H),false);
    assert.ok(check(1,W,H));
  }
});
