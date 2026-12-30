import {batch,random,shade} from './craft.js';
import {parcels,wooded} from '../../core/woodland.js';
const greens=['#206854','#458557','#748c37','#469963','#317364','#899e39','#778c30','#365e39'];
const blossom=['#ff956e','#cf6878','#ffe295','#f0b2ae'];
export function garden(ctx,parent,blocks,shadow){
 const s=batch(),r=random(7133),pick=arr=>arr[Math.floor(r()*arr.length)];
 function tree(x,z,m,bloom=false){
   const crown=bloom?pick(blossom):pick(greens);
   const size=m*(.74+.58*r());
   shadow(x,z,size*1.12,size*.9,size*1.9,true);
   s.tower('#794537',x,0,z,size*.19,size*.1,size*1.52,5);
   s.ball(shade(crown,.72),x,size*1.55,z,size*.87,size*.81,size*.77);
   s.detail(true);
   for(let i=0;i<4;i++){
     const a=i*2.4,rise=i===3?2.3:1.58+r()*.34,rad=i===3?.14:.56;
     const q=(.46+r()*.24)*size;
     if(i===3&&Math.abs(x)<192&&Math.abs(z)<167)s.detail(false);
     s.ball(shade(crown,.83+r()*.65),x+Math.cos(a)*rad*size,rise*size,z+Math.sin(a)*rad*size,q,q*1.13,q,5);
   }
   s.detail(false);
 }
 const inside=(x,z)=>blocks.some(b=>Math.abs(x-b.x)<b.w/2+2&&Math.abs(z-b.z)<b.d/2+2);
 for(const p of parcels){
   const status=ctx.town?.land?.get?.(p.id);
   if(!wooded(status))continue;
   for(const t of p.trees){
     const cut=status?.cuts?.[t.index];
     if(cut&&cut.planted==null)continue;
     tree(t.x,t.z,4.55*t.size*(cut?.planted!=null?Math.min(1,Math.max(.1,(ctx.time.day-cut.planted+2)/14)):1));
   }
 }
 const plan=ctx.world?.W;
 if(plan?.trees){
   for(const t of plan.trees){
     if(Math.abs(t.x)>191||Math.abs(t.z)>170||inside(t.x,t.z))continue;
     tree(t.x,t.z,(t.s||1)*3.75,t.kind===2&&r()<.25);
   }
   for(const {minX,maxX,minZ,maxZ} of plan.hedges||[]){
     // The street renderer also has a distant field grid beyond the glass.
     if(Math.hypot(Math.max(Math.abs(minX),Math.abs(maxX)),Math.max(Math.abs(minZ),Math.abs(maxZ)))>295)continue;
     const x=(minX+maxX)/2,z=(minZ+maxZ)/2,w=maxX-minX,d=maxZ-minZ;
     s.box('#366236',x,0,z,w+.5,1.54,d+.5);
     s.box('#83a33d',x,1.54,z,w+.4,.53,d+.4);
   }
   for(const {x,z,kind} of plan.gardens||[]){
     if(Math.abs(x)>192||z<-180)continue;
     if(kind==='canopy'){
       tree(x,z,6.7);continue;
     }
     if(kind!=='bells')continue;
     for(let i=0;i<3;i++){
       const a=x+i-1,y=1+1.4*r();
       s.tower('#568338',a,0,z,.65,.15,y,4);
       s.ball(i%2?'#ac6bad':'#d58699',a,y,z,.54,.96,.54,4);
     }
   }
 }else for(let i=0;i<370;i++){
   const x=r()*340-170,z=r()*250-125;
   if(inside(x,z)||ctx.layout.isOnRoad(x,z,3)||Math.hypot(x-52,z)<21||x>93&&z>53)continue;
   const park=x<-12&&x>-80&&Math.abs(z)<32;
   if(park&&(Math.hypot(x+55,z-15)<17||Math.hypot(x+24,z+18)<10))continue;
   tree(x,z,park?5.6:3.6,park?r()<.5:r()<.08);
 }
 for(let i=0;i<450;i++){
   const a=(r()-.5)*4.38,d=255+r()*40;
   const x=Math.sin(a)*d,z=-Math.cos(a)*d;
   if(x>-244&&x<246&&z>-186)continue;
   tree(x,z,6.3+r()*5,r()>.97);
 }
 // These smaller coppices fill the verge beyond the tram, away from
 // the working plots and the route through the gates.
 for(let i=0;i<180;i++){
   const x=(r()-.5)*355,z=-197-r()*65;
   if(Math.hypot(x,z)<261&&z<-200)tree(x,z,5+r()*6,r()<.06);
 }
 s.detail(true);
 for(let i=0;i<1100;i++){
   const a=i*2.4,d=278+r()*18,x=Math.sin(a)*d,z=Math.cos(a)*d;
   if(z>160||z>97&&Math.abs(x)<246)continue;
   s.ball(pick(['#4e6649','#807651','#d3bd79','#93a447','#636744']),x,r()*3,z,3+r()*5,2+r()*4,5,5);
 }
 s.detail(false);
 const leaf=['#1f7463','#3c943d','#9fac38','#c3cb55','#458041','#206758','#78ac43'];
 // Leaves arch inwards over the outside of the model. Every blade has
 // a central fold, with broad dark leaves behind the lighter new growth.
 function blade(x,y,z,angle,length,height,w,c){
   const sin=Math.sin(angle),cos=Math.cos(angle);
   function p(t,j){
     const rad=length*t;
     return [x+sin*rad+cos*j,y+height*Math.sin(t*1.82)-Math.abs(j)*.34,z+cos*rad-sin*j];
   }
   for(let j=1;j<=6;j++){
     const a=(j-1)/6,b=j/6;
     for(const sign of [-1,1]){
       const side=t=>p(t,sign*w*Math.pow(Math.sin(t*Math.PI),.75));
       s.face(shade(c,(sign===1?.83:1.28)*(.68+b*.52)),p(a,0),p(b,0),side(b),side(a));
     }
     s.ribbon('#c7ce68',p(a,0),p(b,0),w*.018);
   }
 }
 for(const side of [-1,1]){
   for(let i=0;i<11;i++){
     const a=side*(.34+i*.135),d=288-r()*5;
     const x=d*Math.sin(a),z=-d*Math.cos(a);
     for(let k=0;k<8;k++){
       const h=40+Math.pow(r(),2)*(i<6?165:105);
       blade(x,0,z,-a+(r()-.5)*2,45+r()*45,h,6+h*.066,pick(leaf));
     }
   }
   // Fern fronds made from paired, tapered leaflets.
   for(let k=0;k<6;k++){
     const a=side*(.43+k*.207),h=154+r()*128;
     s.axis(284*Math.sin(a),0,-284*Math.cos(a),-a);
     const pos=t=>[side*20*t*t,h*(1.66*t-.66*t*t),67*t*t];
     for(let i=1;i<=21;i++){
       const t=i/21,p=pos(t),b=pos(t-.046);
       s.ribbon('#b3be46',pos(t-1/21),p,1.4);
       if(i<4)continue;
       for(const l of [-1,1]){
         const w=l*35*(1-t*.76);
         const tip=[p[0]+w,p[1]+h*.064,p[2]+4+t*11];
         const middle=[b[0]+w*.65,p[1]+1,p[2]+2];
         s.face('#458845',b,middle,tip,p);
         s.face('#a3c54e',p,tip,[tip[0]-w*.56,tip[1]-2,p[2]]);
       }
     }
     s.axis();
   }
   for(let i=0;i<6;i++){
     const a=side*(1.27+i*.12),d=282-r()*7;
     const x=d*Math.sin(a),z=-d*Math.cos(a);
     const h=70+99*r();
     for(let j=1;j<=15;j++){
       const t=j/15,u=x-side*16*t*t,v=z+17*t;
       s.tower('#75a649',u,(j-1)*h/15,v,1.3,1.2,h/15+2,4);
       if(j<5)continue;
       const rad=4+(1-t)*8,px=u+Math.cos(j*2.4)*rad,pz=v+Math.sin(j*2.4)*rad;
       s.tower(j<9?'#bb4260':j<13?'#e97487':'#ffbd9e',px,t*h,pz,rad,rad*.55,rad*1.4,7);
       s.ball('#f8cb8c',px,t*h,pz,rad*.66,rad*.46,rad*.66);
     }
   }
 }
 s.finish(parent);
}
