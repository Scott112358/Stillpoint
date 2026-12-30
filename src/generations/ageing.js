import { clinical } from './family.js';
import { farewell } from './roster.js';

const clamp=x=>Math.max(0,Math.min(1,x));
function helpers(G,n){
  const k=n.kin;
  const ids=[...k.children,k.partner,...k.grandchildren,...k.siblings,...n.friends.map(x=>x.id)];
  return [...new Set(ids)].map(G.get).filter(x=>x&&x!==n&&x.age>=18&&x.age<78&&
    !x.life.hospital&&!x.life.dead&&!x.life.collapsed&&!x.override&&!x.life.today.caring&&!x.caringFor);
}

export function ageing(G,n,d){
  const {day,hour,ctx}=G, L=n.life;
  if(n.age<68||L.dead)return;
  if(d.review!==day){
    d.review=day;
    const supported=day-(d.lastHelp??day-4)<3;
    delete d.helper;
    d.frailty=clamp((n.bioAge-69)*.026+(1-L.fitness)*.17+L.conditions.length*.065+
      (1-L.health)*.26+(d.unmet||0)*.04-(supported?.12:0));
    if(d.frailty>.47){
      L.fitness=clamp(L.fitness-.01/G.s.rate);
      if(!L.hospital && (!supported||d.frailty>.7)){
        const list=helpers(G,n);
        const carer=list.sort((a,b)=>(a.life.carerTurns||0)-(b.life.carerTurns||0))[0];
        d.helper=carer?.id;
        if(carer){
          const from=Math.max(16.5,hour+.04),until=20;
          for(const who of [n,carer])ctx.lives.divert(who.id,{kind:who.home===n.home?'home':'visit',
            place:n.home,from,until,reason:'family care'});
        }
      }
      const crisis=d.frailty>.7&&(L.health<.49||d.unmet>=3||G.seed(n.id+'fall'+day)%Math.max(7,G.s.rate*2)===0);
      if(crisis&&!L.hospital&&!n.override&&day-(d.admission??-10)>5){
        ctx.lives.admit(n,'Frailty · mobility and recovery');
        if(L.hospital){
          d.admission=day;d.unmet=0;
          G.record('ward',n.name+' was admitted to St Agnes for a mobility assessment.',[n.id],'hospital');
        }
      }
    }
    // An individual lifespan is fixed per save. Recent support can extend independent life.
    const end=d.lifespan+(supported?.7:0)+L.fitness*.8-(1-L.health)*1.4;
    if(n.bioAge>=end&&!n.talkingToPlayer&&!n.carried){
      farewell(G,n,'old age');return;
    }
  }
  if(L.hospital && d.frailty>.47 && hour>=8 && d.treated!==day){
    const medic=clinical(G).find(x=>['doctor','registrar'].includes(x.jobKey));
    if(medic){
      d.treated=day;d.lastHelp=day;d.unmet=0;
      L.health=clamp(L.health+.065);L.fitness=clamp(L.fitness+.012);
      G.record('review',medic.name+' reviewed '+n.name+' on the ward and helped with mobility.',[medic.id,n.id],'hospital');
    }
  }else if(!L.hospital&&d.frailty>.47&&hour>=16.5&&d.lastHelp!==day){
    const helper=G.get(d.helper);
    if(helper&&hour<20&&G.at(helper,n.home)&&G.at(n,n.home)&&!helper.life.dead){
      d.lastHelp=day;d.unmet=0;
      L.health=clamp(L.health+.035);L.happy=clamp(L.happy+.06);
      helper.life.carerTurns++;helper.needs.energy=clamp(helper.needs.energy-.045);
      G.soc?.U.bond(n.id,helper.id,2);
      const act=G.pick(['made tea for','brought supper to','sorted the shopping for','spent the evening with'],n.id+day);
      G.record('care',helper.name+' '+act+' '+n.name+'.',[helper.id,n.id],n.home);
    }else if(hour>=20&&d.missed!==day&&d.frailty>.7){
      d.missed=day;d.unmet=(d.unmet||0)+1;L.happy=clamp(L.happy-.035);L.health=clamp(L.health-.025);
    }
  }
}
