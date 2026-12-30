import * as T from 'three';
import {batch,canvas,texture,random,shade} from './craft.js';

// Same tiny sheet on all buildings. Stagger courses, vary the firing and
// pick out the lip of each tile. Mipmaps soften these into the old roof hues.
function tiles(){
 const g=canvas(128),r=random(5891);
 g.fillStyle='#969696';g.fillRect(0,0,128,128);
 for(let row=0;row<16;row++)for(let col=0;col<16;col++){
   const x=col*8+(row%2)*4,y=row*8,tone=211+Math.floor(r()*40);
   for(const u of x===124?[x,x-128]:[x]){
     g.fillStyle='rgb('+tone+','+tone+','+tone+')';g.fillRect(u,y,7,7);
     g.fillStyle='#ffffff82';g.fillRect(u+1,y+5,6,2);
     g.fillStyle='#241c1524';g.fillRect(u,y,7,1);
   }
 }
 const map=texture(g);map.wrapS=map.wrapT=T.RepeatWrapping;return map;
}
export function roofs(){
 const s=batch(),uv=[];
 function add(x,z,angle,h,t,half,b,colour){
   s.axis(x,0,z,angle);
   const u=half/6,v=Math.hypot(t-h,b)/12;
   for(const sign of [1,-1]){
     s.face(shade(colour,1.39),[-half,h,b*sign],[half,h,b*sign],[half,t,0],[-half,t,0]);
     uv.push(0,0,u,0,u,v,0,v);
   }
 }
 function finish(parent){
   const roof=s.finish(parent);
   roof.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   roof.material.map=tiles();
   roof.userData.surface='slate';
 }
 return {add,finish};
}
