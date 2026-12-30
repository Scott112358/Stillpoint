// Daylight and the spill onto the street both go through the painter's
// actual window rectangles. All coordinates are in metres on the open floor.
import * as THREE from 'three';
import { PROJ } from './glsl.js';
import { ROOM_MASK } from './room-mask.js';
const vertexShader=PROJ+`
in vec4 iPane, iCast, iClip;
out vec2 vPane,vWorld;flat out vec4 vClip;flat out float vEnergy;
void main(){
  vPane=position.xy;
  vWorld=iPane.xy+iCast.xy*vPane.y;
  vWorld.x+=vPane.x*(iPane.z+iPane.w*vPane.y);
  vClip=iClip;vEnergy=iCast.z;
  gl_Position=clipOf(texelOf(vec3(vWorld.x,0.,vWorld.y)));
}`;
const fragmentShader=`precision highp float;
${ROOM_MASK}
in vec2 vPane,vWorld;flat in vec4 vClip;flat in float vEnergy;
layout(location=0)out highp vec4 colour;
void main(){
  if(any(lessThan(vWorld,vClip.xy))||any(greaterThan(vWorld,vClip.zw)))discard;
  if(vEnergy<0.&&sheltered(vWorld))discard;
  float x=abs(vPane.x),y=vPane.y;
  float rim=1.-smoothstep(.83,1.,x);
  float light;
  vec3 tint;
  if(vEnergy>0.){
    float frame=.38+.62*smoothstep(.035,.092,x)*smoothstep(.015,.042,abs(y-.54));
    light=frame*rim*(.45+.55*smoothstep(.08,.29,y))*(1.-smoothstep(.75,1.,y));
    tint=vec3(1.,.82,.47);
  }else{
    light=(1.-smoothstep(.0,1.,y))*(.5+.5*rim)*(1.-smoothstep(.73,1.,x));
    tint=vec3(1.,.55,.18);
  }
  colour=vec4(tint*(.5*light*abs(vEnergy)),0.);
}`;

// Conservative ray/rectangle intersections. Stop the centre of each pane
// at the first partition except where the same plan cuts out a door.
export function unobstructed(x,z,dx,dz,parts){
  let reach=1;
  for(const {r,gaps} of parts){
    const [l,t,h,b]=r;
    if(!dx && (x<l||x>h))continue;
    const x0=dx ? (l-x)/dx : -Infinity,x1=dx ? (h-x)/dx : Infinity;
    const z0=(t-z)/dz,z1=(b-z)/dz;
    const start=Math.max(Math.min(x0,x1),Math.min(z0,z1));
    if(start<=.025||start>=reach||start>Math.min(Math.max(x0,x1),Math.max(z0,z1)))continue;
    const X=x+dx*start,Z=z+dz*start;
    if(!gaps?.some(([a,c,f,g])=>X>=a-.01&&X<=f+.01&&Z>=c-.01&&Z<=g+.01))reach=start;
  }
  return reach;
}

const MAX=128;
export function makeWindows(px,scene,base,blend){
  const g=new THREE.InstancedBufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  const data=new THREE.InstancedInterleavedBuffer(new Float32Array(MAX*12),12,1).setUsage(THREE.DynamicDrawUsage);
  for(const [i,name] of ['iPane','iCast','iClip'].entries())g.setAttribute(name,new THREE.InterleavedBufferAttribute(data,4,i*4));
  const mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader,fragmentShader,uniforms:base,...blend}));
  mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  let count=0;
  function cast(x,z,w,dx,dz,k,clip){
    if(count>=MAX||Math.abs(k)<.005||w<.15||Math.abs(dz)<.2)return;
    data.array.set([x,z,w*.5,k<0?.8:.23,dx,dz,k,0,...clip],12*count++);
  }
  function room(r,k,level){
    const {b,int,meta:m}=r, open=int?.a>.5&&r.mode==='open';
    if(!m || (!open&&(!level||r.alpha<.97)) || (open&&!k))return;
    const {minX:l,minZ:t,maxX:h,maxZ:f}=b;
    const plan=int?.lightPlan;
    function beam(x,z,w,s,unit,amount){
      const v=px.uniforms.uSunDir.value;
      const depth=1.9+4.75*(1-v.y);
      const dx=-v.x*depth*.54,dz=depth*s;
      const reach=unobstructed(x-l,z-t,dx,dz,plan?.parts||[]);
      const clip=unit?[l+unit.x0,t+unit.z0,l+unit.x1,t+unit.z1]:[l,t,h,f];
      cast(x,z,w,dx*reach,dz*reach,k*amount,clip);
    }
    if(open){
      for(const a of plan?.windows||[]){
        if(!a.z&&int?.floor===0&&b.side==='N'&&b.door&&Math.abs(l+a.x-b.door.x)<1)continue;
        beam(l+a.x,t+a.z,a.w,1,a.unit,.37);
      }
    }
    const panes=m.glazing||m.curtains;
    if(!panes?.length)return;
    const units=int?.floor===2?b.flats:b.units;
    const topFloor=int?.floor===1 || int?.floor===2;
    const facing=b.side==='S'||b.kind==='house'||b.kind==='home';
    if(!facing)return;
    const home=b.placeId==='home';
    for(const p of panes){
      const x=r.x+(p.x+p.w*.5-m.ax)/16;
      if(home && Math.abs(x-r.x)>3.35)continue;
      const u=units?.find(u=>x>=l+u.x0&&x<=l+u.x1);
      if(units&&!u)continue;
      const above=m.ay-p.y-p.h;
      if(!!(above>30)!==!!(open&&topFloor))continue;
      if(open){
        if(home){
          // The shared terrace sheet includes two neighbours. The real
          // partitions delimit Flat 3's living room and bedroom.
          beam(x,f-.23,p.w/16,-1,{x0:4.75,x1:11.25,z0:2.25,z1:b.d},.54);
        }else beam(x,f-.12,p.w/16,-1,u,p.display?.4:.49);
      }else{
        const lit=level(u?.id || b.placeId || b.annex || b.serves);
        if(lit)cast(x,f,p.w/16,.16,p.display?4.4:2.95,-lit*(p.display?.46:.35),[l-1,f,h+1,f+5]);
      }
    }
  }
  return {
    get count(){return count;},
    update(view,sun,level){
      count=0;
      const x=view.cam.x,z=view.cam.z,dx=view.W/(32*view.zoom)+2,dz=view.H/(32*view.zoom)+6;
      for(const r of px.statics.recs){
        const b=r.b;if(!r.h||b.minX>x+dx||b.maxX<x-dx||b.maxZ<z-dz||b.minZ>z+dz)continue;
        if(r.mode!=='open'&&!level)continue;
        room(r,sun,level);
        if(count>=MAX)break;
      }
      mesh.visible=count>0;g.instanceCount=count;
      if(count){data.clearUpdateRanges();data.addUpdateRange(0,count*12);data.needsUpdate=true;}
      return mesh.visible;
    },
  };
}
