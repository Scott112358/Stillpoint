import {createInput} from '../src/player/input.js';
import {registerInteractions} from '../src/life/interactions.js';
import {createDriving} from '../src/player/driving.js';
import {InteractRegistry} from '../src/core/interact.js';
import {Vector3,Group} from 'three';
import assert from 'node:assert/strict';
import test from 'node:test';

function setup(t,paused,own=false){
  globalThis.window=new EventTarget(); globalThis.document={getElementById:()=>null};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const v={own,id:'park',x:0,z:0,yaw:0,wid:2,half:2,active:true,parked:true};
  const life={traffic:{free:{setDriven(){},render(){}},pool:[],parked:[v]},pets:{all:[]},
    birds:{pigeons:[],flocks:[,,,[]],ducks:[],gulls:[],pond:{x:20,z:20,rx:2,rz:2},pigeonC:{x:20,z:20,r:2}}};
  const p={position:new Vector3(2,0,0),forward:new Vector3(-1,0,0),controlsEnabled:true};
  const ctx={player:p,life,renderer:{domElement:new EventTarget()},params:new URLSearchParams(),interact:new InteractRegistry(),world:{},layout:{BOUNDS:{x0:-30,x1:30,z0:-30,z1:30},SEA_Z:31},bus:{emit(){}},debug:{},time:{simDt:paused?0:.016,paused}};
  const input=createInput(ctx,p),root=new Group();
  const drive=createDriving(ctx,p,{input,root,ground:()=>.15,rig:{snapBehind(){}},needs:{tick(){}}});
  registerInteractions(ctx,life);
  p.pressAction=key=>p.controlsEnabled&&ctx.interact.nearest(ctx,p.position,p.forward)?.actions.find(a=>a.key===key)?.run();
  const press=(code,repeat=false)=>window.dispatchEvent(Object.assign(new Event('keydown'),{code,repeat}));
  const frame=()=>{drive.update(.016);input.endFrame();};
  const release=code=>window.dispatchEvent(Object.assign(new Event('keyup'),{code}));
  t.after(()=>input.dispose());
  return {ctx,p,root,v,press,frame,release};
}

for(const paused of [true,false])for(const own of [true,false]){
  test(`parked car keys, paused=${paused}, own=${own}`,t=>{
    const {p,root,v,press,frame,release}=setup(t,paused,own);
    const enter=paused&&!own?'KeyF':'KeyE';
    p.controlsEnabled=false;press(enter);frame();release(enter);
    assert.equal(p.driving,null);
    p.controlsEnabled=true;v.active=false;press(enter);frame();release(enter);
    assert.equal(p.driving,null);
    v.active=true;press(enter);frame();
    assert.equal(p.driving,v);
    press(enter,true);frame();release(enter);
    assert.equal(p.driving,v);
    assert.equal(root.visible,false);
    p.controlsEnabled=false;press('KeyF');frame();release('KeyF');
    assert.equal(p.driving,v);
    p.controlsEnabled=true;
    press('KeyF');frame();release('KeyF');
    assert.equal(p.driving,null);
    assert.equal(root.visible,true);
    assert.ok(p.position.distanceTo(new Vector3())>1);
    p.forward.set(-1,0,0);
    press(enter);frame();release(enter);
    assert.equal(p.driving,v);
    press('KeyE');frame();
    assert.equal(p.driving,null);
    assert.equal(root.visible,true);
  });
}

test('trapped driver stays inside until there is a clear exit',t=>{
  const {ctx,p,v,press,frame,release}=setup(t,true,true);
  press('KeyE');frame();release('KeyE');
  ctx.world.blocked=()=>true;
  press('KeyE');frame();release('KeyE');
  assert.equal(p.driving,v);
  ctx.world.blocked=x=>x>=0;
  press('KeyE');frame();
  assert.equal(p.driving,null);
  assert.ok(p.position.x<0);
});

test('voluntary exit waits for a gap, tries the opposite door and uses the full body radius',t=>{
  const {ctx,p,v,press,frame,release}=setup(t,true,true);
  press('KeyE');frame();release('KeyE');
  const gap={position:new Vector3(-1.6,.15,.3)};
  ctx.npcs={list:[gap]};
  ctx.animals={list:[{alive:true,position:new Vector3(1.6,.15,.3),radius:.31,half:.22}]};
  const sizes=[];
  ctx.world.blocked=(x,z,r)=>{sizes.push(r);return Math.abs(z)>.4};
  press('KeyE');frame();release('KeyE');
  assert.equal(p.driving,v);
  assert(sizes.length&&sizes.every(r=>r>=.4));
  gap.position.x=-4;
  press('KeyE');frame();release('KeyE');
  assert.equal(p.driving,null);
  assert.equal(p.position.x,-1.6);
  assert.equal(p.position.z,.3);
});

test('a moving car stops before trying to get out and a blocked exit releases the brake',t=>{
  const {ctx,p,v,press,frame,release}=setup(t,false,true);
  press('KeyE');frame();release('KeyE');
  v.speed=v.vz=4;
  ctx.world.blocked=()=>true;
  press('KeyF');frame();release('KeyF');
  assert.equal(p.driving,v);
  assert.ok(v.speed>1);
  for(let i=0;i<60;i++)frame();
  assert.equal(p.driving,v);
  assert.ok(v.speed<.4);
  assert.equal(v.braking,false);
  ctx.world.blocked=()=>false;
  press('KeyF');frame();
  assert.equal(p.driving,null);
});
