import * as T from 'three';
import {makeCottage,cottageLight} from '../cottage.js';
import {scale,soil,radius,group} from './craft.js';
import {garden} from './garden.js';
import {land} from './land.js';
import {buildings,houses,landscape} from './streets.js';
import {vessel} from './case.js';
import {glass} from './glass.js';
import {life} from './life.js';
import {tide} from './tide.js';
import {MIRROR,CANOPY} from './reflection.js';
import {conditions,lights,climate,castLight} from './climate.js';
import {finishes} from './finishes.js';
const RAD=Math.PI/180;
export function frameCamera(camera,pose,W,H){
 camera.userData.street=pose.flat||0;
 const {yaw,tilt,zoom,x,z,centred}=pose;
 const portrait=W<.93*H;
 const width=T.MathUtils.lerp(portrait?.89:.56,.94,+centred);
 const D=Math.max(T.MathUtils.lerp(portrait?9:5.49,5.22,+centred),4.22*H/(W*width));
 const target=new T.Vector3(x,pose.height??soil+.385/zoom,z),d=D;
 camera.position.set(Math.sin(yaw)*Math.cos(tilt)*d,Math.sin(tilt)*d,Math.cos(yaw)*Math.cos(tilt)*d).add(target);
 camera.lookAt(target);camera.aspect=W/H;
 camera.near=Math.max(.02,d-3.7);camera.zoom=zoom;
 camera.setViewOffset(W,H,portrait?0:-W*.19*(1-centred),pose.shift?H*pose.shift:portrait?H*.224*(1-centred):0,W,H);
 if(pose.vertical){
   const e=camera.projectionMatrix.elements;
   e[5]*=pose.vertical;
   if(pose.flat){
     // At street level, use the same parallel rays all the way to the
     // corners. Blend homogeneous depth as well as W so near/far clipping
     // remains valid. Both projections agree at the focal plane.
     const a=pose.flat,n=camera.near,f=camera.far;
     e[10]=(1-a)*e[10]-a*2*d/(f-n);
     e[14]=(1-a)*e[14]-a*d*(f+n)/(f-n);
     e[11]=a-1;
     e[15]=a*d;
   }
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 }
 camera.updateMatrixWorld();
 return {room:target,open:T.MathUtils.smoothstep(Math.max((tilt/RAD-30)/22,(zoom-1.25)/.68),0,1)};
}
export const initial=()=>({yaw:0,tilt:25*RAD,zoom:1,x:0,z:0,centred:0});

// Moving SwiftShader views are fill-rate limited. Keep all landmarks and
// lighting, but omit hidden mouldings and use diffuse reflections until still.
function motionPass(scene){
 const parts=[],surfaces=[];
 scene.traverse(obj=>{
   const geo=obj.geometry,m=obj.material;
   if(geo?.userData.coarse)parts.push(geo);
   if(!m?.isMeshStandardMaterial)return;
   const flat=new T.MeshLambertMaterial({color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side,
     transparent:m.transparent,depthWrite:m.depthWrite,opacity:m.opacity,alphaTest:m.alphaTest});
   const base=obj.userData.dry||(m.name&&m.name!=='oak'
     ?new T.MeshPhongMaterial({color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side,
       shininess:Math.round(50*(1-m.roughness)),specular:m.metalness?0xd6a552:0x343331}):m);
   surfaces.push({obj,m,flat,base});
 });
 const update=(moving,level)=>{
   for(const geo of parts)geo.setDrawRange(0,moving?geo.userData.coarse:Infinity);
   for(const {obj,m,flat,base} of surfaces)obj.material=moving?flat:level<1?base:m;
 };
 update.dispose=()=>{
   for(const {obj,m,flat,base} of surfaces){
     obj.material=m;
     flat.dispose();
     if(base!==m)base.dispose();
   }
 };
 return update;
}
// Only defer the room on a steep, forward-facing approach. Trace the
// actual corner rays (including the parallel handover) through the clear
// space above the disc. The convex footprint must fit inside the soil,
// clear the cup and trailing leaves, and miss the windows and walls.
export function insideVillage(camera,pose,open){
 if(open!==1||!(pose.tilt>1&&Math.abs(pose.yaw+.21)<.3))return false;
 const near=new T.Vector3(),far=new T.Vector3(),hit=new T.Vector3();
 for(const x of [-1,1])for(const y of [-1,1]){
   near.set(x,y,-1).unproject(camera);far.set(x,y,1).unproject(camera);
   if(!(near.y>1.4&&far.y<soil&&Math.abs(near.x)<3&&near.z>-.95&&near.z<4))return false;
   hit.lerpVectors(near,far,(near.y-soil)/(near.y-far.y));
   if(!(Math.hypot(hit.x,hit.z)<radius*scale*.975&&Math.abs(hit.x)<.62))return false;
   hit.lerpVectors(near,far,(near.y-1.4)/(near.y-far.y));
   if(!(Math.abs(hit.x)<.62))return false;
 }
 return true;
}

export function terrarium(ctx,soft,deferRoom=false){
 const r=ctx.renderer;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(27,1,.02,60);
 scene.background=new T.Color('#d7e8e6');
 const hemi=new T.HemisphereLight(0xfff4dc,0xcaa787,1.8);
 const sun=new T.DirectionalLight(0xffe1ad,2.55);sun.position.set(-.5,.8,-.8);
 const fill=new T.DirectionalLight(0xbbe6ff,1);fill.position.set(1,1,2);
 scene.add(hemi,sun,fill);
 const stats={reflections:0,reflectionCalls:0,reflectionSize:0,lightPasses:0,cacheHits:0};
 if(ctx.stats)ctx.stats.terrarium=stats;
 const air=climate(scene,stats),finishing=finishes();
 for(const light of [hemi,sun,fill])light.layers.enable(MIRROR);
 const retained=soft?rtVillage():null;
 if(retained){
   for(const light of [hemi,sun,fill])light.layers.enable(1);
   camera.layers.enable(1);
 }
 const room=group(scene);
 let outside,jar,motion;
 function furnish(){
   outside=makeCottage(T,room);
   jar=vessel(room);
   finishing.attach(room);
   room.traverse(o=>{
     const m=o.material;
     if(m?.isMeshStandardMaterial&&m.map&&m.normalMap)castLight(o,air.uniforms);
   });
   motion=motionPass(room);
   if(retained){
     retained.clear();
     room.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.layers.set(1)});
   }
 }
 if(!deferRoom)furnish();
 // Light shafts and dust can pass over a close-up even when the room is hidden.
 const lightFrame=cottageLight(T,scene);
 const village=group(scene,0,soil);
 village.rotation.y=-.21;village.scale.setScalar(scale);
 let stamp,windows,animate,parts,water;
 const coarse=[];
 function refresh(){
   const next=landscape(ctx);
   if(stamp===next)return;
   water?.release();parts?.dispose();air.invalidate();coarse.length=0;
   const stale=new Set();
   village.traverse(o=>{
     if(o.isInstancedMesh)stale.add(o);
     stale.add(o.geometry);stale.add(o.material);stale.add(o.material?.map);
   });
   for(const item of stale)item?.dispose();
   village.clear();
   const shadow=land(ctx,village),blocks=buildings(ctx);
   windows=houses(village,blocks,shadow);
   garden(ctx,village,blocks,shadow);
   finishing.attach(village);
   village.traverse(o=>{if(o.userData.ground)castLight(o,air.uniforms)});
   if(retained){
     retained.clear();
     village.traverse(o=>{
       if(!o.isMesh||o.material.transparent)return;
       o.layers.set(1);
       // Fill depth in front of the plinth and the room first.
       o.renderOrder=-1;
     });
   }
   animate=life(ctx,village,blocks);
   parts=motionPass(village);
   village.traverse(o=>{
     if(!o.isMesh||o.material.transparent||o.userData.ground)return;
     o.layers.enable(MIRROR);
     if(!o.isInstancedMesh)o.layers.enable(CANOPY);
     if(o.geometry.userData.coarse)coarse.push(o.geometry);
   });
   water=tide(ctx,village,scene,stats);
   stamp=next;
 }
 refresh();
 const rt=new T.WebGLRenderTarget(1,1,{depthBuffer:true,samples:soft?0:4,colorSpace:T.SRGBColorSpace});
 // Keep the small motion target alongside the settled one during a gesture.
 // Alternating them used to destroy both colour and depth storage each time.
 const movingTarget=soft?rt.clone():rt;
 // Retain only opaque geometry while the camera and its lighting are fixed.
 // Copy depth as well so moving villagers disappear behind the same walls.
 function rtVillage(){
   const position=new T.Matrix4(),projection=new T.Matrix4();
   let light,engraving,saved;
   function clear(){saved?.dispose();saved=null}
   function draw(output,daylight,name){
     const {width,height}=output;
     const gl=r.getContext();
     if(!saved||saved.width!==width||saved.height!==height||light!==daylight||name!==engraving||
       !position.equals(camera.matrixWorld)||!projection.equals(camera.projectionMatrix)){
       saved??=output.clone();saved.setSize(width,height);
       light=daylight;engraving=name;position.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
       camera.layers.set(1);
       try{r.setRenderTarget(saved);r.render(scene,camera)}
       finally{camera.layers.enable(0)}
     }else stats.cacheHits++;
     r.setRenderTarget(output);
     const src=r.properties.get(saved).__webglFramebuffer,dst=r.properties.get(output).__webglFramebuffer;
     if(!src||!dst){clear();r.render(scene,camera);return}
     gl.bindFramebuffer(gl.READ_FRAMEBUFFER,src);
     try{gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)}
     finally{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,dst)}
     const background=scene.background;
     scene.background=null;r.autoClear=false;camera.layers.set(0);
     try{r.render(scene,camera)}
     finally{scene.background=background;camera.layers.enable(1)}
   }
   return {draw,clear};
 }
 const present=glass(rt);
 const shutter=new T.Color(0x825b4b);
 const point=new T.Vector3();
 function project(x,y,z){
   point.set(x,y,z).applyMatrix4(village.matrixWorld).project(camera);
   return {x:(point.x+1)*innerWidth/2,y:(1-point.y)*innerHeight/2};
 }
 let sampled,phase,frozen=false;
 function render({pose,time,daylight=1,name,moisture=0,active,quick,watching,cacheable=true}){
   // The model can outlive its host menu. Never advance its effects by
   // all the time spent paused or away when the observer reopens it.
   const still=active&&(ctx.time?.paused||ctx.time?.hold);
   if(sampled==null||time<sampled||time===0)phase=time;
   else if(!still&&!frozen)phase+=time-sampled;
   frozen=still;
   sampled=time;time=phase;
   const W=innerWidth,H=innerHeight;
   const {open}=frameCamera(camera,pose,W,H);
   room.visible=!insideVillage(camera,pose,open);
   if(room.visible&&!outside)furnish();
   const frame=conditions(ctx,{daylight,moisture,active,time,camera,soft,quick:soft&&quick});
   const level=frame.level;
   stats.level=level;stats.deferred=!outside;
   if(room.visible)motion?.(frame.quick,level);
   parts?.(frame.quick,level);
   const ratio=soft?(quick?Math.min(1,444/W,318/H):watching?Math.min(1,765/W,540/H):Math.min(1.24,1360/W,890/H)):
     level===0?Math.min(1.08,1360/W,890/H):level===1?Math.min(1.22,1680/W,1160/H):Math.min(1.4,1920/W,1360/H);
   const output=quick?movingTarget:rt;
   output.setSize(Math.max(1,Math.round(W*ratio)),Math.max(1,Math.round(H*ratio)));
   lights({scene,hemi,sun,fill},frame);
   finishing.update(frame);
   windows.material.color.set(0xffedc3).lerp(shutter,daylight);
   stats.hearth=false;
   if(room.visible){
     jar.update(name,open);
     stats.hearth=outside.update(frame);
   }
   ctx.audio?.ambience?.cottage?.(room.visible?pose:null);
   lightFrame(frame);
   animate(time,daylight,camera,active);
   const old=r.autoClear,target=r.getRenderTarget();
   try{
     r.autoClear=true;
     air.update(r,frame,coarse);
     water.update(frame,coarse);
     if(retained&&watching&&cacheable&&!quick&&(daylight===1||daylight===0))retained.draw(output,frame.lightKey,name);
     else {r.setRenderTarget(output);r.render(scene,camera)}
     present(r,camera,1-open,frame,output);
   }finally{water.finish();r.setRenderTarget(target);r.autoClear=old}
 }
 return {render,project,village,camera,scene,refresh,stats,
   release(){ctx.audio?.ambience?.cottage?.(null);sampled=undefined;retained?.clear();air.release();water.release();rt.setSize(1,1);movingTarget.setSize(1,1)}};
}
