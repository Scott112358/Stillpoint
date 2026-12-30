// Draw actual moving hulls' wakes into the sea cache. The water mask in
// the world shader clips them to the basin and behind every solid object.
import * as THREE from 'three';
const vertexShader=`
uniform vec4 uSeaO;
uniform float uPPM;
in vec4 iBoat;in vec2 iSize;
out vec2 vUV;flat out float vPhase;
void main(){
  vec2 back=-iBoat.zw;
  float reach=min(21.,iSize.x*1.21);
  float along=iSize.x*.16+position.y*reach;
  vec2 p=iBoat.xy+back*along+vec2(back.y,-back.x)*position.x*(.7*iSize.y+.4*reach);
  vPhase=iBoat.x*.08;vUV=position.xy;
  vec2 st=(p*uPPM-uSeaO.xy)/uSeaO.zw;
  gl_Position=vec4(st.x*2.-1.,1.-st.y*2.,0.,1.);
}`;
const fragmentShader=`precision highp float;
uniform float uSimTime;
in vec2 vUV;flat in float vPhase;
layout(location=0)out highp vec4 sea;
void main(){
  float t=vUV.y,x=vUV.x;
  // Foam advects away from the stern. Give the two arms different
  // broken edges and let the isolated bubbles outlive the main crest.
  vec2 p=vec2(x*32.,t*55.-uSimTime*5.);
  float grain=fract(52.982*fract(dot(floor(p),vec2(.0671,.00584))));
  float eddy=.021*sin(t*29.+x*12.-uSimTime*2.+vPhase);
  float edge=abs(x)-(.3+.63*t)+eddy+(grain-.5)*.073;
  float crest=(1.-smoothstep(.004,.086,abs(edge)))*(.32+.65*grain);
  float bubbles=edge<0.&&grain>.928 ? .46*(1.-smoothstep(.04,.63,-edge)):0.;
  float a=max(crest,bubbles)*smoothstep(.01,.12,t)*(1.-t);
  sea=vec4(.85,.97,.94,a);
}`;
export function makeWakes(ctx,px,uSeaO){
  const max=8,g=new THREE.InstancedBufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  const buf=new THREE.InstancedInterleavedBuffer(new Float32Array(max*6),6,1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iBoat',new THREE.InterleavedBufferAttribute(buf,4,0));
  g.setAttribute('iSize',new THREE.InterleavedBufferAttribute(buf,2,4));
  const {uSimTime,uPPM}=px.uniforms;
  const mat=new THREE.ShaderMaterial({uniforms:{uSeaO,uPPM,uSimTime},glslVersion:THREE.GLSL3,vertexShader,fragmentShader,
    side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,
    blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
  const m=new THREE.Mesh(g,mat),scene=new THREE.Scene();m.frustumCulled=false;scene.add(m);
  return ()=>{
    let n=0;
    const v=px.view;
    for(const r of ctx.life?.boats?.list||[]){
      if(!r.src || r.src.amp!=null || n>=max)continue;
      if(Math.abs(v.cam.x-r.x)>v.RW/32+r.len+15||Math.abs(v.cam.z-r.z)>v.RH/32+r.len+15)continue;
      buf.array.set([r.x,r.z,Math.sin(r.yaw),Math.cos(r.yaw),r.len,r.wid],6*n++);
    }
    if(!n)return;
    g.instanceCount=n;buf.needsUpdate=true;
    ctx.renderer.render(scene,v.ortho);
  };
}
