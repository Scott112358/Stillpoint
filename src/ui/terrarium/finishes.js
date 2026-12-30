import * as T from 'three';
import {random} from './craft.js';

// A tiny repeating height field and packed surface data. Red is the
// oxidation mask, G/B are the standard roughness and metalness channels.
export function makeFinish(kind){
 const size=128,count=size*size,rand=random(2731);
 const height=new Float32Array(count);
 const normal=new Uint8Array(count*4),orm=new Uint8Array(count*4);
 const wood=kind==='oak'||kind==='walnut',slate=kind==='slate',metal=kind==='brass';
 const wave=Math.PI*2/size;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=x+y*size,dx=x*wave,dy=y*wave,noise=rand()-.5;
   let h=noise*.09,rough=.88+noise*.22,oxide=0;
   if(wood){
     const grain=Math.sin(29*dy+1.7*Math.sin(dx*3)+.6*Math.sin(5*dx+3*dy));
     h=grain*.11+noise*.12;
     rough=.91+grain*.035+noise*.07;
   }else if(slate){
     const u=(x+4*Math.floor(y/8))%8;
     h=(u===7||y%8===7?-.8:y%8*.06)+noise*.29;
     rough=.85+noise*.21;
   }else if(metal){
     const fleck=Math.sin(dx*3+Math.sin(4*dy))+.58*Math.sin(5*dy+5*dx)+.55*Math.sin(dx*8-dy*9);
     oxide=T.MathUtils.smoothstep(fleck+noise*.88,.69,2.12);
     h+=oxide*noise*.28+.09*Math.sin(dy*63+Math.sin(dx));
     rough=.51+.44*oxide+.18*noise;
   }
   height[i]=h;
   orm.set([255*oxide,255*Math.min(1,rough),255*(1-.84*oxide),255],4*i);
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=x+y*size;
   const dx=height[i]-height[(x+1)%size+y*size],dy=height[i]-height[x+(y+1)%size*size];
   const k=127.5/Math.sqrt(1+dx*dx+dy*dy);
   normal.set([128+k*dx,128+k*dy,127.5+k,255],4*i);
 }
 const map=data=>{
   const m=new T.DataTexture(data,size,size);
   m.wrapS=m.wrapT=T.RepeatWrapping;m.generateMipmaps=true;
   m.minFilter=T.LinearMipmapLinearFilter;m.magFilter=T.LinearFilter;
   const n=kind==='oak'?6:kind==='walnut'?9:slate?1:3;
   m.repeat.set(n,kind==='oak'?2:1);m.needsUpdate=true;
   return m;
 };
 return {normal:map(normal),orm:map(orm)};
}

// Ray intersections use the actual casement and parlour dimensions.
// The reflection follows the eye around the curved surface. No cubemap
// allocation, and no repeated room renders when reversing the camera.
export const cottageReflection=`
 float pane(float d,float width){return 1.-smoothstep(width,width+.036,abs(d));}
 vec3 roomLight(vec3 p,vec3 r,float day){
   vec3 blue=mix(vec3(.11,.23,.52),vec3(1.26,1.57,1.64),day);
   vec3 gold=vec3(.94,.51,.19)*(.96-.63*day);
   float sum=0.;
   if(r.z<-.015){
     vec2 uv=p.xy+r.xy*((-1.79-p.z)/r.z);
     float rail=min(abs(uv.y-1.74),abs(uv.y-3.29));
     float post=min(min(abs(uv.x+1.91),abs(uv.x-.88)),min(abs(uv.x+3.07),abs(uv.x-2.57)));
     sum=pane(uv.x,4.3)*pane(uv.y-2.56,2.30)*(1.-pane(post,.059))*(1.-pane(rail,.047));
     return blue*sum*(.53+.47*smoothstep(.2,2.7,uv.y));
   }
   if(r.z>.035){
     vec2 q=p.xy+r.xy*((6.84-p.z)/r.z);
     float shelf=pane(abs(q.x)-4.51,1.79)*pane(q.y+.99,2.34);
     float spines=fract(q.x*7.);
     float books=shelf*(.19+.36*spines)*(1.-pane(fract((q.y+.22)*1.29)-.5,.045));
     float flame=exp(-2.1*length(q*vec2(.69,1.)+vec2(0.,2.42)));
     float taper=exp(-4.6*length(vec2(abs(q.x)-1.5,q.y-.71)));
     return gold*(books+flame*3.1+taper*3.4+.08);
   }
   return gold*.06;
 }`;

function coat(m,day,wet){
 const slate=m.name==='slate',metal=!!m.metalnessMap;
 m.customProgramCacheKey=()=>slate?'slate':metal?'trim':'glaze';
 m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{uDay:day,uWet:wet});
   shader.vertexShader='varying vec3 vFinish;\n'+shader.vertexShader.replace('#include <project_vertex>',
     'vFinish=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
   const prefix='varying vec3 vFinish; uniform float uDay,uWet;\n';
   // Brass, gold and enamel share a program. Three already unpacked
   // this texel above. Its red channel is zero on untarnished finishes.
   const colour=metal?`
     float oxide=texelRoughness.r;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.065,.19,.126),oxide*.67);`
   :slate?`
     roughnessFactor*=1.-.59*uWet;
     diffuseColor.rgb*=1.-.19*uWet;`:'';
   shader.fragmentShader=prefix+cottageReflection+'\n'+shader.fragmentShader
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+colour)
    .replace('#include <opaque_fragment>',`
     vec3 eye=normalize(cameraPosition-vFinish);
     vec3 nWorld=inverseTransformDirection(normal,viewMatrix);
     float rim=1.-clamp(dot(eye,nWorld),0.,1.);
     vec3 gloss=mix(vec3(.038+.19*rim*rim*rim),diffuseColor.rgb,metalnessFactor);
     vec3 incident=roomLight(vFinish,reflect(-eye,nWorld),uDay);
     outgoingLight+=gloss*(incident*(1.-roughnessFactor)*.87+(.12+.32*uDay)*metalnessFactor);
     #include <opaque_fragment>`);
 };
}

export function finishes(){
 const maps=new Map(),day={value:1},wet={value:0};
 const visited=new WeakSet();
 function attach(root){
   root.traverse(o=>{
     if(o.userData.surface==='slate'){
       o.userData.dry=o.material;
       o.material=new T.MeshStandardMaterial({name:'slate',side:T.DoubleSide,map:o.material.map,
         vertexColors:true,roughness:.79});
     }
     const m=o.material;
     if(!m?.isMeshStandardMaterial||!m.name||visited.has(m))return;
     visited.add(m);
     if(o.geometry.attributes.uv){
       const id=['gold','enamel','tea'].includes(m.name)?'china':m.name;
       if(!maps.has(id))maps.set(id,makeFinish(id));
       const {normal,orm}=maps.get(id);
       m.normalMap=normal;m.roughnessMap=orm;
       m.normalScale.setScalar(id==='slate'?.46:id==='china'?.19:id==='oak'?.21:.41);
       if(m.metalness)m.metalnessMap=orm;
     }
     if(m.name==='brass')m.roughness=.57;
     coat(m,day,wet);
   });
 }
 return {attach,update(frame){day.value=frame.daylight;wet.value=frame.wet}};
}
