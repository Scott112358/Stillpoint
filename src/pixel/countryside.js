import { farmShop, displays } from '../core/farm-shop.js';
import { rowPhase } from './field-work.js';
import { animals, meadowAnimal } from '../core/herd.js';
import { country, walls, fields, structures, hives, parked, rows, bales, entries } from '../core/countryside.js';
import { sails, steps, works, produce } from './art/west-lane.js';
import { animal, board, coop, hive, stonework, strip, tractor, wildflowers, hay } from './art/farmyard.js';

// Depth-sort short wall lengths and individual rows of crops so walkers can
// pass between the beds. Keep all paint jobs lazy and independent of saves.
export function westLane(ctx,S) {
  const segments=[];
  for (const [x,z,u,v] of walls) {
    const upright=x===u, len=upright?v-z:u-x;
    for(let start=0;start<len;start+=4) {
      const size=Math.min(4,len-start);
      segments.push([upright?x:x+start+size/2,upright?z+start+size:z,upright,size*16]);
    }
  }
  const signs=[
    [-234,-129,'ELDER COPSE'],[-207,-128,'CLOVER HIVES'],[-226,-22.5,'MILL FIELDS'],
    [-226,4.5,'CLOVER MEADOW'],[-214,4.5,'ALLOTMENTS'],[-226,34,'ORCHARD HENS'],
    [-226,-39,'WINDMILL'],[-213,-22.5,'POTATOES'],
    ...entries.map(z=>[-194,z-2.3,'WEST LANE']),
  ];
  const flowers=[];
  for(let i=0;i<80;i++) {
    for(const a of [-247,-223,-217,-198]) {
      const x=a+Math.sin(i+a)*1.4, z=i*3.4-140+Math.cos(i*5+a)*1.8;
      if(rows.some(j=>Math.abs(j-z)<2.4)||Math.cos(i*7+a)<-0.32)continue;
      flowers.push([x,z,i%4]);
    }
  }
  for(let i=0;i<24;i++)flowers.push([-236+10*Math.cos(i*11),7+11*Math.sin(i*3),i%4]);
  const stock=['apple','pear','bread','eggs','honey','strawberries','cheese','jam','groceries'];
  return (sim,cx,cz,hw,hh)=>{
    if(cx-hw>-190||cz-hh>142||cz+hh<-163)return;
    const rural=ctx.town?.rural;
    const near=(x,z)=>Math.abs(cx-x)<hw+2&&Math.abs(cz-z)<hh+3;
    const draw=(name,fn,x,z,y=0,o={})=>S.draw(S.asset('west:'+name,fn),0,x,y,z,o);
    for(const [x,z,u,n] of segments) {
      if(near(x,z))draw('wall:'+u+n,()=>stonework(u,n),x,z);
    }
    for(const {x0,z0,x1,z1,crop} of fields) {
      if(!crop||cz+hh<z0||cz-hh>z1)continue;
      const site=crop==='veg'?'allotments':'farm',fieldPhase=rural?.phase?.(site)??3;
      for(let z=z0+3,i=0;z<=z1-1;z+=1.5,i++) {
        if(i%5===4) continue; // tramlines
        for(let x=x0+3;x<=x1-3;x+=4) {
          if(!near(x,z))continue;
          const phase=rowPhase(rural,site,x,z,fieldPhase);
          const seed=crop==='veg'?Math.floor(i/5)%3:(i*7+x-x0)%5;
          draw('crop:'+crop+phase+seed,()=>strip(crop,phase,seed),x,z);
        }
      }
    }
    for(const id of Object.keys(structures)) {
      const {x,z:gate}=country[id], z=gate-1.7;
      if(Math.abs(cx-x)>hw+8||cz+hh<z-18||cz-hh>z)continue;
      const plot=rural?.s?.plots?.[id], type=plot?.type||id;
      const player=ctx.player?.position, depth=z-player?.z;
      const alpha=player&&depth>0&&depth<(type==='mill'?16:9)&&Math.abs(player.x-x)<(type==='coop'?3:6.5)?0.34:1;
      if(id==='farmshop'){
        // The whole shop streams with the town buildings. Crates read live
        // stock on both sides of the cutaway, including the last pack sold.
        const rec=ctx.pixel?.statics?.recs.find(r=>r.b.id===id);
        if(!rec?.h||!rural?.stock)continue;
        let crate=0;
        for(const [i,item] of stock.entries()){
          const count=Math.min(6,rural.stock(id,item));
          if(!count)continue;
          const paint=()=>produce(item,count);
          if(rec.alpha>0&&crate<6){
            const dx=[-76,-56,-36,34,54,74][crate++];
            draw('crate:'+item+count,paint,x+dx/16,z,1,{alpha:rec.alpha,bias:.018});
          }
          if(rec.int?.a){
            const [a,b]=displays[i];
            draw('crate:'+item+count,paint,x+a,farmShop.z+b+.38,1,{alpha:rec.int.a,bias:.35});
          }
        }
      }else if(id.startsWith('plot')&&plot?.stage!=='open') {
        draw(id+plot?.stage,()=>works(plot?.stage,id.slice(-1)),x,z,0,{alpha});
      } else if(type==='mill') {
        const rec=ctx.pixel?.statics?.recs.find(r=>r.b.placeId===id);
        const f=Math.floor(sim*15+6)%steps;
        if(rec?.h&&rec.alpha)draw('sails:'+f,()=>sails(f),x,z,12,{bias:.012,alpha:rec.alpha});
      } else if(type==='coop')draw('coop',coop,x,z,0,{alpha});


    }
    for(const [x,z,label] of signs)if(near(x,z))draw(label,()=>board(label),x,z);
    for(const [x,z] of hives)if(near(x,z))draw('hive',hive,x,z);
    for(const [x,z] of bales)if(near(x,z))draw('hay',hay,x,z);

    for(const [i,[x,z]] of parked.entries())if(near(x,z)) {
      draw('tractor:'+i%2,()=>tractor(i%2),x,z,0,{flip:i===1});
    }
    for(const [i,[kind]] of animals.entries()) {
      const {x,z,frame,flip,lift}=ctx.animals?.get('meadow'+i)?.position??meadowAnimal(i,sim);
      if(!near(x,z))continue;
      draw(kind+frame,()=>animal(kind,frame),x,z,lift||0,{flip});
    }
    for(const [x,z,seed] of flowers)if(near(x,z))draw('flowers'+seed,()=>wildflowers(seed),x,z);
  };
}
