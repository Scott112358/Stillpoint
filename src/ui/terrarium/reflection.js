import * as T from 'three';
import {soil,scale} from './craft.js';

// A layer is opt-in. Never draw the water, substrate, glass or cottage to
// the mirror. Both light-space and reflected passes can omit small trim.
export const MIRROR=2,CANOPY=3,waterline=soil+.075*scale;
export function coarseDraw(renderer,scene,camera,objects){
 const old=[];
 try{
   for(const g of objects){
     old.push(g.drawRange.count);
     g.setDrawRange(0,g.userData.coarse);
   }
   renderer.render(scene,camera);
 }finally{
   for(let i=0;i<old.length;i++)objects[i].setDrawRange(0,old[i]);
 }
}

// Reflect the basis in world Y, then reverse camera Y to preserve winding.
// Retain the original off-centre projection (title, portrait and pan).
export function mirrorPose(camera,other){
 other.matrixWorld.copy(camera.matrixWorld);
 const e=other.matrixWorld.elements;
 e[1]*=-1;e[9]*=-1;e[4]*=-1;e[6]*=-1;
 e[13]=2*waterline-e[13];
 other.matrixWorldInverse.copy(other.matrixWorld).invert();
 other.projectionMatrix.copy(camera.projectionMatrix);
 other.projectionMatrixInverse.copy(other.projectionMatrix).invert();
 other.matrixWorldAutoUpdate=false;
 other.layers.set(MIRROR);
 return other;
}

export function mirror(scene,uniforms,stats){
 const eye=new T.PerspectiveCamera(),position=new T.Matrix4(),projection=new T.Matrix4();
 let target,last=-Infinity,lighting,valid=false;
 const sky=new T.Color();
 function release(){
   target?.dispose();target=null;valid=false;uniforms.image.value=null;
   stats.reflectionSize=0;
 }
 function update(r,{camera,quick,level,time,lightKey,daylight,wind,soft,reflectionTime=time},coverage,objects){
   const u=uniforms;
   u.live.value=0;
   if(level<2){if(target)release();return}
   // Only worthwhile if calm water occupies at least a few screen pixels.
   if(quick||coverage<.0004||wind>=.95||camera.userData.street>.01||camera.position.y<waterline)return;
   const size=soft?(level===3?288:192):(level===3?512:320);
   const height=Math.max(72,Math.round(size/Math.max(1,camera.aspect)));
   const width=Math.max(72,Math.round(size*Math.min(1,camera.aspect)));
   const changed=!valid||target.width!==width||target.height!==height;
   const elapsed=Math.abs(reflectionTime-last);
   const moving=!position.equals(camera.matrixWorld)||!projection.equals(camera.projectionMatrix);
   // Reproject the previous capture from the water plane between updates.
   // Snapshots and held time can still move the camera.
   const due=elapsed>=(soft?.33:level===3?.065:.12);
   const snapshot=elapsed===0&&(moving||lighting!==lightKey);
   const turn=moving&&Math.abs(position.elements[0]-camera.matrixWorld.elements[0])>.16;
   if(changed||snapshot||turn||due){
     const previous=r.getRenderTarget(),background=scene.background;
     target??=new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace});
     target.setSize(width,height);
     mirrorPose(camera,eye);
     const calls=r.info.render.calls;
     try{
       scene.background=sky.setRGB(.055+.32*daylight,.10+.53*daylight,.22+.56*daylight);
       r.setRenderTarget(target);
       coarseDraw(r,scene,eye,objects);
       stats.reflectionCalls=r.info.render.calls-calls;
       stats.reflectionSize=Math.max(width,height);
       stats.reflections++;
       u.image.value=target.texture;
       u.mirrorVP.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
       position.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
       last=reflectionTime;lighting=lightKey;valid=true;
     }finally{scene.background=background;r.setRenderTarget(previous)}
   }
   u.live.value=(1-T.MathUtils.smoothstep(wind,.53,.95))*T.MathUtils.smoothstep(coverage,.0004,.004);
 }
 return {update,release,invalidate(){valid=false}};
}
