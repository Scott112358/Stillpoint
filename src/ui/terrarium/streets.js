import {villageName} from '../../core/village-name.js';
import {shopfronts} from './shopfronts.js';
import {roofs} from './roofs.js';
import {batch,shade,random} from './craft.js';
import {parcels} from '../../core/woodland.js';
import {westPlots} from '../../core/west-rooms.js';
import {buildings as uses} from '../../core/development-plan.js';
const slate=['#48687a','#354658','#576174','#565d70','#784333'];
const tile=['#b24328','#dd7044','#934334','#ba5d34','#ba624d','#c05929','#894334'];
const brick=['#e3a46d','#ffde9e','#eee2be','#d57a56','#9d543d','#f6bd7d','#eef4d2','#cd7965'];
const trim=['#206565','#a43f41','#323e55','#d67c1a','#366583','#819447'];
const cream='#ffe8b3',shadow='#443033';
const panes=['#ffc760','#ffd38a','#ffd891','#ffae52','#ffc56c','#965735','#593d34','#af8365'];
const sides={S:0,N:Math.PI,E:Math.PI/2,W:-Math.PI/2};

// Read the same stage gates as the close-up renderer. Keep a tiny structural
// stamp, excluding prices, owners, crops sold, and unrelated changes.
export function landscape(ctx){
 const {town,layout,time}=ctx;
 return JSON.stringify([villageName(),
   (layout.HOUSING_SITES||[]).map(s=>town?.council?.stage?.(s.id)||0),
   westPlots.map(p=>{
     const a=town?.rural?.s?.plots?.[p.id];
     return [a?.stage,a?.type];
   }),
   parcels.map(p=>{
     const a=town?.land?.get?.(p.id);
     return [a?.stage,a?.use,Object.entries(a?.cuts||{}).map(([i,c])=>
      [i,c.planted==null?null:Math.min(14,time.day-c.planted)])];
   })
 ]);
}
export function buildings(ctx){
 const L=ctx.layout,main=[...L.PLACES,...L.EXTRA_PLACES];
 for(const site of L.HOUSING_SITES||[]){
   if(!site.over||ctx.town?.council?.stage?.(site.id)!==4)continue;
   const i=main.findIndex(p=>p.id===site.over);
   if(i>=0)main[i]={...main[i],h:main[i].h+3};
 }
 for(const p of parcels){
   const lot=ctx.town?.land?.get?.(p.id);
   if(lot?.stage!=='open'||!uses[lot.use])continue;
   const [name,type,h]=uses[lot.use];
   main.push({...p,name,type,h,side:'S',w:16,d:12});
 }
 for(const p of westPlots)if(ctx.town?.rural?.s?.plots?.[p.id]?.stage==='open')main.push(p);
 // The additional terraces use the same collected collider footprints as the close camera.
 const extras=(ctx.pixel?.buildings||[]).filter(p=>!main.some(b=>b.id===p.placeId)&&p.id!=='mill'&&
    (!p.site||ctx.town?.council?.stage?.(p.site)===4)&&p.w>=5&&p.d>=5&&p.h>=4).map(p=>({
   id:p.id,type:p.kind,x:(p.minX+p.maxX)/2,z:(p.minZ+p.maxZ)/2,w:p.w,d:p.d,side:p.side,h:p.h
 }));
 const more=extras.length?extras:L.RESIDENCES;
 const seen=new Set();
 return [...main,...more].filter(p=>{
   if(!p.w||!p.d||!p.h||Math.hypot(p.x,p.z)>288||seen.has(p.id))return false;
   seen.add(p.id);return true;
 }).map(p=>({...p}));
}

export function houses(village,blocks,shadowOnGround){
 const s=batch(),glow=batch(),tiles=roofs(),panels=shopfronts();
 const {box,tower,face}=s;
 for(const p of blocks){
   const {id,x,z}=p;
   const rand=random(7317+Math.round(x*307+z*517)),pick=a=>a[Math.floor(a.length*rand())];
   const side=p.side||'S',angle=sides[side]||0;
   const [w,d]=side==='E'||side==='W'?[p.d,p.w]:[p.w,p.d];
   const hall=id==='townhall',church=id==='church',shop=['market','cafe','pub','newsagent','bakery','cornershop','boutique','chippy','lifeboatshop','hospiceshop','arcade1','arcade2'].includes(id);
   const grand=church||hall||['bank','market','station','school','library','hospital'].includes(id);
   const h=Math.min(26,Math.max(6,p.h*1.38)),pitch=Math.min(10,Math.max(3,d*.39)),t=h+pitch;
   const preset=panels.add(p,angle,w,d/2);
   const wall=preset?.col||(id==='hospital'?'#edf1df':church?'#cfb28b':hall?'#c77551':id==='home'?'#f5d899':pick(brick));
   const roof=preset?.roof?.col||(id==='home'?'#5d6878':pick(preset?.roof?.mat==='tile'?tile:grand||rand()<.35?slate:tile));
   const paint=preset?.frame||pick(trim);
   const half=w/2,b=d/2;
   s.axis(x,0,z,angle);glow.axis(x,0,z,angle);
   shadowOnGround(x,z,p.w,p.d,h);
   box(wall,0,0,0,w,h,d);box(shadow,0,h-.9,0,w+.6,1,d+.9);
   s.detail(true);
   box(shade(wall,.6),0,.05,0,w+.2,1,d+.2);
   const spans=Math.max(1,Math.round(w/16)),span=w/spans;
   for(let j=0;j<spans;j++){
     const c=-half+(j+.5)*span;
     for(const sign of [-1,1]){
       if(sign===-1&&p.h<5)continue;
       // Keep the door outline and window divisions during a moving shot.
       s.detail(false);
       if(!preset||sign<0)box(paint,c-.19*span,0,sign*(b+.16),Math.min(2.6,span*.26),4.7,.48);
       s.detail(true);
       if(!preset||sign<0)box(cream,c-.19*span,4.4,sign*(b+.4),Math.min(3.5,span*.32),.67,.87);
       const floors=Math.min(4,Math.floor((h-1)/5));
       for(let floor=0;floor<floors;floor++){
         if(preset&&sign>0&&!floor)continue;
         for(const f of floor>0&&span>8?[-.225,.225]:[.23]){
           const cx=c+span*f,cy=1.8+floor*(h-1)/floors;
           const width=Math.min(span*.28,shop&&!floor?5:2.7);
           box('#67453e',cx,cy-.18,sign*(b+.13),width+.6,3,.48);
           glow.face(pick(panes),
             [cx-width*.5,cy,sign*(b+.39)],[cx+width*.5,cy,sign*(b+.39)],
             [cx+width*.5,cy+2.4,sign*(b+.39)],[cx-width*.5,cy+2.4,sign*(b+.39)]);
           const depth=sign*(b+.41);
           s.detail(false);
           face('#724736',[cx-.11,cy,depth],[cx+.11,cy,depth],[cx+.11,cy+2.4,depth],[cx-.11,cy+2.4,depth]);
           face('#724736',[cx-width*.5,cy+1.43,depth],[cx+width*.5,cy+1.43,depth],[cx+width*.5,cy+1.6,depth],[cx-width*.5,cy+1.6,depth]);
           s.detail(true);
           if(p.id[0]!=='b'||sign>0)box(cream,cx,cy-.3,sign*(b+.46),width+.85,.38,.52);
         }
       }
     }
     if((shop||preset)&&(!preset||preset.awning)){
       s.detail(false);
       const n=17,size=span/n;
       for(let i=0;i<n;i++){
         const dx=c-span/2+size*i;
         const stripe=i%2?paint:cream,z=b+1.84;
         face(stripe,[dx,4.02,z],[dx+size,4.02,z],[dx+size,4.62,b+.5],[dx,4.62,b+.5]);
         face(shade(stripe,.68),[dx,3.6,z],[dx+size,3.6,z],[dx+size,4.02,z],[dx,4.02,z]);
       }
     }
     s.detail(true);
     if(!grand&&d<24){
       const cx=c+span*((preset?.roof?.chimneys?.[0]?.fx??.82)-.5);
       if(!j&&['home','pub','bakery','cafe','nell_home','cornershop'].includes(id)){
         p.flue={x:x+cx*Math.cos(angle)+.9*Math.sin(angle),z:z+.9*Math.cos(angle)-cx*Math.sin(angle),y:t+4.9};
       }
       s.detail(false);
       box('#914332',cx,t-3,.9,2.4,6.5,2.6);box('#efb275',cx,t+2.8,.9,3.1,.8,3);
       s.detail(!p.flue);
       for(const a of [-1,1])box('#834535',cx+a*.65,t+3.45,.9,.85,1.5,1.1);
     }
   }
   for(const sign of [1,-1]){
     s.detail(false);
     const edge=sign*half;
     face(wall,[edge,h,b],[edge,t,0],[edge,h,-b]);
     s.detail(true);
     for(let j=0;j<Math.floor(d/6);j++){
       const zz=-b+3+j*6;
       box('#5a4740',edge,Math.min(h-.2,h*.45),zz,.49,2.9,2.3);
       glow.face(pick(panes),[edge+sign*.28,h*.45+.22,zz-1],[edge+sign*.28,h*.45+.22,zz+1],
         [edge+sign*.28,h*.45+2.65,zz+1],[edge+sign*.28,h*.45+2.65,zz-1]);
     }
     s.detail(false);
     box(shade(roof,.52),0,h-.33,sign*(b+.94),w+1.76,.5,.32);
   }
   tiles.add(x,z,angle,h,t,half+.85,b+1,roof);
   box(shade(roof,1.3),0,t-.35,0,w+2.1,.9,1.2);
   if(id==='cafe'){
     box('#955d37',-2.3,0,b+2.1,1.15,1.86,.39);
     box('#243838',-2.3,.28,b+2.32,.93,1.44,.12);
     for(let j=0;j<3;j++)box(cream,-2.3,.62+.35*j,b+2.39,.66,.08,.05);
     for(const a of [1,-1]){
       const tx=a*(half-1.5),tz=b+1.55;
       tower('#5e3926',tx,0,tz,.15,.15,3.67);
       tower(cream,tx,1,tz,.86,.86,.21);
       for(let i=0;i<8;i++){
         const edge=j=>[tx+1.57*Math.cos(j*.785398),3.68,tz+1.57*Math.sin(j*.785398)];
         face(a===-1&&i%2?paint:cream,edge(i),edge(i+1),[tx,4.43,tz]);
       }
       tower(cream,tx,3.58,tz,1.61,1.61,.18);
       box(paint,tx+.87,0,tz,.82,.7,.82);
       box(paint,tx+1.25,.7,tz,.19,1,.82);
     }
   }
   if(id==='station'){
     for(let i=-12;i<=12;i+=4)box('#235056',i,0,b+5.35,.39,6.4,.4);
     box('#205654',0,5.9,b+3,26,.66,6);
     box('#94bcb4',0,6.56,b+3,26,.35,6);
     for(let i=-12;i<=12;i+=2)box(cream,i,6.86,b+3,.23,.22,6);
     box('#15515c',0,4.1,b+5.73,12,1.8,.45);
     box(cream,0,4.8,b+6,9,.43,.12);
   }
   if(id==='hospital'){
     box('#edf4e8',0,t-.5,0,13,.9,13);
     box('#ca3036',0,t+.53,0,4,.2,11);box('#ca3036',0,t+.54,0,11,.2,4);
   }
   if(hall||church){
     const top=church?39:41;
     box(church?'#bfa483':'#e4b087',0,0,b-3,12,top,12);
     for(let i=0;i<4;i++){
       s.axis(x+Math.sin(angle)*(b-3),0,z+Math.cos(angle)*(b-3),angle+Math.PI/2*i);
       if(hall){
         box(cream,0,top-9,6,7,7,.45);box(shadow,0,top-5.7,6.34,.6,3.2,.35);box(shadow,.9,top-5.7,6.36,2,.6,.36);
       }else{
         for(const f of [-1,1])box('#544b49',f*1.6,top-8,6,1.7,5,.4);
       }
     }
     tower('#e9c58f',0,top-.5,0,9,9,1.6,8);
     tower('#2b5961',0,top+1,0,8.8,church?.1:3,church?21:10,8);
     if(hall)tower('#528576',0,top+11,0,3.6,0,8,8);
     tower('#f6c049',0,top+18,0,.48,.48,6,5);s.ball('#ffd262',0,top+24,0,1.4);
   }
 }
 panels.finish(village);
 tiles.finish(village);
 s.finish(village);
 return glow.finish(village,false);
}
