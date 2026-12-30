import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3,Color,Group,Matrix4} from 'three';
import {life} from '../src/ui/terrarium/life.js';
import {flight,HIGH,SILL,MAX,nudge} from '../src/ui/terrarium/voyage-path.js';
import {frameCamera} from '../src/ui/terrarium/view.js';
import {scale,soil} from '../src/ui/terrarium/craft.js';
import {orbit} from '../src/ui/terrarium/orbit.js';
import {originAt} from '../src/ui/terrarium/voyage.js';

const sizes=[[640,414],[390,844],[1920,1080],[1200,1000]];
const locations=[[-72,126.5],[184,-180],[-218,-16],[27.45,255],[-133,-201]];
function visual(W,H,x,z,n,dpr=1){
 const pose=flight(n,{cam:{x,z},W:W*dpr},W,H);
 const cam=new PerspectiveCamera(27,1,.02,60);
 const {open}=frameCamera(cam,pose,W,H);
 const project=(a,b)=>new Vector3(a*scale,soil,b*scale).applyAxisAngle(new Vector3(0,1,0),-.21).project(cam);
 return {cam,pose,open,project};
}
test('shore, home and woodland paths line up with the live ground pixels in both directions',()=>{
 for(const [w,h] of sizes)for(const [x,z] of locations)for(const n of [0,.01,.31,.72,1.12,1.56,1.62])for(const ratio of [1,1.8]){
   const {project,open}=visual(w,h,x,z,n,ratio);
   assert.equal(open,1);
   const origin=project(x,z);
   assert(Math.hypot(origin.x,origin.y)<1e-6);
   const k=16*ratio*2**-n;
   for(const [a,b] of [[10,0],[0,7],[-5,-4]]){
     const p=project(x+a,z+b);
     assert.ok(Math.abs(p.x*w/2-k*a)<1);
     assert.ok(Math.abs(-p.y*h/2-k*b)<1);
   }
 }
});
test('the player remains in frame at each height and the camera can reverse without a snap',()=>{
 for(const [w,h] of sizes)for(const [x,z] of locations){
   let previous;
   for(let i=0;i<=760;i++){
     const {project}=visual(w,h,x,z,i/100);
     const p=project(x,z);
     assert.ok(Math.abs(p.x)<.96&&Math.abs(p.y)<.96&&p.z<1&&p.z>-1,JSON.stringify({w,h,x,z,i,p}));
     if(previous)assert.ok(p.distanceTo(previous)<.04);
     previous=p;
   }
   assert.equal(visual(w,h,x,z,HIGH).open,1);
   assert.equal(visual(w,h,x,z,SILL).open,0);
 }
});
test('side orbit and pan affect only the camera and ease away on rejoining the street',()=>{
 const view={cam:{x:20,z:33},W:960};
 const pose=flight(SILL,view,960,600),drift={x:0,z:0,yaw:0,tilt:0};
 nudge(pose,drift,450,-160,false,960,600);
 nudge(pose,drift,980,22,true,960,600);
 assert(Math.abs(drift.yaw)>1&&Math.hypot(drift.x,drift.z)<=.781);
 assert.notEqual(flight(MAX,view,960,600,drift).yaw,pose.yaw);
 assert.deepEqual(flight(1,view,960,600,drift),flight(1,view,960,600));
 assert.deepEqual(view,{cam:{x:20,z:33},W:960});
});
test('Jar keys and buttons use motion detail on software until the last gesture settles',()=>{
 let wheel,marked=0;
 const driver=orbit({addEventListener(type,fn){if(type==='wheel')wheel=fn}},
   {change(){},pick(){},mark(){marked++},hover(){},reduce:{matches:false}});
 const frame=t=>driver.update(t,false,true);
 const base=frame(0);assert(!base.moving);
 assert.equal(driver.key({code:'ArrowLeft'}),true);
 const first=frame(950);assert(first.moving);assert.notEqual(first.pose.yaw,base.pose.yaw);
 driver.key({code:'ArrowLeft',repeat:true});
 const second=frame(1100);assert(second.moving);assert.notEqual(second.pose.yaw,first.pose.yaw);
 assert(frame(1324).moving);assert(!frame(1326).moving);assert.deepEqual(frame(1500).pose,second.pose);
 driver.command('plus');assert(frame(1800).moving);assert(!frame(2100).moving);
 wheel({deltaY:70,stopPropagation(){},preventDefault(){}});assert(frame(2500).moving);
 driver.reset();assert.deepEqual(frame(2501),base);assert.equal(marked,0);
});
test('Escape remembers successive street steps from 3×, and respects stops and reversals',()=>{
 const three=-Math.log2(3);
 const two={level:-1,base:originAt(null,three,-1,10),at:3500};
 assert.equal(two.base,three);
 const one={level:0,base:originAt(two,-1,0,3650),at:6800};
 assert.equal(one.base,three);
 assert.equal(originAt(one,0,.56,8000),three);
 assert.equal(originAt(one,0,.56,9001),0);
 assert.equal(originAt(two,-1,three,3650),-1);
 assert.equal(originAt({base:0,level:-1,at:3700},-1,0,3750),-1);
 assert.equal(originAt(one,-1,0,7000),-1);
});
test('owned and borrowed cars each have one moving body and matching paint in the miniature',()=>{
 const original=globalThis.document;
 const own={x:11,z:54,yaw:1,tint:0x8f7ccf},loan={x:20,z:58,yaw:2,tint:0x40752e};
 const traffic={vehicles:[loan],free:{cars:new Set([own,loan])}};
 const scene=new Group(),camera=new PerspectiveCamera();
 let draw;
 try{
   globalThis.document={createElement:()=>({getContext:()=>({canvas:{},createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
   draw=life({life:{traffic}},scene,[]);
 }finally{
   if(original===undefined)delete globalThis.document;else globalThis.document=original;
 }
 const boxes=scene.children.find(m=>m.isInstancedMesh&&m.geometry.type==='BoxGeometry');
 const colours=car=>{
   const found=[],matrix=new Matrix4(),paint=new Color();
   for(let i=0;i<boxes.count;i++){
     boxes.getMatrixAt(i,matrix);
     if(matrix.elements[12]!==car.x||matrix.elements[14]!==car.z||Math.abs(matrix.elements[13]-1.35)>.01)continue;
     boxes.getColorAt(i,paint);found.push(paint.getHex());
   }
   return found;
 };
 draw(0,1,camera,true);assert.deepEqual(colours(own),[own.tint]);assert.deepEqual(colours(loan),[loan.tint]);
 const old={...own};own.x+=3;loan.active=false;
 draw(1,1,camera,true);assert.deepEqual(colours(own),[own.tint]);assert.deepEqual(colours(old),[]);assert.deepEqual(colours(loan),[]);
});
