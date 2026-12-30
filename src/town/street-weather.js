import {clamp,hash} from './util.js';
import {attractionOf,streetTitle} from './street-catalogue.js';
import {matches} from './district-profile.js';

const wear={flowers:5,herbs:4,ivy:2,wreath:4,chalk:14,bunting:3,lights:2,paint:1,birdbox:1,mosaic:1};
const green=['garden','rain','habitat','flowers','ivy','herbs'];
const lost={litter:'Windblown litter gathered',crack:'A window broke',weeds:'Weeds took hold'};
const roll=(S,...keys)=>hash([S.T.society?.state?.variant,...keys])%10000/10000;
const location=(S,home)=>S.T.districts.plots.get(home);
const serviceable=i=>i.condition>=30;

// Presentation measures what is on the street. Neither income nor offence
// reports enter the calculation. Unreviewed paint carries no penalty.
export function presentation(d,items){
  let maintained=0,damage=0,issues=0,art=0,works=0;
  const interests={};
  for(const i of items){
    if(i.group==='issue'&&i.kind!=='graffiti'){
      damage+=(i.kind==='crack'?1.35:.78)*(1.4-i.condition/200);
      issues++;
      continue;
    }
    if(i.kind==='graffiti'&&!i.protected)continue;
    if(i.protected||i.group==='public')works++;
    if(!serviceable(i)){damage+=.32;continue;}
    maintained+=i.condition/100*(i.group==='decor'?.5:1);
    const key=attractionOf[i.kind];
    if(key)interests[key]=(interests[key]||0)+1;
    if(key==='arts')art++;
  }
  const scale=d.homes.length+2;
  const care=clamp(maintained/scale),neglect=clamp(damage/scale);
  return {care,neglect,issues,art,works,interests,
    appeal:clamp(.065*care-.088*neglect,-.08,.06)};
}

export class StreetWeather {
  constructor(S){
    this.S=S;
    const bus=S.U.ctx.bus;
    bus.on('town:project',e=>{
      if(e.template==='beach'&&e.stage==='aftermath'&&e.result?.good)
        this.clearNear(e.venue,S.U.npc(e.npc),'local',2);
    });
  }
  clearNear(place,n,source,limit){
    const S=this.S,p=S.U.placePos(place);
    if(!p||!n||limit<=0)return 0;
    const near=S.s.items.filter(i=>i.kind==='litter').map(i=>{
      const at=location(S,i.home);
      return {i,r:at?Math.hypot(p.x-at.x,p.z-at.z):Infinity};
    }).filter(x=>x.r<40).sort((a,b)=>a.r-b.r).slice(0,limit);
    for(const {i} of near){
      S.remove(i);
      S.record(i.home,n,source,n.name+' cleared litter on the way around '+S.U.placeName(place)+'.',i);
    }
    return near.length;
  }
  dawn(day){
    const S=this.S,U=S.U,wet=!!S.s.rain,storm=!!S.s.storm;
    S.s.rain=S.s.storm=false;
    for(const d of S.areas()){
      const items=S.all(d),condition=presentation(d,items);
      const protectedGarden=items.some(i=>i.kind==='rain'&&serviceable(i));
      for(const i of items){
        if(!i.condition||i.day>=day||i.tended>=day)continue;
        const kind=i.kind,plants=green.includes(kind);
        let amount=wear[kind]??(i.group==='public'||i.protected?1:3);
        if(plants)amount+=wet?-2:1;
        if(kind==='chalk'&&wet)amount+=54;
        if(storm)amount+=protectedGarden&&plants?1:5;
        const next=clamp(i.condition-Math.max(0,amount),0,100);
        if(next!==i.condition)S.change(i,{condition:next});
        // Ephemeral things can wash away. Lasting works await their neighbours' decisions.
        if(!next&&['chalk','flowers','wreath','herbs','bunting'].includes(kind)){
          S.remove(i);
          S.record(i.home,null,'world','The '+streetTitle(i)+' at '+U.placeName(i.home)+
            (kind==='chalk'?' faded away.':' didn’t last.'),i);
        }
      }
      for(const home of d.homes){
        const empty=!d.residents.some(id=>U.npc(id)?.home===home);
        const road=1-(location(S,home)?.quiet??.5);
        // A badly kept frontage can collect more blown litter, but the
        // neighbours choose whether they feel motivated or discouraged.
        const rates={
          crack:.0018+(storm?.022:0)+(empty?.004:0),
          weeds:(empty?.035:.004)+(wet?.006:0)+.013*condition.neglect,
          litter:.004+.012*road+.02*condition.neglect+(storm&&!protectedGarden?.024:0)+.002*d.gatherings
        };
        for(const [kind,chance] of Object.entries(rates)){
          if(roll(S,day,kind,home)>=Math.min(.12,chance))continue;
          const i=S.add(home,kind,null,hash([home,kind,day])%6,'world');
          if(!i)continue;
          S.record(home,null,'world',lost[kind]+' at '+U.placeName(home)+'.',i);
          break;
        }
      }
    }
  }
  hour(day,h){
    const S=this.S,U=S.U;
    if(U.wet())S.s.rain=true;
    if(U.weather()==='storm')S.s.storm=true;
    if(h!==8&&h!==18)return;
    for(const d of S.areas()){
      const values=S.condition(d);
      for(const id of d.residents){
        const n=U.npc(id);
        if(!n||n.at!==n.home||!n.inside||n.life?.dead||n.departed||U.asleep(n)||!n.needs)continue;
        const home=S.items(n.home);
        const broken=home.some(i=>i.kind==='crack');
        const enjoys=Object.keys(values.interests).some(k=>matches(n,k));
        const lit=h===18&&home.some(i=>serviceable(i)&&['lights','lanterns'].includes(i.kind));
        const relief=values.care*(enjoys?.011:.004)+(lit?.004:0);
        const concern=values.neglect*(U.has(n,['anxious','careful'])?.016:.008)+(broken?.009:0);
        if(concern!==relief)n.needs.stress=clamp((n.needs.stress||0)+concern-relief);
        if(h!==18||!home.length||roll(S,'notice',day,id)>.13)continue;
        const i=home[hash([id,day])%home.length],old=i.by&&i.by!==id&&i.day<day-10;
        if(U.ctx.minds?.knowledge&&i.group!=='decor')continue;
        const text='At home I noticed the '+streetTitle(i)+(old?' left by '+i.name:'')+
          (i.condition<30?' looking worse for wear.':'.');
        U.remember(id,text,{kind:'town',about:old?[i.by]:[],valence:clamp(10*(relief-concern),-.3,.3),
          key:'noticed/'+i.id+'/'+Math.floor(day/7)});
      }
    }
  }
}
