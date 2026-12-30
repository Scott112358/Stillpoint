import { clinicalDesks, hospitalWorker } from '../core/hospital-plan.js';
// The street navigation graph ends at each private front door. Keep the
// indoor walk separate so changing the camera cannot move a simulation actor.
import { farmShop } from '../core/farm-shop.js';
import { terracePlots } from '../core/terrace.js';
import { dwellingPlan, homeRoute } from '../core/home-spots.js';
import { indoorActivity } from '../lives/indoors.js';
import { annexType, patientBed } from '../core/public-rooms.js';
import { loftFocus } from './art/lofts.js';

export function makeRooms(ctx, recs) {
  const addresses = new Map(), publicRooms = new Map(), spaces = new Map();
  const residents = new Map(), L = ctx.layout, workplaces = new Map();
  const doors = p => p.entrance.x;
  function divide(r, places, floor, loft, converted) {
    const b = r.b;
    places.sort((a,b) => doors(a)-doors(b));
    const plots=terracePlots(0,b.w,places.map(p=>doors(p)-b.minX));
    return places.map((p,i) => {
      const x0=floor?b.w*i/places.length:plots[i].left, x1=floor?b.w*(i+1)/places.length:plots[i].right;
      const unit = { id:p.id, name:p.name, x0, x1, z0:0, z1:b.d,
        doorX:floor ? (x0+x1)/2 : doors(p)-b.minX, facing:p.side==='N'?'n':'s',
        beds:p.beds ?? Math.max(1,ctx.npcs.list.filter(n=>n.home===p.id).length) };
      if(loft){
        const focus=loftFocus(b), x=focus.x-b.minX, z=Math.max(2.25,focus.z-b.minZ-5);
        Object.assign(unit,{loft,x0:x-6,x1:x+6,z0:z,z1:z+10,doorX:x,facing:'s'});
      }
      if(converted?.parent===p.id){
        unit.beds=3;
        unit.converted=true;
        if(converted.kind==='extension')unit.extended=true;
      }
      const {spots,pieces}=dwellingPlan(unit);
      if(unit.extended){
        const centre=(x0+x1)/2, half=Math.min(6,(x1-x0)/2);
        const attic={...unit,attic:true,x0:centre-half,x1:centre+half,doorX:centre};
        b.flats=[attic];
        for(const s of dwellingPlan(attic).spots)if(s.kind!=='door')spots.push({...s,floor:2});
      }
      const tv=pieces.find(p=>p.kind==='tv');
      if(tv)unit.tv={x:b.minX+tv.x,z:b.minZ+tv.z+tv.d/2};
      addresses.set(p.id,{ r, unit, floor, spots, door:spots.find(s=>s.kind==='door') });
      return unit;
    });
  }
  for(const r of recs) {
    const b=r.b;
    if(b.noCut || b.site) continue;
    if(b.placeId) publicRooms.set(b.placeId,r);
    if(b.spec?.west){
      workplaces.set(b.placeId,r);
      b.stations=b.spec.stations;
    }
    if(b.residences?.length) b.units=divide(r,b.residences.map(id=>L.place(id)),0);
    if(b.placeId==='nell_home') b.units=divide(r,[L.place(b.placeId)],0);
    const upstairs=L.FLATS.filter(p=>p.over===b.placeId);
    if(upstairs.length) b.flats=divide(r,upstairs,2);
    if(b.placeId||b.units)continue;
    b.annex=annexType(b);
    if(b.annex) { publicRooms.set(b.annex,r); continue; }
    if(b.landmark) b.use=b.landmark.title==='Fortune Teller'?'fortune':b.landmark.id;
    else if(b.kind==='civic') b.use='clock';
    else {
      const x=(b.minX+b.maxX)/2,z=(b.minZ+b.maxZ)/2;
      const distance=({unit:u,r:{b:a}})=>Math.hypot(x-a.minX-(u.x0+u.x1)/2,z-(a.minZ+a.maxZ)/2);
      const home=[...addresses.values()].filter(a=>!a.floor && a.unit.id!=='nell_home').sort((a,b)=>distance(a)-distance(b))[0];
      b.serves=home.unit.id;
      const n=spaces.get(b.serves)||0;
      spaces.set(b.serves,n+1);
      b.use=b.w>4?'cooperative':['larder','utility','store'][n%3];
    }
  }
  const occupants=new Map(), taken=new Set(), live=new Set();
  let footprints=new WeakMap();
  function development(r,add){
    footprints=new WeakMap();
    const b=r.b, id=b.placeId;
    if(!r.outdoor&&add)publicRooms.set(id,r);
    if(!add){
      publicRooms.delete(id);
      addresses.delete(id);
      occupants.delete(id);
      workplaces.delete(id);
      for(const [n,v] of residents)if(v.r===r)residents.delete(n);
    }else if(!r.outdoor&&b.spec.development==='house'){
      b.units=divide(r,[{id,name:b.name,beds:4,entrance:b.door}],0);
      occupants.set(id,[]);
    }else workplaces.set(id,r);
  }
  for(const id of addresses.keys()) occupants.set(id,[]);
  // The worksite exists from day one. Register its private rooms only when
  // signed off, and remove them again if an earlier slot is restored.
  const sites=[];
  for(const site of L.HOUSING_SITES || []) {
    const r=recs.find(q=>site.over ? q.b.placeId===site.over : q.b.site===site.id);
    if(r)sites.push({site,r});
  }
  const alterations=[];
  for(const site of L.HOME_ALTERATIONS||[]){
    const r=addresses.get(site.parent)?.r;
    if(r){
      if(site.kind==='split')r.b.split=false;
      alterations.push({site,r,original:r.b.residences,stage:0});
    }
  }
  function syncSites() {
    for(const a of alterations){
      const {site,r,original}=a,b=r.b;
      const was=a.stage===4;
      a.stage=ctx.town?.council?.stage?.(site.id)||0;
      const complete=a.stage===4;
      if(complete===was)continue;
      if(site.kind==='split'){
        b.residences=complete?[...original,site.home]:original;
        b.split=complete;
        if(complete)occupants.set(site.home,[]);
        else {occupants.delete(site.home);addresses.delete(site.home);}
      }else if(!complete)delete b.flats;
      b.units=divide(r,b.residences.map(id=>L.place(id)),0,null,complete?site:null);
      if(r.int)r.int.floor=-1;
      for(const [n,v] of residents)if(v.r===r)residents.delete(n);
    }
    for(const {site,r} of sites) {
      const b=r.b, stage=ctx.town?.council?.stage?.(site.id) || 0;
      if(stage===b.stage)continue;
      b.stage=stage;
      const complete=stage===4, key=site.over?'flats':'units';
      if(!site.over)b.noCut=!complete;
      if(complete===addresses.has(site.home))continue;
      if(complete){
        b[key]=divide(r,[site.address],site.over?2:0,site.over);
        occupants.set(site.home,[]);
      }else{
        delete b[key];
        addresses.delete(site.home);
        occupants.delete(site.home);
        for(const [n,v] of residents)if(v.unit?.id===site.home)residents.delete(n);
      }
    }
  }
  syncSites();
  const destination={bed:'bed',bedside:'the bedroom',wash:'the bathroom',sink:'the sink',basin:'the basin',toilet:'the bathroom',cook:'the cooker',chair:'the sofa',table:'the table',desk:'the desk'};
  let last, upper=false;
  function update() {
    syncSites();
    const now=ctx.time.worldSeconds, elapsed=now-last, snap=last==null || elapsed<0 || elapsed>90;
    last=now;
    taken.clear(); live.clear();
    // Preserve list order for shared meals and contention. Compute membership
    // anew every frame, including guests and people who just changed address.
    for(const group of occupants.values())group.length=0;
    for(const n of ctx.npcs.list)if(n.inside && !n.doorScene)occupants.get(n.at)?.push(n);
    const rural=ctx.town?.rural,shop=publicRooms.get('farmshop'),assistant=shop&&rural?.workerAt?.('farmshop');
    if(assistant&&!assistant.despawned&&!assistant.life?.hospital){
      const serving=rural.farmAssistant()===assistant;
      const spot=serving?farmShop.staff:{x:farmShop.x-3.5,z:farmShop.z-2};
      live.add(assistant);
      residents.set(assistant,{r:shop,floor:0,...spot,y:0,yaw:serving?0:Math.PI,pose:'idle',activity:'working',
        label:serving?'Serving at the farm shop':rural.atWork(assistant),name:farmShop.name});
    }
    for(const [id,r] of workplaces){
      const {stations,spec}=r.b;
      let i=0;
      const worker=spec.west&&rural?.workerAt?.(id);
      const workers=spec.west?(worker?[worker]:[]):ctx.town?.land?.occupants?.(id)||[];
      const job=spec.development==='sawmill'&&ctx.town?.rural?.forestWork?.(id);
      const sawyer=job?.job==='saw'&&ctx.npcs.get?.(job.id);
      for(const n of sawyer&&!workers.includes(sawyer)?[...workers,sawyer]:workers){
        if(live.has(n)||n.despawned||n.life?.dead||n.life?.hospital||n===ctx.player||n.driving||n.onBus||n.carried)continue;
        const s=stations[i++];
        if(!s)break;
        live.add(n);
        residents.set(n,{r,floor:0,x:spec.x+s.x,z:spec.z+s.z,y:0,pose:'idle',
          yaw:Math.PI,activity:'working',label:'Working at '+spec.name,name:r.b.name});
      }
    }
    const patient=ctx.wellbeing?.theatre?.(), theatre=publicRooms.get('hospital');
    const staff=theatre&&ctx.hospitalVisit?.staff?.();
    if(staff)for(const key of clinicalDesks){
      const n=staff[key];
      if(!n||live.has(n)||n.despawned||n.hidden||n.life?.dead||n.life?.hospital)continue;
      live.add(n);
      residents.set(n,{r:theatre,floor:0,...hospitalWorker(key),y:.15,yaw:0,pose:'idle',
        activity:'clinical',label:'On duty · '+key,name:'St Agnes Hospital'});
    }
    if(patient && patient!==ctx.player && theatre){
      const site=L.place('hospital'), rec=patient.life.hospital;
      // The east examination room becomes the operating theatre. These are
      // the real staff assigned at admission, never extra scenery actors.
      const team=ctx.lives.staff('hospital');
      for(const [n,dz,pose,label] of [[patient,0,'lie','In surgery'],
        [team.find(q=>q.id===rec.surgeon),-1,'idle','Performing surgery'],
        [team.find(q=>q.id===rec.nurse),1.1,'idle','Assisting in theatre']]){
        if(!n || n.life?.dead)continue;
        live.add(n);
        residents.set(n,{r:theatre,floor:0,x:site.x+19,z:site.z+3+dz,y:dz ? .15 :1.04,
          pose,operating:!dz,yaw:dz<0?0:dz>0?Math.PI:Math.PI/2,activity:dz?'clinical':'rest',label,name:'St Agnes · Theatre'});
      }
    }
    for(const n of ctx.npcs.list) {
      if(n.despawned || n.life?.dead || live.has(n))continue;
      if(n.life?.hospital) {
        const bed=patientBed(ctx,n.id), r=bed && publicRooms.get(bed.place);
        if(r) {
          live.add(n);
          residents.set(n,{r,floor:0,x:bed.x,z:bed.z,y:0.42,pose:'lie',yaw:-Math.PI/2,
            patient:true,activity:'rest',label:n.life.hospital.phase || 'recovering in hospital',name:'Infirmary'});
        }
        continue;
      }
      const story=ctx.story?._story;
      const nell=n.id==='nell' && story?.arc?.goalKey==='home' && !story.inScene && !story.nell?.moving &&
        !n.carried && Math.hypot(n.position.x-story.door('nell_home').x,n.position.z-story.door('nell_home').z)<3;
      const a=addresses.get(nell?'nell_home':n.at);
      if(!a)continue;
      const task=nell ? (ctx.time.hour>=23 || ctx.time.hour<6 ?
        {kind:'bed',label:'asleep',activity:'sleep'} : {kind:'desk',label:'sketching',activity:'working'}) : indoorActivity(ctx,n,false,occupants.get(n.at));
      if(!task)continue;
      const {unit:u,r,floor,spots}=a, b=r.b, old=residents.get(n);
      const free=k=>spots.find(s=>s.kind===k && !taken.has(s));
      const same=old?.unit===u;
      const spot=(same && old.spot.kind===task.kind && !taken.has(old.spot) ? old.spot : free(task.kind))
        || free('table') || free('chair') || free('desk') || free('door');
      if(!spot)continue;
      taken.add(spot); live.add(n);
      let v=old;
      const targetFloor=spot.floor??floor;
      function route(from,currentFloor){
        if(currentFloor===targetFloor)return homeRoute(u,from,spot);
        const stair={x:(u.x0+u.x1)/2,z:u.z0+2};
        return [...homeRoute(u,from,stair),{...stair,floor:targetFloor},...homeRoute(u,stair,spot)];
      }
      if(!same||snap) {
        v={ r,floor:snap?targetFloor:floor,unit:u,name:u.name,spot,x:b.minX+spot.x,z:b.minZ+spot.z,path:[] };
        if(!snap && !same) {
          v.x=b.minX+a.door.x; v.z=b.minZ+a.door.z;
          v.path=route(a.door,floor);
        }
        residents.set(n,v);
      } else if(v.spot!==spot) {
        v.path=route(v.spot,v.floor); v.spot=spot;
      }
      let step=Math.max(0,elapsed)*0.12;
      while(v.path.length && step>0) {
        const q=v.path[0], dx=b.minX+q.x-v.x, dz=b.minZ+q.z-v.z;
        const d=Math.hypot(dx,dz);
        if(d>0.001)v.yaw=Math.atan2(dx,dz);
        if(d>step){v.x+=dx*step/d; v.z+=dz*step/d; break;}
        v.x+=dx; v.z+=dz; step-=d; v.path.shift();
        if(q.floor!=null)v.floor=q.floor;
      }
      const walking=v.path.length>0;
      if(!walking)v.yaw=spot.yaw;
      const waiting=spot.kind!==task.kind && ['bed','bedside','wash','toilet','sink','cook','basin'].includes(task.kind);
      v.pose=walking?'walk':spot.pose;
      v.y=v.pose==='lie'?0.38:v.pose==='sit'?0.12:0;
      v.private=!walking && ['wash','toilet'].includes(spot.kind);
      v.tea=!walking && !waiting && /\b(tea|cuppa)\b/.test(task.label);
      v.activity=walking?'walk':waiting?'rest':task.activity;
      v.label=walking?'on the way to '+(destination[spot.kind]||'the hall'):
        waiting?'waiting for '+(task.kind==='bed'?'a bed':destination[task.kind]):task.label;
    }
    for(const n of residents.keys())if(!live.has(n))residents.delete(n);
  }
  function visible(n) {
    const v=residents.get(n);
    if(v?.r.outdoor)return v;
    return v?.r.mode==='open' && v.r.h && v.r.int?.floor===v.floor && v.r.int.a>0.35 ? v:null;
  }
  // A roof sprite can contain open yards, and the silhouette pass sees through
  // solid tiles. Cull the whole occupant (including props) at the actual wall.
  // A destination flag changes before entering or leaving, and outdoor tables
  // and the school playground count as "inside" for the daily routine.
  // Share one footprint lookup between visibility, lighting and rain props.
  // Walkers mutate their position vector in place, including on teleports.
  function indoorAt(p) {
    if(!p)return null;
    let row=footprints.get(p);
    if(!row){row={};footprints.set(p,row);}
    if(row.x!==p.x || row.y!==p.y || row.z!==p.z){
      row.x=p.x;row.y=p.y;row.z=p.z;
      row.id=ctx.world?.isIndoors?.(p.x,p.z,p.y);
    }
    return row.id;
  }
  function obscuredAt(p) {
    if(!p)return false;
    const id=indoorAt(p);
    const r=publicRooms.get(id);
    if(!r)return false;
    const floor=id==='home' && p.y>2.4 ? 1 : 0;
    return !r.h || (r.mode!=='open' && r.mode!=='behind') || r.int?.floor!==floor || !(r.int.a>.35);
  }
  const obscured=n=>obscuredAt(n.position);
  // When someone moves in or starts school, redraw just the affected floor.
  // Movement and the painted furniture must agree on the new sleeping places.
  ctx.bus?.on('generations:roster',()=>{
    const count=new Map();
    for(const n of ctx.npcs.list)count.set(n.home,(count.get(n.home)||0)+1);
    for(const [id,a] of addresses){
      if(a.unit.converted||a.r.b.spec?.development)continue;
      const beds=L.place(id)?.beds ?? Math.min(5,count.get(id)||1);
      if(beds===a.unit.beds)continue;
      a.unit.beds=beds;
      const {spots,pieces}=dwellingPlan(a.unit),tv=pieces.find(p=>p.kind==='tv');
      a.spots=spots;a.door=spots.find(s=>s.kind==='door');
      a.unit.tv=tv?{x:a.r.b.minX+tv.x,z:a.r.b.minZ+tv.z+tv.d/2}:null;
      if(a.r.int?.floor===a.floor)a.r.int.floor=-1;
      for(const [n,v] of residents)if(v.unit===a.unit)residents.delete(n);
    }
  });
  ctx.bus?.on('game:loaded',()=>{footprints=new WeakMap();residents.clear();last=undefined;syncSites();});
  return { update,development,sites,alterations,addresses,residents,visible,indoorAt,obscured,obscuredAt,position:n=>residents.get(n),
    get upper(){return upper;},set upper(v){upper=!!v;} };
}
