import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {frameCamera,initial} from '../src/ui/terrarium/view.js';
import {MIRROR,coarseDraw,mirrorPose,waterline,mirror} from '../src/ui/terrarium/reflection.js';
import {makeFinish,finishes} from '../src/ui/terrarium/finishes.js';
import {conditions,castLight} from '../src/ui/terrarium/climate.js';
import {heldInputs} from '../src/ui/terrarium/outside.js';
import {tide} from '../src/ui/terrarium/tide.js';
import {scale,soil} from '../src/ui/terrarium/craft.js';
import {flight} from '../src/ui/terrarium/voyage-path.js';

test('empty wakes stay out of the render list at handover and return with moving boats',()=>{
 const boats={list:[]},stats={};
 const ctx={layout:{SEA_Z:172},renderer:{getContext:()=>({})},life:{boats}};
 const village=new T.Group();
 village.position.y=soil;village.rotation.y=-.21;village.scale.setScalar(scale);
 village.updateMatrixWorld();
 const water=tide(ctx,village,new T.Scene(),stats);
 const foam=village.children.find(m=>m.isInstancedMesh);
 const camera=new T.PerspectiveCamera(27,1,.02,60);
 const frame={camera,time:1,daylight:1,sun:new T.Vector3(1,1,1),rain:0,wind:.2,level:1};
 function check(pose,count){
   frameCamera(camera,pose,560,374);
   water.update(frame,[]);
   assert.equal(foam.count,count);assert.equal(foam.visible,count>0);
 }
 check(initial(),0);
 assert.equal(stats.waterVisible,true);
 boats.list.push({src:{},x:0,z:210,len:7,yaw:0});
 check(initial(),1);
 check(flight(1.455,{W:560,cam:{x:-72,z:126.5}},560,374),0);
 assert.equal(stats.waterVisible,false);
 check(initial(),1);
 boats.list[0].src.amp=.2;
 check(initial(),0);
 water.release();
});

test('reflected camera matches the projected waterline with portrait, title and orbit lenses',()=>{
 for(const [w,h,yaw,centred] of [[960,540,0,0],[390,844,0,0],[1100,670,2.2,1],[950,540,-1,1]]){
   const camera=new T.PerspectiveCamera(27,1,.02,60);
   frameCamera(camera,{...initial(),yaw,centred},w,h);
   const reflection=mirrorPose(camera,new T.PerspectiveCamera());
   assert.ok(Math.abs(camera.position.y+reflection.matrixWorld.elements[13]-2*waterline)<1e-6);
   assert.ok(reflection.matrixWorld.determinant()>.99);
   assert.equal(reflection.layers.mask,1<<MIRROR);
   const ground=new T.Vector3(.12,waterline,.35);
   // A flipped projection reflects around the optical centre, which
   // lies off centre in portrait and title views.
   const a=ground.clone().project(camera),b=ground.clone().project(reflection);
   assert.ok(Math.abs(a.x-b.x)<1e-6);
   assert.ok(Math.abs(a.y+b.y+2*camera.projectionMatrix.elements[9])<1e-6);
 }
});

test('shortened detail ranges survive a failed secondary draw',()=>{
 const geometry=new T.BufferGeometry();geometry.userData.coarse=6;
 geometry.setDrawRange(0,57);
 assert.throws(()=>coarseDraw({render(){
   assert.equal(geometry.drawRange.count,6);throw new Error('interrupted');
 }},null,null,[geometry]),/interrupted/);
 assert.equal(geometry.drawRange.count,57);
});

test('mirror renders on calm visible water only and restores its target on failure',()=>{
 const camera=new T.PerspectiveCamera(27,1,.02,60);
 frameCamera(camera,initial(),800,500);
 const scene=new T.Scene(),bg=scene.background=new T.Color(0xe06748);
 const uniforms={image:{},live:{},mirrorVP:{value:new T.Matrix4()}},stats={reflections:0};
 const pass=mirror(scene,uniforms,stats);
 const main=new T.WebGLRenderTarget(),info={render:{calls:0}};
 let target=main;
 const fake={info,getRenderTarget(){return target},setRenderTarget(t){target=t},
   render(s,c){assert.equal(c.layers.mask,1<<MIRROR);assert.notEqual(target,main);info.render.calls++}};
 const frame={camera,time:5,level:2,wind:.18,daylight:1};
 for(const [level,wind,quick,area] of [[0,0,false,.4],[1,0,false,.4],[2,1,false,.2],[3,.1,true,.5],[3,.1,false,0]]){
   pass.update(fake,{...frame,level,wind,quick},area,[]);
 }
 assert.equal(stats.reflections,0);
 for(const t of [5,5,5.01])pass.update(fake,{...frame,time:t},.26,[]);
 assert.equal(stats.reflections,1);assert.ok(uniforms.live.value>.9);
 pass.update(fake,{...frame,time:5.5,level:3},.16,[]);
 assert.equal(stats.reflections,2);assert.equal(stats.reflectionSize,512);
 assert.equal(target,main);assert.equal(scene.background,bg);
 const damaged={...fake,render(){throw new Error('lost')}};
 assert.throws(()=>pass.update(damaged,{...frame,time:6},.21,[]),/lost/);
 assert.equal(target,main);assert.equal(scene.background,bg);
 pass.release();assert.equal(uniforms.image.value,null);assert.equal(stats.reflectionSize,0);
});

test('brass carries corrosion and varying normals, timber has different grain',()=>{
 const brass=makeFinish('brass'),wood=makeFinish('oak');
 const bytes=brass.orm.image.data;
 assert.ok(bytes.some((v,i)=>i%4===0&&v>100));
 assert.ok(bytes.some((v,i)=>i%4===2&&v<150));
 assert.ok(bytes.some((v,i)=>i%4===2&&v===255));
 assert.ok(brass.normal.image.data.some((v,i)=>i%4===0&&v<119));
 assert.notDeepEqual(brass.normal.image.data,wood.normal.image.data);
 assert.equal(wood.normal.wrapS,T.RepeatWrapping);
});

test('weather drives the lens, wet surfaces and dusk independently of the title',()=>{
 const weatherState=Object.freeze({wet:.84,rain:.98,fog:.27,wind:.54,overcast:.8});
 const ctx={world:{weatherState},graphics:{level:3}};
 const input={daylight:.37,active:true,moisture:.2};
 const wet=conditions(ctx,input),dry=conditions(ctx,{...input,active:false});
 assert.equal(wet.level,3);assert.equal(wet.wet,.84);
 assert.ok(wet.damp>.7&&wet.night&&wet.mist>.27);
 assert.ok(wet.brightness<dry.brightness);
 assert.equal(dry.wet,0);assert.equal(dry.rain,0);assert.equal(dry.damp,.2);
 assert.notEqual(wet.lightKey,dry.lightKey);
});

test('composed physical shaders keep directives on their own lines and use actual texture channels',()=>{
 const coatings=finishes();
 for(const name of ['oak','brass','china','slate']){
   const m=new T.MeshStandardMaterial({name,metalness:name==='brass'?.75:0});
   const item=new T.Mesh(new T.BoxGeometry(),m);
   coatings.attach(item);
   assert.ok(m.roughnessMap?.isDataTexture&&m.normalMap?.isDataTexture);
   if(name==='brass')assert.equal(m.metalnessMap,m.roughnessMap);
   const shader={...T.ShaderLib.standard,uniforms:{}};
   m.onBeforeCompile(shader);
   assert.doesNotMatch(shader.fragmentShader,/[^\s]#(?:include|define|ifdef)/);
   assert.match(shader.fragmentShader,/roomLight\(vFinish/);
 }
});

test('a stationary held view responds to moisture, weather, time and quality changes',()=>{
 const c={graphics:{level:2},time:{worldSeconds:1000},glass:{moisture:.2},
   world:{weatherState:{wet:0,rain:0}},player:{position:{x:1,z:2}}};
 const keys=[heldInputs(c)];
 for(const change of [()=>c.glass.moisture=.32,()=>c.world.weatherState.rain=1,
   ()=>c.time.worldSeconds++,()=>c.graphics.level=0,()=>c.player.position.z=3]){
   change();keys.push(heldInputs(c));
 }
 assert.equal(new Set(keys).size,6);
 assert.equal(heldInputs(c),keys.at(-1));
});

test('shared cottage programs preserve trim oxidation and confine caustics to the sill',()=>{
 const coatings=finishes(),geo=new T.PlaneGeometry();
 function prepare(name,metalness=0){
   const m=new T.MeshStandardMaterial({name,metalness,map:metalness?null:new T.Texture()});
   const item=new T.Mesh(geo,m);
   coatings.attach(item);
   if(m.map)castLight(item,{});
   const shader={...T.ShaderLib.standard,uniforms:{}};
   m.onBeforeCompile(shader);
   return {m,shader,source:[m.customProgramCacheKey(),shader.vertexShader,shader.fragmentShader]};
 }
 const brass=prepare('brass',.82);
 assert.match(T.ShaderChunk.roughnessmap_fragment,/vec4 texelRoughness\s*=/);
 assert.match(brass.shader.fragmentShader,/#include <roughnessmap_fragment>[\s\S]*float oxide=texelRoughness\.r/);
 const oxide=m=>m.roughnessMap.image.data.some((value,i)=>i%4===0&&value!==0);
 assert.ok(oxide(brass.m));
 for(const [name,metalness] of [['gold',.86],['enamel',.48]]){
   const trim=prepare(name,metalness);
   assert.deepEqual(trim.source,brass.source);
   assert.equal(trim.m.metalness,metalness);
   assert.equal(trim.m.metalnessMap,trim.m.roughnessMap);
   assert.equal(oxide(trim.m),false);
 }
 const oak=prepare('oak');
 assert.equal(oak.shader.uniforms.uSill.value,true);
 assert.match(oak.shader.fragmentShader,/if\(uSill\)\{[\s\S]*outgoingLight\+=vec3\(1\.,\.69,\.22\)/);
 for(const name of ['walnut','tea','china']){
   const other=prepare(name);
   assert.deepEqual(other.source,oak.source);
   assert.equal(other.shader.uniforms.uSill.value,false);
   assert.notEqual(other.m.normalMap,oak.m.normalMap);
   assert.notEqual(other.m.roughnessMap,oak.m.roughnessMap);
 }
});
