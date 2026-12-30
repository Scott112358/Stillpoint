import { westPlots,westPlan } from '../core/west-rooms.js';
import { parcels } from '../core/woodland.js';
import { buildings, fields, workplace } from '../core/development-plan.js';
import { hashStr } from './art/palette.js';
import { board } from './art/farmyard.js';
import { graze, showField } from './art/new-fields.js';
import { paintSite } from './housing-sites.js';
import { paint, ink, cream } from './art/west-lane.js';

export function plotRecord(p,use){
  if(p.west){
    const {spec}=westPlan(p,use),seed=hashStr(spec.id);
    const b={...p.bounds,id:spec.id,placeId:p.id,name:spec.name,kind:'shop',spec:{...spec,seed},
      door:p.door,enterable:true,w:p.w,d:p.d,h:p.h,side:'S',block:null,stations:spec.stations};
    return {b,x:p.x,z:p.door.z,seed,mode:'full',alpha:1,h:null,chunk:{key:'plot:'+p.id}};
  }
  const [label,kind,h]=buildings[use], {x,z}=p, id=p.id+'_'+use;
  const door={x,z:z+6}, seed=hashStr(id);
  const spec={id,type:kind,w:16,d:12,h,x,z,seed,facing:'s',name:label,sign:label.toUpperCase(),
    entrance:door,development:use};
  if(use==='house'){
    spec.doors=[8];spec.style={detached:true};spec.sign='';
  }
  const b={id,placeId:p.id,name:p.name+' · '+label,kind,spec,door,enterable:true,
    minX:x-8,minZ:z-6,maxX:x+8,maxZ:z+6,w:16,d:12,h,side:'S',block:null};
  if(use==='house')b.residences=[p.id];
  else b.stations=workplace(use).spots;
  return {b,x,z:z+6,seed,mode:'full',alpha:1,h:null,chunk:{key:'plot:'+p.id}};
}

function turbine(frame){
  return paint(84,135,p=>{
    p.poly([[36,134],[40,42],[45,42],[49,134]],ink);
    p.poly([[38,132],[41,42],[44,42],[46,132]],cream);
    for(let i=0;i<3;i++){
      const a=(frame/12+i)*Math.PI*2/3;
      const point=(r,t)=>[42+Math.cos(a)*r-Math.sin(a)*t,42+Math.sin(a)*r+Math.cos(a)*t];
      p.poly([point(0,0),point(13,-4),point(41,0),point(13,4)],ink);
      p.poly([point(0,0),point(13,-3),point(40,0),point(13,3)],cream);
      p.poly([point(29,-1),point(36,0),point(29,1)],'#cc5033');
    }
    p.rect(38,38,9,9,ink);p.rect(39,39,6,6,cream);
  });
}

// Descriptors live for the duration of a tenancy. Only nearby buildings hold
// atlas pages. A restored slot can replace an open building with bare land.
export function makeDevelopments(ctx,S,statics,skin){
  const plots=new Map(),sites=[...parcels,...westPlots];
  function unload(a){
    for(const h of a.handles)h.remove();
    a.handles.length=0;
    const r=a.r;
    if(r?.h){
      statics.cut.drop(r);
      r.h.remove();
      r.h=null;
      S.evict(r.chunk.key);
    }
    a.loaded=false;
  }
  function change(p,use,stage,old){
    if(old){
      unload(old);
      if(old.outdoor)ctx.rooms.development(old.outdoor,false);
      if(old.r){
        ctx.rooms.development(old.r,false);
        const i=statics.recs.indexOf(old.r);
        if(i>=0)statics.recs.splice(i,1);
      }
      plots.delete(p.id);
    }
    if(!use)return;
    const a={handles:[],stage,use};
    if(stage==='open'&&(p.west||buildings[use])){
      const r=a.r=plotRecord(p,use);
      S.atlas.chunkHeights.set(r.chunk.key,512);
      statics.recs.push(r);
      ctx.rooms.development(r,true);
    }else{
      const construction=stage==='building';
      const name=construction?'Building '+(buildings[use]?.[0]||fields[use]):fields[use];
      const stations=[0,1,-1,2,-2].map(i=>construction?{x:i*1.3,z:6.32}:{x:0,z:1+2*i});
      a.outdoor={outdoor:true,b:{placeId:p.id,name,stations,spec:{x:p.x,z:p.z,name,development:use},
        minX:p.x-8,maxX:p.x+8,minZ:p.z-6,maxZ:p.z+6}};
      ctx.rooms.development(a.outdoor,true);
    }
    plots.set(p.id,a);
    return a;
  }
  function load(a,p,phase){
    const {use,stage,r,handles}=a;
    if(r){
      if(p.west)r.b.spec.phase=phase;
      const sprite=S.asset('plot:facade:'+r.b.id,()=>{
        const o=skin.building(r.b);
        r.meta={ax:o.ax,ay:o.ay,w:o.w,h:o.h,over:p.west?Math.max(0,(o.ay-o.topY)/16-r.b.d):0,facadeY:o.facadeY??o.ay,doors:o.doors||[],
          curtains:o.curtains||[],chimneys:o.chimneys||[],clocks:o.clocks||[],anims:o.anims||[]};
        return o;
      },r.chunk.key);
      r.h=S.add(sprite,{x:r.x,z:r.z,bias:.002});
      r.alpha=1;
      if(!p.west&&use!=='house'){
        const sign=S.asset('plot:board:'+use,()=>board(buildings[use][0].toUpperCase()));
        handles.push(S.add(sign,{x:p.x-4.3,z:p.z+6.18}));
      }
    }else if(stage==='building'&&buildings[use]){
      const site=S.asset('plot:site:'+phase,()=>paintSite(phase));
      handles.push(S.add(site,{x:p.x,z:p.z+6}));
    }else showField(S,p,use,phase,handles);
    a.phase=phase;
    a.loaded=true;
  }
  function update(dt,view){
    const hw=view.W/(32*view.zoom)+11,hh=view.H/(32*view.zoom)+14;
    for(const p of sites){
      const s=p.west?ctx.town?.rural?.s?.plots?.[p.id]:ctx.town?.land?.get(p.id);
      const use=p.west?(s?.stage==='open'?s.type:null):
        (s?.stage==='open'||s?.stage==='building')&&(buildings[s.use]||fields[s.use])?s.use:null;
      let a=plots.get(p.id);
      if(!a&&!use)continue;
      if(a?.use!==use||a.stage!==s.stage)a=change(p,use,s?.stage,a);
      if(!a)continue;
      if(Math.abs(view.cam.x-p.x)>hw||Math.abs(view.cam.z-p.z)>hh){
        if(a.loaded)unload(a);
        continue;
      }
      const phase=p.west?(['farm','greenhouse'].includes(use)?ctx.town.rural.phase(p.id):0):a.stage==='building'?(fields[use]?0:Math.min(3,1+Math.floor(3*s.work/s.shifts))):
        fields[use]?(ctx.town.rural?.phase?.(p.id)??0):0;
      if(a.loaded&&phase!==a.phase)unload(a);
      if(!a.loaded)load(a,p,phase);
      if(a.stage!=='open'||p.west)continue;
      const t=ctx.time.worldSeconds;
      if(fields[use])graze(S,p,use,t,ctx.animals);
      if(use==='wind'&&a.r.alpha>.05&&!statics.xray){
        const frame=Math.floor(t*.3)%12;
        const blade=S.asset('plot:turbine:'+frame,()=>turbine(frame));
        S.draw(blade,0,p.x+5.4,0,p.z+6.2,{alpha:a.r.alpha});
      }
    }
  }
  return {update};
}
