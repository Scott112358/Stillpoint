// Combine small hand-built details before uploading. Units inside the cloche are village metres.
import * as T from 'three';
export const scale=.00303, radius=301, soil=.241;
export function random(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
export function canvas(w,h=w){
 const c=document.createElement('canvas'); c.width=w;c.height=h;
 // These maps are painted once, then read by WebGL. Keep the thousands
 // of grain strokes off the GPU queue ahead of the first texture upload.
 return c.getContext('2d',{willReadFrequently:true});
}
export function texture(g){
 const t=new T.CanvasTexture(g.canvas);
 t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
 return t;
}
export function mesh(parent,geometry,material,x=0,y=0,z=0){
 const obj=new T.Mesh(geometry,material);obj.position.set(x,y,z);parent.add(obj);
 return obj;
}
export function group(parent,x=0,y=0,z=0){
 const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
}
const cache=new Map();
const colour=hex=>{
 if(typeof hex==='object')return hex;
 if(!cache.has(hex))cache.set(hex,new T.Color(hex));
 return cache.get(hex);
};
export function shade(hex,f=1){return colour(hex).clone().multiplyScalar(f)}
// Grow typed blocks, then copy once at the precise final size. The woodland
// alone contributes hundreds of thousands of vertices. JS number arrays
// otherwise stay live alongside their GPU upload copies on the first zoom.
function triples(Type){
 let values=new Type(1536),used=0;
 function add(a,b,c){
   if(used===values.length){
     const expanded=new Type(used*2);expanded.set(values);values=expanded;
   }
   values[used++]=a;values[used++]=b;values[used++]=c;
 }
 function take(){
   const data=values.subarray(0,used);
   values=null;
   return data;
 }
 return {add,take,get length(){return used}};
}
export function batch(){
 const P=triples(Float32Array),C=triples(Float32Array);
 const base=triples(Uint32Array),fine=triples(Uint32Array);
 let I=base;
 function detail(on){I=on?fine:base}
 let x0=0,y0=0,z0=0,sin=0,cos=1;
 function axis(x=0,y=0,z=0,a=0){
   x0=x;y0=y;z0=z;sin=Math.sin(a);cos=Math.cos(a);
 }
 function v(p,c){
   P.add(x0+cos*p[0]+sin*p[2],y0+p[1],z0+cos*p[2]-sin*p[0]);
   C.add(c.r,c.g,c.b);
 }
 function face(hex,a,b,c,d){
   const i=P.length/3;
   const col=colour(hex);v(a,col);v(b,col);v(c,col);
   I.add(i,i+1,i+2);
   if(d){v(d,col);I.add(i,i+2,i+3)}
 }
 function box(c,x,y,z,width,height,depth){
   const l=x-width/2,r=x+width/2,f=z+depth/2,b=z-depth/2,t=y+height;
   const A=[l,t,f],B=[r,t,f],D=[l,t,b],E=[r,t,b],a=[l,y,f],bb=[r,y,f],d=[l,y,b],e=[r,y,b];
   face(c,A,B,E,D);face(c,a,bb,B,A);face(c,e,d,D,E);
   face(c,d,a,A,D);face(c,bb,e,E,B);face(c,d,e,bb,a);
 }
 function tower(c,x,y,z,r,R,h,n=8){
   const p=(j,s,t)=>[x+s*Math.sin(j*2*Math.PI/n),t,z+s*Math.cos(j*2*Math.PI/n)];
   for(let i=0;i<n;i++){
     face(c,p(i,r,y),p(i+1,r,y),p(i+1,R,y+h),R?p(i,R,y+h):null);
     if(R)face(c,p(i,R,y+h),p(i+1,R,y+h),[x,y+h,z]);
   }
 }
 function ball(c,x,y,z,w,h=w,d=w,n=6){
   for(let i=0;i<n;i++){
     const point=(j,a,r=1)=>[x+w*r*Math.sin(j*2*Math.PI/n),y+a*h,z+d*r*Math.cos(j*2*Math.PI/n)];
     const a=point(i,-.32),b=point(i+1,-.32),aa=point(i,.52,.84),bb=point(i+1,.52,.84);
     face(c,b,a,[x,y-h,z]);face(c,a,b,bb,aa);face(c,aa,bb,[x,y+h,z]);
   }
 }
 function ribbon(c,a,b,w){
   const d=Math.hypot(b[0]-a[0],b[2]-a[2])||1;
   const x=(b[2]-a[2])*w/d,z=(a[0]-b[0])*w/d;
   face(c,[a[0]-x,a[1],a[2]-z],[a[0]+x,a[1],a[2]+z],[b[0]+x,b[1],b[2]+z],[b[0]-x,b[1],b[2]-z]);
 }
 function finish(parent,lit=true){
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(P.take(),3));
   geometry.setAttribute('color',new T.Float32BufferAttribute(C.take(),3));
   const Index=P.length/3>65535?Uint32Array:Uint16Array;
   const indices=new Index(base.length+fine.length);
   indices.set(base.take());indices.set(fine.take(),base.length);
   geometry.setIndex(new T.BufferAttribute(indices,1));
   if(fine.length)geometry.userData.coarse=base.length;
   if(lit)geometry.computeVertexNormals();
   const props={vertexColors:true,side:T.DoubleSide};
   return mesh(parent,geometry,lit?new T.MeshLambertMaterial(props):new T.MeshBasicMaterial(props));
 }
 return {axis,box,ball,face,tower,ribbon,finish,detail};
}
