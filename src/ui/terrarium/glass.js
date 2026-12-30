import * as T from 'three';
import {mesh} from './craft.js';
import {cottageReflection} from './finishes.js';

// One opaque depth pass, then a thin refracting envelope over it. The window
// reflected on the surface bends with the glass, not the viewport.
const vert=`
varying vec3 vWorld,vNormal;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vWorld=p.xyz;vNormal=mat3(modelMatrix)*normal;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const frag=`
uniform sampler2D backdrop;
uniform vec2 resolution;
uniform float visibility,daylight,wet,seconds,grade;
uniform vec3 toSun;
varying vec3 vWorld,vNormal;
${cottageReflection}
float fall(float x,float width){return 1.-smoothstep(0.,width,abs(x));}
float band(float x,float w){return 1.-smoothstep(w-.012,w+.012,abs(x));}
float grain(vec2 p){
  vec3 k=fract(p.xyx*vec3(.1031,.103,.0973));
  k+=dot(k,k.yzx+33.33);
  return fract((k.x+k.y)*k.z);
}
// In a lane, two pinned beads surrender their area to the moving drop.
// The clear track above it slowly clouds over before the next cycle.
vec4 beads(vec2 p){
  vec2 tile=vec2(36.,6.);
  vec2 lane=p*tile;
  lane.y+=grain(vec2(floor(lane.x),4.));
  vec2 id=floor(lane),q=(fract(lane)-.5)*vec2(1.,1.56);
  q.x-=(grain(id+vec2(4.91,3.75))-.5)*.27;
  float seed=grain(id);
  float phase=fract(seconds*(.06+.08*seed)+seed*8.);
  float h=.57-1.17*smoothstep(.23,.88,phase);
  float grow=smoothstep(.22,.355,.5-h)*.0024+smoothstep(.04,.17,-h)*.003;
  float x=.14*sin(seed*29.+h*3.);
  float radius=sqrt(.013+grow*2.48)*smoothstep(.01,.26,phase)*(1.-smoothstep(.88,1.,phase));
  vec2 dr=(q-vec2(x,h))*vec2(1.,.75);
  vec2 a=q-vec2(.14*sin(seed*29.+.72),.24);
  vec2 b=q-vec2(.14*sin(seed*29.-.33),-.11);
  float r1=.077*smoothstep(.12,.28,h);
  float r2=.086*smoothstep(-.22,-.08,h);
  vec2 nearest=dr;
  float size=radius;
  if(length(a)-r1<length(nearest)-size){nearest=a;size=r1;}
  if(length(b)-r2<length(nearest)-size){nearest=b;size=r2;}
  float enabled=smoothstep(.76-.46*wet,.87-.46*wet,seed);
  float coverage=smoothstep(0.,.016,size-length(nearest))*enabled;
  float trace=fall(q.x-.14*sin(seed*29.+q.y*3.),.115)*
    smoothstep(h,h+.06,q.y)*(1.-smoothstep(.46,.61,q.y))*(1.-smoothstep(.82,1.,phase));
  return vec4(nearest/max(.001,size)*coverage,coverage,trace*enabled);
}
void main(){
 vec3 V=normalize(cameraPosition-vWorld);
 vec3 N=normalize(vNormal);
 vec3 R=reflect(-V,N);
 float f=1.-clamp(dot(V,N),0.,1.),edge=f*f;
 float y=vWorld.y;
 vec2 uv=gl_FragCoord.xy/resolution;
 vec2 n=(viewMatrix*vec4(N,0.)).xy;
 vec2 warp=-n*(.00055+edge*.023+fall(y-.21,.028)*.003);
 vec2 p=vec2(atan(vWorld.x,vWorld.z)/6.2831853,y);
 float strand=sin(dot(vWorld,vec3(79.,2.,41.))+sin(vWorld.y*18.)*.71);
 warp+=n*strand*.00025;
 vec4 drip=vec4(0.);
 float veil=0.;
 if(wet>.015){
   drip=beads(p);
   vec2 specks=p*vec2(319.,51.);
   vec2 a=fract(specks)-.5;
   float rnd=grain(floor(specks));
   float dew=fall(length(a+vec2(rnd-.5,.5-rnd)*.35),.24)*step(.71,rnd)*wet;
   drip.xyz+=vec3(a*3.,1.)*dew;
   warp-=drip.xy*.012;
   float atRim=smoothstep(.19,.36,y)*(1.-smoothstep(1.31,1.53,y));
   veil=wet*atRim*(.045+.13*edge+.047*strand*strand)*(1.-drip.w);
 }
 vec3 col=texture2D(backdrop,uv+warp).rgb;
 col.r=mix(col.r,texture2D(backdrop,uv+warp*1.26).r,f);
 col.b=mix(col.b,texture2D(backdrop,uv+warp*.8).b,f);
 col*=mix(vec3(.989,1.,.998),vec3(.48,.8,.81),edge);
 float a=atan(R.x,R.z),h=R.y;
 float w=a+1.03+.27*h;
 float window=band(w,.255)*band(h-.28,.45)*(1.-band(w+.083,.016))*(1.-band(h-.36,.02));
 float strip=band(a-1.43-h*.22,.043)*fall(h-.3,.7);
 float rim=fall(a+1.9,.14)*fall(h,.9)+fall(a-2.,.04)*fall(h-.33,.65);
 vec3 sky=mix(vec3(.19,.52,.78),vec3(.75,.97,1.),daylight);
 vec3 honey=mix(vec3(.65,.37,.16),vec3(1.,.89,.63),daylight);
 col=mix(col,sky,.017+.26*edge);
 col+=sky*(.042*window+.14*strip+.21*rim+.29*edge*edge+.23*fall(y-.169,.006));
 vec3 reflected=roomLight(vWorld,R,daylight);
 col+=reflected*(.038+.22*edge)*(1.-.72*smoothstep(1.11,1.4,y));
 col+=vec3(.89,.36,.08)*(1.-daylight)*edge*fall(y-.42,.66)*smoothstep(.2,2.,-cameraPosition.z)*.41;
 col+=honey*(.19*fall(w+.23,.026)*band(h-.34,.39)+.35*fall(w+.92,.043)*fall(h-.1,.63));
 col+=sky*.035*smoothstep(.79,1.,h)*smoothstep(1.1,1.4,y);
 col+=honey*pow(max(dot(R,normalize(toSun)),0.),90.)*(.22+.74*daylight);
 col+=honey*pow(max(dot(R,normalize(vec3(-.53,.53,-.76))),0.),112.)*.57*daylight;
 col+=sky*pow(max(dot(R,normalize(vec3(.53,.63,.71))),0.),240.)*.24;
 if(wet>.015){
   col=mix(col,sky*.64,veil);
   float spec=fall(length(drip.xy-vec2(-.31,.42)),.43);
   float crescent=smoothstep(.47,.89,length(drip.xy))*max(0.,.21-drip.y);
   col+=wet*drip.z*(sky*(.045+.76*spec+.38*crescent)-col*(.09+.41*max(0.,drip.y)));
 }
 if(grade>1.){
   float seam=fall(sin(vWorld.y*21.+p.x*4.)+strand*.005,.024);
   col+=sky*(.015*seam+.016*pow(max(strand,0.),12.))*(.22+edge);
 }
 gl_FragColor=vec4(col,visibility);
 #include <colorspace_fragment>
}`;

export function glass(rt){
 const shells=new T.Scene(),flat=new T.Scene(),front=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const screen=mesh(flat,new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:rt.texture,depthWrite:false,depthTest:false}));
 const uniforms={
   backdrop:{value:rt.texture},resolution:{value:new T.Vector2()},visibility:{value:1},
   daylight:{value:1},wet:{value:0},seconds:{value:0},grade:{value:0},toSun:{value:new T.Vector3()}
 };
 const mat=new T.ShaderMaterial({uniforms,vertexShader:vert,fragmentShader:frag,
   depthTest:false,depthWrite:false,transparent:true});
 const curve=new T.SplineCurve([[.933,.14],[.945,.182],[.96,.294],[.965,.76],[.956,.97],
   [.927,1.114],[.85,1.226],[.72,1.32],[.56,1.394],[.47,1.45],[.432,1.499],[.432,1.574]].map(p=>new T.Vector2(...p)));
 mesh(shells,new T.LatheGeometry(curve.getPoints(65),144),mat);
 return (renderer,camera,visibility,frame,source=rt)=>{
   screen.material.map=uniforms.backdrop.value=source.texture;
   // The opaque quad covers every pixel and neither pass tests depth.
   renderer.autoClear=false;
   renderer.setRenderTarget(null);
   renderer.render(flat,front);
   if(visibility<=.001)return;
   renderer.getDrawingBufferSize(uniforms.resolution.value);
   uniforms.daylight.value=frame.daylight;
   uniforms.visibility.value=visibility;
   uniforms.wet.value=frame.damp;
   uniforms.seconds.value=frame.time;
   uniforms.grade.value=frame.quick?0:frame.level;
   uniforms.toSun.value.copy(frame.sun);
   renderer.render(shells,camera);
 };
}
