import { country, structures, barn, fields, hives, bales } from './countryside.js';
import { farmShop } from './farm-shop.js';

const titles={workshop:'Copse Joinery',joinery:'Joinery',mill:'Flour mill',depot:'West Lane Stores',
  garage:'West Lane Motors',salvage:'Reclamation yard',barn:'Tractor barn',farm:'Farm',
  weavery:'Weaving shed',greenhouse:'Greenhouse',bakery:'Bakery',dairy:'Dairy'};
export const westDoors={farmshop:farmShop};
for(const id of [...Object.keys(structures),'barn']){
  if(id==='farmshop'||id==='coop')continue;
  const gate=country[id],isBarn=id==='barn';
  const [w,d]=isBarn?[10,6]:structures[id];
  const x=isBarn?barn.x:gate.x,front=isBarn?barn.z:gate.z-1.7,z=front-d/2;
  const door={x,z:front},bounds={minX:x-w/2,maxX:x+w/2,minZ:front-d,maxZ:front};
  westDoors[id]={id,name:gate.name,west:true,x,z,w,d,h:id==='mill'?14:6,gate,type:'shop',
    entrance:door,door,center:{x,z},bounds,side:'S',facing:'s',dynamic:id.startsWith('plot')};
}
export const westPlots=Object.values(westDoors).filter(p=>p.dynamic);
export function westPlan(p,use){
  const {w,d,x,z}=p;
  const pieces=[],boxes=[],stations=[];
  const solid=(a,b,u,v,h)=>boxes.push({minX:x+a-u/2,maxX:x+a+u/2,minZ:z+b-v/2,maxZ:z+b+v/2,country:true,h});
  const fit=(kind,a,b,u,v,opts={})=>{
    pieces.push({kind,x:a,z:b,w:u,d:v,opts});
    solid(a,b,u,v,1.2);
  };
  const bench=(a,b,kind='tools')=>fit(kind,a,b,4,1.75);
  const half=(w-2)/2;
  solid(0,-d/2+.1,w,.2,p.h);
  for(const s of [-1,1]){
    solid(s*(w/2-.1),0,.2,d,p.h);
    solid(s*(1+half/2),d/2-.1,half,.2,p.h);
  }
  const back=-d/2+.56;
  if(use==='mill'){
    fit('millstone',-2,-.95,2.75,2.55);
    fit('sacks',2.37,-1.6,1.56,1.3);
    fit('scales',2.35,1.53,1.35,1.22);
    fit('sacks',-2.51,1.9,1.65,.95);
    stations.push({x:-1.86,z:.98});
  }else if(use==='barn'){
    fit('rack',-3.02,back,3.15,.66);
    fit('sacks',-3.5,.82,1.89,2.48);
    fit('tools',2.64,-.98,3.96,1.73);
    fit('crates',3.6,1.91,1.8,1.1);
    stations.push({x:2.2,z:.6});
  }else if(use==='depot'){
    fit('desk',-3.2,-.77,3.65,1.01,{deco:'computer'});
    fit('counter',2.96,-.55,3.9,1,{deco:['scales','papers']});
    for(const s of [-1,1]){
      fit('rack',s*3.4,back,4.36,.63);
      fit('crates',s*4.36,1.68,2.24,1.31);
    }
    stations.push({x:-3.2,z:.36});
  }else if(use==='greenhouse'||use==='farm'){
    for(const s of [-1,1]){
      for(const a of [-1.92,.38])fit('planter',s*3.12,a,4,1.32);
      fit('sacks',s*4.74,2.03,1.6,.9);
    }
    stations.push({x:-2,z:1.75});
  }else if(use==='bakery'||use==='dairy'){
    fit('cabinet',-3.19,back,3.72,.73,{deco:'sink'});
    fit('fridge',4.84,-1.98,1.25,1.28);
    fit(use==='bakery'?'cooker':'churn',2.32,-1.8,2.6,1.45);
    fit('table',-3.12,-.14,3.84,1.12,{deco:use==='bakery'?'dough':'papers'});
    fit('counter',3.17,1.72,4.1,.92,{deco:use==='bakery'?'loaves':'scales'});
    stations.push({x:-3.12,z:1.13});
  }else{
    const loom=use==='weavery',scrap=use==='salvage';
    bench(-3.18,-.87,loom?'loom':scrap||use==='garage'?'press':'saw');
    bench(3.18,-.87,loom?'loom':scrap?'generator':'tools');
    for(const s of [-1,1]){
      fit('rack',s*3.25,back,3.9,.68);
      fit('crates',s*4.44,1.87,2.04,1.26);
    }
    stations.push({x:-2.78,z:.77});
  }
  const name=p.dynamic?titles[use]+' · '+p.name:p.name;
  const spec={...p,id:p.dynamic?p.id+'_'+use:p.id,name,west:use,pieces,stations};
  const spots=stations.map(t=>({x:x+t.x,z:z+t.z,rotY:Math.PI,kind:'stand'}));
  return {spec,boxes,interior:{bounds:p.bounds,door:p.door,center:p.center,spots}};
}

export function buildWestRoom(W,id){
  const plan=westPlan(westDoors[id],id);
  (W.westRooms??=[]).push(plan.spec);
  (W.interiors??={})[id]=plan.interior;
  W.colliders.push(...plan.boxes);
}

// The indoor and outdoor job controls share this attendance test. A shift
// started in a field should stay live when walking down its rows.
export function nearWest(R,id,n){
  if(!n)return false;
  const p=westDoors[id];
  if(p&&(!p.dynamic||R.s.plots[id]?.stage==='open')){
    const b=p.bounds;
    if(n.x>b.minX&&n.x<b.maxX&&n.z>b.minZ&&n.z<b.maxZ)return true;
  }
  if(id==='farm'||id==='allotments')return fields.some(f=>f.crop&&(f.crop==='veg'?'allotments':'farm')===id&&
    n.x>=f.x0&&n.x<=f.x1&&n.z>=f.z0&&n.z<=f.z1);
  if(id==='woodland'&&n.x>=-248&&n.x<=-222&&n.z>=-151&&n.z<=-106)return true;
  if(id==='apiary')return hives.some(([x,z])=>Math.hypot(x-n.x,z-n.z)<3.4);
  if(id==='barn')return bales.some(([x,z])=>Math.hypot(x-n.x,z-n.z)<3.4);
  return false;
}
