import { parcels } from '../core/woodland.js';
import { hashString } from '../core/rng.js';
import { shape } from './motion.js';

export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const den=id=>parcels.find(p=>p.id===id);
export const maturity={fox:14,deer:20,hare:7};
const juvenile={deer:'Fawn',fox:'Cub',hare:'Leveret'};
const kinds={deer:'doe',fox:'fox',hare:'hare'};
const life={fox:125,deer:220,hare:84};

export function makeFamilies(ctx,pool,record){
  const {wild,index,spawn,remove}=pool;
  const founders=wild.map(a=>({id:a.id,kind:a.kind,path:a.path,name:a.name}));
  const families=[], byId=new Map();
  let next=0;
  const villageSeed=ctx.seed??ctx.qp?.('seed',1987)??1987;
  const roll=(key,day=0)=>hashString([villageSeed,key,day].join('/'))/4294967296;
  function size(a){
    a.young=a.ageDays<maturity[a.species];
    a.scale=a.young?(a.ageDays<maturity[a.species]/2?.58:.78):1;
    a.name=a.young?juvenile[a.species]+' '+a.number:a.adultName;
    shape(a);
  }
  function attach(a,f,ageDays,number,parent){
    a.number=number;a.adultName=a.name;a.parent=parent;
    a.familyId=f.id;a.ageDays=ageDays;size(a);
    f.members.push(a.id);
  }
  function found(a,home,day=0){
    const f={id:'kin:'+a.id,species:a.species,home,lastHome:null,displaced:false,leader:a.id,
      members:[a.id],hunger:.15+.35*roll(a.id),source:'local',action:'rest',reason:'Sheltering near home.',
      target:null,settled:day,lastBirth:day-20,next:0};
    families.push(f);byId.set(f.id,f);a.familyId=f.id;
    return f;
  }
  function born(f,age=0,mate){
    const adult=index.get(f.leader), p=adult.position,k=++next;
    for(let j=0;j<10;j++){
      const t=j*2.4+k,r=1.7+.15*j;
      const q={x:p.x+Math.sin(t)*r,z:p.z+Math.cos(t)*r};
      if(ctx.world?.blocked?.(q.x,q.z,.56)||ctx.world?.isIndoors?.(q.x,q.z)||
         wild.some(o=>distance(o.position,q)<1.4)||ctx.player?.position&&distance(ctx.player.position,q)<1.7)continue;
      const a=spawn('young:'+k,adult.kind,()=>q);
      a.name=f.species[0].toUpperCase()+f.species.slice(1)+' · '+k;
      attach(a,f,age,k,adult.id);
      a.mateParent=mate?.id;
      return true;
    }
    return false;
  }
  function seed(){
    for(const [i,a] of wild.slice().entries()){
      const home=parcels.slice().sort((p,q)=>distance(a.position,p.gate)-distance(a.position,q.gate))[0];
      const f=found(a,home.id);
      f.members=[];
      attach(a,f,maturity[a.species]+Math.floor(25*roll(a.id+'age')),i,null);
      if(i%4===1)born(f,1+Math.floor(roll(f.id)*4));
    }
  }
  function retire(f,a,reason){
    const text=a.name+' '+reason;
    record(f,'loss',text,f.home);
    a.alive=false;remove(a);
    ctx.animalCare?.records?.delete(a.id);ctx.animalCare?.visits?.delete(a.id);
    ctx.animalJev?.states?.delete(a.id);
    f.members.splice(f.members.indexOf(a.id),1);
    if(!f.members.length){
      families.splice(families.indexOf(f),1);byId.delete(f.id);
      ctx.ecologyJev?.cancel?.(f);
    }else if(a.id===f.leader)f.leader=f.members[0];
  }
  function advance(day,quarter){
    for(const f of families.slice()){
      const kind=f.species;
      f.hunger=Math.min(1,f.hunger+(.21+.066*f.members.length)*(quarter===2?1.28:1));
      f.starved=f.hunger>.92?(f.starved||0)+1:0;
      for(const id of f.members.slice()){
        const a=index.get(id),small=a.young;
        a.ageDays++;size(a);
        const hungry=f.starved>=(small?2:4);
        if(hungry||a.ageDays>life[kind]*(.8+.4*roll(id+'lifespan'))){
          retire(f,a,hungry?'did not survive the food shortage.':'reached the end of its life.');
          continue;
        }
        if(small&&!a.young&&f.leader!==id&&families.length<54){
          f.members.splice(f.members.indexOf(id),1);
          const child=found(a,null,day);
          child.lastHome=f.home;child.hunger=f.hunger;
          record(child,'dispersal',a.name+' has grown up and left to find a territory.',f.home);
        }
      }
      if(!f.members.length||!f.home||f.target||f.members.length>2||f.hunger>.75||wild.length>=84)continue;
      const a=index.get(f.leader);
      if(a.young||!(quarter===3||quarter===0)||day-f.lastBirth<(kind==='hare'?10:23))continue;
      const peers=families.filter(o=>o.species===kind&&o!==f&&o.home&&!index.get(o.leader).young);
      if(peers.length>17)continue;
      const kin=new Set([a.id,a.parent,a.mateParent].filter(Boolean));
      const mate=peers.map(o=>index.get(o.leader)).find(b=>
        ![b.id,b.parent,b.mateParent].some(id=>kin.has(id))&&distance(a.position,b.position)<105);
      if(!mate)continue;
      if(roll('litter'+f.id,day)>.28)continue;
      if(born(f,0,mate)){
        f.lastBirth=day;
        record(f,'birth',a.name+' has a new '+juvenile[kind].toLowerCase()+' at '+den(f.home).name+'.',f.home);
      }
    }
    // The walks lead beyond the map. Thin populations can recover by immigration.
    for(const species of Object.keys(kinds)){
      if(day%5||wild.length>=84||families.length>=54||families.filter(f=>f.species===species).length>=4)continue;
      const home=parcels.filter(p=>p.protected&&!families.some(f=>f.species===species&&f.home===p.id))
        .find(p=>!ctx.player?.position||distance(ctx.player.position,p.gate)>40);
      if(!home)continue;
      const k=++next,a=spawn('arrival:'+k,kinds[species],()=>home.gate);
      a.name=species[0].toUpperCase()+species.slice(1)+' · '+k;
      const f=found(a,home.id,day);f.members=[];attach(a,f,maturity[species],k,null);
      record(f,'arrival',a.name+' arrived along the walk at '+home.name+'.',home.id);
    }
  }
  function save(){
    return {next,families:structuredClone(families),
      members:wild.map(({id,kind,familyId,adultName,number,ageDays,parent,mateParent})=>
        ({id,kind,familyId,adultName,number,ageDays,parent,mateParent}))};
  }
  function load(data){
    families.length=0;byId.clear();next=data?.next||0;
    const keep=new Set(data?.members.map(m=>m.id));
    for(const a of wild.slice())if(!keep.has(a.id))remove(a);
    if(!data?.members){
      for(const b of founders)spawn(b.id,b.kind,b.path).name=b.name;
      return seed();
    }
    for(const f of structuredClone(data.families)){families.push(f);byId.set(f.id,f);}
    for(const m of data.members){
      const b=founders.find(a=>a.id===m.id);
      const p=den(byId.get(m.familyId)?.home)?.gate||parcels[0].gate;
      const a=index.get(m.id)||spawn(m.id,m.kind,b?.path||(()=>p));
      Object.assign(a,m,{due:0,moving:false,stride:0,mode:'idle',intent:'idle'});size(a);
    }
  }
  seed();
  return {families,byId,roll,advance,save,load};
}
