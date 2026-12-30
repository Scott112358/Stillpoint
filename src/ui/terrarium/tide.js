import * as T from 'three';
import {mesh,radius} from './craft.js';
import {mirror} from './reflection.js';

const vertexShader=`
 varying vec3 world;
 varying vec2 basin;
 void main(){
   world=(modelMatrix*vec4(position,1.)).xyz;
   basin=position.xz;
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`;
const fragmentShader=`
 varying vec3 world;
 varying vec2 basin;
 uniform mat4 mirrorVP;
 uniform sampler2D image;
 uniform vec3 key;
 uniform float light,live,seconds,chop,rain,shore,detail;
 void main(){
   vec3 V=normalize(cameraPosition-world);
   float t=seconds*.87,z=basin.y;
   float drift=sin(.11*basin.x+.057*z+t*.72);
   float a=sin(basin.x*.23+z*1.21+t*1.34+1.26*drift);
   float b=sin(basin.x*.09-z*.65+t*1.84+.92*a);
   float c=sin(.57*basin.x+z*1.78+a+drift+t*2.4);
   vec2 slope=vec2(b+.35*c,a+.48*c)*(.025+chop*.054);
   if(rain>.01&&detail>0.){
     vec2 p=basin*.29;
     vec2 cell=floor(p);
     float age=fract(t*1.31+fract(dot(cell,vec2(.317,.913))));
     vec2 offset=fract(p)-.5;
     slope+=rain*offset*exp(-abs(length(offset)-age*.42)*49.)*(1.-age);
   }
   vec3 N=normalize(vec3(slope.x,1.,slope.y));
   float f=pow(1.-clamp(dot(V,N),0.,1.),4.);
   float sun=pow(max(0.,dot(reflect(-V,N),key)),105.);
   vec3 sky=mix(vec3(.012,.036,.073),vec3(.11,.43,.55),light);
   vec3 reflected=sky;
   if(live>.001){
     vec4 h=mirrorVP*vec4(world,1.);
     vec2 at=.5+.5*h.xy/h.w+slope*.082;
     float inside=max(abs(at.x-.5),abs(at.y-.5));
     vec3 scene=texture2D(image,at).rgb;
     float depth=smoothstep(shore+38.,shore+112.,z);
     float openSky=smoothstep(.34,.74,scene.b);
     scene=mix(scene,sky,.45*openSky+.15*depth)*mix(1.,.42,depth);
     reflected=mix(sky,scene,live*(1.-smoothstep(.464,.5,inside)));
   }
   float foam=1.-smoothstep(.12,1.15,abs(z-shore-2.15-.31*a-.25*b));
   float glint=smoothstep(2.3,3.,a+b+c)*(.12+.13*f);
   vec3 gleam=vec3(1.,.86,.58)*sun*.71+vec3(.68,.94,.95)*(glint+foam*.79);
   float strength=.062+.19*f+.23*live;
   strength*=mix(.69,1.,step(shore,z));
   gl_FragColor=vec4(reflected+gleam*(.21+.79*light)/strength,strength);
   #include <colorspace_fragment>
 }`;

function patches(ctx){
 const out=[],shore=ctx.layout.SEA_Z;
 const arc=(cx,cz,w,d,a,n)=>Array.from({length:n+1},(_,i)=>{
   const angle=a*(i*2/n-1);
   return [cx+w*Math.sin(angle),cz+d*Math.cos(angle)];
 });
 out.push(arc(0,0,radius-.25,radius-.25,Math.acos((shore+1)/(radius-.25)),60));
 const p=ctx.world?.pond||{x:-55,z:15,rx:13.75,rz:9.35};
 out.push(arc(p.x,p.z,p.rx-.4,p.rz-.4,Math.PI,24));
 for(const {x0,z0,x1,z1} of ctx.world?.marina?.basins||[])
   out.push([[x0,z0],[x0,z1],[x1,z1],[x1,z0]]);
 return out;
}

// If a roof or the edge of the case hides the entire patch, skip future
// mirror renders for this lens. Never wait for the GPU to answer. The
// next camera move conservatively makes the water visible again.
function visibility(gl,surface){
 const target=gl.ANY_SAMPLES_PASSED_CONSERVATIVE;
 const lens=new T.Matrix4();
 let query,open=false,submitted=false,pending=false,visible=true,count=0;
 surface.onBeforeRender=()=>{
   if(!pending||!query)return;
   gl.beginQuery(target,query);open=true;
 };
 surface.onAfterRender=()=>{
   if(!open)return;
   gl.endQuery(target);open=pending=false;submitted=true;
 };
 function release(){
   if(open)gl.endQuery(target);
   if(query)gl.deleteQuery(query);
   query=null;open=pending=submitted=false;visible=true;count=0;
 }
 function test(matrix,eligible){
   if(!eligible||!target){
     if(query)release();
     return true;
   }
   if(!lens.equals(matrix)){
     release();lens.copy(matrix);return true;
   }
   if(submitted&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
     visible=!!gl.getQueryParameter(query,gl.QUERY_RESULT);
     submitted=false;
   }
   if(!submitted&&count++%(visible?24:5)===0){
     query??=gl.createQuery();pending=!!query;
   }
   return visible;
 }
 return {release,test,finish:surface.onAfterRender};
}

export function tide(ctx,parent,scene,stats){
 const water=patches(ctx),pts=[];
 for(const region of water)for(let i=2;i<region.length;i++){
   for(const [x,z] of [region[0],region[i-1],region[i]])pts.push(x,.075,z);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 const u={
   image:{value:null},key:{value:new T.Vector3()},mirrorVP:{value:new T.Matrix4()},
   live:{value:0},light:{value:1},seconds:{value:0},chop:{value:0},
   shore:{value:ctx.layout.SEA_Z},rain:{value:0},detail:{value:0}
 };
 const surface=mesh(parent,geometry,new T.ShaderMaterial({
   uniforms:u,vertexShader,fragmentShader,transparent:true,depthWrite:false,side:T.DoubleSide
 }));
 surface.material.forceSinglePass=true;surface.renderOrder=-4;
 const pass=mirror(scene,u,stats);
 const check=visibility(ctx.renderer.getContext(),surface);
 const p=new T.Vector3(),vp=new T.Matrix4();
 function screenArea(camera){
   vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(parent.matrixWorld);
   let area=0;
   for(const region of water){
     let l=1,r=-1,t=-1,b=1;
     for(const [x,z] of region){
       p.set(x,.075,z).applyMatrix4(vp);
       l=Math.min(l,p.x);r=Math.max(r,p.x);t=Math.max(t,p.y);b=Math.min(b,p.y);
     }
     area+=Math.max(0,Math.min(1,r)-Math.max(-1,l))*Math.max(0,Math.min(1,t)-Math.max(-1,b))*.25;
   }
   return area;
 }
 const ribbons=[];
 for(const sign of [-1,1])for(let j=0;j<9;j++){
   const a=j/9,b=(j+.81)/9;
   for(const [t,k] of [[a,1],[a,-1],[b,-1],[a,1],[b,-1],[b,1]])
     ribbons.push(sign*(.095+.32*t+k*.031*(1-t)),0,-.23-t);
 }
 const wake=new T.BufferGeometry();
 wake.setAttribute('position',new T.Float32BufferAttribute(ribbons,3));
 const foam=new T.InstancedMesh(wake,new T.MeshBasicMaterial({
   color:0xc6fff7,transparent:true,opacity:.55,side:T.DoubleSide,depthWrite:false
 }),12);
 foam.material.forceSinglePass=true;foam.visible=false;
 foam.renderOrder=-3;foam.frustumCulled=false;parent.add(foam);
 const pose=new T.Object3D();
 function update(frame,coarse){
   const {camera,time,daylight,sun,rain,wind,quick,level}=frame;
   const area=screenArea(camera);
   surface.visible=area>0;
   const visible=check.test(vp,!quick&&level>=2&&area>.0004&&wind<.95&&!frame.soft);
   stats.waterVisible=surface.visible&&visible;
   u.seconds.value=time;u.key.value.copy(sun).normalize();
   u.light.value=daylight;u.chop.value=wind;u.rain.value=rain;
   u.detail.value=quick?0:level;
   pass.update(ctx.renderer,frame,visible?area:0,coarse);
   // Three prepares the shader even for an empty instance list.
   foam.count=0;foam.visible=false;
   if(!surface.visible)return;
   foam.material.opacity=.21+.44*daylight;
   for(const {x,z,yaw,len,src} of ctx.life?.boats?.list||[]){
     if(foam.count>=12||!src||src.amp!=null||z<ctx.layout.SEA_Z||Math.hypot(x,z)>296)continue;
     const span=Math.min(26,len*2.2);
     if(Math.hypot(x-span*Math.sin(yaw),z-span*Math.cos(yaw))>296)continue;
     pose.position.set(x,.13,z);pose.rotation.y=yaw;
     pose.scale.setScalar(span);pose.updateMatrix();
     foam.setMatrixAt(foam.count++,pose.matrix);
   }
   if(foam.count){foam.visible=true;foam.instanceMatrix.needsUpdate=true;}
 }
 return {update,finish:check.finish,release(){check.release();pass.release()}};
}
