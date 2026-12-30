import { wildlifeRanges, parcels } from '../core/woodland.js';
import { animals as meadow, meadowAnimal, grazingAnimal, herds } from '../core/herd.js';
import { shape, move, collide } from './motion.js';
import { makeEcology } from './ecology.js';

const birds=new Set(['duck','gull','pigeon']);
const names={doe:'Deer',fox:'Fox',hare:'Hare',cow:'Cow',sheep:'Sheep',hen:'Hen',
  duck:'Duck',pigeon:'Pigeon',gull:'Gull'};
// Numbers come from permanent route, field and flock slots. Opening another
// farm or reordering the visible list must never rename a familiar animal.
function numbered(id,kind){
  const slot=id.split('_');
  if(slot[0]==='wood')return names[kind]+' '+(+slot[2]+1)+' (lot '+slot[1]+')';
  if(birds.has(kind)&&Number.isInteger(+slot[1]))return names[kind]+' '+(+slot[1]+1);
  return names[kind];
}
function animal(id,kind,props){
  const a={id,kind,species:kind==='doe'?'deer':kind,name:numbered(id,kind),
    alive:true,inside:null,hidden:false,flying:false,owner:null,mode:'idle',stride:0,
    side:id.length%2?1:-1,...props};
  shape(a);
  return a;
}
function walk(a,b,t){
  const f=Math.max(-1,Math.min(1,Math.sin(t)*1.36));
  return {x:a.x+(b.x-a.x)*(.5+.39*f),z:a.z+(b.z-a.z)*(.5+.39*f)};
}

export function makeAnimals(ctx){
  const list=[],index=new Map(),wild=[],herd=[],locals=[],raws=new Map();
  let seconds=0,land,revision,frame=0,pending;
  function add(a){
    list.push(a);index.set(a.id,a);
    if(a.raw)raws.set(a.raw,a);
    return a;
  }
  function remove(a){
    if(index.get(a.id)===a)index.delete(a.id);
    raws.delete(a.raw);list.splice(list.indexOf(a),1);
  }
  function ground(id,kind,path,site,pen){
    const origin=path(0),position={...origin,y:0,frame:0,flip:false,kind};
    const a=add(animal(id,kind,{path,position,origin,site,pen,wild:!site}));
    (site?herd:wild).push(a);
    return a;
  }
  for(const [i,route] of wildlifeRanges.entries()){
    for(let j=1;j<route.length;j+=2){
      const k=j+i*19,kind=['hare','doe','fox'][k%3];
      ground('wild:'+i+':'+j,kind,t=>walk(route[j-1],route[j],t*(kind==='hare' ? .39 : .22)+k*3.17));
    }
  }
  for(const [i,[kind]] of meadow.entries()){
    const hens=kind==='hen';
    ground('meadow'+i,kind,t=>meadowAnimal(i,t),hens?'coop':'pasture',
      hens?[-247,-225,25,44]:[-246.4,-225.5,-4.5,19.5]);
  }
  const fixed={};
  for(const a of list){
    fixed[a.kind]=(fixed[a.kind]||0)+1;
    a.name=names[a.kind]+' '+fixed[a.kind];
  }
  for(const [i,kind] of ['fox','hare','doe'].entries()){
    const p=parcels[34+2*i].gate;
    ground('west:'+kind,kind,()=>p).name=names[kind]+' '+(++fixed[kind]);
  }
  const ecology=ctx.ecology=makeEcology(ctx,{index,wild,
    spawn:(id,kind,path)=>ground(id,kind,path),
    remove(a){wild.splice(wild.indexOf(a),1);remove(a);}
  });
  function syncFields(){
    const next=ctx.town?.land;
    if(land===next&&revision===next?.revision)return;
    land=next;revision=next?.revision;
    for(let i=herd.length-1;i>=meadow.length;i--){
      const a=herd[i],lot=land?.get(a.site);
      if(lot?.stage==='open'&&herds[lot.use]?.[0]===a.kind)continue;
      remove(a);herd.splice(i,1);
    }
    for(const p of parcels){
      const lot=land?.get(p.id),spec=herds[lot?.use];
      if(!spec||lot.stage!=='open'||index.has(p.id+'_0'))continue;
      for(let i=0;i<spec[1];i++)ground(p.id+'_'+i,spec[0],t=>grazingAnimal(p,i,t*70),p.id,
        [p.x-6.4,p.x+6.4,p.z-4.5,p.z+5]);
    }
  }
  function syncNative(){
    const cat=ctx.world?.home?.cat;
    function register(raw,kind,id,owner){
      let a=raws.get(raw);
      if(!a){
        a=add(animal(id,kind,{raw,owner,bird:birds.has(kind),name:raw.name||numbered(id,kind),
          position:raw,homeCat:id==='miggles'}));
        if(a.homeCat)a.name='Mr Miggles';
        if(a.homeCat)a.inside='home';
        locals.push(a);
      }
      a.last=frame;
      a.hidden=!!(raw.hidden||raw.pursuitInactive||raw.carried||a.homeCat&&cat.visible===false);
      a.flying=!!(raw.jump||raw.hop||a.bird&&/fly|glide|circle|soar|scatter|land|takeoff/.test(raw.mode));
      a.mode=raw.mode||raw.state;
      a.moving=!!raw.moving;
    }
    if(cat?.st)register(cat.st,'cat','miggles','player');
    for(const b of ctx.life?.birds?.animals||[])register(b,b.kind,b.id,null);
    for(const p of ctx.life?.pets?.all||[]){
      const owner=p.owner===ctx.player&&p.owner?'player':p.owner?.id;
      register(p,p.kind,owner?'lead:'+owner:p.id,owner||null);
    }
    for(let i=locals.length-1;i>=0;i--)if(locals[i].last!==frame){
      remove(locals[i]);locals.splice(i,1);
    }
  }
  function decide(a,dt,threat){
    const p=a.position,pl=ctx.player?.position;
    if(!pl||a.hidden||a.flying||Math.abs(p.y-pl.y)>2||Math.hypot(p.x-pl.x,p.z-pl.z)>10)return 'idle';
    if(!a.homeCat&&!a.site&&!a.wild)a.inside=ctx.world?.isIndoors?.(p.x,p.z,p.y)||null;
    if((ctx.world?.playerIndoors||null)!==a.inside)return 'idle';
    const local=ctx.animalCare?.observe(a,dt);
    if(!local||local.visible===false)return 'idle';
    if(threat)return ctx.animalJev?.choose(a,{...local,intent:'flee',danger:true})||'flee';
    const intent=ctx.animalJev?.choose(a,local)||local.intent;
    return local.intent==='flee'||local.intent==='stay'||local.intent==='approach'&&local.trust>.62?
      local.intent:intent;
  }
  function react(a,mode){
    const b=a.raw,pl=ctx.player?.position;
    if(a.bird){
      if(mode==='idle'||a.hidden||a.flying)return;
      const flock=ctx.life.birds;
      if(mode==='flee'){
        if(a.kind==='pigeon'&&b.mode!=='startle')flock._startle?.(b,pl.x,pl.z);
        if(a.kind==='gull'&&b.mode==='perch')flock._gullTakeoff?.(b,true);
      }
      if(a.kind==='duck'&&!b.follow&&(mode==='approach'||mode==='flee')){
        const q=flock.pond,sign=mode==='approach'?1:-1;
        const angle=Math.atan2(pl.z-q.z,pl.x-q.x);
        b.tx=q.x+Math.cos(angle)*q.rx*.86*sign;b.tz=q.z+Math.sin(angle)*q.rz*.86*sign;
        b.speed=mode==='flee'?1.5:.8;b.mode='swim';b.t=1;
      }
      if(mode==='watch'||mode==='stay')b.yaw=Math.atan2(pl.x-b.x,pl.z-b.z);
    }else b.careIntent=mode;
  }
  function update(dt=0){
    frame++;syncNative();syncFields();
    if(pending){
      for(const [id,p] of Object.entries(pending)){
        const a=index.get(id);
        if(a?.path&&Number.isFinite(p?.x)&&Number.isFinite(p?.z))Object.assign(a.position,p);
      }
      pending=null;
    }
    if(!(dt>0)||ctx.time?.paused||ctx.time?.hold)return;
    dt=Math.min(.12,dt);seconds+=dt;
    ecology.tick(dt);
    for(const a of locals){
      const p=a.position,pl=ctx.player?.position;
      const near=pl&&!a.hidden&&!a.flying&&!a.inside&&Math.hypot(p.x-pl.x,p.z-pl.z)<24;
      const threat=near&&a.kind!=='duck'&&traffic(a);
      const response=decide(a,dt,threat);
      a.intent=threat?'flee':response;
      if(!a.bird)a.raw.careThreat=threat||null;
      react(a,a.intent);
    }
    for(const a of wild)step(a,dt,wild);
    for(const a of herd)step(a,dt,herd);
  }
  function traffic(a){
    // Check the nearby lane infrequently, not once per steering candidate.
    const p=a.position;
    if(a.nextLook==null||seconds>=a.nextLook){
      a.nextLook=seconds+.19;
      if(a.wild&&ctx.npcs?.nearest)a.passer=ctx.npcs.nearest(p.x,p.z,2.5,n=>!n.inside&&!n.driving&&!n.onBus);
      const v=ctx.life?.vehicleAt?.(p.x,p.z,4.5);
      a.vehicle=v&&Number.isFinite(v.x)&&Number.isFinite(v.z)?v:null;
    }
    const v=a.vehicle;
    if(!v||Math.abs(v.speed||0)<.8)return null;
    const dx=p.x-v.x,dz=p.z-v.z;
    if(Math.hypot(dx,dz)>6+(v.half||0))return null;
    return (Math.sin(v.yaw)*dx+Math.cos(v.yaw)*dz)*Math.sign(v.speed)>0?v:null;
  }
  function nearbyThreat(a){
    // Only inspect active dogs and other animals, never scan the village roster.
    const p=a.position;
    for(const dog of ctx.life?.pets?.dogs||[]){
      if(dog.hidden||dog.carried||!dog.moving||dog.speed<1.8)continue;
      if(Math.hypot(dog.x-p.x,dog.z-p.z)<(a.wild?4:2.5))return dog;
    }
    if(a.kind==='hare'||a.kind==='hen')for(const fox of wild){
      if(fox.kind==='fox'&&Math.hypot(fox.position.x-p.x,fox.position.z-p.z)<2.7)return fox.position;
    }
    return null;
  }
  function step(a,dt,group){
    const p=a.position,pl=ctx.player?.position;
    const close=pl&&Math.abs(p.x-pl.x)<20&&Math.abs(p.z-pl.z)<20;
    const cam=ctx.pixel?.view?.cam;
    const far=!close&&(!cam||Math.abs(cam.x-p.x)>80||Math.abs(cam.z-p.z)>80);
    const family=a.wild&&ecology.byId.get(a.familyId);
    const accelerated=family&&ctx.observer?.rate>1;
    const travelTime=Math.min(1.5,Math.max(dt,(ctx.time?.worldDt||0)/20));
    if(far){
      if(!family)return;
      const lead=index.get(family.leader).position;
      if(!family.target&&!family.threat&&Math.hypot(lead.x-p.x,lead.z-p.z)<4)return;
      a.due=(a.due||0)+travelTime;
      if(a.due<.14)return;
    }
    const threat=family?.threat||traffic(a)||nearbyThreat(a),requested=decide(a,dt,threat);
    a.intent=a.mode=threat?'flee':requested;
    let left=far?a.due:accelerated&&a.mode==='idle'?travelTime:dt;a.due=0;
    while(left>.0001){
      const span=Math.min(left,threat?.055:.16);
      const target=family?ecology.steering(a,span,seconds):a.path(seconds);
      move(ctx,a,span,target,a.mode,group,threat);
      left-=span;
    }
  }
  function load(data){
    seconds=data?.seconds||0;
    ecology.load(data?.ecology);
    for(const a of list){a.nextLook=null;a.vehicle=null;}
    for(const a of [...wild,...herd])Object.assign(a.position,a.origin,{lift:0,frame:0});
    pending=data?.positions;revision=-1;update(0);
  }
  update(0);
  return {list,wild,get:id=>index.get(id),get frame(){return frame;},update,load,
    collide:(p,r,from)=>collide(ctx,list,p,r,from),
    serialize:()=>({seconds,ecology:ecology.serialize(),
      positions:Object.fromEntries([...wild,...herd].map(a=>[a.id,{...a.position}]))})};
}
