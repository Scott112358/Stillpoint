import {villageText} from '../../core/village-name.js';
import * as T from 'three';
import {batch,canvas,texture} from './craft.js';
import {shopfront} from '../../pixel/art/buildings-shop.js';
import {PRESETS} from '../../pixel/art/buildings-civic.js';
import {Pix} from '../../pixel/art/buildings-kit.js';

const named=['cafe','newsagent','bakery','cornershop','pub','chippy','gym','vet'];
const colours={market:'#277476',supermarket:'#356451',boutique:'#91486c',outfitters:'#33586f',
 hospiceshop:'#794972',lifeboatshop:'#a94930',arcade1:'#437949',arcade2:'#295963'};
named.push(...Object.keys(colours));
// Pack the shop panels painted by the same pixel-art tool
// used down on the pavement. No full building canvases or GPU readbacks.
export function shopfronts(){
 const g=canvas(512,512),s=batch(),uv=[];
 function add(p,angle,w,b){
   const i=named.indexOf(p.id);
   if(i<0)return;
   const frame=colours[p.id],preset=frame?{frame,awning:frame}:PRESETS[p.id](),P=new Pix(256,64);
   const spec={...preset,sign:villageText(p.name).toUpperCase(),awning:null};
   shopfront({P,yG:63,out:{}},0,256,4.85,spec);
   const row=i%8,u=(i>>3)/2;
   g.drawImage(P.toCanvas(),u*512,row*64);
   const left=-w/2,right=w/2,z=b+.55;
   s.axis(p.x,0,p.z,angle);
   s.face('#ffffff',[left,0,z],[right,0,z],[right,6,z],[left,6,z]);
   const bottom=1-(row*64+62)/512,top=1-(row*64+3)/512;
   uv.push(u+.002,bottom,u+.498,bottom,u+.498,top,u+.002,top);
   if(p.side==='N'){
     // A smaller matching fascia on the back, visible from the south.
     const a=Math.min(8,w*.46),v=1-(row*64+16)/512;
     s.face('#ffffff',[a,4.95,-z],[-a,4.95,-z],[-a,6.72,-z],[a,6.72,-z]);
     uv.push(u+.002,v,u+.498,v,u+.498,top,u+.002,top);
   }
   return preset;
 }
 function finish(village){
   if(!uv.length)return;
   const screen=s.finish(village);
   screen.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   screen.material.map=texture(g);
   screen.material.map.magFilter=T.NearestFilter;
 }
 return {add,finish};
}
