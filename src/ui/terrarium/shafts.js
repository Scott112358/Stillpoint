import * as T from 'three';

// Use open spaces on the two banks of ferns as the mouth of each shaft.
// The light-space depth test then cuts the fans around individual leaves
// and rooftops, even on an orbit that hides the sun behind the camera.
export function shafts(scene,u,beamTest){
 const coords=[];
 for(const side of [-1,1]){
   for(const [x,z,h,w] of [[.32,-.667,.97,.081],[.42,-.586,.91,.029],
     [.461,-.576,.87,.064],[.59,-.49,.83,.11],[.66,-.43,.69,.041]]){
     const start=new T.Vector3(side*x,h,z);
     for(const [across,t] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){
       coords.push(start.x,start.y,start.z,across,t,w);
     }
   }
 }
 const data=new T.InterleavedBuffer(new Float32Array(coords),6);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0));
 g.setAttribute('beam',new T.InterleavedBufferAttribute(data,3,3));
 const material=new T.ShaderMaterial({
   uniforms:u,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`
     attribute vec3 beam;
     uniform vec3 keyDir;
     varying vec3 p;
     varying vec2 st;
     void main(){
       vec3 flow=-normalize(keyDir);
       float t=beam.y;
       vec3 axis=normalize(cross(cameraPosition-position,flow));
       p=position+flow*t*min(1.46,(position.y-.241)/-flow.y);
       p+=axis*beam.x*beam.z*mix(.51,1.81,t);
       st=beam.xy;
       gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
     }`,
   fragmentShader:beamTest+`
     varying vec3 p;
     varying vec2 st;
     uniform float warmth,mist;
     void main(){
       float d=abs(st.x);
       float core=d/(.56+.24*st.y);
       float soft=(.57*exp(-3.2*core*core)+.43*exp(-2.48*d*d))*(1.-smoothstep(.68,1.,d));
       float veil=smoothstep(.01,.21,st.y)*(1.-smoothstep(.2,1.,st.y));
       float attenuation=1.-smoothstep(.67,.91,length(p.xz));
       float streak=.94+.06*cos(st.x*16.+st.y*1.13);
       // A leaf clips the core more sharply than the surrounding haze.
       vec3 dx=vec3(.011,0.,0.),dy=vec3(0.,.011,0.);
       float reach=.44*lit(p)+.14*(lit(p-dx)+lit(p+dx)+lit(p-dy)+lit(p+dy));
       float visibility=soft*veil*attenuation*reach*streak;
       gl_FragColor=vec4(1.,.71,.32,visibility*warmth*(.27+.35*mist));
       #include <colorspace_fragment>
     }`
 });
 material.forceSinglePass=true;
 const rays=new T.Mesh(g,material);
 rays.frustumCulled=false;rays.renderOrder=2;scene.add(rays);
 return rays;
}
