import { parcels, wooded, treeCover } from '../core/woodland.js';
import { season } from '../pixel/village-life.js';
import { den, distance } from './wild-families.js';

const seasons=['summer','autumn','winter','spring'];
const clamp=n=>Math.min(1,Math.max(0,n));
const required={hare:.14,fox:.42,deer:.33};
export function makeHabitat(ctx,pop,index){
  const plots=new Map();
  const read=id=>plots.get(id);
  let quarter;
  function refresh(day,renew=false){
    quarter=season(day);
    for(const p of parcels){
      const lot=ctx.town?.land?.get(p.id);
      const standing=wooded(lot);
      const cover=treeCover(p,lot,day);
      const capacity=standing?.08+.92*cover:0;
      const growth=[.47,.39,.18,.55][quarter]*(.35+.65*cover);
      const before=read(p.id);
      const food=Math.min(capacity,(before?.food??.85)+(renew?growth:0));
      plots.set(p.id,{cover,food,standing,capacity});
    }
  }
  const suitable=(id,species)=>read(id)?.cover>=required[species];
  const position=f=>index.get(f.leader)?.position;
  function neighbours(f,p){
    let rivals=0,predators=0;
    for(const o of pop.families){
      if(o===f)continue;
      if(o.species===f.species&&o.home&&distance(den(o.home).gate,p)<20)rivals++;
      if(o.species==='fox'&&f.species==='hare'&&distance(position(o),p)<23)predators++;
    }
    return {rivals,predators};
  }
  function facts(f,day){
    const home=den(f.home),p=position(f),slot=read(f.home);
    const {rivals,predators}=neighbours(f,home?.gate||p);
    return {day,season:seasons[quarter],homeName:home?.name||null,
      formerHome:den(f.lastHome)?.name||null,displaced:f.displaced,hunger:f.hunger,
      young:f.members.filter(id=>index.get(id)?.young).length,
      food:slot?.food||0,cover:slot?.cover||0,rivals,predators,
      journey:f.target?.name||null};
  }
  function choices(f,day,targets){
    const a=index.get(f.leader),p=a.position,info=facts(f,day);
    const {species,hunger}=f;
    const seasonChange=f.quarter!==undefined&&quarter!==f.quarter;
    const options={},goals={},scores={};
    const put=(key,text,goal,score)=>{
      options[key]=text;goals[key]=goal;scores[key]=score+.24*pop.roll(f.id+key,day);
    };
    put('rest',f.home?'Stay under cover and conserve energy.':'Rest here and conserve energy without looking for food.',null,f.home?.75-hunger:.05);
    const east=quarter===2;
    let best=-Infinity,ground;
    const stressed=!f.home||info.food<.19||info.predators||info.rivals||info.cover<.63;
    for(const q of parcels){
      if(q.id===f.home||!suitable(q.id,species))continue;
      const d=distance(p,q.gate);
      if(d>(seasonChange||!f.home?155:82))continue;
      const {rivals,predators}=neighbours(f,q.gate);
      if(rivals)continue;
      const habitat=read(q.id);
      const sheltered=q.protected||q.trees.some(t=>t.kind===3);
      const cover=species==='hare'?1-habitat.cover*.4:habitat.cover;
      const preference=east&&sheltered?.28:quarter===3&&species==='hare'?.25:0;
      const score=habitat.food*.72+cover*.25+preference-d/(seasonChange?380:145)-.45*predators+
        .12*pop.roll(f.id+q.id,day);
      if(score>best){ground=q;best=score;}
    }
    if(f.home&&info.food>.02){
      const q=den(f.home);
      put('forage','Search for food at '+q.name+'.',{id:q.id,name:q.name,kind:'grove',...q.gate},
        .34+hunger+info.food*.21-info.rivals*.17-info.predators*.36);
    }
    if(ground&&(stressed||seasonChange)){
      const move=seasonChange?'migrate':'relocate';
      const priority=!f.home?.83:info.rivals||info.predators?.98:seasonChange?(species==='deer'?1.08:.81):.44;
      put(move,'Move the family to '+ground.name+' for '+(seasonChange?info.season:'better shelter')+'.',
        {id:ground.id,name:ground.name,kind:'grove',...ground.gate},priority+.14*best);
    }
    if(!a.young&&(f.displaced||hunger>.45||info.food<.18)){
      for(const kind of species==='fox'?['garden','coop']:['garden']){
        let top=-Infinity,target;
        for(const t of targets){
          if(t.kind!==kind||t.food<=0||t.diet&&!t.diet.includes(species)||t.risk>=1)continue;
          if(f.avoid===t.id&&day<f.avoidUntil)continue;
          const d=distance(t,p);
          if(d>(f.displaced?180:104))continue;
          const score=.42*t.food-.52*(t.risk||0)-d/265;
          if(score>top){target=t;top=score;}
        }
        if(!target)continue;
        const raid=kind==='coop';
        const goal={id:target.id,name:target.name||target.id,kind,x:target.x,z:target.z,
          food:target.food,risk:target.risk||0};
        put(raid?'raid':'garden',(raid?'Approach the hen run at ':'Look for crops at ')+goal.name+
          ' ('+Math.round(distance(target,p))+' m, estimated risk '+Math.round((target.risk||0)*100)+'%).',
          goal,.19+hunger*.74+top+(f.displaced?.44:0));
      }
    }
    const fallback=Object.keys(scores).sort((a,b)=>scores[b]-scores[a])[0];
    return {options,goals,fallback,facts:info};
  }
  function eat(f){
    const plot=read(f.home);
    const cost=.74+.21*f.members.length;
    const meal=Math.min(plot.food,f.hunger*cost);
    plot.food-=meal;
    f.hunger=clamp(f.hunger-meal/cost);
    return meal;
  }
  function load(day,food){
    plots.clear();refresh(day);
    for(const [id,n] of food||[])if(read(id))read(id).food=clamp(n);
  }
  return {refresh,suitable,read,choices,facts,eat,load,get quarter(){return quarter;},
    save:()=>Array.from(plots,([id,p])=>[id,p.food])};
}
