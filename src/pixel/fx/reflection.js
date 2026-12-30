// Reflect the actual atlas instances at their individual waterlines. The
// top-down street has no horizon. A single flipped screenshot would put
// everything in a row, including UI and the road underneath a puddle.
import * as THREE from 'three';
import { SURFACE_IDS } from './surfaces.js';
const vertexShader = /*glsl*/`
uniform vec2 uCamPx, uRes, uZR; uniform float uPPM, uVScale, uShore, uTide;
in vec4 iPos, iRect, iAnch, iTint, iGlow;
in vec2 iGlowS, iSurface;
out vec2 vLocal, vUv, vSource; out float vFall;
flat out vec4 vTint, vGlow; flat out vec2 vGlowS;
${SURFACE_IDS}
void main(){
  float tag=iSurface.x;
  if (iAnch.w<.55 || iRect.z<.5 || tag==0. ||
      tag==S_wall || tag==S_interior || tag==S_cloth || iPos.y>10.) {
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  vec2 c=position.xy;
  bool flip=mod(iAnch.z,2.)>.5;
  vLocal=vec2(flip ? 1.-c.x : c.x,c.y)*iRect.zw;
  vUv=iRect.xy+vLocal;
  vGlow=iGlow;vGlowS=iGlowS;vTint=iTint;
  vec2 p=floor(iPos.xz*uPPM+.5);
  p.x+=c.x*iRect.z-(flip ? iRect.z-iAnch.x : iAnch.x);
  vSource=tag==S_walker ? (p-vec2(0.,iAnch.y-vLocal.y+iPos.y*uPPM*uVScale)-uCamPx)/uRes : vec2(-2.);
  // Top-down hulls meet the water at their cropped lower edge.
  bool hull=tag==S_boat || tag==S_body || tag==S_waterbird;
  float keel=hull ? max(0.,iRect.w-iAnch.y-1.) : 0.;
  float shoreline=!hull && iPos.z>uShore-2. ? 17.-uTide*4. : 0.;
  float h=iAnch.y-vLocal.y+keel+iPos.y*uPPM*uVScale+shoreline;
  float ratio=tag==S_body ? .31 : hull ? .45 : .77;
  p.y+=keel+shoreline+h*ratio;
  vFall=h;
  p-=uCamPx;
  float z=clamp((iPos.z+iPos.w-uZR.x)/(uZR.y-uZR.x),0.,1.);
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,.999-z*1.998,1.);
}`;
const fragmentShader = /*glsl*/`precision highp float;
uniform sampler2D tAtlas,tData;uniform float uGlowK;uniform vec3 uKey;
in vec2 vLocal, vUv,vSource;in float vFall;
${SURFACE_IDS}
flat in vec4 vTint, vGlow;flat in vec2 vGlowS;
layout(location=0)out highp vec4 colour;
void main(){
  if(vFall<0. || vFall>231.)discard;
  vec4 s=texelFetch(tAtlas,ivec2(floor(vUv)),0);
  if(s.a<.5)discard;
  vec3 c=s.rgb*vTint.rgb*uKey;
  if(vSource.x> -1.5){
    if(any(lessThan(vSource,vec2(0.)))||any(greaterThanEqual(vSource,vec2(1.))))discard;
    float mat=floor(texture(tData,vec2(vSource.x,1.-vSource.y)).g*255.+.5);
    if(mat!=S_walker && !(mat>=128. && mat<170.))discard;
    c*=.65;
  }
  vec2 q=floor(vLocal)-vGlow.zw;
  if(vGlow.x>=0. && uGlowK>0. && all(greaterThanEqual(q,vec2(0.))) && all(lessThan(q,vGlowS))){
    vec4 light=texelFetch(tAtlas,ivec2(vGlow.xy+q),0);
    if(light.a>.5)c=max(c,light.rgb*(1.4*vTint.a*uGlowK));
  }
  colour=vec4(c,1.-smoothstep(5.,220.,vFall));
}`;

// The target is never larger than a screen of art pixels. Medium renders
// at half resolution. Dry inland frames never submit the mirror.
export function mirrorSize(level,w,h) {
  const s=Math.min(level===1?.5:1,(level===3?1536:960)/w,(level===3?1024:640)/h);
  return [Math.ceil(w*s),Math.ceil(h*s)];
}
export function makeReflection(ctx,px,shared) {
  const rt=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,generateMipmaps:false});
  const {uCamPx,uRes,uPPM,uVScale,uGlowK,uZR}=px.uniforms;
  const uniforms={uCamPx,uRes,uPPM,uVScale,uGlowK,uZR,tData:{value:px.view.rt.textures[2]},uShore:{value:ctx.layout?.SEA_Z??262},uTide:shared.uTide,uKey:shared.uKey};
  const mats=[];
  let idle=0;
  const material=(tex,i)=>{
    if(mats[i]?.uniforms.tAtlas.value!==tex){
      mats[i]?.dispose();
      mats[i]=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader,fragmentShader,
        uniforms:{...uniforms,tAtlas:{value:tex}},side:THREE.DoubleSide});
    }
    return mats[i];
  };
  const visible=b=>{
    const c=uCamPx.value,s=uRes.value;
    return b.right>=c.x-4&&b.left<=c.x+s.x+4&&b.bottom>=c.y-220&&b.top<=c.y+s.y;
  };
  return {rt,
    render(level,water,wet) {
      if(!level || !(water||wet)){
        if(rt.width>1 && (!level||++idle>90))rt.setSize(1,1);
        return;
      }
      idle=0;
      rt.setSize(...mirrorSize(level,px.view.RW,px.view.RH));
      const r=ctx.renderer;
      r.setRenderTarget(rt);r.setClearColor(0,0);r.clear(true,true,false);
      px.sprites.renderWith(r,px.view.ortho,material,{ground:water,visible});
    },
  };
}

export const REFLECT = /*glsl*/`
uniform sampler2D tMirror;
vec3 reflected(vec3 col,vec2 uv,vec2 p,float coverage,bool water,float deep,float by){
  float t=uSimTime;
  float chop=water ? .46+uWeather.w*1.35+.35*deep : .13+uWeather.x*.32;
  float d=sin(.48*p.y+t*1.45+floor(p.x*.019))+.58*sin(.92*p.y-t*2.2+p.x*.037);
  vec2 wave=vec2(d*2.,sin(p.y*.21+p.x*.047+t*1.1)*1.65);
  vec2 offset=round(wave*chop)/uRes;
  vec4 mirror=texture(tMirror,clamp(uv+offset,vec2(.001),vec2(.999)));
#if FX_Q >= 3
  if(uDetail>=3.){
    vec4 side=texture(tMirror,uv+offset+vec2(sign(d)/uRes.x,1./uRes.y));
    mirror=mix(mirror,side,.24*min(1.,chop));
  }
#endif
  float glitter=smoothstep(.35,1.25,d)*(.18+.30*uSunScr.w);
  float skyStrength=water ? (.11+.16*uGP2.x+.035*deep) : .41;
  vec3 sky=uSky*(.82+glitter);
  float reflection=water ? .74 : .66;
  float a=mirror.a*reflection*(1.-.17*chop);
  vec3 base=mix(col,sky,skyStrength*coverage);
  vec3 silver=mix(mirror.rgb,sky,.085+.08*abs(d));
  return mix(base,silver,coverage*clamp(a+(.5-by)*.035*mirror.a,0.,1.));
}`;
