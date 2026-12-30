import * as T from 'three';
import {CANOPY,coarseDraw} from './reflection.js';
import {random} from './craft.js';
import {shafts} from './shafts.js';

const saturate=x=>Math.max(0,Math.min(1,x));
export function conditions(ctx,{daylight,moisture,active,soft,quick,camera,time}){
 const weather=active?ctx.world?.weatherState:null;
 const rain=saturate(weather?.rain||0),fog=saturate(weather?.fog||0);
 const wind=saturate(weather?.wind??.22),cloud=saturate(weather?.overcast??.08);
 const wet=saturate(weather?.wet||0),damp=Math.max(moisture,.73*rain,.56*fog);
 const level=ctx.graphics?.level??(soft?0:2);
 const day=daylight>.001;
 // The cottage window faces north. Maintain a light source through that
 // aperture as the village sun traverses it from east to west.
 const dir=active?(day?ctx.world?.sunDir:ctx.world?.moonDir):null;
 const sample=x=>soft?Math.round(x*16)/16:x;
 const sun=dir?new T.Vector3(sample(-.39-.38*dir.x),sample(.32+.69*Math.max(0,dir.y)),-.82)
   :new T.Vector3(-.5,.8,-.8);
 const warmth=daylight*(1-.76*cloud);
 const mist=Math.max(fog,.28*damp,.29*rain);
 const lightKey=[level,daylight,sample(sun.x),sample(sun.y),sample(cloud),sample(wet),sample(mist)].join('/');
 const reflectionTime=time===0&&active&&ctx.time?.timeScale?ctx.time.worldSeconds/ctx.time.timeScale:time;
 return {daylight,night:daylight<.46,soft,time,reflectionTime,quick,level,camera,lightKey,wind,rain,
   fog,damp,wet,cloud,brightness:warmth,mist,sun};
}

export function lights({sun,hemi,fill,scene},frame){
 const {daylight:d,sun:key,cloud,brightness}=frame;
 sun.position.copy(key);
 hemi.intensity=.54+1.23*d+.27*cloud*d;
 hemi.color.set(0x96baff).lerp(new T.Color(0xfff4dc),d);
 hemi.groundColor.set(0x805678).lerp(new T.Color(0xcaa787),d);
 sun.intensity=.28+2.38*brightness;
 sun.color.set(0x8bbaff).lerp(new T.Color(0xffac64),Math.min(1,d*3.4)).lerp(new T.Color(0xffe4b6),d);
 fill.color.set(0xffad6b).lerp(new T.Color(0xbbe6ff),d);
 fill.intensity=.59+.38*d;
 scene.background.set(0x0a1732).lerp(new T.Color(0xd7e8e6),d);
}

const beamTest=`
 uniform sampler2D canopy;
 uniform mat4 lightVP;
 uniform float direct;
 float lit(vec3 p){
   vec3 q=(lightVP*vec4(p,1.)).xyz*.5+.5;
   if(direct<.001||max(abs(q.x-.5),abs(q.y-.5))>.498)return 1.;
   float d=texture2D(canopy,q.xy).r;
   return smoothstep(-.002,.001,d-q.z+.00055);
 }`;

export function climate(scene,stats){
 const eye=new T.OrthographicCamera(-1.09,1.09,1.09,-1.09,.1,5);
 eye.layers.set(CANOPY);
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false});
 const u={canopy:{value:null},lightVP:{value:new T.Matrix4()},direct:{value:0},
   mist:{value:0},warmth:{value:0},day:{value:0},dampPaving:{value:0},phase:{value:0},slices:{value:1},keyDir:{value:new T.Vector3()}};
 // Thin cross-sections accumulate light until they meet the opaque depth
 // buffer. Each also tests depth toward the sun before it contributes.
 const geometry=new T.CircleGeometry(.93,38);
 const shader=new T.ShaderMaterial({
   uniforms:u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`
     varying vec3 p;
     uniform float slices;
     void main(){
       float layer=(float(gl_InstanceID)+.5)/slices;
       p=vec3(position.x,.25+.72*layer,-position.y);
       gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
     }`,
   fragmentShader:beamTest+`
     varying vec3 p;
     uniform float warmth,mist,phase,slices,day;
     uniform vec3 keyDir;
     void main(){
       float h=(p.y-.25)/.72;
       float edge=1.-smoothstep(.60,.92,length(p.xz));
       float air=edge*(1.-smoothstep(.21,1.,h));
       float gauze=.76+.17*sin(18.*p.x+11.*p.z+phase*.13)+.07*sin(p.z*28.-phase*.18);
       float fog=mist*gauze*exp(-h*2.84);
       vec2 toLight=p.xz-p.y*keyDir.xz/max(.32,keyDir.y);
       float gaps=.7+.3*sin(dot(toLight,vec2(28.,-7.)));
       float beam=lit(p)*direct*warmth*gaps*(.54+.8*mist);
       vec3 colour=mix(vec3(.11,.22,.43),vec3(.66,.82,.91),day)*fog*.47+
         vec3(1.,.77,.39)*beam*.12;
       gl_FragColor=vec4(colour,air/slices);
       #include <colorspace_fragment>
     }`
 });
 const layers=new T.InstancedMesh(geometry,shader,13);
 const rays=shafts(scene,u,beamTest);
 layers.frustumCulled=false;layers.renderOrder=3;scene.add(layers);
 const drops=[],rand=random(331);
 for(let i=0;i<720;i++){
   const a=rand()*Math.PI*2,r=.84*Math.sqrt(rand()),x=r*Math.sin(a),z=r*Math.cos(a),h=rand();
   drops.push(x,h,z,x,h+.018,z);
 }
 const streaks=new T.BufferGeometry();
 streaks.setAttribute('position',new T.Float32BufferAttribute(drops,3));
 const shower=new T.LineSegments(streaks,new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:u,
   vertexShader:`
     uniform float phase;
     void main(){
       float base=position.y-mod(float(gl_VertexID),2.)*.018;
       float k=fract(base-phase*1.24)+position.y-base;
       vec3 w=vec3(position.x-k*.051,.245+.67*k,position.z);
       gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
     }`,
   fragmentShader:`
     uniform float day;
     void main(){gl_FragColor=vec4(.3,.55,.7,.18+.15*day);
       #include <colorspace_fragment>
     }`
 }));
 shower.frustumCulled=false;shower.renderOrder=4;scene.add(shower);
 let target,last;
 function release(){
   target?.dispose();target=null;u.canopy.value=null;last=null;
 }
 function update(r,frame,objects){
   const {time,level,quick,soft,mist,brightness,sun,daylight,camera}=frame;
   const blend=1-(camera.userData.street||0);
   const enabled=level>=2&&!quick&&blend>.25&&brightness>.02;
   rays.visible=enabled;
   if(level<2&&target)release();
   layers.visible=!quick&&level>0&&blend>.03&&(enabled||mist>.05);
   layers.count=u.slices.value=soft?4:Math.max(3,Math.round([0,3,7,13][level]/Math.max(1,camera.zoom*.53)));
   shower.visible=frame.rain>.03&&blend>.5&&!quick;
   streaks.setDrawRange(0,2*Math.ceil(frame.rain*[165,280,480,720][level]));
   u.dampPaving.value=frame.wet;
   u.warmth.value=brightness*blend;u.phase.value=time;u.day.value=daylight;
   u.direct.value=enabled?1:0;u.mist.value=mist*blend;u.keyDir.value.copy(sun);
   if(!enabled)return;
   const n=soft?256:level===3?768:448;
   const stamp=[Math.round(42*sun.x),Math.round(42*sun.y),n].join('/');
   if(last===stamp)return;
   const bg=scene.background,override=scene.overrideMaterial,previous=r.getRenderTarget();
   if(!target||target.width!==n){
     release();
     target=new T.WebGLRenderTarget(n,n,{depthTexture:new T.DepthTexture(n,n)});
   }
   try{
     eye.position.copy(sun).normalize().multiplyScalar(2.5);eye.position.y+=.34;
     eye.lookAt(0,.34,0);eye.updateMatrixWorld();
     scene.overrideMaterial=depth;scene.background=null;
     r.setRenderTarget(target);coarseDraw(r,scene,eye,objects);
     u.lightVP.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
     u.canopy.value=target.depthTexture;stats.lightPasses++;last=stamp;
   }finally{
     scene.background=bg;scene.overrideMaterial=override;r.setRenderTarget(previous);
   }
 }
 return {update,release,invalidate(){last=null},uniforms:u};
}

// Thin bright focal arcs cast by the curved glass, in world coordinates.
// Their centre moves towards the far side of the vessel as the sun dips.
export function castLight(mesh,u){
 const m=mesh.material,ground=!!mesh.userData.ground;
 const coat=m.onBeforeCompile,coatKey=m.customProgramCacheKey();
 m.customProgramCacheKey=()=>coatKey+'-lens';
 m.onBeforeCompile=(shader,renderer)=>{
   coat.call(m,shader,renderer);
   Object.assign(shader.uniforms,u);
   if(ground)shader.vertexShader='varying vec3 vFinish;\n'+shader.vertexShader.replace('#include <project_vertex>',
     'vFinish=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
   // Mapped wood and crockery use the same program. Only the oak sill
   // receives the light cast through the foot of the jar.
   if(!ground)shader.uniforms.uSill={value:m.name==='oak'};
   const pre=ground?'varying vec3 vFinish;\n':'uniform bool uSill;\n';
   shader.fragmentShader=pre+beamTest+'uniform float warmth,day,mist,dampPaving; uniform vec3 keyDir;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      ${ground?'':'if(uSill){'}
      vec2 radial=vFinish.xz;
      vec2 stream=normalize(-keyDir.xz);
      float forward=dot(radial,stream);
      float crosswise=dot(radial,vec2(stream.y,-stream.x));
      float arc=length(radial-stream*${ground?'.23':'.34'})-${ground?'.601':'.876'};
      float split=arc-.018-.029*sin(crosswise*9.);
      float lens=exp(-abs(arc)*72.)+.64*exp(-abs(split)*173.)+.24*exp(-abs(arc)*12.);
      float gain=smoothstep(.05,.65,forward)*(1.-smoothstep(.47,.89,abs(crosswise)));
      gain*=.23+.77*smoothstep(-.32,.62,sin(6.*crosswise+1.2));
      ${ground?`
        float sunlit=lit(vFinish+vec3(0.,.002,0.));
        outgoingLight*=1.-.28*(1.-sunlit)*direct*warmth;
        float sky=1.-abs(normalize(cameraPosition-vFinish).y);
        outgoingLight*=1.-.17*dampPaving;
        outgoingLight+=vec3(.15,.24,.32)*dampPaving*sky*(.22+.78*day);
        outgoingLight=mix(outgoingLight,vec3(.16,.25,.33)*(.36+.64*day),mist*.17);
        lens*=sunlit;
      `:`
        float shade=(1.-smoothstep(.91,1.19,length(radial-stream*.32)))*smoothstep(.06,.98,forward);
        outgoingLight*=1.-shade*warmth*.44;
        outgoingLight+=vec3(.134,.047,.014)*(1.-day)*smoothstep(-1.,1.48,forward);
      `}
      outgoingLight+=vec3(1.,.69,.22)*warmth*gain*lens*${ground?'.19':'.49'};
      ${ground?'':'}'}
      #include <opaque_fragment>`);
 };
}
