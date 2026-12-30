import * as T from 'three';
import {batch,canvas,texture,random} from './craft.js';

const body=['#973c32','#315779','#3d9687','#ffa52c','#7f4053','#e9d9bc','#f6edce'];
function instances(parent,geometry,material,max){
 const m=new T.InstancedMesh(geometry,material,max);
 m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;
 m.count=0;parent.add(m);return m;
}
function radial(){
 const g=canvas(96),a=g.createRadialGradient(48,48,0,48,48,48);
 for(const [t,colour] of [[0,'#fff'],[.15,'#fffb'],[.46,'#fff5'],[1,'#fff0']])a.addColorStop(t,colour);
 g.fillStyle=a;g.fillRect(0,0,96,96);return texture(g);
}
function windmill(parent){
 const x=-233,z=-36.5;
 const b=batch();
 b.tower('#efd2a2',x,0,z,7,4,19);
 b.tower('#844137',x,19,z,6,1,6);
 b.box('#4a4240',x,0,z+6,3,5,1.3);
 b.finish(parent);
 const wheel=batch();
 for(const i of [-1,1]){
   wheel.box('#773d22',0,i>0?0:-14,0,.65,14,.7);
   wheel.box('#773d22',i*7,0,0,14,.65,.7);
   wheel.box('#ffecbe',i*1.3,i>0?4:-14,0,2.4,10,.4);
   wheel.box('#ffecbe',i*9,-i*1.3,0,10,2.4,.4);
 }
 wheel.ball('#9b3428',0,0,0,1.6);
 const rotor=wheel.finish(parent);rotor.position.set(x,18,z+7.6);return rotor;
}

// The moving fleet and pedestrians use live poses, never simulated test paths.
export function life(ctx,parent,blocks){
 const lit=new T.MeshLambertMaterial(),col=new T.Color(),mat=new T.Object3D();
 const boxes=instances(parent,new T.BoxGeometry(),lit,3200);
 const glowMap=radial(),plane=new T.PlaneGeometry();
 const halos=instances(parent,plane,new T.MeshBasicMaterial({map:glowMap,transparent:true,depthWrite:false,
   blending:T.AdditiveBlending,color:0xff9431}),680);
 const puffs=instances(parent,plane,new T.MeshBasicMaterial({map:glowMap,transparent:true,depthWrite:false,opacity:.25}),110);
 const chimneys=blocks.filter(p=>p.flue).map(p=>p.flue);
 const shade=instances(parent,plane,new T.MeshBasicMaterial({map:glowMap,transparent:true,depthWrite:false,
   color:0x241523,opacity:.76}),450);
 const screen=new T.Vector3(),projection=new T.Matrix4();
 const mills=windmill(parent);
 const lamps=(ctx.world?.lamps||[]).filter(p=>p.z<169&&Math.hypot(p.x,p.z)<280);
 const sail=new T.BufferGeometry();
 sail.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,1,0,0,0,1],3));
 sail.computeVertexNormals();
 const sails=instances(parent,sail,new T.MeshBasicMaterial({side:T.DoubleSide}),64);
 const lights=instances(parent,new T.SphereGeometry(1,5,4),new T.MeshBasicMaterial({color:0xffe096}),600);
 const rng=random(117);
 const fireflies=Array.from({length:48},()=>{
   const a=(rng()-.5)*3.8;
   return [249*Math.sin(a),14+142*rng(),-249*Math.cos(a),rng()*10];
 });
 const sparkles=Array.from({length:78},()=>[rng()*340-170,180+109*rng(),rng()*6]);
 const objects=[boxes,halos,puffs,sails,lights,shade];
 function put(m,x,y,z,w,h,d,yaw=0,c){
   if(m.count>=m.instanceMatrix.count)return;
   mat.position.set(x,y,z); mat.scale.set(w,h,d);
   if(typeof yaw==='number')mat.rotation.set(0,yaw,0);
   else mat.quaternion.copy(yaw);
   mat.updateMatrix();m.setMatrixAt(m.count,mat.matrix);
   if(c!=null)m.setColorAt(m.count,col.set(c));m.count++;
 }
 const side=new T.Quaternion(),rot=new T.Quaternion();
 const flat=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
 // Suppress off-screen figure detail before updating the instance buffer.
 function inView(x,y,z){
   screen.set(x,y,z).applyMatrix4(projection);
   return Math.abs(screen.x)<1.4&&Math.abs(screen.y)<1.5;
 }
 function person(n,i,player,time,zoom){
   if(!n?.position||n.hidden||n.extHidden||n.inside||n.onBus||n.driving||n.despawned||n.life?.dead||n.object3D?.visible===false)return;
   const {x,z}=n.position;
   if(x*x+z*z>297*297||(zoom>3&&!inView(x,2,z)))return;
   const a=(player?n.appearance:n.look)||{};
   const coat=player?(a.coat&&a.coat!=='none'?a.coatColor:a.topColor):a.coat?.color||a.top;
   const hat=player&&a.accessory==='beanie'?a.accessoryColor:a.hat&&a.hatColor;
   const hair=hat||a.hairColor||(i%2?'#562c20':'#db9a41');
   const skin=a.skin||(i%5?'#efb173':'#975e45'),top=coat||body[i%body.length];
   const angle=(player?n.rotY:n.yaw)||0,sn=Math.sin(angle),cs=Math.cos(angle);
   const y=Math.max(.05,n.position.y||0),near=T.MathUtils.smoothstep(zoom,2,18);
   const k=(1-.54*near)*(player?1.19:a.H?Math.min(1.09,a.H/1.73):1);
   const piece=(dx,h,dz,w,hgt,d,c)=>put(boxes,x+k*(dx*cs+dz*sn),y+k*h,z+k*(dz*cs-dx*sn),w*k,hgt*k,d*k,angle,c);
   if(zoom>2||player)put(shade,x+.32*k,y+.09,z+.34*k,5*k,4.2*k,1,flat);
   if(zoom>3||player){
     const walking=player?['walk','run','carry'].includes(n.state):n.speed>.15;
     const stride=walking?.39*Math.sin(9*time+i):0;
     const legs=(player?a.legsColor:a.skirt?.color||a.legs)||'#424456';
     for(const side of [-1,1]){
       piece(.37*side,.65,side*stride,.58,1.2,.63,legs);
       piece(.37*side,.19,side*stride+.13,.63,.38,.8,(player?a.shoesColor:a.shoes)||'#392e31');
       piece(.87*side,1.96,-side*stride,.46,1.3,.65,top);
       piece(.87*side,1.32,-side*stride,.41,.41,.48,skin);
       piece(.34*side,3.35,.8,.18,.23,.1,'#342631');
     }
     piece(0,3.52,-.62,1.62,1.1,.56,hair);
     if(player&&a.accessory==='scarf')piece(0,2.66,0,1.84,.36,1.46,a.accessoryColor||'#bf4436');
   }
   piece(0,zoom>3||player?1.93:1.45,0,1.52,zoom>3||player?1.65:2.9,1.31,top);
   piece(0,3.45,0,1.55,1.6,1.55,skin);
   piece(0,4.27,0,1.72,.69,1.72,hair);
 }
 function mover(p,i,train,zoom,tint){
   const {x,z,yaw}=p;
   if(p.active===false||x==null||x*x+z*z>296*296||(zoom>3&&!inView(x,1,z)))return;
   const bus=p.isBus,large=bus||train;
   const w=large?4.5:3.2,h=large?6:2.7,d=large?14:5.6;
   if(zoom>2){
     put(shade,x+.5,.12,z+.6,w*2,d*2,1,flat);
     for(const k of [-1,1]){
       const dx=k*d*.29*Math.sin(yaw),dz=k*d*.29*Math.cos(yaw);
       put(boxes,x+dx,.52,z+dz,w+.23,1.04,1.08,yaw,'#2a2732');
       put(boxes,x+dx/.58,h*.47,z+dz/.58,w*.77,.47,.14,yaw,k>0?'#ffefbc':'#dc442d');
     }
   }
   const paint=tint??body[i%body.length];
   put(boxes,x,h*.5,z,w,h,d,yaw,train?'#287675':bus?'#eb3021':paint);
   put(boxes,x,h*.73,z,w+.15,h*.36,d*.92,yaw,'#2f4755');
   put(boxes,x,h,z,w,.6,d*.94,yaw,large?'#ffdf93':paint);
   if(large){
     put(boxes,x,1.91,z,w+.18,1.4,d*.94,yaw,'#2d3b42');
     for(let j=-5;j<7;j+=2.5)put(boxes,x+j*Math.sin(yaw),3.6,z+j*Math.cos(yaw),w+.2,4,.38,yaw,train?'#3c8c88':'#ed4026');
   }
 }
 return function update(time,daylight,camera,active){
   const night=1-daylight;
   for(const m of objects)m.count=0;
   mills.rotation.z=.42+time*.36;
   parent.getWorldQuaternion(rot);
   side.copy(rot).invert().multiply(camera.quaternion);
   const zoom=camera.zoom;
   projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(parent.matrixWorld);
   const traffic=ctx.life?.traffic,cars=traffic?.vehicles||[],free=traffic?.free?.cars;
   for(const [i,p] of cars.entries())mover(p,i,false,zoom,free?.has(p)?p.tint:null);
   // Player and borrowed cars stay in the parked fleet even while driven.
   // Read the real body, never the lane proxies other drivers steer around.
   if(free)for(const car of free)if(!cars.includes(car))mover(car,0,false,zoom,car.tint);
   if(ctx.life?.train)mover(ctx.life.train,0,true,zoom);
   for(const [i,b] of (ctx.life?.boats?.list||[]).entries()){
     const {x,z,yaw,len,wid}=b;
     if(Math.hypot(x,z)>296)continue;
     const k=z<160?1.05:1.55;
     put(boxes,x,.8,z,wid*k,1.8,len*k,yaw,'#803221');
     put(boxes,x,2,z,wid*k,1,len*k,yaw,'#f8e5c0');
     if(b.model==='sailboat'){
       put(boxes,x,7,z,.54,11,.54,yaw,'#614534');
       put(sails,x,3,z,1,10,5,yaw,i%2?'#fff3ce':'#ff7141');
       put(sails,x,3,z,1,7,4,yaw+Math.PI,'#ffeee6');
     }else{
       put(boxes,x,3.4,z,wid*.82*k,2.4,len*.62*k,yaw,i%2?'#ffc765':'#e97644');
       put(boxes,x,4.7,z,wid*.84*k,.8,len*.46*k,yaw,'#efeed5');
     }
   }
   person(ctx.player,0,true,time,zoom);
   for(const [i,n] of (ctx.npcs?.list||[]).entries())person(n,i,false,time,zoom);
   // The distant pools of light are deliberately oversized. At pavement
   // height the street uses a smaller falloff under each bulb.
   const near=camera.userData.street||0;
   if(night>.1){
     for(const p of lamps){
       const diameter=2*(p.r||8)*(1-.47*near);
       put(halos,p.x,.29,p.z,diameter,diameter,1,flat);
       put(lights,p.x,p.h||5,p.z,.62,.62,.62);
     }
     for(let z=178;z<255;z+=12)for(const x of [-50.6,-39.4]){
       put(halos,x,4,z,22,17,1,side);put(lights,x,6,z,.92,.92,.92);
     }
   }
   for(const [x,y,z,a] of fireflies){
     const k=Math.max(0,Math.sin(a+time))*1.1;
     if(k>.08){
       put(halos,x,y,z,14*k,14*k,1,side);
       put(lights,x,y,z,k,k,k);
     }
   }
   halos.material.opacity=(.22+.66*night)*(1-.36*near);
   const dusk=near*night;
   puffs.material.color.setRGB(1-.76*dusk,1-.69*dusk,1-.55*dusk);
   puffs.material.opacity=.25-.13*dusk;
   for(const [x,z,a] of sparkles){
     const k=Math.sin(a+time*1.71);
     if(k>.1&&Math.hypot(x,z)<296)put(boxes,x,.16,z,k*6,.2,.63,0,'#d5fff8');
   }
   for(const p of chimneys){
     for(let i=0;i<8;i++){
       const phase=p.x*.173+p.z*.291;
       const age=(time*(.23+.03*Math.cos(phase))+i/8+Math.abs(phase))%1,k=(age*8+2.1)*(1-age**6);
       put(puffs,p.x+age*age*14+Math.sin(phase+time+age*6)*age*2,p.y+age*24,p.z,k,k*1.4,1,side);
     }
   }
   for(const m of objects){
     m.instanceMatrix.needsUpdate=true;
     if(m.instanceColor)m.instanceColor.needsUpdate=true;
   }
 };
}
