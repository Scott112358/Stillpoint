import {landmarks} from './landmarks.js';
import {paving} from './paving.js';
import * as T from 'three';
import {radius,mesh,canvas,texture,random,batch} from './craft.js';
import {railPath,railStops} from '../../core/rail-line.js';
import {country,farmPaths,spine} from '../../core/countryside.js';
import {paths,parcels} from '../../core/woodland.js';
import {fields} from '../../core/development-plan.js';

// Paint the toy's substrate at a few texels per metre. Only the substrate is
// flat. Buildings, plants, vehicles, people and harbour structures have depth.
export function land(ctx,parent){
 const L=ctx.layout,rand=random(971),g=canvas(1536),s=batch();
 const k=g.canvas.width/(2*radius);g.scale(k,k);g.translate(radius,radius);
 const rect=(colour,...args)=>{g.fillStyle=colour;g.fillRect(...args)};
 const line=(colour,w,points,dash=[])=>{
   g.strokeStyle=colour;g.lineWidth=w;g.setLineDash(dash);g.lineJoin='round';
   g.beginPath();for(const p of points)g.lineTo(p.x,p.z);
   g.stroke();g.setLineDash([]);
 };
 const ellipse=(colour,x,z,w,d)=>{
   g.fillStyle=colour;g.beginPath();g.ellipse(x,z,w,d,0,0,2*Math.PI);g.fill();
 };
 const gradient=(z,z1,...colours)=>{
   const gr=g.createLinearGradient(0,z,0,z1);
   colours.forEach((c,i)=>gr.addColorStop(i/(colours.length-1),c));
   return gr;
 };
 rect(gradient(-260,180,'#27473f','#56814d','#7ca547','#599a4d','#418743'),-310,-310,620,620);
 for(let j=0;j<22000;j++){
   const x=rand()*620-310,z=rand()*620-310;
   rect(rand()>.5?'#2144291b':'#ffe0641a',x,z,rand()*10,rand()*4);
 }
 for(let i=0;i<L.NX;i++)for(let j=0;j<L.NZ;j++){
   const b=L.blockRect(i,j),id=L.blockType(i,j);
   if(['residential','green','park'].includes(id))continue;
   rect(id==='harbour'?'#bc9a7d':'#baab92',b.x0,b.z0,b.x1-b.x0,b.z1-b.z0);
   for(let y=b.z0;y<b.z1;y+=4)rect('#56473532',b.x0,y,b.x1-b.x0,.32);
   for(let x=b.x0;x<b.x1;x+=4)rect('#56473526',x,b.z0,.32,b.z1-b.z0);
 }
 // Clock Square, pond and footpaths.

 const pond=ctx.world?.pond||{x:-55,z:15,rx:13.75,rz:9.35};
 ellipse('#95a457',pond.x,pond.z,pond.rx+.5,pond.rz+.5);
 ellipse('#356f61',pond.x,pond.z,pond.rx,pond.rz);
 ellipse('#4da497',pond.x,pond.z+.5,pond.rx-.7,pond.rz-1);
 for(let i=0;i<36;i++){
   const x=pond.x+Math.sin(i*16.38)*pond.rx*.71,z=pond.z+Math.cos(i*21.14)*pond.rz*.49;
   rect(i%3?'#defaf17a':'#365e6168',x,z,.7+i%4,.38);
 }
 // West Lane smallholdings.
 rect('#d5ba82',spine-2,-126.5,4,253);
 for(const id of ['plot1','plot2','plot3','plot4','farm','pasture','allotments']){
   const {x,z}=country[id];
   rect('#5b6c38',x-11,z-8,22,15);
   if(id.startsWith('plot')&&ctx.town?.rural?.s?.plots?.[id]?.stage!=='open'){
     rect('#9d9655',x-9,z-6,18,11);continue;
   }
   for(let i=0;i<9;i++)rect(i%2?'#d1a12c':'#e7c36b',x-10+2.3*i,z-7,1.8,12);
 }
 for(const {x,z,id} of parcels){
   const lot=ctx.town?.land?.get?.(id);
   if(lot?.stage==='building')rect('#b8835a',x-8,z-6,16,12);
   if(lot?.stage!=='open'||!fields[lot.use])continue;
   rect('#769736',x-8,z-6,16,12);
   for(let j=-7;j<8;j+=2)rect(lot.use==='wheat'?'#efbe49':'#9fc14f',x+j,z-5,.95,10);
 }
 for(const path of farmPaths)line('#cead72',2.9,path);
 for(const path of paths)line('#e6c995',2.85,path);
 paving(g,L,line,rect,ellipse,ctx);
 line('#5a4a34',7,railPath);
 line('#d1ad7e',6,railPath,[1.6,2.3]);
 line('#3d3a35',4.5,railPath);line('#dbc298',2.1,railPath);
 for(const p of railStops)rect('#e8c886',p.x-(p.east?2:6),p.z-(p.east?6:2),p.east?4:12,p.east?12:4);
 const water=gradient(168,288,'#57bbaf','#2d909b','#187688','#135571','#16304e');
 const shore=L.SEA_Z;
 rect('#decdb1',-220,147,440,shore-147);
 for(let x=-220;x<220;x+=8)rect('#c9b698',x,147,.45,25);
 rect(water,-305,shore,610,151);
 rect('#f4d18c',-240,shore-6,480,6);
 rect('#fff1d0',-229,shore,458,1.6);
 for(const p of ctx.world?.marina?.basins||[])rect('#2b9395',p.x0,p.z0,p.x1-p.x0,p.z1-p.z0);
 for(let i=0;i<1850;i++)rect(rand()>.4?'#c0fff848':'#0061754a',rand()*474-237,shore+rand()*132,rand()*9+.2,rand()*1.2+.2);
 for(let i=0;i<340;i++)rect('#ffeacd66',rand()*465-230,shore+3+rand()*7,rand()*6,rand()+.3);
 // Broken bands below the pier and the marina walls remain visible at
 // grazing angles and on machines without the secondary scene render.
 const pier=ctx.world?.pier||{x0:-51,x1:-39};
 for(let i=0;i<18;i++){
   const e=i*.45,dx=Math.sin(i*5)*.68;
   rect('#193e5066',pier.x1+dx,shore+4+i*4.2,4.1-e*.27,2.8);
   rect('#2056669a',pier.x0-3+dx,shore+3+i*4.2,3.5,2.4);
   for(const {x0,x1,z0} of ctx.world?.marina?.basins||[])
     rect('#20536749',x0+dx,z0+i*.29,x1-x0-.8,1-i*.04);
 }
 for(const side of [-1,1])for(let j=0;j<95;j++){
   const x=side*(200+rand()*39),z=shore+(Math.abs(x)-211)*.61+rand()*9-7;
   if(Math.hypot(x,z)>294)continue;
   const w=2+rand()*5;
   ellipse('#fff5cd96',x,z+1,w*1.2,w);
   s.ball(rand()<.5?'#87856c':'#7d9a4c',x,0,z,w,w*.71,w*.93,5);
 }
 const flowers=random(117);
 for(const {x,z,kind} of ctx.world?.W?.gardens||[]){
   if(kind==='canopy'||Math.abs(x)>248)continue;
   ellipse('#2337245c',x+.52,z+.65,2.3,1.6);
   ellipse('#508038',x,z,2.1,1.42);
   for(let j=0;j<11;j++){
     const leaf=kind==='fern'||j%2;
     rect(leaf?(j%3?'#b2be4d':'#819538'):kind==='bells'?'#ad81b0':'#fff3b4',x+flowers()*3.2-1.9,z+flowers()*1.8-1.2,.64,.7);
   }
 }
 const patina=g.createRadialGradient(0,0,213,0,0,radius);
 patina.addColorStop(0,'#0b1a1b00');patina.addColorStop(.83,'#03171722');patina.addColorStop(1,'#091318b8');
 rect(patina,-310,-310,620,620);
 const map=texture(g);
 map.magFilter=T.NearestFilter;
 const body=mesh(parent,new T.CircleGeometry(radius,160),new T.MeshLambertMaterial({map}));
 body.userData.ground=true;
 body.rotation.x=-Math.PI/2;
 const shadow=(x,z,w,d,h,tree=false)=>{
   if(tree){
     ellipse('#14281e54',x+h*.19,z+h*.18,w,d);
     ellipse('#18221b61',x,z,w*.58,d*.65);
     ellipse('#211e1b6c',x,z,w*.23,d*.27);
   }
   else{
     g.fillStyle='#1d26325d';g.beginPath();
     const e=h*.59;
     for(const [x1,z1] of [[0,0],[w,0],[w+e*.74,e],[w+e*.74,d+e],[e*.74,d+e],[0,d]])g.lineTo(x-w/2+x1,z-d/2+z1);
     g.fill();rect('#281c1847',x-w/2-1,z-d/2-1,w+2,d+2);
   }
 };
 coast(s,L,ctx.world);
 landmarks(s,L,ctx.world,shadow);
 s.finish(parent);
 return shadow;
}
function coast(s,L,world){
 const a=world?.pier||{x0:-51,x1:-39,z0:L.SEA_Z,z1:L.SEA_Z+L.PIER_LENGTH+34};
 const plank='#bd8154',cream='#ffeac0',red='#cd4a32',dark='#60372f';
 const X=(a.x0+a.x1)/2,Z=a.z0,l=L.PIER_LENGTH;
 s.axis(X,0,Z);
 s.box(plank,0,1,l/2,12,2,l);
 s.box('#e1a566',0,1,l+17,42,2,34);
 for(let i=0;i<l;i+=4)s.box('#95613e',0,3,i,12,.18,.48);
 for(const x of [-5.6,5.6]){
   for(let i=0;i<l;i+=6)s.box(cream,x,0,i,1,5.6,1);
   s.box(cream,x,5,l/2,.56,.78,l);
   for(let i=0;i<l;i+=18){
     s.box(dark,x,3,i,.8,6,.8);s.ball('#ffde79',x,9,i,1.35);
   }
 }
 for(const x of [-12,12]){
   s.tower(cream,x,3,l+16,5.5,5.5,8,8);
   s.tower(red,x,11,l+16,7,0,6,8);
   s.box(dark,x,16,l+16,.6,6,.6);
   s.face(red,[x,21,l+16],[x+5,19.8,l+16],[x,18,l+16]);
 }
 for(let i=0;i<9;i++){
   const x=-165+i*11;
   s.box(['#e0a442','#5b8d94',red,'#fbdaa0'][i%4],x,0,-16,9.2,6.2,7.4);
   s.tower(cream,x,6.2,-16,7.2,.1,3.2,4);
 }
 s.axis();
}
