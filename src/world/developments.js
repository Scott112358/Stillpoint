import { westPlots,westPlan } from '../core/west-rooms.js';
import { parcels } from '../core/woodland.js';
import { buildings, fields, workplace, houseUnit } from '../core/development-plan.js';
import { dwellingPlan } from '../core/home-spots.js';

export function plotSolids(p,use) {
  const out=[];
  function box(x,z,w,d) {
    out.push({minX:p.x+x-w/2,maxX:p.x+x+w/2,minZ:p.z+z-d/2,maxZ:p.z+z+d/2});
  }
  if(!fields[use]&&!buildings[use])return out;
  // Both paddocks and buildings have a clear opening onto the southern path.
  box(0,-5.88,16,.24);
  for(const s of [-1,1]){
    box(s*7.88,0,.24,12);
    box(s*4.5,5.88,7,.24);
  }
  if(use==='house'){
    const {pieces,walls}=dwellingPlan(houseUnit(p));
    for(const f of [...pieces,...walls]){
      if(!['chair','stool','lamp','plant'].includes(f.kind))box(f.x-8,f.z-6,f.w,f.d);
    }
  }else if(buildings[use]){
    for(const f of workplace(use).pieces)if(f.kind!=='chair')box(f.x,f.z,f.w,f.d);
  }else if(use==='orchard'){
    for(const x of [-5.4,-1.8,1.8,5.4])for(const z of [-3.7,.1,4])box(x,z,.4,.4);
  }else if(['dairy','sheep','hens'].includes(use))box(-5.3,-4,3,2);
  return out;
}

function overlap(b,x,z,r){
  return x>b.minX-r&&x<b.maxX+r&&z>b.minZ-r&&z<b.maxZ+r;
}
function slide(b,pos,r) {
  const left=pos.x-b.minX+r,right=b.maxX-pos.x+r,top=pos.z-b.minZ+r,bottom=b.maxZ-pos.z+r;
  const m=Math.min(left,right,top,bottom);
  r+=.0001; // avoid repeated contact from floating point rounding
  if(left===m)pos.x=b.minX-r;
  else if(right===m)pos.x=b.maxX+r;
  else if(top===m)pos.z=b.minZ-r;
  else pos.z=b.maxZ+r;
}

export function makeDevelopmentWorld(ctx,W,enterables) {
  const active=new Map(),sites=[...parcels,...westPlots];
  function update(){
    for(const p of sites){
      const state=p.west?ctx.town?.rural?.s?.plots?.[p.id]:ctx.town?.land?.get(p.id);
      const use=state?.stage==='open'?(p.west?state.type:(buildings[state.use]||fields[state.use])?state.use:null):null;
      const old=active.get(p.id);
      if((old?.use??null)===use)continue;
      if(old?.entry){
        const i=enterables.indexOf(old.entry);
        if(i>=0)enterables.splice(i,1);
        delete W.interiors[p.id];
      }
      active.delete(p.id);
      if(!use)continue;
      if(p.west){
        const {spec,boxes,interior}=westPlan(p,use);
        const entry={id:p.id,name:spec.name,type:'shop',door:p.door,center:p.center,icon:'🚪',till:null};
        W.interiors[p.id]=interior;
        enterables.push(entry);
        active.set(p.id,{p,use,boxes,entry});
        continue;
      }
      const a={p,use,boxes:plotSolids(p,use)};
      active.set(p.id,a);
      if(!buildings[use])continue;
      const {id,x,z}=p,door={x,z:z+6},center={x,z};
      const bounds={minX:x-8,maxX:x+8,minZ:z-6,maxZ:z+6};
      const spots=use==='house'?[]:workplace(use).spots.map(s=>({kind:'stand',x:x+s.x,z:z+s.z,rotY:Math.PI}));
      W.interiors[id]={id,bounds,door,center,spots};
      a.entry={id,name:p.name+' · '+buildings[use][0],type:use,door,center,icon:use==='house'?'🏠':'🚪',till:null};
      enterables.push(a.entry);
    }
  }
  function blocked(x,z,r=0){
    for(const {p,boxes} of active.values()){
      if(Math.abs(x-p.x)>8+r||Math.abs(z-p.z)>6+r)continue;
      for(const b of boxes)if(overlap(b,x,z,r))return true;
    }
    return false;
  }
  function collide(pos,r=.35){
    for(const {p,boxes} of active.values()){
      if(Math.abs(pos.x-p.x)>8+r||Math.abs(pos.z-p.z)>6+r)continue;
      for(let pass=0;pass<3;pass++){
        let hit=false;
        for(const b of boxes)if(overlap(b,pos.x,pos.z,r)){slide(b,pos,r);hit=true;}
        if(!hit)break;
      }
      // A save can put someone in the narrow gap behind a newly fitted cabinet.
      if(blocked(pos.x,pos.z,r)){pos.x=p.gate.x;pos.z=p.gate.z;}
    }
    return pos;
  }
  return {update,blocked,collide};
}
