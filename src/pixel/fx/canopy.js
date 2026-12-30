// One soft mask per visible crown, evaluated in the direction of the projected
// sun. Sample the painted silhouettes at the aperture and along the shaft.
// R = sunlit mist, G = rain cover under the crown, B = ground haze.
import * as THREE from 'three';
import { SURFACE_IDS } from './surfaces.js';
const vertexShader = /*glsl*/`
uniform vec2 uCamPx,uRes,uCast;
in vec4 iCrown;
out vec2 vOffset; flat out vec4 vCrown; flat out vec2 vBeam;
void main(){
  vCrown=iCrown;
  vBeam=normalize(uCast);
  float reach=iCrown.z*min(2.85,length(uCast));
  vec2 lobe=vec2(1.14,1.58)*iCrown.z;
  vec2 lo=min(-lobe,-lobe+reach*vBeam),hi=max(lobe,lobe+reach*vBeam);
  vOffset=mix(lo,hi,position.xy);
  vec2 p=(iCrown.xy+vOffset-uCamPx)/uRes;
  gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);
}`;
const fragmentShader = /*glsl*/`precision highp float;
uniform sampler2D tData;
uniform vec2 uCamPx,uRes,uCast;
uniform float uSunK, uTimeA, uWind;
in vec2 vOffset;flat in vec4 vCrown;flat in vec2 vBeam;
layout(location=0)out highp vec4 oMask;
${SURFACE_IDS}
vec2 obstacle(vec2 p){
  vec2 st=(p-uCamPx)/uRes;
  if(any(lessThan(st,vec2(0.)))||any(greaterThanEqual(st,vec2(1.))))return vec2(0.);
  vec4 d=texture(tData,vec2(st.x,1.-st.y));
  float tag=floor(d.g*255.+.5);
  if(tag==S_canopy)return vec2(.74,d.r*255.);
  if(tag==S_roof||tag==S_masonry||tag==S_glazing)return vec2(1.,d.r*255.);
  return vec2(0.);
}
void main(){
  float radius=vCrown.z;
  vec2 root=vec2(0.,radius*.68);
  float dist=length((vOffset-root)*vec2(1.,1.28))/radius;
  float cover=1.-smoothstep(.21,.62,dist);
  float mist=1.-smoothstep(.12,1.14,dist);
  float light=0.;
  if(uSunK>.01){
    vec2 normal=vec2(-vBeam.y,vBeam.x);
    float seed=vCrown.x*.136+vCrown.y*.731;
    float d=dot(vOffset,vBeam)/radius;
    float q=dot(vOffset,normal);
    float width=abs(q)/radius;
    float reach=min(2.85,length(uCast));
    if(d>.08 && d<reach && width<.64){
      vec2 src=vCrown.xy+normal*q;
      vec2 occ=obstacle(src);
      vec2 mid=obstacle(src+vBeam*(d*.58*radius));
      float blocked=mid.x*smoothstep(4.,16.,mid.y-(.62-.55*d/reach)*radius);
      float wind=uWind*sin(seed+uTimeA*1.85);
      float a=q+wind*1.4;
      float gaps=.5+.26*sin(a*.38+seed)+.19*sin(a*.84+seed)+.16*cos(a*.14-seed);
      float penumbra=smoothstep(.14,.45,d)*(1.-smoothstep(.35*reach,reach,d))*(1.-smoothstep(.28,.64,width));
      float rays=.11+.89*smoothstep(.28,.8,gaps);
      light=penumbra*rays*(1.-occ.x)*(1.-blocked);
    }
  }
  oMask=vec4(light,cover,mist*.6,0.)*vCrown.w;
}`;

const MAX=192;
export function makeCanopy(ctx,px){
  const {uCamPx,uRes,uSimTime}=px.uniforms;
  const rt=new THREE.WebGLRenderTarget(1,1,{magFilter:THREE.LinearFilter,minFilter:THREE.LinearFilter,depthBuffer:false});
  const g=new THREE.InstancedBufferGeometry(),attr=new THREE.InstancedBufferAttribute(new Float32Array(MAX*4),4);
  g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,1,1,0,0,1,0],3));
  g.setIndex([0,1,2,0,2,3]);g.setAttribute('iCrown',attr.setUsage(THREE.DynamicDrawUsage));
  const u={tData:{value:px.view.rt.textures[2]},uCamPx,uRes,uTimeA:uSimTime,
    uSunK:{value:0},uWind:{value:0},uCast:{value:new THREE.Vector2()}};
  const mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({
    uniforms:u,glslVersion:THREE.GLSL3,vertexShader,fragmentShader,
    side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,
    blending:THREE.CustomBlending,blendEquation:THREE.MaxEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
  }));
  const scene=new THREE.Scene();mesh.frustumCulled=false;scene.add(mesh);
  let n=0,level=0,idle=0;
  // The woods supply only live, uncut trees. The town supplies resident
  // trees whose handles are still visible after the cutaway pass.
  function tree(x,z,art,a=1){
    const p=art?.frames[0]?.parts[0];if(!p||!a||n>=MAX)return;
    const h=p.ay*.91, cx=x*px.PPM, cy=z*px.PPM-h*.68;
    const dx=cx-uCamPx.value.x,dy=cy-uCamPx.value.y;
    if(dx < -h*3 || dx>uRes.value.x+h*3 || dy < -h*3.5 || dy>uRes.value.y+h)return;
    attr.setXYZW(n++,cx,cy,h,a);
  }
  return {rt,tree,active:false,count:0,
    update(q,dir,len,sunK,wet){
      level=q;
      if(level && (sunK>.01 || wet>.01)){
        for(const t of px.statics.trees)if(t.h?.alive && !t.shade)tree(t.x,t.z,t.h.asset,t.h.o.alpha);
        u.uCast.value.set(dir.x*len/px.VSCALE,1.+dir.y*len/px.VSCALE);
        u.uSunK.value=sunK;u.uWind.value=px.uniforms.uWeather.value.w;
        this.count=n;
      }else this.count=0;
      g.instanceCount=this.count;this.active=this.count>0;n=0;
    },
    render(){
      if(!this.active){
        if(rt.width>1 && (!level||++idle>90))rt.setSize(1,1);
        return;
      }
      idle=0;
      const s=Math.min(level===1?.25:level===2?.5:.75,820/uRes.value.x,540/uRes.value.y);
      rt.setSize(Math.ceil(uRes.value.x*s),Math.ceil(uRes.value.y*s));
      attr.clearUpdateRanges();attr.addUpdateRange(0,this.count*4);attr.needsUpdate=true;
      const r=ctx.renderer;
      r.setRenderTarget(rt);r.setClearColor(0,0);r.clear(true,false,false);
      r.render(scene,px.view.ortho);
    },
  };
}
