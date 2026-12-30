import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Matrix4, PerspectiveCamera, Vector3} from 'three';
import {frameCamera} from '../src/ui/terrarium/view.js';
import {life} from '../src/ui/terrarium/life.js';
import {scale,soil} from '../src/ui/terrarium/craft.js';
import {flight,LOW} from '../src/ui/terrarium/voyage-path.js';
import {streetBand,route} from '../src/ui/terrarium/voyage.js';
import {PixelView} from '../src/pixel/view.js';
import {approach,crossing,handover,transfer} from '../src/ui/terrarium/handover.js';

const screens=[[390,844],[716,466],[1280,720],[1920,1080],[2560,1440]];

test('the miniature follows the street all the way to each corner of a moving crop',()=>{
 for(const [W,H] of screens)for(const dpr of [1,1.5])for(const n of [.1,.319,.418,.85,1.12,LOW]){
   const x=-72+n*4,z=126.5-n*5,view={cam:{x,z},W:W*dpr,H:H*dpr};
   const pose=flight(n,view,W,H),camera=new PerspectiveCamera(27,W/H,.02,60);
   frameCamera(camera,pose,W,H);
   const ppm=16*dpr*2**-n;
   for(const a of [-.5,.5])for(const b of [-.5,.5]){
     const point=new Vector3((x+a*W/ppm)*scale,soil,(z+b*H/ppm)*scale)
       .applyAxisAngle(new Vector3(0,1,0),-.21);
     const p=point.clone().project(camera);
     assert.ok(Math.abs(p.x/2-a)*W<.01&&Math.abs(-p.y/2-b)*H<.01);
     assert.ok(p.z>-1&&p.z<1);
     assert.ok(p.unproject(camera).distanceTo(point)<1e-8);
   }
 }
});

test('slow frames cannot skip the handover in either direction, including reversals',()=>{
 for(const [W,H] of screens){
   const {span}=streetBand({W,H},0),zone=crossing(span);
   assert.ok(zone.start===span&&zone.end>span&&zone.end<=LOW);
   for(const [from,to] of [[-1,6.8],[6.8,-1]]){
     const levels=[];
     let last=from;
     while(last!==to){
       const next=approach(last,to,zone);
       assert.ok((next-last)*(to-last)>0&&levels.length<7);
       if(next>zone.start&&next<zone.end){
         assert.ok((approach(next,from,zone)-next)*(to-from)<0);
         levels.push(next);
       }
       last=next;
     }
     assert.ok(levels.length>=3);
   }
 }
});

test('partial zoom stops settle on one renderer and a reversal reuses the last submitted blend',()=>{
 for(const [W,H] of screens){
   const {span}=streetBand({W,H},0),zone=crossing(span);
   for(const dt of [.016,.17]){
     let hand=0;
     const outside=span+.01;
     for(let i=0;i<120;i++)hand=transfer(hand,0,outside,outside,zone,dt);
     assert.equal(hand,.25);
     const reverse=transfer(hand,hand,span,span,zone,dt);
     assert.ok(reverse<hand&&reverse>=0);
     assert.ok(transfer(hand,hand,outside,span,zone,dt)>0);
     for(let i=0;i<60;i++)hand=transfer(hand,hand,outside,outside,zone,dt);
     assert.equal(hand,1);
     assert.equal(transfer(hand,hand,outside+.1,outside,zone,dt),1);
     for(let i=0;i<60;i++)hand=transfer(hand,hand,span,span,zone,dt);
     assert.equal(hand,0);
   }
 }
});

test('the outer street never reads beyond the target and restores its exact lens on error',()=>{
 const bridge=handover();
 for(const [W,H] of screens){
   const {span}=streetBand({W,H},0),zone=crossing(span);
   for(const n of [zone.start,span,zone.end]){
     const {native}=streetBand({W,H},n);
     const view={W,H,zoom:native,factor:2**-n,magnify(v){this.factor=this.zoom*v}};
     const before=view.factor;
     assert.throws(()=>bridge.capture(view,rt=>{
       assert.equal(rt.width,W);assert.equal(rt.height,H);
       assert.ok(view.factor>=native);
       throw new Error('draw interrupted');
     }),/draw interrupted/);
     assert.ok(Math.abs(view.factor-before)<1e-9);
   }
 }
 bridge.release();
});

test('software keeps two visible intermediate frames and restores scissoring afterwards',()=>{
 const screen={W:716,H:466};
 const through=route(screen,6.8,true);
 assert.ok(through.start>=.64&&through.start<.72);
 assert.deepEqual(route(screen,0,true),through);
 assert.ok(route(screen,1.12,true).start>1.12);
 assert.ok(route(screen,6.8,false).start>1.12);
 const zone=crossing(.6,true);
 let hand=0;
 for(const target of [.61,.59]){
   for(let i=0;i<3;i++){
     hand=transfer(hand,hand,target,target,zone,.17);
     if(i<2)assert.ok(hand>0&&hand<1);
     else assert.equal(hand,+(target>.6));
   }
 }
 const bridge=handover(),rt={scissor:{set(){}}};
 const view={W:1280,H:720,RW:1772,RH:998,zoom:.723,factor:.6,
   magnify(f){this.blitMat.uniforms.lens.value=f},
   U:{uPause:{value:0}},blitMat:{uniforms:{lens:{value:1}}},
   passes:[],rt,ping:[],clip:PixelView.prototype.clip};
 bridge.capture(view,output=>{
   view.clip(output);
   assert.ok(rt.scissorTest&&output.scissorTest);
   assert.ok(view.clipX>300&&view.clipY>130);
   view.U.uPause.value=1;view.clip(output);
   assert.equal(rt.scissorTest,false);
   view.U.uPause.value=0;view.clip(output);
   assert.ok(rt.scissorTest);
 },2/3);
 view.clip();
 assert.equal(rt.scissorTest,false);
 bridge.release();
});

test('night lamps and smoke soften at street height and restore on returning to the jar',()=>{
 const old=globalThis.document;
 const village=new Group(),camera=new PerspectiveCamera(27,1,.02,60);
 let animate;
 try{
   globalThis.document={createElement:()=>({getContext:()=>({canvas:{},createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
   animate=life({world:{lamps:[{x:1,z:0,r:8}]}},village,[]);
 }finally{
   if(old===undefined)delete globalThis.document;else globalThis.document=old;
 }
 const [halo,smoke]=village.children.filter(m=>m.isInstancedMesh&&m.geometry.type==='PlaneGeometry');
 const scene=pose=>{
   frameCamera(camera,pose,800,480);
   animate(0,0,camera,true);
   const matrix=new Matrix4();
   halo.getMatrixAt(0,matrix);
   return [matrix.elements[0],halo.material.opacity,smoke.material.opacity,smoke.material.color.r];
 };
 const jar={x:0,z:0,tilt:.45,yaw:0,zoom:1,centred:1};
 const outside=scene(jar);
 const near=scene(flight(1.4,{W:800,cam:{x:0,z:0}},800,480));
 assert.ok(near.every((value,i)=>value>0&&value<outside[i]));
 assert.deepEqual(scene(jar),outside);
});
